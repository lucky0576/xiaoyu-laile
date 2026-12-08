/**
 * AI 培训 —— 接口（产学融合 · 机构合作）
 *
 * 公开：
 *   GET  /api/training/meta            课程 + 合作模式 + 流程 + FAQ
 *   POST /api/training/partner         机构合作意向（主入口）
 *   POST /api/training/enroll          学员报名（次要入口）
 *
 * 管理端：
 *   GET  /api/admin/training/partners            机构合作清单 + 统计
 *   PUT  /api/admin/training/partners/:id        改状态/备注
 *   DELETE /api/admin/training/partners/:id
 *   GET  /api/admin/training/enrollments         学员报名清单 + 统计
 *   PUT  /api/admin/training/enrollments/:id
 *   DELETE /api/admin/training/enrollments/:id
 *
 * 两条线索分两个集合存：
 *   training_partners      机构合作（字段：机构名/类型/联系人/职务/意向）
 *   training_enrollments   学员报名（字段：姓名/意向班型/城市）
 * 分开存是因为字段和跟进逻辑不一样，混在一张表里后面查起来很别扭。
 */
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, num, mustAuth } from './_util.js';
import {
  TRAINING_META,
  TRAINING_STATS,
  PARTNER_TYPES,
  TRAINING_GROUPS,
  COOP_MODELS,
  PARTNER_BENEFITS,
  PARTNER_FLOW,
  TRAINING_TRACKS,
  TRAINING_JOBS,
  TRAINING_TEACHERS,
  TRAINING_FACTS,
  TRAINING_FLOW,
  TRAINING_PERKS,
  TRAINING_INTENTS,
  PARTNER_FAQ,
  TRAINING_FAQ,
  PARTNER_INTENT_OPTIONS,
  TRAINING_PROJECTS,
  ZJU_OPC,
} from '../data/training.js';

const partnerCol = () => db.collection('training_partners');
const enrollCol = () => db.collection('training_enrollments');

const ENROLL_STATUSES = ['new', 'contacted', 'enrolled', 'lost'];
/** 机构合作的漏斗：新线索 → 已沟通 → 方案中 → 已签约 → 已流失 */
const PARTNER_STATUSES = ['new', 'contacted', 'proposal', 'signed', 'lost'];

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

