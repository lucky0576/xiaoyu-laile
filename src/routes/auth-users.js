/**
 * 认证路由（手机号 / 邮箱 / 微信）+ 用户、通讯录、关注与通知
 */
import db from '../store/db.js';
import { config } from '../config.js';
import { httpError } from '../http/app.js';
import {
  data, fail, num, bool, list, str, baseUrl, authUser, mustAuth,
  setAuthCookie, clearAuthCookie, rateLimit, clientIp, queryOf,
  watchAnomaly, guardRate,
} from './_util.js';
import {
  createUser, findByPhone, findByEmail, findByWechat, findByDouyin, findByPhone as byPhone,
  hashPassword, verifyPassword, issueOtp, verifyOtp, touchLogin, selfUser, publicUser,
  normalizePhone, ensureNicknameUnique, signToken, verifyToken, readToken, currentUser, closeAccount,
} from '../services/auth.js';
import { saveUploads, filePublic } from '../services/files.js';
import contentGuard from '../services/content-guard.js';
import notifySvc from '../services/notify.js';
import chatSvc from '../services/chat.js';
import wechat from '../services/wechat.js';
import * as wechatStatus from '../services/wechat-status.js';
import douyin from '../services/douyin.js';
import listingsSvc from '../services/listings.js';
import verifySvc from '../services/verification.js';
import captchaSvc from '../services/captcha.js';
import bindingsSvc from '../services/bindings.js';
import { sendMail, mailTemplates, mailConfigured } from '../services/mail.js';
import { INDUSTRIES, HELPER } from '../data/taxonomy.js';
import referralSvc from '../services/referral.js';
import shortVideoProfileSvc from '../services/short-video-profile.js';

const users = () => db.collection('users');


function applyInvite(newUser, inviteId) {
  // 推荐码（6 位短码）优先走推荐流程：会写 invitedBy 并把新用户
  // 自动加进推荐人的通讯录
  const raw = String(inviteId || '').trim();
  if (raw && /^[0-9A-Za-z]{4,10}$/.test(raw)) {
    const inviterId = referralSvc.bindReferral(newUser, raw);
    if (inviterId) return;
  }

  if (!inviteId) return;
  const inviter = users().get(inviteId);
  if (!inviter) return;
  users().update(newUser.id, { invitedBy: inviter.id });
  try {
    notifySvc.notify({
      userId: inviter.id,
      type: 'contact_invite',
      title: `${newUser.nickname} 通过您的邀请注册了`,
      body: '快去和他建立联系吧',
      link: `/#/user/${newUser.id}`,
    });
  } catch {
    /* ignore */
  }
}

/**
 * 发放登录态：自动登录统一保存 48 小时（config.sessionDays 默认 2 天），
 * 不再提供 365 天的「记住登录」延长。
 */
function issueLogin(res, user, extra = {}, opts = {}) {
  const fresh = touchLogin(user) || user;
  const days = Number(opts.days) || undefined;
  const token = signToken({ uid: fresh.id }, days);
  setAuthCookie(res, token, days);
  return data(res, { token, user: selfUser(fresh), ...extra });
}

/* ------------------------------------------------------------------ */
/* 绑定微信                                                            */
/* ------------------------------------------------------------------ */

/** 用授权 code 换取微信身份信息 */
async function resolveWechatInfo(code, mode) {
  const tokenInfo = mode === 'open' ? await wechat.exchangeOpenCode(code) : await wechat.exchangeMpCode(code);
  const profile = await wechat.fetchWechatUser(tokenInfo.accessToken, tokenInfo.openid).catch(() => null);
  return { ...tokenInfo, ...(profile || {}) };
}

/**
 * 把微信身份写到用户上。
 * 返回错误文案，成功返回空字符串。
 *
 * 冲突规则：同一个 openid / unionid 已经属于别的账号 → 拒绝。
 * 否则会出现「一个微信控制多个账号」，后患很大。
 * 用户自己换绑（原来绑了 A 微信，现在绑 B 微信）是允许的。
 */
function applyWechatBind(userId, info) {
  if (!info?.openid) return '未获取到微信身份标识';

  const clash = users().findOne(
    (u) => u.id !== userId && (u.wechatOpenId === info.openid || (info.unionid && u.wechatUnionId === info.unionid)),
  );
  if (clash) return `该微信已绑定到账号「${clash.nickname}」，请先在那个账号解绑，或换一个微信`;

  const target = users().get(userId);
  if (!target) return '用户不存在';

  const patch = {
    wechatOpenId: info.openid,
    wechatUnionId: info.unionid || '',
    wechatBoundAt: new Date().toISOString(),
    settings: { ...target.settings, wechatBind: true },
  };
  if (info.nickname) patch.wechatNickname = String(info.nickname).slice(0, 40);
  if (info.avatar && !target.avatar) patch.avatar = info.avatar;

  users().update(userId, patch);
  return '';
}

/** 脱敏展示 openid：bind_demo_xxx → bind_d****demo */
function maskOpenId(openid) {
  const s = String(openid || '');
  if (s.length <= 10) return s ? `${s.slice(0, 3)}****` : '';
  return `${s.slice(0, 6)}****${s.slice(-4)}`;
}

/**
 * 微信 OAuth 回调用哪个主机。
 *
 * 微信「网页授权域名」是精确匹配的，www 和非 www 算两个域。
 * 用 WECHAT_OAUTH_HOST 覆盖，避免为了换个主机去改代码再部署。
 *   例：WECHAT_OAUTH_HOST=www.xiaoyulaile.online
 */
function oauthBase(req) {
  const forced = String(process.env.WECHAT_OAUTH_HOST || '').trim();
  if (forced) {
    return forced.startsWith('http') ? forced.replace(/\/+$/, '') : `https://${forced.replace(/\/+$/, '')}`;
  }

  /*
   * 微信「网页授权域名」是**精确匹配**：
   *   www.xiaoyulaile.icu 与 xiaoyulaile.icu 是两个完全不同的域，
   *   后台配了前者却把后者塞进 redirect_uri，就直接报 10003。
   *
   * 所以 redirect_uri 必须跟着「用户当前实际访问的主机」走，
   * 不能像 baseUrl() 那样无脑用 PUBLIC_BASE_URL —— 那是错误 10003 的根因。
   *
   * 只接受本域及其子域，防止被构造成开放重定向。
   */
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase() || 'https';
  const host = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    || String(req.headers.host || '').trim().toLowerCase();

  if (host && isOwnHost(host)) {
    // 微信只接受 https 的 redirect_uri
    return `${proto === 'http' ? 'https' : proto}://${host}`;
  }
  return baseUrl(req);
}

/**
 * 判断 host 是否属于本站（含子域）。
 * 允许：真正的站点主域、PUBLIC_BASE_URL 的域，以及它们的任意子域。
 * 这样无论用户在 xiaoyulaile.icu 还是 www.xiaoyulaile.icu，
 * redirect_uri 都会跟着他当前的主机走，与微信白名单精确对齐。
 */
