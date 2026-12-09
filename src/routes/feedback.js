/**
 * 小鱼来了 — 联系我 接口
 *
 * 用户：
 *   POST /api/feedback                 提交提问
 *   GET  /api/feedback/mine            我的提问与回复
 *   POST /api/feedback/:id/messages    追加补充说明
 *   GET  /api/feedback/unread          未读回复数
 *
 * 管理端：
 *   GET  /api/admin/feedback           列表（?status=open）
 *   GET  /api/admin/feedback/stats     统计
 *   POST /api/admin/feedback/:id/reply 回复
 *   POST /api/admin/feedback/:id/close 关闭
 *   DELETE /api/admin/feedback/:id     删除
 */

import feedbackSvc from '../services/feedback.js';
import contentGuard from '../services/content-guard.js';
import { httpError } from '../http/app.js';
import { data, fail, str, mustAuth, authUser, queryOf, clientIp } from './_util.js';

function requireAdmin(req) {
  const u = authUser(req);
  if (!u) throw httpError(401, '请先登录', 'login_required');
  if (!u.isAdmin) throw httpError(403, '需要管理员权限', 'forbidden');
  return u;
}

export default function registerFeedbackRoutes(app) {
  /* ---------------- 用户端 ---------------- */

  /* 联系我：可多选话题列表 */
  app.get('/api/feedback/topics', (req, res) => {
    return data(res, { topics: feedbackSvc.CONTACT_TOPICS });
  });

  app.post('/api/feedback', async (req, res) => {
    const user = mustAuth(req);
    // 内容安全：反馈/举报正文也送检 —— 不然这个通道本身就成了违规内容的发布口
    try {
      await contentGuard.assertCleanDeep(str(req.body?.text, 2000), '反馈内容');
    } catch (err) {
      contentGuard.logViolation({
        scene: 'feedback', action: 'blocked', hits: err.hits || [],
        text: str(req.body?.text, 2000), actor: user, ip: clientIp(req),
      }).catch(() => {});
      throw err;
    }
    const item = feedbackSvc.submit(user, {
      text: str(req.body?.text, 2000),
      contact: str(req.body?.contact, 60),
      page: str(req.body?.page, 120),
      topics: Array.isArray(req.body?.topics) ? req.body.topics : [],
      feedId: str(req.body?.feedId, 60),
      toUserId: str(req.body?.toUserId, 60),
      toName: str(req.body?.toName, 60),
    });
    return data(res, { item }, 201);
  });

  /*
   * 匿名举报（公安安全评估第 5 项「投诉举报机制」）。
   *
   * 为什么不复用 /api/feedback：那个接口要求登录。
   * 违法有害信息的举报人往往怕被报复，强迫注册等于劝退；
   * 而《网络安全法》第 47 条要求平台「及时处置」违法信息，
   * 举报口子越顺，处置越及时。所以单独开一个不需登录的通道。
   *
   * 后台仍能拿到：来源 IP、时间、被举报对象的 ID 与链接。
   */
  app.post('/api/report', async (req, res) => {
    const user = authUser(req); // 登录了就跟上身份，没登录就匿名
    const text = str(req.body?.text, 2000);
    if (!text || text.trim().length < 2) {
      return fail(res, '请描述被举报的内容或问题', 400, 'text_required');
    }
    // 举报正文也过内容安全（防止有人拿举报口发违规内容）
    try {
      await contentGuard.assertCleanDeep(text, '举报内容');
    } catch (err) {
      contentGuard.logViolation({
        scene: 'report', action: 'blocked', hits: err.hits || [],
        text, actor: user, ip: clientIp(req),
      }).catch(() => {});
      throw err;
    }
    // 举报类分类固定带上，前端也可再选具体类型
    const picked = (Array.isArray(req.body?.topics) ? req.body.topics : [])
      .filter((t) => feedbackSvc.REPORT_TOPIC_IDS.includes(t));
    const topics = picked.length ? picked : ['report_illegal'];
    const item = feedbackSvc.submit(user, {
      text,
      contact: str(req.body?.contact, 60),
      page: str(req.body?.page, 120),
      feedId: str(req.body?.feedId, 60),
      toUserId: str(req.body?.toUserId, 60),
      toName: str(req.body?.toName, 60),
      topics,
    });
    return data(res, { item, anonymous: !user }, 201);
  });

  app.get('/api/feedback/mine', (req, res) => {
    const user = mustAuth(req);
    const items = feedbackSvc.listMine(user.id);
    return data(res, { items, total: items.length });
  });

  app.post('/api/feedback/:id/messages', (req, res) => {
    const user = mustAuth(req);
    const item = feedbackSvc.appendMyMessage(user, req.params.id, str(req.body?.text, 2000));
    return data(res, { item });
  });

  app.get('/api/feedback/unread', (req, res) => {
    const user = authUser(req);
    if (!user) return data(res, { count: 0 });
    return data(res, { count: feedbackSvc.myUnreadCount(user.id) });
  });

  /* ---------------- 管理端 ---------------- */

  app.get('/api/admin/feedback', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const items = feedbackSvc.adminList({ status: str(q.status, 20) });
    return data(res, { items, total: items.length });
  });

  /** 管理员强提醒：待处理的商务询价 */
  app.get('/api/admin/alerts', (req, res) => {
    const u = authUser(req);
    if (!u || !u.isAdmin) return data(res, { ok: false, businessOpen: 0, businessUnread: 0, latest: [] });
    const s = feedbackSvc.businessInquiryStats();
    return data(res, { ok: true, ...s });
  });

  app.get('/api/admin/feedback/stats', (req, res) => {
    requireAdmin(req);
    return data(res, feedbackSvc.adminStats());
  });

  app.post('/api/admin/feedback/:id/reply', (req, res) => {
    const admin = requireAdmin(req);
    const item = feedbackSvc.adminReply(admin, req.params.id, str(req.body?.text, 2000));
    return data(res, { item });
  });

  app.post('/api/admin/feedback/:id/close', (req, res) => {
    requireAdmin(req);
    const item = feedbackSvc.adminClose(req.params.id);
    return data(res, { item });
  });

  app.delete('/api/admin/feedback/:id', (req, res) => {
    requireAdmin(req);
    return data(res, feedbackSvc.adminRemove(req.params.id));
  });

  void fail;
}
