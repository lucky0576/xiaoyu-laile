/**
 * 小鱼来了 — AI 培训 · 管理端
 *
 * 路由：#/admin-training
 *
 * 两条线：
 *   ① 机构合作（主）—— 产学融合的合作意向，按 新线索→已沟通→方案中→已签约→已流失 跟进
 *   ② 学员报名（次）—— 个人报名，按 新线索→已联系→已报名→未成 跟进
 *
 * 两个 tab 分开看，因为字段和跟进节奏不同：
 *   机构要谈模式与分账，学员只要确认班型与时间。
 */
import { service } from './api.js';
import * as ui from './ui.js';

const PARTNER_STATUS_LABEL = {
  new: '新线索',
  contacted: '已沟通',
  proposal: '方案中',
  signed: '已签约',
  lost: '已流失',
};

const ENROLL_STATUS_LABEL = {
  new: '新线索',
  contacted: '已联系',
  enrolled: '已报名',
  lost: '未成',
};

const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export async function renderAdminTraining(ctx) {
  if (!ctx.state.user?.isAdmin) {
    return {
      title: '需要管理员权限',
      content:
        '<div class="page"><div class="sp-empty"><div class="sp-empty-ico">🔒</div>'
        + '<div class="sp-empty-t">这个页面只有管理员能打开</div></div></div>',
      showBack: true,
    };
  }

  const [pr, er] = await Promise.all([
    service.adminTrainingPartners().catch(() => null),
    service.adminTrainingList().catch(() => null),
  ]);

  const pd = pr?.data || pr || {};
  const partners = pd.items || [];
  const pStats = pd.stats || {};

  const ed = er?.data || er || {};
  const enrolls = ed.items || [];
  const eStats = ed.stats || {};

  /* ---------- 卡片 ---------- */
  const partnerCard = (x) => `
    <div class="spa-row" data-id="${ui.esc(x.id)}">
      <div class="spa-row-main">
        <div class="spa-row-name">${ui.esc(x.org)}</div>
        <div class="trm-sub">
          <span class="trm-chip">${ui.esc(x.orgTypeLabel || '其他')}</span>
          <span class="trm-chip">${ui.esc(x.intentLabel || '')}</span>
          ${x.city ? `<span>${ui.esc(x.city)}</span>` : ''}
          <span>${fmtTime(x.createdAt)}</span>
        </div>
        <div class="trm-contact">
          ${ui.esc(x.contact)}${x.title ? ` · ${ui.esc(x.title)}` : ''} ·
          <a href="tel:${ui.esc(x.phone)}">${ui.esc(x.phone)}</a>
        </div>
        ${x.message ? `<div class="trm-msg">${ui.esc(x.message)}</div>` : ''}
        ${
          x.adminNote
            ? `<div class="trm-note">📝 ${ui.esc(x.adminNote)}</div>`
            : ''
        }
      </div>
      <div class="spa-row-acts trm-acts">
        <select class="input trm-select" data-status="${ui.esc(x.id)}" data-kind="partner">
          ${Object.entries(PARTNER_STATUS_LABEL)
            .map(
              ([k, v]) =>
                `<option value="${k}" ${x.status === k ? 'selected' : ''}>${v}</option>`,
            )
            .join('')}
        </select>
        <button class="btn btn-sm" data-note="${ui.esc(x.id)}" data-kind="partner" type="button">备注</button>
        <button class="btn btn-sm" data-del="${ui.esc(x.id)}" data-kind="partner" type="button">删除</button>
      </div>
    </div>`;

  const enrollCard = (x) => `
    <div class="spa-row" data-id="${ui.esc(x.id)}">
      <div class="spa-row-main">
        <div class="spa-row-name">${ui.esc(x.name)}</div>
        <div class="trm-sub">
          <span class="trm-chip">${ui.esc(x.intentLabel || '未指定')}</span>
          ${x.city ? `<span>${ui.esc(x.city)}</span>` : ''}
          <span>${fmtTime(x.createdAt)}</span>
        </div>
        <div class="trm-contact">
          <a href="tel:${ui.esc(x.phone)}">${ui.esc(x.phone)}</a>
        </div>
        ${x.message ? `<div class="trm-msg">${ui.esc(x.message)}</div>` : ''}
        ${x.adminNote ? `<div class="trm-note">📝 ${ui.esc(x.adminNote)}</div>` : ''}
      </div>
      <div class="spa-row-acts trm-acts">
        <select class="input trm-select" data-status="${ui.esc(x.id)}" data-kind="enroll">
          ${Object.entries(ENROLL_STATUS_LABEL)
            .map(([k, v]) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${v}</option>`)
            .join('')}
        </select>
        <button class="btn btn-sm" data-note="${ui.esc(x.id)}" data-kind="enroll" type="button">备注</button>
        <button class="btn btn-sm" data-del="${ui.esc(x.id)}" data-kind="enroll" type="button">删除</button>
      </div>
    </div>`;

  const statBar = (stats, labels) => `
    <div class="trm-stats">
      ${Object.entries(labels)
        .map(
          ([k, v]) => `<div class="trm-stat">
          <div class="trm-stat-n">${stats[k] || 0}</div>
          <div class="trm-stat-l">${v}</div>
        </div>`,
        )
        .join('')}
    </div>`;

  const html = `
  <div class="page trm-page">

    <div class="spa-head">
      <h1 class="spa-title">AI 培训 · 管理</h1>
      <div class="spa-sub">
        机构合作 <b>${pStats.total || 0}</b> 条 · 学员报名 <b>${eStats.total || 0}</b> 条
      </div>
    </div>

    <div class="spa-tabs" id="trm-tabs">
      <button class="spa-tab on" data-tab="partner" type="button">
        机构合作（${pStats.total || 0}）${pStats.new ? `<i class="trm-dot">${pStats.new}</i>` : ''}
      </button>
      <button class="spa-tab" data-tab="enroll" type="button">
        学员报名（${eStats.total || 0}）${eStats.new ? `<i class="trm-dot">${eStats.new}</i>` : ''}
      </button>
    </div>

    <!-- 机构合作 -->
    <section class="spa-panel" data-panel="partner">
      ${statBar(pStats, PARTNER_STATUS_LABEL)}
      <div class="spa-search">
        <input class="input" id="trm-q-partner" placeholder="搜索机构名 / 联系人 / 电话 / 意向…">
      </div>
      <div id="trm-list-partner">
        ${
          partners.length
            ? partners.map(partnerCard).join('')
            : '<div class="spa-empty">还没有机构提交合作意向</div>'
        }
      </div>
    </section>

    <!-- 学员报名 -->
    <section class="spa-panel hide" data-panel="enroll">
      ${statBar(eStats, ENROLL_STATUS_LABEL)}
      <div class="spa-search">
        <input class="input" id="trm-q-enroll" placeholder="搜索姓名 / 电话 / 班型…">
      </div>
      <div id="trm-list-enroll">
        ${
          enrolls.length
            ? enrolls.map(enrollCard).join('')
            : '<div class="spa-empty">还没有学员报名</div>'
        }
      </div>
    </section>
  </div>`;

  return {
    title: 'AI 培训 · 管理',
    content: html,
    showBack: true,
    async mount(root) {
      /* ---- tab ---- */
      root.querySelector('#trm-tabs')?.addEventListener('click', (e) => {
        const t = e.target.closest('.spa-tab');
        if (!t) return;
        root.querySelectorAll('.spa-tab').forEach((x) => x.classList.toggle('on', x === t));
        root.querySelectorAll('.spa-panel').forEach((p) => {
          p.classList.toggle('hide', p.dataset.panel !== t.dataset.tab);
        });
      });

      /* ---- 搜索（本地过滤，数据量不大）---- */
      const bindSearch = (inputSel, listSel, dataArr, cardFn) => {
        const input = root.querySelector(inputSel);
        const list = root.querySelector(listSel);
        if (!input || !list) return;
        input.addEventListener('input', () => {
          const q = (input.value || '').trim().toLowerCase();
          const rows = dataArr.filter((x) => {
            if (!q) return true;
            return [x.org, x.contact, x.phone, x.city, x.intentLabel, x.message, x.name, x.orgTypeLabel]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q));
          });
          list.innerHTML = rows.length
            ? rows.map(cardFn).join('')
            : '<div class="spa-empty">没有匹配的记录</div>';
        });
      };
      bindSearch('#trm-q-partner', '#trm-list-partner', partners, partnerCard);
      bindSearch('#trm-q-enroll', '#trm-list-enroll', enrolls, enrollCard);

      /* ---- 改状态 ---- */
      root.addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-status]');
        if (!sel) return;
        const kind = sel.dataset.kind;
        const id = sel.dataset.status;
        const status = sel.value;
        sel.disabled = true;
        try {
          if (kind === 'partner') await service.adminTrainingPartnerUpdate(id, { status });
          else await service.adminTrainingUpdate(id, { status });
          ui.toast('状态已更新', 'ok');
        } catch (err) {
          ui.toast(err.message || '更新失败', 'err');
        } finally {
          sel.disabled = false;
        }
      });

      /* ---- 备注 ---- */
      root.addEventListener('click', async (e) => {
        const noteBtn = e.target.closest('[data-note]');
        const delBtn = e.target.closest('[data-del]');

        if (noteBtn) {
          const kind = noteBtn.dataset.kind;
          const id = noteBtn.dataset.note;
          const arr = kind === 'partner' ? partners : enrolls;
          const cur = arr.find((x) => x.id === id);
          const v = await ui.promptDialog({
            title: '跟进备注',
            label: '记录这次沟通的结论（下一棒看的就是它）',
            value: cur?.adminNote || '',
            multiline: true,
            okText: '保存',
          });
          if (v === null || v === undefined) return;
          try {
            if (kind === 'partner') await service.adminTrainingPartnerUpdate(id, { adminNote: v });
            else await service.adminTrainingUpdate(id, { adminNote: v });
            ui.toast('备注已保存', 'ok');
            ctx.nav('#/admin-training');
          } catch (err) {
            ui.toast(err.message || '保存失败', 'err');
          }
        }

        if (delBtn) {
          const kind = delBtn.dataset.kind;
          const id = delBtn.dataset.del;
          const arr = kind === 'partner' ? partners : enrolls;
          const cur = arr.find((x) => x.id === id);
          const label = kind === 'partner' ? cur?.org : cur?.name;
          const ok = await ui.confirmDialog({
            title: '删除记录',
            message: `确定删除「${label || ''}」这条？删除后不可恢复。`,
            danger: true,
            okText: '删除',
          });
          if (!ok) return;
          try {
            if (kind === 'partner') await service.adminTrainingPartnerRemove(id);
            else await service.adminTrainingRemove(id);
            ui.toast('已删除', 'ok');
            ctx.nav('#/admin-training');
          } catch (err) {
            ui.toast(err.message || '删除失败', 'err');
          }
        }
      });
    },
  };
}

export default { renderAdminTraining };
