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
import { getAccessToken } from '../services/mp-sync.js';
import * as mpConfig from '../services/mp-config.js';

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
      /*
       * publishNow：建完草稿后立刻调 freepublish/submit 自动发布（不用人到公众号后台点发表）。
       * 2026-12-31 用户要求「公众号可以自动发布吗 不需要手动」。
       */
      const wantPublish = body.publishNow === true || body.publishNow === '1' || body.publishNow === 'true';
      let publishResults = null;
      if (wantPublish) {
        publishResults = [];
        for (const one of r.results || []) {
          if (!one.ok || !one.mediaId) {
            publishResults.push({ account: one.account, name: one.name, published: false, publishError: '草稿未创建成功，无法发布' });
            continue;
          }
          try {
            const pr = await mpPush.publishDraft(one.account, one.mediaId);
            publishResults.push({ account: one.account, name: one.name, published: true, publishId: pr.publishId, msgDataId: pr.msgDataId, mediaId: one.mediaId });
          } catch (pe) {
            publishResults.push({ account: one.account, name: one.name, published: false, publishError: pe.message || '发布失败', errcode: pe.errcode || 0, mediaId: one.mediaId });
          }
        }
      }
      const failed = (r.results || []).filter((x) => !x.ok);
      return data(res, {
        pushed: true,
        publishNow: wantPublish,
        publishResults,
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
    return data(res, { accounts: mpConfig.accountsPublic() });
  });

  /* ---------------- 管理端：后台填双号凭据（不用改 .env） ---------------- */

  const adminOnly = (req, res) => {
    const user = currentUser(req);
    if (!user) { fail(res, '请先登录', 401, 'unauthorized'); return null; }
    if (!user.isAdmin) { fail(res, '只有管理员可以修改公众号配置', 403, 'forbidden'); return null; }
    return user;
  };

  /** 读：两个号的配置状态（AppSecret 永不回传） */
  app.get('/api/admin/mp/accounts', (req, res) => {
    const user = adminOnly(req, res);
    if (!user) return undefined;
    return data(res, {
      accounts: mpConfig.accountsPublic(),
      envPresence: mpConfig.envPresence(),
      note: '后台填的优先于服务器 .env；AppSecret 只写不回读，留空表示不修改',
    });
  });

  /** 写：保存某个号的 AppID / AppSecret */
  app.put('/api/admin/mp/accounts/:account', (req, res) => {
    const user = adminOnly(req, res);
    if (!user) return undefined;
    const account = String(req.params.account || '');
    const body = req.body || {};
    try {
      const saved = mpConfig.saveAccount(
        account,
        { appId: body.appId, appSecret: body.appSecret },
        user.nickname || user.account || user.id || '',
      );
      return data(res, { account: saved, accounts: mpConfig.accountsPublic() });
    } catch (e) {
      return fail(res, e.message || '保存失败', 400, e.code || 'mp_save_failed');
    }
  });

  /** 清空库内配置，回落到 .env */
  app.del('/api/admin/mp/accounts/:account', (req, res) => {
    const user = adminOnly(req, res);
    if (!user) return undefined;
    try {
      const cleared = mpConfig.clearAccount(String(req.params.account || ''));
      return data(res, { account: cleared, accounts: mpConfig.accountsPublic() });
    } catch (e) {
      return fail(res, e.message || '清除失败', 400, e.code || 'mp_clear_failed');
    }
  });

  /**
   * 测试：真的去换一次 access_token。
   * 这是唯一能确认「AppID + AppSecret + IP 白名单」三样都对的检查。
   */
  app.post('/api/admin/mp/accounts/:account/test', async (req, res) => {
    const user = adminOnly(req, res);
    if (!user) return undefined;
    const account = String(req.params.account || '');
    if (!['service', 'sub'].includes(account)) return fail(res, '账号只能是 service / sub', 400, 'bad_account');
    try {
      // force=true：跳过缓存，测的就是当前这套凭据
      const token = await getAccessToken(true, account);
      return data(res, { ok: true, account, tokenMasked: `${token.slice(0, 8)}…` });
    } catch (e) {
      const hints = {
        40164: '服务器 IP 不在公众号 IP 白名单，去「设置与开发 → 基本配置」添加',
        40001: 'AppSecret 不正确（或该 AppID 与 Secret 不配对）',
        40013: 'AppID 不存在或不是这个号的',
        48001: '这个号没有该接口权限（多为未认证）',
      };
      return res.status(400).json({
        ok: false,
        error: e.message || '测试失败',
        code: e.code || 'mp_test_failed',
        errcode: e.errcode || null,
        hint: hints[e.errcode] || '',
      });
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
