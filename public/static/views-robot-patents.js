/**
 * 机器人专利转让 · 专题页（#/robot-patents）
 *
 * 数据：GET /api/robot-patents（500 项发明专利 · 全部已下证，来源：机器人专利转让清单）
 * 功能：搜索（名称 / 专利号）、标签筛选（特价 / 无证书 / 报过项目 / 需要二次变更 / 直接变）、分页加载、
 *       专利详情弹层、意向咨询（POST /api/robot-patents/inquiry）、分享（文字 + 小程序）
 */
import * as ui from './ui.js';
import { service, api } from './api.js';

const RP_TAGS = ['特价', '无证书', '报过项目', '需要二次变更', '直接变', '24授权'];

function rpCardHtml(it) {
  const tags = (it.tags || []).map((t) => `<span class="rp-badge tag">${ui.esc(t)}</span>`).join('');
  return `<div class="rp-card" data-rpid="${ui.esc(it.id)}">
    <div class="rp-card-top">
      <span class="rp-badge type">${ui.esc(it.type || '发明专利')}</span>
      <span class="rp-badge ok">${ui.esc(it.status || '已下证')}</span>
      ${tags}
      ${it.overdue ? '<span class="rp-badge over">已过缴费截止</span>' : ''}
    </div>
    <div class="rp-card-title">${ui.esc(it.title || '')}</div>
    <div class="rp-card-meta">
      <span>🔖 专利号 ${ui.esc(it.noText || it.no || '')}</span>
      <span>📅 缴费截止 ${ui.esc(it.due || '—')}</span>
    </div>
  </div>`;
}

/** 咨询 / 意向表单（底部弹层） */
function openRpInquiry(it) {
  const old = document.getElementById('rp-inq-mask');
  if (old) old.remove();
  const mask = document.createElement('div');
  mask.id = 'rp-inq-mask';
  mask.className = 'fz-mask';
  const titleLine = it ? `${it.title || ''}（${it.noText || it.no || ''}）` : '';
  mask.innerHTML = `<div class="fz-sheet" role="dialog" aria-modal="true">
    <div class="fz-sheet-h">
      <span class="fz-sheet-t">📞 咨询 · 机器人专利转让</span>
      <button class="fz-sheet-x" type="button" aria-label="关闭">✕</button>
    </div>
    ${it ? `<div class="fz-sheet-item">意向专利：<b>${ui.esc(titleLine)}</b></div>` : ''}
    <div class="fz-field"><label>您的称呼 <i>*</i></label>
      <input class="input" id="rp-name" maxlength="20" placeholder="请填写姓名 / 称呼"></div>
    <div class="fz-field"><label>联系电话 <i>*</i></label>
      <input class="input" id="rp-phone" inputmode="tel" maxlength="20" placeholder="手机号 / 微信同号"></div>
    ${it ? '' : `<div class="fz-field"><label>意向专利名称 / 专利号（选填）</label>
      <input class="input" id="rp-patent" maxlength="120" placeholder="如：一种变电站维修服务机器人 / 201610481198.9"></div>`}
    <div class="fz-field"><label>留言（选填）</label>
      <textarea class="input" id="rp-msg" rows="3" maxlength="400" placeholder="想了解的问题，如：报价、是否可单项转让、法律状态核验"></textarea></div>
    <div class="fz-sheet-err" id="rp-err"></div>
    <button class="btn btn-primary btn-block mt12" id="rp-submit" type="button">提交咨询</button>
    <div class="fz-tip center mt8">提交后我们会在 1 个工作日内与您联系；信息仅用于专利转让对接</div>
  </div>`;
  document.body.appendChild(mask);
  const close = () => mask.remove();
  const say = (msg, color) => {
    const e = mask.querySelector('#rp-err');
    if (!e) return;
    e.textContent = msg || '';
    e.style.color = color || '';
  };
  mask.querySelector('.fz-sheet-x')?.addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
  const btn = mask.querySelector('#rp-submit');
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    const name = String(mask.querySelector('#rp-name')?.value || '').trim();
    const phone = String(mask.querySelector('#rp-phone')?.value || '').trim();
    if (!name) return say('请填写您的称呼', '#c0392b');
    if (phone.replace(/[^\d]/g, '').length < 7) return say('请填写有效的联系电话', '#c0392b');
    const body = {
      name,
      phone,
      patentNo: it ? (it.noText || it.no || '') : String(mask.querySelector('#rp-patent')?.value || '').trim(),
      patentTitle: it ? (it.title || '') : '',
      message: String(mask.querySelector('#rp-msg')?.value || '').trim(),
    };
    btn.disabled = true; btn.textContent = '提交中…'; say('正在提交…');
    try {
      const r = await api.post('/api/robot-patents/inquiry', body);
      ui.toast(r.message || '已提交', 'ok');
      const sheet = mask.querySelector('.fz-sheet');
      if (sheet) {
        sheet.innerHTML = `<div class="fz-ok">
          <div class="fz-ok-ico">✅</div>
          <div class="fz-ok-t">咨询已提交</div>
          <div class="fz-ok-d">${ui.esc(r.message || '我们会在 1 个工作日内与您联系')}</div>
          <button class="btn btn-primary btn-block mt12" type="button" id="rp-ok-close">好的</button>
        </div>`;
        sheet.querySelector('#rp-ok-close')?.addEventListener('click', close);
      }
    } catch (err) {
      say(err.message || '提交失败，请稍后重试', '#c0392b');
      btn.disabled = false; btn.textContent = '提交咨询';
    }
  });
}

