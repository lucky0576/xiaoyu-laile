/**
 * 小鱼来了 — 多选项目 / 信息批量群发
 *
 * 场景：把几条项目整理成一段话，发到微信群或朋友圈。
 *
 * 微信没有开放「给任意群发消息」的接口，所以这里给两条路：
 *   1. 生成文案 → 前端一键复制 → 用户自己粘贴到微信（任何微信都能用）
 *   2. 企业微信群机器人 webhook → 服务端直接推到群里（真·自动，但只限企业微信内部群）
 *      在 .env 里配 WECOM_WEBHOOK 即可启用，不配就只有复制这一条路。
 */

import { data, fail, baseUrl, mustAuth, clientIp, rateLimit } from './_util.js';
import { requireAdmin } from '../services/auth.js';
import db from '../store/db.js';
import { listingPublic, listingBrief } from '../services/listings.js';
import ai, { aiStatus } from '../services/ai.js';
import { wecomAppReady, sendAppMessage, wecomDiagnose } from '../services/wecom.js';

/** 取一条信息的「城市 · 行业 · 类型」小标签 */
function tagsOf(l) {
  const bits = [];
  const city = (l.cities || [])[0]?.name;
  if (city) bits.push(city);
  const ind = (l.industries || [])[0]?.name;
  if (ind) bits.push(ind);
  const sub = (l.subs || [])[0]?.name;
  if (sub && sub !== ind) bits.push(sub);
  /*
   * typeName 有时没解析出来，会退化成英文分类 id（project / trade / event），
   * 那种就别放进文案里了，看着像 bug。
   */
  const type = String(l.typeName || '').trim();
  if (type && !/^[a-z_]+$/.test(type)) bits.push(type);

  // 去重后再拼，避免「光伏 · 光伏」这种
  return [...new Set(bits.filter(Boolean))].join(' · ');
}

/** 短链：/s/<id> 是路径式短链，点开就是详情页，比 /#/detail/xxx 干净 */
function shortLink(req, id) {
  return `${baseUrl(req)}/s/${id}`;
}

/**
 * 把选中的几条信息拼成一段「转发文案」。
 *
 * 微信里转发讲究短、能扫完，所以：
 *   · 只取主标题（副标题、标签都不带）
 *   · 自动排序：最新发布的排前面
 *   · 自动编号 1. 2. 3.
 *   · 结尾固定两句话，不让人改
 *
 * @param {object[]} items 已过滤的 listing 数组
 */
function buildText(req, items, opts = {}) {
  const includeLink = opts.includeLink !== false;
  /*
   * 自动排序：按发布时间倒序。
   * 用户勾选顺序是随手点的，排一下更有「精选几条」的感觉。
   */
  const rows = [...items].sort((a, b) => {
    const ta = Date.parse(a.publishedAt || a.createdAt || '') || 0;
    const tb = Date.parse(b.publishedAt || b.createdAt || '') || 0;
    return tb - ta;
  });

  const lines = [];
  lines.push(`【小鱼来了】精选 ${rows.length} 条项目`);

  rows.forEach((l, i) => {
    const no = i + 1;
    const title = String(l.title || '').trim();
    lines.push('');
    lines.push(`${no}. ${title}`);
    // 发朋友圈 / 只发文字不带链接时，可以不附短链
    if (includeLink) lines.push(`   ${shortLink(req, l.id)}`);
  });

  lines.push('');
  lines.push('招商、投资、工资、工程、项目，小鱼来了，免费发布需求');
  lines.push('招募主理人（城市、行业、渠道）');
  if (includeLink) lines.push(baseUrl(req));

  return lines.join('\n');
}

