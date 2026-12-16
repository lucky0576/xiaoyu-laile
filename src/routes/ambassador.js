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

  /** 考核题库（公开，不含答案 —— 判分只在服务端做） */
  app.get('/api/ambassador/quiz', (req, res) => {
    return data(res, ambassadorSvc.quizPublic());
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
    const localNetwork = str(body.localNetwork, 500);
    if (resources) {
      // 报名是公开写入的口子，正文同样要过内容安全
      await contentGuard.assertCleanDeep(resources, '资源说明');
    }
    if (localNetwork) {
      await contentGuard.assertCleanDeep(localNetwork, '人脉资源说明');
    }

    let r;
    try {
      r = ambassadorSvc.submit(user, {
        name: body.name,
        phone: body.phone,
        age: body.age,
        years: body.years,
        city: body.city,
        province: body.province,
        org: body.org,
        role: body.role,
        industry: body.industry,
        localNetwork,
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
            : '下一步请完成招商大使考核（10 题，80 分及格）。通过考核后我们会在 3 个工作日内复核并授权。',
          link: '#/ambassador',
        });
      } catch {
        /* 通知失败不影响报名结果 */
      }
    }

    return data(res, { ...r, stats: ambassadorSvc.stats() }, r.updated ? 200 : 201);
  });

  /**
   * 提交考核答案。
   * 按手机号 + 报名 id 定位记录；判分在服务端，前端拿不到答案。
   */
  app.post('/api/ambassador/quiz', async (req, res) => {
    const ip = clientIp(req);
    const rl = rateLimit(`ambquiz:${ip}`, 10, 10 * 60_000);
    if (!rl.ok) {
      return fail(res, `提交过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    }
    const id = str(req.body?.id, 60);
    const phone = ambassadorSvc.normalizePhone(req.body?.phone);
    if (!id || !phone) return fail(res, '缺少报名信息', 400, 'missing_id');

    /* 校验手机号与记录一致，防止拿到别人的 id 就能替人答题 */
    const rows = ambassadorSvc.adminList({ status: 'all' });
    const row = rows.find((x) => x.id === id);
    if (!row || row.phone !== phone) {
      return fail(res, '报名记录不存在或手机号不匹配', 404, 'not_found');
    }

    let r;
    try {
      r = ambassadorSvc.submitQuiz(id, req.body?.answers || {});
    } catch (err) {
      return fail(res, err.message || '提交失败', err.statusCode || 400, err.code || 'bad_request');
    }
    return data(res, { ...r, stats: ambassadorSvc.stats() });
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
    /*
     * review() 会抛「未通过考核不能授权」这类业务错误，
     * 必须在这里接住 —— 否则 Express 风格的路由会当成 500，
     * 后台看到的是一句「服务器错误」，而不是「他没通过考核」。
     */
    let row;
    try {
      row = ambassadorSvc.review(req.params.id, status);
    } catch (err) {
      return fail(res, err.message || '审核失败', err.statusCode || 400, err.code || 'bad_request');
    }
    if (!row) return fail(res, '状态不合法或记录不存在', 400, 'bad_request');
    return data(res, { item: row, stats: ambassadorSvc.stats() });
  });
}
