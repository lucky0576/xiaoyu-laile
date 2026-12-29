/**
 * 小鱼来了 — 算力服务器投资（代理项目）· 咨询 / 自动合同（原「购买」，2026-12-29 统一改称「咨询」）
 *
 * 公开：
 *   POST /api/suansuan/lead              提交咨询登记（姓名 + 电话 + 意向）
 *   POST /api/suansuan/order             提交咨询 → 自动生成两份合同 → 发送到客户邮箱
 *   GET  /api/suansuan/contract/:id      查看合同（凭邮件里的 k 访问密钥 / 登录咨询账号 / 管理员）
 *   POST /api/suansuan/order/:id/resend  重新发送合同邮件
 *   GET  /api/suansuan/contracts         两份合同范本（空白模板 HTML）
 * 登录后：
 *   GET  /api/suansuan/my-orders         我的咨询与合同
 * 管理端：
 *   GET    /api/admin/suansuan/leads             留言咨询 + 立即咨询线索列表（不含合同正文）
 *   PUT    /api/admin/suansuan/leads/:id/status  更新跟进状态 new | contacted | done | lost
 *   DELETE /api/admin/suansuan/leads/:id        删除
 *
 * 存储：db.collection('suansuan_leads') → data/collections/suansuan_leads.json
 *   kind: 'consult'（默认）| 'buy'；buy 记录带 contracts（两份合同 HTML/Text）、accessKey、orderNo 等
 */
import crypto from 'node:crypto';
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth } from './_util.js';
import { config } from '../config.js';
import { sendMail, mailConfigured } from '../services/mail.js';
import { UNIT_PRICE, MONTHLY_RENT, getTemplateHtml, generateContractDocs } from '../data/suansuan-contracts.js';

