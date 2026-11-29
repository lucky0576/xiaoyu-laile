/**
 * 小鱼来了 — 公众号内容排产（双号矩阵）
 *
 * 路由：#/admin-wechat-issue
 *
 * 双号分工：
 *   服务号（小鱼来了AI）—— 做功能（网页授权登录、自定义分享），
 *     但群发每自然月只有 4 次 → 内容按「月度 4 期主题精选」编排
 *   订阅号 —— 做内容，每天 1 次群发 × 8 篇 → 按「每日 8 条」编排
 *
 * 页面提供：
 *   · 两个账号的排产视图（月度 / 每日）
 *   · 每期/每天点开就是现成图文，逐篇复制
 *   · 封面图一键生成（900×383 头条 + 200×200 次条），下载后上传公众号
 *   · 标记已发布 → 后续排产自动避开这些条目
 */

import { service, store } from './api.js';
import * as ui from './ui.js';
import * as cover from './wechat-cover.js';

const THEME_ICON = { policy: '💰', business: '📑', project: '🚀', review: '📊' };
const THEME_COLOR = { policy: '#e0518f', business: '#0f7b8a', project: '#1a6dff', review: '#7c5cf0' };

const SERVICE_STATUS = { done: '已发布', pending: '待发布', overdue: '已逾期' };
const SUB_STATUS = { done: '已发布', due: '今天待发', planned: '计划中', missed: '已错过' };