/** 同号 10 分钟内只收一次（防刷） */
function isDuplicate(col, digits) {
  return col.find(
    (x) => x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
  ).length > 0;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function registerTrainingRoutes(app) {
  /* ================================================================ */
  /* 公开                                                              */
  /* ================================================================ */

  app.get('/api/training/meta', (req, res) =>
    data(res, {
      meta: TRAINING_META,
      stats: TRAINING_STATS,
      /* 合作主线 */
      partnerTypes: PARTNER_TYPES,
      groups: TRAINING_GROUPS,
      coopModels: COOP_MODELS,
      benefits: PARTNER_BENEFITS,
      partnerFlow: PARTNER_FLOW,
      partnerFaq: PARTNER_FAQ,
      intentOptions: PARTNER_INTENT_OPTIONS,
      /* 课程底座 */
      tracks: TRAINING_TRACKS,
      /* 学员入口 */
      jobs: TRAINING_JOBS,
      teachers: TRAINING_TEACHERS,
      facts: TRAINING_FACTS,
      flow: TRAINING_FLOW,
      perks: TRAINING_PERKS,
      intents: TRAINING_INTENTS,
      faq: TRAINING_FAQ,
      /* 两个培训项目（2026-12 拆分：中甲 AI 培训 / 浙江大学 OPC 培训） */
      projects: TRAINING_PROJECTS,
      zjuOpc: ZJU_OPC,
    }),
  );

  /** 机构合作意向（主入口） */
  app.post('/api/training/partner', (req, res) => {
    const body = req.body || {};
    const org = str(body.org, 120);
    const orgType = str(body.orgType, 30);
    const contact = str(body.contact, 40);
    const title = str(body.title, 40);
    const phone = str(body.phone, 30);
    const city = str(body.city, 40);
    const intent = str(body.intent, 40) || 'unsure';
    const message = str(body.message, 1500);
    const source = str(body.source, 60) || 'training-page';

    if (!org) return fail(res, '请填写机构名称');
    if (!contact) return fail(res, '请填写联系人');
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');

    if (isDuplicate(partnerCol(), digits)) {
      return fail(res, '您刚提交过，同事会尽快联系，请勿重复提交', 429, 'duplicate');
    }

    const typeHit = PARTNER_TYPES.find((x) => x.key === orgType);
    const intentHit = PARTNER_INTENT_OPTIONS.find((x) => x.value === intent);

    const rec = partnerCol().insert({
      id: newId('tpar'),
      org,
      orgType: typeHit ? orgType : 'other',
      orgTypeLabel: typeHit ? typeHit.name : '其他',
      contact,
      title,
      phone,
      phoneDigits: digits,
      city,
      intent,
      intentLabel: intentHit ? intentHit.label : '未指定',
      message,
      status: 'new',
      source,
      userId: req.user?.id || '',
      adminNote: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    db.flush();

    return data(
      res,
      { id: rec.id, message: '已收到，同事会在 1 个工作日内联系你' },
      201,
    );
  });

  /** 学员报名（次要入口） */
  app.post('/api/training/enroll', (req, res) => {
    const body = req.body || {};
    const name = str(body.name, 40);
    const phone = str(body.phone, 30);
    const city = str(body.city, 40);
    const intent = str(body.intent, 40) || 'unsure';
    const message = str(body.message, 1000);
    const source = str(body.source, 60) || 'training-page';

    if (!name) return fail(res, '请填写姓名');
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的手机号');

    if (isDuplicate(enrollCol(), digits)) {
      return fail(res, '您刚提交过，老师会尽快联系，请勿重复提交', 429, 'duplicate');
    }

    const hit = TRAINING_INTENTS.find((x) => x.value === intent);

    const rec = enrollCol().insert({
      id: newId('train'),
      name,
      phone,
      phoneDigits: digits,
      city,
      intent,
      intentLabel: hit ? hit.label : '未指定',
      message,
      status: 'new',
      source,
      userId: req.user?.id || '',
      adminNote: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    db.flush();

    return data(res, { id: rec.id, message: '已收到，老师会在 1 个工作日内联系你' }, 201);
  });

  /* ================================================================ */
  /* 管理端 · 机构合作                                                  */
  /* ================================================================ */

  app.get('/api/admin/training/partners', (req, res) => {
    mustAdmin(req);
    const status = str(req.query.status, 20);
    const q = str(req.query.q, 60).toLowerCase();
    const limit = Math.min(num(req.query.limit, 200) || 200, 500);

    let items = partnerCol().all();
    const all = items;

    if (status && PARTNER_STATUSES.includes(status)) {
      items = items.filter((x) => x.status === status);
    }
    if (q) {
      items = items.filter((x) =>
        [x.org, x.contact, x.phone, x.city, x.orgTypeLabel, x.intentLabel, x.message]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      );
    }

    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const stats = {
      total: all.length,
      new: all.filter((x) => x.status === 'new').length,
      contacted: all.filter((x) => x.status === 'contacted').length,
      proposal: all.filter((x) => x.status === 'proposal').length,
      signed: all.filter((x) => x.status === 'signed').length,
      lost: all.filter((x) => x.status === 'lost').length,
      today: all.filter((x) => String(x.createdAt || '').slice(0, 10) === todayStr()).length,
    };

    return data(res, { items: items.slice(0, limit), total: items.length, stats, statuses: PARTNER_STATUSES });
  });

  app.put('/api/admin/training/partners/:id', (req, res) => {
    const user = mustAdmin(req);
    const rec = partnerCol().get(req.params.id);
    if (!rec) throw httpError(404, '合作意向不存在');

    const body = req.body || {};
    const patch = {};
    if (body.status !== undefined) {
      const s = str(body.status, 20);
      if (!PARTNER_STATUSES.includes(s)) return fail(res, '状态不合法');
      patch.status = s;
    }
    if (body.adminNote !== undefined) patch.adminNote = str(body.adminNote, 800);
    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = user.nickname || user.id;

    partnerCol().update(rec.id, patch);
    db.flush();
    return data(res, partnerCol().get(rec.id));
  });

  app.delete('/api/admin/training/partners/:id', (req, res) => {
    mustAdmin(req);
    const rec = partnerCol().get(req.params.id);
    if (!rec) throw httpError(404, '合作意向不存在');
    partnerCol().remove(rec.id);
    db.flush();
    return data(res, { removed: true });
  });

  /* ================================================================ */
  /* 管理端 · 学员报名                                                  */
  /* ================================================================ */

  app.get('/api/admin/training/enrollments', (req, res) => {
    mustAdmin(req);
    const status = str(req.query.status, 20);
    const q = str(req.query.q, 60).toLowerCase();
    const limit = Math.min(num(req.query.limit, 200) || 200, 500);

    let items = enrollCol().all();
    const all = items;

    if (status && ENROLL_STATUSES.includes(status)) {
      items = items.filter((x) => x.status === status);
    }
    if (q) {
      items = items.filter((x) =>
        [x.name, x.phone, x.city, x.intentLabel, x.message]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      );
    }

    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const stats = {
      total: all.length,
      new: all.filter((x) => x.status === 'new').length,
      contacted: all.filter((x) => x.status === 'contacted').length,
      enrolled: all.filter((x) => x.status === 'enrolled').length,
      lost: all.filter((x) => x.status === 'lost').length,
      today: all.filter((x) => String(x.createdAt || '').slice(0, 10) === todayStr()).length,
    };

    return data(res, { items: items.slice(0, limit), total: items.length, stats, statuses: ENROLL_STATUSES });
  });

  app.put('/api/admin/training/enrollments/:id', (req, res) => {
    const user = mustAdmin(req);
    const rec = enrollCol().get(req.params.id);
    if (!rec) throw httpError(404, '报名记录不存在');

    const body = req.body || {};
    const patch = {};
    if (body.status !== undefined) {
      const s = str(body.status, 20);
      if (!ENROLL_STATUSES.includes(s)) return fail(res, '状态不合法');
      patch.status = s;
    }
    if (body.adminNote !== undefined) patch.adminNote = str(body.adminNote, 500);

    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = user.nickname || user.id;

    enrollCol().update(rec.id, patch);
    db.flush();
    return data(res, enrollCol().get(rec.id));
  });

  app.delete('/api/admin/training/enrollments/:id', (req, res) => {
    mustAdmin(req);
    const rec = enrollCol().get(req.params.id);
    if (!rec) throw httpError(404, '报名记录不存在');
    enrollCol().remove(rec.id);
    db.flush();
    return data(res, { removed: true });
  });

  return app;
}