const leadsCol = () => db.collection('suansuan_leads');
const STATUSES = new Set(['new', 'contacted', 'done', 'lost']);
const INTENTS = {
  'single-card': '单卡采购托管',
  branch: '区域分公司合作',
  other: '其他 / 想先了解',
  buy: '立即咨询',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

function baseUrl() {
  return String(config.publicBaseUrl || `https://${config.siteDomain || 'www.xiaoyulaile.icu'}`).replace(/\/+$/, '');
}

function bjParts(d = new Date()) {
  const bj = new Date(d.getTime() + 8 * 3600_000);
  return { y: bj.getUTCFullYear(), m: bj.getUTCMonth() + 1, d: bj.getUTCDate() };
}

function makeOrderNo(now = new Date()) {
  const { y, m, d } = bjParts(now);
  const p = (n) => String(n).padStart(2, '0');
  return `${y}${p(m)}${p(d)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/** 访问控制：邮件里的 k、管理员、或咨询人本人（登录用户）可看 */
function canView(req, rec, k) {
  const user = req.user || null;
  if (k && rec.accessKey && String(k) === String(rec.accessKey)) return true;
  if (user && user.isAdmin) return true;
  if (user) {
    if (rec.userId && rec.userId === user.id) return true;
    const up = String(user.phone || '').replace(/[^\d]/g, '');
    if (up && rec.phoneDigits && up === rec.phoneDigits) return true;
    if (user.email && rec.email && String(user.email).toLowerCase() === String(rec.email).toLowerCase()) return true;
  }
  return false;
}

function contractUrl(rec) {
  return `${baseUrl()}/#/suansuan-contract?id=${encodeURIComponent(rec.id)}&k=${encodeURIComponent(rec.accessKey || '')}`;
}

/** 把生成的合同发送到客户邮箱（正文摘要 + 在线查看链接 + 4 个附件） */
async function sendContractEmail(rec) {
  const to = rec.email;
  if (!to) return { ok: false, error: '未填写邮箱' };
  const url = contractUrl(rec);
  const money = (n) => Number(n || 0).toLocaleString('zh-CN');
  const subject = `【${config.appName || '小鱼来了'}】算力服务器咨询合同已生成（编号 ${rec.orderNo}）`;
  const rows = [
    ['咨询编号', rec.orderNo],
    ['采购设备', '英伟达 Pro6000 推理芯片（显卡）'],
    ['意向数量', `${rec.cards} 张`],
    ['合作金额', `${money(rec.amount)} 元（15 万元/卡）`],
    ['每月回报', `${money(rec.monthlyReturn)} 元（7,500 元/卡/月）`],
    ['租金发放', '次月 20 号发放租金'],
    ['合同期限', '3 年合同结束'],
    ['合同编号', `ZSGP-CG-${rec.contractNo} / GPKJ-TG-${rec.contractNo}`],
  ];
  const html = `<div style="font-family:system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#1f2d40">
    <h2 style="color:#0b1f3a;margin:0 0 6px">算力服务器投资 · 咨询合同已生成</h2>
    <p style="color:#64748b;font-size:13px;margin:0 0 16px">${rec.name}，您好：感谢您咨询算力服务器投资（英伟达 Pro6000 推理芯片）。您的咨询信息已确认，合同已自动生成：</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e3eaf4;border-radius:10px">
      ${rows.map(([k, v]) => `<tr><td style="padding:8px 10px;color:#7a8798;width:96px;border-bottom:1px dashed #e3eaf4">${k}</td><td style="padding:8px 10px;font-weight:600;border-bottom:1px dashed #e3eaf4">${v}</td></tr>`).join('')}
    </table>
    <p style="margin:18px 0 8px"><a href="${url}" style="display:inline-block;background:#0b1f3a;color:#f3d38a;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">👉 在线查看合同</a></p>
    <p style="font-size:12.5px;color:#64748b;line-height:1.8">合同全文见本邮件附件（《算力设备采购合同》《算力芯片托管运营协议》HTML 可直接打开、打印或另存 PDF；另附 TXT 版）。<br>
    提前说明：合同模板中的设备序列号以《设备交付确认书》为准；本邮件合同为根据您的咨询信息自动生成，最终以双方正式签署的书面合同为准。</p>
    <p style="font-size:12px;color:#94a3b8;line-height:1.7">本项目为算力设备买卖 + 托管运营服务，不是理财产品、基金、债权、收益权凭证，不构成保本保收益承诺。如有疑问请直接回复本邮件。</p>
    <p style="font-size:12px;color:#94a3b8;margin-top:14px">${config.appName || '小鱼来了'} · ${baseUrl()}</p>
  </div>`;
  const text = [
    '算力服务器投资 · 咨询合同已生成',
    '',
    `${rec.name}，您好：感谢您咨询算力服务器投资（英伟达 Pro6000 推理芯片）。您的合同已自动生成：`,
    ...rows.map(([k, v]) => `${k}：${v}`),
    '',
    `在线查看合同：${url}`,
    '合同全文见本邮件附件（HTML 可直接打开 / 打印 / 另存 PDF，另附 TXT 版）。',
    '本合同为根据您的咨询信息自动生成，最终以双方正式签署的书面合同为准。',
    '本项目为算力设备买卖 + 托管运营服务，不是理财产品、基金、债权、收益权凭证，不构成保本保收益承诺。',
    '',
    `${config.appName || '小鱼来了'} · ${baseUrl()}`,
  ].join('\n');
  const attachments = [
    { filename: `算力设备采购合同-${rec.contractNo}.html`, mime: 'text/html', content: rec.contracts.purchaseHtml },
    { filename: `算力芯片托管运营协议-${rec.contractNo}.html`, mime: 'text/html', content: rec.contracts.hostingHtml },
    { filename: `算力设备采购合同-${rec.contractNo}.txt`, mime: 'text/plain', content: rec.contracts.purchaseText },
    { filename: `算力芯片托管运营协议-${rec.contractNo}.txt`, mime: 'text/plain', content: rec.contracts.hostingText },
  ];
  try {
    const r = await sendMail({ to, subject, text, html, attachments });
    return { ok: !!r.ok, mode: r.mode || '', reason: r.reason || '' };
  } catch (err) {
    return { ok: false, error: err.message || '邮件发送失败' };
  }
}

export default function registerSuansuanRoutes(app) {
  /* ---------------- 公开：提交咨询登记 ---------------- */
  app.post('/api/suansuan/lead', (req, res) => {
    const body = req.body || {};
    const name = str(body.name, 40).trim();
    const phone = str(body.phone, 30).trim();
    const company = str(body.company, 120).trim();
    const intentRaw = str(body.intent, 30).trim();
    const intent = INTENTS[intentRaw] && intentRaw !== 'buy' ? intentRaw : 'single-card';
    const cards = Math.max(0, Math.min(100000, Math.floor(Number(body.cards) || 0)));
    const message = str(body.message, 1000).trim();

    if (!name) return fail(res, '请填写您的称呼');
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');

    /* 简单防刷：同号码 10 分钟内只能提交一次 */
    const recent = leadsCol().find(
      (x) => x.kind !== 'buy' && x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) return fail(res, '您刚提交过，我们会尽快联系，请勿重复提交', 429, 'duplicate');

    const lead = leadsCol().insert({
      id: newId('ss'),
      kind: 'consult',
      name,
      phone,
      phoneDigits: digits,
      company,
      intent,
      intentLabel: INTENTS[intent],
      cards,
      monthlyReturn: cards * MONTHLY_RENT,
      message,
      status: 'new', // new | contacted | done | lost
      source: str(body.source, 40) || 'suansuan-page',
      userId: req.user?.id || '',
      createdAt: new Date().toISOString(),
    });
    db.flush();

    return data(res, { id: lead.id, message: '已收到，我们会在 1 个工作日内联系你' }, 201);
  });

  /* ---------------- 公开：提交咨询 → 自动生成合同 → 发邮件 ---------------- */
  app.post('/api/suansuan/order', async (req, res) => {
    try {
      const body = req.body || {};
      const name = str(body.name, 40).trim();
      const phone = str(body.phone, 30).trim();
      const email = str(body.email, 80).trim();
      const company = str(body.company, 120).trim();
      const idNo = str(body.idNo, 30).trim();
      const address = str(body.address, 120).trim();
      const message = str(body.message, 500).trim();
      const qty = Math.floor(Number(body.qty ?? body.cards ?? 0));

      if (!name) return fail(res, '请填写您的称呼');
      const digits = phone.replace(/[^\d]/g, '');
      if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');
      if (!EMAIL_RE.test(email)) return fail(res, '请填写正确的邮箱（用于接收合同）');
      if (!Number.isFinite(qty) || qty < 1 || qty > 100000) return fail(res, '请填写意向数量（1–100000 张）');

      /* 简单防刷：同手机号 10 分钟内只能提交一次咨询 */
      const recent = leadsCol().find(
        (x) => x.kind === 'buy' && x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
      );
      if (recent.length) return fail(res, '您刚提交过咨询，请勿重复提交', 429, 'duplicate');

      const now = new Date();
      const orderNo = makeOrderNo(now);
      const docs = generateContractDocs({
        contractNo: orderNo,
        orderNo,
        qty,
        buyer: { name, phone, idNo, address },
        date: now,
      });
      const accessKey = crypto.randomBytes(10).toString('hex');
      const lead = leadsCol().insert({
        id: newId('ss'),
        kind: 'buy',
        intent: 'buy',
        intentLabel: INTENTS.buy,
        name,
        phone,
        phoneDigits: digits,
        email,
        company,
        idNo,
        address,
        cards: qty,
        amount: UNIT_PRICE * qty,
        monthlyReturn: MONTHLY_RENT * qty,
        orderNo,
        contractNo: orderNo,
        accessKey,
        contracts: {
          purchaseHtml: docs.purchaseHtml,
          hostingHtml: docs.hostingHtml,
          purchaseText: docs.purchaseText,
          hostingText: docs.hostingText,
        },
        message,
        status: 'new',
        payDay: '次月20号',
        termYears: 3,
        source: str(body.source, 40) || 'suansuan-page',
        userId: req.user?.id || '',
        createdAt: now.toISOString(),
      });
      db.flush();

      /* 发合同到客户邮箱 */
      const mail = await sendContractEmail(lead);
      leadsCol().update(lead.id, {
        emailSent: !!mail.ok,
        emailMode: mail.mode || '',
        emailError: mail.ok ? '' : (mail.error || mail.reason || '发送失败'),
        emailAt: new Date().toISOString(),
      });
      db.flush();

      let emailNote = '';
      if (!mail.ok) emailNote = mail.reason === 'undeliverable_recipient'
        ? '该邮箱不可达（演示/测试域名），合同未发出；可在合同页重新发送或换个邮箱'
        : (mail.error || '邮件发送失败，可在合同页重新发送');

      return data(res, {
        id: lead.id,
        orderNo,
        contractNo: orderNo,
        cards: qty,
        amount: UNIT_PRICE * qty,
        monthlyReturn: MONTHLY_RENT * qty,
        email,
        emailConfigured: mailConfigured(),
        emailSent: !!mail.ok,
        emailMode: mail.mode || '',
        emailNote,
        contractUrl: `#/suansuan-contract?id=${encodeURIComponent(lead.id)}&k=${encodeURIComponent(accessKey)}`,
        message: '咨询已提交，合同已生成',
      }, 201);
    } catch (err) {
      return fail(res, err.message || '提交失败', err.status || 500, err.code || 'bad_request');
    }
  });

  /* ---------------- 公开：合同范本 ---------------- */
  app.get('/api/suansuan/contracts', (req, res) => {
    return data(res, { templates: getTemplateHtml(), unitPrice: UNIT_PRICE, monthlyRent: MONTHLY_RENT });
  });

  /* ---------------- 查看合同（k / 咨询人 / 管理员） ---------------- */
  app.get('/api/suansuan/contract/:id', (req, res) => {
    const rec = leadsCol().get(String(req.params.id));
    if (!rec || rec.kind !== 'buy' || !rec.contracts) return fail(res, '合同不存在', 404, 'not_found');
    const k = String(req.query?.k || '');
    if (!canView(req, rec, k)) {
      return fail(res, '无权查看该合同（请使用邮件里的合同链接，或登录后查看）', 403, 'forbidden');
    }
    return data(res, {
      contract: {
        id: rec.id,
        orderNo: rec.orderNo,
        contractNo: rec.contractNo,
        name: rec.name,
        phone: rec.phone,
        email: rec.email || '',
        company: rec.company || '',
        cards: rec.cards,
        amount: rec.amount,
        monthlyReturn: rec.monthlyReturn,
        createdAt: rec.createdAt,
        payDay: rec.payDay || '次月20号',
        termYears: rec.termYears || 3,
        emailSent: !!rec.emailSent,
        emailMode: rec.emailMode || '',
        emailError: rec.emailError || '',
        contracts: rec.contracts,
      },
    });
  });

  /* ---------------- 重新发送合同邮件 ---------------- */
  app.post('/api/suansuan/order/:id/resend', async (req, res) => {
    try {
      const rec = leadsCol().get(String(req.params.id));
      if (!rec || rec.kind !== 'buy' || !rec.contracts) return fail(res, '合同不存在', 404, 'not_found');
      const k = str(req.body?.k || req.query?.k || '', 60);
      if (!canView(req, rec, k)) return fail(res, '无权操作该合同', 403, 'forbidden');
      const mail = await sendContractEmail(rec);
      leadsCol().update(rec.id, {
        emailSent: !!mail.ok,
        emailMode: mail.mode || '',
        emailError: mail.ok ? '' : (mail.error || mail.reason || '发送失败'),
        emailAt: new Date().toISOString(),
      });
      db.flush();
      const emailNote = mail.ok ? '' : (mail.reason === 'undeliverable_recipient'
        ? '该邮箱不可达（演示/测试域名），合同未发出'
        : (mail.error || '邮件发送失败'));
      return data(res, { emailSent: !!mail.ok, emailMode: mail.mode || '', emailNote });
    } catch (err) {
      return fail(res, err.message || '发送失败', 502, 'mail_failed');
    }
  });

  /* ---------------- 我的咨询 / 合同（登录后） ---------------- */
  app.get('/api/suansuan/my-orders', (req, res) => {
    const user = mustAuth(req);
    const up = String(user.phone || '').replace(/[^\d]/g, '');
    const ue = String(user.email || '').toLowerCase();
    const rows = leadsCol().all().filter((x) => x.kind === 'buy' && (
      (x.userId && x.userId === user.id) ||
      (up && x.phoneDigits === up) ||
      (ue && x.email && String(x.email).toLowerCase() === ue)
    ));
    rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const items = rows.map((x) => ({
      id: x.id,
      orderNo: x.orderNo,
      contractNo: x.contractNo,
      cards: x.cards,
      amount: x.amount,
      monthlyReturn: x.monthlyReturn,
      createdAt: x.createdAt,
      status: x.status,
      email: x.email || '',
      emailSent: !!x.emailSent,
      accessKey: x.accessKey || '',
    }));
    return data(res, { items, total: items.length });
  });

  /* ---------------- 管理端 ---------------- */
  app.get('/api/admin/suansuan/leads', (req, res) => {
    mustAdmin(req);
    const all = leadsCol().all().slice();
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const byStatus = {};
    const byIntent = {};
    for (const x of all) {
      byStatus[x.status || 'new'] = (byStatus[x.status || 'new'] || 0) + 1;
      byIntent[x.intent || 'single-card'] = (byIntent[x.intent || 'single-card'] || 0) + 1;
    }
    const items = all.slice(0, 300).map((x) => {
      const { contracts, accessKey, ...rest } = x;
      return { ...rest, hasContract: !!contracts };
    });
    return data(res, {
      items,
      stats: { total: all.length, byStatus, byIntent },
    });
  });

  app.put('/api/admin/suansuan/leads/:id/status', (req, res) => {
    mustAdmin(req);
    const cur = leadsCol().all().find((x) => x.id === String(req.params.id));
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    const status = str(req.body?.status, 20);
    if (!STATUSES.has(status)) return fail(res, '状态不合法');
    const saved = leadsCol().update(cur.id, { status, updatedAt: new Date().toISOString() });
    db.flush();
    return data(res, { item: saved });
  });

  app.delete('/api/admin/suansuan/leads/:id', (req, res) => {
    mustAdmin(req);
    const cur = leadsCol().all().find((x) => x.id === String(req.params.id));
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    leadsCol().remove(cur.id);
    db.flush();
    return data(res, { removed: true });
  });
}
