/**
 * 小鱼来了 — 大厂供应商入库
 *
 * 路由：#/suppliers
 *
 * 页面目的：
 *   中小企业想进大厂供应商体系，但门槛/入口/材料各不同、网上信息零散。
 *   这里做成可检索的清单 + 一份通用准备指南。
 *
 * 结构：
 *   ① Hero + 统计
 *   ② 通用入库五步
 *   ③ 大厂清单（搜索 / 分类筛选 / 分页）—— 空态要说人话
 *   ④ 常备材料清单
 *   ⑤ 常见门槛
 *   ⑥ 六个易错点
 *   ⑦ 来源与免责
 */

import { service } from './api.js';
import * as ui from './ui.js';

export async function renderSuppliers(ctx, query) {
  const [mr, lr] = await Promise.all([
    service.supplierMeta().catch(() => null),
    service.supplierList({ pageSize: 60 }).catch(() => null),
  ]);

  const m = mr?.data || mr || {};
  const meta = m.meta || {};
  const categories = m.categories || [];
  const kinds = m.kinds || [];
  const difficulty = m.difficulty || [];
  const flow = m.flow || [];
  const materials = m.materials || [];
  const thresholds = m.thresholds || [];
  const pitfalls = m.pitfalls || [];

  const l = lr?.data || lr || {};
  const items = l.items || [];
  const total = l.total || 0;
  const byCategory = l.byCategory || {};
  const byKind = l.byKind || {};

  const catName = (k) => (categories.find((c) => c.key === k) || {}).name || '其他';
  const catIcon = (k) => (categories.find((c) => c.key === k) || {}).icon || '🏢';
  const diffName = (k) => (difficulty.find((d) => d.key === k) || {}).name || '有门槛';
  const kindName = (k) => (kinds.find((x) => x.key === k) || {}).name || '供应商入库';
  const kindIcon = (k) => (kinds.find((x) => x.key === k) || {}).icon || '📦';

  const activeCat = String(query?.category || '');

  const html = `
  <div class="page sp-page">

    <!-- ① Hero -->
    <section class="sp-hero">
      <div class="sp-hero-badge">🏢 供应商准入指南</div>
      <h1 class="sp-hero-t">${ui.esc(meta.title || '大厂供应商入库')}</h1>
      <div class="sp-hero-d">${ui.esc(meta.subtitle || '')}</div>
      <div class="sp-hero-intro">${ui.esc(meta.intro || '')}</div>
      <div class="sp-hero-stats">
        <div class="sp-stat"><div class="sp-stat-n">${total}</div><div class="sp-stat-l">已收录大厂</div></div>
        <div class="sp-stat"><div class="sp-stat-n">${categories.length}</div><div class="sp-stat-l">行业分类</div></div>
        <div class="sp-stat"><div class="sp-stat-n">${kinds.length}</div><div class="sp-stat-l">入库类型</div></div>
        <div class="sp-stat"><div class="sp-stat-n">${materials.length}</div><div class="sp-stat-l">常备材料</div></div>
      </div>
    </section>

    <!-- ② 通用五步 -->
    <section class="sp-sec">
      <div class="sp-sec-tag">通用路径</div>
      <h2 class="sp-sec-t">不管进哪家，都走这五步</h2>
      <div class="sp-flow">
        ${flow
          .map(
            (f) => `<div class="sp-flow-step">
            <div class="sp-flow-no">${ui.esc(f.no)}</div>
            <div class="sp-flow-t">${ui.esc(f.t)}</div>
            <div class="sp-flow-d">${ui.esc(f.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ③ 大厂清单 -->
    <section class="sp-sec" id="sp-list">
      <div class="sp-sec-tag">清单</div>
      <h2 class="sp-sec-t">已收录的大厂入库信息</h2>

      ${
        kinds.length
          ? `<div class="sp-filter sp-filter-kind">
        <a class="sp-chip kind ${!String(query?.kind || '') ? 'on' : ''}" href="#/suppliers">
          全部类型 <b>${total}</b>
        </a>
        ${kinds
          .map(
            (x) => `<a class="sp-chip kind ${String(query?.kind || '') === x.key ? 'on' : ''}"
            href="#/suppliers?kind=${encodeURIComponent(x.key)}">
            ${ui.esc(x.icon)} ${ui.esc(x.name)}${(byKind[x.key] || 0) ? ` <b>${byKind[x.key]}</b>` : ''}
          </a>`,
          )
          .join('')}
      </div>`
          : ''
      }

      <div class="sp-filter">
        <a class="sp-chip ${activeCat === '' ? 'on' : ''}" href="#/suppliers">全部 <b>${total}</b></a>
        ${categories
          .filter((c) => (byCategory[c.key] || 0) > 0 || activeCat === c.key)
          .map(
            (c) => `<a class="sp-chip ${activeCat === c.key ? 'on' : ''}" href="#/suppliers?category=${encodeURIComponent(c.key)}">
            ${ui.esc(c.icon)} ${ui.esc(c.name)}${byCategory[c.key] ? ` <b>${byCategory[c.key]}</b>` : ''}
          </a>`,
          )
          .join('')}
      </div>

      ${
        items.length
          ? `<div class="sp-grid">
        ${items
          .map(
            (x) => `<a class="sp-card" href="#/suppliers/${ui.esc(x.id)}">
          <div class="sp-card-top">
            <span class="sp-card-ico">${catIcon(x.category)}</span>
            <span class="sp-card-diff ${ui.esc(x.difficulty)}">${ui.esc(diffName(x.difficulty))}</span>
          </div>
          <div class="sp-card-kind">${ui.esc(kindIcon(x.kind))} ${ui.esc(kindName(x.kind))}</div>
          <div class="sp-card-name">${ui.esc(x.shortName || x.company)}</div>
          <div class="sp-card-full">${ui.esc(x.company)}</div>
          <div class="sp-card-meta">
            <span>${ui.esc(catName(x.category))}</span>
            ${x.cycle ? `<span>⏱ ${ui.esc(x.cycle)}</span>` : ''}
          </div>
          ${
            (x.scope || []).length
              ? `<div class="sp-card-tags">${x.scope.slice(0, 3).map((s) => `<span>${ui.esc(s)}</span>`).join('')}</div>`
              : ''
          }
          <div class="sp-card-req">${
            (x.requirements || []).length
              ? `${x.requirements.length} 项门槛 · ${(x.materials || []).length} 项材料`
              : '门槛与材料待补充'
          }</div>
        </a>`,
          )
          .join('')}
      </div>`
          : `<div class="sp-empty">
        <div class="sp-empty-ico">📭</div>
        <div class="sp-empty-t">${ui.esc(meta.emptyHint || '资料整理中，第一批条目即将上线')}</div>
        <div class="sp-empty-d">
          运营正在收集各家的供应商招募公告与准入要求，录入后会出现在这里。<br>
          在等待期间，可以先看下面的<b>常备材料清单</b>和<b>易错点</b>——这些不管进哪家都用得上。
        </div>
      </div>`
      }
    </section>

    <!-- ④ 常备材料 -->
    <section class="sp-sec">
      <div class="sp-sec-tag">先备料</div>
      <h2 class="sp-sec-t">这 ${materials.length} 样，几乎每家都要</h2>
      <div class="sp-materials">
        ${materials
          .map(
            (x, i) => `<div class="sp-material">
            <span class="sp-material-no">${String(i + 1).padStart(2, '0')}</span>
            <div>
              <div class="sp-material-t">${ui.esc(x.t)}</div>
              <div class="sp-material-d">${ui.esc(x.d)}</div>
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑤ 常见门槛 -->
    <section class="sp-sec">
      <div class="sp-sec-tag">门槛</div>
      <h2 class="sp-sec-t">大厂通常卡这几项</h2>
      <div class="sp-thresholds">
        ${thresholds
          .map(
            (x) => `<div class="sp-threshold">
            <div class="sp-threshold-k">${ui.esc(x.k)}</div>
            <div class="sp-threshold-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="sp-note">
        具体数值每家不同，且会随采购品类调整。看上面对应大厂的条目，或查该企业官方供应商招募公告。
      </div>
    </section>

    <!-- ⑥ 易错点 -->
    <section class="sp-sec sp-sec-dark">
      <div class="sp-sec-tag">别踩坑</div>
      <h2 class="sp-sec-t">六个最常见的被拒原因</h2>
      <div class="sp-pitfalls">
        ${pitfalls
          .map(
            (x) => `<div class="sp-pitfall">
            <span class="sp-pitfall-x">✕</span>
            <div>
              <b>${ui.esc(x.t)}</b>
              <span>${ui.esc(x.d)}</span>
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <div class="sp-disclaimer">${ui.esc(meta.disclaimer || '')}</div>
  </div>`;

  return {
    title: '大厂供应商入库',
    content: html,
    showBack: true,
    async mount() {
      /* 纯链接式筛选，不需要 JS */
    },
  };
}

/* ------------------------------------------------------------------ */
/* 单条详情页                                                          */
/* ------------------------------------------------------------------ */

export async function renderSupplierDetail(ctx, id) {
  const r = await service.supplierGet(id).catch(() => null);
  const x = r?.data || r;

  if (!x || !x.company) {
    return {
      title: '供应商入库',
      content: `<div class="page"><div class="sp-empty">
        <div class="sp-empty-ico">🔍</div>
        <div class="sp-empty-t">这条资料不存在或已下架</div>
        <div class="sp-empty-d"><a href="#/suppliers">← 返回大厂清单</a></div>
      </div></div>`,
      showBack: true,
    };
  }

  const mr = await service.supplierMeta().catch(() => null);
  const m = mr?.data || mr || {};
  const categories = m.categories || [];
  const kinds = m.kinds || [];
  const difficulty = m.difficulty || [];
  const cat = categories.find((c) => c.key === x.category) || {};
  const kind = kinds.find((k) => k.key === (x.kind || 'supplier')) || {};
  const diff = difficulty.find((d) => d.key === x.difficulty) || {};

  const sect = (title, list) =>
    (list || []).length
      ? `<section class="spd-sec">
      <h3 class="spd-sec-t">${ui.esc(title)}</h3>
      <div class="spd-list">
        ${list.map((s) => `<div class="spd-li">${ui.esc(s)}</div>`).join('')}
      </div>
    </section>`
      : '';

  const html = `
  <div class="page spd-page">
    <section class="spd-hero">
      <div class="spd-hero-badge">${ui.esc(cat.icon || '🏢')} ${ui.esc(cat.name || '其他')}</div>
      <h1 class="spd-hero-t">${ui.esc(x.company)}</h1>
      <div class="spd-hero-meta">
        ${kind.name ? `<span class="spd-kind">${ui.esc(kind.icon || '')} ${ui.esc(kind.name)}</span>` : ''}
        ${x.industry ? `<span>${ui.esc(x.industry)}</span>` : ''}
        <span class="spd-diff ${ui.esc(x.difficulty)}">难度：${ui.esc(diff.name || '有门槛')}</span>
        ${x.cycle ? `<span>⏱ 周期约 ${ui.esc(x.cycle)}</span>` : ''}
      </div>
    </section>

    ${
      x.portal
        ? `<section class="spd-portal">
      <div class="spd-portal-k">入库入口</div>
      <a class="spd-portal-link" href="${ui.esc(x.portal)}" target="_blank" rel="noopener nofollow">
        ${ui.esc(x.portal)}
      </a>
      ${x.portalNote ? `<div class="spd-portal-note">${ui.esc(x.portalNote)}</div>` : ''}
    </section>`
        : `<section class="spd-portal">
      <div class="spd-portal-k">入库入口</div>
      <div class="spd-portal-note">这条还没登记官方入口，可查该企业官网「供应商」或「采购」栏目。</div>
    </section>`
    }

    ${sect('入库条件', x.requirements)}
    ${sect('需要材料', x.materials)}
    ${sect('采购品类', x.scope)}
    ${sect('流程步骤', x.flow)}

    ${
      x.note
        ? `<section class="spd-sec">
      <h3 class="spd-sec-t">备注</h3>
      <div class="spd-note">${ui.esc(x.note)}</div>
    </section>`
        : ''
    }

    ${
      x.source
        ? `<div class="spd-source">来源：${ui.esc(x.source)}</div>`
        : `<div class="spd-source">来源：运营收集整理，未标注具体来源</div>`
    }

    <div class="spd-foot">
      <a class="spd-back" href="#/suppliers">← 返回大厂清单</a>
    </div>

    <div class="sp-disclaimer">
      准入要求与入口会随企业组织调整变化，一切以对方官方最新公告为准。
      本站不提供「付费保过」服务，也不代做资质。
    </div>
  </div>`;

  return {
    title: x.company,
    content: html,
    showBack: true,
  };
}

export default { renderSuppliers, renderSupplierDetail };
