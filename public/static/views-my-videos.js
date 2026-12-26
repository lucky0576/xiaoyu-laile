/**
 * 小鱼来了 — 我的视频（#/my-videos）
 *
 * 2026-12-19 用户要求：所有发布的视频，都可以在「我的」里查看，
 * 然后可以转发到视频号；管理员也能查看。
 *
 * 数据：GET /api/my/videos?scope=all|mine
 *   · 默认「全部视频」：全平台已发布的短视频
 *   · 「我发布的」：只看自己发布的
 *   · 管理员看同一个列表，另给一个「短视频管理」入口（#/admin-shorts）
 *
 * 视频号没有开放发布接口（2026 年现状）：点「转发到视频号」弹出
 * 「视频号发布」弹层 —— 下载视频 + 一键复制文案 + 上传步骤，
 * 到微信「视频号」或「视频号助手」手动上传即可。
 */
import { service, isLoggedIn, store } from './api.js';
import * as ui from './ui.js';
import { showWxCaptionSheet } from './views-home.js';

const PAGE = 24;

function relTime(iso) {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!t) return '';
  const d = Date.now() - t;
  if (d < 60_000) return '刚刚';
  if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`;
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`;
  if (d < 7 * 86400_000) return `${Math.floor(d / 86400_000)} 天前`;
  return new Date(t).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

