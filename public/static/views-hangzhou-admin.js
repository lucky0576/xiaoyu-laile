/**
 * 小鱼来了 — 场景广场交易 · 后台管理
 *
 * 路由：#/admin-hangzhou
 *
 * 为什么要有这个页面：
 *   场景需求/能力来自「杭州场景创新平台」（小程序 + 官网，需登录），
 *   数据会持续新增。之前写在代码里，加一条就要发版。
 *   现在数据落库，这里可以直接粘贴导入、编辑、删除。
 *
 * 三个标签页：
 *   需求管理  场景需求清单 + 新建/编辑/删除
 *   能力管理  场景能力清单 + 新建/编辑/删除
 *   批量导入  粘贴 TSV 或 JSON，批量入库（自动去重）
 */

import { service, store } from './api.js';
import * as ui from './ui.js';

export async function renderAdminHangzhou(ctx) {
  const me = store.user;
  if (!me || !me.isAdmin) {
    return {
      title: '场景管理',
      content: `<div class="page">${ui.emptyState('⛔', me ? '需要管理员权限' : '需要管理员登录')}</div>`,
      showBack: true,
    };
  }

  const [metaRes, needRes, capRes, quoteRes, bdScenesRes] = await Promise.all([
    service.hangzhouMeta().catch(() => null),
    service.adminHzNeeds().catch(() => ({ items: [] })),
    service.adminHzCaps().catch(() => ({ items: [] })),
    service.adminBaiduQuotes({ status: '' }).catch(() => ({ items: [] })),
    service.hangzhouBaiduScenes().catch(() => null),
  ]);
  const bdMeta = bdScenesRes || { total: 0, capturedAt: '', ageDays: null, stale: false, refreshLabel: '每周一、周三、周五', dueAt: '' };
  const quotes = quoteRes.items || [];
  const quotePending = quotes.filter((q) => q.status === 'pending').length;

  const meta = metaRes || { stats: {}, categories: [] };
  const needs = needRes.items || [];
  const caps = capRes.items || [];
  const stats = meta.stats || {};

  const html = `
  <div class="page hzadm-page">
    <div class="hzadm-hero">
      <div class="hzadm-hero-t">场景广场交易 · 后台管理</div>
      <div class="hzadm-hero-s">
        需求 ${needs.length} 条（导入 ${stats.importedNeeds || 0}）·
        能力 ${caps.length} 家（导入 ${stats.importedCaps || 0}）
      </div>
    </div>

    <div class="hzadm-tabs">
      <a class="hzadm-tab active" data-tab="needs">需求管理 <i>${needs.length}</i></a>
      <a class="hzadm-tab" data-tab="caps">能力管理 <i>${caps.length}</i></a>
      <a class="hzadm-tab" data-tab="import">批量导入</a>
      <a class="hzadm-tab" data-tab="quotes">百度报价审核 <i>${quotePending}</i></a>
      <a class="hzadm-tab" data-tab="baidu">百度场景 <i>${bdMeta.stale ? '待更新' : (bdMeta.total || 0)}</i></a>
    </div>

    <div class="hzadm-panel" id="hzadm-needs">
      <div class="hzadm-actions">
        <button class="btn btn-primary btn-sm" id="hzadm-new-need">＋ 新建需求</button>
      </div>
      <div id="hzadm-need-list"></div>
    </div>

    <div class="hzadm-panel hide" id="hzadm-caps">
      <div class="hzadm-actions">
        <button class="btn btn-primary btn-sm" id="hzadm-new-cap">＋ 新建能力</button>
      </div>
      <div id="hzadm-cap-list"></div>
    </div>

    <div class="hzadm-panel hide" id="hzadm-quotes">
      <div class="hzadm-actions">
        <div class="chips" id="hzadm-quote-filter">
          <a class="chip active" data-qstatus="">全部 ${quotes.length}</a>
          <a class="chip" data-qstatus="pending">待审核 ${quotes.filter((q) => q.status === 'pending').length}</a>
          <a class="chip" data-qstatus="approved">通过 ${quotes.filter((q) => q.status === 'approved').length}</a>
          <a class="chip" data-qstatus="rejected">未通过 ${quotes.filter((q) => q.status === 'rejected').length}</a>
        </div>
      </div>
      <div id="hzadm-quote-list"></div>
    </div>

    <div class="hzadm-panel hide" id="hzadm-baidu">
      <div class="card card-pad">
        <div class="strong mb8">🌐 百度场景数据（${ui.esc(bdMeta.refreshLabel || '每周一、周三、周五')}更新）</div>
        <div class="small muted" style="line-height:1.9" id="hzadm-bd-status">
          上次抓取：<b>${ui.esc(bdMeta.capturedAt || '—')}</b>${bdMeta.ageDays !== null && bdMeta.ageDays !== undefined ? `（${bdMeta.ageDays} 天前）` : ''} · 共 <b>${bdMeta.total || 0}</b> 条
          ${bdMeta.stale ? `<span class="badge warn" style="margin-left:6px">已过更新日（${ui.esc(bdMeta.refreshLabel || '每周一、周三、周五')}），请更新</span>` : '<span class="badge ok" style="margin-left:6px">在有效期内</span>'}
          ${bdMeta.dueAt ? `<span class="tiny dim"> · 下次更新截止 ${ui.esc(bdMeta.dueAt)}</span>` : ''}
        </div>
        <div class="tiny dim mt8" style="line-height:1.8">数据源为「采集渠道项目广场」（test.baidu.com/collection/channel/square），需登录百度众测渠道账号，服务器无法匿名抓取。<br>
          更新步骤：① 用爬虫脚本抓取新的任务列表 + 详情（<code>baidu/</code> 下的脚本）；② 整理成 items 数组 JSON；③ 粘贴到下方保存 —— <b>保存后立即生效、无需重启</b>；百度众测场景每周一、三、五更新，过了更新日仍未更新会自动给管理员发站内提醒。</div>
        <div class="field mt12"><label>更新数据 JSON（支持 <code>{"capturedAt":"YYYY-MM-DD HH:mm","items":[...]}</code> 或直接 <code>[ ... ]</code>；capturedAt 不填默认当前时间）</label>
          <textarea class="textarea" id="hzadm-bd-json" rows="10" placeholder='{"capturedAt":"2027-01-06 10:00","items":[{"id":"1466","kind":"inquiry","kindName":"询价任务","title":"德国/法国/波兰采集需求","status":"询价中","publishBegin":"2026-12-28 11:47:05","deadline":"2026-12-31 11:47:05","summary":"...","detail":"..."}]}'></textarea></div>
        <div class="hzadm-actions">
          <button class="btn btn-primary btn-sm" id="hzadm-bd-save" type="button">保存并更新百度场景</button>
        </div>
        <div class="tiny dim mt8">每条至少需要 <b>id</b> 与 <b>title</b>；可选字段：kind（inquiry / recruit）、kindName、url、status、publishBegin、deadline、expectBegin、expectEnd、summary、detail、subs、files。</div>
      </div>
    </div>

    <div class="hzadm-panel hide" id="hzadm-import">
      <div class="card card-pad">
        <div class="strong mb8">批量导入</div>
        <div class="hzadm-hint">
          支持两种格式：<b>TSV</b>（从 Excel / 平台表格直接复制粘贴，制表符分隔）或 <b>JSON 数组</b>。
          系统会自动去重：需求按「场景 + 单位」，能力按「企业名称 + 项目」。
        </div>

        <div class="hzadm-kind" id="hzadm-kind">
          <button class="hzadm-kind-btn active" data-kind="needs">导入需求</button>
          <button class="hzadm-kind-btn" data-kind="caps">导入能力</button>
        </div>

        <textarea class="textarea hzadm-ta" id="hzadm-text" rows="12"
          placeholder="需求格式（从表格复制，含表头也行）：&#10;序号	场景需求单位	需求场景	需求的具体内容	合作模式&#10;11	杭州市某医院	基层门诊AI辅助诊断	需要影像辅助诊断能力	解决方案共创&#10;&#10;能力格式：&#10;序号	企业名称	项目及场景简介	场景类别	可提供能力的具体内容	合作模式"></textarea>

        <div class="hzadm-import-actions">
          <button class="btn btn-primary" id="hzadm-do-import">开始导入</button>
          <button class="btn btn-sm" id="hzadm-clear">删除所有导入数据</button>
        </div>

        <div class="hzadm-result hide" id="hzadm-result"></div>
      </div>
    </div>
  </div>`;

  return {
    title: '场景管理',
    content: html,
    showBack: true,
    async mount(root) {
      /* 标签切换 */
      root.querySelector('.hzadm-tabs')?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-tab]');
        if (!a) return;
        [...root.querySelectorAll('.hzadm-tab')].forEach((el) => el.classList.toggle('active', el === a));
        ['needs', 'caps', 'import', 'quotes', 'baidu'].forEach((t) => {
          root.querySelector(`#hzadm-${t}`)?.classList.toggle('hide', t !== a.dataset.tab);
        });
      });

      const needList = root.querySelector('#hzadm-need-list');
      const capList = root.querySelector('#hzadm-cap-list');

      const renderNeeds = (items) => {
        if (!items.length) {
          needList.innerHTML = ui.emptyState('📋', '还没有需求');
          return;
        }
        needList.innerHTML = items
          .map(
            (n) => `<div class="hzadm-row">
              <div class="hzadm-row-main">
                <div class="hzadm-row-top">
                  <span class="hzadm-seq">${n.seq}</span>
                  <span class="hzadm-name">${ui.esc(n.scene)}</span>
                  ${n.source === 'import' ? '<span class="hzadm-badge import">导入</span>' : ''}
                  ${n.enabled ? '' : '<span class="hzadm-badge off">已下架</span>'}
                </div>
                <div class="hzadm-row-meta">
                  <span>${ui.esc(n.org || '—')}</span>
                  ${n.mode ? `<span>${ui.esc(n.mode.slice(0, 20))}</span>` : ''}
                </div>
              </div>
              <div class="hzadm-row-ops">
                <button class="hzadm-op" data-act="edit-need" data-id="${n.id}">编辑</button>
                <button class="hzadm-op danger" data-act="del-need" data-id="${n.id}">删除</button>
              </div>
            </div>`,
          )
          .join('');
      };

      const renderCaps = (items) => {
        if (!items.length) {
          capList.innerHTML = ui.emptyState('🏢', '还没有能力方');
          return;
        }
        capList.innerHTML = items
          .map(
            (c) => `<div class="hzadm-row">
              <div class="hzadm-row-main">
                <div class="hzadm-row-top">
                  <span class="hzadm-seq">${c.seq}</span>
                  <span class="hzadm-name">${ui.esc(c.company)}</span>
                  ${c.source === 'import' ? '<span class="hzadm-badge import">导入</span>' : ''}
                  ${c.enabled ? '' : '<span class="hzadm-badge off">已下架</span>'}
                </div>
                <div class="hzadm-row-meta">
                  <span>${ui.esc((c.project || '').slice(0, 26))}</span>
                  <span>${ui.esc(c.categoryName || '')}</span>
                </div>
              </div>
              <div class="hzadm-row-ops">
                <button class="hzadm-op" data-act="edit-cap" data-id="${c.id}">编辑</button>
                <button class="hzadm-op danger" data-act="del-cap" data-id="${c.id}">删除</button>
              </div>
            </div>`,
          )
          .join('');
      };

      renderNeeds(needs);
      renderCaps(caps);

      const refresh = async () => {
        const [n, c] = await Promise.all([
          service.adminHzNeeds().catch(() => ({ items: [] })),
          service.adminHzCaps().catch(() => ({ items: [] })),
        ]);
        renderNeeds(n.items || []);
        renderCaps(c.items || []);
      };

      /* 行操作 */
      root.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const { act, id } = btn.dataset;

        if (act === 'edit-need') {
          const item = (await service.adminHzNeeds().catch(() => ({ items: [] }))).items.find((x) => x.id === id);
          if (!item) return ui.toast('读取失败', 'err');
          openNeedForm(item, async () => { await refresh(); ui.toast('已保存', 'ok'); });
          return;
        }
        if (act === 'edit-cap') {
          const item = (await service.adminHzCaps().catch(() => ({ items: [] }))).items.find((x) => x.id === id);
          if (!item) return ui.toast('读取失败', 'err');
          openCapForm(item, async () => { await refresh(); ui.toast('已保存', 'ok'); });
          return;
        }
        if (act === 'del-need' || act === 'del-cap') {
          const ok = await ui.confirmDialog({ title: '确认删除', message: '删除后前台立即不可见，且不可恢复。', okText: '删除', cancelText: '取消' });
          if (!ok) return;
          try {
            if (act === 'del-need') await service.adminHzNeedDelete(id);
            else await service.adminHzCapDelete(id);
            await refresh();
            ui.toast('已删除', 'ok');
          } catch (err) {
            ui.toast(err.message || '删除失败', 'err');
          }
        }
      });

      /* 新建 */
      root.querySelector('#hzadm-new-need')?.addEventListener('click', () => {
        openNeedForm(null, async () => { await refresh(); ui.toast('已创建', 'ok'); });
      });
      root.querySelector('#hzadm-new-cap')?.addEventListener('click', () => {
        openCapForm(null, async () => { await refresh(); ui.toast('已创建', 'ok'); });
      });

      /* 导入 */
      let importKind = 'needs';
      root.querySelector('#hzadm-kind')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-kind]');
        if (!b) return;
        importKind = b.dataset.kind;
        [...root.querySelectorAll('.hzadm-kind-btn')].forEach((el) => el.classList.toggle('active', el === b));
      });

      root.querySelector('#hzadm-do-import')?.addEventListener('click', async () => {
        const text = root.querySelector('#hzadm-text')?.value || '';
        if (!text.trim()) return ui.toast('请先粘贴要导入的内容', 'err');
        const btn = root.querySelector('#hzadm-do-import');
        btn.disabled = true;
        btn.textContent = '导入中…';
        try {
          const r = await service.adminHzImport(importKind, text);
          const resEl = root.querySelector('#hzadm-result');
          resEl.classList.remove('hide');
          resEl.innerHTML = `
            <div class="hzadm-res-ok">导入完成：解析 ${r.parsed} 条，新增 <b>${r.added}</b>，跳过 ${r.skipped}（已存在），失败 ${r.failed}</div>
            ${(r.addedItems || []).length ? `<div class="hzadm-res-list"><b>新增：</b>${r.addedItems.map((x) => ui.esc(x.name)).join('、')}</div>` : ''}
            ${(r.skippedItems || []).length ? `<div class="hzadm-res-skip"><b>跳过：</b>${r.skippedItems.map((x) => ui.esc(x.reason)).join('；')}</div>` : ''}
            ${(r.failedItems || []).length ? `<div class="hzadm-res-fail"><b>失败：</b>${r.failedItems.map((x) => `第${x.row}行 ${ui.esc(x.reason)}`).join('；')}</div>` : ''}`;
          await refresh();
          ui.toast(`新增 ${r.added} 条`, 'ok');
        } catch (err) {
          ui.toast(err.message || '导入失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = '开始导入';
        }
      });

      root.querySelector('#hzadm-clear')?.addEventListener('click', async () => {
        const ok = await ui.confirmDialog({
          title: '删除所有导入数据',
          message: '只删除通过「批量导入」进来的条目，出厂数据和手工新建的不受影响。确定吗？',
          okText: '删除',
          cancelText: '取消',
        });
        if (!ok) return;
        try {
          const r = await service.adminHzClearImported(importKind);
          await refresh();
          ui.toast(`已删除 ${r.removed} 条`, 'ok');
        } catch (err) {
          ui.toast(err.message || '操作失败', 'err');
        }
      });

      /* ---------------- 百度报价审核 ---------------- */
      const quoteList = root.querySelector('#hzadm-quote-list');
      let quoteStatus = '';
      const stCls = { pending: 'warn', approved: 'ok', rejected: 'bad' };
      const renderQuotes = async () => {
        if (!quoteList) return;
        quoteList.innerHTML = '<div class="tiny dim" style="padding:12px">加载中…</div>';
        const r = await service.adminBaiduQuotes({ status: quoteStatus }).catch(() => ({ items: [] }));
        const list = r.items || [];
        if (!list.length) { quoteList.innerHTML = ui.emptyState('💰', quoteStatus ? '该状态下没有报价' : '还没有报价记录'); return; }
        quoteList.innerHTML = list
          .map((q) => `<div class="card card-pad mb12 bdq-adm-card" data-qid="${ui.esc(q.id)}">
            <div class="row between" style="align-items:center">
              <div class="strong">${ui.esc(q.inquiryTitle || '询价任务 ' + q.inquiryId)} <span class="tiny dim">ID ${ui.esc(q.inquiryId)}</span></div>
              <span class="badge ${stCls[q.status] || 'gray'}">${ui.esc(q.statusText || '待审核')}</span>
            </div>
            <div class="tiny dim mt4">${ui.esc(q.userName || '')} · ${ui.esc(String(q.createdAt || '').slice(0, 16).replace('T', ' '))} · 报价单号 ${ui.esc(q.id)}</div>
            <div class="hzadm-hint mt8" style="margin-top:8px">
              ${(q.dims || []).map((d) => `<div class="bdq-item-d">${ui.esc(d.dimension || '')}（需求 ${ui.esc(d.quantity || '')} ${ui.esc(d.unit || '')}${String(d.deviceReq) === '1' ? ' · 涉及设备' : ''}）：最大可完成 <b>${ui.esc(d.maxComplete || '—')}</b>，单位报价 <b>${ui.esc(d.unitPrice || '—')}</b> 元/${ui.esc(d.unit || '单位')} <span class="bdq-item-st">${ui.esc(d.statusText || '待审核')}</span></div>`).join('')}
            </div>
            ${q.advantage ? `<div class="tiny" style="margin-top:8px;white-space:pre-wrap;line-height:1.7"><b>优势说明：</b>${ui.esc(q.advantage)}</div>` : ''}
            ${(q.sampleFiles || []).length ? `<div class="tiny" style="margin-top:6px"><b>报价样例：</b>${q.sampleFiles.map((f) => `<a href="${ui.esc(f.url || '#')}" target="_blank" rel="noopener">${ui.esc(f.name || '样例')}</a>`).join(' · ')}</div>` : ''}
            ${q.reason ? `<div class="tiny" style="margin-top:6px;color:#b37a22">审核意见：${ui.esc(q.reason)}</div>` : ''}
            <div class="row gap8 mt12" style="margin-top:10px;flex-wrap:wrap">
              ${q.status !== 'approved' ? `<button class="btn btn-sm btn-primary" data-qact="approve" type="button">✓ 通过</button>` : ''}
              ${q.status !== 'rejected' ? `<button class="btn btn-sm" data-qact="reject" type="button">✕ 驳回</button>` : ''}
              ${q.status !== 'pending' ? `<button class="btn btn-sm" data-qact="pending" type="button">↺ 改回待审核</button>` : ''}
            </div>
          </div>`)
          .join('');
        quoteList.querySelectorAll('[data-qact]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const card = btn.closest('.bdq-adm-card');
            const qid = card?.getAttribute('data-qid');
            if (!qid) return;
            const act = btn.getAttribute('data-qact');
            let reason = '';
            if (act === 'reject') {
              reason = await ui.promptDialog({ title: '驳回报价', label: '驳回原因（会展示给报价人）', value: '报价材料不完整，请补充后重新提交', multiline: true, okText: '确认驳回' });
              if (!reason) return;
            } else if (act === 'approve') {
              const ok = await ui.confirmDialog({ title: '通过报价', message: '确认通过这条报价？通过后报价人会在「我的报价记录」看到审核结果。', okText: '确认通过' });
              if (!ok) return;
            }
            const statusMap = { approve: 'approved', reject: 'rejected', pending: 'pending' };
            try {
              btn.disabled = true;
              await service.adminBaiduQuoteReview(qid, { status: statusMap[act], reason });
              ui.toast(act === 'approve' ? '已通过' : act === 'reject' ? '已驳回' : '已改回待审核', 'ok');
              await renderQuotes();
            } catch (err) { btn.disabled = false; ui.toast(err.message || '操作失败', 'err'); }
          });
        });
      };
      root.querySelector('#hzadm-quote-filter')?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-qstatus]');
        if (!a) return;
        quoteStatus = a.getAttribute('data-qstatus') || '';
        [...root.querySelectorAll('#hzadm-quote-filter .chip')].forEach((el) => el.classList.toggle('active', el === a));
        renderQuotes();
      });
      renderQuotes();

      /* 百度场景 · 保存新快照（立即生效，无需重启） */
      root.querySelector('#hzadm-bd-save')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const raw = String(root.querySelector('#hzadm-bd-json')?.value || '').trim();
        if (!raw) return ui.toast('请粘贴新的 JSON 数据', 'err');
        let parsed;
        try { parsed = JSON.parse(raw); } catch (e) { return ui.toast('JSON 格式不正确：' + e.message, 'err'); }
        const body = Array.isArray(parsed) ? { items: parsed } : parsed;
        if (!body || !Array.isArray(body.items) || !body.items.length) return ui.toast('JSON 里没有 items 数组', 'err');
        const ok = await ui.confirmDialog({ title: '更新百度场景', message: `确认用 ${body.items.length} 条数据覆盖当前百度场景快照？保存后立即对全站生效。`, okText: '确认更新' });
        if (!ok) return;
        btn.disabled = true; btn.textContent = '保存中…';
        try {
          const r = await service.adminBaiduScenesSave(body);
          ui.toast(`已更新：${r.total} 条 · 抓取时间 ${r.capturedAt}`, 'ok');
          const statusEl = root.querySelector('#hzadm-bd-status');
          if (statusEl && r) {
            statusEl.innerHTML = `上次抓取：<b>${ui.esc(r.capturedAt || '—')}</b>${r.ageDays !== null && r.ageDays !== undefined ? `（${r.ageDays} 天前）` : ''} · 共 <b>${r.total || 0}</b> 条 ${r.stale ? `<span class="badge warn" style="margin-left:6px">已过更新日（${ui.esc(r.refreshLabel || '每周一、周三、周五')}），请更新</span>` : '<span class="badge ok" style="margin-left:6px">在有效期内</span>'}${r.dueAt ? `<span class="tiny dim"> · 下次更新截止 ${ui.esc(r.dueAt)}</span>` : ''}`;
          }
          const tabEl = root.querySelector('.hzadm-tab[data-tab="baidu"] i'); if (tabEl && r) tabEl.textContent = String(r.total || 0);
          root.querySelector('#hzadm-bd-json').value = '';
        } catch (err) { ui.toast(err.message || '保存失败', 'err'); }
        finally { btn.disabled = false; btn.textContent = '保存并更新百度场景'; }
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* 需求表单                                                            */
/* ------------------------------------------------------------------ */
function openNeedForm(item, onSaved) {
  const isNew = !item;
  const n = item || { org: '', scene: '', content: '', mode: '', area: '' };
  ui.openSheet({
    title: isNew ? '新建需求' : '编辑需求',
    className: 'sheet-lg',
    content: `
      <div class="hzadm-form">
        <div class="field"><label>需求场景 <span class="req">*</span></label>
          <input class="input" id="f-scene" value="${ui.esc(n.scene || '')}" placeholder="如：基层门诊AI辅助诊断"></div>
        <div class="field"><label>需求单位</label>
          <input class="input" id="f-org" value="${ui.esc(n.org || '')}" placeholder="如：杭州市某医院"></div>
        <div class="field"><label>需求具体内容</label>
          <textarea class="textarea" id="f-content" rows="6">${ui.esc(n.content || '')}</textarea></div>
        <div class="field"><label>合作模式</label>
          <input class="input" id="f-mode" value="${ui.esc(n.mode || '')}" placeholder="如：解决方案共创、采购"></div>
        <div class="field"><label>机会区域</label>
          <input class="input" id="f-area" value="${ui.esc(n.area || '')}" placeholder="如：萧山区"></div>
        <button class="btn btn-primary btn-block" id="f-save">${isNew ? '创建' : '保存'}</button>
      </div>`,
    onMount(sheet, close) {
      sheet.querySelector('#f-save')?.addEventListener('click', async (ev) => {
        const pick = (s) => (sheet.querySelector(s)?.value || '').trim();
        const body = {
          scene: pick('#f-scene'), org: pick('#f-org'), content: pick('#f-content'),
          mode: pick('#f-mode'), area: pick('#f-area'),
        };
        if (!body.scene) return ui.toast('请填写需求场景', 'err');
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          if (isNew) await service.adminHzNeedCreate(body);
          else await service.adminHzNeedUpdate(item.id, body);
          close();
          onSaved?.();
        } catch (err) {
          btn.disabled = false;
          ui.toast(err.message || '保存失败', 'err');
        }
      });
    },
  });
}

