/**
 * 微信集成
 *
 * 覆盖三类能力，全部支持"未配置即降级"：
 *   1. 公众号网页授权登录（snsapi_userinfo）—— 微信内打开直接登录
 *   2. 开放平台扫码登录（snsapi_login）—— PC 端扫码
 *   3. JS-SDK 分享 —— 分享到微信好友 / 朋友圈，支持
 *        · 图片 + 文字 + 二维码（海报分享）
 *        · 链接 + 标题文字（标准 JSSDK 分享）
 *
 * 未配置 AppID 时：/api/auth/wechat/* 走演示模式，直接创建/登录演示账号，
 * 保证平台功能可以完整走通。
 */
import crypto from 'node:crypto';
import { config, wechatConfigured } from '../config.js';
import { httpError } from '../http/app.js';
import { listFiles, looksLikeDocImage } from './files.js';
import { maskContacts } from '../lib/contact-mask.js';

const API = 'https://api.weixin.qq.com';

/* ------------------------------------------------------------------ */
/* 缓存：access_token / jsapi_ticket                                    */
/* ------------------------------------------------------------------ */
const cache = new Map();

function cacheGet(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.value;
}

function cacheSet(key, value, ttlMs) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/* ------------------------------------------------------------------ */
/* OAuth                                                              */
/* ------------------------------------------------------------------ */

/*
 * OAuth state：防 CSRF 的签名串。
 *
 * 原来 state 用的是 Math.random()，而且回调时**没有校验** ——
 * 攻击者可以构造 authorize 链接，把受害者登进自己的账号（登录 CSRF）。
 *
 * 现在改成「随机数 + HMAC 签名」，回调时验签名：
 *   · 无状态存储，多实例部署也能验（不依赖内存）
 *   · 签名用 sessionSecret，攻击者伪造不出来
 *   · 无需过期时间：state 只配合 5 分钟有效的 code 使用，过期 code 本就用不了
 */
function oauthStateKey() {
  return String(config.sessionSecret || config.wechat.appSecret || 'xyll-oauth');
}

/** 生成一个带签名的 state */
export function makeOAuthState() {
  const nonce = crypto.randomBytes(12).toString('hex');
  const sig = crypto
    .createHmac('sha256', oauthStateKey())
    .update(nonce)
    .digest('hex')
    .slice(0, 20);
  return `${nonce}.${sig}`;
}

/**
 * 校验 state 签名。
 * 额外放行两类历史/内部写法，避免老的分享链接直接失效：
 *   · qr:<ticket>  —— 扫码登录票据，由服务端自己签发，走另一个校验路径
 *   · 空字符串      —— 老链接没带 state，按宽松处理（不阻断登录）
 */
export function verifyOAuthState(state) {
  const st = String(state || '').trim();

  /*
   * 空 state 一律拒绝。
   *
   * 这里原来写的是 `if (!st) return { ok: true, legacy: true }`，
   * 理由是"老的分享链接没带 state，别阻断登录"。但那等于把整条 CSRF 防线废掉：
   *   ① 攻击者用自己的微信走一遍授权，拿到自己的 code
   *   ② 把 /api/wechat/callback?code=<自己的code>&state= 发给受害者
   *   ③ 空 state 放行 → 前端用该 code 换 token
   *   ④ 受害者被登进【攻击者的账号】—— 他之后发的信息、绑的邮箱全落到攻击者名下
   *
   * 而且站内所有生成授权链接的地方（/api/auth/wechat/url、扫码登录、绑定）
   * 都带 state：前两者用 makeOAuthState() 签名串，绑定用 issueBindTicket()
   * 的一次性票据（走 takeBindTicket，不经过这里）。
   * 所以「没带 state」只可能是被构造出来的，没有兼容负担。
   */
  if (!st) return { ok: false, reason: 'missing_state' };
  if (st.startsWith('qr:')) return { ok: true, qr: true };
  const [nonce, sig] = st.split('.');
  if (!nonce || !sig) return { ok: false };
  const expect = crypto
    .createHmac('sha256', oauthStateKey())
    .update(nonce)
    .digest('hex')
    .slice(0, 20);
  if (sig.length !== expect.length) return { ok: false };
  try {
    return { ok: crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect)) };
  } catch {
    return { ok: false };
  }
}
export function isWechatReady() {
  return wechatConfigured();
}