/** 专利详情弹层 */
function openRpDetail(it) {
  const tags = (it.tags || []).map((t) => `<span class="rp-badge tag">${ui.esc(t)}</span>`).join(' ') || '—';
  const rows = [
    ['专利名称', it.title || ''],
    ['专利类型', it.type || '发明专利'],
    ['专利号', `${it.noText || ''}${it.no && it.noText !== it.no ? `（原表：${it.no}）` : ''}`],
    ['法律状态', it.status || '已下证'],
    ['缴费截止', `${it.due || '—'}${it.overdue ? '（已过，需核实是否可补缴）' : ''}`],
    ['标签', tags],
  ];
  ui.openSheet({
    title: '🤖 机器人专利 · 专利详情',
    className: 'rp-detail-sheet',
    content: `<div class="rp-detail">
      <div class="rp-detail-title">${ui.esc(it.title || '')}</div>
      <div class="rp-detail-tags"><span class="rp-badge type">${ui.esc(it.type || '发明专利')}</span><span class="rp-badge ok">${ui.esc(it.status || '已下证')}</span>${it.overdue ? '<span class="rp-badge over">已过缴费截止</span>' : ''}</div>
      <div class="rp-detail-rows">
        ${rows.map(([k, v]) => `<div class="rp-detail-row"><span>${k}</span><b>${k === '标签' ? v : ui.esc(v)}</b></div>`).join('')}
      </div>
      <div class="rp-detail-tip">💡 受让方需按国家知识产权局要求办理著录项目变更；缴费截止日用于提示年费 / 维持费，逾期可能影响专利有效性，请以国家知识产权局登记信息为准。本页信息来自转让方提供的清单（2026-12-30 导入），不构成法律或交易承诺。</div>
      <button class="btn btn-primary btn-block mt12" id="rp-detail-ask" type="button" style="font-weight:800">📞 咨询这个专利 / 表达意向</button>
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('#rp-detail-ask')?.addEventListener('click', () => { close(); openRpInquiry(it); });
    },
  });
}

export async function renderRobotPatents(ctx, query = {}) {
  const autoQ = String(query.q || '').trim();
  const autoTag = String(query.tag || '').trim();
  const html = `<div class="page rp-page">
    <div class="rp-hero">
      <div class="rp-hero-badge">🤖 机器人专利转让专区</div>
      <div class="rp-hero-t">机器人专利转让</div>
      <div class="rp-hero-d">500 项机器人领域 <b>发明专利</b> · 全部 <b>已下证</b> · 覆盖工业机械手、服务机器人、医疗康养、清洁、停车、巡检、特种机器人等，支持单项转让，欢迎咨询对接。</div>
      <div class="rp-hero-stats">
        <span><b>500</b> 项专利</span><span><b>100%</b> 发明专利</span><span><b>已下证</b> 可直接转让</span>
      </div>
      <button class="rp-hero-share" id="rp-share-btn" type="button">📤 分享给客户（文字 + 小程序）</button>
    </div>

    <div class="rp-bar">
      <input class="input rp-q" id="rp-q" placeholder="搜索专利名称 / 专利号" value="${ui.esc(autoQ)}" autocomplete="off">
      <button class="btn btn-sm btn-primary" id="rp-search" type="button">搜索</button>
    </div>
    <div class="rp-chips" id="rp-chips"></div>
    <div class="rp-count" id="rp-count">正在加载…</div>
    <div class="rp-list" id="rp-list"><div class="rp-loading">正在加载机器人专利清单…</div></div>
    <div class="rp-more" id="rp-more"></div>

    <div class="rp-cta">
      <div class="rp-cta-t">有中意的专利？</div>
      <div class="rp-cta-d">留下联系方式，我们会在 1 个工作日内联系你，协助对接转让方、核验专利法律状态与办理著录项目变更。</div>
      <button class="btn btn-primary btn-block mt12" id="rp-ask-btn" type="button" style="font-weight:800">📞 咨询 / 表达意向</button>
    </div>

    <div class="rp-foot">📌 清单来源于「机器人专利转让清单」（2026-12-30 导入，共 500 项，全部为发明专利、已下证）；缴费截止日期为原清单口径，是否有效以国家知识产权局登记信息为准。本页仅供信息展示，不构成法律或交易承诺。</div>
  </div>`;

  return {
    title: '机器人专利转让 · 500 项发明专利',
    content: html,
    showBack: true,
    mount(root) {
      const listEl = root.querySelector('#rp-list');
      const chipsEl = root.querySelector('#rp-chips');
      const countEl = root.querySelector('#rp-count');
      const moreEl = root.querySelector('#rp-more');
      const qEl = root.querySelector('#rp-q');
      const state = { page: 1, pageSize: 20, pages: 1, total: 0, q: autoQ, tag: autoTag, items: [], loading: false };
      let metaTags = [];

      const renderChips = () => {
        const counts = {};
        (metaTags || []).forEach((t) => { counts[t.id] = t.count; });
        const all = ['', ...RP_TAGS];
        chipsEl.innerHTML = all.map((t) => {
          const label = t === '' ? '全部' : t;
          const n = t === '' ? '' : (counts[t] ? ` ${counts[t]}` : '');
          return `<button class="rp-chip ${state.tag === t ? 'active' : ''}" data-rptag="${ui.esc(t)}" type="button">${ui.esc(label)}${n}</button>`;
        }).join('');
      };

      const load = async (reset) => {
        if (state.loading) return;
        state.loading = true;
        if (reset) { state.page = 1; state.items = []; listEl.innerHTML = ''; }
        const params = { page: state.page, pageSize: state.pageSize };
        if (state.q) params.q = state.q;
        if (state.tag) params.tag = state.tag;
        try {
          const r = await service.robotPatents(params);
          const items = r.items || [];
          state.items = reset ? items : state.items.concat(items);
          state.page = r.page || state.page;
          state.pages = r.pages || 1;
          state.total = r.total || 0;
          if (r.meta && Array.isArray(r.meta.tags)) { metaTags = r.meta.tags; renderChips(); }
          listEl.insertAdjacentHTML('beforeend', items.map(rpCardHtml).join('') || (state.items.length ? '' : ui.emptyState('🤖', '没有找到匹配的专利，换个关键词试试')));
          countEl.textContent = state.q || state.tag
            ? `筛选结果 ${state.total} 项${state.q ? ` · 关键词「${state.q}」` : ''}${state.tag ? ` · 标签「${state.tag}」` : ''}`
            : `共 ${state.total} 项机器人专利（全部已下证）`;
          if (state.page < state.pages) {
            moreEl.innerHTML = `<button class="btn btn-outline btn-block" type="button" id="rp-more-btn">加载更多（已显示 ${state.items.length} / ${state.total} 项）</button>`;
          } else if (state.total > 0) {
            moreEl.innerHTML = `<div class="rp-load-fin">已显示全部 ${state.total} 项</div>`;
          } else {
            moreEl.innerHTML = '';
          }
        } catch (err) {
          listEl.insertAdjacentHTML('beforeend', `<div class="rp-load-err">加载失败：${ui.esc(err.message || '网络错误')}</div>`);
        } finally {
          state.loading = false;
        }
      };

      chipsEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rptag]');
        if (!b) return;
        const next = b.getAttribute('data-rptag') || '';
        if (next === state.tag) return;
        state.tag = next;
        renderChips();
        load(true);
      });
      root.querySelector('#rp-search')?.addEventListener('click', () => { state.q = String(qEl?.value || '').trim(); load(true); });
      qEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); state.q = String(qEl.value || '').trim(); load(true); } });
      listEl.addEventListener('click', (e) => {
        const c = e.target.closest('[data-rpid]');
        if (!c) return;
        const it = state.items.find((x) => x.id === c.dataset.rpid);
        if (it) openRpDetail(it);
      });
      moreEl.addEventListener('click', (e) => {
        if (e.target.closest('#rp-more-btn')) { state.page += 1; load(false); }
      });
      root.querySelector('#rp-ask-btn')?.addEventListener('click', () => openRpInquiry(null));
      root.querySelector('#rp-share-btn')?.addEventListener('click', async () => {
        try {
          const m = await import('./share.js');
          await m.openQuickShare({
            title: '机器人专利转让 · 500 项发明专利｜小鱼来了',
            desc: '500 项机器人领域发明专利，全部已下证：工业机械手、服务机器人、医疗康养、清洁、停车、巡检、特种机器人等，支持单项转让。',
            url: `${location.origin}/#/robot-patents`,
            tag: '成果转化',
          });
        } catch (err) {
          ui.toast(err.message || '分享失败', 'err');
        }
      });

      renderChips();
      load(true);
    },
  };
}

export default { renderRobotPatents };
