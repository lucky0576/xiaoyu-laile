# -*- coding: utf-8 -*-
"""给单条信息加三个接口：公众号图文预览 / 推草稿箱 / 视频号文案"""
import io

p = 'src/routes/listings.js'
s = io.open(p, encoding='utf-8').read()

if '/mp-article' in s:
    print('  路由已存在')
    raise SystemExit(0)

anchor = "  /**\n   * 一键把信息做成短视频（图文也能做）"
assert anchor in s, 'make-short anchor not found'

routes = '''  /* ---------------------------------------------------------------- */
  /* 单条信息 → 公众号图文 / 视频号文案                                 */
  /* ---------------------------------------------------------------- */

  /**
   * 生成这条信息的公众号图文（只返回内容，不推送）
   * POST /api/listings/:id/mp-article
   */
  app.post('/api/listings/:id/mp-article', async (req, res) => {
    const user = mustAuth(req);
    const listing = listingsSvc.getListing(req.params.id);
    if (!listing) return fail(res, '信息不存在', 404, 'not_found');
    if (listing.ownerId !== user.id && !user.isAdmin) {
      return fail(res, '只能给自己的信息生成公众号文章', 403, 'forbidden');
    }
    try {
      const svc = await import('../services/mp-listing-article.js');
      const host = String(req.headers?.host || '').split(':')[0] || undefined;
      const art = await svc.getListingArticle({
        listingId: listing.id,
        siteHost: host,
        readMore: String(req.body?.readMore || '').trim() || '',
      });
      art.stats.htmlLen = art.html.length;
      return data(res, art);
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code || 'mp_article_failed');
      throw err;
    }
  });

  /**
   * 把这条信息做成公众号草稿（建草稿，不群发）
   * POST /api/listings/:id/mp-push
   */
  app.post('/api/listings/:id/mp-push', async (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '只有管理员可以推送公众号', 403, 'forbidden');
    const listing = listingsSvc.getListing(req.params.id);
    if (!listing) return fail(res, '信息不存在', 404, 'not_found');

    const rl = rateLimit(`mppush:${clientIp(req)}`, 6, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    try {
      const artSvc = await import('../services/mp-listing-article.js');
      const pushSvc = await import('../services/mp-push.js');
      const host = String(req.headers?.host || '').split(':')[0] || undefined;
      const art = await artSvc.getListingArticle({
        listingId: listing.id,
        siteHost: host,
        readMore: String(req.body?.readMore || '').trim() || '',
      });
      // 封面按 listingId 单独存，不和日报混
      art.coverKey = `listing-${listing.id}`;
      const r = await pushSvc.pushToDraft(art);
      return data(res, {
        pushed: true,
        mediaId: r.mediaId,
        listingId: listing.id,
        title: art.title,
      });
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code || 'mp_push_failed');
      return fail(res, err.message || '推送失败', 500, err.code || 'mp_push_failed');
    }
  });

  /**
   * 视频号文案（视频号没有对外发布 API，这里只备好文案给人工上传用）
   * GET /api/listings/:id/short-caption
   */
  app.get('/api/listings/:id/short-caption', async (req, res) => {
    const user = mustAuth(req);
    const listing = listingsSvc.getListing(req.params.id);
    if (!listing) return fail(res, '信息不存在', 404, 'not_found');
    if (listing.ownerId !== user.id && !user.isAdmin) {
      return fail(res, '只能查看自己信息的文案', 403, 'forbidden');
    }
    try {
      const svc = await import('../services/mp-listing-article.js');
      const cap = await svc.getShortCaption({ listingId: listing.id });
      return data(res, cap);
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code || 'caption_failed');
      throw err;
    }
  });

'''

s = s.replace(anchor, routes + anchor, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加 3 个路由')