export function isOpenPlatformReady() {
  return Boolean(config.wechat.openAppId && config.wechat.openAppSecret);
}

/** 微信公众号网页授权地址（微信内浏览器） */
export function mpOAuthUrl(redirectUri, state = '', scope = 'snsapi_userinfo') {
  if (!config.wechat.appId) return null;
  const q = new URLSearchParams({
    appid: config.wechat.appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    state,
  });
  return `https://open.weixin.qq.com/connect/oauth2/authorize?${q.toString()}#wechat_redirect`;
}

/** 开放平台扫码登录地址（PC） */
export function qrConnectUrl(redirectUri, state = '') {
  if (!isOpenPlatformReady()) return null;
  const q = new URLSearchParams({
    appid: config.wechat.openAppId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'snsapi_login',
    state,
  });
  return `https://open.weixin.qq.com/connect/qrconnect?${q.toString()}#wechat_redirect`;
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw httpError(502, `微信接口返回 ${res.status}`);
  return res.json();
}

export async function exchangeMpCode(code) {
  if (!wechatConfigured()) throw httpError(400, '未配置微信公众号，无法使用微信登录');
  const url = `${API}/sns/oauth2/access_token?appid=${config.wechat.appId}&secret=${config.wechat.appSecret}&code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const data = await getJson(url);
  if (data.errcode) throw httpError(400, `微信授权失败：${data.errmsg}`, 'wechat_auth_failed');
  return {
    accessToken: data.access_token,
    openid: data.openid,
    unionid: data.unionid || '',
    scope: data.scope,
  };
}

export async function exchangeOpenCode(code) {
  if (!isOpenPlatformReady()) throw httpError(400, '未配置微信开放平台，无法扫码登录');
  const url = `${API}/sns/oauth2/access_token?appid=${config.wechat.openAppId}&secret=${config.wechat.openAppSecret}&code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const data = await getJson(url);
  if (data.errcode) throw httpError(400, `微信授权失败：${data.errmsg}`, 'wechat_auth_failed');
  return { accessToken: data.access_token, openid: data.openid, unionid: data.unionid || '' };
}

export async function fetchWechatUser(accessToken, openid) {
  const url = `${API}/sns/userinfo?access_token=${accessToken}&openid=${openid}&lang=zh_CN`;
  const data = await getJson(url);
  if (data.errcode) return null;
  return {
    openid: data.openid,
    nickname: data.nickname,
    avatar: data.headimgurl,
    sex: data.sex,
    city: data.city,
    province: data.province,
    unionid: data.unionid || '',
  };
}

/* ------------------------------------------------------------------ */
/* access_token / jsapi_ticket                                         */
/* ------------------------------------------------------------------ */
export async function getAccessToken() {
  if (!wechatConfigured()) throw httpError(400, '未配置微信公众号');
  const key = 'mp_access_token';
  const cached = cacheGet(key);
  if (cached) return cached;
  const url = `${API}/cgi-bin/token?grant_type=client_credential&appid=${config.wechat.appId}&secret=${config.wechat.appSecret}`;
  const data = await getJson(url);
  if (data.errcode) throw httpError(502, `获取 access_token 失败：${data.errmsg}`);
  cacheSet(key, data.access_token, Math.max(60, (data.expires_in - 300) * 1000));
  return data.access_token;
}

export async function getJsapiTicket() {
  const key = 'jsapi_ticket';
  const cached = cacheGet(key);
  if (cached) return cached;
  const token = await getAccessToken();
  const data = await getJson(`${API}/cgi-bin/ticket/getticket?access_token=${token}&type=jsapi`);
  if (data.errcode) throw httpError(502, `获取 jsapi_ticket 失败：${data.errmsg}`);
  cacheSet(key, data.ticket, Math.max(60, (data.expires_in - 300) * 1000));
  return data.ticket;
}

