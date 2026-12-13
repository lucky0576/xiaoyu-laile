/**
 * 招商大使报名接口
 *
 * 路径用 /api/ambassador 前缀，不能用 /api/invest ——
 * src/routes/invest.js 里已有 `app.get('/api/invest/:id')`（种子轮融资详情），
 * 会把 /api/invest/ambassador 当成 id=ambassador 吃掉。
 */
import { data, fail, str, authUser, mustAuth, rateLimit, clientIp } from './_util.js';
import ambassadorSvc from '../services/ambassador.js';
import contentGuard from '../services/content-guard.js';
import notifySvc from '../services/notify.js';

export default function registerAmbassadorRoutes(app) {
  /** 名额进度（公开） */
  app.get('/api/ambassador/stats', (req, res) => {
    return data(res, ambassadorSvc.stats());
  });

  /**
   * 报名。
   * 允许未登录提交 —— 招募页的转化率优先，强制注册会劝退一半人。
   * 但做了三件事防滥用：IP 限流、正文内容安全送检、手机号去重。
   */
  app.post('/api/ambassador', async (req, res) => {
    const user = authUser(req);
    const ip = clientIp(req);
    const rl = rateLimit(`amb:${ip}`, 5, 10 * 60_000);
    if (!rl.ok) {
      return fail(res, `提交过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    }

    const body = req.body || {};
    const resources = str(body.resources, 500);
    if (resources) {
      // 报名是公开写入的口子，正文同样要过内容安全
      await contentGuard.assertCleanDeep(resources, '资源说明');
    }

    let r;
    try {
      r = ambassadorSvc.submit(user, {
        name: body.name,
        phone: body.phone,
        city: body.city,
        province: body.province,
        org: body.org,
        role: body.role,
        industry: body.industry,
        resources,
        wechat: body.wechat,
        source: body.source,
      });
    } catch (err) {
      return fail(res, err.message || '提交失败', err.statusCode || 400, err.code || 'bad_request');
    }

    // 有账号的，顺手在站内给他一条确认通知
    if (user) {
      try {
        notifySvc.notify({
          userId: user.id,
          type: 'system',
          title: r.updated ? '招商大使报名已更新' : '招商大使报名已收到',
          body: r.status === 'waitlist'
            ? '本期 100 个名额已满，你已进入候补名单，有名额释放会优先联系你。'
            : '我们会在 3 个工作日内与你联系，确认合作方式与可对接的产业资源。',
          link: '#/lishui',
        });
      } catch {
        /* 通知失败不影响报名结果 */
      }
    }

    return data(res, { ...r, stats: ambassadorSvc.stats() }, r.updated ? 200 : 201);
  });

  /** 后台列表 */
  app.get('/api/admin/ambassadors', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const rows = ambassadorSvc.adminList({
      status: String(req.query.status || ''),
      keyword: String(req.query.q || ''),
    });
    return data(res, { items: rows, stats: ambassadorSvc.stats() });
  });

  /** 后台审核 */
  app.post('/api/admin/ambassadors/:id/review', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const status = String(req.body?.status || '');
    const row = ambassadorSvc.review(req.params.id, status);
    if (!row) return fail(res, '状态不合法或记录不存在', 400, 'bad_request');
    return data(res, { item: row, stats: ambassadorSvc.stats() });
  });
}
