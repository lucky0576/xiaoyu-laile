/**
 * 小鱼来了 — 大厂供应商入库 · 管理端
 *
 * 路由：#/admin-suppliers
 *
 * 用途：运营把自己收集的大厂入库资料录进来。
 *   ① 单条新增/编辑（表单）
 *   ② 批量导入（JSON 数组 或 TSV，首行表头）
 *   ③ 列表管理（搜索、改状态、删除）
 *
 * 导入是「同名覆盖」：反复导入同一份修订版不会产生重复条目。
 */

import { service } from './api.js';
import * as ui from './ui.js';

export async function renderAdminSuppliers(ctx) {
  if (!ctx.state.user?.isAdmin) {
    return {
      title: '需要管理员权限',
      content: '<div class="page"><div class="sp-empty"><div class="sp-empty-ico">🔒</div><div class="sp-empty-t">这个页面只有管理员能打开</div></div></div>',
      showBack: true,
    };
  }

  const r = await service.adminSupplierList().catch(() => null);
  const d = r?.data || r || {};
  const items = d.items || [];
  const categories = d.categories || [];
  const kinds = d.kinds || [];
  const difficulty = d.difficulty || [];
  const doc = d.importDoc || {};

  const catOpts = categories
    .map((c) => `<option value="${ui.esc(c.key)}">${ui.esc(c.icon)} ${ui.esc(c.name)}</option>`)
    .join('');
  const diffOpts = difficulty
    .map((x) => `<option value="${ui.esc(x.key)}">${ui.esc(x.name)}</option>`)
    .join('');
  const kindOpts = kinds
    .map((x) => `<option value="${ui.esc(x.key)}">${ui.esc(x.icon)} ${ui.esc(x.name)}</option>`)
    .join('');

  const html = `
  <div class="page spa-page">

    <div class="spa-head">
      <h1 class="spa-title">大厂供应商入库 · 管理</h1>
      <div class="spa-sub">已收录 <b>${items.length}</b> 条。录入后前台 #/suppliers 立即可见。</div>
    </div>

    <!-- ① 两种录入方式 -->
    <div class="spa-tabs" id="spa-tabs">
      <button class="spa-tab on" data-tab="batch" type="button">批量导入（推荐）</button>
      <button class="spa-tab" data-tab="single" type="button">单条新增 / 编辑</button>
      <button class="spa-tab" data-tab="list" type="button">管理已有（${items.length}）</button>
    </div>

    <!-- ============ 批量导入 ============ -->
    <section class="spa-panel" data-panel="batch">
      <div class="spa-doc">
        <div class="spa-doc-t">支持格式：${ui.esc(doc.format || 'JSON 数组 或 TSV')}</div>
        <div class="spa-doc-d">
          <b>同名会覆盖</b>（按企业全称去重），所以同一份资料改了再导一次即可，不会重复。
          最少只要填 <code>company</code> 和 <code>category</code>，其余可以后补。
        </div>
        <details class="spa-fields">
          <summary>字段说明（${(doc.fields || []).length} 个）</summary>
          <div class="spa-field-list">
            ${(doc.fields || [])
              .map(
                (f) => `<div class="spa-field-row">
                <code>${ui.esc(f.k)}</code>${f.req ? '<span class="spa-req">必填</span>' : ''}
                <span>${ui.esc(f.d)}</span>
              </div>`,
              )
              .join('')}
          </div>
        </details>
      </div>

      <div class="spa-samples">
        <div class="spa-sample">
          <div class="spa-sample-t">TSV 示例<button class="spa-copy" data-copy="tsv" type="button">复制</button></div>
          <pre class="spa-pre" id="spa-tsv">${ui.esc(doc.tsvSample || '')}</pre>
        </div>
        <div class="spa-sample">
          <div class="spa-sample-t">JSON 示例<button class="spa-copy" data-copy="json" type="button">复制</button></div>
          <pre class="spa-pre" id="spa-json">${ui.esc(JSON.stringify(doc.jsonSample || [], null, 2))}</pre>
        </div>
      </div>

      <textarea class="textarea spa-textarea" id="spa-import-text" rows="12"
        placeholder="把 TSV 或 JSON 粘到这里…"></textarea>

      <div class="spa-actions">
        <button class="btn btn-primary" id="spa-import-btn" type="button">开始导入</button>
        <button class="btn" id="spa-import-clear" type="button">清空输入</button>
        <span class="tiny dim">导入结果会显示在下方</span>
      </div>

      <div id="spa-import-result"></div>
    </section>

    <!-- ============ 单条新增 / 编辑 ============ -->
    <section class="spa-panel hide" data-panel="single">
      <div class="spa-form" id="spa-form">
        <div class="spa-field"><label>企业全称 <span class="spa-req">*</span></label>
          <input class="input" id="f-company" maxlength="120" placeholder="如 华为技术有限公司"></div>
        <div class="spa-field"><label>简称（列表显示）</label>
          <input class="input" id="f-shortName" maxlength="40" placeholder="如 华为"></div>
        <div class="spa-field"><label>Logo（文字或图片 URL）</label>
          <input class="input" id="f-logo" maxlength="300" placeholder="如 中移 或 https://…/logo.png"></div>
        <div class="spa-field"><label>分类 <span class="spa-req">*</span></label>
          <select class="input" id="f-category">${catOpts}</select></div>
        <div class="spa-field"><label>入库类型</label>
          <select class="input" id="f-kind">${kindOpts}</select></div>
        <div class="spa-field"><label>行业描述</label>
          <input class="input" id="f-industry" maxlength="60" placeholder="如 云计算 / 通信设备"></div>
        <div class="spa-field"><label>入库入口（http/https）</label>
          <input class="input" id="f-portal" maxlength="300" placeholder="https://…"></div>
        <div class="spa-field"><label>入口说明</label>
          <input class="input" id="f-portalNote" maxlength="200" placeholder="如 需先注册招标平台再申请入库"></div>
        <div class="spa-field"><label>难度</label>
          <select class="input" id="f-difficulty">${diffOpts}</select></div>
        <div class="spa-field"><label>周期</label>
          <input class="input" id="f-cycle" maxlength="40" placeholder="如 1-3 个月"></div>

        <div class="spa-field full"><label>入库条件（分号或换行分隔）</label>
          <textarea class="textarea" id="f-requirements" rows="3" placeholder="注册资本≥500万;ISO9001;近3年同类业绩2份"></textarea></div>
        <div class="spa-field full"><label>需要材料</label>
          <textarea class="textarea" id="f-materials" rows="3" placeholder="营业执照;近三年审计报告;业绩三件套"></textarea></div>
        <div class="spa-field full"><label>采购品类</label>
          <textarea class="textarea" id="f-scope" rows="2" placeholder="钣金件;结构件"></textarea></div>
        <div class="spa-field full"><label>流程步骤</label>
          <textarea class="textarea" id="f-flow" rows="2" placeholder="门户注册;资料提交;资质审核;现场考察;入库"></textarea></div>
        <div class="spa-field full"><label>来源（官方公告链接或文件名）</label>
          <input class="input" id="f-source" maxlength="300"></div>
        <div class="spa-field full"><label>备注</label>
          <textarea class="textarea" id="f-note" rows="2" maxlength="500" placeholder="如 每年 3 月集中招募"></textarea></div>

        <div class="spa-form-actions">
          <button class="btn btn-primary" id="spa-save" type="button">保存</button>
          <button class="btn" id="spa-reset" type="button">清空表单</button>
          <span class="tiny dim" id="spa-edit-hint"></span>
        </div>
      </div>
    </section>

    <!-- ============ 管理已有 ============ -->
    <section class="spa-panel hide" data-panel="list">
      <div class="spa-search">
        <input class="input" id="spa-search" placeholder="搜索企业名 / 品类 / 门槛…">
      </div>
      <div id="spa-list"></div>
    </section>
  </div>`;

  /* ---------------- 列表渲染 ---------------- */
  function renderList(filter = '') {
    const q = filter.trim().toLowerCase();
    const rows = items.filter((x) => {
      if (!q) return true;
      return [x.company, x.shortName, x.industry, ...(x.scope || []), ...(x.requirements || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });

    if (!rows.length) {
      return `<div class="spa-empty">${q ? '没有匹配的条目' : '还没有录入任何大厂，先用上面的批量导入'}</div>`;
    }

    return rows
      .map(
        (x) => `<div class="spa-row">
        <div class="spa-row-main">
          <div class="spa-row-name">${ui.esc(x.company)}</div>
          <div class="spa-row-meta">
            <span>${ui.esc((kinds.find((k) => k.key === (x.kind || 'supplier')) || {}).name || '供应商')}</span>
            <span>${ui.esc((categories.find((c) => c.key === x.category) || {}).name || x.category)}</span>
            <span>门槛 ${(x.requirements || []).length}</span>
            <span>材料 ${(x.materials || []).length}</span>
            ${x.portal ? '<span class="spa-ok">有入口</span>' : '<span class="spa-warn">缺入口</span>'}
            <span>${ui.esc(String(x.updatedAt || '').slice(0, 10))}</span>
          </div>
        </div>
        <div class="spa-row-acts">
          <button class="btn btn-sm" data-edit="${ui.esc(x.id)}" type="button">编辑</button>
          <a class="btn btn-sm" href="#/suppliers/${ui.esc(x.id)}" target="_blank">预览</a>
          <button class="btn btn-sm" data-del="${ui.esc(x.id)}" type="button">删除</button>
        </div>
      </div>`,
      )
      .join('');
  }

  return {
    title: '大厂供应商入库 · 管理',
    content: html,
    showBack: true,
    async mount(root) {
      /* ---- tab 切换 ---- */
      const tabs = root.querySelector('#spa-tabs');
      tabs?.addEventListener('click', (e) => {
        const t = e.target.closest('.spa-tab');
        if (!t) return;
        root.querySelectorAll('.spa-tab').forEach((x) => x.classList.toggle('on', x === t));
        root.querySelectorAll('.spa-panel').forEach((p) => {
          p.classList.toggle('hide', p.dataset.panel !== t.dataset.tab);
        });
      });

      /* ---- 复制示例 ---- */
      root.querySelectorAll('.spa-copy').forEach((b) => {
        b.addEventListener('click', async () => {
          const el = root.querySelector(b.dataset.copy === 'tsv' ? '#spa-tsv' : '#spa-json');
          const ok = await ui.copyText(el?.textContent || '');
          ui.toast(ok ? '已复制' : '复制失败', ok ? 'ok' : 'err');
        });
      });

      /* ---- 批量导入 ---- */
      const importBtn = root.querySelector('#spa-import-btn');
      const resultBox = root.querySelector('#spa-import-result');
      importBtn?.addEventListener('click', async () => {
        const text = (root.querySelector('#spa-import-text')?.value || '').trim();
        if (!text) return ui.toast('请先粘贴数据', 'err');
        importBtn.disabled = true;
        importBtn.textContent = '导入中…';
        try {
          const r = await service.adminSupplierImport(text);
          const d2 = r?.data || r;
          resultBox.innerHTML = `<div class="spa-result ok">
            ✅ 新增 <b>${d2.added || 0}</b> 条，更新 <b>${d2.updated || 0}</b> 条，
            跳过 <b>${d2.skipped || 0}</b> 条（共 ${d2.total || 0} 条）
            ${(d2.errors || []).length ? `<div class="spa-errs">${d2.errors.map((e) => `<div>${ui.esc(e)}</div>`).join('')}</div>` : ''}
            <div class="tiny dim mt6">刷新页面可看到最新列表</div>
          </div>`;
          if ((d2.added || 0) + (d2.updated || 0) > 0) {
            ui.toast('导入完成，正在刷新…', 'ok');
            setTimeout(() => ctx.nav('#/admin-suppliers'), 900);
          }
        } catch (err) {
          resultBox.innerHTML = `<div class="spa-result bad">❌ ${ui.esc(err.message || '导入失败')}</div>`;
        } finally {
          importBtn.disabled = false;
          importBtn.textContent = '开始导入';
        }
      });

      root.querySelector('#spa-import-clear')?.addEventListener('click', () => {
        const el = root.querySelector('#spa-import-text');
        if (el) el.value = '';
        resultBox.innerHTML = '';
      });

      /* ---- 单条保存 ---- */
      let editingId = '';
      const pick = (s) => (root.querySelector(s)?.value || '').trim();

      root.querySelector('#spa-save')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const body = {
          company: pick('#f-company'),
          shortName: pick('#f-shortName'),
          logo: pick('#f-logo'),
          category: pick('#f-category'),
          kind: pick('#f-kind'),
          industry: pick('#f-industry'),
          portal: pick('#f-portal'),
          portalNote: pick('#f-portalNote'),
          difficulty: pick('#f-difficulty'),
          cycle: pick('#f-cycle'),
          requirements: pick('#f-requirements'),
          materials: pick('#f-materials'),
          scope: pick('#f-scope'),
          flow: pick('#f-flow'),
          source: pick('#f-source'),
          note: pick('#f-note'),
        };
        if (!body.company) return ui.toast('企业全称必填', 'err');

        btn.disabled = true;
        const old = btn.textContent;
        btn.textContent = '保存中…';
        try {
          if (editingId) {
            await service.adminSupplierUpdate(editingId, body);
            ui.toast('已更新', 'ok');
          } else {
            await service.adminSupplierCreate(body);
            ui.toast('已新增', 'ok');
          }
          ctx.nav('#/admin-suppliers');
        } catch (err) {
          ui.toast(err.message || '保存失败', 'err');
          btn.disabled = false;
          btn.textContent = old;
        }
      });

      root.querySelector('#spa-reset')?.addEventListener('click', () => {
        editingId = '';
        ['#f-company', '#f-shortName', '#f-industry', '#f-portal', '#f-portalNote', '#f-cycle',
         '#f-requirements', '#f-materials', '#f-scope', '#f-flow', '#f-source', '#f-note']
          .forEach((s) => {
            const el = root.querySelector(s);
            if (el) el.value = '';
          });
        const hint = root.querySelector('#spa-edit-hint');
        if (hint) hint.textContent = '';
        ui.toast('已清空', 'ok');
      });

      /* ---- 列表 ---- */
      const listBox = root.querySelector('#spa-list');
      if (listBox) listBox.innerHTML = renderList();

      root.querySelector('#spa-search')?.addEventListener('input', (e) => {
        if (listBox) listBox.innerHTML = renderList(e.target.value || '');
      });

      /* ---- 编辑 / 删除 ---- */
      listBox?.addEventListener('click', async (e) => {
        const ed = e.target.closest('[data-edit]');
        const dl = e.target.closest('[data-del]');

        if (ed) {
          const x = items.find((i) => i.id === ed.dataset.edit);
          if (!x) return;
          editingId = x.id;
          const set = (s, v) => {
            const el = root.querySelector(s);
            if (el) el.value = v || '';
          };
          set('#f-company', x.company);
          set('#f-shortName', x.shortName);
          set('#f-logo', x.logo || '');
          set('#f-category', x.category);
          set('#f-kind', x.kind || 'supplier');
          set('#f-industry', x.industry);
          set('#f-portal', x.portal);
          set('#f-portalNote', x.portalNote);
          set('#f-difficulty', x.difficulty);
          set('#f-cycle', x.cycle);
          set('#f-requirements', (x.requirements || []).join(';'));
          set('#f-materials', (x.materials || []).join(';'));
          set('#f-scope', (x.scope || []).join(';'));
          set('#f-flow', (x.flow || []).join(';'));
          set('#f-source', x.source);
          set('#f-note', x.note);

          const hint = root.querySelector('#spa-edit-hint');
          if (hint) hint.textContent = `正在编辑：${x.company}`;

          // 切到单条面板
          root.querySelectorAll('.spa-tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === 'single'));
          root.querySelectorAll('.spa-panel').forEach((p) => p.classList.toggle('hide', p.dataset.panel !== 'single'));
          root.querySelector('#spa-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        if (dl) {
          const x = items.find((i) => i.id === dl.dataset.del);
          const ok = await ui.confirmDialog({
            title: '删除这条入库资料',
            message: `确定删除「${x?.company || ''}」？前台会立即下架。`,
            danger: true,
            okText: '删除',
          });
          if (!ok) return;
          try {
            await service.adminSupplierRemove(dl.dataset.del);
            ui.toast('已删除', 'ok');
            ctx.nav('#/admin-suppliers');
          } catch (err) {
            ui.toast(err.message || '删除失败', 'err');
          }
        }
      });
    },
  };
}

export default { renderAdminSuppliers };