/** 由视频（feed）信息拼出「视频号文案」——视频号只能人工上传，文案备好一键复制 */
function captionOf(f) {
  const title = String(f.title || '').slice(0, 40);
  const intro =
    String(f.subtitle || f.description || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || '小鱼来了，产业信息。';
  const tags = [];
  for (const t of ['#小鱼来了', '#产业信息', ...(f.tags || []).map((x) => '#' + String(x).replace(/^#/, ''))]) {
    if (t && !tags.includes(t) && tags.length < 6) tags.push(t);
  }
  return {
    hasVideo: Boolean(f.videoUrl),
    videoUrl: f.videoUrl || '',
    title,
    titleLen: title.length,
    intro,
    tags,
    plain: [title, '', intro, '', tags.join(' ')].join('\n'),
  };
}

function cardHtml(f) {
  const id = ui.esc(f.id);
  const owner = ui.esc(f.owner?.nickname || '小鱼来了');
  const cover = f.coverUrl
    ? `<img src="${ui.esc(f.coverUrl)}" alt="" loading="lazy" style="width:100%;max-height:300px;object-fit:cover;border-radius:10px;background:#0b2a4a">`
    : '<div style="height:180px;display:flex;align-items:center;justify-content:center;color:#9db2cc;background:#0b2a4a;border-radius:10px">无封面</div>';
  return `<div class="card card-pad mb12" data-video="${id}">
    ${f.videoUrl ? `<label class="tiny dim" style="display:flex;align-items:center;gap:8px;margin-bottom:8px;cursor:pointer">
      <input type="checkbox" data-pick="${id}" style="width:18px;height:18px;cursor:pointer">
      <span>选中用于批量下载</span>
    </label>` : ''}
    ${f.videoUrl
      ? `<video src="${ui.esc(f.videoUrl)}" poster="${ui.esc(f.coverUrl || '')}" controls playsinline preload="none"
           style="width:100%;max-height:420px;border-radius:10px;background:#000"></video>`
      : cover}
    <div class="strong mt8" style="line-height:1.5">${ui.esc(f.title || '（无标题）')}</div>
    <div class="tiny dim mt4" style="line-height:1.6">
      ${owner} · ${ui.esc(relTime(f.createdAt))}${f.durationSec ? ` · ${Number(f.durationSec)} 秒` : ''}
      · 👁 ${Number(f.stats?.views || 0)}${f.listingId ? ' · 关联项目' : ''}
    </div>
    <div class="btn-group mt8">
      ${f.videoUrl ? `<a class="btn grow" href="/api/feeds/${id}/download" download>⬇ 下载视频</a>` : ''}
      ${f.videoUrl ? `<button class="btn grow" data-wx="${id}" type="button">📱 转发到视频号</button>` : ''}
      <a class="btn grow" href="#/shorts?id=${id}">▶ 看原视频</a>
    </div>
  </div>`;
}

export async function renderMyVideos(ctx, query) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/my-videos');
    return { title: '我的视频', content: '<div class="page"></div>' };
  }

  const scope = query?.scope === 'mine' ? 'mine' : 'all';
  let items = [];
  try {
    const r = await service.myVideos({ scope });
    const d = r?.data || r || {};
    items = d.items || [];
  } catch (err) {
    ui.toast((err && err.message) || '加载失败', 'err');
  }
  const isAdmin = Boolean(ctx.state.user?.isAdmin);

  const html = `<div class="page">
    <div class="card card-pad mb12">
      <div class="strong mb8">🎬 我的视频</div>
      <div class="small muted" style="line-height:1.8">
        所有已发布的视频都能在这里看。点「转发到视频号」：视频号没有开放发布接口，
        会帮你把视频下载好、文案复制好，到微信「视频号」或「视频号助手」手动发布即可。
      </div>
      <div class="row gap8 mt10" style="flex-wrap:wrap">
        <a class="chip ${scope === 'all' ? 'active' : ''}" href="#/my-videos">全部视频</a>
        <a class="chip ${scope === 'mine' ? 'active' : ''}" href="#/my-videos?scope=mine">我发布的</a>
        ${isAdmin ? '<a class="chip" href="#/admin-shorts">短视频管理 ›</a>' : ''}
      </div>
      <div class="tiny dim mt8">共 ${items.length} 条视频（按发布时间倒序）</div>
      ${items.some((f) => f.videoUrl) ? `
      <div class="row gap8 mt10" style="flex-wrap:wrap;align-items:center">
        <button class="btn btn-sm" id="mv-pick-all" type="button">全选本页</button>
        <button class="btn btn-sm" id="mv-dl" type="button" disabled>⬇ 批量下载（已选 0）</button>
        <span class="tiny dim">一次最多 50 条、总量 300MB；打包成 zip</span>
      </div>
      <div class="tiny dim mt6" id="mv-dl-tip"></div>` : ''}
    </div>

    ${items.length
      ? `<div id="mv-list">${items.slice(0, PAGE).map(cardHtml).join('')}</div>
         <div class="center mt12"><button class="btn btn-sm" id="mv-more" type="button">加载更多（还有 ${Math.max(0, items.length - PAGE)} 条）</button></div>`
      : ui.emptyState('🎬', scope === 'mine' ? '还没有发布过视频' : '还没有已发布的视频', '<a class="btn btn-primary mt16" href="#/feeds">去看短视频</a>')}
  </div>`;

  return {
    title: '我的视频',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    mount(root) {
      const listEl = root.querySelector('#mv-list');
      const moreEl = root.querySelector('#mv-more');
      let shown = Math.min(PAGE, items.length);
      moreEl?.addEventListener('click', () => {
        const next = items.slice(shown, shown + PAGE);
        if (listEl && next.length) listEl.insertAdjacentHTML('beforeend', next.map(cardHtml).join(''));
        shown += next.length;
        const left = items.length - shown;
        if (left > 0) moreEl.textContent = `加载更多（还有 ${left} 条）`;
        else moreEl.remove();
      });

      root.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-wx]');
        if (!btn) return;
        const f = items.find((x) => x.id === btn.dataset.wx);
        if (!f) return;
        if (!f.videoUrl) {
          ui.toast('这条视频还没有视频文件', 'err');
          return;
        }
        showWxCaptionSheet(captionOf(f), { id: f.id });
      });

      /* ---------------- 批量下载 ---------------- */
      const dlBtn = root.querySelector('#mv-dl');
      const pickAll = root.querySelector('#mv-pick-all');
      const tipEl = root.querySelector('#mv-dl-tip');

      const picks = () => [...root.querySelectorAll('[data-pick]:checked')].map((el) => el.dataset.pick);
      const refresh = () => {
        if (!dlBtn) return;
        const n = picks().length;
        dlBtn.disabled = n === 0;
        dlBtn.textContent = `⬇ 批量下载（已选 ${n}）`;
      };

      root.addEventListener('change', (e) => {
        if (e.target.closest('[data-pick]')) refresh();
      });

      pickAll?.addEventListener('click', () => {
        // 只选「本页已渲染且带视频」的
        const boxes = [...root.querySelectorAll('[data-pick]')];
        const allOn = boxes.length > 0 && boxes.every((b) => b.checked);
        boxes.forEach((b) => { b.checked = !allOn; });
        pickAll.textContent = allOn ? '全选本页' : '取消全选';
        refresh();
      });

      dlBtn?.addEventListener('click', async () => {
        const ids = picks();
        if (!ids.length) return;
        if (ids.length > 50) { ui.toast('一次最多 50 条，请分批下载', 'err'); return; }

        dlBtn.disabled = true;
        const old = dlBtn.textContent;
        dlBtn.textContent = `打包中…（${ids.length} 条）`;
        if (tipEl) tipEl.textContent = '视频较大时需要等一会儿，别关页面';

        try {
          const res = await fetch('/api/feeds/download-batch', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(store.token ? { Authorization: `Bearer ${store.token}` } : {}),
            },
            body: JSON.stringify({ ids }),
          });
          if (!res.ok) {
            let msg = `打包失败（HTTP ${res.status}）`;
            try { const j = await res.json(); msg = j.error || j.message || msg; } catch { /* 非 JSON */ }
            throw new Error(msg);
          }
          const skipped = Number(res.headers.get('X-Skipped-Count') || 0);
          const blob = await res.blob();
          const stamp = new Date().toISOString().slice(0, 10);
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `小鱼来了-短视频-${stamp}.zip`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          if (tipEl) {
            tipEl.textContent = `已打包 ${ids.length - skipped} 条（${(blob.size / 1048576).toFixed(1)}MB）`
              + (skipped ? `，${skipped} 条无视频文件已跳过` : '');
          }
        } catch (err) {
          ui.toast((err && err.message) || '批量下载失败', 'err');
          if (tipEl) tipEl.textContent = '';
        } finally {
          dlBtn.disabled = picks().length === 0;
          dlBtn.textContent = old || '⬇ 批量下载';
          refresh();
        }
      });
    },
  };
}