export async function renderAdminWechatIssue(ctx, query = {}) {
  const me = store.user;
  if (!me || !me.isAdmin) {
    return {
      title: '公众号排产',
      content: `<div class="page">${ui.emptyState('⛔', me ? '需要管理员权限' : '需要管理员登录')}</div>`,
      showBack: true,
    };
  }

  const now = new Date();
  let account = query.account === 'sub' ? 'sub' : 'svc';

  const [svcPlan, subPlan, accRes] = await Promise.all([
    service.adminWechatPlan({ year: now.getFullYear(), month: now.getMonth() + 1 }).catch(() => null),
    service.adminWechatDailyPlan({ days: 7 }).catch(() => null),
    service.wechatAccounts().catch(() => null),
  ]);

  let plan = svcPlan || { year: now.getFullYear(), month: now.getMonth() + 1, issues: [], summary: {} };
  let dplan = subPlan || { items: [], summary: {} };
  const acc = accRes || {};
  const svcAcc = acc.service || {};
  const subAcc = acc.subscription || {};

  const html = `
  <div class="page wxi-page">
    <div class="wxi-hero">
      <div class="wxi-hero-t">公众号内容排产</div>
      <div class="wxi-hero-s">服务号做功能（每月 4 期精选）· 订阅号做内容（每天 8 条）</div>
    </div>

    <!-- 双号状态 -->
    <div class="wxi-acc">
      <div class="wxi-acc-card ${svcAcc.configured ? 'on' : ''}">
        <div class="wxi-acc-t">服务号 ${svcAcc.configured ? '✔' : '（未配置）'}</div>
        <div class="wxi-acc-r">功能：网页授权登录 · 自定义分享</div>
        <div class="wxi-acc-l">群发每月 4 次 × 8 篇 = 32 篇/月</div>
        <div class="wxi-acc-id">${ui.esc(svcAcc.appIdMasked || '—')}</div>
      </div>
      <div class="wxi-acc-card ${subAcc.configured ? 'on' : ''}">
        <div class="wxi-acc-t">订阅号 ${subAcc.configured ? '✔' : '（待申请）'}</div>
        <div class="wxi-acc-r">内容：每天 1 次群发 × 8 篇</div>
        <div class="wxi-acc-l">每天 8 篇 = 240 篇/月</div>
        <div class="wxi-acc-id">${ui.esc(subAcc.appIdMasked || '未配置 WECHAT_SUB_APP_ID')}</div>
      </div>
    </div>

    <div class="wxi-tabs">
      <a class="wxi-tab ${account === 'svc' ? 'active' : ''}" data-acc="svc">服务号 · 月度 4 期</a>
      <a class="wxi-tab ${account === 'sub' ? 'active' : ''}" data-acc="sub">订阅号 · 每日 8 条</a>
    </div>

    <!-- 服务号：月度规划 -->
    <div class="wxi-panel ${account === 'svc' ? '' : 'hide'}" id="wxi-panel-svc">
      <div class="wxi-month-head">
        <button class="wxi-nav" id="wxi-prev">‹ 上月</button>
        <span class="wxi-month" id="wxi-month">${plan.year} 年 ${plan.month} 月</span>
        <button class="wxi-nav" id="wxi-next">下月 ›</button>
        <span class="wxi-sum" id="wxi-sum"></span>
      </div>
      <div class="wxi-plan" id="wxi-plan"></div>
      <div class="wxi-foot">
        服务号群发额度每月只有 4 次，每期都是稀缺资源。建议按上表时间窗发，
        让读者形成「月初看政策、月中看商机」的固定期待。每期发完点「标记已发布」，
        系统会记录并在后续排产时避开这 8 条。
      </div>
    </div>

    <!-- 订阅号：每日排产 -->
    <div class="wxi-panel ${account === 'sub' ? '' : 'hide'}" id="wxi-panel-sub">
      <div class="wxi-daily-head">
        <span class="wxi-daily-t">未来 7 天每日排产</span>
        <span class="wxi-sum" id="wxi-daily-sum"></span>
      </div>
      <div class="wxi-daily" id="wxi-daily"></div>
      <div class="wxi-foot">
        订阅号每天 1 次群发 × 最多 8 篇。系统按类型均衡排产，并保证同一周内不重复推同一条。
        ${subAcc.configured ? '' : '<b>需要先在 .env 配置 WECHAT_SUB_APP_ID / WECHAT_SUB_APP_SECRET 并完成认证。</b>'}
      </div>
    </div>
  </div>`;

  return {
    title: '公众号排产',
    content: html,
    showBack: true,
    async mount(root) {
      let curPlan = plan;
      let curDaily = dplan;

      /* ---------------- 标签切换 ---------------- */
      root.querySelector('.wxi-tabs')?.addEventListener('click', (e) => {
        const a = e.target.closest('[data-acc]');
        if (!a) return;
        account = a.dataset.acc;
        [...root.querySelectorAll('.wxi-tab')].forEach((el) => el.classList.toggle('active', el === a));
        root.querySelector('#wxi-panel-svc')?.classList.toggle('hide', account !== 'svc');
        root.querySelector('#wxi-panel-sub')?.classList.toggle('hide', account !== 'sub');
      });

      /* ---------------- 服务号月度 ---------------- */
      const renderPlan = (p) => {
        curPlan = p;
        const s = p.summary || {};
        root.querySelector('#wxi-month').textContent = `${p.year} 年 ${p.month} 月`;
        root.querySelector('#wxi-sum').innerHTML =
          `已发 <b>${s.done || 0}</b> / 待发 <b>${s.pending || 0}</b>` +
          (s.overdue ? ` / <b class="over">逾期 ${s.overdue}</b>` : '');
        root.querySelector('#wxi-plan').innerHTML = (p.issues || []).map(renderIssueCard).join('');
      };

      function renderIssueCard(it) {
        const t = it.theme;
        const color = THEME_COLOR[t.key] || '#1a6dff';
        const st = it.status;
        const head = it.preview && it.preview.headline;
        const others = (it.preview && it.preview.others) || [];
        return `<div class="wxi-issue ${st}" data-theme="${ui.esc(t.key)}" data-date="${ui.esc(it.suggestedDate)}">
          <div class="wxi-issue-head">
            <span class="wxi-issue-no" style="background:${color}">第 ${t.no} 期</span>
            <span class="wxi-issue-name">${THEME_ICON[t.key] || ''} ${ui.esc(t.name)}</span>
            <span class="wxi-issue-status ${st}">${SERVICE_STATUS[st] || st}</span>
          </div>
          <div class="wxi-issue-sub">${ui.esc(t.subtitle)} · 建议 ${ui.esc(it.suggestedDate)}</div>
          ${
            st === 'done'
              ? `<div class="wxi-issue-done">已于 ${ui.esc(String(it.publishedAt || '').slice(0, 10))} 发布，共 ${it.publishedItems || 0} 篇</div>`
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
      }

      renderPlan(curPlan);

      const loadMonth = async (y, m) => {
        ui.showLoading('加载中…');
        try {
          renderPlan(await service.adminWechatPlan({ year: y, month: m }));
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

      root.querySelector('#wxi-plan')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const card = btn.closest('.wxi-issue');
        const theme = card.dataset.theme;
        const date = card.dataset.date;
        const cfg = (curPlan.issues || []).find((x) => x.theme.key === theme)?.theme || {};

        if (btn.dataset.act === 'open') {
          await openIssue(theme, date, cfg, { account: 'service' });
          return;
        }
        if (btn.dataset.act === 'mark') {
          const ok = await ui.confirmDialog({
            title: `标记「${cfg.name || theme}」已发布`,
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
              date, themeKey: theme, themeName: cfg.name || theme,
              items: arts.map((a) => ({ id: a.id, category: a.category, title: a.title })),
              channel: 'service',
            });
            ui.toast('已标记', 'ok');
            await loadMonth(curPlan.year, curPlan.month);
          } catch (err) {
            ui.toast(err.message || '标记失败', 'err');
            btn.disabled = false;
          }
        }
      });

      /* ---------------- 订阅号每日 ---------------- */
      const renderDaily = (p) => {
        curDaily = p;
        const s = p.summary || {};
        root.querySelector('#wxi-daily-sum').innerHTML =
          `今天待发 <b>${s.due || 0}</b> / 计划 <b>${s.planned || 0}</b>` +
          (s.missed ? ` / <b class="over">错过 ${s.missed}</b>` : '');
        root.querySelector('#wxi-daily').innerHTML = (p.items || [])
          .map((it) => {
            const head = it.preview && it.preview.headline;
            const byCat = (it.preview && it.preview.byCategory) || {};
            return `<div class="wxi-day ${it.status}" data-date="${ui.esc(it.date)}">
              <div class="wxi-day-head">
                <span class="wxi-day-date">${ui.esc(it.date)}</span>
                <span class="wxi-day-week">${ui.esc(it.weekday)}</span>
                <span class="wxi-issue-status ${it.status === 'due' ? 'pending' : it.status === 'missed' ? 'overdue' : it.status === 'done' ? 'done' : 'pending'}">${SUB_STATUS[it.status] || it.status}</span>
              </div>
              ${
                it.status === 'done'
                  ? `<div class="wxi-day-done">已发布</div>`
                  : head
                    ? `<div class="wxi-day-body">
                        <div class="wxi-issue-line"><span class="wxi-mini">头条</span>
                          <span class="wxi-issue-t">${ui.esc(head.title)}</span></div>
                        <div class="wxi-day-cats">${Object.entries(byCat).map(([k, v]) => `${ui.esc(k)} ${v}`).join(' · ')}</div>
                       </div>
                       <div class="wxi-issue-ops">
                         <button class="wxi-op primary" data-act="open-day">生成这天的 8 条</button>
                         <button class="wxi-op" data-act="mark-day">标记已发布</button>
                       </div>`
                    : `<div class="wxi-day-body dim">选品失败</div>`
              }
            </div>`;
          })
          .join('');
      };

      renderDaily(curDaily);

      root.querySelector('#wxi-daily')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const card = btn.closest('.wxi-day');
        const date = card.dataset.date;

        if (btn.dataset.act === 'open-day') {
          await openIssue('', date, { name: `${date} 每日内容` }, { account: 'subscription' });
          return;
        }
        if (btn.dataset.act === 'mark-day') {
          const ok = await ui.confirmDialog({
            title: `标记 ${date} 已发布`,
            message: '标记后这 8 条在后续排产时会被避开。',
            okText: '确认标记', cancelText: '取消',
          });
          if (!ok) return;
          btn.disabled = true;
          try {
            const detail = await service.adminWechatIssue({ size: 8, date });
            const arts = [detail.headline, ...(detail.others || [])].filter(Boolean);
            await service.adminWechatMark({
              date,
              items: arts.map((a) => ({ id: a.id, category: a.category, title: a.title })),
              channel: 'subscription',
            });
            ui.toast('已标记', 'ok');
            const np = await service.adminWechatDailyPlan({ days: 7 });
            renderDaily(np);
          } catch (err) {
            ui.toast(err.message || '标记失败', 'err');
            btn.disabled = false;
          }
        }
      });

      /* ---------------- 一期详情 + 封面 ---------------- */
      async function openIssue(theme, date, cfg, opt = {}) {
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
              <span>${ui.esc(cfg.name || theme || date)} · ${arts.length} 篇</span>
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
                      <button class="wxi-op" data-x="cover" data-i="${i}">封面图</button>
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
          if (e.target === modal) return close();
          const b = e.target.closest('[data-x]');
          if (!b) return;
          const x = b.dataset.x;
          if (x === 'close') return close();
          if (x === 'copy') {
            const a = arts[Number(b.dataset.i)];
            if (!a) return;
            copyRich(a.html).then((ok) =>
              ui.toast(ok ? '已复制，去公众号后台粘贴' : '复制失败，请手动全选', ok ? 'ok' : 'err'),
            );
            return;
          }
          if (x === 'copyall') {
            const text = arts
              .map((a, i) => `${i + 1}. [${a.categoryName}] ${a.title}\n${a.digest}\n${a.url}`)
              .join('\n\n');
            copyText(text).then((ok) => ui.toast(ok ? '整期已复制' : '复制失败', ok ? 'ok' : 'err'));
            return;
          }
          if (x === 'cover') {
            const a = arts[Number(b.dataset.i)];
            if (!a) return;
            openCover(a, Number(b.dataset.i) === 0);
          }
        });
      }

      /* ---------------- 封面图弹层 ---------------- */
      function openCover(a, isHeadline) {
        const m = document.createElement('div');
        m.className = 'wxi-modal';
        m.innerHTML = `
          <div class="wxi-modal-box wxi-cover-box">
            <div class="wxi-modal-bar">
              <span>封面图 · ${isHeadline ? '头条 900×383' : '次条 200×200'}</span>
              <button class="wxi-op primary" data-x="dl">下载 PNG</button>
              <button class="wxi-op" data-x="switch">换成${isHeadline ? '次条 200×200' : '头条 900×383'}</button>
              <button class="wxi-op" data-x="close">关闭</button>
            </div>
            <div class="wxi-cover-body" id="wxi-cover-body"></div>
          </div>`;
        document.body.appendChild(m);

        let headlineMode = isHeadline;
        const body = m.querySelector('#wxi-cover-body');

        const paint = () => {
          body.innerHTML = '';
          const cv = document.createElement('canvas');
          cv.className = 'wxi-cover-canvas';
          if (headlineMode) cover.drawHeadlineCover(cv, a);
          else cover.drawThumbCover(cv, a);
          body.appendChild(cv);
          const tip = document.createElement('div');
          tip.className = 'wxi-cover-tip';
          tip.textContent = headlineMode
            ? '头条封面 900×383，用作文首图与分享卡片'
            : '次条封面 200×200，多图文列表小图';
          body.appendChild(tip);
        };
        paint();

        m.addEventListener('click', (e) => {
          if (e.target === m) return m.remove();
          const b = e.target.closest('[data-x]');
          if (!b) return;
          if (b.dataset.x === 'close') return m.remove();
          if (b.dataset.x === 'switch') {
            headlineMode = !headlineMode;
            b.textContent = `换成${headlineMode ? '次条 200×200' : '头条 900×383'}`;
            m.querySelector('.wxi-modal-bar span').textContent =
              `封面图 · ${headlineMode ? '头条 900×383' : '次条 200×200'}`;
            paint();
            return;
          }
          if (b.dataset.x === 'dl') {
            const cv = body.querySelector('canvas');
            if (!cv) return;
            cover.downloadCanvas(cv, cover.coverFilename(a, headlineMode ? 'headline' : 'thumb'));
            ui.toast('已下载，去公众号后台上传', 'ok');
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
