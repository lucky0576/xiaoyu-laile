/**
 * 创业服务聚合专区：#/startup
 *
 * 把「创业补贴 / 辅导 / 赛事」三个发布分类整合到一个页面：
 *   · 顶部三个分类说明与数量
 *   · 全部 / 补贴 / 辅导 / 赛事 切换
 *   · 关键词搜索
 *   · 最新内容聚合流
 *   · 三个分类的发布入口
 */

import * as ui from './ui.js';
import { service } from './api.js';

const CATS = [
  {
    id: 'subsidy',
    name: '创业补贴',
    icon: '💰',
    desc: '创业启动、场地、人才、研发补贴',
    color: '#B45309',
    bg: '#FFF4DB',
  },
  {
    id: 'coach',
    name: '创业辅导',
    icon: '🧑‍🏫',
    desc: '商业模式、融资、申报、市场辅导',
    color: '#0B74FF',
    bg: '#EAF2FF',
  },
  {
    id: 'contest',
    name: '创业赛事',
    icon: '🏆',
    desc: '创业大赛、创新赛、项目路演',
    color: '#7C3AED',
    bg: '#F4F0FF',
  },
];

const CAT_MAP = Object.fromEntries(CATS.map((c) => [c.id, c]));

function fmtDate(v) {
  if (!v) return '';
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return String(v).slice(0, 10);
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function cardHtml(x) {
  const cat = CAT_MAP[x.category] || CATS[0];
  const meta = [
    ...(x.cities || []).map((c) => c.name),
    ...(x.industries || []).map((i) => i.name),
  ].filter(Boolean);
  /* 赛事等按原文展示：优先副标题，没有就用原文正文开头（不用 AI 摘要） */
  const summary = String(x.subtitle || x.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return `<a class="startup-card" href="#/detail/${ui.esc(x.id)}">
    <div class="startup-card-top">
      <span class="startup-badge" style="color:${cat.color};background:${cat.bg}">${cat.icon} ${cat.name}</span>
      <span class="startup-date">${ui.esc(fmtDate(x.createdAt || x.publishedAt))}</span>
    </div>
    <div class="startup-card-t">${ui.esc(x.title || '')}</div>
    ${summary ? `<div class="startup-card-d">${ui.esc(summary)}</div>` : ''}
    <div class="startup-card-meta">
      ${x.typeName ? `<span>${ui.esc(x.typeName)}</span>` : ''}
      ${meta.length ? `<span>${ui.esc(meta.slice(0, 2).join(' · '))}</span>` : ''}
      ${x.contactName ? `<span>${ui.esc(x.contactName)}</span>` : ''}
    </div>
  </a>`;
}

function queryLink(tab, q) {
  const parts = [];
  if (tab) parts.push(`tab=${encodeURIComponent(tab)}`);
  if (q) parts.push(`q=${encodeURIComponent(q)}`);
  return `#/startup${parts.length ? `?${parts.join('&')}` : ''}`;
}

export async function renderStartup(ctx, query = {}) {
  const activeTab = String(query.tab || '');
  const q = String(query.q || '').trim();

  const results = await Promise.all(
    CATS.map((c) =>
      service
        .listings({ category: c.id, pageSize: 50, sort: 'latest' })
        .catch(() => ({ items: [], total: 0 })),
    ),
  );

  // 政策申报数据（整合进创业服务专区）
  const zjMeta = await service.zhejiangMeta().catch(() => null);
  const zjStats = (zjMeta && zjMeta.stats) || { total: 0, byCategory: {}, byLevel: {} };
  const zjCats = (zjMeta && zjMeta.categories) || [];

  // 归集 OPC / 创业相关资讯（之前散落在新闻里的内容）
  const opcNewsRes = await service.newsList({ q: 'OPC', size: 6 }).catch(() => ({ items: [] }));
  let opcNews = (opcNewsRes.items || []).filter((n) => n && n.id);
  if (!opcNews.length) {
    const fallback = await service.newsList({ q: '创业', size: 6 }).catch(() => ({ items: [] }));
    opcNews = (fallback.items || []).filter((n) => n && n.id);
  }
  const pools = {};
  const counts = {};
  CATS.forEach((c, i) => {
    pools[c.id] = results[i]?.items || [];
    counts[c.id] = results[i]?.total ?? pools[c.id].length;
  });

  let items = [];
  for (const c of CATS) {
    items.push(...pools[c.id].map((x) => ({ ...x, category: c.id })));
  }
  items.sort((a, b) => {
    const ta = Date.parse(a.createdAt || a.publishedAt || '') || 0;
    const tb = Date.parse(b.createdAt || b.publishedAt || '') || 0;
    return tb - ta;
  });

  if (activeTab) items = items.filter((x) => x.category === activeTab);
  if (q) {
    const k = q.toLowerCase();
    items = items.filter((x) =>
      `${x.title || ''} ${x.subtitle || ''} ${x.summary || ''} ${x.typeName || ''}`
        .toLowerCase()
        .includes(k),
    );
  }

  const total = Object.values(counts).reduce((n, x) => n + Number(x || 0), 0);

  const catTabs = [
    `<a class="startup-tab ${!activeTab ? 'active' : ''}" href="${queryLink('', q)}">全部 <i>${total}</i></a>`,
    ...CATS.map(
      (c) =>
        `<a class="startup-tab ${activeTab === c.id ? 'active' : ''}" href="${queryLink(c.id, q)}">${c.icon} ${c.name} <i>${counts[c.id] || 0}</i></a>`,
    ),
  ].join('');

  const statCards = CATS.map(
    (c) => `<a class="startup-stat" href="${queryLink(c.id, '')}">
      <span class="startup-stat-ico" style="background:${c.bg};color:${c.color}">${c.icon}</span>
      <span class="startup-stat-n">${counts[c.id] || 0}</span>
      <span class="startup-stat-name">${c.name}</span>
      <span class="startup-stat-d">${c.desc}</span>
    </a>`,
  ).join('');

  const listHtml = items.length
    ? `<div class="startup-list">${items.map(cardHtml).join('')}</div>`
    : `<div class="card card-pad startup-empty">
        <div class="startup-empty-ico">📮</div>
        <div class="strong">这个分类还没有内容</div>
        <div class="tiny dim mt6">发布第一条创业补贴 / 辅导 / 赛事信息，即可在这里展示</div>
        <div class="row gap8 mt12" style="justify-content:center;flex-wrap:wrap">
          ${CATS.map((c) => `<a class="btn btn-sm btn-primary" href="#/publish?category=${c.id}">＋ 发布${c.name}</a>`).join('')}
        </div>
      </div>`;

  const html = `<div class="page startup-page">
    <section class="startup-hero">
      <div class="startup-hero-badge">🚀 创业服务 · 专区</div>
      <h1 class="startup-hero-t">创业补贴 · 辅导 · 赛事，一站看全</h1>
      <div class="startup-hero-d">把能拿的钱、能找的人、能报的赛放在一起；发布后按分类归档，支持搜索与转发。</div>
      <div class="startup-hero-stats">
        <div><b>${total}</b><span>条内容</span></div>
        <div><b>${counts.subsidy || 0}</b><span>创业补贴</span></div>
        <div><b>${counts.coach || 0}</b><span>辅导</span></div>
        <div><b>${counts.contest || 0}</b><span>赛事</span></div>
      </div>
      <div class="startup-hero-actions">
        ${CATS.map((c) => `<a class="startup-pub" href="#/publish?category=${c.id}">＋ 发布${c.name}</a>`).join('')}
      </div>
    </section>

    <section class="startup-policy">
      <div class="startup-policy-head">
        <div>
          <div class="startup-policy-badge">📋 浙江省政策项目申报</div>
          <div class="startup-policy-t">
            收录 ${zjStats.total || 0} 个省级 / 市级 / 区县政策项目，按条件匹配后一键提交申报意向
          </div>
        </div>
        <a class="startup-policy-more" href="#/zhejiang">全部 ${zjStats.total || 0} 个 ›</a>
      </div>
      <div class="startup-policy-grid">
        ${zjCats
          .map(
            (c) => `<a class="startup-policy-cell" href="#/zhejiang?cat=${encodeURIComponent(c.id)}">
              <span class="startup-policy-ico">${c.icon || '📋'}</span>
              <span class="startup-policy-n">${ui.esc(c.name)}</span>
              <span class="startup-policy-c">${(zjStats.byCategory || {})[c.id] || 0} 个</span>
            </a>`,
          )
          .join('')}
      </div>
      <div class="startup-policy-foot">
        <span>省级 ${(zjStats.byLevel || {}).province || 0} · 市级 ${(zjStats.byLevel || {}).city || 0} · 区县级 ${(zjStats.byLevel || {}).district || 0} · 国家级 ${(zjStats.byLevel || {}).national || 0}</span>
        <a class="startup-policy-go" href="#/zhejiang">去匹配申报 ›</a>
      </div>
      <div class="startup-policy-links">
        <a href="#/zhejiang">📋 浙江政策项目申报</a>
        <a href="#/hz-policy">🏛 杭州政策通（官网直达 · 最新通知）</a>
      </div>
    </section>

    <section class="startup-opc">
      <div class="startup-opc-head">
        <div>
          <div class="startup-opc-badge">🧭 上城区 OPC 陪跑 · 创业专区已归集</div>
          <div class="startup-opc-t">一人公司（OPC）+ AI，把政策、赛事、投融资接到一起</div>
        </div>
        <a class="startup-opc-more" href="#/services">完整服务与报价 ›</a>
      </div>
      <div class="startup-opc-d">面向 AI 时代一人公司创业者：政策资金通道、创业赛事、投融资平台、业务梳理与对接，全部放在一个页面里。</div>
      <div class="startup-opc-chips">
        <span>OPC 专项资金 1 亿元/年</span>
        <span>专项基金 10 亿元</span>
        <span>创业担保贷最高 50 万</span>
        <span>场景补助最高 300 万</span>
        <span>山南投融汇撮合 20 亿元+</span>
      </div>
      <div class="startup-opc-grid">
        <a class="startup-opc-card" href="#/services">
          <div class="startup-opc-ico">🧭</div>
          <div class="startup-opc-name">基础陪跑</div>
          <div class="startup-opc-price">3,000 元 <span>一次性 · 2 周</span></div>
          <div class="startup-opc-desc">摸清政策与资金入口，知道能拿哪些钱、差什么</div>
        </a>
        <a class="startup-opc-card" href="#/services">
          <div class="startup-opc-ico">📐</div>
          <div class="startup-opc-name">业务梳理</div>
          <div class="startup-opc-price">5,000 元 <span>一次性 · 3 周</span></div>
          <div class="startup-opc-desc">定位 / 客户 / 收入模型，讲清楚靠什么赚钱</div>
        </a>
        <a class="startup-opc-card" href="#/services">
          <div class="startup-opc-ico">🚀</div>
          <div class="startup-opc-name">推广与对接</div>
          <div class="startup-opc-price">10,000 元 <span>一次性 · 6 周</span></div>
          <div class="startup-opc-desc">业务推广、路演、投资人/政府对接，见到人或拿到钱</div>
        </a>
      </div>
      <div class="startup-opc-links">
        <a href="#/services">OPC 陪跑完整介绍</a>
        <a href="/docs/创业辅导服务报价单-上城区OPC.xlsx" download>下载 OPC 报价单（Excel）</a>
        <a href="#/contest">AI OPC 专项赛</a>
        <a href="/docs/OPC-cooperation-2026.pdf" download="小鱼来了-OPC社区合作方案.pdf">OPC 社区合作方案（PDF）</a>
        <a href="#/contact-us?topic=consult&about=OPC社区合作">申请 OPC 社区合作</a>
        <a href="#/opc">进入 OPC 服务专区 ›</a>
        <a href="#/news?q=OPC">OPC 相关资讯</a>
      </div>
      ${
        opcNews.length
          ? `<div class="startup-opc-news">
              <div class="startup-opc-news-t">OPC / 创业相关讯息</div>
              ${opcNews
                .slice(0, 5)
                .map(
                  (n) => `<a class="startup-opc-news-row" href="#/news/${ui.esc(n.id)}">
                    <span>${ui.esc(n.title || '')}</span>
                    <i>${ui.esc((n.publishedAt || '').slice(0, 10))}</i>
                  </a>`,
                )
                .join('')}
            </div>`
          : ''
      }
    </section>

    <div class="startup-stats">${statCards}</div>

    <div class="startup-toolbar">
      <div class="startup-tabs">${catTabs}</div>
      <form class="startup-search" id="startup-search-form">
        <input class="input" id="startup-q" maxlength="60" placeholder="搜索补贴 / 辅导 / 赛事，如「场地补贴」" value="${ui.esc(q)}">
        <button class="btn btn-primary" type="submit">搜索</button>
        ${q ? `<a class="btn btn-sm" href="${queryLink(activeTab, '')}">清除</a>` : ''}
      </form>
    </div>

    ${listHtml}

    <div class="startup-guide">
      <div class="startup-guide-title">怎么用这个专区</div>
      <div class="startup-guide-list">
        <div><b>① 找钱</b><span>看「创业补贴」里的启动、场地、人才、研发补贴</span></div>
        <div><b>② 找人</b><span>看「辅导」里的商业模式、融资、申报、市场导师</span></div>
        <div><b>③ 找机会</b><span>看「赛事」里的创业大赛、创新赛、路演</span></div>
      </div>
    </div>
  </div>`;

  return {
    title: '创业服务专区',
    content: html,
    activeTab: '',
    showBack: true,
    noTab: true,
    mount(root) {
      root.querySelector('#startup-search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = String(root.querySelector('#startup-q')?.value || '').trim();
        location.hash = queryLink(activeTab, v);
      });
    },
  };
}

export default { renderStartup };
