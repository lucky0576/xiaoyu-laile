/**
 * 小鱼来了 — 公众号内容排产（后台）
 *
 * 路由：#/admin-wechat-issue
 *
 * 用法：每天进来 → 看今天选的 8 条 → 每条点「复制」→ 粘贴到公众号后台编辑器。
 * 为什么不是一键发布：公众号未认证，群发/发布接口都调不了；且服务号群发每月只有 4 次。
 * 页面顶部把这两个限制直接写出来，避免运营误以为系统坏了。
 */

import { service } from './api.js';
import * as ui from './ui.js';

export async function renderAdminWechatIssue(ctx) {
  const me = (await import('./api.js')).store.user;
  if (!me || !me.isAdmin) {
    return {
      title: '公众号排产',
      content: `<div class="page">${ui.emptyState('⛔', me ? '需要管理员权限' : '需要管理员登录')}</div>`,
      showBack: true,
    };
  }

  const [limitsRes, issueRes, histRes] = await Promise.all([
    service.wechatPublishLimits().catch(() => null),
    service.adminWechatIssue({ size: 8, dryRun: 1 }).catch(() => null),
    service.adminWechatIssues({ limit: 10 }).catch(() => ({ items: [] })),
  ]);

  const limits = limitsRes || {};
  const issue = issueRes || { items: [], size: 0 };
  const history = histRes.items || [];
  const cur = limits.current || {};

  const articles = [issue.headline, ...(issue.others || [])].filter(Boolean);

  const limitBanner = `
    <div class="wxi-warn">
      <div class="wxi-warn-t">⚠️ 微信的两条硬限制（先说清楚）</div>
      <ul class="wxi-warn-l">
        <li><b>服务号群发每月只有 4 次</b>，每次最多 8 篇 —— 不可能「每天推 8 条」。
            订阅号是每天 1 次 × 最多 8 篇。</li>
        <li><b>未认证账号调不了群发接口</b>，「发布」接口自 2025-07 起对企业未认证账号收回。
            当前状态：${cur.verified ? '已认证' : '<b>未认证</b>'}，可群发 ${cur.canMassSend ? '是' : '否'}。</li>
      </ul>
      <div class="wxi-warn-s">
        所以本页的定位是：<b>帮你在 3 分钟内把今天的内容准备好</b>，你复制粘贴到公众号后台发布。
        等微信认证通过、或另开订阅号后，可以接 API 自动发。
      </div>
    </div>`;

  const html = `
  <div class="page wxi-page">
    <div class="wxi-hero">
      <div class="wxi-hero-t">公众号内容排产</div>
      <div class="wxi-hero-s">
        本期 ${issue.size || 0} 条 · 日期 ${ui.esc(issue.date || '')} · 候选池 ${(issue.stats || {}).candidates || 0} 条
      </div>
    </div>

    ${limitBanner}

    <div class="wxi-actions">
      <button class="btn btn-primary btn-sm" id="wxi-refresh">换一批</button>
      <button class="btn btn-sm" id="wxi-copy-all">复制整期纯文本</button>
      <button class="btn btn-sm" id="wxi-mark">标记本期已发布</button>
      <span class="dim tiny" id="wxi-hint"></span>
    </div>

    <div class="wxi-list" id="wxi-list">
      ${articles
        .map(
          (a, i) => `<div class="wxi-card ${i === 0 ? 'headline' : ''}" data-idx="${i}">
        <div class="wxi-card-head">
          <span class="wxi-badge" style="background:${catColor(a.category)}">${ui.esc(a.categoryName)}</span>
          ${i === 0 ? '<span class="wxi-tag-head">头条</span>' : `<span class="wxi-tag-sub">次条 ${i}</span>`}
          <span class="wxi-idx">${String(i + 1).padStart(2, '0')}</span>
        </div>
        <div class="wxi-title">${ui.esc(a.title)}</div>
        <div class="wxi-digest">${ui.esc(a.digest)}</div>
        <div class="wxi-ops">
          <button class="wxi-op primary" data-act="copy" data-idx="${i}">复制图文</button>
          <button class="wxi-op" data-act="view" data-idx="${i}">预览</button>
          <a class="wxi-op" href="${ui.esc(a.url)}" target="_blank" rel="noopener">原文 ↗</a>
        </div>
      </div>`,
        )
        .join('')}
    </div>

    ${
      history.length
        ? `<div class="wxi-hist">
      <div class="wxi-hist-t">最近发布的期数</div>
      ${history
        .map(
          (h) => `<div class="wxi-hist-row">
          <span>${ui.esc(String(h.publishedAt || '').slice(0, 10))}</span>
          <span>${(h.items || []).length} 条</span>
          <span class="dim">${ui.esc((h.items || []).map((x) => x.categoryName || x.category).slice(0, 4).join(' / '))}</span>
        </div>`,
        )
        .join('')}
    </div>`
        : ''
    }

    <!-- 预览弹层容器 -->
    <div class="wxi-modal hide" id="wxi-modal">
      <div class="wxi-modal-box">
        <div class="wxi-modal-bar">
          <span id="wxi-modal-title">预览</span>
          <button class="wxi-op primary" id="wxi-modal-copy">复制这段</button>
          <button class="wxi-op" id="wxi-modal-close">关闭</button>
        </div>
        <div class="wxi-modal-body" id="wxi-modal-body"></div>
      </div>
    </div>
  </div>`;

  return {
    title: '公众号排产',
    content: html,
    showBack: true,
    async mount(root) {
      let curIssue = issue;

      const load = async (dryRun = 1) => {
        const r = await service.adminWechatIssue({ size: 8, dryRun });
        if (r) curIssue = r;
        location.reload();
      };

      root.querySelector('#wxi-refresh')?.addEventListener('click', () => load(1));

      /* 复制整期纯文本 */
      root.querySelector('#wxi-copy-all')?.addEventListener('click', async () => {
        const text = articles
          .map((a, i) => `${i + 1}. [${a.categoryName}] ${a.title}\n${a.digest}\n${a.url}`)
          .join('\n\n');
        const ok = await copyText(text);
        hint(root, ok ? '整期纯文本已复制' : '复制失败，请手动选中');
      });

      /* 标记已发布 */
      root.querySelector('#wxi-mark')?.addEventListener('click', async (ev) => {
        const ok = await ui.confirmDialog({
          title: '标记本期已发布',
          message: '标记后这 8 条在 7 天内不会被再次选中。',
          okText: '确认标记',
          cancelText: '取消',
        });
        if (!ok) return;
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          await service.adminWechatMark({
            date: curIssue.date,
            items: articles.map((a) => ({ id: a.id, category: a.category, title: a.title })),
            channel: 'manual',
          });
          hint(root, '已标记，7 天内不会重复推');
          ui.toast('已标记', 'ok');
        } catch (err) {
          ui.toast(err.message || '标记失败', 'err');
        } finally {
          btn.disabled = false;
        }
      });

      /* 单条操作 */
      root.querySelector('#wxi-list')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const i = Number(btn.dataset.idx);
        const a = articles[i];
        if (!a) return;

        if (btn.dataset.act === 'view') {
          openPreview(root, a);
          return;
        }
        if (btn.dataset.act === 'copy') {
          // 复制带格式的 HTML（写剪贴板 text/html，粘贴到公众号编辑器可保留样式）
          const ok = await copyRich(a.html);
          if (ok) hint(root, `「${a.title.slice(0, 16)}…」已复制，去公众号后台粘贴`);
          else {
            openPreview(root, a);
            hint(root, '浏览器不允许直接写富文本，已打开预览，请全选复制');
          }
        }
      });

      /* 预览弹层 */
      function openPreview(r, a) {
        const modal = r.querySelector('#wxi-modal');
        const body = r.querySelector('#wxi-modal-body');
        r.querySelector('#wxi-modal-title').textContent = a.title.slice(0, 30);
        body.innerHTML = a.html;
        modal.classList.remove('hide');
      }

      root.querySelector('#wxi-modal-close')?.addEventListener('click', () => {
        root.querySelector('#wxi-modal')?.classList.add('hide');
      });
      root.querySelector('#wxi-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'wxi-modal') root.querySelector('#wxi-modal')?.classList.add('hide');
      });

      root.querySelector('#wxi-modal-copy')?.addEventListener('click', async () => {
        const body = root.querySelector('#wxi-modal-body');
        const ok = await copyRich(body.innerHTML);
        hint(root, ok ? '已复制带格式内容' : '复制失败，请手动 Ctrl+A 全选');
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

const COLORS = {
  project: '#1a6dff', bidding: '#0f7b8a', trade: '#b45309',
  event: '#7c5cf0', tech: '#12a05a', subsidy: '#e0518f', bounty: '#f59e0b',
};
function catColor(c) {
  return COLORS[c] || '#51617a';
}

function hint(root, msg) {
  const el = root.querySelector('#wxi-hint');
  if (el) {
    el.textContent = msg;
    setTimeout(() => {
      if (el.textContent === msg) el.textContent = '';
    }, 4000);
  }
  ui.toast(msg, 'ok');
}

/** 纯文本复制 */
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
