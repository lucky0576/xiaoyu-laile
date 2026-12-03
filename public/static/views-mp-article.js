/**
 * 小鱼来了 — 公众号文章（#/mp-article）
 *
 * 把平台当天已发布的全部信息，自动做成一篇公众号图文：
 * 头条 1 条展开 + 城市速览 + 阅读原文回站内。
 *
 * 生成是自动的，「发出去」要人点——这里是备稿页：
 * 复制正文去公众号编辑器粘贴，或在有 API 权限时走 draft/add。
 *
 * 入口：我的（#/me）与管理员后台（#/admin）
 */
import * as ui from './ui.js';
import { service, isLoggedIn } from './api.js';

function todayCN() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export async function renderMpArticle(ctx, query) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/mp-article');
    return { title: '公众号文章', content: '<div class="page"></div>' };
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(query?.date || '')) ? query.date : todayCN();

  const html = `<div class="page">
    <div class="card card-pad mb12">
      <div class="strong mb8">📰 公众号文章</div>
      <div class="small muted" style="line-height:1.8">
        把平台当天<b>已发布的全部信息</b>自动做成一篇公众号图文：
        头条 1 条展开 + 城市速览 + 阅读原文回站内。
        生成是全自动的。<b>管理员可以一键推到公众号草稿箱</b>，
        但「发表」永远要你到公众号后台点——订阅号一天只能群发一次，发出去收不回。
      </div>
      <div class="row gap8 mt12" style="align-items:center">
        <input class="mp-date" type="date" id="mp-date" value="${ui.esc(date)}">
        <button class="btn btn-outline" type="button" id="mp-load">查看这一天</button>
        <button class="btn btn-primary" type="button" id="mp-regen">🔄 重新生成</button>
      </div>
    </div>

    <div id="mp-body">
      <div class="card card-pad"><div class="small muted">加载中…</div></div>
    </div>
  </div>`;

  const load = async (d, force) => {
    const box = document.getElementById('mp-body');
    if (!box) return;
    box.innerHTML = '<div class="card card-pad"><div class="small muted">生成中，通常 3—10 秒…</div></div>';
    let art;
    try {
      art = await service.mpDaily({ date: d, force: force ? 1 : '' });
    } catch (e) {
      box.innerHTML = `<div class="card card-pad" style="color:#b91c1c">
        ⚠️ ${ui.esc(e?.message || '生成失败')}
      </div>`;
      return;
    }

    if (art.empty) {
      box.innerHTML = `<div class="card card-pad">
        <div class="strong mb8">${ui.esc(d)} 没有可发的信息</div>
        <div class="small muted">当天平台没有新发布的内容，自然不生成文章。</div>
      </div>`;
      return;
    }

    const s = art.stats || {};
    const topCities = Object.entries(s.byCity || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c, n]) => `${ui.esc(c)} ${n}`)
      .join('、');

    box.innerHTML = `
      <div class="card card-pad mb12">
        <div class="row gap8" style="align-items:center;flex-wrap:wrap">
          <span class="badge ok">${ui.esc(art.date)}</span>
          <span class="badge">${s.count || 0} 条</span>
          <span class="badge">${s.cities || 0} 个城市</span>
          ${art.cached ? '<span class="badge">来自缓存</span>' : '<span class="badge">刚生成</span>'}
        </div>
        <div class="mp-block">
          <div class="mp-label">标题（${(art.title || '').length} / 64 字）</div>
          <div class="mp-title">${ui.esc(art.title || '')}</div>
          <button class="btn btn-outline btn-sm" type="button" data-copy="title">📋 复制标题</button>
        </div>
        <div class="mp-block">
          <div class="mp-label">摘要（${(art.digest || '').length} / 120 字）</div>
          <div class="mp-digest">${ui.esc(art.digest || '')}</div>
          <button class="btn btn-outline btn-sm" type="button" data-copy="digest">📋 复制摘要</button>
        </div>
        <div class="mp-block">
          <div class="mp-label">城市分布</div>
          <div class="mp-digest">${topCities || '—'}</div>
        </div>
        <div class="mp-block">
          <div class="mp-label">阅读原文链接（微信正文里的链接不可点，只能用这个出口）</div>
          <input class="mp-date" id="mp-src-url" type="url" style="width:100%;box-sizing:border-box"
            placeholder="留空则用默认列表页"
            value="${ui.esc(art.content_source_url || '')}">
          <div class="tiny dim mt6" style="line-height:1.7">
            想让读者直接看某条公告，就把那条公告的地址填这里。
            正文里插入的站外链接会被微信去掉 href，只有这一处能点。
          </div>
          <div class="row gap8 mt8">
            <button class="btn btn-outline btn-sm" type="button" id="mp-src-reset">恢复默认</button>
          </div>
        </div>
        <button class="btn btn-primary btn-block mt12" type="button" id="mp-copy-all">
          📋 复制正文（去公众号编辑器粘贴）
        </button>
        <button class="btn btn-outline btn-block mt8" type="button" id="mp-push-draft">
          📤 推送到公众号草稿箱（管理员）
        </button>
        <div class="tiny dim mt8" style="line-height:1.7">
          推送后到公众号后台「草稿箱」检查排版、预览、点发表。
          封面会自动生成 900×383。
        </div>
      </div>

      <div class="card card-pad">
        <div class="strong mb8">正文预览</div>
        <div class="mp-preview">${art.html || ''}</div>
      </div>
    `;

    document.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        const which = b.dataset.copy;
        const text = which === 'title' ? art.title : art.digest;
        const ok = await ui.copyText(text || '');
        ui.toast(ok ? '已复制' : '复制失败，请手动选择', ok ? 'success' : '');
      });
    });
    /* 恢复默认阅读原文 */
    const srcReset = document.getElementById('mp-src-reset');
    if (srcReset) {
      srcReset.addEventListener('click', () => {
        const el = document.getElementById('mp-src-url');
        if (el) el.value = art.content_source_url || '';
        ui.toast('已恢复默认链接', 'success');
      });
    }

    const all = document.getElementById('mp-copy-all');
    if (all) {
      all.addEventListener('click', async () => {
        const ok = await ui.copyText(art.html || '');
        ui.toast(ok ? '正文已复制，去公众号粘贴即可' : '复制失败', ok ? 'success' : '');
      });
    }

    /* 推送到公众号草稿箱 */
    const pushBtn = document.getElementById('mp-push-draft');
    if (pushBtn) {
      pushBtn.addEventListener('click', async () => {
        const okGo = await ui.confirmDialog({
          title: '推送到公众号草稿箱',
          message: `会把「${art.title}」推到公众号草稿箱（不会直接群发，发表要你去后台点）。继续？`,
          okText: '推送',
        });
        if (!okGo) return;
        pushBtn.disabled = true;
        const origin = pushBtn.textContent;
        pushBtn.textContent = '推送中，通常 10—30 秒…';
        try {
          const srcInput = document.getElementById('mp-src-url');
          const srcUrl = (srcInput?.value || '').trim();
          const payload = { date: art.date, article: { ...art } };
          if (srcUrl) payload.article.content_source_url = srcUrl;
          const r = await service.mpPushDraft(payload);
          ui.toast('已进草稿箱，去公众号后台预览发表', 'success');
          pushBtn.textContent = '✅ 已在草稿箱';
        } catch (e) {
          ui.toast(e?.message || '推送失败', 'error');
          pushBtn.textContent = origin;
          pushBtn.disabled = false;
        }
      });
    }
  };

  setTimeout(() => {
    const input = document.getElementById('mp-date');
    document.getElementById('mp-load')?.addEventListener('click', () =>
      load(input?.value || todayCN(), false),
    );
    document.getElementById('mp-regen')?.addEventListener('click', () =>
      load(input?.value || todayCN(), true),
    );
    load(date, false);
  }, 0);

  return { title: '公众号文章', content: html, showBack: true };
}
