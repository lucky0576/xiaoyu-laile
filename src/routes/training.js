/**
 * AI 培训 —— 报名接口
 *
 * 公开：
 *   GET  /api/training/meta                 课程/师资/就业/流程/FAQ
 *   POST /api/training/enroll               报名留资
 *
 * 管理端：
 *   GET  /api/admin/training/enrollments    报名列表（带筛选与统计）
 *   PUT  /api/admin/training/enrollments/:id  更新跟进状态 / 备注
 *   DELETE /api/admin/training/enrollments/:id 删除（误填）
 *
 * 线索模型对齐 geo_leads：同号码 10 分钟内只能提交一次，避免刷单。
 */
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth, num } from './_util.js';
import {
  TRAINING_META,
  TRAINING_STATS,
  TRAINING_TRACKS,
  TRAINING_JOBS,
  TRAINING_TEACHERS,
  TRAINING_FACTS,
  TRAINING_FLOW,
  TRAINING_FAQ,
  TRAINING_PERKS,
  TRAINING_INTENTS,
} from '../data/training.js';

const enrollCol = () => db.collection('training_enrollments');

/** 跟进状态：按销售漏斗走 */
const STATUSES = ['new', 'contacted', 'enrolled', 'lost'];

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

export default function registerTrainingRoutes(app) {
  /* ================================================================ */
  /* 公开                                                              */
  /* ================================================================ */

  app.get('/api/training/meta', (req, res) =>
    data(res, {
      meta: TRAINING_META,
      stats: TRAINING_STATS,
      tracks: TRAINING_TRACKS,
      jobs: TRAINING_JOBS,
      teachers: TRAINING_TEACHERS,
      facts: TRAINING_FACTS,
      flow: TRAINING_FLOW,
      faq: TRAINING_FAQ,
      perks: TRAINING_PERKS,
      intents: TRAINING_INTENTS,
    }),
  );

  /** 报名留资 */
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

    // 防刷：同号码 10 分钟内只收一次
    const recent = enrollCol().find(
      (x) => x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) {
      return fail(res, '您刚提交过，老师会尽快联系，请勿重复提交', 429, 'duplicate');
    }

    // 意向班型名（方便后台直接看）
    const hit = TRAINING_INTENTS.find((x) => x.value === intent);
    const intentLabel = hit ? hit.label : '未指定';

    const rec = enrollCol().insert({
      id: newId('train'),
      name,
      phone,
      phoneDigits: digits,
      city,
      intent,
      intentLabel,
      message,
      status: 'new', // new | contacted | enrolled | lost
      source,
      userId: req.user?.id || '',
      adminNote: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    db.flush();

    return data(
      res,
      {
        id: rec.id,
        message: '已收到，老师会在 1 个工作日内联系你',
      },
      201,
    );
  });

  /* ================================================================ */
  /* 管理端                                                            */
  /* ================================================================ */

  app.get('/api/admin/training/enrollments', (req, res) => {
    mustAdmin(req);
    const status = str(req.query.status, 20);
    const q = str(req.query.q, 60).toLowerCase();
    const limit = Math.min(num(req.query.limit, 200) || 200, 500);

    let items = enrollCol().all();

    if (status && STATUSES.includes(status)) {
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
    const total = items.length;

    // 统计（基于全量，不受筛选影响，方便看整体）
    const all = enrollCol().all();
    const stats = {
      total: all.length,
      new: all.filter((x) => x.status === 'new').length,
      contacted: all.filter((x) => x.status === 'contacted').length,
      enrolled: all.filter((x) => x.status === 'enrolled').length,
      lost: all.filter((x) => x.status === 'lost').length,
      today: all.filter((x) => String(x.createdAt || '').slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
    };

    return data(res, {
      items: items.slice(0, limit),
      total,
      stats,
      statuses: STATUSES,
    });
  });

  app.put('/api/admin/training/enrollments/:id', (req, res) => {
    const user = mustAdmin(req);
    const rec = enrollCol().get(req.params.id);
    if (!rec) throw httpError(404, '报名记录不存在');

    const patch = {};
    const body = req.body || {};

    if (body.status !== undefined) {
      const s = str(body.status, 20);
      if (!STATUSES.includes(s)) return fail(res, '状态不合法');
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
