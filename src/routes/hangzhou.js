/**
 * 小鱼来了 — 杭州「AI+X」场景供需对接接口
 *
 * 公开：
 *   GET  /api/hangzhou/meta                 统计 + 分类 + 官方联系方式
 *   GET  /api/hangzhou/needs                场景需求清单（10 条）
 *   GET  /api/hangzhou/needs/:id            需求详情
 *   GET  /api/hangzhou/caps                 场景能力清单（20 家）
 *   GET  /api/hangzhou/caps/:id             能力详情
 *   GET  /api/hangzhou/needs/:id/match      给需求推荐能力方
 *   GET  /api/hangzhou/caps/:id/match       给能力方推荐可对接需求
 *
 * 需登录：
 *   POST /api/hangzhou/intent               提交对接意向
 *   GET  /api/hangzhou/my-intents           我的对接
 *
 * 管理端：
 *   GET  /api/admin/hangzhou/intents        全部对接意向
 *   POST /api/admin/hangzhou/intents/:id/status  更新状态
 */

import { httpError } from '../http/app.js';
import {
  data, fail, str, num, mustAuth, clientIp, rateLimit,
} from './_util.js';
import hzSvc, {
  HZ_CATEGORIES,
  HZ_CONTACT,
  INTENT_STATUS,
} from '../services/hangzhou.js';
import {
  BAIDU_SCENES,
  BAIDU_SCENES_CAPTURED_AT,
  BAIDU_SCENES_SOURCE_URL,
  BAIDU_SCENES_SOURCE_NAME,
} from '../data/baidu-scenes.js';

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

function bizFail(res, err, fallback) {
  return fail(res, err?.message || fallback, err?.status || 400, err?.code || 'bad_request');
}

