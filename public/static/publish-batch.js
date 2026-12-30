/**
 * 小鱼来了 — 发布页「批量导入链接」
 *
 * 适用页面：
 *   · 主发布页（项目 / 招投标 / 贸易 / 成果转化…全部走主表单的板块）
 *   · 新闻资讯发布页
 *
 * 流程：
 *   粘贴多行链接（每行一个，最多 10 条）
 *     → 逐条调用现有 /api/ai/fetch-url（服务端抓正文、下载配图并登记附件）
 *     → 每条链接生成一张独立的待发布草稿（标题 / 正文 / 原文链接 / 配图）
 *     → 可逐条编辑、删除、重试；草稿保存在本机 localStorage，刷新不丢
 *     → 「批量发布草稿」逐条发布，并逐条返回成功 / 失败原因
 *
 * 发布完全复用平台既有链路：
 *   · 主发布页：POST /api/listings（publish=1、skipAi=1），仍按当前板块落库，
 *     仍走内容安全检测、自动封面等既有逻辑，分类专属字段沿用上方表单已填值。
 *   · 新闻资讯：POST /api/news/batch，每条独立校验 + 内容安全检测 + 入库通知。
 *
 * 任何一条失败都不影响其余条目；失败草稿会保留，改完可再次批量发布。
 */
import { api, service } from './api.js';
import * as ui from './ui.js';

const MAX_LINKS = 10;
const MAX_URL = 800;
const STATUS_TEXT = {
  draft: '草稿',
  publishing: '发布中…',
  published: '已发布',
  failed: '抓取失败',
};

const esc = (s) => ui.esc(String(s ?? ''));

