/**
 * 小鱼来了 — 公众号内容排产（方案 B：服务号每月 4 期主题精选）
 *
 * 路由：#/admin-wechat-issue
 *
 * 核心思路：
 *   服务号一个月只有 4 次群发机会，这是稀缺资源，不能随机堆 8 条。
 *   所以固定 4 个主题、固定时间窗：
 *     第 1 期 政策月报（每月 1—5 日）   —— 企业最关心能拿多少钱
 *     第 2 期 商机速递（每月 8—12 日）  —— 帮企业找订单
 *     第 3 期 项目精选（每月 15—20 日） —— 吸引投资人和服务商
 *     第 4 期 月末盘点（每月 22—28 日） —— 展示生态与专业度
 *
 * 页面做的事：把这个月的 4 期排出来，标出哪期该发、哪期已发，
 * 每期点开就是 8 篇现成图文，复制粘贴到公众号后台即可。
 */

import { service, store } from './api.js';
import * as ui from './ui.js';

const THEME_ICON = { policy: '💰', business: '📑', project: '🚀', review: '📊' };
const THEME_COLOR = { policy: '#e0518f', business: '#0f7b8a', project: '#1a6dff', review: '#7c5cf0' };

const STATUS_TEXT = { done: '已发布', pending: '待发布', overdue: '已逾期' };

