/**
 * 公众号双号凭据存储（后台可填，不用改 .env 再重启）
 *
 * 为什么要有这一层：
 *   以前换号必须登服务器改 .env + 重启，一次改号半小时。
 *   这里把服务号/订阅号的 AppID/AppSecret 存进平台数据库，
 *   管理员在「公众号接入」页直接填、直接测，改完立即生效。
 *
 * 读取优先级：**数据库 > 环境变量**。
 *   这样线上已有的 .env 配置照旧生效，不需要迁移；
 *   后台填了就覆盖，清空则回落到 .env。
 *
 * 安全约定（改代码时守住）：
 *   · 对外只返回「是否已配置 + AppID 打码」，**AppSecret 永不回传**
 *   · 保存时如果 secret 传空，视为「不修改」，避免页面刷新把密钥清掉
 *   · 明文存库，但只存在服务端；接口层必须有管理员校验
 */

import db from '../store/db.js';
import { config } from '../config.js';

const STORE_ID = 'mp-accounts';

/** 两个号的元信息（名称/用途/群发规则），前端和文档都读这里 */
export const MP_ACCOUNT_META = {
  service: {
    id: 'service',
    name: '服务号',
    role: '功能：网页授权登录 · 自定义分享 · 场景对接',
    contentRule: '群发每自然月 4 次，每次最多 8 篇',
    envIdKey: 'WECHAT_APP_ID',
    envSecretKey: 'WECHAT_APP_SECRET',
  },
  sub: {
    id: 'sub',
    name: '订阅号',
    role: '内容：每天 1 次群发 × 8 篇',
    contentRule: '群发每天 1 次，每次最多 8 篇',
    envIdKey: 'WECHAT_SUB_APP_ID',
    envSecretKey: 'WECHAT_SUB_APP_SECRET',
  },
};

const store = () => db.collection('settings');

/**
 * 预置的已知账号信息（**只含 AppID，不含 AppSecret**）。
 *
 * AppID 是公开标识：它会出现在二维码、分享链接、网页授权 URL 里，
 * 写进仓库不构成泄密；AppSecret 才是密钥，永远不进代码。
 *
 * 作用：后台「双号凭据」卡片直接回填 AppID，人只需要补 AppSecret，
 * 少一次复制粘贴就少一次粘贴错的机会。
 *
 * 优先级：库 > .env > 这里的预置值。
 */
export const PRESET_ACCOUNTS = {
  sub: {
    // 订阅号 · 昵称「小鱼来了AI」· account_type=1 · 原始ID gh_5467fd8bca4b
    appId: 'wxe9a1951ac87f77bc',
    nickname: '小鱼来了AI',
    ghId: 'gh_5467fd8bca4b',
    accountType: 1,
  },
};

function readStored() {
  const rec = store().get(STORE_ID);
  const pick = (a) => ({
    appId: String(rec?.[a]?.appId || '').trim(),
    appSecret: String(rec?.[a]?.appSecret || '').trim(),
    updatedAt: String(rec?.[a]?.updatedAt || ''),
    updatedBy: String(rec?.[a]?.updatedBy || ''),
  });
  return { service: pick('service'), sub: pick('sub') };
}

function envCreds(account) {
  const meta = MP_ACCOUNT_META[account];
  if (!meta) return { appId: '', appSecret: '' };
  const w = config.wechat || {};
  if (account === 'sub') {
    return { appId: String(w.subAppId || '').trim(), appSecret: String(w.subAppSecret || '').trim() };
  }
  return { appId: String(w.appId || '').trim(), appSecret: String(w.appSecret || '').trim() };
}

/**
 * 生效凭据（给 mp-sync 用）。
 * @returns {{id:string, name:string, appId:string, appSecret:string, source:'db'|'env'}|null}
 */
export function effectiveCreds(account = 'service') {
  const meta = MP_ACCOUNT_META[account];
  if (!meta) return null;

  const stored = readStored()[account];
  const env = envCreds(account);
  const preset = PRESET_ACCOUNTS[account] || { appId: '' };

  // 数据库里两项都齐才算数；只填了一半不生效（否则会拿半套配置去换 token 报错）
  if (stored.appId && stored.appSecret) {
    return { id: account, name: meta.name, appId: stored.appId, appSecret: stored.appSecret, source: 'db' };
  }
  if (env.appId && env.appSecret) {
    return { id: account, name: meta.name, appId: env.appId, appSecret: env.appSecret, source: 'env' };
  }
  // 只填了 AppID（常见：拿了 ID 还没找到 Secret）也要能识别出来，好提示用户。
  // 预置的 AppID 也走这条：后台会回填，人只需补 Secret。
  if (stored.appId || env.appId || preset.appId) {
    return {
      id: account,
      name: meta.name,
      appId: stored.appId || env.appId || preset.appId,
      appSecret: '',
      source: stored.appId ? 'db' : env.appId ? 'env' : 'preset',
    };
  }
  return null;
}