/* ------------------------------------------------------------------ */
/* 能力表单                                                            */
/* ------------------------------------------------------------------ */
function openCapForm(item, onSaved) {
  const isNew = !item;
  const c = item || { company: '', project: '', categoryRaw: '', ability: '', mode: '' };
  const cats = [
    ['gov', '政务与城市治理'], ['industry', '工业制造'], ['culture', '文旅与文博'],
    ['edu', '智慧教育'], ['health', '智慧康养'], ['biz', '企业数字化'],
    ['finance', '金融服务'], ['consume', '商业消费'], ['agri', '现代农业与食品安全'],
    ['other', '其他'],
  ];
  ui.openSheet({
    title: isNew ? '新建能力' : '编辑能力',
    className: 'sheet-lg',
    content: `
      <div class="hzadm-form">
        <div class="field"><label>企业名称 <span class="req">*</span></label>
          <input class="input" id="f-company" value="${ui.esc(c.company || '')}"></div>
        <div class="field"><label>项目 / 技术名称</label>
          <input class="input" id="f-project" value="${ui.esc(c.project || '')}"></div>
        <div class="field"><label>分类</label>
          <select class="input" id="f-category">
            ${cats.map(([id, name]) => `<option value="${id}" ${c.category === id ? 'selected' : ''}>${name}</option>`).join('')}
          </select></div>
        <div class="field"><label>原表场景类别</label>
          <input class="input" id="f-catraw" value="${ui.esc(c.categoryRaw || '')}"></div>
        <div class="field"><label>可提供能力的具体内容</label>
          <textarea class="textarea" id="f-ability" rows="7">${ui.esc(c.ability || '')}</textarea></div>
        <div class="field"><label>合作模式</label>
          <input class="input" id="f-mode" value="${ui.esc(c.mode || '')}"></div>
        <button class="btn btn-primary btn-block" id="f-save">${isNew ? '创建' : '保存'}</button>
      </div>`,
    onMount(sheet, close) {
      sheet.querySelector('#f-save')?.addEventListener('click', async (ev) => {
        const pick = (s) => (sheet.querySelector(s)?.value || '').trim();
        const body = {
          company: pick('#f-company'), project: pick('#f-project'),
          category: pick('#f-category'), categoryRaw: pick('#f-catraw'),
          ability: pick('#f-ability'), mode: pick('#f-mode'),
        };
        if (!body.company) return ui.toast('请填写企业名称', 'err');
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          if (isNew) await service.adminHzCapCreate(body);
          else await service.adminHzCapUpdate(item.id, body);
          close();
          onSaved?.();
        } catch (err) {
          btn.disabled = false;
          ui.toast(err.message || '保存失败', 'err');
        }
      });
    },
  });
}

export default { renderAdminHangzhou };
