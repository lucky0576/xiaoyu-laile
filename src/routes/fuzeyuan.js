/**
 * 小鱼来了 — 福泽园公墓：购买登记 / 预约看墓 留资
 *
 * 公开：
 *   POST /api/fuzeyuan/lead           { kind: 'buy'|'visit', name, phone, idCard?, priceItem?, visitDate?, note? }
 * 管理端：
 *   GET  /api/admin/fuzeyuan/leads
 *   PUT  /api/admin/fuzeyuan/leads/:id/status   { status: new|contacted|done|lost }
 *   DELETE /api/admin/fuzeyuan/leads/:id
 *
 * 说明：
 *   - 购买登记：姓名 + 联系电话 + 身份证号，墓区价格由后端价格表按 priceItem 反查（不信前端传的金额）
 *   - 预约看墓：姓名 + 联系电话 + 预约日期（选填）+ 备注（选填）
 *   - 归属 fuzeyuan_leads 集合，仅管理员可看（身份证属于敏感信息，不要进 listings 公开数据）
 */

import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth } from './_util.js';

const leadsCol = () => db.collection('fuzeyuan_leads');

/* 园区公示价格表（与专题页 #/fuzeyuan 一致）；服务端为准 */
const PRICE_ITEMS = [
  ['隆福苑 1–7 排', 45000],
  ['隆福苑 8–29 排', 47000],
  ['隆福苑 A 区 2 排、3 排', 47000],
  ['隆福苑 A 区 1 排', 62800],
  ['隆福苑 30–56 排', 62800],
  ['永福苑（全部）', 62800],
  ['三穴', 88800],
  ['单穴', 29800],
];
const PRICE_MAP = new Map(PRICE_ITEMS);

const STATUSES = ['new', 'contacted', 'done', 'lost'];

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

/**
 * 身份证号校验：18 位（校验位 + 出生日期合法）或 15 位老号。
 * 返回规范化的号码，不合法返回空串。
 */
function validIdCard(v) {
  const s = String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{15}$/.test(s)) {
    const y = 1900 + Number(s.slice(6, 8));
    const m = Number(s.slice(8, 10));
    const d = Number(s.slice(10, 12));
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? s : '';
  }
  if (!/^\d{17}[\dX]$/.test(s)) return '';
  const y = Number(s.slice(6, 10));
  const m = Number(s.slice(10, 12));
  const d = Number(s.slice(12, 14));
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d || y < 1900) return '';
  const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const c = '10X98765432';
  let sum = 0;
  for (let i = 0; i < 17; i += 1) sum += Number(s[i]) * w[i];
  if (c[sum % 11] !== s[17]) return '';
  return s;
}

export default function registerFuzeyuanRoutes(app) {
  /* ---------------- 公开：提交购买登记 / 预约看墓 ---------------- */
  app.post('/api/fuzeyuan/lead', (req, res) => {
    const body = req.body || {};
    const kind = body.kind === 'visit' ? 'visit' : 'buy';
    const name = str(body.name, 40).trim();
    const phone = str(body.phone, 30).trim();
    const digits = phone.replace(/[^\d]/g, '');
    if (!name) return fail(res, '请填写姓名');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');

    let idCard = '';
    let priceItem = '';
    let amount = 0;
    let visitDate = '';
    let note = '';
    if (kind === 'buy') {
      idCard = validIdCard(body.idCard);
      if (!idCard) return fail(res, '请填写正确的身份证号（18 位）');
      priceItem = str(body.priceItem, 40).trim();
      if (!PRICE_MAP.has(priceItem)) return fail(res, '请选择要购买的墓区');
      amount = PRICE_MAP.get(priceItem);
    } else {
      visitDate = str(body.visitDate, 20).trim();
      if (visitDate && !/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) return fail(res, '预约日期格式不对');
      note = str(body.note, 300).trim();
    }

    /* 简单防刷：同号码 + 同类型 10 分钟内只能提交一次 */
    const recent = leadsCol().find(
      (x) =>
        x.phoneDigits === digits &&
        x.kind === kind &&
        Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) return fail(res, '您刚提交过，工作人员会尽快联系，请勿重复提交', 429, 'duplicate');

    const lead = leadsCol().insert({
      id: newId('fz'),
      kind,
      kindLabel: kind === 'buy' ? '购买登记' : '预约看墓',
      name,
      phone,
      phoneDigits: digits,
      idCard,
      priceItem,
      amount,
      visitDate,
      note,
      status: 'new', // new | contacted | done | lost
      source: str(body.source, 40) || 'fuzeyuan-page',
      userId: req.user?.id || '',
      createdAt: new Date().toISOString(),
    });
    db.flush();

    return data(
      res,
      {
        id: lead.id,
        kind: lead.kind,
        message:
          kind === 'buy'
            ? '购买登记已提交，工作人员会尽快与您联系确认'
            : '预约已提交，工作人员会尽快与您联系确认',
      },
      201,
    );
  });

  /* ---------------- 管理端：查看 / 更新状态 ---------------- */
  app.get('/api/admin/fuzeyuan/leads', (req, res) => {
    mustAdmin(req);
    const all = leadsCol()
      .all()
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const stats = { total: all.length, buy: 0, visit: 0, byStatus: {} };
    for (const x of all) {
      if (x.kind === 'visit') stats.visit += 1;
      else stats.buy += 1;
      const k = x.status || 'new';
      stats.byStatus[k] = (stats.byStatus[k] || 0) + 1;
    }
    return data(res, { items: all.slice(0, 300), stats, prices: PRICE_ITEMS });
  });

  app.delete('/api/admin/fuzeyuan/leads/:id', (req, res) => {
    mustAdmin(req);
    const id = String(req.params.id);
    const cur = leadsCol().get(id);
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    leadsCol().remove(id);
    db.flush();
    return data(res, { ok: true });
  });

  app.put('/api/admin/fuzeyuan/leads/:id/status', (req, res) => {
    mustAdmin(req);
    const id = String(req.params.id);
    const cur = leadsCol().get(id);
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    const status = str(req.body?.status, 20);
    if (!STATUSES.includes(status)) return fail(res, '状态不合法', 400, 'bad_status');
    leadsCol().update(id, { status, updatedAt: new Date().toISOString() });
    db.flush();
    return data(res, { ok: true });
  });
}
