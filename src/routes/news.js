/**
 * 小鱼来了 — 新闻资讯接口
 *
 * 公开：
 *   GET  /api/news            列表（?tag= &q= &page= &size=）
 *   GET  /api/news/meta       标签与统计
 *   GET  /api/news/:id        详情
 * 管理：
 *   POST /api/admin/news/refresh  立即抓取一轮
 *   DELETE /api/admin/news/:id    删除
 */

import newsSvc from '../services/news.js';
import ai from '../services/ai.js';
import contentGuard from '../services/content-guard.js';
import { httpError } from '../http/app.js';
import { NEWS_BRIEF } from '../config.js';
import { data, fail, str, num, authUser, queryOf, mustAuth, clientIp, rateLimit, guardRate } from './_util.js';

import { config } from '../config.js';
/** 管理端校验 */
function requireAdmin(req) {
  const u = authUser(req);
  if (!u) throw httpError(401, '请先登录', 'login_required');
  if (!u.isAdmin) throw httpError(403, '需要管理员权限', 'forbidden');
  return u;
}

export default function registerNewsRoutes(app) {
  app.get('/api/news', (req, res) => {
    const q = queryOf(req);
    const r = newsSvc.listNews({
      tag: str(q.tag, 40),
      q: str(q.q, 60),
      page: num(q.page, 1),
      size: num(q.size, 20),
    });
    return data(res, r);
  });

  app.get('/api/news/meta', (req, res) => {
    return data(res, newsSvc.newsStats());
  });

  /**
   * 发布新闻资讯：POST /api/news
   *
   * 登录即可发。字段：title / summary / text / coverUrl / sourceName / tags
   * 抓取来的新闻和管理员发的走同一张表，前端不用区分。
   */
  app.post('/api/news', (req, res) => {
    const user = mustAuth(req);

    const title = String(req.body?.title || '').trim();
    const text = String(req.body?.text || '').trim();
    if (title.length < 4) return fail(res, '标题至少 4 个字', 400, 'short_title');
    if (title.length > 200) return fail(res, '标题太长了（上限 200 字）', 400, 'long_title');
    if (text.length < 20) return fail(res, '正文至少 20 个字', 400, 'short_text');
    if (text.length > 200000) return fail(res, '正文太长了（上限 20 万字）', 400, 'long_text');

    // 每 IP 10 分钟最多 5 条，避免刷屏
    const rl = rateLimit(`news-create:${clientIp(req)}`, 5, 600_000);
    if (!rl.ok) return fail(res, `发布太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const row = newsSvc.createNews({
      user,
      title,
      summary: req.body?.summary,
      text,
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      coverUrl: req.body?.coverUrl,
      sourceName: req.body?.sourceName,
      link: req.body?.link,
      attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : [],
    });
    return data(res, { id: row.id, title: row.title });
  });

  /**
   * 批量发布资讯：POST /api/news/batch
   *
   * 发布页「批量导入链接」使用：一次最多 10 条，每条按与单条发布相同的规则校验、
   * 过内容安全检测后独立入库；单条失败不影响其他条目，返回与入参顺序一一对应的结果。
   *
   * 限流按登录用户计：单条 /api/news 的「每 IP 10 分钟 5 条」挡不住一次 10 条的批量。
   */
  app.post('/api/news/batch', async (req, res) => {
    const user = mustAuth(req);
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!rawItems.length) return fail(res, '请提供要发布的资讯列表', 400, 'empty_items');
    if (rawItems.length > 10) return fail(res, '一次最多发布 10 条资讯', 400, 'too_many_items');
    guardRate(`news-batch:${user.id}`, 6, 3600_000, '批量发布过于频繁，请稍后再试');

    const results = [];
    for (const raw of rawItems) {
      const it = raw && typeof raw === 'object' ? raw : {};
      const title = String(it.title || '').trim();
      const text = String(it.text || '').trim();
      try {
        if (title.length < 4) throw httpError(400, '标题至少 4 个字', 'short_title');
        if (title.length > 200) throw httpError(400, '标题太长了（上限 200 字）', 'long_title');
        if (text.length < 20) throw httpError(400, '正文至少 20 个字', 'short_text');
        if (text.length > 200000) throw httpError(400, '正文太长了（上限 20 万字）', 'long_text');

        /* 内容安全：标题 / 摘要 / 正文逐项检测；明确违法直接拒绝该条，疑似打标转人工 */
        const fields = { 标题: title, 摘要: String(it.summary || ''), 正文: text };
        for (const [k, v] of Object.entries(fields)) {
          if (!v.trim()) continue;
          const r = await contentGuard.assertCleanDeep(v, k);
          if (r.level === 'review') {
            await contentGuard
              .logViolation({
                scene: 'news',
                action: 'flagged',
                hits: r.hits,
                text: `${title} ${text}`.slice(0, 200),
                actor: user,
                ip: '',
              })
              .catch(() => {});
          }
        }

        const row = newsSvc.createNews({
          user,
          title,
          summary: it.summary,
          text,
          tags: Array.isArray(it.tags) ? it.tags : [],
          coverUrl: it.coverUrl,
          sourceName: it.sourceName,
          link: it.link,
          attachments: Array.isArray(it.attachments) ? it.attachments : [],
        });
        results.push({ ok: true, id: row.id, title: row.title });
      } catch (err) {
        if (err && err.code === 'content_blocked') {
          await contentGuard
            .logViolation({
              scene: 'news',
              action: 'blocked',
              hits: err.hits || [],
              text: `${title} ${text}`.slice(0, 200),
              actor: user,
              ip: '',
            })
            .catch(() => {});
        }
        results.push({ ok: false, error: err?.message || '发布失败' });
      }
    }
    return data(res, { results });
  });

  /**
   * 新闻 AI 搜索：一句话找资讯。
   *
   * 和关键词搜索的区别：用户想的是「江浙沪的储能政策」「最近的光伏补贴」，
   * 这种描述跟标题字面未必对得上，关键词搜不到。先关键词兜底，再 AI 精排。
   */
  app.post('/api/news/ai-search', async (req, res) => {
    const rl = rateLimit(`nsearch:${clientIp(req)}`, 20, 60_000);
    if (!rl.ok) return fail(res, `搜索太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const query = String(req.body?.query || '').trim().slice(0, 120);
    if (!query) return fail(res, '说说想找什么资讯', 400, 'no_query');

    /*
     * 全量扫描：listNews 的 size 上限是 50，不能靠它拿全量，
     * 所以直接翻页取完（资讯量级几百条，翻几页就够）。
     */
    let pool = [];
    for (let page = 1; page <= 20; page++) {
      const r = newsSvc.listNews({ page, size: 50 }) || {};
      const got = r.items || [];
      pool = pool.concat(got);
      if (!r.hasMore || !got.length) break;
    }
    pool = pool.filter((x) => x && !x.deletedAt);
    if (!pool.length) return data(res, { ids: [], items: [], mode: 'none', scanned: 0 });

    const tokens = query.split(/[\s,，、;；/]+/).filter(Boolean);
    const hayOf = (x) =>
      [x.title, x.summary, x.text, x.sourceName, ...(x.tags || [])].filter(Boolean).join(' ');

    const scored = pool.map((x) => {
      const hay = hayOf(x);
      let score = 0;
      if (hay.includes(query)) score += 30;
      for (const t of tokens) if (t && hay.includes(t)) score += 10;
      if (x.title && x.title.includes(query)) score += 25;
      return { x, score };
    });

    let candidates = scored.filter((v) => v.score > 0).sort((a, b) => b.score - a.score).map((v) => v.x);
    const keywordIds = candidates.slice(0, 30).map((x) => x.id);

    // 关键词一条没命中：给 AI 最近的 40 条自己判断
    if (!candidates.length) {
      candidates = [...pool]
        .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
        .slice(0, 40);
    }
    const aiPool = candidates.slice(0, 40);

    let aiIds = [];
    let mode = 'keyword';
    let note = '';
    try {
      if (ai.aiStatus && ai.aiStatus().mode === 'ai') {
        const lines = aiPool.map((x, i) => `${i + 1}. [${x.id}] ${String(x.title || '').slice(0, 60)}`);
        const out = await ai.chat(
          [
            {
              role: 'system',
              content:
                '你是资讯检索助手。用户给一个查找需求，从候选标题里挑出真正相关的。' +
                '宁可少挑不要凑数。只输出 JSON：{"ids":["id1","id2"]}，按相关度排序，最多 20 条。' +
                '没有相关的输出 {"ids":[]}。不要解释。',
            },
            { role: 'user', content: `查找需求：${query}\n\n候选标题：\n${lines.join('\n')}` },
          ],
          { temperature: 0.1, maxTokens: 600 },
        );
        const j = ai.extractJson ? ai.extractJson(out) : null;
        const arr = (j && j.ids) || [];
        const valid = new Set(aiPool.map((x) => x.id));
        aiIds = arr.map(String).filter((v) => valid.has(v)).slice(0, 20);
        if (aiIds.length) mode = 'ai';
        else note = 'AI 没找到相关的，下面是关键词结果';
      }
    } catch (err) {
      console.warn('[news/ai-search] AI 精排失败:', err.message);
      note = 'AI 暂时不可用，下面是关键词结果';
    }

    const finalIds = mode === 'ai' ? aiIds : keywordIds;
    const byId = new Map(pool.map((x) => [x.id, x]));
    const items = finalIds.map((id) => byId.get(id)).filter(Boolean).map((x) => newsSvc.newsPublic(x));

    return data(res, { ids: finalIds, items, mode, note, scanned: pool.length });
  });

  /**
   * 资讯一键生成短视频（和项目发布后的短视频同一套能力）
   * POST /api/news/:id/make-short  { seconds: 20|40|60|90, voice: boolean }
   */
  app.post('/api/news/:id/make-short', async (req, res) => {
    const user = mustAuth(req);
    const item = newsSvc.getNews(req.params.id);
    if (!item) return fail(res, '资讯不存在', 404, 'not_found');
    const ownerId = item.authorId || '';
    if (ownerId && ownerId !== user.id && !user.isAdmin) {
      return fail(res, '只能给自己的资讯生成短视频', 403, 'forbidden');
    }
    const rl = rateLimit(`newsshort:${clientIp(req)}`, 6, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    try {
      const svc = await import('../services/make-short.js');
      const rawSeconds = Number(req.body?.seconds) || 20;
      const seconds = [20, 40, 60, 90].includes(rawSeconds) ? rawSeconds : 20;
      const voice = req.body?.voice !== false;
      const rawGender = String(req.body?.voiceGender || 'auto').toLowerCase();
      const voiceGender = ['auto', 'female', 'male'].includes(rawGender) ? rawGender : 'auto';
      const baseUrl = `${req.protocol || 'https'}://${req.headers?.host || config.siteDomain}`;
      const rawScene = String(req.body?.scene || '').trim();
      const r = await svc.makeShortFromNews({ news: item, user, baseUrl, seconds, voice, voiceGender, scene: rawScene });
      return data(
        res,
        { feed: r.feed, existed: r.existed, voiceApplied: r.voiceApplied, avatarApplied: Boolean(r.avatarApplied), duration: r.duration },
        r.existed ? 200 : 201,
      );
    } catch (err) {
      if (err.status) return fail(res, err.message, err.status, err.code || 'make_short_failed');
      throw err;
    }
  });

  app.get('/api/news/:id', (req, res) => {
    const item = newsSvc.getNews(req.params.id);
    if (!item) return fail(res, '资讯不存在', 404, 'not_found');

    /*
     * 合规模式（ICP 备案期间）：
     *   资讯类内容只对外提供「标题 + 摘要 + 原文链接」，不再全文转载。
     *   管理员照旧能拿到全文 —— 后台审核、编辑需要看原文。
     *   抓取入库的正文仍然保留在库里，只是不下发给访客。
     */
    const viewer = authUser(req);
    if (NEWS_BRIEF && !(viewer && viewer.isAdmin)) {
      const full = String(item.text || '');
      const brief = {
        ...newsSvc.newsPublic(item),
        brief: true,
        briefText: String(item.summary || '').slice(0, 200) || full.slice(0, 200),
        fullChars: full.length,
      };
      return data(res, brief);
    }

    return data(res, item);
  });

  /* ---------------- 管理端 ---------------- */

  app.post('/api/admin/news/refresh', async (req, res) => {
    requireAdmin(req);
    // 2026-12-23 用户要求：新闻不再对外抓取，只展示用户发布的资讯
    return fail(res, '新闻已停止外部抓取：当前只展示用户发布的资讯', 403, 'news_fetch_disabled');
  });

  /** 回收站 */
  app.get('/api/admin/news/deleted', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    return data(res, newsSvc.listDeletedNews({ page: num(q.page, 1), size: num(q.size, 20) }));
  });

  /**
   * 批量重抓正文（管理员）。
   * 一次只处理一小批，前端循环调用，避免单请求超时。
   */
  /**
   * 公众号同步（管理员）。
   * 用自己的公众号 AppID/AppSecret 拉已发布图文：
   *   标题含「招标/中标/采购公告」等 → 建成招投标信息
   *   其余 → 建成新闻资讯
   * 正文原文照抄，保留原文链接。
   */
  app.post('/api/admin/mp/sync', async (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');

    const rl = rateLimit(`mpsync:${clientIp(req)}`, 6, 60_000);
    if (!rl.ok) return fail(res, `别太频繁，${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const count = Math.min(10, Math.max(1, Number(req.body?.count) || 5));
    const dryRun = String(req.body?.dryRun || '') === '1' || req.body?.dryRun === true;

    try {
      const { mpConfigured, listPublished, toContent } = await import('../services/mp-sync.js');
      if (!mpConfigured()) {
        return fail(res, '公众号未配置：请在服务器 .env 里填 WECHAT_APP_ID / WECHAT_APP_SECRET，并把服务器 IP 加入公众号 IP 白名单', 400, 'mp_not_configured');
      }

      const listed = await listPublished({ offset: 0, count });
      const report = { total: listed.total, fetched: listed.items.length, created: 0, bidding: 0, news: 0, skipped: 0, items: [], errors: [] };

      for (const art of listed.items) {
        try {
          const c = toContent(art);
          if (!c.title || !c.text) {
            report.skipped += 1;
            continue;
          }

          if (dryRun) {
            report.items.push({ kind: c.kind, title: c.title, url: c.link, len: c.text.length });
            continue;
          }

          if (c.kind === 'bidding') {
            const listingsSvc = (await import('../services/listings.js')).default;
            await listingsSvc.createListing({
              user,
              body: {
                category: 'bidding',
                type: 'tender',
                title: c.title,
                subtitle: `来源：公众号 · ${c.summary.slice(0, 40)}`,
                text: c.text,
                link: c.link,
                publish: '1',
                durationDays: 30,
              },
            });
            report.bidding += 1;
          } else {
            await newsSvc.createNews({
              user,
              title: c.title,
              summary: c.summary,
              text: c.text,
              link: c.link,
              coverUrl: c.cover,
              sourceName: '公众号',
              tags: [],
              attachments: [],
            });
            report.news += 1;
          }
          report.created += 1;
          report.items.push({ kind: c.kind, title: c.title, url: c.link });
        } catch (err) {
          report.errors.push(`${art.title.slice(0, 20)}：${err.message}`);
        }
      }

      return data(res, report);
    } catch (err) {
      return fail(res, err.message || '同步失败', 500, 'mp_sync_failed');
    }
  });

  app.post('/api/admin/news/refetch', async (req, res) => {
    requireAdmin(req);
    // 2026-12-23 用户要求：新闻不再对外抓取
    return fail(res, '新闻已停止外部抓取：当前只展示用户发布的资讯', 403, 'news_fetch_disabled');
  });

  /** 从回收站恢复 */
  app.post('/api/admin/news/:id/restore', (req, res) => {
    requireAdmin(req);
    const ok = newsSvc.restoreNews(req.params.id);
    if (!ok) return fail(res, '资讯不存在或未删除', 404, 'not_found');
    return data(res, { restored: true, id: req.params.id });
  });

  /**
   * 删除资讯（软删除）。
   * 误删可以 POST /api/admin/news/:id/restore 恢复。
   */
  app.delete('/api/admin/news/:id', (req, res) => {
    const admin = requireAdmin(req);
    const ok = newsSvc.deleteNews(req.params.id, admin);
    if (!ok) return fail(res, '资讯不存在', 404, 'not_found');
    return data(res, { deleted: true, id: req.params.id, recoverable: true });
  });

}