function uid() {
  return 'bd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function looksDomain(v) {
  const t = String(v || '').trim();
  if (!t) return true;
  if (/^https?:\/\//i.test(t)) return true;
  return /^(?:[\w-]+\.)+[a-z]{2,}$/i.test(t);
}

function titleFromText(text, host) {
  const line =
    String(text || '')
      .split(/\n+/)
      .map((s) => s.trim())
      .find((s) => s.length >= 4) || '';
  return String(line || host || '未命名').slice(0, 120);
}

/** 只保留抓取结果里可用的配图记录（fetch-url 返回的 files 已登记为附件） */
function cleanFiles(files) {
  if (!Array.isArray(files)) return [];
  return files
    .map((f) => ({
      id: String(f?.id || ''),
      name: String(f?.name || '网页图片'),
      mime: String(f?.mime || 'image/jpeg'),
      size: Number(f?.size) || 0,
      url: String(f?.url || ''),
      kind: String(f?.kind || 'image'),
    }))
    .filter((f) => f.id && f.url);
}

function fmtSize(n) {
  const v = Number(n) || 0;
  if (!v) return '';
  if (v < 1024) return `${v} B`;
  if (v < 1048576) return `${Math.round(v / 1024)} KB`;
  return `${(v / 1048576).toFixed(1)} MB`;
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.root       发布页根节点
 * @param {'listing'|'news'} opts.kind  发布类型
 * @param {string} [opts.category]      主发布页当前板块
 * @param {string} [opts.userId]        当前用户 id（用于草稿隔离）
 * @param {Function} [opts.getExtraFields] 主发布页：发布时取上方表单里的分类专属字段
 * @param {Function} [opts.getDurationDays] 主发布页：有效期天数
 */
export function mountPublishBatch(opts = {}) {
  const {
    root,
    kind = 'listing',
    category = '',
    userId = '',
    getExtraFields = () => ({}),
    getDurationDays = () => 30,
  } = opts;
  const panel = (root || document).querySelector(kind === 'news' ? '#news-batch-card' : '#pub-batch-card');
  if (!panel) return;

  const q = (sel) => panel.querySelector(sel);
  const toggleBtn = q('[data-batch-toggle]');
  const bodyEl = q('[data-batch-body]');
  const urlsEl = q('textarea');
  const fetchBtn = q('[data-batch-fetch]');
  const publishBtn = q('[data-batch-publish]');
  const clearBtn = q('[data-batch-clear]');
  const tipEl = q('[data-batch-tip]');
  const listEl = q('[data-batch-list]');
  if (!bodyEl || !urlsEl || !fetchBtn || !publishBtn || !listEl) return;

  const storageKey = `xyll-publish-batch:${kind}:${category || 'news'}:${userId || 'anon'}`;

  const state = { items: [], running: false, expanded: false };

  /* ---------- 草稿持久化（本机，按 用户 + 类型 + 板块 隔离） ---------- */
  try {
    const raw = localStorage.getItem(storageKey);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && Array.isArray(saved.items)) {
      state.items = saved.items
        .filter((it) => it && typeof it === 'object' && it.url)
        .slice(0, MAX_LINKS)
        .map((it) => ({
          ...it,
          status: ['draft', 'published', 'failed'].includes(it.status) ? it.status : 'draft',
          files: cleanFiles(it.files),
          error: it.error || '',
          warn: it.warn || '',
        }));
      state.expanded = state.items.length > 0;
    }
  } catch {
    /* 本地存储不可用或内容损坏：当作空列表 */
  }

  const save = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ items: state.items, savedAt: Date.now() }));
    } catch {
      /* 存满/隐私模式：不影响本次使用 */
    }
  };

  const setTip = (msg, color) => {
    if (!tipEl) return;
    tipEl.textContent = msg || '';
    tipEl.style.color = color || '';
  };

  const toggle = (force) => {
    state.expanded = typeof force === 'boolean' ? force : !state.expanded;
    bodyEl.classList.toggle('hide', !state.expanded);
    if (toggleBtn) toggleBtn.textContent = state.expanded ? '收起' : '展开';
  };

  /* ---------- 抓取结果 → 草稿 ---------- */
  const buildItem = (url, r) => {
    const host = r.host || hostOf(url);
    const rawText = String(r.text || '').trim();
    const text = rawText.slice(0, kind === 'news' ? 200000 : 40000);
    let title = String(r.title || '').trim();
    if (!title || title.length < 4 || looksDomain(title)) title = titleFromText(rawText, host);
    title = title.slice(0, kind === 'news' ? 200 : 120);
    const files = cleanFiles(r.files);
    const item = {
      id: uid(),
      url: String(r.url || url).slice(0, MAX_URL),
      host,
      title,
      text,
      sourceName: host,
      files,
      status: 'draft',
      error: '',
      warn: '',
      resultId: '',
      createdAt: Date.now(),
    };
    if (kind === 'news') {
      item.summary = rawText.replace(/\s+/g, ' ').slice(0, 120);
      item.coverUrl = files[0]?.url || '';
      if (title.length < 4) item.warn = '标题不足 4 个字，请点「编辑」补充后再发布';
      else if (text.length < 20) item.warn = '正文不足 20 字，请点「编辑」补充后再发布';
    } else if (!text && !files.length) {
      item.warn = '没有抓到正文或配图，请点「编辑」补充后再发布';
    }
    return item;
  };

  const refreshWarn = (it) => {
    it.warn = '';
    if (kind === 'news') {
      if (String(it.title || '').trim().length < 4) it.warn = '标题不足 4 个字，请点「编辑」补充后再发布';
      else if (String(it.text || '').trim().length < 20) it.warn = '正文不足 20 字，请点「编辑」补充后再发布';
    } else if (!String(it.text || '').trim() && !(it.files || []).length) {
      it.warn = '没有抓到正文或配图，请点「编辑」补充后再发布';
    }
  };

  /* ---------- 渲染 ---------- */
  const rowHtml = (it, i) => {
    const badge = STATUS_TEXT[it.status] || it.status;
    const badgeColor =
      it.status === 'published' ? '#0e8f5f' : it.status === 'failed' ? '#c0392b' : it.status === 'publishing' ? '#b45309' : '#64748b';
    const chars = String(it.text || '').length;
    const imgN = (it.files || []).length;
    const meta = [it.host || hostOf(it.url), `${chars} 字`, imgN ? `${imgN} 张配图` : ''].filter(Boolean).join(' · ');
    const viewUrl = it.resultId
      ? kind === 'news'
        ? `#/news/${it.resultId}`
        : `#/detail/${it.resultId}`
      : '';
    let actions = '';
    if (it.status === 'published') {
      actions = viewUrl ? `<a class="btn btn-sm" href="${esc(viewUrl)}">查看已发布</a>` : '';
    } else if (it.status === 'failed') {
      actions = `<button class="btn btn-sm" data-act="retry" data-i="${i}" type="button" ${state.running ? 'disabled' : ''}>重试抓取</button>`;
    } else {
      actions = `<button class="btn btn-sm" data-act="edit" data-i="${i}" type="button" ${state.running || it.status === 'publishing' ? 'disabled' : ''}>编辑</button>`;
    }
    if (it.status !== 'published') {
      actions += `<button class="btn btn-sm" data-act="remove" data-i="${i}" type="button" ${state.running ? 'disabled' : ''}>删除</button>`;
    }
    return `<div class="card card-pad" data-batch-item="${i}" style="padding:10px 12px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div style="min-width:0;flex:1">
          <div style="font-weight:600;font-size:13px;word-break:break-word">${i + 1}. ${esc(it.title || it.url)}</div>
          <div class="tiny dim" style="margin-top:3px">${esc(meta)} · <span style="color:${badgeColor};font-weight:600">${esc(badge)}</span></div>
          <div class="tiny dim" style="margin-top:2px;word-break:break-all">${esc(it.url)}</div>
          ${it.error ? `<div class="tiny" style="color:#c0392b;margin-top:4px;word-break:break-word">${esc(it.error)}</div>` : ''}
          ${it.warn ? `<div class="tiny" style="color:#b45309;margin-top:4px;word-break:break-word">${esc(it.warn)}</div>` : ''}
        </div>
      </div>
      <div class="row gap8 mt6" style="flex-wrap:wrap">${actions}</div>
    </div>`;
  };

  const render = () => {
    if (!state.items.length) {
      listEl.innerHTML = '<div class="tiny dim">还没有草稿：粘贴链接后点「批量抓取并生成草稿」。</div>';
    } else {
      listEl.innerHTML = state.items.map(rowHtml).join('');
    }
    const draftN = state.items.filter((it) => it.status === 'draft').length;
    fetchBtn.disabled = state.running;
    publishBtn.disabled = state.running || draftN === 0;
    publishBtn.textContent = draftN ? `批量发布草稿（${draftN}）` : '批量发布草稿';
    if (clearBtn) clearBtn.disabled = state.running || state.items.length === 0;
    if (fetchBtn) fetchBtn.textContent = state.running ? '处理中…' : '批量抓取并生成草稿';
  };

  /* ---------- 抓取 ---------- */
  const fetchOne = async (url) => {
    const r = await service.aiFetchUrl(url);
    if (!r || !r.ok) {
      throw new Error(r?.note || r?.hint || '抓取失败');
    }
    return buildItem(url, r);
  };

  const runFetch = async (urls) => {
    if (state.running) return;
    state.running = true;
    render();
    let okN = 0;
    let failN = 0;
    for (let k = 0; k < urls.length; k++) {
      const url = urls[k];
      setTip(`正在抓取 ${k + 1}/${urls.length}：${hostOf(url) || url}（纯前端渲染的页面最长约 20 秒）…`);
      try {
        const item = await fetchOne(url);
        state.items.push(item);
        okN++;
      } catch (err) {
        state.items.push({
          id: uid(),
          url,
          host: hostOf(url),
          title: url,
          text: '',
          sourceName: hostOf(url),
          files: [],
          status: 'failed',
          error: err?.message || '抓取失败',
          warn: '',
          resultId: '',
          createdAt: Date.now(),
        });
        failN++;
      }
      save();
      render();
    }
    state.running = false;
    save();
    render();
    const msg = `抓取完成：成功 ${okN} 条，失败 ${failN} 条。${failN ? '失败的可点「重试抓取」或直接删除。' : '逐条检查后可点「批量发布草稿」。'}`;
    setTip(msg, failN ? '#b45309' : '#0e8f5f');
    if (okN) ui.toast(`已生成 ${okN} 条草稿`, 'ok');
  };

  const onFetchClick = async () => {
    if (state.running) return;
    const rawLines = String(urlsEl.value || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!rawLines.length) {
      setTip('请先粘贴链接，每行一个', '#c0392b');
      urlsEl.focus();
      return;
    }
    const existing = new Set(state.items.map((it) => it.url));
    const fresh = [];
    let invalidN = 0;
    let dupN = 0;
    for (const line of rawLines) {
      const u = line.slice(0, MAX_URL);
      if (!/^https?:\/\/[^\s]+$/i.test(u)) {
        invalidN++;
        continue;
      }
      if (existing.has(u)) {
        dupN++;
        continue;
      }
      existing.add(u);
      fresh.push(u);
    }
    if (!fresh.length) {
      setTip(invalidN ? '链接要以 http:// 或 https:// 开头' : '这些链接都已在草稿列表里了', '#c0392b');
      return;
    }
    const room = MAX_LINKS - state.items.length;
    if (room <= 0) {
      setTip(`草稿最多保留 ${MAX_LINKS} 条，请先发布或删除已有草稿`, '#c0392b');
      return;
    }
    let list = fresh.slice(0, room);
    let skipped = fresh.length - list.length + invalidN + dupN;
    if (skipped > 0) {
      ui.toast(`单批最多 ${MAX_LINKS} 条；已自动跳过 ${skipped} 条无效 / 重复 / 超出上限的链接`, 'err');
    }
    urlsEl.value = '';
    await runFetch(list);
  };

  /* ---------- 编辑草稿 ---------- */
  const openEditor = (it) => {
    const maxTitle = kind === 'news' ? 200 : 120;
    const maxText = kind === 'news' ? 200000 : 40000;
    const mask = document.createElement('div');
    mask.className = 'cbook-mask';
    mask.style.cssText =
      'position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
    mask.innerHTML = `<div style="background:#fff;width:min(760px,100%);max-height:90vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px">
      <div class="row between mb8">
        <div class="strong">编辑草稿</div>
        <button class="btn btn-sm" data-act="x" type="button" aria-label="关闭">✕</button>
      </div>
      <div class="tiny dim mb8" style="word-break:break-all">${esc(it.url)}</div>
      <div class="field">
        <label>标题 <span class="tiny dim">（最多 ${maxTitle} 字）</span></label>
        <input class="input" id="pb-edit-title" maxlength="${maxTitle}" value="${esc(it.title || '')}">
      </div>
      ${
        kind === 'news'
          ? `<div class="field">
        <label>摘要 <span class="tiny dim">（选填）</span></label>
        <textarea class="textarea" id="pb-edit-summary" maxlength="500" style="min-height:60px">${esc(it.summary || '')}</textarea>
      </div>`
          : ''
      }
      <div class="field">
        <label>正文 <span class="tiny dim">（最多 ${maxText} 字）</span></label>
        <textarea class="textarea" id="pb-edit-text" maxlength="${maxText}" style="min-height:220px">${esc(it.text || '')}</textarea>
      </div>
      <div class="row gap8 mt8">
        <button class="btn btn-primary grow" id="pb-edit-save" type="button">保存</button>
        <button class="btn grow" data-act="x" type="button">取消</button>
      </div>
    </div>`;
    document.body.appendChild(mask);
    const close = () => mask.remove();
    mask.addEventListener('click', (e) => {
      if (e.target === mask) return close();
      if (e.target.closest('[data-act="x"]')) return close();
    });
    mask.querySelector('#pb-edit-save').addEventListener('click', () => {
      const title = String(mask.querySelector('#pb-edit-title')?.value || '').trim();
      const text = String(mask.querySelector('#pb-edit-text')?.value || '').trim();
      if (!title) {
        ui.toast('标题不能为空', 'err');
        return;
      }
      it.title = title.slice(0, maxTitle);
      it.text = text.slice(0, maxText);
      if (kind === 'news') {
        it.summary = String(mask.querySelector('#pb-edit-summary')?.value || '').trim().slice(0, 500);
      }
      it.error = '';
      refreshWarn(it);
      save();
      render();
      close();
      ui.toast('草稿已保存', 'ok');
    });
  };

  /* ---------- 发布 ---------- */
  const publishListings = async (pending) => {
    let okN = 0;
    let failN = 0;
    for (let k = 0; k < pending.length; k++) {
      const it = pending[k];
      it.status = 'publishing';
      it.error = '';
      render();
      setTip(`正在发布 ${k + 1}/${pending.length}：${String(it.title || '').slice(0, 26)}…（无配图的信息会自动生成封面，可能要等几秒）`);
      try {
        let extra = {};
        try {
          extra = getExtraFields() || {};
        } catch {
          extra = {};
        }
        const fields = {
          category,
          title: it.title,
          subtitle: '',
          text: it.text,
          link: it.url,
          sourceName: it.host || hostOf(it.url),
          origin: 'web',
          fileIds: (it.files || []).map((f) => f.id),
          coverId: (it.files || [])[0]?.id || '',
          durationDays: Number(getDurationDays()) || 30,
          publish: '1',
          skipAi: '1',
          ...extra,
        };
        const res = await service.createListing(api.form(fields), { timeoutMs: 240000 });
        const id = res?.listing?.id || '';
        if (!id) throw new Error('发布返回异常，请到「我的 → 我的发布」查看是否已生成');
        it.status = 'published';
        it.resultId = id;
        it.warn = '';
        okN++;
      } catch (err) {
        it.status = 'draft';
        it.error = err?.message || '发布失败';
        failN++;
      }
      save();
      render();
    }
    return { okN, failN };
  };

  const publishNews = async (pending) => {
    const targets = pending.slice();
    targets.forEach((it) => {
      it.status = 'publishing';
      it.error = '';
    });
    render();
    setTip(`正在发布 ${targets.length} 条资讯…`);
    let okN = 0;
    let failN = 0;
    try {
      const items = targets.map((it) => ({
        title: it.title,
        summary: it.summary || '',
        text: it.text,
        coverUrl: it.coverUrl || (it.files || [])[0]?.url || '',
        sourceName: it.sourceName || it.host || '',
        link: it.url,
        tags: [],
        attachments: (it.files || []).slice(1).map((f) => ({
          id: f.id,
          name: f.name,
          mime: f.mime,
          size: f.size,
          url: f.url,
          kind: f.kind || 'image',
        })),
      }));
      const res = await api.post('/api/news/batch', { items });
      const results = Array.isArray(res?.results) ? res.results : [];
      targets.forEach((it, idx) => {
        const r = results[idx];
        if (r && r.ok && r.id) {
          it.status = 'published';
          it.resultId = r.id;
          it.warn = '';
          okN++;
        } else {
          it.status = 'draft';
          it.error = (r && r.error) || '发布失败';
          failN++;
        }
      });
    } catch (err) {
      targets.forEach((it) => {
        if (it.status === 'publishing') {
          it.status = 'draft';
          it.error = err?.message || '发布失败';
        }
      });
      failN = targets.length;
      setTip(err?.message || '批量发布失败', '#c0392b');
    }
    return { okN, failN };
  };

  const onPublishClick = async () => {
    if (state.running) return;
    const pending = state.items.filter((it) => it.status === 'draft');
    if (!pending.length) {
      setTip('没有可发布的草稿', '#b45309');
      return;
    }
    const ok = await ui.confirmDialog({
      title: kind === 'news' ? '批量发布资讯' : '批量发布信息',
      message: `将发布 ${pending.length} 条${kind === 'news' ? '资讯' : '信息'}。发布后立即对其他人可见，并会按平台规则通知用户；确认发布吗？`,
      okText: `发布 ${pending.length} 条`,
    });
    if (!ok) return;
    state.running = true;
    render();
    try {
      const { okN, failN } = kind === 'news' ? await publishNews(pending) : await publishListings(pending);
      setTip(
        `发布完成：成功 ${okN} 条，失败 ${failN} 条。${failN ? '失败草稿已保留，可点「编辑」修改后再次批量发布。' : ''}`,
        failN ? '#b45309' : '#0e8f5f',
      );
      if (okN) ui.toast(`已发布 ${okN} 条`, 'ok');
    } finally {
      state.running = false;
      save();
      render();
    }
  };

  /* ---------- 事件绑定 ---------- */
  toggleBtn?.addEventListener('click', () => toggle());
  fetchBtn.addEventListener('click', onFetchClick);
  publishBtn.addEventListener('click', onPublishClick);
  clearBtn?.addEventListener('click', async () => {
    if (state.running || !state.items.length) return;
    const hasPublished = state.items.some((it) => it.status === 'published');
    const ok = await ui.confirmDialog({
      title: '清空批量导入列表',
      message: hasPublished
        ? '已清空的是本页的批量记录，已发布的信息 / 资讯本身不会被删除。'
        : '将清空本页的批量草稿（不会影响已上传的图片附件），确定吗？',
      okText: '清空',
      danger: true,
    });
    if (!ok) return;
    state.items = [];
    save();
    render();
    setTip('');
  });

  listEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = Number(btn.dataset.i);
    const it = state.items[i];
    if (!it || state.running) return;
    const act = btn.dataset.act;
    if (act === 'edit') {
      openEditor(it);
      return;
    }
    if (act === 'remove') {
      state.items.splice(i, 1);
      save();
      render();
      return;
    }
    if (act === 'retry') {
      btn.disabled = true;
      btn.textContent = '抓取中…';
      setTip(`正在重试：${hostOf(it.url) || it.url}…`);
      try {
        const fresh = await fetchOne(it.url);
        state.items[i] = fresh;
        save();
        render();
        setTip('重试成功，已生成草稿', '#0e8f5f');
      } catch (err) {
        it.error = err?.message || '抓取失败';
        save();
        render();
        setTip('重试失败：' + it.error, '#c0392b');
      }
    }
  });

  urlsEl.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + Enter 快捷开始抓取
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onFetchClick();
    }
  });

  toggle(state.expanded);
  render();
}

export default { mountPublishBatch };