const maskId = (v) => {
  const s = String(v || '');
  if (!s) return '';
  return s.length <= 10 ? `${s.slice(0, 3)}****` : `${s.slice(0, 6)}****${s.slice(-2)}`;
};

/** 对外可见状态：绝不包含 AppSecret */
export function accountsPublic() {
  const stored = readStored();
  return Object.values(MP_ACCOUNT_META).map((meta) => {
    const eff = effectiveCreds(meta.id);
    const hasSecret = Boolean(eff?.appSecret);
    const preset = PRESET_ACCOUNTS[meta.id] || {};
    return {
      account: meta.id,
      name: meta.name,
      // 已知的昵称/原始ID（仅用于页面展示，帮人确认「填的是哪个号」）
      nickname: preset.nickname || '',
      ghId: preset.ghId || '',
      accountType: preset.accountType || 0,
      role: meta.role,
      contentRule: meta.contentRule,
      appId: eff?.appId || '',
      appIdMasked: maskId(eff?.appId),
      configured: Boolean(eff?.appSecret),
      // 有 ID 没 Secret 是最常见的半配置状态，单独标出来
      needSecret: Boolean(eff?.appId) && !hasSecret,
      secretSet: hasSecret,
      source: eff?.source || 'none',
      updatedAt: stored[meta.id]?.updatedAt || '',
      updatedBy: stored[meta.id]?.updatedBy || '',
      envKeys: [meta.envIdKey, meta.envSecretKey],
    };
  });
}

/**
 * 保存某个号的凭据。
 * @param {'service'|'sub'} account
 * @param {{appId?:string, appSecret?:string}} input  secret 为空表示「保持原值」
 * @param {string} [by] 操作人
 */
export function saveAccount(account, input = {}, by = '') {
  const meta = MP_ACCOUNT_META[account];
  if (!meta) {
    const e = new Error(`未知账号：${account}（只能是 service / sub）`);
    e.code = 'bad_account';
    throw e;
  }
  const prev = readStored()[account];

  const appIdRaw = input.appId === undefined ? undefined : String(input.appId || '').trim();
  const secretRaw = input.appSecret === undefined ? undefined : String(input.appSecret || '').trim();

  const appId = appIdRaw === undefined ? prev.appId : appIdRaw;
  const appSecret = secretRaw ? secretRaw : prev.appSecret;

  if (appIdRaw !== undefined && appIdRaw && !/^wx[0-9a-zA-Z]{16}$/.test(appIdRaw)) {
    // 不硬拦（个别主体 AppID 形态不同），但把疑点回给前端
    // 这里仅提示，不抛错，避免把能用的配置挡掉
  }

  const entry = {
    appId,
    appSecret,
    updatedAt: new Date().toISOString(),
    updatedBy: String(by || ''),
  };
  const existing = store().get(STORE_ID);
  if (existing) store().update(STORE_ID, { [account]: entry });
  else store().insert({ id: STORE_ID, [account]: entry });
  db.flush();

  return accountsPublic().find((x) => x.account === account);
}

/** 清空某个号的库内配置（回落到 .env） */
export function clearAccount(account) {
  if (!MP_ACCOUNT_META[account]) {
    const e = new Error(`未知账号：${account}`);
    e.code = 'bad_account';
    throw e;
  }
  const rec = store().get(STORE_ID);
  if (rec) {
    const next = { ...rec, [account]: { appId: '', appSecret: '', updatedAt: new Date().toISOString(), updatedBy: '' } };
    store().update(STORE_ID, next);
    db.flush();
  }
  return accountsPublic().find((x) => x.account === account);
}

/** 环境变量里有没有配（给「回落到 .env」的提示用） */
export function envPresence() {
  return {
    service: Boolean(config.wechat?.appId && config.wechat?.appSecret),
    sub: Boolean(config.wechat?.subAppId && config.wechat?.subAppSecret),
  };
}

export default {
  MP_ACCOUNT_META, effectiveCreds, accountsPublic, saveAccount, clearAccount, envPresence,
};
