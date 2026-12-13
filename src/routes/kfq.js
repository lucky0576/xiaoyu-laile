/**
 * 丽水经开区官网资讯接口
 *
 * GET /api/kfq/news           最新资讯（可按栏目过滤、限制条数）
 * GET /api/kfq/news/columns   栏目清单
 * POST /api/kfq/news/crawl    手动触发抓取（管理员）
 */
import { data, fail, num, str, mustAuth, authUser, rateLimit, clientIp } from './_util.js';
import kfqSvc from '../services/kfq-news.js';
import inquirySvc from '../services/kfq-inquiry.js';
import contentGuard from '../services/content-guard.js';
import notifySvc from '../services/notify.js';

export default function registerKfqRoutes(app) {
  app.get('/api/kfq/news', (req, res) => {
    const r = kfqSvc.latest({
      col: str(req.query.col, 20),
      limit: num(req.query.limit, 20),
    });
    return data(res, { ...r, lastCrawlAt: kfqSvc.lastCrawlAt() });
  });

  app.get('/api/kfq/news/columns', (req, res) => {
    return data(res, {
      columns: kfqSvc.COLUMNS.map((c) => ({ key: c.key, name: c.name })),
      lastCrawlAt: kfqSvc.lastCrawlAt(),
    });
  });

  app.post('/api/kfq/news/crawl', async (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const r = await kfqSvc.crawlAll();
    return data(res, r);
  });

  /* ------------------------------------------------------------------ */
  /* 园区入驻咨询                                                        */
  /* ------------------------------------------------------------------ */

  /** 表单选项（前端渲染下拉用，避免两端写死） */
  app.get('/api/kfq/inquiry/options', (req, res) => {
    return data(res, {
      intents: inquirySvc.INTENTS,
      industries: inquirySvc.INDUSTRY_CHOICES,
      stats: inquirySvc.stats(),
    });
  });

  /**
   * 提交入驻咨询。
   * 允许未登录 —— 招商页首要目标是让企业把需求留下，
   * 强制注册会劝退大量只想问一句的老板。
   * 防滥用：IP 限流 + 留言内容送检 + 同企业同手机去重。
   */
  app.post('/api/kfq/inquiry', async (req, res) => {
    const user = authUser(req);
    const ip = clientIp(req);
    const rl = rateLimit(`inq:${ip}`, 5, 10 * 60_000);
    if (!rl.ok) {
      return fail(res, `提交过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    }

    const body = req.body || {};
    const message = str(body.message, 800);
    if (message) {
      await contentGuard.assertCleanDeep(message, '咨询留言');
    }

    let r;
    try {
      r = inquirySvc.submit(user, {
        company: body.company,
        name: body.name,
        phone: body.phone,
        intent: body.intent,
        industry: body.industry,
        investAmount: body.investAmount,
        areaNeed: body.areaNeed,
        message,
        source: body.source,
      });
    } catch (err) {
      return fail(res, err.message || '提交失败', err.statusCode || 400, err.code || 'bad_request');
    }

    if (user) {
      try {
        notifySvc.notify({
          userId: user.id,
          type: 'system',
          title: r.updated ? '入驻咨询已更新' : '入驻咨询已收到',
          body: '园区招商部门会尽快与你联系，确认产业方向与用地/厂房需求。',
          link: '#/lishui',
        });
      } catch {
        /* ignore */
      }
    }

    return data(res, { ...r, stats: inquirySvc.stats() }, r.updated ? 200 : 201);
  });

  /** 后台：咨询列表 */
  app.get('/api/admin/kfq/inquiries', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    return data(res, {
      items: inquirySvc.adminList({
        status: String(req.query.status || ''),
        keyword: String(req.query.q || ''),
      }),
      stats: inquirySvc.stats(),
    });
  });

  /** 后台：标记已联系 */
  app.post('/api/admin/kfq/inquiries/:id/contacted', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const row = inquirySvc.markContacted(req.params.id, String(req.body?.note || ''));
    if (!row) return fail(res, '记录不存在', 404, 'not_found');
    return data(res, { item: row, stats: inquirySvc.stats() });
  });
}
