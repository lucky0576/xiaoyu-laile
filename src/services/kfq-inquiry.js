/**
 * 小鱼来了 — 园区入驻咨询（丽水经开区专题页用）
 *
 * 和「招商大使报名」的区别：
 *   大使 = 帮我推荐企业的人（渠道方）
 *   入驻咨询 = 自己就是想来落地的企业（需求方）
 * 两类线索的跟进方式完全不同，混在一张表里会让招商部门分不清谁是谁，
 * 所以单独一个集合。
 */
import db, { newId } from '../store/db.js';

const col = () => db.collection('kfq_inquiries');

const INTENTS = [
  { id: 'land', name: '要土地自建' },
  { id: 'plant', name: '要标准/定制厂房' },
  { id: 'both', name: '两者都在看' },
  { id: 'unsure', name: '还没定，先了解' },
];

const INDUSTRY_CHOICES = ['半导体', '健康医药', '成套装备', '新材料', '其他'];

function clean(v, n = 120) {
  return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
}

export function normalizePhone(v) {
  const s = String(v || '').replace(/[\s-]/g, '');
  if (/^1[3-9]\d{9}$/.test(s)) return s;
  if (/^\+?\d{7,20}$/.test(s)) return s;
  return '';
}

export function stats() {
  const all = col().all();
  return {
    total: all.length,
    pending: all.filter((x) => x.status === 'pending').length,
    contacted: all.filter((x) => x.status === 'contacted').length,
  };
}

/** 提交入驻咨询。手机号重复时更新原记录，避免同一家企业刷出多条。 */
export function submit(user, body = {}) {
  const company = clean(body.company, 80);
  const name = clean(body.name, 40);
  const phone = normalizePhone(body.phone);
  if (!company) {
    const e = new Error('请填写企业名称');
    e.statusCode = 400;
    e.code = 'company_required';
    throw e;
  }
  if (!name) {
    const e = new Error('请填写联系人');
    e.statusCode = 400;
    e.code = 'name_required';
    throw e;
  }
  if (!phone) {
    const e = new Error('请填写正确的手机号');
    e.statusCode = 400;
    e.code = 'phone_invalid';
    throw e;
  }

  const intent = INTENTS.some((x) => x.id === body.intent) ? body.intent : 'unsure';
  const now = new Date().toISOString();
  const patch = {
    company,
    name,
    phone,
    intent,
    intentName: (INTENTS.find((x) => x.id === intent) || {}).name || '',
    industry: INDUSTRY_CHOICES.includes(body.industry) ? body.industry : clean(body.industry, 30),
    investAmount: clean(body.investAmount, 40),
    areaNeed: clean(body.areaNeed, 60),
    message: clean(body.message, 800),
    source: clean(body.source, 40) || 'lishui-topic',
    userId: user ? user.id : '',
    updatedAt: now,
  };

  const rows = col().all();
  const dup = rows.find((x) => x.phone === phone && x.company === company);
  if (dup) {
    const updated = col().update(dup.id, patch);
    return { item: updated, updated: true };
  }

  const item = col().insert({
    id: newId('inq'),
    ...patch,
    status: 'pending',
    createdAt: now,
  });
  return { item, updated: false };
}

export function adminList({ status = '', keyword = '' } = {}) {
  let rows = col().all();
  if (status && status !== 'all') rows = rows.filter((x) => x.status === status);
  const kw = String(keyword || '').trim().toLowerCase();
  if (kw) {
    rows = rows.filter((x) =>
      [x.company, x.name, x.phone, x.industry, x.message]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kw)),
    );
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, 300);
}

export function markContacted(id, note = '') {
  const row = col().get(id);
  if (!row) return null;
  return col().update(id, {
    status: 'contacted',
    contactNote: clean(note, 300),
    contactedAt: new Date().toISOString(),
  });
}

export { INTENTS, INDUSTRY_CHOICES };
export default { submit, stats, adminList, markContacted, INTENTS, INDUSTRY_CHOICES, normalizePhone };