/** JS-SDK config（wx.config 所需） */
export async function jsSdkConfig(url) {
  if (!wechatConfigured()) return null;
  const ticket = await getJsapiTicket();
  const nonceStr = crypto.randomBytes(8).toString('hex');
  const timestamp = Math.floor(Date.now() / 1000);
  const raw = `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${url}`;
  const signature = crypto.createHash('sha1').update(raw).digest('hex');
  return { appId: config.wechat.appId, timestamp, nonceStr, signature };
}

/** 校验微信服务器推送签名 */
export function verifyServerSignature({ signature, timestamp, nonce, echostr }) {
  if (!config.wechat.token) return { ok: false, reason: '未配置 WECHAT_TOKEN' };
  const arr = [config.wechat.token, timestamp, nonce].sort();
  const hash = crypto.createHash('sha1').update(arr.join('')).digest('hex');
  const ok = hash === signature;
  return { ok, echostr: ok ? echostr : '' };
}

/* ------------------------------------------------------------------ */
/* 分享                                                                */
/* ------------------------------------------------------------------ */
/**
 * 生成分享所需的两套信息：
 *  - image：图片 + 文字 + 二维码（前端用 Canvas 合成海报）
 *  - link ：链接 + 标题文字（JS-SDK / 直接复制）
 */
export function buildSharePayload({ listing, baseUrl }) {
  // 用路径式短链，微信/QQ 抓取时服务端才能吐出项目专属的 title / og 标签
  const url = listing.shareUrl || `${baseUrl}/s/${listing.id}`;
  const title = listing.shareTitle || listing.title || '小鱼来了';

  /* ---------- 项目信息（结构化字段 + AI 提取的关键要素） ---------- */
  const bits = [];

  const city = listing.cities && listing.cities[0] ? listing.cities[0].name : '';
  if (city) {
    bits.push(`📍 ${city.replace(/市$/, '')}`);
  }

  // 类型名：优先中文；如果还是英文 ID 就不显示
  const rawType = String(listing.typeName || '').trim();
  const typeName = /^[\x00-\xff]+$/.test(rawType) ? '' : rawType;
  if (typeName) bits.push(`🤝 ${typeName}`);

  // AI 提取的关键要素（金额、规模、周期等），取前 2 条最能说明问题的
  const facts = (listing.autoInfo && Array.isArray(listing.autoInfo.keyFacts))
    ? listing.autoInfo.keyFacts
    : [];
  const SKIP_LABELS = ['联系人', '联系方式', '电话', '微信'];
  let factCount = 0;
  for (const f of facts) {
    if (factCount >= 2) break;
    const label = String(f.label || '').trim();
    const value = String(f.value || '').trim();
    if (!label || !value) continue;
    if (SKIP_LABELS.some((s) => label.includes(s))) continue;   // 联系方式不进分享文案
    if (value.length > 18) continue;                              // 太长的描述不要
    bits.push(`${label} ${value}`);
    factCount++;
  }

  // 兜底：结构化金额
  if (factCount === 0) {
    const proj = listing.project || {};
    const trade = listing.trade || {};
    const bounty = listing.bounty || {};
    const amount = proj.investAmount || trade.price || bounty.reward || '';
    if (amount) bits.push(`💰 ${amount}`);
  }

  const industry = listing.industries && listing.industries[0] ? listing.industries[0].name : '';
  if (industry && industry !== typeName && bits.length < 4) bits.push(`🏭 ${industry}`);

  /* ---------- 正文摘要（去联系方式） ---------- */
  const rawText = String(listing.text || listing.ai?.summary || '').replace(/\s+/g, ' ').trim();
  const bodySnippet = rawText ? maskContacts(rawText).text.slice(0, 70) : '';

  /* ---------- 组装描述 ---------- */
  let infoLine = bits.join(' · ');
  if (infoLine.length > 60) infoLine = `${infoLine.slice(0, 59)}…`;
  let desc = String(listing.shareDesc || '').trim();
  if (!desc) {
    desc = [infoLine, bodySnippet].filter(Boolean).join('　');
  }
  if (!desc) {
    desc = listing.subtitle || '项目 / 活动 / 贸易信息，尽在小鱼来了';
  }
  // 微信分享卡片摘要过长会被截断，控制在 100 字内
  if (desc.length > 100) desc = `${desc.slice(0, 99)}…`;

  /* ---------- 封面图 ---------- */
  // listing.files 是文件 ID 数组；listing.fileList（已解析）优先。
  const fileRecords = Array.isArray(listing.fileList) && listing.fileList.length
    ? listing.fileList
    : listFiles(listing.files || []);
  const coverFile = fileRecords.find((f) => f.id === listing.coverId)
    || fileRecords.find((f) => f.kind === 'image' && !looksLikeDocImage(f));
  /*
   * 没有合适的图片时用自动生成的封面；
   * 注意不要退回到「第一张图片」—— 那往往是营业执照、备案证这类证明材料，
   * 分享出去等于把证照公开传播。
   */
  const imgPath = coverFile ? coverFile.url : listing.coverUrl || '';
  const imgUrl = imgPath ? `${baseUrl}${imgPath}` : `${baseUrl}/static/icon-512.png`;

  /* ---------- 分享文案（纯文字 / 海报 / 链接 三种） ---------- */
  const plainLines = [title];
  if (infoLine) plainLines.push(infoLine);
  if (bodySnippet) plainLines.push(bodySnippet);

  const bodyText = plainLines.join('\n');
  const swipeTip = '—— 小鱼来了 · AI 驱动的产业互联网 B2B B2G平台｜让每一条好项目，都被对的人看见';

  return {
    url,
    title,
    desc,
    imgUrl,
    // 前端分享面板要用到的结构化信息
    infoLine,
    bodySnippet,
    qr: `${baseUrl}/api/share/qrcode?text=${encodeURIComponent(url)}`,
    modes: [
      {
        id: 'text',
        name: '纯文字',
        desc: '只给一段文案，不带图片和链接，可粘贴到任何地方',
        text: `${bodyText}\n${swipeTip}`,
      },
      {
        id: 'image',
        name: '文字 + 图片',
        desc: '生成带二维码的海报图，适合发朋友圈、微信群',
        text: `${bodyText}\n长按识别二维码查看详情 →`,
      },
      {
        id: 'link',
        name: '文字 + 链接',
        desc: '直接分享网页链接，微信内自动展示标题、摘要与封面图',
        text: `${bodyText}\n${url}`,
      },
    ],
  };
}

