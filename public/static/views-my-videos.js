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
import { service, isLoggedIn } from './api.js';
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
    },
  };
}