function isOwnHost(host) {
  const bare = String(host || '').split(':')[0];
  if (!bare) return false;

  const bases = new Set();
  const push = (v) => {
    const t = String(v || '')
      .replace(/^https?:\/\//, '')
      .replace(/\/+$/, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();
    // 去掉 www. 前缀，得到根域
    if (t) bases.add(t.startsWith('www.') ? t.slice(4) : t);
  };
  push(config.siteDomain);
  push(config.publicBaseUrl);
  // 迁移期的旧域名也放行，避免切域名途中登录整体挂掉
  push('xiaoyulaile.online');

  for (const base of bases) {
    if (!base) continue;
    if (bare === base || bare === `www.${base}` || bare.endsWith(`.${base}`)) return true;
  }
  return false;
}

export default function registerAuthUserRoutes(app) {
  /* ================================================================ */
  /* 注册 / 登录：手机号验证码                                          */
  /* ================================================================ */
  app.post('/api/auth/sms/send', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const purpose = String(req.body?.purpose || 'login');
    // 手机号就是 11 位数字；不卡 1[3-9] 号段，虚拟运营商号段也能注册
    if (!/^\d{11}$/.test(phone)) return fail(res, '请输入 11 位手机号');
    const rl = rateLimit(`sms:${clientIp(req)}:${phone}`, 5, 60_000);
    if (!rl.ok) return fail(res, `发送过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const { code } = issueOtp({ target: phone, purpose, channel: 'sms' });
    console.log(`[sms:demo] ${phone} 验证码 ${code}（用途：${purpose}）`);
    return data(res, {
      ok: true,
      phone,
      ttl: 300,
      provider: config.sms.provider,
      ...(config.sms.demoReturnCode ? { demoCode: code, tip: '当前为演示模式，验证码直接返回；配置短信网关后不再返回' } : {}),
    });
  });

  app.post('/api/auth/sms/login', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = String(req.body?.code || '');
    const purpose = String(req.body?.purpose || 'login');
    if (!/^\d{11}$/.test(phone)) return fail(res, '请输入 11 位手机号');

    const check = verifyOtp({ target: phone, purpose, code });
    if (!check.ok) return fail(res, check.reason, 400, 'bad_code');

    let user = byPhone(phone);
    let created = false;
    if (!user) {
      user = createUser({
        phone,
        nickname: String(req.body?.nickname || '').trim() || ensureNicknameUnique(`用户${phone.slice(-4)}`),
        company: str(req.body?.company, 100),
        profession: str(req.body?.profession, 60),
        industry: str(req.body?.industry, 60),
        city: str(req.body?.city, 60),
        wechatId: str(req.body?.wechatId, 60),
        // 注册时选择个人 / 企业
        accountType: str(req.body?.accountType, 20),
      });
      created = true;
      applyInvite(user, req.body?.ref || req.body?.invite);
    }
    return issueLogin(res, user, { created });
  });

  /* ================================================================ */
  /* 图形验证码（替代短信验证码）                                        */
  /* ================================================================ */
  app.get('/api/auth/captcha', async (req, res) => {
    const rl = rateLimit(`captcha:${clientIp(req)}`, 60, 60_000);
    if (!rl.ok) return fail(res, `请求过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    const { id, image, svg, ttl } = await captchaSvc.issueCaptcha();
    // 有 PNG 就只给 PNG —— 绝不把含字符的 SVG 一起下发
    return data(res, image ? { id, image, ttl } : { id, svg, ttl });
  });

  /** 手机号注册：手机号 + 密码 + 图形验证码 */
  app.post('/api/auth/phone/register', (req, res) => {
    watchAnomaly('register_ip', req, clientIp(req), { });
    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');
    const captchaId = String(req.body?.captchaId || '');
    const captchaCode = String(req.body?.captchaCode || '');

    if (!/^\d{11}$/.test(phone)) return fail(res, '请输入 11 位手机号');
    if (password.length < 6) return fail(res, '密码至少 6 位');

    const cap = captchaSvc.verifyCaptcha(captchaId, captchaCode);
    if (!cap.ok) return fail(res, cap.reason, 400, 'bad_captcha');

    if (byPhone(phone)) return fail(res, '该手机号已注册，请直接登录', 409, 'phone_taken');

    const rl = rateLimit(`reg:${clientIp(req)}`, 10, 60_000);
    if (!rl.ok) return fail(res, `操作过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const user = createUser({
      phone,
      password,
      nickname: String(req.body?.nickname || '').trim() || ensureNicknameUnique(`用户${phone.slice(-4)}`),
      company: str(req.body?.company, 100),
      profession: str(req.body?.profession, 60),
      industry: str(req.body?.industry, 60),
      city: str(req.body?.city, 60),
      accountType: str(req.body?.accountType, 20),
    });
    applyInvite(user, req.body?.ref || req.body?.invite);
    return issueLogin(res, user, { created: true });
  });

  /** 手机号 + 密码登录（不再需要短信验证码） */
  app.post('/api/auth/phone/login', (req, res) => {
    // 同一 IP 每 10 分钟最多试 30 次，防暴力撞库
    const rlLogin = rateLimit(`login:${clientIp(req)}`, 30, 600_000);
    if (!rlLogin.ok) return fail(res, `登录尝试太频繁，请 ${rlLogin.retryAfter} 秒后再试`, 429, 'rate_limited');

    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');
    if (!/^\d{11}$/.test(phone)) return fail(res, '请输入 11 位手机号');
    if (!password) return fail(res, '请输入密码');

    const user = byPhone(phone);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return fail(res, '手机号或密码不正确', 401, 'bad_credentials');
    }
    if (user.status === 'banned') return fail(res, '账号已被禁用', 403, 'banned');
    return issueLogin(res, user);
  });

  /* ================================================================ */
  /* 注册 / 登录：邮箱 + 密码                                           */
  /* ================================================================ */
  app.post('/api/auth/email/send-code', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose = String(req.body?.purpose || 'register');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, '请输入正确的邮箱');
    const rl = rateLimit(`mail:${clientIp(req)}:${email}`, 5, 60_000);
    if (!rl.ok) return fail(res, `发送过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const { code } = issueOtp({ target: email, purpose, channel: 'email' });
    const tpl = mailTemplates().otp(code, purpose === 'reset' ? '重置密码' : '注册');
    let mailResult = { mode: 'demo' };
    try {
      mailResult = await sendMail({ to: email, ...tpl });
    } catch (err) {
      console.warn('[auth] 邮件发送失败:', err.message);
      return fail(res, `邮件发送失败：${err.message}`, 502, 'mail_failed');
    }
    return data(res, {
      ok: true,
      email,
      ttl: 300,
      mode: mailResult.mode,
      ...(mailResult.mode === 'demo' ? { demoCode: code, tip: '未配置 SMTP，验证码直接返回并已写入 data/outbox.log' } : {}),
    });
  });

  app.post('/api/auth/email/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const code = String(req.body?.code || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, '请输入正确的邮箱');
    if (password.length < 6) return fail(res, '密码至少 6 位');
    if (findByEmail(email)) return fail(res, '该邮箱已注册，请直接登录', 409, 'exists');

    const check = verifyOtp({ target: email, purpose: 'register', code });
    if (!check.ok) return fail(res, check.reason, 400, 'bad_code');

    const nickname = String(req.body?.nickname || '').trim();
    const user = createUser({
      email,
      password,
      nickname: nickname || ensureNicknameUnique(email.split('@')[0]),
      company: str(req.body?.company, 100),
      profession: str(req.body?.profession, 60),
      industry: str(req.body?.industry, 60),
      city: str(req.body?.city, 60),
      phone: normalizePhone(req.body?.phone || ''),
      wechatId: str(req.body?.wechatId, 60),
      accountType: str(req.body?.accountType, 20),
    });
    applyInvite(user, req.body?.ref || req.body?.invite);
    if (mailConfigured()) {
      sendMail({ to: email, ...mailTemplates().welcome(user) }).catch(() => {});
    }
    return issueLogin(res, user, { created: true });
  });

  app.post('/api/auth/email/login', (req, res) => {
    const rlLogin = rateLimit(`login:${clientIp(req)}`, 30, 600_000);
    if (!rlLogin.ok) return fail(res, `登录尝试太频繁，请 ${rlLogin.retryAfter} 秒后再试`, 429, 'rate_limited');

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = findByEmail(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return fail(res, '邮箱或密码不正确', 401, 'bad_credentials');
    }
    if (user.status === 'banned') return fail(res, '账号已被禁用', 403, 'banned');
    return issueLogin(res, user);
  });

  /**
   * 账号是否已注册。
   *
   * 登录页用它来做「已注册就登录、没注册就带去注册」的分流。
   * 注意：只返回存在与否，不返回任何用户信息；
   * 并且按 IP 限流，避免被拿来批量探测手机号。
   */
  app.post('/api/auth/exists', (req, res) => {
    const rl = rateLimit(`exists:${clientIp(req)}`, 20, 60_000);
    if (!rl.ok) return data(res, { exists: false, limited: true });

    /*
     * 必须过图形验证码。
     * 否则知道手机号的人可以直接探测「这个号注册过没有」，
     * 拿来撞库或判断某人是不是本站用户。
     */
    const cap = captchaSvc.verifyCaptcha(
      String(req.body?.captchaId || ''),
      String(req.body?.captchaCode || ''),
    );
    if (!cap.ok) return fail(res, cap.reason || '请输入图形验证码', 400, 'bad_captcha');

    const account = String(req.body?.account || '').trim();
    if (!account) return fail(res, '请填写账号');

    const isEmail = account.includes('@');
    const user = isEmail ? findByEmail(account.toLowerCase()) : byPhone(normalizePhone(account));

    return data(res, {
      exists: Boolean(user),
      hasPassword: Boolean(user && user.passwordHash),
      type: isEmail ? 'email' : 'phone',
    });
  });

  /** 通用账号密码登录：自动识别手机号 / 邮箱 */
  app.post('/api/auth/login', (req, res) => {
    const rlLogin = rateLimit(`login:${clientIp(req)}`, 30, 600_000);
    if (!rlLogin.ok) return fail(res, `登录尝试太频繁，请 ${rlLogin.retryAfter} 秒后再试`, 429, 'rate_limited');

    const account = String(req.body?.account || '').trim();
    const password = String(req.body?.password || '');
    if (!account || !password) return fail(res, '请填写账号和密码');
    const user = account.includes('@') ? findByEmail(account) : byPhone(normalizePhone(account));
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return fail(res, '账号或密码不正确', 401, 'bad_credentials');
    }
    if (user.status === 'banned') return fail(res, '账号已被禁用', 403, 'banned');
    return issueLogin(res, user);
  });

  /* ================================================================ */
  /* 重置密码                                                          */
  /* ================================================================ */
  app.post('/api/auth/password/reset', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '');
    const password = String(req.body?.password || '');
    if (password.length < 6) return fail(res, '密码至少 6 位');
    const user = findByEmail(email);
    if (!user) return fail(res, '该邮箱未注册', 404, 'not_found');
    const check = verifyOtp({ target: email, purpose: 'reset', code });
    if (!check.ok) return fail(res, check.reason, 400, 'bad_code');
    users().update(user.id, { passwordHash: hashPassword(password) });
    return data(res, { ok: true });
  });

  /* ================================================================ */
  /* 微信登录                                                          */
  /* ================================================================ */
  app.get('/api/auth/wechat/url', async (req, res) => {
    const mode = String(req.query.mode || 'mp');
    const redirect = String(req.query.redirect || `${oauthBase(req)}/api/wechat/callback`);
    // 用带 HMAC 签名的 state，回调时校验，防登录 CSRF
    const state = String(req.query.state || wechat.makeOAuthState());
    const url = mode === 'open' ? wechat.qrConnectUrl(redirect, state) : wechat.mpOAuthUrl(redirect, state);

    /*
     * 公众号网页登录的坑：URL 能生成 ≠ 能用。
     * 微信规定「网页授权」只有**已认证服务号**支持，未认证账号从根上不支持，
     * 配置全填对也会在微信里报错或直接没反应。
     * 所以这里先查真实认证状态，不可用就明确告知，别让用户点了没反应。
     */
    let verify = null;
    if (mode === 'mp') {
      try {
        verify = await wechatStatus.getAccountVerify();
      } catch {
        verify = null;
      }
    }

    const mpBlocked = mode === 'mp' && verify && verify.webAuthAvailable === false;

    /*
     * 诊断日志：排查「微信登录报 10003」时，这里能回答两个问题：
     *   ① redirect_uri 用的是哪个域名（微信就是拿它跟后台白名单比对）
     *   ② 请求来自哪个主机、是不是真的在微信里点的
     */
    try {
      const ua = String(req.headers['user-agent'] || '');
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      console.log(
        '[wechat-oauth] generate uri=%s mode=%s host=%s inWechat=%s ip=%s',
        String(redirect).replace(/^https?:\/\//, '').slice(0, 60),
        mode,
        host,
        /MicroMessenger/i.test(ua),
        clientIp(req),
      );
    } catch {
      /* 日志失败不影响主流程 */
    }

    return data(res, {
      mode,
      url,
      ready: Boolean(url) && !mpBlocked,
      status: wechat.status(),
      demoAvailable: config.wechat.demoMode,
      verify,
      blocked: mpBlocked,
      hint: mpBlocked
        ? verify.reason
        : url
          ? ''
          : '未配置微信公众号/开放平台 AppID，可使用「演示登录」体验完整流程',
      // 给用户一个明确的替代方案
      suggestion: mpBlocked
        ? '请先用手机号或邮箱登录。公众号完成微信认证（300 元/年）后即可开启微信登录。'
        : '',
    });
  });

  /* ---------------------------------------------------------------- */
  /* 微信扫码登录（二维码中转，不需要开放平台）                          */
  /* ---------------------------------------------------------------- */

  /** PC 端：申请一张扫码票据，返回二维码内容 */
  app.post('/api/auth/wechat/qr/create', (req, res) => {
    if (!wechat.status().mp) {
      return fail(res, '还没配置公众号 AppID / AppSecret', 400, 'wechat_not_configured');
    }
    const { ticket, ttl } = wechat.issueLoginQrTicket();
    const scanUrl = `${baseUrl(req)}/api/auth/wechat/qr/scan?t=${ticket}`;
    return data(res, {
      ticket,
      ttl,
      scanUrl,
      qr: `${baseUrl(req)}/api/share/qrcode?text=${encodeURIComponent(scanUrl)}&size=360`,
    });
  });

  /** PC 端：轮询票据状态，拿到 token 即登录成功 */
  app.get('/api/auth/wechat/qr/poll', (req, res) => {
    const t = wechat.getLoginQrTicket(req.query.t);
    if (!t) return data(res, { state: 'invalid' });
    if (t.state === 'done' && t.token) {
      // 把 token 也写进 cookie，PC 刷新后仍是登录态
      setAuthCookie(res, t.token);
    }
    return data(res, t);
  });

  /** 手机扫码后落到这里：转给公众号 OAuth，state 里带上票据 */
  app.get('/api/auth/wechat/qr/scan', (req, res) => {
    const ticket = String(req.query.t || '');
    if (!ticket) return res.redirect('/#/login?wechat=bad_qr');
    const t = wechat.getLoginQrTicket(ticket);
    if (!t || t.state === 'expired') {
      return res.redirect('/#/login?wechat=qr_expired');
    }
    const redirect = `${oauthBase(req)}/api/wechat/callback`;
    const url = wechat.mpOAuthUrl(redirect, `qr:${ticket}`);
    return res.redirect(url);
  });

  app.post('/api/auth/wechat/login', async (req, res) => {
    const code = String(req.body?.code || '');
    const mode = String(req.body?.mode || 'mp');
    if (!code) return fail(res, '缺少微信授权 code');

    let info;
    try {
      const tokenInfo = mode === 'open' ? await wechat.exchangeOpenCode(code) : await wechat.exchangeMpCode(code);
      const profile = await wechat.fetchWechatUser(tokenInfo.accessToken, tokenInfo.openid);
      info = { ...tokenInfo, ...(profile || {}) };
    } catch (err) {
      return fail(res, err.message || '微信授权失败', 400, 'wechat_failed');
    }

    let user = findByWechat(info.openid, info.unionid);
    let created = false;
    if (!user) {
      user = createUser({
        wechatOpenId: info.openid,
        wechatUnionId: info.unionid || '',
        nickname: ensureNicknameUnique(info.nickname || '微信用户'),
        avatar: info.avatar || '',
        city: info.city || '',
        company: str(req.body?.company, 100),
        profession: str(req.body?.profession, 60),
        industry: str(req.body?.industry, 60),
        accountType: str(req.body?.accountType, 20),
      });
      created = true;
      applyInvite(user, req.body?.ref || req.body?.invite);
    } else {
      const patch = {};
      if (info.avatar && !user.avatar) patch.avatar = info.avatar;
      if (info.nickname && !user.nickname) patch.nickname = info.nickname;
      if (Object.keys(patch).length) users().update(user.id, patch);
    }
    users().update(user.id, { settings: { ...user.settings, wechatBind: true } });
    return issueLogin(res, users().get(user.id), { created });
  });

  /** 演示登录：未配置微信 AppID 时用来完整体验流程 */
  app.post('/api/auth/wechat/demo', (req, res) => {
    if (!config.wechat.demoMode) return fail(res, '演示登录已关闭', 403, 'disabled');
    const nickname = String(req.body?.nickname || '').trim() || `微信演示用户${Math.floor(Math.random() * 9000 + 1000)}`;
    const fakeOpenId = `demo_${Date.now().toString(36)}`;
    const user = createUser({
      wechatOpenId: fakeOpenId,
      nickname: ensureNicknameUnique(nickname),
      avatar: '',
      company: str(req.body?.company, 100),
      profession: str(req.body?.profession, 60),
      industry: str(req.body?.industry, 60),
      city: str(req.body?.city, 60),
    });
    users().update(user.id, { settings: { ...user.settings, wechatBind: true } });
    return issueLogin(res, users().get(user.id), { created: true, demo: true });
  });

  /* ================================================================ */
  /* 抖音登录 / 注册                                                   */
  /* ================================================================ */

  /** 授权跳转地址 + 配置状态（前端拿 url 直接跳，或据此显示演示入口） */
  app.get('/api/auth/douyin/url', (req, res) => {
    const redirect = String(
      req.query.redirect || config.douyin?.redirectUri || `${baseUrl(req)}/api/douyin/callback`,
    );
    const state = String(req.query.state || Math.random().toString(36).slice(2));
    const url = douyin.oauthUrl(redirect, state);
    return data(res, {
      url,
      ready: Boolean(url),
      redirect,
      state,
      status: douyin.status(),
      demoAvailable: Boolean(config.douyin?.demoMode),
      hint: url ? '' : '未配置抖音开放平台应用（DOUYIN_CLIENT_KEY / SECRET），可使用「演示登录」体验完整流程',
    });
  });

  /** code 换登录态；抖音没注册过的手机号会自动建号 */
  app.post('/api/auth/douyin/login', async (req, res) => {
    const code = String(req.body?.code || '');
    if (!code) return fail(res, '缺少抖音授权 code');

    let info;
    try {
      const tk = await douyin.exchangeCode(code);
      const profile = await douyin.fetchUser(tk.accessToken, tk.openId).catch(() => null);
      info = { ...tk, ...(profile || {}) };
    } catch (err) {
      return fail(res, err.message || '抖音授权失败', 400, 'douyin_failed');
    }

    let user = findByDouyin(info.openId, info.unionId);
    let created = false;
    if (!user) {
      user = createUser({
        douyinOpenId: info.openId,
        douyinUnionId: info.unionId || '',
        douyinNickname: info.nickname || '',
        nickname: ensureNicknameUnique(info.nickname || '抖音用户'),
        avatar: info.avatar || '',
        city: info.city || '',
        company: str(req.body?.company, 100),
        profession: str(req.body?.profession, 60),
        industry: str(req.body?.industry, 60),
        accountType: str(req.body?.accountType, 20),
      });
      created = true;
      applyInvite(user, req.body?.ref || req.body?.invite);
    } else {
      const patch = {};
      if (info.avatar && !user.avatar) patch.avatar = info.avatar;
      if (info.nickname && !user.nickname) patch.nickname = info.nickname;
      if (info.nickname) patch.douyinNickname = info.nickname;
      if (Object.keys(patch).length) users().update(user.id, patch);
    }

    const fresh = users().get(user.id);
    users().update(user.id, {
      douyinBoundAt: new Date().toISOString(),
      settings: { ...(fresh?.settings || {}), douyinBind: true },
    });
    return issueLogin(res, users().get(user.id), { created });
  });

  /** 演示登录：未配置抖音应用时用来完整体验流程（与微信演示一致） */
  app.post('/api/auth/douyin/demo', (req, res) => {
    if (!config.douyin?.demoMode) return fail(res, '演示登录已关闭', 403, 'disabled');
    const nickname =
      String(req.body?.nickname || '').trim() || `抖音演示用户${Math.floor(Math.random() * 9000 + 1000)}`;
    const fakeOpenId = `demo_dy_${Date.now().toString(36)}`;
    const user = createUser({
      douyinOpenId: fakeOpenId,
      douyinNickname: nickname,
      nickname: ensureNicknameUnique(nickname),
      avatar: '',
      company: str(req.body?.company, 100),
      profession: str(req.body?.profession, 60),
      industry: str(req.body?.industry, 60),
      city: str(req.body?.city, 60),
    });
    users().update(user.id, {
      douyinBoundAt: new Date().toISOString(),
      settings: { ...user.settings, douyinBind: true },
    });
    return issueLogin(res, users().get(user.id), { created: true, demo: true });
  });

  /* ================================================================ */
  /* 绑定微信（已有账号点一下就把微信挂上去，不用重新注册）               */
  /* ================================================================ */

  /** 当前账号的微信绑定状态 */
  app.get('/api/users/me/wechat', (req, res) => {
    const user = mustAuth(req);
    return data(res, {
      bound: Boolean(user.wechatOpenId || user.wechatUnionId),
      nickname: user.wechatNickname || '',
      openidMasked: maskOpenId(user.wechatOpenId),
      hasUnionId: Boolean(user.wechatUnionId),
      boundAt: user.wechatBoundAt || null,
      wechatId: user.wechatId || '',
      // 解绑后必须还能登录，否则等于把用户锁在门外
      canUnbind: Boolean(user.phone || (user.email && user.passwordHash)),
      canLoginByPhone: Boolean(user.phone),
      canLoginByPassword: Boolean(user.email && user.passwordHash),
      status: wechat.status(),
      demoAvailable: config.wechat.demoMode,
    });
  });

  /** 生成绑定用的微信授权地址（需登录，state 走一次性票据） */
  app.get('/api/auth/wechat/bind/url', (req, res) => {
    const user = mustAuth(req);
    const mode = String(req.query.mode || 'mp');
    const state = wechat.issueBindTicket(user.id, mode);
    const redirect = String(req.query.redirect || `${baseUrl(req)}/api/wechat/bind/callback`);
    const url = mode === 'open' ? wechat.qrConnectUrl(redirect, state) : wechat.mpOAuthUrl(redirect, state);
    return data(res, {
      mode,
      url,
      state,
      ready: Boolean(url),
      status: wechat.status(),
      demoAvailable: config.wechat.demoMode,
      hint: url
        ? ''
        : '未配置微信公众号 / 开放平台 AppID，可先用「模拟绑定」体验完整流程',
    });
  });

  /** 微信 OAuth 回跳：绑定完成后跳回前端页面 */
  app.get('/api/wechat/bind/callback', async (req, res) => {
    const ticket = wechat.takeBindTicket(req.query.state);
    if (!ticket) return res.redirect(`/#/bind-wechat?err=${encodeURIComponent('绑定链接已失效，请重新发起')}`);
    const code = String(req.query.code || '');
    if (!code) return res.redirect(`/#/bind-wechat?err=${encodeURIComponent('微信未返回授权码')}`);
    try {
      const info = await resolveWechatInfo(code, ticket.mode);
      const err = applyWechatBind(ticket.userId, info);
      if (err) return res.redirect(`/#/bind-wechat?err=${encodeURIComponent(err)}`);
      return res.redirect('/#/bind-wechat?ok=1');
    } catch (e) {
      return res.redirect(`/#/bind-wechat?err=${encodeURIComponent(e.message || '绑定失败')}`);
    }
  });

  /** 微信内网页授权拿到 code 后直接提交绑定 */
  app.post('/api/auth/wechat/bind', async (req, res) => {
    const user = mustAuth(req);
    const code = String(req.body?.code || '');
    const mode = String(req.body?.mode || 'mp');
    if (!code) return fail(res, '缺少微信授权 code');
    try {
      const info = await resolveWechatInfo(code, mode);
      const err = applyWechatBind(user.id, info);
      if (err) return fail(res, err, 409, 'conflict');
      return data(res, {
        user: selfUser(users().get(user.id)),
        bound: true,
        openidMasked: maskOpenId(info.openid),
      });
    } catch (e) {
      return fail(res, e.message || '微信授权失败', 400, 'wechat_failed');
    }
  });

  /** 模拟绑定：未配置公众号时用于体验完整流程 */
  app.post('/api/auth/wechat/bind/demo', (req, res) => {
    const user = mustAuth(req);
    if (!config.wechat.demoMode) return fail(res, '演示模式已关闭', 403, 'disabled');

    // 允许指定 openid 以便复现「同一个微信绑两个账号」的冲突场景。
    // 只接受 demo_ 前缀，真实微信 openid 无法借此伪造。
    const wanted = String(req.body?.openid || '').trim();
    const openid = wanted.startsWith('demo_')
      ? wanted.slice(0, 60)
      : `demo_bind_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    const info = {
      openid,
      unionid: '',
      nickname: String(req.body?.nickname || '微信用户').trim().slice(0, 40) || '微信用户',
      avatar: '',
    };
    const err = applyWechatBind(user.id, info);
    if (err) return fail(res, err, 409, 'conflict');
    return data(res, {
      user: selfUser(users().get(user.id)),
      bound: true,
      demo: true,
      openid,
      openidMasked: maskOpenId(openid),
    });
  });

  /** 解绑微信 */
  app.post('/api/auth/wechat/unbind', (req, res) => {
    const user = mustAuth(req);
    if (!user.wechatOpenId && !user.wechatUnionId) return fail(res, '尚未绑定微信');
    if (!user.phone && !(user.email && user.passwordHash)) {
      return fail(res, '解绑后你将无法登录，请先绑定手机号或设置邮箱密码');
    }
    const updated = users().update(user.id, {
      wechatOpenId: '',
      wechatUnionId: '',
      wechatBoundAt: null,
      settings: { ...user.settings, wechatBind: false },
    });
    return data(res, { user: selfUser(updated), bound: false });
  });

  /* ================================================================ */
  /* 账号绑定：邮箱 / 通讯地址 / 公众号 / 抖音                            */
  /* ================================================================ */

  /** 汇总当前用户的所有绑定状态 */
  app.get('/api/users/me/bindings', (req, res) => {
    const user = mustAuth(req);
    return data(res, {
      bindings: bindingsSvc.bindingsOf(user),
      mailConfigured: mailConfigured(),
      wechatConfigured: Boolean(config.wechat.appId),
      douyinConfigured: Boolean(config.douyin?.clientKey),
    });
  });

  /** 发送邮箱绑定验证码 */
  app.post('/api/users/me/email/send-code', async (req, res) => {
    const user = mustAuth(req);
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, '请输入正确的邮箱');

    const other = bindingsSvc.emailTakenByOther(email, user.id);
    if (other) return fail(res, '该邮箱已被其他账号绑定', 409, 'exists');

    const rl = rateLimit(`bindmail:${clientIp(req)}:${email}`, 5, 60_000);
    if (!rl.ok) return fail(res, `发送过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const { code } = issueOtp({ target: email, purpose: 'bind', channel: 'email' });
    const tpl = mailTemplates().otp(code, '绑定邮箱');
    /*
     * 发信失败要区分两种原因，原来一律报「未配置 SMTP」是误导：
     *   ① 真没配 SMTP   → sendMail 返回 mode='demo'（自己会写 outbox）
     *   ② 配了但被拒    → sendMail 抛错（例：QQ 对不存在的地址回 550）
     * 第 ② 种若照旧说「未配置」，运维会去查配置（其实没问题），
     * 而真正原因是收件地址无效 —— 排查方向整个被带偏。
     */
    let mailResult = { mode: 'demo' };
    let sendError = '';
    try {
      mailResult = await sendMail({ to: email, ...tpl });
    } catch (err) {
      sendError = String((err && err.message) || err);
      console.error('[mail] 发送失败:', sendError);
    }
    return data(res, {
      ok: true,
      email,
      ttl: 300,
      mode: sendError ? 'failed' : mailResult.mode || 'demo',
      ...(sendError
        ? { sendError, tip: `邮件发送失败：${sendError.slice(0, 80)}` }
        : {}),
      ...(!sendError && mailResult.mode === 'demo'
        ? { demoCode: code, tip: '未配置 SMTP，验证码直接返回' }
        : {}),
    });
  });

  /** 校验验证码并绑定邮箱 */
  app.post('/api/users/me/email/bind', (req, res) => {
    const user = mustAuth(req);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, '请输入正确的邮箱');
    if (!code) return fail(res, '请输入验证码');

    const other = bindingsSvc.emailTakenByOther(email, user.id);
    if (other) return fail(res, '该邮箱已被其他账号绑定', 409, 'exists');

    const check = verifyOtp({ target: email, purpose: 'bind', code });
    if (!check.ok) return fail(res, check.reason, 400, 'bad_code');

    const updated = bindingsSvc.setEmailVerified(user.id, email);
    return data(res, {
      user: selfUser(updated),
      bindings: bindingsSvc.bindingsOf(updated),
      bound: true,
    });
  });

  /** 解绑邮箱 */
  app.post('/api/users/me/email/unbind', (req, res) => {
    const user = mustAuth(req);
    if (!user.email) return fail(res, '尚未绑定邮箱');
    const updated = bindingsSvc.unbindEmail(user.id);
    return data(res, { user: selfUser(updated), bindings: bindingsSvc.bindingsOf(updated) });
  });

  /** 保存通讯地址（快递用） */
  app.put('/api/users/me/address', (req, res) => {
    const user = mustAuth(req);
    try {
      const address = bindingsSvc.setAddress(user.id, req.body || {});
      const updated = users().get(user.id);
      return data(res, { address, user: selfUser(updated), bindings: bindingsSvc.bindingsOf(updated) });
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code);
      throw err;
    }
  });

  /** 清空通讯地址 */
  app.post('/api/users/me/address/clear', (req, res) => {
    const user = mustAuth(req);
    const address = bindingsSvc.clearAddress(user.id);
    return data(res, { address, bindings: bindingsSvc.bindingsOf(users().get(user.id)) });
  });

  /** 绑定公众号（未配置时走演示模式） */
  app.post('/api/users/me/bind/mp', (req, res) => {
    const user = mustAuth(req);
    const configured = Boolean(config.wechat.appId);
    const mode = configured ? 'oauth' : 'demo';
    if (!configured && !config.wechat.demoMode) {
      return fail(res, '公众号绑定暂未开放（未配置 WECHAT_APP_ID）', 403, 'disabled');
    }
    const mp = bindingsSvc.bindMp(user.id, {
      openId: str(req.body?.openId, 80),
      nickname: str(req.body?.nickname, 40) || (configured ? '公众号用户' : '公众号演示用户'),
      avatar: str(req.body?.avatar, 500),
      subscribed: bool(req.body?.subscribed),
      mode,
    });
    const updated = users().get(user.id);
    return data(res, { user: selfUser(updated), bindings: bindingsSvc.bindingsOf(updated), mp, mode });
  });

  /** 绑定抖音（未接入开放平台时按抖音号手工绑定） */
  app.post('/api/users/me/bind/douyin', (req, res) => {
    const user = mustAuth(req);
    const configured = Boolean(config.douyin?.clientKey);
    try {
      const douyin = bindingsSvc.bindDouyin(user.id, {
        openId: str(req.body?.openId, 80),
        nickname: str(req.body?.nickname, 40),
        avatar: str(req.body?.avatar, 500),
        douyinId: str(req.body?.douyinId, 60),
        mode: configured ? 'oauth' : 'manual',
      });
      const updated = users().get(user.id);
      return data(res, { user: selfUser(updated), bindings: bindingsSvc.bindingsOf(updated), douyin });
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code);
      throw err;
    }
  });

  /** 统一解绑 */
  app.post('/api/users/me/bind/:type/unbind', (req, res) => {
    const user = mustAuth(req);
    const type = String(req.params.type || '');
    try {
      const updated = bindingsSvc.unbind(user.id, type);
      if (!updated) return fail(res, '用户不存在', 404, 'not_found');
      return data(res, { user: selfUser(updated), bindings: bindingsSvc.bindingsOf(updated) });
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code);
      throw err;
    }
  });

  /* ================================================================ */
  /* 会话                                                              */
  /* ================================================================ */
  app.get('/api/auth/me', (req, res) => {
    const user = currentUser(req);
    if (!user) return data(res, { user: null });

    /*
     * 自动登录的补位：
     *
     * 前端把 token 放在 localStorage，但微信内置浏览器（尤其 iOS WKWebView）
     * 会不定期清掉 localStorage，而 cookie 往往还在。
     * 这时候前端以为没登录，其实 cookie 完全有效 —— 用户就得重新登录一次。
     *
     * 所以：如果这次是靠 cookie 认出来的（请求头没带 Bearer），
     * 就顺手发一个新 token 回去，前端把它写回 localStorage。
     * 一次 me 请求同时修好"登录态"和"持久化"两件事。
     */
    const viaCookie = !String(req.headers.authorization || '').startsWith('Bearer ');
    let freshToken;
    if (viaCookie) {
      // 用 cookie 恢复 localStorage 时沿用原到期时间，自动登录总时长不超过 48 小时
      const payload = verifyToken(readToken(req));
      const nowSec = Math.floor(Date.now() / 1000);
      const maxSec = Math.round(config.sessionDays * 86400);
      const exp = payload && Number(payload.exp) ? Number(payload.exp) : nowSec + maxSec;
      const remainSec = Math.min(maxSec, Math.max(60, exp - nowSec));
      freshToken = signToken({ uid: user.id }, remainSec / 86400);
      setAuthCookie(res, freshToken, remainSec / 86400);
    }

    return data(res, {
      user: selfUser(user),
      ...(freshToken ? { token: freshToken } : {}),
      stats: listingsSvc.statsFor(user.id),
      unread: notifySvc.unreadCount(user.id),
      wechat: wechat.status(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearAuthCookie(res);
    return data(res, { ok: true });
  });

  /* ================================================================ */
  /* 用户资料                                                          */
  /* ================================================================ */
  app.get('/api/users/me', (req, res) => {
    const user = mustAuth(req);
    return data(res, {
      user: selfUser(user),
      stats: listingsSvc.statsFor(user.id),
      unread: notifySvc.unreadCount(user.id),
      following: notifySvc.followingOf(user.id).length,
      rooms: chatSvc.listRooms(user.id).length,
    });
  });

  /*
   * 注销账号（公安安全评估第 4 项「个人信息保护」）。
   * 要求前端传 confirm="注销" 二次确认，避免误触。
   */
  app.post('/api/users/me/close', (req, res) => {
    const user = mustAuth(req);
    const confirm = String(req.body?.confirm || '').trim();
    if (confirm !== '注销') {
      return fail(res, '请回复「注销」二字以确认', 400, 'confirm_required');
    }
    // 个人 AI 人像设置（照片 / 语音 / 人像）随账号注销一并清除
    try { shortVideoProfileSvc.deleteProfile(user.id); } catch { /* ignore */ }
    const r = closeAccount(user, { reason: str(req.body?.reason, 200) });
    // 停用该用户已发布的内容，避免注销后内容继续对外传播
    let hidden = 0;
    try {
      for (const l of db.collection('listings').all()) {
        if (l.ownerId === user.id && l.status === 'published') {
          db.collection('listings').update(l.id, { status: 'hidden', hiddenAt: new Date().toISOString() });
          hidden += 1;
        }
      }
    } catch (err) {
      console.warn('[close-account] 隐藏内容失败:', err.message);
    }
    return data(res, {
      closed: true,
      hiddenListings: hidden,
      note: '账号已注销，个人身份信息已清除，已发布内容已停止公开。',
    });
  });

  app.put('/api/users/me', (req, res) => {
    const user = mustAuth(req);
    const b = req.body || {};
    const patch = {};
    const textFields = ['nickname', 'company', 'profession', 'industry', 'city', 'bio', 'website', 'wechatId', 'realName'];
    /*
     * 内容安全：用户账号的昵称与简介（公安安全评估第 3 项点名字段）。
     * 昵称是公开标识，简介可写 2000 字，都是违法信息的常见载体。
     */
    try {
      contentGuard.assertCleanFields({
        昵称: String(b.nickname || ''),
        简介: String(b.bio || ''),
        企业: String(b.company || ''),
        职业: String(b.profession || ''),
      });
    } catch (err) {
      contentGuard.logViolation({
        scene: 'profile', action: 'blocked', hits: err.hits || [],
        text: `${b.nickname || ''} ${b.bio || ''}`.slice(0, 200),
        actor: user, ip: clientIp(req),
      }).catch(() => {});
      throw err;
    }
    for (const f of textFields) if (b[f] !== undefined) patch[f] = str(b[f], f === 'bio' ? 2000 : 200);
    if (b.phone !== undefined) {
      const p = normalizePhone(b.phone);
      if (p && !/^\d{11}$/.test(p)) return fail(res, '请输入 11 位手机号');
      const other = p ? users().findOne((u) => u.phone === p && u.id !== user.id) : null;
      if (other) return fail(res, '该手机号已被其他账号绑定', 409, 'exists');
      patch.phone = p;
    }
    if (b.email !== undefined && b.email) {
      const e = String(b.email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return fail(res, '邮箱格式不正确');
      const other = users().findOne((u) => u.email === e && u.id !== user.id);
      if (other) return fail(res, '该邮箱已被其他账号绑定', 409, 'exists');
      patch.email = e;
    }
    if (b.logo !== undefined) patch.logo = str(b.logo, 500);
    if (b.avatar !== undefined) patch.avatar = str(b.avatar, 500);
    if (b.industryIds !== undefined) patch.industryIds = list(b.industryIds).slice(0, 10);
    if (b.cityIds !== undefined) patch.cityIds = list(b.cityIds).slice(0, 20);
    if (b.settings !== undefined && typeof b.settings === 'object') {
      patch.settings = { ...user.settings, ...b.settings };
    }
    const updated = users().update(user.id, patch);
    return data(res, { user: selfUser(updated) });
  });

  /** 上传头像 / logo / 名片 / 企业介绍 PPT 或视频 */
  app.post('/api/users/me/assets', async (req, res) => {
    const user = mustAuth(req);
    const saved = await saveUploads(req, { ownerId: user.id });
    if (!saved.length) return fail(res, '没有收到文件');
    const patch = {};
    const cards = [...(user.cards || [])];
    const deck = [...(user.companyDeck || [])];

    for (const f of saved) {
      const role = f.role || 'attachment';
      if (role === 'avatar' || f.kind === 'image' && role === 'logo') patch.logo = f.url;
      if (role === 'avatar') patch.avatar = f.url;
      if (role === 'logo') patch.logo = f.url;
      if (role === 'card' || role === 'business_card') cards.push({ fileId: f.id, url: f.url, name: f.name, kind: f.kind });
      if (role === 'deck' || role === 'company_deck' || f.kind === 'ppt' || f.kind === 'pdf' || f.kind === 'video') {
        deck.push({ fileId: f.id, url: f.url, name: f.name, kind: f.kind, meta: f.meta });
      }
      if (f.kind === 'image' && role === 'attachment' && !patch.avatar) patch.avatar = f.url;
    }
    patch.cards = cards;
    patch.companyDeck = deck;
    const updated = users().update(user.id, patch);
    return data(res, { user: selfUser(updated), files: saved.map(filePublic) }, 201);
  });

  app.delete('/api/users/me/assets/:fileId', (req, res) => {
    const user = mustAuth(req);
    const fid = req.params.fileId;
    const cards = (user.cards || []).filter((c) => c.fileId !== fid);
    const deck = (user.companyDeck || []).filter((c) => c.fileId !== fid);
    const updated = users().update(user.id, { cards, companyDeck: deck });
    return data(res, { user: selfUser(updated) });
  });

  /* ================================================================ */
  /* 企业资质认证                                                       */
  /* ================================================================ */
  app.post('/api/users/me/qualification', async (req, res) => {
    const user = mustAuth(req);
    const saved = await saveUploads(req, { ownerId: user.id, role: 'qualification' });
    const b = req.body || {};
    const types = list(b.types);
    const existing = user.qualification?.files || [];
    const files = [...existing, ...saved.map((f) => ({ fileId: f.id, url: f.url, name: f.name, kind: f.kind }))];

    if (!files.length && !b.companyName) return fail(res, '请上传资质文件或填写企业名称');

    const qualification = {
      status: 'pending',
      companyName: str(b.companyName || user.company, 120),
      creditCode: str(b.creditCode, 40),
      legalPerson: str(b.legalPerson, 40),
      contact: str(b.contact || user.nickname, 40),
      contactPhone: str(b.contactPhone || user.phone, 30),
      types,
      files,
      note: str(b.note, 500),
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
      reviewerNote: '',
    };
    const updated = users().update(user.id, { qualification });
    for (const admin of users().find((u) => u.isAdmin)) {
      notifySvc.notify({
        userId: admin.id,
        type: 'system',
        title: `新的企业资质待审核：${qualification.companyName || user.nickname}`,
        body: `提交人 ${user.nickname}，资质类型 ${types.join('、') || '未选择'}`,
        link: `/#/admin`,
      });
    }
    return data(res, { user: selfUser(updated), qualification }, 201);
  });

  app.get('/api/users/me/qualification', (req, res) => {
    const user = mustAuth(req);
    return data(res, {
      qualification: user.qualification || { status: 'none', files: [] },
      isVerified: Boolean(user.verified || user.qualification?.status === 'approved'),
    });
  });

  /* ================================================================ */
  /* 实名认证：个人身份证 / 企业营业执照 + AI 征信审核                    */
  /* ================================================================ */

  /** 认证表单的字段与选项定义（前端直接照着渲染） */
  app.get('/api/verification/meta', (req, res) => {
    return data(res, {
      accountTypes: Object.entries(verifySvc.ACCOUNT_TYPES).map(([value, label]) => ({ value, label })),
      statuses: verifySvc.VERIFY_STATUS,
      riskLevels: verifySvc.RISK_LEVELS,
      reviewModes: verifySvc.REVIEW_MODES,
      personal: {
        label: '个人认证',
        desc: '填写本人真实姓名与身份证号，并上传身份证正反面照片。',
        fields: [
          { key: 'realName', label: '真实姓名', placeholder: '与身份证一致', required: true },
          { key: 'idNumber', label: '身份证号', placeholder: '18 位身份证号码', required: true },
        ],
        files: [
          { key: 'idFront', label: '身份证人像面', required: true },
          { key: 'idBack', label: '身份证国徽面', required: true },
        ],
      },
      company: {
        label: '企业 / 机构认证',
        desc:
          '填写机构信息并上传营业执照或执业许可证（律师事务所、会计师事务所等专业机构），'
          + '系统会做 AI 征信审核。',
        fields: [
          { key: 'companyName', label: '机构名称', placeholder: '与营业执照 / 执业许可证一致', required: true },
          {
            key: 'creditCode',
            label: '统一社会信用代码',
            placeholder: '18 位（执照或执业许可证上的代码）',
            required: true,
          },
          { key: 'legalPerson', label: '法定代表人 / 负责人', placeholder: '律所填负责人', required: true },
          { key: 'regCapital', label: '注册资本 / 开办资金', placeholder: '如 5000 万元' },
          { key: 'foundedAt', label: '成立日期', placeholder: '如 2015-06-01' },
          { key: 'address', label: '注册地址 / 执业场所' },
          { key: 'scope', label: '经营范围 / 执业范围', multiline: true },
        ],
        files: [{ key: 'license', label: '营业执照 / 执业许可证照片', required: true }],
      },
      creditNote:
        'AI 征信审核依据的是您提交的材料本身（代码校验位、字段一致性、经营范围匹配、风险关键词），'
        + '并非外部征信机构查询结果。',
    });
  });

  app.get('/api/users/me/verification', (req, res) => {
    const user = mustAuth(req);
    return data(res, { verification: verifySvc.verificationSummary(user) });
  });

  app.post('/api/users/me/verification', async (req, res) => {
    const user = mustAuth(req);
    const b = req.body || {};
    const type = str(b.type, 20);
    if (!verifySvc.ACCOUNT_TYPES[type]) return fail(res, '请选择认证类型（个人 / 企业）');

    const saved = await saveUploads(req, { ownerId: user.id, role: 'verification' });

    // 上传的文件按 fileFields 的顺序映射到表单槽位（idFront / idBack / license）
    let slots = b.fileFields;
    if (typeof slots === 'string') {
      try { slots = JSON.parse(slots); } catch { slots = []; }
    }
    if (!Array.isArray(slots)) slots = [];

    const files = {};
    saved.forEach((f, i) => {
      const slot = ['idFront', 'idBack', 'license'].includes(slots[i]) ? slots[i] : '';
      if (slot && !files[slot]) files[slot] = f.id;
    });
    // 也支持直接传已上传文件的 ID（前端先调 /api/files 再提交）
    for (const slot of ['idFront', 'idBack', 'license']) {
      const direct = str(b[`${slot}FileId`], 60);
      if (direct && !files[slot]) files[slot] = direct;
    }
    // 兜底：只传了文件但没标字段名
    if (saved.length && !Object.keys(files).length) {
      if (type === 'personal') {
        files.idFront = saved[0].id;
        if (saved[1]) files.idBack = saved[1].id;
      } else {
        files.license = saved[0].id;
      }
    }

    const result = await verifySvc.submitVerification(user, { type, data: b, files });

    // 需要人工复核的，通知管理员
    if (result.verification.status === 'pending') {
      for (const admin of users().find((u) => u.isAdmin)) {
        notifySvc.notify({
          userId: admin.id,
          type: 'system',
          title: `新的${verifySvc.ACCOUNT_TYPES[type]}认证待复核`,
          body: `${user.nickname} 提交了认证材料，AI 审核结果：${verifySvc.RISK_LEVELS[result.review?.riskLevel] || ''} ${result.review?.score ?? ''} 分`,
          link: `/#/admin`,
          meta: { userId: user.id, kind: 'verification' },
        });
      }
    }

    // 通知本人结果
    notifySvc.notify({
      userId: user.id,
      type: 'system',
      title:
        result.verification.status === 'approved'
          ? `认证通过：${verifySvc.ACCOUNT_TYPES[type]}`
          : result.verification.status === 'rejected'
            ? `认证未通过：${verifySvc.ACCOUNT_TYPES[type]}`
            : '认证已提交，等待人工复核',
      body: result.review?.summary || '',
      link: `/#/verify`,
    });

    return data(res, {
      user: selfUser(result.user),
      verification: verifySvc.verificationSummary(result.user),
      review: result.review,
      mode: result.mode || (result.verification.status === 'approved' ? 'auto' : 'manual'),
      files: saved.map(filePublic),
    }, 201);
  });

  /** 管理员人工复核认证 */
  app.post('/api/users/:id/verification/review', (req, res) => {
    const admin = mustAuth(req);
    if (!admin.isAdmin) throw httpError(403, '需要管理员权限');
    const agree = bool(req.body?.agree);
    const note = str(req.body?.note, 500);
    const result = verifySvc.reviewVerification(req.params.id, { agree, note }, admin);
    notifySvc.notify({
      userId: req.params.id,
      type: 'system',
      title: agree ? '认证已通过' : '认证未通过',
      body: note || (agree ? '管理员已通过您的认证。' : '管理员未通过您的认证，请核对材料后重新提交。'),
      link: `/#/verify`,
    });
    return data(res, { user: selfUser(result.user), verification: verifySvc.verificationSummary(result.user) });
  });

  /** 管理员查看待复核列表 */
  app.get('/api/admin/verifications', (req, res) => {
    const admin = mustAuth(req);
    if (!admin.isAdmin) throw httpError(403, '需要管理员权限');
    const status = String(queryOf(req).status || 'pending');
    const items = users()
      .all()
      .filter((u) => u.verification && u.verification.status !== 'none')
      .filter((u) => (status === 'all' ? true : u.verification.status === status))
      .map((u) => ({ user: publicUser(u), verification: verifySvc.verificationSummary(u) }));
    return data(res, { items, total: items.length });
  });

  /* ================================================================ */
  /* 用户目录 / 公开资料                                                */
  /* ================================================================ */
  app.get('/api/users', (req, res) => {
    const q = queryOf(req);
    const kw = String(q.q || '').trim().toLowerCase();
    let items = users().all().filter((u) => u.status !== 'banned');
    if (kw) {
      items = items.filter((u) =>
        [u.nickname, u.company, u.industry, u.profession, u.city]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(kw),
      );
    }
    if (q.industry) items = items.filter((u) => u.industry === q.industry || (u.industryIds || []).includes(q.industry));
    if (q.city) items = items.filter((u) => u.city === q.city);
    if (q.verified === '1') items = items.filter((u) => u.verified || u.qualification?.status === 'approved');
    items.sort((a, b) => (b.stats?.followers || 0) - (a.stats?.followers || 0));
    const total = items.length;
    const page = q.page;
    const pageSize = Math.min(50, q.pageSize);
    return data(res, {
      total,
      page,
      pages: Math.ceil(total / pageSize) || 1,
      items: items.slice((page - 1) * pageSize, page * pageSize).map(publicUser),
    });
  });

  app.get('/api/users/:id', (req, res) => {
    const viewer = authUser(req);
    const user = users().get(req.params.id);
    if (!user || user.status === 'banned') throw httpError(404, '用户不存在');
    const profile = publicUser(user);
    // 已登录用户之间可见联系方式（可在设置中关闭）
    if (viewer) {
      const contact = {
        phone: user.phone || '',
        email: user.email || '',
        wechat: user.wechatId || '',
      };
      if (user.id === viewer.id) profile.contact = contact;
      else if (viewer.id && user.contactVisible !== false) profile.contact = contact;
    }
    profile.followers = notifySvc.followersOf('user', user.id).length;
    profile.following = notifySvc.isFollowing(viewer?.id, 'user', user.id);
    profile.rooms = undefined;
    profile.cards = user.cards || [];
    profile.companyDeck = user.companyDeck || [];
    profile.qualification = user.qualification
      ? { status: user.qualification.status, companyName: user.qualification.companyName, types: user.qualification.types, verifiedAt: user.qualification.reviewedAt }
      : null;
    profile.listings = listingsSvc
      .queryListings({ ownerId: user.id, status: 'published', pageSize: 12 })
      .items;
    return data(res, { user: profile });
  });

  /* ================================================================ */
  /* 关注                                                              */
  /* ================================================================ */
  app.post('/api/follow', (req, res) => {
    const user = mustAuth(req);
    const targetType = String(req.body?.targetType || '');
    const targetId = String(req.body?.targetId || '');
    if (!['listing', 'user', 'industry', 'city', 'company'].includes(targetType)) {
      return fail(res, '不支持的关注类型');
    }
    if (!targetId) return fail(res, '缺少目标');
    const meta = req.body?.meta && typeof req.body.meta === 'object' ? req.body.meta : {};
    const rec = notifySvc.follow(user.id, targetType, targetId, meta);
    return data(res, { following: true, follow: rec });
  });

  app.del('/api/follow', (req, res) => {
    const user = mustAuth(req);
    const targetType = String(req.query.targetType || req.body?.targetType || '');
    const targetId = String(req.query.targetId || req.body?.targetId || '');
    const ok = notifySvc.unfollow(user.id, targetType, targetId);
    return data(res, { following: false, removed: ok });
  });

  app.get('/api/follows', (req, res) => {
    const user = mustAuth(req);
    const type = String(req.query.type || '');
    let items = notifySvc.followingOf(user.id);
    if (type) items = items.filter((f) => f.targetType === type);
    return data(res, {
      items: items.map((f) => {
        if (f.targetType === 'listing') {
          const l = listingsSvc.getListing(f.targetId);
          return { ...f, target: l ? listingsSvc.listingBrief(l) : null };
        }
        if (f.targetType === 'user') return { ...f, target: publicUser(users().get(f.targetId)) };
        return { ...f, target: f.meta || { id: f.targetId, name: f.meta?.name || f.targetId } };
      }),
    });
  });

  /* ================================================================ */
  /* 通知                                                              */
  /* ================================================================ */
  app.get('/api/notifications', (req, res) => {
    const user = mustAuth(req);
    return data(res, {
      items: notifySvc.listNotifications(user.id, {
        unreadOnly: bool(req.query.unread),
        limit: num(req.query.limit, 60),
      }),
      unread: notifySvc.unreadCount(user.id),
    });
  });

  app.get('/api/notifications/unread', (req, res) => {
    const user = mustAuth(req);
    return data(res, notifySvc.notificationStats(user.id));
  });

  app.post('/api/notifications/read', (req, res) => {
    const user = mustAuth(req);
    const ids = list(req.body?.ids);
    return data(res, { updated: notifySvc.markRead(user.id, ids) });
  });

  /* ================================================================ */
  /* 通讯录                                                            */
  /* ================================================================ */
  app.get('/api/contacts', (req, res) => {
    const user = mustAuth(req);
    const items = chatSvc.listContacts(user.id, { q: String(req.query.q || '') });
    return data(res, {
      items: items.map((c) => ({ ...c, isRegistered: Boolean(c.registeredUserId) })),
      total: items.length,
      registered: items.filter((c) => c.registeredUserId).length,
    });
  });

  /**
   * 新建单个联系人（手动录入）
   * 字段：姓名（必填）/ 网名 / 微信账号 / 联系电话 / 公司 / 城市 / 备注
   */
  app.post('/api/contacts', (req, res) => {
    const user = mustAuth(req);
    const b = req.body || {};
    /*
     * 联系人名字不限定中文：网名、英文名、缩写、带空格的「John Smith」都允许。
     * 只填网名、不填姓名也可以 —— 直接用网名当显示名，不让用户被卡住。
     */
    const nickname = str(b.nickname, 60);
    const name = str(b.name, 60) || nickname;
    if (!name) return fail(res, '请填写姓名或网名（中英文都可以）', 400, 'name_required');
    /*
     * 内容安全：联系人姓名与备注（评估第 3 项点名「备注」）。
     */
    try {
      contentGuard.assertCleanFields({
        联系人姓名: name,
        备注: str(b.note, 200),
      });
    } catch (err) {
      contentGuard.logViolation({
        scene: 'contact', action: 'blocked', hits: err.hits || [],
        text: `${name} ${str(b.note, 200)}`.slice(0, 200),
        actor: user, ip: clientIp(req),
      }).catch(() => {});
      throw err;
    }
    const one = {
      name,
      nickname,
      wechat: str(b.wechat, 60),
      phone: String(b.phone || '').replace(/[^\d+]/g, '').slice(0, 30),
      company: str(b.company, 100),
      city: str(b.city, 40),
      note: str(b.note, 200),
    };
    if (!one.phone && !one.wechat) {
      // 只留姓名也可以，但提示一下：以后这类联系人只能按名字找
      // 不做拦截，避免用户被卡住
    }
    const result = chatSvc.importContacts(user.id, { source: 'manual', contacts: [one] });
    /*
     * 同名联系人不再报错：按名字匹配到已有记录时会「更新」而不是「新增」，
     * 用户再存一次同一个人（补个电话/改个公司）应该直接生效，
     * 而不是弹「已存在同名或同号码的联系人」把人挡回去。
     */
    if (!result.imported && !result.updated) {
      return fail(res, '联系人没存进去，请检查姓名后重试', 409, 'duplicate');
    }
    return data(
      res,
      {
        contact: result.contacts[0] || null,
        matched: result.matched,
        updated: result.updated > 0,
      },
      result.imported ? 201 : 200,
    );
  });

  /** 导入微信 / 手机通讯录 */
  app.post('/api/contacts/import', (req, res) => {
    const user = mustAuth(req);
    const source = String(req.body?.source || 'phone');
    const contacts = Array.isArray(req.body?.contacts) ? req.body.contacts : [];
    if (!contacts.length) return fail(res, '没有可导入的联系人');
    const result = chatSvc.importContacts(user.id, { source, contacts });
    return data(res, result, 201);
  });

  app.post('/api/contacts/:id/invite', (req, res) => {
    const user = mustAuth(req);
    // 拉人频次：软监测（硬限在 inviteContact 里按「每日新增私聊对象」计）
    watchAnomaly('invite_user', req, user.id, { user });
    const result = chatSvc.inviteContact(user.id, req.params.id, { message: str(req.body?.message, 300) });
    return data(res, result);
  });

  app.post('/api/contacts/invite-batch', (req, res) => {
    const user = mustAuth(req);
    // 批量拉人是规模化动员的高危动作：一小时最多 3 次批量
    guardRate(`invbatch:${user.id}`, 3, 3600_000, '批量邀请过于频繁，请稍后再试');
    watchAnomaly('invite_user', req, user.id, { user });
    const ids = list(req.body?.ids).slice(0, 50);
    const results = [];
    for (const id of ids) {
      try {
        results.push({ id, ...chatSvc.inviteContact(user.id, id, { message: str(req.body?.message, 300) }) });
      } catch (err) {
        results.push({ id, error: err.message });
      }
    }
    return data(res, { results, invited: results.filter((r) => !r.error).length });
  });

  app.del('/api/contacts/:id', (req, res) => {
    const user = mustAuth(req);
    const c = db.collection('contacts').get(req.params.id);
    if (!c || c.ownerId !== user.id) throw httpError(404, '联系人不存在');
    db.collection('contacts').remove(req.params.id);
    return data(res, { ok: true });
  });

  /* ================================================================ */
  /* 行业订阅（关注行业 / 城市）                                         */
  /* ================================================================ */
  app.get('/api/subscriptions', (req, res) => {
    const user = mustAuth(req);
    const items = notifySvc.followingOf(user.id).filter((f) => ['industry', 'city'].includes(f.targetType));
    return data(res, {
      items: items.map((f) => ({
        ...f,
        name: f.meta?.name || (f.targetType === 'industry' ? HELPER.industryName?.(f.targetId) : f.targetId) || f.targetId,
      })),
      industries: INDUSTRIES.length,
    });
  });
}
