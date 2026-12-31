/**
 * 小鱼来了 — 杭州「AI+X」场景供需对接
 *
 * 路由：#/hangzhou
 * 入口：需求广场（#/latest）顶部区块
 *
 * 两个清单：
 *   场景需求清单（10 条）—— 谁需要什么，能怎么合作
 *   场景能力清单（20 家）—— 谁能提供什么，怎么合作
 *
 * 核心能力是「供需匹配」：点开一条需求，自动列出能接的企业；
 * 点开一家企业，自动列出它可能能接的需求。
 */

import { service, isLoggedIn, api } from './api.js';
import * as ui from './ui.js';

const CAT_ICON = {
  gov: '🏛',
  industry: '🏭',
  culture: '🎭',
  edu: '🎓',
  health: '🏥',
  biz: '💼',
  finance: '💰',
  consume: '🛍',
  agri: '🌾',
  other: '📌',
};

export async function renderHangzhou(ctx, query = {}) {
  const [metaRes, needRes, capRes, baiduRes, recentRes] = await Promise.all([
    service.hangzhouMeta().catch(() => null),
    service.hangzhouNeeds().catch(() => ({ items: [] })),
    service.hangzhouCaps().catch(() => ({ items: [] })),
    service.hangzhouBaiduScenes().catch(() => ({ items: [] })),
    service.hangzhouScenesRecent({ days: 10 }).catch(() => ({ items: [] })),
  ]);

  const meta = metaRes || { categories: [], contact: { phones: [] }, stats: {} };
  const needs = needRes.items || [];
  const caps = capRes.items || [];
  const baidu = baiduRes.items || [];
  const baiduCapturedAt = baiduRes.capturedAt || '';
  const baiduSourceName = '采集渠道项目广场';
  const baiduSourceUrl = baiduRes.sourceUrl || '';
  const baiduAgeDays = baiduRes.ageDays;
  const baiduStale = !!baiduRes.stale;
  const baiduRefreshLabel = baiduRes.refreshLabel || '每周一、周三、周五';
  const recentItems = (recentRes && recentRes.items) || [];
  const recentHref = (it) => {
    if (it.kind === 'baidu') return `#/hangzhou?tab=baidu&open=${encodeURIComponent(it.id)}`;
    if (it.kind === 'cap') return `#/hangzhou?tab=hangzhou&hzsub=caps&open=${encodeURIComponent(it.id)}`;
    return `#/hangzhou?tab=hangzhou&hzsub=needs&open=${encodeURIComponent(it.id)}`;
  };
  const recentHtml = `<div class="hz-recent" id="hz-recent">
      <div class="hz-recent-bar">
        <span class="hz-recent-ico">🗓</span>
        <span class="hz-recent-t">近 10 天项目内容</span>
        <span class="hz-recent-c">${recentItems.length} 条</span>
      </div>
      <div class="hz-recent-drop" id="hz-recent-drop">
        ${recentItems.length ? recentItems.map((it) => `<a class="hz-recent-item" href="${recentHref(it)}">
          <span class="hz-recent-date">${ui.esc(String(it.date || '').slice(5, 10))}</span>
          <span class="hz-recent-body">
            <span class="hz-recent-title">${ui.esc(it.title || '')}</span>
            <span class="hz-recent-meta"><i class="hz-recent-src">${it.source === 'baidu' ? '百度场景' : '杭州场景'}</i>${ui.esc(it.typeName || '')}${it.status ? ' · ' + ui.esc(it.status) : ''}${it.deadline ? ' · 截止 ' + ui.esc(String(it.deadline).slice(5, 16)) : ''}</span>
          </span>
        </a>`).join('') : '<div class="hz-recent-empty">近 10 天暂无新项目，可切换下方百度场景 / 杭州场景查看全部</div>'}
      </div>
    </div>`;
  const cats = meta.categories || [];
  const stats = meta.stats || {};

  // 场景分为两大块：百度场景 / 杭州场景（杭州场景内部再分 场景需求 / 能力供给）
  let scene = query.tab === 'baidu' ? 'baidu' : 'hangzhou';
  if (query.tab === 'caps') query = { ...query, hzsub: 'caps' };
  let activeTab = query.hzsub === 'caps' ? 'caps' : 'needs';
  let activeCat = '';
  let keyword = '';

  const catChips = [
    `<a class="hz-chip active" data-cat="">全部 ${caps.length}</a>`,
    ...cats.map((c) => {
      const n = (stats.byCategory || {})[c.id] || 0;
      if (!n) return '';
      return `<a class="hz-chip" data-cat="${ui.esc(c.id)}">${CAT_ICON[c.id] || '📌'} ${ui.esc(c.name)} ${n}</a>`;
    }),
  ].join('');

  const html = `
  <style>
    .hz-card-acts{display:inline-flex;align-items:center;gap:8px;flex:none}
    .hz-share-mini{border:1px solid var(--line,#e2e8f0);background:#fff;color:#334155;border-radius:999px;padding:4px 10px;font-size:12px;line-height:1.2;cursor:pointer;white-space:nowrap}
    .hz-share-mini:active{background:#f1f5f9}
  </style>
  <div class="page hz-page">
    <div class="hz-hero">
      <div class="hz-hero-badge">🤖 场景供需 · 机会对接</div>
      <div class="hz-hero-badge" style="margin-left:6px">🏅 小鱼来了 · 百度渠道服务商</div>
      <h1 class="hz-hero-t">场景机会，直接对上</h1>
      <div class="hz-hero-d">
        两大类场景：<b>百度场景</b>（采集渠道项目广场的公开询价 / 垂直招募任务）与
        <b>杭州场景</b>（杭州「AI+X」首批场景需求 + 企业能力）。
      </div>
      <button class="hz-share-btn" id="hz-share-btn" type="button">📤 分享场景广场（文字 + 小程序）</button>
      <div class="hz-scene-switch" id="hz-scene-switch">
        <a class="hz-scene-btn ${scene === 'baidu' ? 'active' : ''}" data-scene="baidu">
          <span class="hz-scene-name">🌐 百度场景</span>
          <i>${baidu.length} 条任务</i>
        </a>
        <a class="hz-scene-btn ${scene === 'hangzhou' ? 'active' : ''}" data-scene="hangzhou">
          <span class="hz-scene-name">🏙 杭州场景</span>
          <i>${needs.length} 条需求 · ${caps.length} 家企业</i>
        </a>
      </div>
    </div>

    ${recentHtml}

    <div id="hz-hz-sub" class="hz-sub ${scene === 'hangzhou' ? '' : 'hide'}">
      <div class="hz-tabs">
        <a class="hz-tab ${activeTab === 'needs' ? 'active' : ''}" data-tab="needs">📋 场景需求 <i>${needs.length}</i></a>
        <a class="hz-tab ${activeTab === 'caps' ? 'active' : ''}" data-tab="caps">🏢 能力供给 <i>${caps.length}</i></a>
      </div>
      <div class="hz-chips" id="hz-cats" style="display:none">${catChips}</div>
    </div>

    <div class="hz-filters">
      <input class="input hz-search" id="hz-q" placeholder="搜场景 / 企业 / 技术关键词" autocomplete="off">
    </div>

    <div class="hz-count" id="hz-count"></div>
    <div id="hz-list" class="hz-list"></div>

    <div class="hz-foot">
      <span id="hz-foot-hz" class="${scene === 'hangzhou' ? '' : 'hide'}">数据来自杭州市 AI+X 首批场景供需清单（官方征集），点开任意一条可查看详情、匹配对方、提交对接意向。</span>
<span id="hz-foot-bd" class="${scene === 'baidu' ? '' : 'hide'}" style="font-size:11.5px">🌐 百度场景为「采集渠道项目广场」公开任务快照（${ui.esc(baiduCapturedAt)} 抓取${baiduAgeDays !== null && baiduAgeDays !== undefined ? `，${baiduAgeDays} 天前` : ''}，${ui.esc(baiduRefreshLabel)}更新${baiduStale ? ' ⚠️ 已过更新日，正在更新中' : ''}），仅供参考，请以原页面为准。来源：${ui.esc(baiduSourceUrl)}</span>
    </div>
  </div>`;

  return {
    title: '场景广场交易',
    content: html,
    showBack: true,
    async mount(root) {
      /* 分享场景广场（文字 + 小程序） */
      root.querySelector('#hz-share-btn')?.addEventListener('click', async () => {
        try {
          const m = await import('./share.js');
          await m.openQuickShare({
            title: '场景供需 · 场景机会直接对上｜小鱼来了',
            desc: '百度场景公开询价 / 垂直招募任务 + 杭州 AI+X 场景需求与企业能力，直接对接。',
            url: `${location.origin}/#/hangzhou`,
            tag: '场景广场',
          });
        } catch (err) {
          ui.toast(err.message || '分享失败', 'err');
        }
      });
      window.__bdScenes = baidu;
      const listEl = root.querySelector('#hz-list');
      const countEl = root.querySelector('#hz-count');
      const catsEl = root.querySelector('#hz-cats');
      const subEl = root.querySelector('#hz-hz-sub');
      const qEl = root.querySelector('#hz-q');
      const footHz = root.querySelector('#hz-foot-hz');
      const footBd = root.querySelector('#hz-foot-bd');

      const matches = (text, kw) => !kw || String(text || '').toLowerCase().includes(kw);

      const renderNeeds = () => {
        const kw = keyword.trim().toLowerCase();
        const list = needs.filter(
          (n) => matches(`${n.org} ${n.scene} ${n.summary}`, kw),
        );
        countEl.textContent = `共 ${list.length} 条杭州场景需求`;
        listEl.innerHTML = list.length
          ? list
              .map(
                (n) => `<div class="hz-card" data-kind="need" data-id="${ui.esc(n.id)}">
                  <div class="hz-card-top">
                    <span class="hz-seq">${n.seq}</span>
                    <span class="hz-card-title">${ui.esc(n.scene)}</span>
                  </div>
                  <div class="hz-card-org">${ui.esc(n.org)}</div>
                  <div class="hz-card-sum">${ui.esc(n.summary)}</div>
                  <div class="hz-card-meta">
                    <span class="hz-mode">🤝 ${ui.esc(n.mode || '合作模式待沟通')}</span>
                    <span class="hz-card-acts">
                      <button class="hz-share-mini" data-share-item="need" data-share-id="${ui.esc(n.id)}" type="button">📤 分享</button>
                      <span class="hz-more">查看详情与匹配 ›</span>
                    </span>
                  </div>
                </div>`,
              )
              .join('')
          : ui.emptyState('🔍', '没有匹配的需求', '换个关键词试试');
      };

      const renderCaps = () => {
        const kw = keyword.trim().toLowerCase();
        const list = caps.filter((c) => {
          if (activeCat && c.category !== activeCat) return false;
          return matches(`${c.company} ${c.project} ${c.categoryRaw} ${c.summary}`, kw);
        });
        countEl.textContent = `共 ${list.length} 家杭州企业能力`;
        listEl.innerHTML = list.length
          ? list
              .map(
                (c) => `<div class="hz-card" data-kind="cap" data-id="${ui.esc(c.id)}">
                  <div class="hz-card-top">
                    <span class="hz-seq">${c.seq}</span>
                    <span class="hz-card-title">${ui.esc(c.project)}</span>
                  </div>
                  <div class="hz-card-org">${ui.esc(c.company)}</div>
                  <div class="hz-card-tags">
                    <span class="hz-tag">${CAT_ICON[c.category] || '📌'} ${ui.esc(c.categoryName)}</span>
                    ${c.categoryRaw ? `<span class="hz-tag dim">${ui.esc(c.categoryRaw)}</span>` : ''}
                  </div>
                  <div class="hz-card-sum">${ui.esc(c.summary)}</div>
                  <div class="hz-card-meta">
                    <span class="hz-mode">🤝 ${ui.esc((c.mode || '').slice(0, 40))}</span>
                    <span class="hz-card-acts">
                      <button class="hz-share-mini" data-share-item="cap" data-share-id="${ui.esc(c.id)}" type="button">📤 分享</button>
                      <span class="hz-more">查看详情与匹配 ›</span>
                    </span>
                  </div>
                </div>`,
              )
              .join('')
          : ui.emptyState('🔍', '没有匹配的企业', '换个分类或关键词试试');
      };

      const fmtMoney = (n) => '¥' + Number(n || 0).toLocaleString('zh-CN');
      const renderBaidu = () => {
        const kw = keyword.trim().toLowerCase();
        const list = baidu.filter((b) => matches(`${b.title} ${b.kindName} ${b.status} ${b.scope || ''} ${b.id} ${b.summary || ''}`, kw));
        countEl.textContent = `共 ${list.length} 条百度场景任务`;
        listEl.innerHTML = list.length
          ? list
              .map((b) => {
                const isInq = b.kind === 'inquiry';
                const fileN = (b.files || []).length;
                return `<div class="hz-card bd-card" data-kind="baidu" data-id="${ui.esc(b.id)}" role="button" tabindex="0">
                  <div class="hz-card-top">
                    <span class="hz-seq">${isInq ? '询' : '招'}</span>
                    <span class="hz-card-title">${ui.esc(b.title)}</span>
                  </div>
                  <div class="hz-card-org">${ui.esc(b.kindName)} · ID ${ui.esc(b.id)} · ${ui.esc(baiduSourceName)}</div>
                  <div class="hz-card-tags">
                    ${
                      isInq
                        ? `<span class="hz-tag">🗓 执行周期 ${ui.esc(b.expectBegin ? String(b.expectBegin).slice(0, 10) + ' ~ ' + String(b.expectEnd).slice(0, 10) : '—')}</span>
                           <span class="hz-tag">⏰ 报价截止 ${ui.esc(String(b.deadline || '—').slice(0, 16))}</span>`
                        : `<span class="hz-tag">⏰ 截止 ${ui.esc(String(b.deadline || '—').slice(0, 16))}</span>
                           <span class="hz-tag">🧾 招募 ${Number(b.recruitCount || 0)} · 已报名 ${Number(b.joined || 0)}</span>
                           <span class="hz-tag">${ui.esc(b.priceText || b.priceType || '')}</span>`
                    }
                    <span class="hz-tag dim">${ui.esc(b.status || '')}</span>
                    ${fileN ? `<span class="hz-tag">📎 ${fileN} 个附件</span>` : ''}
                  </div>
                  ${b.summary ? `<div class="hz-card-sum">${ui.esc(b.summary)}</div>` : ''}
                  <div class="hz-card-meta">
                    <span class="hz-mode">${isInq ? '📥 公开询价' : '🏷 渠道范围：' + ui.esc(b.scope || '—')}</span>
                    <span class="hz-card-acts">
                      <button class="hz-share-mini" data-share-item="baidu" data-share-id="${ui.esc(b.id)}" type="button">📤 分享</button>
                      <span class="hz-more">查看详情 ›</span>
                    </span>
                  </div>
                </div>`;
              })
              .join('')
          : ui.emptyState('🔍', '没有匹配的百度场景', '换个关键词试试');
      };

      const render = () => {
        if (scene === 'baidu') {
          countEl.style.display = '';
          catsEl.style.display = 'none';
          subEl.classList.add('hide');
          footHz.classList.add('hide');
          footBd.classList.remove('hide');
          if (qEl) qEl.placeholder = '搜百度场景任务：标题 / 状态 / ID';
          renderBaidu();
          return;
        }
        subEl.classList.remove('hide');
        footHz.classList.remove('hide');
        footBd.classList.add('hide');
        if (qEl) qEl.placeholder = '搜杭州场景 / 企业 / 技术关键词';
        if (activeTab === 'caps') renderCaps();
        else renderNeeds();
      };

      /* 两大块切换：百度场景 / 杭州场景 */
      root.querySelector('#hz-scene-switch')?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-scene]');
        if (!a) return;
        e.preventDefault();
        const next = a.getAttribute('data-scene') === 'baidu' ? 'baidu' : 'hangzhou';
        if (next === scene) return;
        scene = next;
        root.querySelectorAll('#hz-scene-switch [data-scene]').forEach((el) => el.classList.toggle('active', el === a));
        render();
      });

      /* 杭州场景内的两个子页签 */
      root.querySelector('.hz-tabs')?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-tab]');
        if (!a) return;
        activeTab = a.dataset.tab;
        [...root.querySelectorAll('.hz-tab')].forEach((el) => el.classList.toggle('active', el === a));
        catsEl.style.display = (scene === 'hangzhou' && activeTab === 'caps') ? '' : 'none';
        render();
      });

      catsEl?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-cat]');
        if (!a) return;
        activeCat = a.dataset.cat || '';
        [...catsEl.querySelectorAll('.hz-chip')].forEach((el) => el.classList.toggle('active', el === a));
        render();
      });

      qEl?.addEventListener(
        'input',
        ui.debounce((e) => {
          keyword = e.target.value || '';
          render();
        }, 200),
      );

      const shareFor = (kind, id) => {
        const origin = typeof location !== 'undefined' ? location.origin : '';
        if (kind === 'need') {
          const n = needs.find((x) => String(x.id) === String(id));
          if (!n) return null;
          return {
            title: n.scene || '场景需求',
            desc: [n.org, n.summary].filter(Boolean).join('｜'),
            url: `${origin}/#/hangzhou?tab=hangzhou&hzsub=needs&open=${encodeURIComponent(n.id)}`,
            tag: '场景需求',
          };
        }
        if (kind === 'cap') {
          const c = caps.find((x) => String(x.id) === String(id));
          if (!c) return null;
          return {
            title: `${c.company || ''} · ${c.project || ''}`,
            desc: [c.company, c.summary].filter(Boolean).join('｜'),
            url: `${origin}/#/hangzhou?tab=hangzhou&hzsub=caps&open=${encodeURIComponent(c.id)}`,
            tag: '能力供给',
          };
        }
        const b = baidu.find((x) => String(x.id) === String(id));
        if (!b) return null;
        const bits = [b.kindName, b.status, b.deadline ? '截止 ' + String(b.deadline).slice(0, 16) : '', b.priceText || ''].filter(Boolean).join(' · ');
        return {
          title: b.title || '百度场景任务',
          desc: [bits, b.summary || ''].filter(Boolean).join('\n'),
          url: `${origin}/#/hangzhou?tab=baidu&open=${encodeURIComponent(b.id)}`,
          tag: '百度场景',
        };
      };

      listEl.addEventListener('click', (e) => {
        const shareBtn = e.target.closest('[data-share-item]');
        if (shareBtn) {
          e.preventDefault();
          e.stopPropagation();
          const payload = shareFor(shareBtn.getAttribute('data-share-item'), shareBtn.getAttribute('data-share-id'));
          if (payload) shareSceneItem(payload);
          return;
        }
        const card = e.target.closest('.hz-card');
        if (!card) return;
        if (card.dataset.kind === 'need') openNeedDetail(card.dataset.id);
        else if (card.dataset.kind === 'cap') openCapDetail(card.dataset.id);
        else if (card.dataset.kind === 'baidu') openBaiduDetail(card.dataset.id);
      });

      // 初始：若为杭州场景的能力 tab，显示分类 chips
      if (scene === 'hangzhou' && activeTab === 'caps') catsEl.style.display = '';
      render();

      /* 深链：?open=<id> 自动打开对应场景详情（来自首页 / 横栏的「近 10 天项目内容」） */
      const openId = String(query.open || '');
      if (openId) {
        setTimeout(() => {
          if (scene === 'baidu') openBaiduDetail(openId);
          else if (activeTab === 'caps') openCapDetail(openId);
          else openNeedDetail(openId);
        }, 350);
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* 子项分享：场景广场里每个子项目（百度场景任务 / 杭州场景需求 / 能力供给）都能单独分享 */
/* ------------------------------------------------------------------ */
async function shareSceneItem(payload) {
  if (!payload) return;
  try {
    const m = await import('./share.js');
    await m.openQuickShare({
      title: payload.title || '小鱼来了 · 场景供需',
      desc: payload.desc || '',
      url: payload.url || (typeof location !== 'undefined' ? location.href : ''),
      tag: payload.tag || '场景广场',
      image: payload.image || '',
    });
  } catch (err) {
    ui.toast(err.message || '分享失败', 'err');
  }
}

/* ------------------------------------------------------------------ */
/* 百度场景详情（正文 + 结构化字段 + 附件）                                */
/* ------------------------------------------------------------------ */
function openBaiduDetail(id) {
  const b = (window.__bdScenes || []).find((x) => String(x.id) === String(id));
  if (!b) return ui.toast('该任务暂无详情', 'err');
  const isInq = b.kind === 'inquiry';
  const kv = (k, v) => (v ? `<div class="kv"><span class="k">${ui.esc(k)}</span><span class="v">${ui.esc(String(v))}</span></div>` : '');
  const extOf = (name) => {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  };
  const filesHtml = (b.files || []).length
    ? (b.files || [])
        .map((f) => {
          const ext = extOf(f.name);
          const canInline = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
          return `<div class="bd-file">
            <span class="bd-file-name">📎 ${ui.esc(f.name || '附件')}</span>
            <span class="bd-file-acts">
              <a class="bd-file-btn" href="javascript:void(0)" data-bd-prev="${ui.esc(f.url || '')}" data-bd-ext="${ui.esc(ext)}" data-bd-name="${ui.esc(f.name || '')}" data-bd-id="${ui.esc(f.fileId || '')}">👁 预览</a>
              ${canInline ? '' : ''}
              <a class="bd-file-btn" href="${ui.esc(f.url || '#')}" target="_blank" rel="noopener" download>⬇ 下载</a>
            </span>
          </div>`;
        })
        .join('')
    : '<div class="dim" style="font-size:12.5px">该项目没有附件</div>';
  const subsHtml = (b.subs || []).length
    ? `<div class="hz-sec"><div class="hz-sec-t">细分维度</div>${b.subs
        .map(
          (x) =>
            `<div class="kv"><span class="k">${ui.esc(x.dimension || '—')}</span><span class="v">${ui.esc(String(x.quantity || '') + ' ' + String(x.unit || ''))}${x.deviceReq === '1' ? ' · 涉及设备' : ''}${x.needSample === '1' ? ' · 需要样例' : ''}</span></div>`,
        )
        .join('')}</div>`
    : '';
  const content = `
    <div class="hz-detail bd-detail">
      <div class="hz-detail-scene">${ui.esc(b.title || '')}</div>
      <div class="hz-detail-org">${ui.esc(b.kindName || '')} · ID ${ui.esc(b.id)}</div>
      <div class="hz-card-tags mt8">
        <span class="hz-tag">${ui.esc(b.status || '')}</span>
        ${b.deadline ? `<span class="hz-tag">⏰ ${isInq ? '报价截止' : '截止'} ${ui.esc(String(b.deadline).slice(0, 16))}</span>` : ''}
        ${b.priceText ? `<span class="hz-tag">💰 ${ui.esc(b.priceText)}</span>` : ''}
      </div>
      ${b.detail ? `<div class="hz-sec"><div class="hz-sec-t">项目要求</div><div class="hz-pre" style="white-space:pre-wrap">${ui.esc(b.detail)}</div></div>` : ''}
      ${subsHtml}
      <div class="hz-sec">
        <div class="hz-sec-t">需求附件（${(b.files || []).length}）· 可直接预览</div>
        ${filesHtml}
        <div class="tiny dim mt8">PDF / 图片 点击「预览」直接内嵌打开；Word / Excel 走站内文档预览（需登录）；所有附件均已同步转存至小鱼来了</div>
      </div>
      <div class="hz-sec">
        <div class="hz-sec-t">基本信息</div>
        ${kv('项目 ID', b.id)}
        ${isInq ? kv('预计执行周期', (b.expectBegin || '').slice(0, 10) + ' ~ ' + (b.expectEnd || '').slice(0, 10)) : kv('招募渠道数', b.recruitCount)}
        ${isInq ? kv('是否需要样例', b.needSample ? '需要' : '不需要') : kv('项目总量', (b.totalCollectNum || '') + ' ' + (b.dimension || ''))}
        ${b.updateTime ? kv('更新时间', b.updateTime) : ''}
      </div>
      <button class="btn btn-primary btn-block mt12" id="bd-quote-btn" type="button" style="font-size:15px">💰 填写报价 · 最大可完成数量 / 单位报价</button>
      <div class="tiny dim center mt6">在小鱼来了直接填写报价单（含优势说明与样例上传），管理员审核后给出审核结果</div>
      <button class="btn btn-outline btn-block mt8" id="bd-my-quotes" type="button">📋 查看我的报价记录</button>
      <button class="btn btn-outline btn-block mt8" id="bd-share-btn" type="button">📤 分享这个项目</button>
    </div>`;
  ui.openSheet({
    title: isInq ? '百度询价任务详情' : '百度垂类招募任务详情',
    content,
    className: 'sheet-lg',
    onMount(sheet, close) {
      sheet.querySelector('#bd-quote-btn')?.addEventListener('click', () => {
        close && close();
        openBaiduQuoteForm(b);
      });
      sheet.querySelector('#bd-my-quotes')?.addEventListener('click', () => {
        close && close();
        openMyBaiduQuotes(b);
      });
      sheet.querySelector('#bd-share-btn')?.addEventListener('click', () => {
        const bits = [b.kindName, b.status, b.deadline ? '截止 ' + String(b.deadline).slice(0, 16) : '', b.priceText || ''].filter(Boolean).join(' · ');
        shareSceneItem({
          title: b.title || '百度场景任务',
          desc: [bits, b.summary || ''].filter(Boolean).join('\n'),
          url: `${location.origin}/#/hangzhou?tab=baidu&open=${encodeURIComponent(b.id)}`,
          tag: '百度场景',
        });
      });
      sheet.querySelectorAll('[data-bd-prev]').forEach((a) => {
        a.addEventListener('click', async (e) => {
          e.preventDefault();
          const url = a.getAttribute('data-bd-prev');
          const ext = (a.getAttribute('data-bd-ext') || '').toLowerCase();
          const name = a.getAttribute('data-bd-name') || '附件';
          const fid = a.getAttribute('data-bd-id') || '';
          await openBdPreview(url, ext, name, fid);
        });
      });
    },
  });
}

/* 百度附件内嵌预览：PDF/图片 iframe；Office 文档走 /api/preview 逐页图 */
async function openBdPreview(url, ext, name, fid) {
  if (!url) return ui.toast('该附件没有可用链接', 'err');
  if (['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
    ui.openSheet({
      title: '📎 ' + String(name).slice(0, 40),
      className: 'sheet-lg',
      content: `<div class="bd-preview-wrap">${
        ext === 'pdf'
          ? `<iframe class="bd-pdf" src="${ui.esc(url)}" title="${ui.esc(name)}"></iframe>`
          : `<img class="bd-img" src="${ui.esc(url)}" alt="${ui.esc(name)}">`
      }<div class="tiny dim center mt8"><a href="${ui.esc(url)}" target="_blank" rel="noopener">在新窗口打开 ↗</a> · <a href="${ui.esc(url)}" download>下载</a></div></div>`,
    });
    return;
  }
  if (ext === 'zip' || ext === 'rar' || ext === '7z') {
    ui.toast('压缩包请下载后查看', 'ok');
    window.open(url, '_blank');
    return;
  }
  // Office 文档 / 其它：走站内文档预览（需登录）
  if (!isLoggedIn()) {
    ui.toast('文档预览需登录，也可直接下载', 'err');
    window.open(url, '_blank');
    return;
  }
  try {
    ui.showLoading('正在准备预览…');
    const r = await service.docPreview(fid);
    ui.hideLoading();
    if (!r || !r.ok || !r.pages) {
      ui.toast((r && r.note) || '该文件暂不支持在线预览，可下载查看', 'err');
      window.open(url, '_blank');
      return;
    }
    const total = r.pages;
    let cur = 1;
    ui.openSheet({
      title: '📎 ' + String(name).slice(0, 40),
      className: 'sheet-lg',
      content: `<div class="bd-preview-wrap">
        <img id="bd-doc-img" class="bd-doc" alt="第 1 页" src="${service.previewPageUrl(fid, 1)}">
        <div class="row between mt8" style="align-items:center">
          <button class="btn btn-sm" id="bd-doc-prev" type="button">‹ 上一页</button>
          <span class="tiny dim" id="bd-doc-page">1 / ${total}</span>
          <button class="btn btn-sm" id="bd-doc-next" type="button">下一页 ›</button>
        </div>
        <div class="tiny dim center mt6"><a href="${ui.esc(url)}" target="_blank" rel="noopener">下载原文件</a></div>
      </div>`,
      onMount(sheet) {
        const img = sheet.querySelector('#bd-doc-img');
        const pg = sheet.querySelector('#bd-doc-page');
        const show = (n) => { cur = Math.max(1, Math.min(total, n)); img.src = service.previewPageUrl(fid, cur); if (pg) pg.textContent = `${cur} / ${total}`; };
        sheet.querySelector('#bd-doc-prev')?.addEventListener('click', () => show(cur - 1));
        sheet.querySelector('#bd-doc-next')?.addEventListener('click', () => show(cur + 1));
      },
    });
  } catch (err) {
    try { ui.hideLoading(); } catch {}
    ui.toast(err.message || '预览失败，可下载查看', 'err');
  }
}

/* ------------------------------------------------------------------ */
/* 百度场景 · 报价表单（2026-12-28）：子询价维度 / 最大可完成 / 单位报价 / 优势说明 / 样例上传 */
/* ------------------------------------------------------------------ */
function openBaiduQuoteForm(b) {
  if (!isLoggedIn()) { ui.toast('请先登录后再报价', 'err'); return; }
  const subs = (b.subs && b.subs.length)
    ? b.subs
    : [{ dimension: b.dimension || '整包', quantity: b.totalCollectNum || '', unit: b.dimension || '', deviceReq: '0', needSample: '0' }];
  const rowsHtml = subs
    .map((x, idx) => {
      const qty = String(x.quantity || '') + ' ' + String(x.unit || '');
      const dev = String(x.deviceReq) === '1' ? '有' : '无';
      return `<tr data-bd-sub="${idx}">
        <td class="bdq-dim">${ui.esc(x.dimension || '—')}<small>${ui.esc(qty)}</small></td>
        <td class="bdq-qty">${ui.esc(qty)}</td>
        <td class="bdq-dev">${dev}</td>
        <td><input class="input bdq-max" inputmode="decimal" placeholder="最大可完成数量" data-dim="${idx}"></td>
        <td><input class="input bdq-price" inputmode="decimal" placeholder="元/${ui.esc(x.unit || '单位')}" data-dim="${idx}"></td>
        <td class="bdq-status" data-dim="${idx}">待审核</td>
      </tr>`;
    })
    .join('');
  const content = `
    <div class="bdq-wrap">
      <div class="bdq-title">${ui.esc(b.title || '')}</div>
      <div class="bdq-sub">${ui.esc(b.kindName || '询价任务')} · ID ${ui.esc(b.id)}${b.deadline ? ' · 截止 ' + ui.esc(String(b.deadline).slice(0, 16)) : ''}</div>
      <div class="bdq-note">【字段说明】<br>（1）根据您当前资源情况，填写<strong>最大可完成数量</strong>（注意单位要与需求保持一致）；<br>（2）请填写<strong>单个需求数量的报价</strong>，其中如果涉及到自行采购设备，请把设备价格平摊至报价中；<br>（3）您可以只针对 1 个或者某几个子询价进行报价。</div>
      <div class="bdq-sec">细分维度</div>
      <div class="bdq-table-wrap">
        <table class="bdq-table">
          <thead><tr><th>子询价维度</th><th>需求数量</th><th>是否涉及设备</th><th>最大可完成</th><th>单位报价金额（元）</th><th>审核结果</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="bdq-sec">优势说明</div>
      <textarea class="input bdq-adv" rows="4" maxlength="2000" placeholder="您可以填写您的过往项目经历，证明您有此资源采集能力"></textarea>
      <div class="bdq-sec">本次报价样例</div>
      <div class="bdq-upload">
        <input type="file" id="bdq-file" accept=".zip,.rar" style="display:none">
        <button class="btn btn-sm btn-outline" type="button" id="bdq-file-btn">＋ 点击上传</button>
        <span class="bdq-file-tip">样例请压缩为 rar/zip 格式，不加密</span>
      </div>
      <div class="bdq-file-list" id="bdq-file-list"></div>
      <button class="btn btn-primary btn-block mt12" id="bdq-submit" type="button">提交报价</button>
      <div class="tiny dim center mt6">提交后进入「待审核」，管理员审核后这里会显示审核结果（通过 / 未通过）</div>
    </div>`;
  ui.openSheet({
    title: '💰 百度场景 · 填写报价',
    content,
    className: 'sheet-lg',
    onMount(sheet, close) {
      const files = [];
      const renderFiles = () => {
        const box = sheet.querySelector('#bdq-file-list');
        if (!box) return;
        box.innerHTML = files.length
          ? files.map((f, i) => `<div class="bdq-file"><span>📎 ${ui.esc(f.name)}</span><button type="button" class="bdq-file-x" data-i="${i}">✕</button></div>`).join('')
          : '';
        box.querySelectorAll('.bdq-file-x').forEach((btn) => btn.addEventListener('click', () => { files.splice(Number(btn.dataset.i), 1); renderFiles(); }));
      };
      const fileInput = sheet.querySelector('#bdq-file');
      sheet.querySelector('#bdq-file-btn')?.addEventListener('click', () => fileInput?.click());
      fileInput?.addEventListener('change', async () => {
        for (const f of Array.from(fileInput.files || [])) {
          if (!/\.(zip|rar)$/i.test(f.name)) { ui.toast('样例请压缩为 rar/zip 格式', 'err'); continue; }
          if (f.size > 100 * 1024 * 1024) { ui.toast('样例文件请不要超过 100MB', 'err'); continue; }
          try {
            ui.showLoading('上传样例中…');
            const r = await api.uploadFile(f);
            ui.hideLoading();
            const rec = ((r && r.files) || [])[0] || {};
            files.push({ id: rec.id || '', url: rec.url || '', name: rec.name || f.name, size: f.size });
            renderFiles();
            ui.toast('样例已上传', 'ok');
          } catch (e) { ui.hideLoading(); ui.toast(e.message || '上传失败', 'err'); }
        }
        fileInput.value = '';
      });
      sheet.querySelector('#bdq-submit')?.addEventListener('click', async () => {
        const dims = subs.map((x, idx) => {
          const mx = sheet.querySelector(`.bdq-max[data-dim="${idx}"]`)?.value?.trim() || '';
          const pr = sheet.querySelector(`.bdq-price[data-dim="${idx}"]`)?.value?.trim() || '';
          return { dimension: x.dimension || '', quantity: String(x.quantity || ''), unit: String(x.unit || ''), deviceReq: String(x.deviceReq || '0'), maxComplete: mx, unitPrice: pr, status: 'pending' };
        });
        if (!dims.some((d) => d.maxComplete || d.unitPrice)) return ui.toast('请至少填写一个子询价维度的最大可完成数量与单位报价', 'err');
        const advantage = sheet.querySelector('.bdq-adv')?.value?.trim() || '';
        const btn = sheet.querySelector('#bdq-submit');
        btn.disabled = true; btn.textContent = '提交中…';
        try {
          await service.hangzhouBaiduQuote({ inquiryId: b.id, inquiryTitle: b.title || '', dims, advantage, sampleFiles: files });
          ui.toast('报价已提交，等待管理员审核', 'ok');
          close && close();
        } catch (e) { btn.disabled = false; btn.textContent = '提交报价'; ui.toast(e.message || '提交失败', 'err'); }
      });
    },
  });
}

async function openMyBaiduQuotes(b) {
  if (!isLoggedIn()) { ui.toast('请先登录', 'err'); return; }
  let items = [];
  try { const r = await service.hangzhouMyBaiduQuotes(); items = r?.items || []; } catch (e) { ui.toast(e.message || '加载失败', 'err'); return; }
  const list = items.filter((q) => !b || String(q.inquiryId) === String(b.id));
  const stCls = { pending: 'warn', approved: 'ok', rejected: 'bad' };
  const html = list.length
    ? list.map((q) => `<div class="bdq-item"><div class="bdq-item-h"><b>${ui.esc(q.inquiryTitle || '询价任务 ' + q.inquiryId)}</b><span class="badge ${stCls[q.status] || 'gray'}">${ui.esc(q.statusText || '待审核')}</span></div><div class="bdq-item-m">ID ${ui.esc(q.inquiryId)} · ${ui.esc(String(q.createdAt || '').slice(0, 16).replace('T', ' '))}${q.reason ? ' · 审核意见：' + ui.esc(q.reason) : ''}</div>${(q.dims || []).map((d) => `<div class="bdq-item-d">${ui.esc(d.dimension || '')}：最大可完成 ${ui.esc(d.maxComplete || '—')}，单位报价 ${ui.esc(d.unitPrice || '—')} 元 <span class="bdq-item-st">${ui.esc(d.statusText || '待审核')}</span></div>`).join('')}${q.advantage ? `<div class="bdq-item-a">优势说明：${ui.esc(q.advantage.slice(0, 120))}</div>` : ''}</div>`).join('')
    : '<div class="empty">还没有报价记录</div>';
  ui.openSheet({ title: '📋 我的报价记录', content: `<div class="bdq-wrap">${html}</div>`, className: 'sheet-lg' });
}

/* ------------------------------------------------------------------ */
/* 需求详情 + 匹配能力方                                                */
/* ------------------------------------------------------------------ */
async function openNeedDetail(id) {
  ui.showLoading('加载中…');
  let need = null;
  let match = null;
  try {
    const [n, m] = await Promise.all([
      service.hangzhouNeed(id),
      service.hangzhouNeedMatch(id).catch(() => null),
    ]);
    need = n?.need || null;
    match = m;
  } finally {
    ui.hideLoading();
  }
  if (!need) return ui.toast('需求不存在', 'err');

  const content = `
    <div class="hz-detail">
      <div class="hz-detail-scene">${ui.esc(need.scene)}</div>
      <div class="hz-detail-org">${ui.esc(need.org)}</div>

      <div class="hz-sec">
        <div class="hz-sec-t">需求内容</div>
        <div class="hz-pre">${ui.esc(need.content || '（未填写详细内容）')}</div>
      </div>

      <div class="hz-sec">
        <div class="hz-sec-t">合作模式</div>
        <div class="hz-mode-big">${ui.esc(need.mode || '待沟通')}</div>
      </div>

      ${
        match && match.items.length
          ? `<div class="hz-sec">
              <div class="hz-sec-t">可对接的能力方 <span class="dim">(${match.total} 家匹配)</span></div>
              ${match.items
                .map(
                  (c) => `<div class="hz-match" data-capid="${ui.esc(c.id)}">
                    <div class="hz-match-head">
                      <b>${ui.esc(c.company)}</b>
                      <span class="hz-match-score">匹配 ${c.score}</span>
                    </div>
                    <div class="hz-match-proj">${ui.esc(c.project)}</div>
                    <div class="hz-match-reason">✓ ${ui.esc((c.reasons || [])[0] || '')}</div>
                  </div>`,
                )
                .join('')}
            </div>`
          : `<div class="hz-sec">
              <div class="hz-sec-t">可对接的能力方</div>
              <div class="dim" style="font-size:12.5px;line-height:1.7">暂未在首批能力清单里匹配到对应企业，</div>
            </div>`
      }

      <button class="btn btn-primary btn-block mt12" id="hz-intent-btn">提交对接意向</button>
      <button class="btn btn-outline btn-block mt8" id="hz-share-need-btn" type="button">📤 分享这条场景需求</button>
      <div class="tiny dim center mt8">提交后平台会联系你核对需求，并按官方渠道推进对接</div>
    </div>`;

  ui.openSheet({
    title: '场景需求详情',
    content,
    className: 'sheet-lg',
    onMount(sheet, close) {
      sheet.querySelector('#hz-intent-btn')?.addEventListener('click', () => {
        close();
        openIntentForm({ kind: 'need', targetId: need.id, targetName: need.scene, org: need.org });
      });
      sheet.querySelector('#hz-share-need-btn')?.addEventListener('click', () => {
        shareSceneItem({
          title: need.scene || '场景需求',
          desc: [need.org, need.summary || (need.content || '').slice(0, 120)].filter(Boolean).join('｜'),
          url: `${location.origin}/#/hangzhou?tab=hangzhou&hzsub=needs&open=${encodeURIComponent(need.id)}`,
          tag: '场景需求',
        });
      });
      sheet.querySelectorAll('.hz-match').forEach((el) => {
        el.addEventListener('click', () => {
          close();
          openCapDetail(el.dataset.capid);
        });
      });
    },
  });
}

/* ------------------------------------------------------------------ */
/* 能力详情 + 匹配可对接需求                                            */
/* ------------------------------------------------------------------ */
async function openCapDetail(id) {
  ui.showLoading('加载中…');
  let cap = null;
  let match = null;
  try {
    const [c, m] = await Promise.all([
      service.hangzhouCap(id),
      service.hangzhouCapMatch(id).catch(() => null),
    ]);
    cap = c?.cap || null;
    match = m;
  } finally {
    ui.hideLoading();
  }
  if (!cap) return ui.toast('企业不存在', 'err');

  const content = `
    <div class="hz-detail">
      <div class="hz-detail-scene">${ui.esc(cap.company)}</div>
      <div class="hz-detail-org">${ui.esc(cap.project)}</div>
      <div class="hz-card-tags mt8">
        <span class="hz-tag">${CAT_ICON[cap.category] || '📌'} ${ui.esc(cap.categoryName)}</span>
        ${cap.categoryRaw ? `<span class="hz-tag dim">${ui.esc(cap.categoryRaw)}</span>` : ''}
      </div>

      <div class="hz-sec">
        <div class="hz-sec-t">可提供的能力</div>
        <div class="hz-pre">${ui.esc(cap.ability || '（未填写）')}</div>
      </div>

      <div class="hz-sec">
        <div class="hz-sec-t">合作模式</div>
        <div class="hz-mode-big">${ui.esc(cap.mode || '待沟通')}</div>
      </div>

      ${
        match && match.items.length
          ? `<div class="hz-sec">
              <div class="hz-sec-t">可能可对接的场景需求 <span class="dim">(${match.total} 条匹配)</span></div>
              ${match.items
                .map(
                  (n) => `<div class="hz-match" data-needid="${ui.esc(n.id)}">
                    <div class="hz-match-head">
                      <b>${ui.esc(n.scene)}</b>
                      <span class="hz-match-score">匹配 ${n.score}</span>
                    </div>
                    <div class="hz-match-proj">${ui.esc(n.org)}</div>
                    <div class="hz-match-reason">✓ ${ui.esc((n.reasons || [])[0] || '')}</div>
                  </div>`,
                )
                .join('')}
            </div>`
          : `<div class="hz-sec">
              <div class="hz-sec-t">可能可对接的场景需求</div>
              <div class="dim" style="font-size:12.5px;line-height:1.7">首批需求清单里暂未匹配到对口场景，可主动提交对接意向说明能力。</div>
            </div>`
      }

      <button class="btn btn-primary btn-block mt12" id="hz-intent-btn">联系这家企业 / 提交对接意向</button>
      <button class="btn btn-outline btn-block mt8" id="hz-share-cap-btn" type="button">📤 分享这家企业能力</button>
    </div>`;

  ui.openSheet({
    title: '企业能力详情',
    content,
    className: 'sheet-lg',
    onMount(sheet, close) {
      sheet.querySelector('#hz-intent-btn')?.addEventListener('click', () => {
        close();
        openIntentForm({ kind: 'cap', targetId: cap.id, targetName: cap.company, org: cap.company });
      });
      sheet.querySelector('#hz-share-cap-btn')?.addEventListener('click', () => {
        shareSceneItem({
          title: `${cap.company || ''} · ${cap.project || ''}`,
          desc: [cap.company, cap.summary || (cap.ability || '').slice(0, 120)].filter(Boolean).join('｜'),
          url: `${location.origin}/#/hangzhou?tab=hangzhou&hzsub=caps&open=${encodeURIComponent(cap.id)}`,
          tag: '能力供给',
        });
      });
      sheet.querySelectorAll('.hz-match').forEach((el) => {
        el.addEventListener('click', () => {
          close();
          openNeedDetail(el.dataset.needid);
        });
      });
    },
  });
}

/* ------------------------------------------------------------------ */
/* 对接意向表单                                                        */
/* ------------------------------------------------------------------ */
function openIntentForm({ kind, targetId, targetName, org }) {
  if (!isLoggedIn()) {
    ui.toast('请先登录后再提交对接', 'err');
    if (typeof location !== 'undefined') location.hash = '#/login';
    return;
  }

  const content = `
    <div class="hz-intent">
      <div class="hz-intent-target">
        <div class="hz-intent-kind">${kind === 'need' ? '对接需求' : '对接企业'}</div>
        <div class="hz-intent-name">${ui.esc(targetName)}</div>
        <div class="hz-intent-org">${ui.esc(org || '')}</div>
      </div>

      <div class="field mt12"><label>企业名称 <span class="req">*</span></label>
        <input class="input" id="hz-i-company" placeholder="营业执照上的全称"></div>
      <div class="field"><label>联系人 <span class="req">*</span></label>
        <input class="input" id="hz-i-name" placeholder="姓名"></div>
      <div class="field"><label>联系电话 <span class="req">*</span></label>
        <input class="input" id="hz-i-phone" placeholder="手机号"></div>
      <div class="field"><label>补充说明</label>
        <textarea class="textarea" id="hz-i-note" rows="3" maxlength="800" placeholder="说明你能提供的能力或需要的资源，便于匹配"></textarea></div>

      <button class="btn btn-primary btn-block" id="hz-i-submit">提交对接意向</button>
      <div class="tiny dim center mt8">平台不收取撮合费用</div>
    </div>`;

  ui.openSheet({
    title: '提交对接意向',
    content,
    onMount(sheet, close) {
      sheet.querySelector('#hz-i-submit')?.addEventListener('click', async (ev) => {
        const pick = (sel) => (sheet.querySelector(sel)?.value || '').trim();
        const body = {
          kind,
          targetId,
          companyName: pick('#hz-i-company'),
          contactName: pick('#hz-i-name'),
          contactPhone: pick('#hz-i-phone'),
          note: pick('#hz-i-note'),
        };
        if (!body.companyName) return ui.toast('请填写企业名称', 'err');
        if (!body.contactName) return ui.toast('请填写联系人', 'err');
        if (!/^1\d{10}$|^\+?\d{7,15}$/.test(body.contactPhone.replace(/\s/g, ''))) {
          return ui.toast('请填写正确的联系电话', 'err');
        }
        const btn = ev.currentTarget;
        btn.disabled = true;
        btn.textContent = '提交中…';
        try {
          await service.hangzhouIntent(body);
          close();
          ui.toast('已提交，平台会尽快联系你', 'ok');
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '提交对接意向';
          ui.toast(err.message || '提交失败', 'err');
        }
      });
    },
  });
}

export default { renderHangzhou };
