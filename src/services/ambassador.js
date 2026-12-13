/**
 * 小鱼来了 — 招商大使报名
 *
 * 背景：丽水经济技术开发区招商专题页要「全国招募招商大使 100 人」。
 * 大使的职责是把自己身边的产业资源（想扩产、想搬迁、想新建基地的企业）
 * 对接到园区；平台负责收集、去重、跟进。
 *
 * 为什么单独建一个集合，而不复用 stewards（主理人）：
 *   主理人是「付费买身份」的城市/行业/渠道代理人，有年费与审核；
 *   招商大使是「免费报名 + 按结果激励」的举荐人，量大、门槛低。
 *   两者的字段、审核链路、结算方式都不同，混用会让两边都别扭。
 *
 * 名额：目标是 100 人。超过仍接受报名，但标记为候补（waitlist），
 * 不硬拦 —— 硬拦会让真正有资源的人进不来，也不符合「招募」的语义。
 */
import db, { newId } from '../store/db.js';

const GOAL = 100;

const col = () => db.collection('invest_ambassadors');

/** 去掉尖括号、限长，避免把 HTML 塞进后台 */
function clean(v, n = 120) {
  return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
}

/** 手机号宽松校验：11 位大陆手机，或 7-20 位带国际前缀 */
export function normalizePhone(v) {
  const s = String(v || '').replace(/[\s-]/g, '');
  if (/^1[3-9]\d{9}$/.test(s)) return s;
  if (/^\+?\d{7,20}$/.test(s)) return s;
  return '';
}

/** 已报名数量（含候补），用于页面显示「已报名 N/100」 */
export function stats() {
  const all = col().all();
  const approved = all.filter((x) => x.status === 'approved').length;
  const waitlist = all.filter((x) => x.status === 'waitlist').length;
  return {
    goal: GOAL,
    total: all.length,
    approved,
    pending: all.filter((x) => x.status === 'pending').length,
    waitlist,
    remaining: Math.max(0, GOAL - approved),
  };
}

/**
 * 提交报名。
 * 同一个手机号重复提交不新增，而是更新已有记录（保留原 id 与创建时间），
 * 避免同一个大使刷出十几条把名额顶满。
 */
export function submit(user, body = {}) {
  const name = clean(body.name, 40);
  const phone = normalizePhone(body.phone);
  if (!name) {
    const e = new Error('请填写姓名');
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

  const rows = col().all();
  const dup = rows.find((x) => x.phone === phone);
  const s = stats();
  /*
   * 候补判定按「已被受理的人数」算，不按总条数 ——
   * 否则重复提交与未审记录会把名额提前占满。
   */
  const status = s.approved + s.pending >= GOAL ? 'waitlist' : 'pending';

  const patch = {
    name,
    phone,
    city: clean(body.city, 40),
    province: clean(body.province, 40),
    org: clean(body.org, 80),
    role: clean(body.role, 40),
    industry: clean(body.industry, 40),
    resources: clean(body.resources, 500),
    wechat: clean(body.wechat, 60),
    source: clean(body.source, 40) || 'lishui-topic',
    userId: user ? user.id : '',
    updatedAt: new Date().toISOString(),
  };

  if (dup) {
    const updated = col().update(dup.id, patch);
    return { item: updated, updated: true, status: updated.status };
  }

  const item = col().insert({
    id: newId('amb'),
    ...patch,
    status,
    createdAt: new Date().toISOString(),
  });
  return { item, updated: false, status: item.status };
}

/** 后台列表：按状态筛，默认全部 */
export function adminList({ status = '', keyword = '' } = {}) {
  let rows = col().all();
  if (status && status !== 'all') rows = rows.filter((x) => x.status === status);
  const kw = String(keyword || '').trim().toLowerCase();
  if (kw) {
    rows = rows.filter((x) =>
      [x.name, x.phone, x.city, x.org, x.industry, x.resources]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kw)),
    );
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, 300);
}

/** 审核：approved / waitlist / rejected */
export function review(id, status) {
  const ok = ['approved', 'waitlist', 'rejected', 'pending'];
  if (!ok.includes(status)) return null;
  const row = col().get(id);
  if (!row) return null;
  return col().update(id, { status, reviewedAt: new Date().toISOString() });
}

export default { submit, stats, adminList, review, normalizePhone, GOAL };
