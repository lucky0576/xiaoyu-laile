/**
 * 小鱼来了 — 后台：短视频管理
 *
 * 管理员在这里看全部短视频，可以把不合适的直接下架。
 * 下架后前台列表和详情都不再出现，但记录还在，可以恢复。
 */
import { service, store } from './api.js';
import * as ui from './ui.js';

const KIND_NAME = { short: '短视频', live: '直播' };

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

export async function renderAdminShorts(ctx) {
  if (!ctx.state.user?.isAdmin) {
    return {
      title: '短视频管理',
      showBack: true,
      content: '<div class="page"><div class="empty">只有管理员可以访问</div></div>',
    };
  }

  const state = { q: '', type: '', list: [], loading: true };

  const load = async () => {
    const r = await service.adminFeeds({ q: state.q, type: state.type });
    state.list = r?.items || [];
    state.loading = false;
    return state.list;
  };

  await load();

  const rowHtml = (f) => {
    const removed = f.status === 'removed';
    const isAuto = f.source === 'collect';
    const isImport = f.source === 'import';
    return `<div class="sh-admin-row ${removed ? 'removed' : ''}" data-id="${ui.esc(f.id)}">
      <div class="sh-admin-thumb">
        ${
          f.coverUrl
            ? `<img src="${ui.esc(f.coverUrl)}" alt="" loading="lazy">`
            : '<div class="sh-admin-ph">无封面</div>'
        }
      </div>
      <div class="sh-admin-body">
        <div class="sh-admin-title">
          ${f.video && f.video.url ? `<label class="tiny dim" style="display:inline-flex;align-items:center;gap:6px;margin-right:8px;cursor:pointer;vertical-align:middle">
            <input type="checkbox" data-pick="${ui.esc(f.id)}" style="width:16px;height:16px;cursor:pointer">
          </label>` : ''}
          ${ui.esc(f.title || '(无标题)')}
        </div>
        <div class="sh-admin-meta">
          ${isAuto ? '<span class="badge">自动</span>' : ''}
          ${isImport ? '<span class="badge">网上获取</span>' : ''}
          ${removed ? '<span class="badge danger">已下架</span>' : ''}
          <span>${ui.esc(KIND_NAME[f.type] || f.type || '短视频')}</span>
          <span>·</span>
          <span>${ui.esc(relTime(f.createdAt))}</span>
          ${f.stats ? `<span>· 👁 ${f.stats.views || 0}</span>` : ''}
        </div>
        <div class="sh-admin-act">
          ${
            removed
              ? `<button class="btn btn-sm btn-outline" data-restore>恢复上架</button>`
              : `<button class="btn btn-sm btn-outline danger" data-takedown>下架</button>`
          }
          ${f.video && f.video.url ? `<a class="btn btn-sm btn-outline" href="${ui.esc(f.video.url)}" target="_blank" rel="noopener">看视频</a>` : ''}
          ${f.video && f.video.url ? `<a class="btn btn-sm btn-outline" href="/api/feeds/${ui.esc(f.id)}/download" download>⬇ 下载</a>` : ''}
        </div>
      </div>
    </div>`;
  };

  const listHtml = () => (state.list.length
    ? state.list.map(rowHtml).join('')
    : '<div class="empty">没有内容</div>');

  const removedCount = () => state.list.filter((x) => x.status === 'removed').length;

  const html = `<div class="page">
    <div class="row between mb8">
      <div>
        <h2 style="font-size:19px">🎬 短视频管理</h2>
        <div class="tiny dim mt4">不合适的可以直接下架，下架后前台看不到，可随时恢复</div>
      </div>
      <span class="tiny dim" id="sh-count">共 ${state.list.length} 条 / 已下架 ${removedCount()}</span>
    </div>

    <div class="card card-pad mb12">
      <div class="strong mb8">🔗 从网址导入短视频</div>
      <div class="tiny dim mb8">粘一个视频直链（.mp4 / .mov / .webm），或含视频的网页地址，系统会把文件抓回来存到平台。</div>
      <input class="input" id="sh-import-url" placeholder="https://… 视频地址" autocomplete="off">
      <input class="input mt8" id="sh-import-title" placeholder="标题（选填，留空自动取文件名）" maxlength="80">
      <button class="btn btn-primary btn-block mt8" id="sh-import-btn" type="button">开始抓取</button>
      <div class="tiny dim mt6" id="sh-import-status"></div>
    </div>

    <div class="card card-pad mb12">
      <div class="input-group">
        <input class="input" id="sh-q" placeholder="搜标题" value="${ui.esc(state.q)}">
        <button class="btn btn-primary" id="sh-search" type="button" style="flex:none">搜索</button>
      </div>
      <div class="row gap8 mt8" id="sh-filter">
        <button class="chip ${state.type === '' ? 'active' : ''}" data-type="" type="button">全部</button>
        <button class="chip ${state.type === 'short' ? 'active' : ''}" data-type="short" type="button">短视频</button>
        <button class="chip ${state.type === 'live' ? 'active' : ''}" data-type="live" type="button">直播</button>
      </div>
    </div>

    <div class="card card-pad mb12">
      <div class="strong mb8">⬇ 批量下载</div>
      <div class="tiny dim mb8" style="line-height:1.7">
        勾选下面的视频后打包成一个 zip 下载（文件名：小鱼来了-短视频-日期.zip）。
        一次最多 50 条、总量 300MB；已下架的也能下载，方便留档。
      </div>
      <div class="row gap8" style="flex-wrap:wrap;align-items:center">
        <button class="btn btn-sm" id="sh-pick-all" type="button">全选本页</button>
        <button class="btn btn-sm btn-primary" id="sh-dl" type="button" disabled>⬇ 批量下载（已选 0）</button>
      </div>
      <div class="tiny dim mt6" id="sh-dl-tip"></div>
    </div>

    <div id="sh-list">${listHtml()}</div>
  </div>`;

  return {
    title: '短视频管理',
    showBack: true,
    content: html,
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      const rerender = () => {
        $('#sh-list').innerHTML = listHtml();
        $('#sh-count').textContent = `共 ${state.list.length} 条 / 已下架 ${removedCount()}`;
      };

      const reload = async () => {
        try {
          ui.showLoading('加载中…');
          await load();
          rerender();
        } finally {
          ui.hideLoading();
        }
      };

      /* 从网址导入 */
      $('#sh-import-btn')?.addEventListener('click', async () => {
        const url = ($('#sh-import-url')?.value || '').trim();
        const title = ($('#sh-import-title')?.value || '').trim();
        const tip = $('#sh-import-status');
        const btn = $('#sh-import-btn');
        if (!url) {
          ui.toast('请填写视频地址', 'err');
          return;
        }
        btn.disabled = true;
        btn.textContent = '抓取中…（大文件可能要 1~2 分钟）';
        if (tip) { tip.textContent = '正在下载视频…'; tip.style.color = ''; }
        try {
          const r = await service.adminFeedImport({ url, title });
          if (tip) { tip.textContent = '✅ 已导入：' + (r?.feed?.title || ''); tip.style.color = '#0e8f5f'; }
          ui.toast('导入成功', 'ok');
          if ($('#sh-import-url')) $('#sh-import-url').value = '';
          if ($('#sh-import-title')) $('#sh-import-title').value = '';
          await reload();
        } catch (err) {
          const msg = err.message || '导入失败';
          if (tip) { tip.textContent = '❌ ' + msg; tip.style.color = '#c0392b'; }
          ui.toast(msg, 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = '开始抓取';
        }
      });

      $('#sh-search')?.addEventListener('click', () => {
        state.q = ($('#sh-q')?.value || '').trim();
        reload();
      });
      $('#sh-q')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          state.q = ($('#sh-q')?.value || '').trim();
          reload();
        }
      });
      $('#sh-filter')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-type]');
        if (!b) return;
        state.type = b.dataset.type || '';
        root.querySelectorAll('#sh-filter .chip').forEach((c) => c.classList.toggle('active', c === b));
        reload();
      });

      $('#sh-list')?.addEventListener('click', async (e) => {
        const row = e.target.closest('[data-id]');
        if (!row) return;
        const id = row.dataset.id;
        const item = state.list.find((x) => x.id === id);
        if (!item) return;

        if (e.target.closest('[data-takedown]')) {
          const ok = await ui.confirmDialog({
            title: '下架这条内容',
            message: `「${item.title}」下架后前台列表与详情都不再出现，可以随时恢复。`,
            okText: '确认下架',
            danger: true,
          });
          if (!ok) return;
          try {
            await service.adminFeedTakedown(id);
            item.status = 'removed';
            rerender();
            ui.toast('已下架', 'ok');
          } catch (err) {
            ui.toast(err.message || '下架失败', 'err');
          }
          return;
        }

        if (e.target.closest('[data-restore]')) {
          try {
            await service.adminFeedRestore(id);
            item.status = 'published';
            rerender();
            ui.toast('已恢复上架', 'ok');
          } catch (err) {
            ui.toast(err.message || '操作失败', 'err');
          }
        }
      });

      /* ---------------- 批量下载 ---------------- */
      const dlBtn = $('#sh-dl');
      const pickAll = $('#sh-pick-all');
      const dlTip = $('#sh-dl-tip');
      const picks = () => [...root.querySelectorAll('[data-pick]:checked')].map((el) => el.dataset.pick);
      const refreshDl = () => {
        if (!dlBtn) return;
        const n = picks().length;
        dlBtn.disabled = n === 0;
        dlBtn.textContent = `⬇ 批量下载（已选 ${n}）`;
      };

      root.addEventListener('change', (e) => {
        if (e.target.closest('[data-pick]')) refreshDl();
      });

      pickAll?.addEventListener('click', () => {
        const boxes = [...root.querySelectorAll('[data-pick]')];
        const allOn = boxes.length > 0 && boxes.every((b) => b.checked);
        boxes.forEach((b) => { b.checked = !allOn; });
        pickAll.textContent = allOn ? '全选本页' : '取消全选';
        refreshDl();
      });

      dlBtn?.addEventListener('click', async () => {
        const ids = picks();
        if (!ids.length) return;
        if (ids.length > 50) { ui.toast('一次最多 50 条，请分批下载', 'err'); return; }

        dlBtn.disabled = true;
        const old = dlBtn.textContent;
        dlBtn.textContent = `打包中…（${ids.length} 条）`;
        if (dlTip) dlTip.textContent = '视频较大时需要等一会儿，别关页面';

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
          if (dlTip) {
            dlTip.textContent = `已打包 ${ids.length - skipped} 条（${(blob.size / 1048576).toFixed(1)}MB）`
              + (skipped ? `，${skipped} 条无视频文件已跳过` : '');
          }
        } catch (err) {
          ui.toast((err && err.message) || '批量下载失败', 'err');
          if (dlTip) dlTip.textContent = '';
        } finally {
          dlBtn.textContent = old || '⬇ 批量下载';
          refreshDl();
        }
      });
    },
  };
}

export default { renderAdminShorts };
