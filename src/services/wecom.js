/**
 * 企业微信 · 自建应用消息推送
 *
 * 和「群机器人 webhook」（src/routes/broadcast.js 里那条）的区别：
 *   · 群机器人 webhook：贴一个 URL 就能往**群**里发消息，零配置，但只能发群
 *   · 自建应用（本文件）：能发给**指定成员/部门**、能查通讯录，但要
 *     corpid + corpsecret + agentid，还要把调用方 IP 加进「企业可信IP」
 *
 * 需要 .env：
 *   WECOM_CORP_ID      企业微信后台 → 我的企业 → 企业信息 → 企业ID
 *   WECOM_CORP_SECRET  应用管理 → 自建应用 → Secret
 *   WECOM_AGENT_ID     应用管理 → 自建应用 → AgentId
 *
 * ⚠️ 两个坑（都写在注释里，别再踩）：
 *   1. access_token 有效期 7200 秒，且**同一个应用再取一次会让上一个失效**。
 *      所以必须缓存复用，不能每次调用都取新的 —— 并发场景下会互相顶掉。
 *   2. 企业微信要求调用方 IP 在「企业可信IP」白名单里，否则报 60020。
 *      服务器出口 IP 要加到：应用管理 → 自建应用 → 企业可信IP
 */

const API = 'https://qyapi.weixin.qq.com/cgi-bin';

/** 内存缓存：{ token, expireAt } —— 按 corpId+secret 分组，避免多套凭据互相顶 */
const tokenCache = new Map();

function cfg() {
  const corpId = String(process.env.WECOM_CORP_ID || '').trim();
  const corpSecret = String(process.env.WECOM_CORP_SECRET || '').trim();
  const agentId = String(process.env.WECOM_AGENT_ID || '').trim();
  return { corpId, corpSecret, agentId, ready: Boolean(corpId && corpSecret && agentId) };
}

/** 是否已配置自建应用（前端据此决定要不要显示入口） */
export function wecomAppReady() {
  return cfg().ready;
}

/**
 * 取 access_token（带缓存）
 *
 * 提前 5 分钟过期，避免边界上正好失效。
 * 失败时把企业微信的 errcode/errmsg 原样抛出，方便定位（常见：
 *   40013 invalid corpid / 40001 secret 错 / 60020 IP 不在白名单）
 */
async function getToken(force = false) {
  const { corpId, corpSecret, ready } = cfg();
  if (!ready) throw new Error('企业微信自建应用未配置（缺 WECOM_CORP_ID / WECOM_CORP_SECRET / WECOM_AGENT_ID）');

  const key = `${corpId}:${corpSecret.slice(0, 8)}`;
  const hit = tokenCache.get(key);
  const now = Date.now();
  if (!force && hit && hit.expireAt > now) return hit.token;

  const url = `${API}/gettoken?corpid=${encodeURIComponent(corpId)}&corpsecret=${encodeURIComponent(corpSecret)}`;
  const resp = await fetch(url, { method: 'GET' });
  const j = await resp.json().catch(() => ({}));
  if (!j.access_token) {
    throw new Error(`获取 access_token 失败：errcode=${j.errcode} ${j.errmsg || ''}`);
  }
  tokenCache.set(key, {
    token: j.access_token,
    expireAt: now + (Number(j.expires_in || 7200) - 300) * 1000,
  });
  return j.access_token;
}

/**
 * 发送应用消息
 *
 * @param {object} opt
 * @param {string} opt.text       文本内容（最长 2048 字节）
 * @param {string} [opt.toUser]   成员账号，多个用 | 分隔；默认 @all
 * @param {string} [opt.toParty]  部门 ID，多个用 | 分隔
 * @param {string} [opt.msgtype]  text（默认）| markdown
 */
export async function sendAppMessage({ text, toUser = '@all', toParty = '', msgtype = 'text' } = {}) {
  const { agentId, ready } = cfg();
  if (!ready) throw new Error('企业微信自建应用未配置');
  const content = String(text || '').trim();
  if (!content) throw new Error('内容为空');
  if (Buffer.byteLength(content, 'utf8') > 2048) {
    throw new Error(`内容超过 2048 字节（当前 ${Buffer.byteLength(content, 'utf8')}），企业微信会拒收`);
  }

  const body = {
    touser: toUser || '@all',
    msgtype,
    agentid: Number(agentId),
    [msgtype]: { content },
    // 重复消息不覆盖，方便排查
    enable_duplicate_check: 1,
    duplicate_check_interval: 1800,
  };
  if (toParty) body.toparty = toParty;

  const post = async (token) => {
    const resp = await fetch(`${API}/message/send?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return resp.json().catch(() => ({}));
  };

  let token = await getToken();
  let j = await post(token);

  // 40014 token 无效 / 42001 token 过期 —— 强制刷新后重试一次
  if (j.errcode === 40014 || j.errcode === 42001) {
    token = await getToken(true);
    j = await post(token);
  }

  if (j.errcode && j.errcode !== 0) {
    const hint = j.errcode === 60020
      ? '（调用方 IP 不在「企业可信IP」白名单，去 应用管理 → 自建应用 里加上服务器出口 IP）'
      : '';
    throw new Error(`企业微信返回错误：errcode=${j.errcode} ${j.errmsg || ''}${hint}`);
  }
  return {
    sent: true,
    invalidUser: j.invaliduser || '',
    invalidParty: j.invalidparty || '',
    msgid: j.msgid || '',
  };
}

/** 诊断用：把配置状态与取 token 结果报出来（不打印密钥） */
export async function wecomDiagnose() {
  const { corpId, corpSecret, agentId, ready } = cfg();
  const out = {
    ready,
    corpIdTail: corpId ? corpId.slice(-4) : '',
    corpSecretLen: corpSecret.length,
    agentId,
    token: null,
    error: null,
  };
  if (!ready) return out;
  try {
    const t = await getToken(true);
    out.token = `${t.slice(0, 8)}…（${t.length} 字符）`;
  } catch (e) {
    out.error = String(e.message || e);
  }
  return out;
}

export default { wecomAppReady, sendAppMessage, wecomDiagnose };