export async function renderAdminWechatIssue(ctx) {
  const me = store.user;
  if (!me || !me.isAdmin) {
    return {
      title: '公众号排产',
      content: `<div class="page">${ui.emptyState('⛔', me ? '需要管理员权限' : '需要管理员登录')}</div>`,
      showBack: true,
    };
  }

  const now = new Date();
  const [planRes, limitsRes] = await Promise.all([
    service.adminWechatPlan({ year: now.getFullYear(), month: now.getMonth() + 1 }).catch(() => null),
    service.wechatPublishLimits().catch(() => null),
  ]);

  let plan = planRes || { year: now.getFullYear(), month: now.getMonth() + 1, issues: [], summary: {} };
  const limits = limitsRes || {};
  const cur = limits.current || {};

  const html = `
  <div class="page wxi-page">
    <div class="wxi-hero">
      <div class="wxi-hero-t">公众号月度排产</div>
      <div class="wxi-hero-s">
        服务号每月 4 期 × 8 篇 = ${(plan.summary && plan.summary.monthlyCapacity) || 32} 篇额度 ·
        每一期都是稀缺资源，主题化编排
      </div>
    </div>

    <div class="wxi-warn">
      <div class="wxi-warn-t">⚠️ 当前公众号状态</div>
      <div class="wxi-warn-s" style="margin-top:6px;padding-top:0;border:0;">
        账号类型：<b>${ui.esc(cur.accountType || '服务号')}</b> ·
        微信认证：<b>${cur.verified ? '已认证' : '未认证'}</b> ·
        可调群发接口：<b>${cur.canMassSend ? '是' : '否'}</b>
        <br>
        ${cur.verified
          ? '已认证，可接群发接口（每月 4 次）。'
          : '未认证期间群发接口不可用，请在本页生成内容后，手动复制到公众号后台发布。'}
      </div>
    </div>

    <div class="wxi-month-head">
      <button class="wxi-nav" id="wxi-prev">‹ 上月</button>
      <span class="wxi-month" id="wxi-month">${plan.year} 年 ${plan.month} 月</span>
      <button class="wxi-nav" id="wxi-next">下月 ›</button>
      <span class="wxi-sum" id="wxi-sum"></span>
    </div>

    <div class="wxi-plan" id="wxi-plan"></div>

    <div class="wxi-foot">
      发布时间由你决定。建议按上表的时间窗发，让读者形成习惯；
      每期发布后点「标记已发布」，系统会记录并在下个月排产时避开这 8 条。
    </div>
  </div>`;

  return {
    title: '公众号排产',
    content: html,
    showBack: true,
    async mount(root) {
      let curPlan = plan;

      const renderPlan = (p) => {
        curPlan = p;
        const s = p.summary || {};
        root.querySelector('#wxi-month').textContent = `${p.year} 年 ${p.month} 月`;
        const sumEl = root.querySelector('#wxi-sum');
        sumEl.innerHTML = `已发 <b>${s.done || 0}</b> / 待发 <b>${s.pending || 0}</b>`
          + (s.overdue ? ` / <b class="over">逾期 ${s.overdue}</b>` : '');

        root.querySelector('#wxi-plan').innerHTML = (p.issues || [])
          .map((it) => {
            const t = it.theme;
            const color = THEME_COLOR[t.key] || '#1a6dff';
            const st = it.status;
            const head = it.preview && it.preview.headline;
            const others = (it.preview && it.preview.others) || [];
            return `<div class="wxi-issue ${st}" data-theme="${ui.esc(t.key)}" data-date="${ui.esc(it.suggestedDate)}">
              <div class="wxi-issue-head">
                <span class="wxi-issue-no" style="background:${color}">第 ${t.no} 期</span>
                <span class="wxi-issue-name">${THEME_ICON[t.key] || ''} ${ui.esc(t.name)}</span>
                <span class="wxi-issue-status ${st}">${STATUS_TEXT[st] || st}</span>
              </div>
              <div class="wxi-issue-sub">${ui.esc(t.subtitle)} · 建议 ${ui.esc(it.suggestedDate)}</div>
              ${
                st === 'done'
                  ? `<div class="wxi-issue-done">已于 ${ui.esc(String(it.publishedAt || '').slice(0, 10))} 发布，
                     共 ${it.publishedItems || 0} 篇</div>`
                  : head
                    ? `<div class="wxi-issue-body">
                        <div class="wxi-issue-line"><span class="wxi-mini">头条</span>
                          <span class="wxi-issue-t">${ui.esc(head.title)}</span></div>
                        <div class="wxi-issue-line dim"><span class="wxi-mini sub">次条</span>
                          <span>${others.slice(0, 6).map((o) => ui.esc(o.categoryName)).join(' / ')}</span></div>
                       </div>
                       <div class="wxi-issue-ops">
                         <button class="wxi-op primary" data-act="open">生成这一期</button>
                         <button class="wxi-op" data-act="mark">标记已发布</button>
                       </div>`
                    : `<div class="wxi-issue-body dim">选品失败，请稍后重试</div>`
              }
              <div class="wxi-issue-why">${ui.esc(t.why)}</div>
            </div>`;
          })
          .join('');
      };

      renderPlan(curPlan);

      /* 月份切换 */
      const loadMonth = async (y, m) => {
        ui.showLoading('加载中…');
        try {
          const p = await service.adminWechatPlan({ year: y, month: m });
          renderPlan(p);
        } catch (err) {
          ui.toast(err.message || '加载失败', 'err');
        } finally {
          ui.hideLoading();
        }
      };
      root.querySelector('#wxi-prev')?.addEventListener('click', () => {
        let y = curPlan.year, m = curPlan.month - 1;
        if (m < 1) { m = 12; y -= 1; }
        loadMonth(y, m);
      });
      root.querySelector('#wxi-next')?.addEventListener('click', () => {
        let y = curPlan.year, m = curPlan.month + 1;
        if (m > 12) { m = 1; y += 1; }
        loadMonth(y, m);
      });

      /* 期操作 */
      root.querySelector('#wxi-plan')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const card = btn.closest('.wxi-issue');
        const theme = card.dataset.theme;
        const date = card.dataset.date;
        const themeCfg = (curPlan.issues || []).find((x) => x.theme.key === theme)?.theme || {};

        if (btn.dataset.act === 'open') {
          await openIssue(root, theme, date, themeCfg);
          return;
        }
        if (btn.dataset.act === 'mark') {
          const ok = await ui.confirmDialog({
            title: `标记「${themeCfg.name || theme}」已发布`,
            message: '标记后这一期的 8 条在后续排产时会被避开。',
            okText: '确认标记',
            cancelText: '取消',
          });
          if (!ok) return;
          btn.disabled = true;
          try {
            const detail = await service.adminWechatIssue({ size: 8, theme, date });
            const arts = [detail.headline, ...(detail.others || [])].filter(Boolean);
            await service.adminWechatMark({
              date,
              themeKey: theme,
              themeName: themeCfg.name || theme,
              items: arts.map((a) => ({ id: a.id, category: a.category, title: a.title })),
              channel: 'manual',
            });
            ui.toast('已标记', 'ok');
            await loadMonth(curPlan.year, curPlan.month);
          } catch (err) {
            ui.toast(err.message || '标记失败', 'err');
            btn.disabled = false;
          }
        }
      });

      /* 打开一期：拉完整 HTML */
      async function openIssue(r, theme, date, themeCfg) {
        ui.showLoading('生成图文…');
        let detail = null;
        try {
          detail = await service.adminWechatIssue({ size: 8, theme, date });
        } catch (err) {
          ui.hideLoading();
          ui.toast(err.message || '生成失败', 'err');
          return;
        } finally {
          ui.hideLoading();
        }
        const arts = [detail.headline, ...(detail.others || [])].filter(Boolean);

        const modal = document.createElement('div');
        modal.className = 'wxi-modal';
        modal.innerHTML = `
          <div class="wxi-modal-box">
            <div class="wxi-modal-bar">
              <span>${ui.esc(themeCfg.name || theme)} · ${arts.length} 篇</span>
              <button class="wxi-op" data-x="copyall">复制整期纯文本</button>
              <button class="wxi-op" data-x="close">关闭</button>
            </div>
            <div class="wxi-modal-body">
              <div class="wxi-arts">
                ${arts
                  .map(
                    (a, i) => `<div class="wxi-art" data-i="${i}">
                    <div class="wxi-art-head">
                      <span class="wxi-mini">${i === 0 ? '头条' : '次条 ' + i}</span>
                      <span class="wxi-art-cat">${ui.esc(a.categoryName)}</span>
                      <button class="wxi-op primary" data-x="copy" data-i="${i}">复制这篇</button>
                    </div>
                    <div class="wxi-art-t">${ui.esc(a.title)}</div>
                    <div class="wxi-art-d">${ui.esc(a.digest)}</div>
                    <div class="wxi-art-render">${a.html}</div>
                  </div>`,
                  )
                  .join('')}
              </div>
            </div>
          </div>`;
        document.body.appendChild(modal);

        const close = () => modal.remove();
        modal.addEventListener('click', (e) => {
          if (e.target === modal) close();
          const b = e.target.closest('[data-x]');
          if (!b) return;
          if (b.dataset.x === 'close') return close();
          if (b.dataset.x === 'copy') {
            const a = arts[Number(b.dataset.i)];
            if (!a) return;
            copyRich(a.html).then((ok) => {
              ui.toast(ok ? '已复制，去公众号后台粘贴' : '复制失败，请手动全选', ok ? 'ok' : 'err');
            });
          }
          if (b.dataset.x === 'copyall') {
            const text = arts
              .map((a, i) => `${i + 1}. [${a.categoryName}] ${a.title}\n${a.digest}\n${a.url}`)
              .join('\n\n');
            copyText(text).then((ok) => ui.toast(ok ? '整期已复制' : '复制失败', ok ? 'ok' : 'err'));
          }
        });
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* 剪贴板                                                              */
/* ------------------------------------------------------------------ */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * 富文本复制：同时写 text/html 与 text/plain。
 * 公众号编辑器只接受「粘贴时的富文本」，所以必须走 text/html。
 */
async function copyRich(html) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch {
    /* 回退 */
  }
  return false;
}

export default { renderAdminWechatIssue };
