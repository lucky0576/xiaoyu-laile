/**
 * 后台：算力服务器投资 · 咨询留资线索
 *
 * 接口：GET    /api/admin/suansuan/leads
 *       PUT    /api/admin/suansuan/leads/:id/status  { status: new|contacted|done|lost }
 *       DELETE /api/admin/suansuan/leads/:id
 */
import * as ui from './ui.js';
import { api } from './api.js';

const STATUS_LABEL = { new: '待联系', contacted: '已联系', done: '已完成', lost: '已流失' };
const STATUS_TONE = { new: 'warn', contacted: 'accent', done: 'ok', lost: 'gray' };
const INTENT_LABEL = { 'single-card': '单卡采购托管', branch: '区域分公司合作', other: '其他 / 想先了解', buy: '立即购买' };

function fmtTime(v) {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function rowHtml(x) {
  const st = x.status || 'new';
  const intent = INTENT_LABEL[x.intent] || x.intentLabel || '单卡采购托管';
  return `<div class="fzl-row" data-id="${ui.esc(x.id)}">
    <div class="fzl-head">
      <span class="fzl-kind visit">⚡ ${ui.esc(intent)}</span>
      <b class="fzl-name">${ui.esc(x.name || '')}</b>
      <span class="badge ${STATUS_TONE[st] || 'gray'} fzl-status">${STATUS_LABEL[st] || st}</span>
    </div>
    <div class="fzl-line">📞 <a href="tel:${ui.esc(x.phone || '')}">${ui.esc(x.phone || '')}</a></div>
    ${x.company ? `<div class="fzl-line">🏢 ${ui.esc(x.company)}</div>` : ''}
    ${x.cards ? `<div class="fzl-line">🖥️ 购买数量：<b>${ui.esc(String(x.cards))}</b> 张${x.amount ? ` · 购买金额 <b>${Number(x.amount).toLocaleString('zh-CN')}</b> 元` : ''}${x.monthlyReturn ? ` · 每月回报 <b>${Number(x.monthlyReturn).toLocaleString('zh-CN')}</b> 元` : ''}</div>` : ''}
    ${x.email ? `<div class="fzl-line">📧 邮箱：${ui.esc(x.email)} · ${x.emailSent ? '✅ 合同已发邮箱' : '⚠️ 未发出'}</div>` : ''}
    ${x.orderNo ? `<div class="fzl-line">📄 合同编号：ZSGP-CG-${ui.esc(x.orderNo)} / GPKJ-TG-${ui.esc(x.orderNo)}</div>` : ''}
    ${x.message ? `<div class="fzl-line">📝 ${ui.esc(x.message)}</div>` : ''}
    <div class="fzl-time">${ui.esc(fmtTime(x.createdAt))}${x.userId ? ' · 已登录用户' : ''}</div>
    ${x.hasContract ? `<div class="fzl-actions"><a class="btn btn-sm btn-primary" href="#/suansuan-contract?id=${encodeURIComponent(x.id)}">📄 查看合同</a></div>` : ''}
    <div class="fzl-actions">
      ${['contacted', 'done', 'lost']
        .map(
          (s) =>
            `<button class="btn btn-sm ${s === st ? 'btn-primary' : ''}" type="button" data-set-status="${s}" data-id="${ui.esc(x.id)}">${STATUS_LABEL[s]}</button>`,
        )
        .join('')}
      <button class="btn btn-sm" type="button" data-del-id="${ui.esc(x.id)}">删除</button>
    </div>
  </div>`;
}

export async function renderAdminSuansuan(ctx) {
  if (!ctx.requireLogin || !ctx.requireLogin()) return { title: '算力服务器投资线索', content: '', showBack: true };
  if (!ctx.state.user?.isAdmin) {
    return { title: '算力服务器投资线索', content: ui.emptyState('🔒', '仅管理员可查看'), showBack: true };
  }

  let items = [];
  let stats = {};
  let error = '';
  try {
    const r = await api.get('/api/admin/suansuan/leads');
    items = r.items || [];
    stats = r.stats || {};
  } catch (err) {
    error = err.message || '读取失败';
  }

  const html = `<div class="page fzl-page">
    <div class="card card-pad mb12">
      <div class="strong">算力服务器投资 · 咨询留资</div>
      <div class="tiny dim mt4">共 ${stats.total || 0} 条</div>
      <div class="row wrap gap6 mt8">
        ${Object.keys(STATUS_LABEL)
          .map((k) => `<span class="badge ${STATUS_TONE[k]}">${STATUS_LABEL[k]} ${stats.byStatus?.[k] || 0}</span>`)
          .join('')}
      </div>
      <div class="tiny dim mt8">来自专题页 #/suansuan 的咨询登记（姓名 / 电话 / 意向 / 备注）；请及时电话联系并更新状态。</div>
    </div>
    ${error ? ui.emptyState('⚠️', error) : ''}
    <div class="fzl-list">
      ${items.length ? items.map(rowHtml).join('') : ui.emptyState('📭', '还没有咨询登记')}
    </div>
  </div>`;

  return {
    title: '算力服务器投资线索',
    content: html,
    showBack: true,
    mount(root) {
      root.querySelectorAll('[data-del-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.delId;
          if (!id || btn.disabled) return;
          if (!window.confirm('确定删除这条线索吗？删除后不可恢复。')) return;
          btn.disabled = true;
          try {
            await api.del(`/api/admin/suansuan/leads/${encodeURIComponent(id)}`);
            ui.toast('已删除', 'ok');
            btn.closest('.fzl-row')?.remove();
          } catch (err) {
            ui.toast(err.message || '删除失败', 'err');
            btn.disabled = false;
          }
        });
      });

      root.querySelectorAll('[data-set-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.id;
          const status = btn.dataset.setStatus;
          if (!id || !status || btn.disabled) return;
          btn.disabled = true;
          try {
            await api.put(`/api/admin/suansuan/leads/${encodeURIComponent(id)}/status`, { status });
            ui.toast(`已标为「${STATUS_LABEL[status] || status}」`, 'ok');
            const row = btn.closest('.fzl-row');
            if (row) {
              const badge = row.querySelector('.fzl-status');
              if (badge) {
                badge.textContent = STATUS_LABEL[status] || status;
                badge.className = `badge ${STATUS_TONE[status] || 'gray'} fzl-status`;
              }
              row.querySelectorAll('[data-set-status]').forEach((b) => {
                b.classList.toggle('btn-primary', b.dataset.setStatus === status);
                b.disabled = false;
              });
            }
          } catch (err) {
            ui.toast(err.message || '更新失败', 'err');
            btn.disabled = false;
          }
        });
      });
    },
  };
}

export default { renderAdminSuansuan };
