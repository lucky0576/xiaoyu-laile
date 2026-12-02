# -*- coding: utf-8 -*-
"""
任务 2（前端）：
1. views-services：拿货价按年度会员显隐
2. 新增 #/admin-members 年度会员管理页
3. app.js 注册路由
4. 管理员首页加入口
"""
import io

# ============ ① views-services：计算 isAnnual + 门禁 ============
p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

old_head = """export function renderServices(ctx) {
  /* 按年化价格从低到高排：客户从上往下看，是「从小到大」的采购阶梯 */"""
new_head = """export function renderServices(ctx) {
  /* 服务商拿货价只对年度会员开放 */
  const isAnnual = Boolean(ctx?.state?.user?.annualMember);

  /* 按年化价格从低到高排：客户从上往下看，是「从小到大」的采购阶梯 */"""
assert old_head in s, 'renderServices head not found'
s = s.replace(old_head, new_head, 1)

old_prices = """          <div class="svc-rs-prices">
            <div class="svc-rs-col"><span>3 个月</span><b>${ui.esc(p.m3)}</b></div>
            <div class="svc-rs-col"><span>6 个月</span><b>${ui.esc(p.m6)}</b></div>
            <div class="svc-rs-col year"><span>1 年</span><b>${ui.esc(p.y1)}</b></div>
          </div>
          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想申请成为服务商，拿【${p.name}】的货`)}">
            申请成为服务商
          </a>"""
new_prices = """          <div class="svc-rs-prices${isAnnual ? '' : ' svc-rs-locked'}">
            <div class="svc-rs-col"><span>3 个月</span><b>${isAnnual ? ui.esc(p.m3) : '🔒'}</b></div>
            <div class="svc-rs-col"><span>6 个月</span><b>${isAnnual ? ui.esc(p.m6) : '🔒'}</b></div>
            <div class="svc-rs-col year"><span>1 年</span><b>${isAnnual ? ui.esc(p.y1) : '🔒'}</b></div>
          </div>
          ${
            isAnnual
              ? `<a class="btn btn-primary btn-block mt12"
                   href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(`我想申请成为服务商，拿【${p.name}】的货`)}">
                   申请成为服务商
                 </a>`
              : `<a class="btn btn-outline btn-block mt12" href="#/services" data-scroll="svc-sub">
                   🔒 成为年度会员后可见拿货价
                 </a>`
          }"""
assert old_prices in s, 'reseller prices block not found'
s = s.replace(old_prices, new_prices, 1)

# 区块引导语按身份改写
old_intro = """    <div class="svc-section-sub">
      仅对<b>签约服务商</b>开放。签约后按以下折扣从平台拿货，
      再自行定价卖给终端客户，差价即你的利润。
      拿货周期越长，折扣越低。
    </div>"""
new_intro = """    <div class="svc-section-sub">
      仅对<b>签约服务商</b>开放。签约后按以下折扣从平台拿货，
      再自行定价卖给终端客户，差价即你的利润。
      拿货周期越长，折扣越低。
      ${
        isAnnual
          ? '<br><span style="color:#15803d;font-weight:700">✓ 你是年度会员，拿货价已解锁</span>'
          : '<br><span style="color:#9a3412;font-weight:700">🔒 拿货价为年度会员专享，购买任意年付订阅后自动解锁</span>'
      }
    </div>"""
assert old_intro in s, 'reseller intro not found'
s = s.replace(old_intro, new_intro, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① views-services 门禁已加')

# ============ ② 新建管理员页 ============
admin_page = '''/**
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
  }, 0);

  return { title: '年度会员管理', content: html, showBack: true };
}
'''
io.open('public/static/views-admin-members.js', 'w', encoding='utf-8', newline='').write(admin_page)
print('② views-admin-members.js 已创建')