/**
 * 微信内分享的配置：JS-SDK ready 之后调用 wx.updateAppMessageShareData /
 * wx.updateTimelineShareData。
 */
export async function buildWechatShare({ listing, baseUrl, pageUrl }) {
  const payload = buildSharePayload({ listing, baseUrl });
  const jsSdk = await jsSdkConfig(pageUrl).catch(() => null);
  return {
    ...payload,
    jsSdk,
    ready: Boolean(jsSdk),
    hint: jsSdk
      ? '微信内将自动调用 JS-SDK 完成分享'
      : '未配置公众号 JS-SDK，请使用"图片+二维码"海报方式分享',
    timeline: { title: payload.title, query: '' },
    appMessage: {
      title: payload.title,
      desc: payload.desc,
      link: payload.url,
      imgUrl: payload.imgUrl,
    },
  };
}

/* ------------------------------------------------------------------ */
/* 绑定微信：一次性 state 票据                                          */
/*   微信 OAuth 的 state 会在地址栏来回传，不能直接把 userId 放进去，     */
/*   否则任何人改一下 state 就能把微信绑到别人账号上。                    */
/*   这里签发随机票据，服务端记住「哪个用户发起的绑定」，10 分钟过期、     */
/*   用过即作废。                                                       */
/* ------------------------------------------------------------------ */
const BIND_TTL_MS = 10 * 60 * 1000;
const bindTickets = new Map();

function sweepBindTickets() {
  const now = Date.now();
  for (const [k, v] of bindTickets) if (now - v.at > BIND_TTL_MS) bindTickets.delete(k);
}

