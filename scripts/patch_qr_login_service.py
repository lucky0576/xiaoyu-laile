# -*- coding: utf-8 -*-
"""加扫码登录票据机制（复用现有 bindTickets 的模式）"""
import io

p = 'src/services/wechat.js'
s = io.open(p, encoding='utf-8').read()

if 'issueLoginQrTicket' in s:
    print('  已有扫码票据机制')
    raise SystemExit(0)

anchor = "export function status() {"
assert anchor in s, 'status() anchor not found'

qr_code = '''/* ------------------------------------------------------------------ */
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

'''

s = s.replace(anchor, qr_code + anchor, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加扫码票据：issue / get / complete / fail')