export default function registerHangzhouRoutes(app) {
  /* ---------------- 元信息 ---------------- */
  app.get('/api/hangzhou/meta', (req, res) => {
    return data(res, {
      categories: HZ_CATEGORIES,
      contact: HZ_CONTACT,
      statuses: Object.entries(INTENT_STATUS).map(([id, name]) => ({ id, name })),
      stats: hzSvc.sceneStats(),
    });
  });

  /* ---------------- 百度场景（百度众测 · 采集渠道项目广场 快照） ---------------- */
  app.get('/api/hangzhou/baidu-scenes', (req, res) => {
    return data(res, {
      items: BAIDU_SCENES,
      total: BAIDU_SCENES.length,
      capturedAt: BAIDU_SCENES_CAPTURED_AT,
      sourceUrl: BAIDU_SCENES_SOURCE_URL,
      sourceName: BAIDU_SCENES_SOURCE_NAME,
    });
  });

  /* ---------------- 需求 ---------------- */
  app.get('/api/hangzhou/needs', (req, res) => {
    const items = hzSvc.listNeeds({
      q: String(req.query.q || '').trim().slice(0, 60),
      type: String(req.query.type || '').trim(),
    });
    return data(res, { items, total: items.length });
  });

  app.get('/api/hangzhou/needs/:id', (req, res) => {
    const n = hzSvc.getNeed(req.params.id);
    if (!n) return fail(res, '需求不存在', 404, 'not_found');
    return data(res, { need: n });
  });

  app.get('/api/hangzhou/needs/:id/match', (req, res) => {
    const r = hzSvc.matchCapsForNeed(req.params.id, Math.min(20, num(req.query.limit, 6)));
    if (!r) return fail(res, '需求不存在', 404, 'not_found');
    return data(res, r);
  });

  /* ---------------- 能力 ---------------- */
  app.get('/api/hangzhou/caps', (req, res) => {
    const items = hzSvc.listCaps({
      q: String(req.query.q || '').trim().slice(0, 60),
      category: String(req.query.category || '').trim(),
    });
    return data(res, { items, total: items.length });
  });

  app.get('/api/hangzhou/caps/:id', (req, res) => {
    const c = hzSvc.getCap(req.params.id);
    if (!c) return fail(res, '能力方不存在', 404, 'not_found');
    return data(res, { cap: c });
  });

  app.get('/api/hangzhou/caps/:id/match', (req, res) => {
    const r = hzSvc.matchNeedsForCap(req.params.id, Math.min(20, num(req.query.limit, 6)));
    if (!r) return fail(res, '能力方不存在', 404, 'not_found');
    return data(res, r);
  });

  /* ---------------- 对接意向 ---------------- */
  app.post('/api/hangzhou/intent', (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`hz-intent:${user.id || clientIp(req)}`, 10, 600_000);
    if (!rl.ok) return fail(res, `提交太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const body = req.body || {};
    if (!body.targetId) return fail(res, '缺少对接对象');
    const phone = String(body.contactPhone || '').replace(/[^\d+]/g, '');
    if (!phone || phone.length < 7) return fail(res, '请填写联系电话', 400, 'phone_required');

    try {
      const rec = hzSvc.submitIntent(user, body);
      return data(res, { intent: rec }, 201);
    } catch (err) {
      return bizFail(res, err, '提交失败');
    }
  });

  app.get('/api/hangzhou/my-intents', (req, res) => {
    const user = mustAuth(req);
    const items = hzSvc.listMyIntents(user.id);
    return data(res, { items, total: items.length });
  });

  /* ================================================================ */
  /* 管理端：需求 / 能力 CRUD                                          */
  /* ================================================================ */

  app.get('/api/admin/hangzhou/needs', (req, res) => {
    mustAdmin(req);
    const items = hzSvc.listNeedsAdmin({ q: String(req.query.q || '').trim().slice(0, 60) });
    return data(res, { items, total: items.length });
  });

  app.post('/api/admin/hangzhou/needs', (req, res) => {
    mustAdmin(req);
    try {
      return data(res, { need: hzSvc.createNeed(req.body || {}) }, 201);
    } catch (err) {
      return bizFail(res, err, '创建失败');
    }
  });

  app.put('/api/admin/hangzhou/needs/:id', (req, res) => {
    mustAdmin(req);
    try {
      return data(res, { need: hzSvc.updateNeed(req.params.id, req.body || {}) });
    } catch (err) {
      return bizFail(res, err, '修改失败');
    }
  });

  app.delete('/api/admin/hangzhou/needs/:id', (req, res) => {
    mustAdmin(req);
    const ok = hzSvc.deleteNeed(req.params.id);
    if (!ok) return fail(res, '需求不存在', 404, 'not_found');
    return data(res, { deleted: true });
  });

  app.get('/api/admin/hangzhou/caps', (req, res) => {
    mustAdmin(req);
    const items = hzSvc.listCapsAdmin({
      q: String(req.query.q || '').trim().slice(0, 60),
      category: String(req.query.category || '').trim(),
    });
    return data(res, { items, total: items.length });
  });

  app.post('/api/admin/hangzhou/caps', (req, res) => {
    mustAdmin(req);
    try {
      return data(res, { cap: hzSvc.createCap(req.body || {}) }, 201);
    } catch (err) {
      return bizFail(res, err, '创建失败');
    }
  });

  app.put('/api/admin/hangzhou/caps/:id', (req, res) => {
    mustAdmin(req);
    try {
      return data(res, { cap: hzSvc.updateCap(req.params.id, req.body || {}) });
    } catch (err) {
      return bizFail(res, err, '修改失败');
    }
  });

  app.delete('/api/admin/hangzhou/caps/:id', (req, res) => {
    mustAdmin(req);
    const ok = hzSvc.deleteCap(req.params.id);
    if (!ok) return fail(res, '能力方不存在', 404, 'not_found');
    return data(res, { deleted: true });
  });

  /* ================================================================ */
  /* 管理端：批量导入                                                  */
  /* ================================================================ */

  /**
   * POST /api/admin/hangzhou/import
   * body: { kind: 'needs' | 'caps', text: 'JSON 或 TSV' }
   */
  app.post('/api/admin/hangzhou/import', (req, res) => {
    mustAdmin(req);
    const kind = str(req.body?.kind, 10) === 'caps' ? 'caps' : 'needs';
    const text = String(req.body?.text || '');
    if (text.length > 400_000) return fail(res, '导入内容过大，请分批导入', 413, 'too_large');
    try {
      return data(res, hzSvc.importBatch(kind, text));
    } catch (err) {
      return bizFail(res, err, '导入失败');
    }
  });

  /** POST /api/admin/hangzhou/clear-imported  { kind } */
  app.post('/api/admin/hangzhou/clear-imported', (req, res) => {
    mustAdmin(req);
    const kind = str(req.body?.kind, 10) === 'caps' ? 'caps' : 'needs';
    const removed = hzSvc.clearImported(kind);
    return data(res, { removed });
  });

    /* ---------------- 百度场景 · 报价（2026-12-28） ---------------- */
  app.post('/api/hangzhou/baidu-quote', (req, res) => {
    const user = mustAuth(req);
    try {
      const rec = hzSvc.submitBaiduQuote(user, req.body || {});
      return data(res, { quote: rec }, 201);
    } catch (err) {
      return fail(res, err.message || '提交失败', err.status || 400, 'baidu_quote_failed');
    }
  });

  app.get('/api/hangzhou/baidu-quote/mine', (req, res) => {
    const user = mustAuth(req);
    const items = hzSvc.listMyBaiduQuotes(user.id);
    return data(res, { items, total: items.length });
  });

  app.get('/api/admin/hangzhou/baidu-quotes', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const items = hzSvc.listAllBaiduQuotes({ status: String(req.query.status || ''), inquiryId: String(req.query.inquiryId || '') });
    return data(res, { items, total: items.length });
  });

  app.post('/api/admin/hangzhou/baidu-quotes/:id/review', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    try {
      const rec = hzSvc.reviewBaiduQuote(user, req.params.id, { status: String(req.body?.status || 'approved'), reason: String(req.body?.reason || '') });
      return data(res, { quote: rec });
    } catch (err) {
      return fail(res, err.message || '操作失败', err.status || 400, 'baidu_quote_review_failed');
    }
  });

/* ---------------- 管理端 ---------------- */
  app.get('/api/admin/hangzhou/intents', (req, res) => {
    mustAdmin(req);
    const items = hzSvc.listAllIntents({
      status: str(req.query.status, 20),
      limit: num(req.query.limit, 100),
    });
    return data(res, { items, total: items.length });
  });

  app.post('/api/admin/hangzhou/intents/:id/status', (req, res) => {
    mustAdmin(req);
    try {
      const rec = hzSvc.setIntentStatus(req.params.id, str(req.body?.status, 20));
      if (!rec) return fail(res, '记录不存在', 404, 'not_found');
      return data(res, { intent: rec });
    } catch (err) {
      return bizFail(res, err, '更新失败');
    }
  });

  return app;
}
