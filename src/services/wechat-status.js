/**
 * 小鱼来了 — 微信公众号接入状态
 *
 * 目的：公众号 JS-SDK 的代码已经写好，但需要填 AppID/AppSecret 才生效。
 * 这里把「哪些配了、哪些没配、还差什么」如实暴露出来，
 * 方便管理员知道下一步该做什么，而不是「分享卡片怎么没变」。
 */

import { config } from '../config.js';
import wechat, { getAccessToken } from './wechat.js';
import * as mpConfig from './mp-config.js';

const REQUIRED = [
  { key: 'WECHAT_APP_ID', label: '公众号 AppID', desc: '微信公众平台 → 开发 → 基本配置 → AppID' },
  { key: 'WECHAT_APP_SECRET', label: '公众号 AppSecret', desc: '同上，AppSecret（只显示一次，务必保存）' },
  { key: 'WECHAT_TOKEN', label: '服务器 Token', desc: '用于接收微信服务器推送校验，自定义字符串' },
];

function mask(s) {
  const v = String(s || '');
  if (!v) return '';
  if (v.length <= 8) return `${v.slice(0, 2)}****`;
  return `${v.slice(0, 6)}****${v.slice(-2)}`;
}

export function wechatStatus() {
  const appId = config.wechat.appId || '';
  const appSecret = config.wechat.appSecret || '';
  const token = config.wechat.token || '';

  const filled = {
    WECHAT_APP_ID: Boolean(appId),
    WECHAT_APP_SECRET: Boolean(appSecret),
    WECHAT_TOKEN: Boolean(token),
  };

  const missing = REQUIRED.filter((r) => !filled[r.key]).map((r) => r.key);
  const jsSdkReady = Boolean(appId && appSecret);

  return {
    // 公众号 JS-SDK（分享卡片自定义标题/摘要/封面）
    jsSdkReady,
    // 公众号网页授权（微信登录）
    mpReady: Boolean(appId && appSecret),
    // 开放平台扫码登录
    openReady: Boolean(config.wechat.openAppId && config.wechat.openAppSecret),
    // 演示模式（未配置时允许一键演示登录）
    demoMode: Boolean(config.wechat.demoMode),

    filled,
    missing,
    fields: REQUIRED.map((r) => ({ ...r, filled: filled[r.key] })),
    appIdMasked: mask(appId),

    // 已配置但可能还没生效的原因
    notes: jsSdkReady
      ? ['公众号已配置。还需在公众号后台把「JS 接口安全域名」设置为本站域名，否则 wx.config 会报 invalid signature。']
      : [
          '公众号未配置，微信内转发会使用默认标题与封面（功能正常，只是卡片信息不自定义）。',
          '填写 WECHAT_APP_ID / WECHAT_APP_SECRET 后重启服务即可生效。',
        ],
  };
}

export default { wechatStatus, wechatAccounts, getAccountVerify };

/**
 * 双号矩阵状态。
 *   服务号：做功能（网页授权登录、自定义分享）—— 群发每月 4 次
 *   订阅号：做内容（每天 1 次 × 8 篇）
 */
/**
 * 双号矩阵状态。
 *
 * @param {object|null} verify getAccountVerify() 的结果；传入时用真实认证状态，
 *                            不传则 verified 为 false（兼容旧调用）。
 *   —— 原来这里写死 verified: false，导致接口一直告诉前端「未认证」，
 *      而实际账号早已通过微信认证，前端因此把发文功能藏了。
 */