export function issueBindTicket(userId, mode = 'mp') {
  sweepBindTickets();
  const state = crypto.randomBytes(16).toString('hex');
  bindTickets.set(state, { userId, mode, at: Date.now() });
  return state;
}

/** 取出并作废票据；过期或不存在都返回 null */
export function takeBindTicket(state) {
  const key = String(state || '');
  if (!key) return null;
  const t = bindTickets.get(key);
  if (!t) return null;
  bindTickets.delete(key);
  if (Date.now() - t.at > BIND_TTL_MS) return null;
  return t;
}

/* ------------------------------------------------------------------ */
/* 扫码登录票据                                                         */
/* ------------------------------------------------------------------ */
/*
 * 场景：用户在 PC 浏览器上想用微信登录。
 *
 * 公众号网页授权只能在「微信内置浏览器」里走，PC 上直接跳会失败。
 * 开放平台「网站应用」能做真正的 PC 扫码，但要单独申请（企业认证 + 1~7 工作日）。
 *
 * 这里做的是「二维码中转」：不依赖开放平台，只用已有的服务号。
 *   PC 生成票据 → 显示二维码（内容是 /api/auth/wechat/qr/scan?t=xxx）
 *   → 手机微信扫码打开 → 微信内走公众号 OAuth
 *   → 服务端在回调里完成登录，把 token 写进票据
 *   → PC 轮询拿到 token，完成登录
 */
const qrTickets = new Map();
const QR_TTL_MS = 5 * 60 * 1000;   // 二维码 5 分钟有效

function sweepQrTickets() {
  const now = Date.now();
  for (const [k, v] of qrTickets) {
    if (now - v.at > QR_TTL_MS) qrTickets.delete(k);
  }
}

/** 生成一张扫码登录票据 */
export function issueLoginQrTicket() {
  sweepQrTickets();
  const ticket = crypto.randomBytes(16).toString('hex');
  qrTickets.set(ticket, { at: Date.now(), state: 'pending', token: '', userId: '', nickname: '' });
  return { ticket, ttl: Math.floor(QR_TTL_MS / 1000) };
}

/** 查票据当前状态（不删除，PC 可能轮询多次） */
export function getLoginQrTicket(ticket) {
  const key = String(ticket || '');
  if (!key) return null;
  const t = qrTickets.get(key);
  if (!t) return null;
  if (Date.now() - t.at > QR_TTL_MS) {
    qrTickets.delete(key);
    return { state: 'expired' };
  }
  return {
    state: t.state,
    token: t.token,
    userId: t.userId,
    nickname: t.nickname,
    ttl: Math.max(0, Math.floor((QR_TTL_MS - (Date.now() - t.at)) / 1000)),
  };
}

/** 手机端扫码登录成功后，把登录态写进票据 */
export function completeLoginQrTicket(ticket, { token, userId, nickname }) {
  const key = String(ticket || '');
  const t = qrTickets.get(key);
  if (!t) return false;
  t.state = 'done';
  t.token = token;
  t.userId = userId || '';
  t.nickname = nickname || '';
  return true;
}

/** 手机端取消 / 失败 */
export function failLoginQrTicket(ticket, reason = '') {
  const key = String(ticket || '');
  const t = qrTickets.get(key);
  if (!t) return false;
  t.state = 'failed';
  t.reason = reason;
  return true;
}

export function status() {
  return {
    mp: wechatConfigured(),
    open: isOpenPlatformReady(),
    demoMode: config.wechat.demoMode,
    appId: config.wechat.appId ? `${config.wechat.appId.slice(0, 6)}****` : '',
  };
}

export default {
  mpOAuthUrl,
  qrConnectUrl,
  makeOAuthState,
  verifyOAuthState,
  exchangeMpCode,
  exchangeOpenCode,
  fetchWechatUser,
  jsSdkConfig,
  verifyServerSignature,
  buildSharePayload,
  buildWechatShare,
  status,
  isWechatReady,
  issueBindTicket,
  takeBindTicket,
  // 扫码登录（二维码中转）
  issueLoginQrTicket,
  getLoginQrTicket,
  completeLoginQrTicket,
  failLoginQrTicket,
};
