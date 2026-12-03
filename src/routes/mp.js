/**
 * 公众号文章路由
 *
 * GET /api/mp/daily?date=YYYY-MM-DD  → 生成某天的公众号图文（进程内生成，无缓存副作用）
 * GET /api/mp/list                   → 最近有哪些日期能出稿（近 7 天，按已发布条数）
 *
 * 需要登录。文章是全平台已发布信息的汇总，不对游客开放。
 */
import { data, queryOf, fail } from './_util.js';
import { currentUser } from '../services/auth.js';
import mpArticle from '../services/mp-article.js';
import mpPush from '../services/mp-push.js';

import { config } from '../config.js';
export default function registerMpRoutes(app) {
  /** 一键把文章推到公众号草稿箱（发表仍要人去后台点） */
  app.post('/api/mp/push-draft', async (req, res) => {
    const user = currentUser(req);
    if (!user) return fail(res, '请先登录', 401, 'unauthorized');
    if (!user.isAdmin) return fail(res, '只有管理员可以推送公众号', 403, 'forbidden');

    const body = req.body || {};
    const host = String(req.headers?.host || config.siteDomain).split(':')[0];
    try {
      const art =
        body.article && body.article.html
          ? body.article
          : await mpArticle.getDailyArticle({ date: body.date, siteHost: host });
      const r = await mpPush.pushToDraft(art);
      return data(res, { pushed: true, mediaId: r.mediaId, date: art.date, title: art.title });
    } catch (e) {
      return fail(res, e.message || '推送失败', 500, e.code || 'mp_push_failed');
    }
  });

  app.get('/api/mp/list', (req, res) => {
    if (!currentUser(req)) return fail(res, '请先登录', 401, 'unauthorized');
    // 近 14 天：只报每天有多少条已发布，点进去再生成
    const items = [];
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(Date.now() + 8 * 3600 * 1000 - i * 864e5).toISOString().slice(0, 10);
      items.push({ date: d });
    }
    return data(res, { items });
  });

  app.get('/api/mp/daily', async (req, res) => {
    if (!currentUser(req)) return fail(res, '请先登录', 401, 'unauthorized');
    const q = queryOf(req);
    const host = String(req.headers?.host || config.siteDomain).split(':')[0];
    try {
      const art = await mpArticle.getDailyArticle({
        date: q.date,
        headlineId: q.headline,
        siteHost: host,
      });
      return data(res, art);
    } catch (e) {
      return fail(res, e.message || '生成失败', 500, 'mp_failed');
    }
  });
}