export function wechatAccounts(verify = null) {
  const svc = config.wechat;
  const mask = (v) => {
    const t = String(v || '');
    if (!t) return '';
    return t.length <= 8 ? `${t.slice(0, 2)}****` : `${t.slice(0, 6)}****${t.slice(-2)}`;
  };
  /*
   * 凭据可能来自两处：后台填的（库）或服务器 .env。
   * 这里必须读「生效值」，否则后台填好后这个状态页还显示未配置。
   */
  const eff = (account) => {
    const c = mpConfig.effectiveCreds(account);
    return { appId: c?.appId || '', appSecret: c?.appSecret || '', source: c?.source || 'none' };
  };
  const one = (appId, appSecret, token, source) => ({
    configured: Boolean(appId && appSecret),
    hasToken: Boolean(token),
    appIdMasked: mask(appId),
    source: source || 'none',
  });
  const s = eff('service');
  const sub = eff('sub');
  return {
    service: {
      name: '服务号',
      role: '功能：网页授权登录 · 自定义分享 · 场景对接',
      contentRule: '群发每自然月 4 次，每次最多 8 篇',
      maxPerMonth: 32,
      ...one(s.appId || svc.appId, s.appSecret || svc.appSecret, svc.token, s.source),
    },
    subscription: {
      name: '订阅号',
      role: '内容：每天 1 次群发 × 8 篇',
      contentRule: '群发每天 1 次，每次最多 8 篇',
      maxPerMonth: 240,
      ...one(sub.appId || svc.subAppId, sub.appSecret || svc.subAppSecret, svc.subToken, sub.source),
    },
    verified: Boolean(verify && verify.verified),
    accountType: (verify && verify.accountType) || '',
    nickname: (verify && verify.nickname) || '',
    // 未认证时连群发接口都调不了；已认证服务号可群发、可用网页授权
    canMassSend: Boolean(verify && verify.verified),
    webAuthAvailable: Boolean(verify && verify.webAuthAvailable),
    note: verify && verify.verified
      ? '服务号已完成微信认证，网页授权登录与群发接口均可用。'
      : (verify && verify.reason) || '需要完成微信认证，群发/发布接口才可用。',
  };
}

/* ------------------------------------------------------------------ */
/* 认证状态与网页授权可用性                                            */
/* ------------------------------------------------------------------ */

/** 缓存 10 分钟，避免每次登录都调微信接口 */
let _verifyCache = { at: 0, data: null };

/**
 * 查公众号是否完成微信认证。
 *
 * 为什么必须查这个而不是看配置有没有填：
 *   微信规定「网页授权」只有**已认证服务号**才能用，未认证账号从根上不支持。
 *   配置全填对也会失败，用户点了「微信登录」只看到「请在微信客户端打开」或
 *   干脆没反应，会以为网站坏了。
 */
export async function getAccountVerify() {
  const now = Date.now();
  if (_verifyCache.data && now - _verifyCache.at < 10 * 60_000) return _verifyCache.data;

  const configured = Boolean(config.wechat.appId && config.wechat.appSecret);
  if (!configured) {
    const r = { configured: false, verified: false, accountType: null, reason: '公众号未配置 AppID/AppSecret' };
    _verifyCache = { at: now, data: r };
    return r;
  }

  let token = '';
  try {
    token = await getAccessToken();
  } catch (err) {
    const r = {
      configured: true,
      verified: false,
      accountType: null,
      reason: '获取 access_token 失败：' + (err.message || '未知错误'),
      unknown: true,
    };
    _verifyCache = { at: now, data: r };
    return r;
  }

  try {
    const res = await fetch(
      `https://api.weixin.qq.com/cgi-bin/account/getaccountbasicinfo?access_token=${token}`,
    );
    const d = await res.json();
    /*
     * account_type 枚举（微信官方定义，2026-12-13 用两个真实账号核对过）：
     *   0 = 订阅号
     *   1 = 由历史老帐号升级后的订阅号
     *   2 = 服务号
     *
     * 老代码写成「1 → 服务号、0 → 订阅号、其余未知」，
     * 于是真实的服务号（account_type=2）落进「未知」分支，
     * webAuthAvailable 随之判定失败 —— 微信认证都通过了，登录按钮还是被禁用。
     * 实测踩到：wx459bd0c44dac2d28 已认证服务号，平台却显示 accountType=未知。
     */
    const accountType =
      d.account_type === 2
        ? '服务号'
        : d.account_type === 0 || d.account_type === 1
          ? '订阅号'
          : '未知';
    const verified = Boolean(d.wx_verify_info && d.wx_verify_info.qualification_verify);
    const r = {
      configured: true,
      verified,
      accountType,
      nickname: d.nickname || '',
      principalName: d.principal_name || '',
      // 未认证服务号 = 网页授权不可用，这是微信政策，不是配置问题
      webAuthAvailable: accountType === '服务号' && verified,
      reason: verified
        ? ''
        : accountType === '服务号'
          ? '服务号未完成微信认证，微信不开放网页授权（微信政策：仅已认证服务号支持）'
          : '当前账号不是服务号，网页授权仅服务号支持',
    };
    _verifyCache = { at: now, data: r };
    return r;
  } catch (err) {
    const r = {
      configured: true,
      verified: false,
      accountType: null,
      reason: '查询认证状态失败：' + (err.message || '未知错误'),
      unknown: true,
    };
    _verifyCache = { at: now, data: r };
    return r;
  }
}
