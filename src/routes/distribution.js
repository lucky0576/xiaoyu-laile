/**
 * 多平台分发路由
 *
 * 登录后：
 *   GET  /api/distribution/overview          内容总数 / 平台 / 分发统计
 *   GET  /api/distribution/items?type=&q=&page=&pageSize=  已发布内容清单
 *   GET  /api/distribution/item/:type/:id    单条内容 + 8 平台分发包 + 台账
 *   GET  /api/distribution/export?type=&q=   导出全量分发包（JSON）
 *   POST /api/distribution/record            标记人工发布状态 / 回填链接
 *
 * 管理员：
 *   POST /api/distribution/push-draft        推公众号草稿箱（仅微信公众号有 API）
 */
import { data, fail, mustAuth, queryOf, str } from './_util.js';
import distribution from '../services/distribution.js';
import mpPush from '../services/mp-push.js';

export default function registerDistributionRoutes(app) {
  app.get('/api/distribution/overview', (req, res) => {
    mustAuth(req);
    return data(res, distribution.overview());
  });

  app.get('/api/distribution/items', (req, res) => {
    mustAuth(req);
    const q = queryOf(req);
    const out = distribution.listItems({
      type: str(q.type, 40),
      q: str(q.q, 100),
      page: q.page,
      pageSize: q.pageSize,
    });
    return data(res, out);
  });

  app.get('/api/distribution/item/:type/:id', (req, res) => {
    mustAuth(req);
    const type = str(req.params.type, 40);
    const id = str(req.params.id, 120);
    const item = distribution.getPublishedItem(type, id);
    if (!item) return fail(res, '内容不存在或未发布', 404, 'not_found');
    return data(res, {
      item,
      packs: distribution.buildAllPacks(item),
      records: distribution.recordsForItem(type, id),
    });
  });

  app.get('/api/distribution/export', (req, res) => {
    mustAuth(req);
    const q = queryOf(req);
    const items = distribution.filterItems(distribution.loadPublishedItems(), {
      type: str(q.type, 40),
      q: str(q.q, 100),
    });
    const platforms = distribution.platformList();
    const out = items.map((it) => ({
      type: it.type, typeLabel: it.typeLabel, id: it.id, title: it.title,
      sourceName: it.sourceName, sourceUrl: it.sourceUrl, publishedAt: it.publishedAt,
      packs: distribution.buildAllPacks(it),
    }));
    return data(res, {
      generatedAt: new Date().toISOString(),
      total: out.length,
      platforms,
      items: out,
    });
  });

  app.post('/api/distribution/record', (req, res) => {
    const user = mustAuth(req);
    const body = req.body || {};
    const type = str(body.type, 40);
    const id = str(body.id, 120);
    const platform = str(body.platform, 30);
    const status = str(body.status, 20);
    if (!['published', 'pending'].includes(status)) {
      return fail(res, '这里只支持标记为已发布，或取消标记（pending）', 400, 'bad_status');
    }
    const item = distribution.getPublishedItem(type, id);
    if (!item) return fail(res, '内容不存在或未发布', 404, 'not_found');
    try {
      const rec = distribution.setRecord({
        type, id, platform, status,
        url: str(body.url, 500),
        note: str(body.note, 500),
        by: user.nickname || user.account || user.id || '',
        itemTitle: item.title,
      });
      return data(res, { record: rec });
    } catch (e) {
      return fail(res, e.message || '保存失败', 400, e.code || 'record_failed');
    }
  });

  app.post('/api/distribution/push-draft', async (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '只有管理员可以推送公众号', 403, 'forbidden');
    const body = req.body || {};
    const type = str(body.type, 40);
    const id = str(body.id, 120);
    const item = distribution.getPublishedItem(type, id);
    if (!item) return fail(res, '内容不存在或未发布', 404, 'not_found');
    const by = user.nickname || user.account || user.id || '';
    try {
      const article = distribution.buildWeChatArticle(item);
      const r = await mpPush.pushToDraft(article, {
        account: body.account || 'service',
        coverBase64: body.coverBase64 || '',
        author: str(body.author, 20) || '小鱼来了',
      });
      const failed = (r.results || []).filter((x) => !x.ok);
      const okAny = (r.results || []).some((x) => x.ok);
      const rec = distribution.setRecord({
        type, id, platform: 'wechat',
        status: okAny ? 'draft' : 'failed',
        note: (r.results || []).map((x) => (x.ok ? (x.name + ' 草稿 ' + String(x.mediaId || '').slice(0, 12)) : (x.name + ' 失败：' + (x.hint || x.error || '')))).join('；').slice(0, 400),
        by, itemTitle: item.title,
      });
      return data(res, {
        pushed: true,
        partial: failed.length > 0,
        results: r.results,
        failed,
        coverFallback: Boolean(r.coverFallback),
        coverFallbackReason: r.coverFallbackReason || '',
        title: article.title,
        record: rec,
      });
    } catch (e) {
      try {
        distribution.setRecord({
          type, id, platform: 'wechat', status: 'failed',
          note: String(e.message || '推送失败').slice(0, 400), by, itemTitle: item.title,
        });
      } catch { /* ignore record failure */ }
      return res.status(500).json({
        ok: false,
        error: e.message || '推送失败',
        code: e.code || 'mp_push_failed',
        data: { results: e.results || null },
      });
    }
  });

  return app;
}