export default function registerBroadcastRoutes(app) {
  /**
   * 生成群发文案：POST /api/broadcast/text  { ids: [] }
   * 登录即可用（只能拿公开字段，联系方式单独控制）
   */
  app.post('/api/broadcast/text', (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`broadcast:${clientIp(req)}`, 20, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 30) : [];
    if (!ids.length) return fail(res, '请先选择要群发的信息', 400, 'no_ids');
    if (ids.length > 30) return fail(res, '一次最多选 30 条', 400, 'too_many');

    const col = db.collection('listings');
    const items = [];
    const missing = [];
    const blocked = [];
    // 默认屏蔽「系统采集」的网上公开信息
    const onlyUser = req.body?.onlyUser !== false;
    for (const id of ids) {
      const l = col.get(String(id));
      if (!l || l.status !== 'published') {
        missing.push(String(id));
        continue;
      }
      if (onlyUser && l.origin !== 'user') {
        blocked.push({ id: l.id, title: l.title });
        continue;
      }
      items.push(listingPublic(l, user));
    }
    if (!items.length) {
      if (blocked.length) {
        return fail(
          res,
          `选中的 ${blocked.length} 条是网上来的内容（采集或导入），已自动屏蔽；可关掉开关再试`,
          400,
          'all_collected',
        );
      }
      return fail(res, '选中的信息都不存在或已下架', 404, 'not_found');
    }

    /*
     * 图片版一律不带链接：微信会把长链接折行、点不动，看着乱；
     * 图上已经有二维码，扫一下就直达，链接纯属噪音。
     */
    /*
     * 带链接版 / 纯文字版：由前端 includeLink 决定。
     * 之前这里写死 false，导致「带链接版」生成出来也没有链接（用户反馈的 bug）。
     */
    const includeLink = req.body?.includeLink !== false;
    const text = buildText(req, items, { includeLink });

    return data(res, {
      text,
      count: items.length,
      missing,
      items: items.map((l) => ({ id: l.id, title: l.title, url: shortLink(req, l.id) })),
      blocked,
    });
  });

  /**
   * AI 帮我选：给一句话，从候选信息里挑出相关的几条。
   *
   * 为什么不用普通搜索框：用户想的是「储能相关的」「华南的算力」，这种描述
   * 跟标题字面未必对得上，关键词搜不到。先做关键词兜底，再让 AI 精排，
   * AI 不可用时自动退回关键词结果，不会整个功能挂掉。
   */
  /**
   * 把文案渲染成一张长图。
   * 用途：部分微信内置浏览器禁用一切复制 API，用户只能发图。
   */
  app.post('/api/broadcast/image', async (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`bimg:${clientIp(req)}`, 10, 60_000);
    if (!rl.ok) return fail(res, `生成太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 30) : [];
    if (!ids.length) return fail(res, '请先选择要群发的信息', 400, 'no_ids');

    const onlyUser = req.body?.onlyUser !== false;
    const col = db.collection('listings');
    const items = [];
    for (const id of ids) {
      const l = col.get(String(id));
      if (!l || l.status !== 'published') continue;
      if (onlyUser && l.origin !== 'user') continue;
      items.push(listingPublic(l, user));
    }
    if (!items.length) return fail(res, '没有可生成的信息（网上内容已屏蔽）', 400, 'no_items');

    /*
     * 图片版一律不带链接：微信会把长链接折行、点不动，看着乱；
     * 图上已经有二维码，扫一下就直达，链接纯属噪音。
     */
    const text = buildText(req, items, { includeLink: false });

    try {
      const imgMod = await import('../services/broadcast-image.js');
      /*
       * buildText 生成的第一行本来就是标题，图上再画一遍会重复。
       * 这里把首行剥掉，标题只保留顶部那一处。
       */
      const titleText = `【小鱼来了】精选 ${items.length} 条项目`;
      // 兜底：任何残留的网址行都丢掉（图片里不放链接，靠二维码）
      const bodyLines = String(text)
        .split('\n')
        .filter((line) => !/^\s*https?:\/\//i.test(line));
      if (bodyLines[0] && bodyLines[0].trim().startsWith('【小鱼来了】')) bodyLines.shift();

      /*
       * 二维码指向「信息列表」，不是首页。
       *
       * 理由（用户反馈）：扫码的人是来看项目的，
       * 落到首页还要自己再找一遍入口；直接进列表，看到的全是可翻的信息。
       *
       * 板块选择：按本次选中的信息里出现最多的板块跳
       *   全是项目 → /#/list/project
       *   项目贸易混着选（项目多）→ /#/list/project
       * 这样扫进来就是最相关的那一类，而不是一个综合页。
       */
      const catCount = {};
      for (const it of items) {
        const c = String(it.category || 'project');
        catCount[c] = (catCount[c] || 0) + 1;
      }
      const topCat =
        Object.entries(catCount)
          .sort((a, b) => b[1] - a[1])[0]?.[0] || 'project';
      const qrTarget = `${baseUrl(req)}/#/list/${topCat}`;

      const { buffer, width, height } = await imgMod.renderPng({
        title: titleText,
        body: bodyLines.join('\n'),
        footer: '招商、投资、工资、工程、项目 · 小鱼来了，免费发布需求',
        qrText: qrTarget,
        qrCaption: '扫码查看项目列表',
      });

      const fsMod = await import('node:fs');
      const osMod = await import('node:os');
      const pathMod = await import('node:path');
      const filesMod = await import('../services/files.js');

      const tmp = pathMod.join(osMod.tmpdir(), `bcast-${Date.now()}.png`);
      fsMod.writeFileSync(tmp, buffer);
      const rec = await filesMod.registerStoredFile({
        srcPath: tmp,
        name: `群发文案-${items.length}条.png`,
        mime: 'image/png',
        opts: { ownerId: user.id, role: 'attachment' },
      });
      try {
        fsMod.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      const file = filesMod.filePublic(rec);
      return data(res, { url: file.url, width, height, bytes: buffer.length, count: items.length });
    } catch (err) {
      return fail(res, `生成图片失败：${err.message}`, 500, 'render_failed');
    }
  });

  app.post('/api/broadcast/pick', async (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`bpick:${clientIp(req)}`, 20, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const query = String(req.body?.query || '').trim().slice(0, 120);

    /*
     * 结构化筛选（可以不带关键词，只靠筛选也能选）：
     *   categories  板块 id 数组：project / event / trade / tech / bidding
     *   city        城市名（模糊匹配 l.cities 与文本）
     *   dateFrom    起始日期 YYYY-MM-DD（按发布时间）
     *   dateTo      结束日期 YYYY-MM-DD（含当天）
     */
    const cats = (Array.isArray(req.body?.categories) ? req.body.categories : [])
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .slice(0, 10);
    const city = String(req.body?.city || '').trim().slice(0, 20);
    const dateFrom = String(req.body?.dateFrom || '').trim().slice(0, 10);
    const dateTo = String(req.body?.dateTo || '').trim().slice(0, 10);
    const hasFilter = Boolean(cats.length || city || dateFrom || dateTo);

    if (!query && !hasFilter) return fail(res, '请说说要找什么，或用板块/城市/日期筛选', 400, 'no_query');

    /*
     * 搜索范围：整个库，不是当前页面加载的那几十条。
     * 用户要的是「从全部项目里找出我需要的」，翻不到第 3 页就搜不到等于没有。
     */
    const col = db.collection('listings');
    let pool = col.all().filter((l) => l && l.status === 'published');

    /*
     * 默认屏蔽系统采集的网上公开信息（招投标、政务公告等）。
     * 但如果用户主动勾了「招投标」板块，就必须放开采集内容 ——
     * 否则明明选了招投标却永远是 0 条。
     */
    const onlyUser = req.body?.onlyUser !== false && !cats.includes('bidding');
    if (onlyUser) pool = pool.filter((l) => l.origin === 'user');

    /* ---------- 结构化筛选 ---------- */
    if (cats.length) {
      const set = new Set(cats);
      pool = pool.filter((l) => set.has(l.category));
    }
    if (city) {
      const kw = city.toLowerCase();
      pool = pool.filter((l) => {
        const cityNames = (l.cities || []).map((c) => (typeof c === 'string' ? c : c && c.name) || '').join(' ');
        const hay = `${cityNames} ${l.title || ''} ${l.subtitle || ''}`.toLowerCase();
        return hay.includes(kw);
      });
    }
    if (dateFrom || dateTo) {
      const from = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
      const to = dateTo ? Date.parse(`${dateTo}T23:59:59`) : null;
      pool = pool.filter((l) => {
        const t = Date.parse(l.publishedAt || l.createdAt || '');
        if (!Number.isFinite(t)) return false;
        if (from && t < from) return false;
        if (to && t > to) return false;
        return true;
      });
    }

    // 兼容老调用：传了 ids 就只在这些里选
    const onlyIds = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
    if (onlyIds && onlyIds.length) {
      const set = new Set(onlyIds);
      pool = pool.filter((l) => set.has(l.id));
    }
    if (!pool.length) return data(res, { ids: [], items: [], mode: 'none', total: 0, scanned: 0 });

    const scanned = pool.length;

    /* ---------- 第一步：关键词打分（兜底，永远有结果） ---------- */
    const tokens = query.split(/[\s,，、;；/]+/).filter(Boolean);
    const hayOf = (l) =>
      [
        l.title,
        l.subtitle,
        l.ai && l.ai.summary,
        l.text,
        l.typeName,
        l.contactName,
        ...(l.cities || []).map((c) => c.name),
        ...(l.industries || []).map((x) => x.name),
        ...(l.subs || []).map((x) => x.name),
        ...(l.tags || []),
      ]
        .filter(Boolean)
        .join(' ');

    const scored = pool.map((l) => {
      const hay = hayOf(l);
      let score = 0;
      if (hay.includes(query)) score += 30;
      for (const t of tokens) if (t && hay.includes(t)) score += 10;
      // 标题命中权重更高
      if (l.title && l.title.includes(query)) score += 25;
      return { l, score };
    });

    let candidates = scored
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.l);

    const keywordIds = candidates.slice(0, 30).map((l) => l.id);

    // 关键词一条没命中：给 AI 一批最近的，让它自己判断
    if (!candidates.length) {
      candidates = [...pool]
        .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
        .slice(0, 40);
    }

    // 送 AI 的候选上限（控制 token）
    const aiPool = candidates.slice(0, 40);

    /* ---------- 第二步：AI 精排（可选） ---------- */
    let aiIds = [];
    let mode = 'keyword';
    let aiNote = '';
    try {
      const st = aiStatus ? aiStatus() : null;
      if (st && st.mode === 'ai') {
        const lines = aiPool.map((l, i) => {
          const meta = [
            (l.cities || [])[0] && l.cities[0].name,
            (l.industries || [])[0] && l.industries[0].name,
            l.typeName,
          ]
            .filter(Boolean)
            .join('/');
          return `${i + 1}. [${l.id}] ${String(l.title || '').slice(0, 60)}${meta ? ` （${meta}）` : ''}`;
        });

        const out = await ai.chat(
          [
            {
              role: 'system',
              content:
                '你是信息检索助手。用户会给一个查找需求，你要从候选列表里挑出真正相关的条目。' +
                '宁可少挑也不要凑数。只输出 JSON：{"ids":["id1","id2"]}，按相关度从高到低，最多 30 条。' +
                '没有相关的就输出 {"ids":[]}。不要解释。',
            },
            { role: 'user', content: `查找需求：${query}\n\n候选列表：\n${lines.join('\n')}` },
          ],
          { temperature: 0.1, maxTokens: 600 },
        );

        const j = ai.extractJson ? ai.extractJson(out) : null;
        const arr = (j && j.ids) || [];
        const valid = new Set(aiPool.map((l) => l.id));
        aiIds = arr.map(String).filter((x) => valid.has(x)).slice(0, 30);
        if (aiIds.length) mode = 'ai';
        else aiNote = 'AI 没找到相关的，下面是关键词结果';
      }
    } catch (err) {
      console.warn('[broadcast/pick] AI 精排失败，退回关键词:', err.message);
      aiNote = 'AI 暂时不可用，下面是关键词结果';
    }

    const finalIds = mode === 'ai' ? aiIds : keywordIds;
    const byId = new Map(pool.map((l) => [l.id, l]));
    const items = finalIds.map((id) => byId.get(id)).filter(Boolean).map((l) => listingBrief(l));

    return data(res, {
      ids: finalIds,
      items,
      mode,
      note: aiNote,
      total: finalIds.length,
      scanned,
    });
  });

  /**
   * 常用搜索：存在账号里，换设备也能带走。
   *
   * 之前只存 localStorage，换手机就丢了 ——
   * 而常用的搜索词（储能、光伏 EPC、算力服务器）是长期资产，
   * 跟着账号走才合理。
   */
  /**
   * 一次性回填：给「带原文链接但没有 origin」的老数据打上 web 标记。
   * 规则：link 是 http(s) 开头 → 网上来的。
   */
  app.post('/api/admin/broadcast/backfill-origin', (req, res) => {
    const user = mustAuth(req);
    if (!user.isAdmin) return fail(res, '需要管理员权限', 403, 'forbidden');
    const col = db.collection('listings');
    let changed = 0;
    for (const l of col.all()) {
      if (l.origin) continue;
      if (!/^https?:\/\//i.test(String(l.link || ''))) {
        col.update(l.id, { origin: 'user' });
        continue;
      }
      col.update(l.id, { origin: 'web' });
      changed += 1;
    }
    return data(res, { changed, total: col.all().length });
  });

  app.get('/api/broadcast/saved', (req, res) => {
    const user = mustAuth(req);
    const raw = user.settings && user.settings.broadcastSaved;
    const list = Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(0, 8) : [];
    return data(res, { list });
  });

  app.put('/api/broadcast/saved', (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`bsaved:${clientIp(req)}`, 60, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const raw = Array.isArray(req.body?.list) ? req.body.list : [];
    const list = [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 8);

    db.collection('users').update(user.id, {
      settings: { ...(user.settings || {}), broadcastSaved: list },
    });
    return data(res, { list });
  });

  /** 企业微信群机器人是否已配置（前端据此决定要不要显示「推送到群」按钮） */
  app.get('/api/broadcast/wecom', (req, res) => {
    mustAuth(req);
    return data(res, { configured: Boolean(String(process.env.WECOM_WEBHOOK || '').trim()) });
  });

  /**
   * 推送到企业微信群：POST /api/broadcast/wecom  { text } 或 { ids: [] }
   * 只有管理员能推，避免被当成广告机。
   */
  app.post('/api/broadcast/wecom', async (req, res) => {
    requireAdmin(req);
    const hook = String(process.env.WECOM_WEBHOOK || '').trim();
    if (!hook) {
      return fail(res, '还没配置企业微信群机器人 webhook，请在服务器 .env 里加 WECOM_WEBHOOK', 400, 'no_webhook');
    }

    let text = String(req.body?.text || '').trim();
    if (!text && Array.isArray(req.body?.ids)) {
      const col = db.collection('listings');
      const items = req.body.ids
        .map((id) => col.get(String(id)))
        .filter((l) => l && l.status === 'published')
        .map((l) => listingPublic(l, req.user));
      if (!items.length) return fail(res, '选中的信息都不存在或已下架', 404, 'not_found');
      text = buildText(req, items);
    }
    if (!text) return fail(res, '没有可推送的内容', 400, 'empty');

    // 企业微信单条文本上限约 2048 字节，超了会被拒
    if (Buffer.byteLength(text, 'utf8') > 2048) {
      return fail(res, '内容超过 2048 字节，企业微信会拒收，请减少条数', 400, 'too_long');
    }

    try {
      const resp = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgtype: 'text', text: { content: text } }),
      });
      const j = await resp.json().catch(() => ({}));
      if (j.errcode && j.errcode !== 0) {
        return fail(res, `企业微信返回错误：${j.errmsg || j.errcode}`, 400, 'wecom_error');
      }
      return data(res, { sent: true });
    } catch (err) {
      return fail(res, `推送失败：${err.message}`, 502, 'push_failed');
    }
  });

  /* ------------------------------------------------------------------ *
   * 企业微信 · 自建应用消息
   *
   * 与上面的「群机器人 webhook」是两条路：
   *   webhook    贴一个 URL 就能往群里发（零配置，已在上面实现）
   *   自建应用    能发给指定成员/部门，要 corpid + corpsecret + agentid + 可信IP
   * ------------------------------------------------------------------ */

  /** 自建应用是否已配置（前端据此显示/隐藏入口） */
  app.get('/api/broadcast/wecom-app', (req, res) => {
    mustAuth(req);
    return data(res, { configured: wecomAppReady() });
  });

  /** 配置诊断：报 corpId 尾号 / secret 长度 / 取 token 结果（不泄露密钥） */
  app.get('/api/broadcast/wecom-app/diagnose', async (req, res) => {
    requireAdmin(req);
    try {
      return data(res, await wecomDiagnose());
    } catch (err) {
      return fail(res, `诊断失败：${err.message}`, 502, 'diagnose_failed');
    }
  });

  /**
   * 发应用消息：POST /api/broadcast/wecom-app
   *   { text }                     直接发文本
   *   { ids: [...] }               把选中的信息拼成文本再发
   *   { toUser: 'zhangsan|lisi' }  指定成员，默认 @all
   *   { toParty: '1|2' }           指定部门
   *   { msgtype: 'markdown' }      文本或 markdown
   */
  app.post('/api/broadcast/wecom-app', async (req, res) => {
    requireAdmin(req);
    if (!wecomAppReady()) {
      return fail(res, '企业微信自建应用未配置，请在服务器 .env 里加 WECOM_CORP_ID / WECOM_CORP_SECRET / WECOM_AGENT_ID',
        400, 'not_configured');
    }

    let text = String(req.body?.text || '').trim();
    if (!text && Array.isArray(req.body?.ids)) {
      const col = db.collection('listings');
      const items = req.body.ids
        .map((id) => col.get(String(id)))
        .filter((l) => l && l.status === 'published')
        .map((l) => listingPublic(l, req.user));
      if (!items.length) return fail(res, '选中的信息都不存在或已下架', 404, 'not_found');
      text = buildText(req, items);
    }
    if (!text) return fail(res, '没有可推送的内容', 400, 'empty');

    try {
      const r = await sendAppMessage({
        text,
        toUser: String(req.body?.toUser || '@all').trim(),
        toParty: String(req.body?.toParty || '').trim(),
        msgtype: req.body?.msgtype === 'markdown' ? 'markdown' : 'text',
      });
      return data(res, r);
    } catch (err) {
      return fail(res, `推送失败：${err.message}`, 502, 'push_failed');
    }
  });
}
