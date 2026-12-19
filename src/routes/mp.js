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
import { configuredAccounts } from '../services/mp-sync.js';

import { config } from '../config.js';
export default function registerMpRoutes(app) {
  /**
   * 一键把文章推到公众号草稿箱（发表仍要人去后台点）
   *
   * POST /api/mp/push-draft
   *   { date?, article?, account?: 'service'|'sub'|'both', coverBase64?, author? }
   *
   * - account 默认 service；'both' = 服务号和订阅号各建一份草稿
   * - coverBase64 给了就直接用（服务器没装 Pillow 也能推）
   */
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
      const r = await mpPush.pushToDraft(art, {
        account: body.account || 'service',
        coverBase64: body.coverBase64 || '',
        author: body.author || '',
      });
      const failed = (r.results || []).filter((x) => !x.ok);
      return data(res, {
        pushed: true,
        // 部分成功也要如实告诉调用方：哪个号成了、哪个号没成、为什么
        partial: failed.length > 0,
        results: r.results,
        failed,
        mediaId: r.mediaId,
        coverFallback: Boolean(r.coverFallback),
        coverFallbackReason: r.coverFallbackReason || '',
        date: art.date,
        title: art.title,
      });
    } catch (e) {
      // 失败时把「每个号分别为什么失败」一起返回，管理端能直接照着改
      return res.status(500).json({
        ok: false,
        error: e.message || '推送失败',
        code: e.code || 'mp_push_failed',
        data: { results: e.results || null, accounts: e.status || null },
      });
    }
  });

  /** 双号配置现状（哪个号配好了、AppID 打码） */
  app.get('/api/mp/accounts', (req, res) => {
    if (!currentUser(req)) return fail(res, '请先登录', 401, 'unauthorized');
    return data(res, { accounts: configuredAccounts() });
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
