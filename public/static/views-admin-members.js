/**
 * 小鱼来了 — 年度会员管理（#/admin-members）
 *
 * 年度会员 = 购买任意一档「年付」订阅的客户。
 * 开通后可查看服务商拿货价（#/services 底部的渠道专享价）。
 *
 * 因为订阅走对公转账 + 人工开通，所以这里由管理员手动标记。
 */
import * as ui from './ui.js';
import { service, isLoggedIn } from './api.js';

export async function renderAdminMembers(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/admin-members');
    return { title: '年度会员管理', content: '<div class="page"></div>' };
  }
  if (!ctx.state.user?.isAdmin) {
    return { title: '年度会员管理', content: ui.emptyState('🔒', '需要管理员权限'), showBack: true };
  }

  let items = [];
  let err = '';
  try {
    const r = await service.adminUsers({ page: 1, pageSize: 100 });
    items = r.items || [];
  } catch (e) {
    err = e?.message || '加载失败';
  }

  const annual = items.filter((u) => u.annualMember);

  const html = `<div class="page">
    <div class="card card-pad mb12">
      <div class="strong mb8">🎫 年度会员管理</div>
      <div class="small muted" style="line-height:1.8">
        购买任意一档<b>年付订阅</b>的客户在此标记为年度会员。
        开通后，该用户在企业服务页可查看<b>服务商拿货价</b>（渠道专享折扣）。
      </div>
      <div class="row gap8 mt12">
        <span class="badge">用户 ${items.length}</span>
        <span class="badge ok">年度会员 ${annual.length}</span>
      </div>
    </div>

    ${err ? `<div class="card card-pad mb12" style="color:#b91c1c">⚠️ ${ui.esc(err)}</div>` : ''}

    <div class="card card-pad">
      <div class="strong mb12">用户列表</div>
      ${
        items.length
          ? items
              .map(
                (u) => `<div class="am-row" data-uid="${ui.esc(u.id)}">
                  <div class="am-main">
                    <div class="am-name">
                      ${ui.esc(u.nickname || '未命名')}
                      ${u.annualMember ? '<span class="am-tag">年度会员</span>' : ''}
                      ${u.isAdmin ? '<span class="am-tag am-tag-admin">管理员</span>' : ''}
                      ${u.geoEnabled ? '<span class="am-tag">GEO 已开通</span>' : ''}
                    </div>
                    <div class="am-sub">
                      ${ui.esc(u.phone || u.email || '—')}
                      ${u.company ? ' · ' + ui.esc(u.company) : ''}
                      ${u.annualMember && u.annualMemberUntil ? ' · 到期 ' + ui.esc(String(u.annualMemberUntil).slice(0, 10)) : ''}
                    </div>
                  </div>
                  <button class="am-btn ${u.annualMember ? 'off' : ''}" type="button"
                          data-toggle="${ui.esc(u.id)}" data-on="${u.annualMember ? '1' : '0'}">
                    ${u.annualMember ? '取消年度会员' : '设为年度会员'}
                  </button>
                  <button class="am-btn ${u.geoEnabled ? 'off' : ''}" type="button"
                          data-geo="${ui.esc(u.id)}" data-on="${u.geoEnabled ? '1' : '0'}"
                          title="GEO 推广要调大模型，按次计费，默认关闭">
                    ${u.geoEnabled ? '关闭 GEO' : '开通 GEO'}
                  </button>
                </div>`,
              )
              .join('')
          : '<div class="small muted">暂无用户</div>'
      }
    </div>
  </div>`;

  setTimeout(() => {
    document.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.toggle;
        const nowOn = btn.dataset.on === '1';
        const next = !nowOn;
        btn.disabled = true;
        try {
          await service.adminSetAnnualMember(uid, {
            annualMember: next,
            annualPlan: next ? '年付订阅' : '',
            annualMemberUntil: next ? new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10) : '',
          });
          ui.toast(next ? '已设为年度会员' : '已取消年度会员', 'success');
          ctx.nav('#/admin-members');
        } catch (e) {
          ui.toast(e?.message || '操作失败', 'error');
          btn.disabled = false;
        }
      });
    });

    document.querySelectorAll('[data-geo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.geo;
        const nowOn = btn.dataset.on === '1';
        const next = !nowOn;
        btn.disabled = true;
        try {
          await service.adminSetGeo(uid, next);
          ui.toast(next ? '已开通 GEO 推广' : '已关闭 GEO 推广', 'success');
          ctx.nav('#/admin-members');
        } catch (e) {
          ui.toast(e?.message || '操作失败', 'error');
          btn.disabled = false;
        }
      });
    });
  }, 0);

  return { title: '年度会员管理', content: html, showBack: true };
}
