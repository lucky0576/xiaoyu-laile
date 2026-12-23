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

function mdFence(text) {
  return '```\n' + String(text || '').replace(/```/g, '``\\`') + '\n```';
}

function itemMd(it, idx, packs) {
  const lines = [];
  lines.push('## ' + (idx + 1) + '. [' + (it.typeLabel || it.type) + '] ' + it.title);
  lines.push('- 来源：' + (it.sourceName || '') + (it.publishedAt ? ' · ' + String(it.publishedAt).slice(0, 10) : ''));
  lines.push('- 原文：' + (it.sourceUrl || ''));
  lines.push('');
  for (const p of packs) {
    lines.push('### ' + p.name + '（标题 ' + p.title.length + '/' + p.titleMax + '，正文 ' + (p.body || '').length + '/' + p.bodyMax + '）');
    lines.push('');
    lines.push('**标题**：' + p.title);
    lines.push('');
    lines.push('**正文**：');
    lines.push('');
    lines.push(mdFence(p.body || ''));
    lines.push('');
    if (p.tags && p.tags.length) { lines.push('**话题**：' + p.tags.join(' ')); lines.push(''); }
    if (p.warnings && p.warnings.length) { lines.push('> ⚠️ ' + p.warnings.join('；')); lines.push(''); }
  }
  return lines.join('\n') + '\n';
}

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
    const platformId = str(q.platform, 30);
    const platforms = distribution.platformList();
    if (platformId && !platforms.some((p) => p.id === platformId)) {
      return fail(res, '未知平台', 400, 'bad_platform');
    }
    const items = distribution.filterItems(distribution.loadPublishedItems(), {
      type: str(q.type, 40),
      q: str(q.q, 100),
    });
    const out = items.map((it) => ({
      type: it.type, typeLabel: it.typeLabel, id: it.id, title: it.title,
      sourceName: it.sourceName, sourceUrl: it.sourceUrl, publishedAt: it.publishedAt,
      packs: distribution.buildAllPacks(it).filter((p) => !platformId || p.platform === platformId),
    }));
    return data(res, {
      generatedAt: new Date().toISOString(),
      total: out.length,
      platform: platformId || '',
      platforms: platformId ? platforms.filter((p) => p.id === platformId) : platforms,
      items: out,
    });
  });

  /** 流式导出 Markdown：内容多（5000+ 条）时也不会撑爆浏览器/服务端内存 */
  app.get('/api/distribution/export.md', async (req, res) => {
    mustAuth(req);
    const q = queryOf(req);
    const type = str(q.type, 40);
    const keyword = str(q.q, 100);
    const platformId = str(q.platform, 30);
    const platforms = distribution.platformList();
    if (platformId && !platforms.some((p) => p.id === platformId)) {
      return fail(res, '未知平台', 400, 'bad_platform');
    }
    const items = distribution.filterItems(distribution.loadPublishedItems(), { type, q: keyword });
    const chosen = platformId ? platforms.filter((p) => p.id === platformId) : platforms;
    const stamp = new Date().toISOString().slice(0, 10);
    const fname = 'xiaoyu-laile-distribution-' + (platformId || 'all') + '-' + stamp + '.md';
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="' + fname + '"');
    res.setHeader('Cache-Control', 'no-store');
    const write = async (s) => {
      if (!res.write(s)) await new Promise((resolve) => res.once('drain', resolve));
    };
    await write('# 小鱼来了 · 多平台分发包\n\n> 生成时间：' + new Date().toISOString()
      + '\n> 内容 ' + items.length + ' 条 × 平台 ' + chosen.length + ' 个（' + chosen.map((p) => p.name).join('、') + '）\n\n');
    let buf = '';
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const all = distribution.buildAllPacks(it);
      const packs = chosen.map((p) => all.find((x) => x.platform === p.id)).filter(Boolean);
      buf += itemMd(it, i, packs);
      if (buf.length > 200000) {
        await write(buf);
        buf = '';
        await new Promise((resolve) => setImmediate(resolve));
      }
    }
    if (buf) await write(buf);
    res.end();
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
