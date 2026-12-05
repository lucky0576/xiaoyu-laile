/**
 * 小鱼来了 — GEO 推广
 *
 * 路由：#/geo
 *
 * ⚠️ 定位：这是「小鱼来了自己提供的 GEO 服务」页面。
 *   不是代理或转售第三方产品。能力框架参考公开的 GEO 行业材料，
 *   引用的行业案例是公开披露的，页面上必须标注来源，不能当自己的交付记录。
 *
 * 读者决策顺序：
 *   ① 你可能没听过 GEO —— 先给定义和趋势
 *   ② 为什么现在必须做 —— 三次货架迁移
 *   ③ 不做的四个损失
 *   ④ 我们能做什么 / 什么是合作渠道（如实分界）
 *   ⑤ 服务包与价格
 *   ⑥ 怎么交付（五步）
 *   ⑦ 行业参考案例（标注来源）
 *   ⑧ 合规立场
 *   ⑨ 方法论
 *   ⑩ FAQ
 *   ⑪ 留资
 */

import { service } from './api.js';
import * as ui from './ui.js';

export async function renderGeo(ctx) {
  const r = await service.geoMeta().catch(() => null);
  const d = r || {};
  const meta = d.meta || {};
  const trend = d.trend || [];
  const evolution = d.evolution || [];
  const gaps = d.gaps || [];
  const capability = d.capability || { ours: [], partner: [] };
  const packages = d.packages || [];
  const steps = d.steps || [];
  const cases = d.cases || [];
  const principles = d.principles || [];
  const risks = d.risks || [];
  const methodCreate = d.methodCreate || [];
  const methodDart = d.methodDart || [];
  const faq = d.faq || [];
  /* 通案口径新增 */
  const media = d.media || {};
  const core = d.core || [];
  const quote = d.quote || null;
  const login = meta.login || {};
  /* 通案 p2~p9 / p30 / p31 */
  const shift = d.shift || null;
  const logic = d.logic || null;
  const chaos = d.chaos || null;
  const choose = d.choose || null;
  const asset = d.asset || null;
  const sell = d.sell || null;

  const html = `
  <div class="page geo-page">

    <!-- ① Hero -->
    <section class="geo-hero">
      <div class="geo-hero-badge">🚀 ${ui.esc(meta.operator || '小鱼来了')} · GEO 推广服务</div>
      <h1 class="geo-hero-t">GEO 产品推广<br>让客户找你</h1>
      <div class="geo-hero-d">${ui.esc(meta.definition || '')}</div>
      <div class="geo-hero-stats">
        ${trend
          .map(
            (t) => `<div class="geo-stat">
            <div class="geo-stat-n">${ui.esc(t.num)}<span>${ui.esc(t.unit)}</span></div>
            <div class="geo-stat-l">${ui.esc(t.label)}</div>
            <div class="geo-stat-note">${ui.esc(t.note || '')}</div>
          </div>`,
          )
          .join('')}
      </div>
      <a class="geo-cta-btn" href="#geo-form">免费诊断：看看你现在在 AI 里的位置 →</a>

      ${
        login.url
          ? `<div class="geo-login">
        <div class="geo-login-l">
          <div class="geo-login-t">🔑 ${ui.esc(login.label || '统一登录')}</div>
          <div class="geo-login-d">${ui.esc(login.hint || '')}</div>
        </div>
        <div class="geo-login-r">
          <a class="geo-login-btn" href="${ui.esc(login.url)}" target="_blank" rel="noopener">打开登录页 →</a>
          <div class="geo-login-url">${ui.esc(login.url)}</div>
        </div>
        ${
          login.demo
            ? `<div class="geo-login-demo">
          <div class="geo-demo-t">${ui.esc(login.demo.title || '演示账户')}</div>
          <div class="geo-demo-row"><span>账号</span><b>${ui.esc(login.demo.company || '')}</b></div>
          <div class="geo-demo-row"><span>密码</span><b>${ui.esc(login.demo.password || '')}</b></div>
          <div class="geo-demo-note">${ui.esc(login.demo.note || '')}</div>
        </div>`
            : ''
        }
      </div>`
          : ''
      }
    </section>

    <!-- ①.5 大变局：AI 搜索重构流量入口（通案 p2-p4） -->
    ${
      shift
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(shift.tag || '大变局')}</div>
      <h2 class="geo-sec-t">${ui.esc(shift.title)}</h2>
      <div class="geo-sec-d">${ui.esc(shift.sub || '')}</div>

      <div class="geo-shift-points">
        ${(shift.points || [])
          .map(
            (x) => `<div class="geo-shift-point">
            <div class="geo-shift-k">${ui.esc(x.k)}</div>
            <div class="geo-shift-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>

      <div class="geo-shift-cmp">
        <div class="geo-shift-col win">
          <div class="geo-shift-t">✓ ${ui.esc(shift.win?.t || '')}</div>
          ${(shift.win?.items || []).map((x) => `<div class="geo-shift-li">${ui.esc(x)}</div>`).join('')}
        </div>
        <div class="geo-shift-col lose">
          <div class="geo-shift-t">✕ ${ui.esc(shift.lose?.t || '')}</div>
          ${(shift.lose?.items || []).map((x) => `<div class="geo-shift-li">${ui.esc(x)}</div>`).join('')}
        </div>
      </div>
    </section>`
        : ''
    }

    <!-- ② 三次货架迁移 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">为什么是现在</div>
      <h2 class="geo-sec-t">流量入口已经迁移了两次，这是第三次</h2>
      <div class="geo-evo">
        ${evolution
          .map(
            (e) => `<div class="geo-evo-card ${e.highlight ? 'now' : ''}">
            <div class="geo-evo-era">${ui.esc(e.era)}</div>
            <div class="geo-evo-name">${ui.esc(e.name)}</div>
            <div class="geo-evo-model">${ui.esc(e.model)}</div>
            <div class="geo-evo-row"><span>用户行为</span>${ui.esc(e.behavior)}</div>
            <div class="geo-evo-row"><span>流量给谁</span>${ui.esc(e.who)}</div>
            <div class="geo-evo-row"><span>核心能力</span><b>${ui.esc(e.skill)}</b></div>
            ${e.highlight ? '<div class="geo-evo-flag">← 现在在这里</div>' : ''}
          </div>`,
          )
          .join('')}
      </div>
      <div class="geo-quote">
        前两次迁移都催生了一批新头部；AI 答案货架刚开门、规则尚未固化——
        <b>现在卡位，成本最低。</b>
      </div>
    </section>

    <!-- ③ 四个缺口 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">如果不做</div>
      <h2 class="geo-sec-t">你的品牌在 AI 答案里，可能一个字都没有</h2>
      <div class="geo-gaps">
        ${gaps
          .map(
            (g) => `<div class="geo-gap">
            <div class="geo-gap-ico">${ui.esc(g.icon)}</div>
            <div class="geo-gap-t">${ui.esc(g.title)}</div>
            <div class="geo-gap-d">${ui.esc(g.desc)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ③.5 正规 GEO 的实现逻辑（通案 p5） -->
    ${
      logic
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(logic.tag || '实现逻辑')}</div>
      <h2 class="geo-sec-t">${ui.esc(logic.title)}</h2>
      <div class="geo-logic">
        ${(logic.steps || [])
          .map(
            (x) => `<div class="geo-logic-step">
            <div class="geo-logic-no">${ui.esc(x.no)}</div>
            <div class="geo-logic-t">${ui.esc(x.t)}</div>
            <div class="geo-logic-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ③.6 行业乱象与负面案例（通案 p6-p7） -->
    ${
      chaos
        ? `<section class="geo-sec geo-sec-dark">
      <div class="geo-sec-tag">${ui.esc(chaos.tag || '行业乱象')}</div>
      <h2 class="geo-sec-t">${ui.esc(chaos.title)}</h2>
      <div class="geo-chaos">
        ${(chaos.items || [])
          .map(
            (x) => `<div class="geo-chaos-item">
            <span class="geo-chaos-x">✕</span>
            <div><b>${ui.esc(x.t)}</b><span>${ui.esc(x.d)}</span></div>
          </div>`,
          )
          .join('')}
      </div>

      <div class="geo-col-t" style="margin-top:18px">负面案例：违规 GEO 会给品牌带来不可逆的伤害</div>
      <div class="geo-chaos-cases">
        ${(chaos.cases || [])
          .map(
            (x, i) => `<div class="geo-chaos-case">
            <div class="geo-chaos-case-no">案例 ${i + 1}</div>
            <div class="geo-chaos-case-t">${ui.esc(x.t)}</div>
            <div class="geo-chaos-case-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      ${chaos.note ? `<div class="geo-shift-warn">⚠️ ${ui.esc(chaos.note)}</div>` : ''}
    </section>`
        : ''
    }

    <!-- ③.7 如何选择靠谱供应商（通案 p8） -->
    ${
      choose
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(choose.tag || '怎么选')}</div>
      <h2 class="geo-sec-t">${ui.esc(choose.title)}</h2>
      <div class="geo-choose">
        ${(choose.items || [])
          .map(
            (x, i) => `<div class="geo-choose-card">
            <div class="geo-choose-no">0${i + 1}</div>
            <div class="geo-choose-t">${ui.esc(x.t)}</div>
            <div class="geo-choose-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      ${choose.note ? `<div class="geo-note">${ui.esc(choose.note)}</div>` : ''}
    </section>`
        : ''
    }

    <!-- ③.8 资产化构建 → 场景化匹配（通案 p9） -->
    ${
      asset
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(asset.tag || '中台定位')}</div>
      <h2 class="geo-sec-t">${ui.esc(asset.title)}</h2>
      <div class="geo-asset">
        ${(asset.blocks || [])
          .map(
            (x) => `<div class="geo-asset-card">
            <div class="geo-asset-sub">${ui.esc(x.sub)}</div>
            <div class="geo-asset-t">${ui.esc(x.t)}</div>
            <div class="geo-asset-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ④ 能力边界（如实分界） -->
    <section class="geo-sec">
      <div class="geo-sec-tag">我们能做什么</div>
      <h2 class="geo-sec-t">先把话说清楚：哪些我们自己做，哪些需要合作</h2>
      <div class="geo-cap">
        <div class="geo-cap-col ours">
          <div class="geo-cap-t"><span class="geo-cap-dot ok"></span>我们自己交付</div>
          ${(capability.ours || [])
            .map(
              (x) => `<div class="geo-cap-item">
              <b>${ui.esc(x.t)}</b><span>${ui.esc(x.d)}</span>
            </div>`,
            )
            .join('')}
        </div>
        <div class="geo-cap-col partner">
          <div class="geo-cap-t"><span class="geo-cap-dot warn"></span>需要合作方 / 额外成本</div>
          ${(capability.partner || [])
            .map(
              (x) => `<div class="geo-cap-item">
              <b>${ui.esc(x.t)}</b><span>${ui.esc(x.d)}</span>
            </div>`,
            )
            .join('')}
        </div>
      </div>
      <div class="geo-note">
        我们不会把做不到的事写进方案。如果你需要大规模权威媒体分发，
        我们会明确告诉你要额外多少钱、通过哪个渠道，而不是打包进"效果里"。
      </div>
    </section>

    <!-- ⑤ 服务包 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">服务包</div>
      <h2 class="geo-sec-t">从免费诊断开始，按你的情况往上走</h2>
      <div class="geo-prods">
        ${packages
          .map(
            (p) => `<div class="geo-prod ${p.highlight ? 'hl' : ''}">
            <div class="geo-prod-head">
              <span class="geo-prod-badge">${ui.esc(p.badge)}</span>
              <span class="geo-prod-name">${ui.esc(p.name)}</span>
            </div>
            <div class="geo-prod-tag">${ui.esc(p.tagline)}</div>
            <div class="geo-prod-price">
              <b>${ui.esc(p.price)}</b><span>${ui.esc(p.priceUnit)}</span>
            </div>
            <div class="geo-prod-desc">${ui.esc(p.desc)}</div>
            <div class="geo-prod-for"><b>适合谁</b>${ui.esc(p.bestFor || '')}</div>
            <button class="geo-prod-btn" data-act="detail" data-key="${ui.esc(p.key)}">查看交付清单</button>
          </div>`,
          )
          .join('')}
      </div>
      <div class="geo-note">${ui.esc(meta.contactNote || '')}</div>
    </section>

    <!-- ⑤.5 四大核心能力（通案 p14） -->
    ${
      core.length
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">能力</div>
      <h2 class="geo-sec-t">四大核心能力，助力品牌构建 AI 时代的可信资产</h2>
      <div class="geo-core">
        ${core
          .map(
            (c, i) => `<div class="geo-core-card">
            <div class="geo-core-no">0${i + 1}</div>
            <div class="geo-core-t">${ui.esc(c.t)}</div>
            <div class="geo-core-d">${ui.esc(c.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ⑥ 五步流程 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">怎么交付</div>
      <h2 class="geo-sec-t">诊 → 搭 → 察 → 产 → 验，五步闭环</h2>
      <div class="geo-steps">
        ${steps
          .map(
            (s) => `<div class="geo-step">
            <div class="geo-step-no">${ui.esc(s.no)}</div>
            <div class="geo-step-name">${ui.esc(s.name)}</div>
            <div class="geo-step-d">${ui.esc(s.desc)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑦ 行业参考案例 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">行业参考</div>
      <h2 class="geo-sec-t">GEO 这类服务的效果量级大概是多少</h2>
      <div class="geo-disclaim">
        ⚠️ 以下案例来自行业公开材料（含 360 智见公开产品资料），<b>不是我们的交付记录</b>。
        列出来是为了让你对效果量级有个预期，不是拿来当我们的业绩。
      </div>
      <div class="geo-cases">
        ${cases
          .map(
            (c) => `<div class="geo-case">
            <div class="geo-case-head">
              <span class="geo-case-ind">${ui.esc(c.industry)}</span>
              <span class="geo-case-client">${ui.esc(c.client)}</span>
              <span class="geo-case-plat">${ui.esc(c.platform)}</span>
            </div>
            <div class="geo-case-period">
              ${ui.esc(c.period)}
              ${c.source ? `<span class="geo-case-src">${ui.esc(c.source)}</span>` : ''}
            </div>
            <div class="geo-case-ba">
              <div class="geo-ba"><span class="ba-l before">优化前</span>${ui.esc(c.before)}</div>
              <div class="geo-ba"><span class="ba-l after">优化后</span>${ui.esc(c.after)}</div>
            </div>
            <div class="geo-case-metrics">
              ${(c.metrics || [])
                .map(
                  (m) => `<div class="geo-metric">
                  <div class="geo-metric-k">${ui.esc(m.k)}</div>
                  <div class="geo-metric-v">${ui.esc(m.v)}</div>
                  <div class="geo-metric-t">目标 ${ui.esc(m.target)}</div>
                </div>`,
                )
                .join('')}
            </div>
            ${c.detail ? `<div class="geo-case-detail">${ui.esc(c.detail)}</div>` : ''}
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑦.5 售卖政策 / 报价单（通案 p30，放原图 + 可读表格） -->
    ${
      sell
        ? `<section class="geo-sec" id="geo-quote">
      <div class="geo-sec-tag">${ui.esc(sell.tag || '报价单')}</div>
      <h2 class="geo-sec-t">${ui.esc(sell.title)}</h2>
      <div class="geo-sec-d">${ui.esc(sell.sub || '')}</div>

      ${
        sell.image?.src
          ? `<div class="geo-shot">
        <a href="${ui.esc(sell.image.src)}" target="_blank" rel="noopener">
          <img src="${ui.esc(sell.image.src)}" alt="${ui.esc(sell.image.alt || '')}" loading="lazy">
        </a>
        <div class="geo-shot-cap">${ui.esc(sell.image.caption || '')}</div>
      </div>`
          : ''
      }

      <div class="geo-quote-wrap">
        <table class="geo-quote">
          <thead>
            <tr>${(sell.columns || []).map((c) => `<th>${ui.esc(c)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${(sell.rows || [])
              .map(
                (r) => `<tr>
              <td><div class="geo-q-item">${ui.esc(r.word)}</div></td>
              <td class="geo-q-scope">${ui.esc(r.keywords)}</td>
              <td class="geo-q-scope">${ui.esc(r.platforms)}</td>
              <td class="geo-q-scope">${ui.esc(r.period)}</td>
              <td class="geo-q-deliver">${(r.effect || []).map((e) => `<div>${ui.esc(e)}</div>`).join('')}</td>
            </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        sell.ecom
          ? `<div class="geo-ecom">
        <div class="geo-ecom-head">
          <div class="geo-ecom-t">${ui.esc(sell.ecom.title)}</div>
          <div class="geo-ecom-d">${ui.esc(sell.ecom.sub || '')}</div>
        </div>
        <div class="geo-ecom-body">
          ${(sell.ecom.rows || [])
            .map(
              (x) => `<div class="geo-ecom-row">
              <span class="geo-ecom-k">${ui.esc(x.k)}</span>
              <b class="geo-ecom-v">${ui.esc(x.v)}</b>
            </div>`,
            )
            .join('')}
        </div>
        ${sell.ecom.note ? `<div class="geo-ecom-note">${ui.esc(sell.ecom.note)}</div>` : ''}
      </div>`
          : ''
      }

      <div class="geo-note">${ui.esc(sell.note || '')}</div>
    </section>`
        : ''
    }

    <!-- ⑦.6 媒体矩阵（通案 p31，含原图与平台偏好） -->
    ${
      media.groups
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">信源</div>
      <h2 class="geo-sec-t">${ui.esc(media.title || '权威信源矩阵')}</h2>
      <div class="geo-sec-d">${ui.esc(media.desc || '')}</div>

      <div class="geo-media">
        ${(media.groups || [])
          .map(
            (g) => `<div class="geo-media-card">
            <div class="geo-media-n">${ui.esc(g.n)}</div>
            <div class="geo-media-t">${ui.esc(g.t)}</div>
            <div class="geo-media-d">${ui.esc(g.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="geo-media-total">
        可触达 <b>${ui.esc(media.total || '')}</b> 权威媒体 · ${ui.esc(media.totalNote || '')}
      </div>

      ${
        media.prefs
          ? `<div class="geo-prefs">
        <div class="geo-prefs-t">基于不同大模型引用媒体偏好精准布局</div>
        ${(media.prefs || [])
          .map(
            (x) => `<div class="geo-pref-row">
            <span class="geo-pref-k">${ui.esc(x.platform)}</span>
            <span class="geo-pref-d">${ui.esc(x.d)}</span>
          </div>`,
          )
          .join('')}
      </div>`
          : ''
      }

      ${
        media.image?.src
          ? `<div class="geo-shot">
        <a href="${ui.esc(media.image.src)}" target="_blank" rel="noopener">
          <img src="${ui.esc(media.image.src)}" alt="${ui.esc(media.image.alt || '')}" loading="lazy">
        </a>
      </div>`
          : ''
      }
      <div class="geo-note">${ui.esc(media.note || '')}</div>
    </section>`
        : ''
    }

    <!-- ⑧ 合规立场 -->
    <section class="geo-sec geo-sec-dark">
      <div class="geo-sec-tag">先说清楚</div>
      <h2 class="geo-sec-t">我们不做什么</h2>
      <div class="geo-two-col">
        <div>
          <div class="geo-col-t">行业里常见的四种做法，我们都不做</div>
          <div class="geo-risks">
            ${risks
              .map(
                (x) => `<div class="geo-risk">
                <span class="geo-risk-x">✕</span>
                <div><b>${ui.esc(x.t)}</b><span>${ui.esc(x.d)}</span></div>
              </div>`,
              )
              .join('')}
          </div>
        </div>
        <div>
          <div class="geo-col-t">我们只做这三件事</div>
          <div class="geo-principles">
            ${principles
              .map(
                (p) => `<div class="geo-principle">
                <span class="geo-principle-check">✓</span>
                <div><b>${ui.esc(p.t)}</b><span>${ui.esc(p.d)}</span></div>
              </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </section>

    <!-- ⑨ 方法论 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">方法论</div>
      <h2 class="geo-sec-t">不是拍脑袋，是有体系的</h2>
      <div class="geo-method">
        <div class="geo-method-block">
          <div class="geo-method-t">CREATE<span>战略层 · 语义占位路径</span></div>
          <div class="geo-method-list">
            ${methodCreate
              .map(
                (m) => `<div class="geo-method-item">
                <span class="geo-method-k">${ui.esc(m.k)}</span>
                <div><b>${ui.esc(m.t)}</b><span>${ui.esc(m.d)}</span></div>
              </div>`,
              )
              .join('')}
          </div>
        </div>
        <div class="geo-method-block">
          <div class="geo-method-t">D.A.R.T<span>评估层 · AI 时代品牌心智份额</span></div>
          <div class="geo-method-list">
            ${methodDart
              .map(
                (m) => `<div class="geo-method-item">
                <span class="geo-method-k">${ui.esc(m.k)}</span>
                <div><b>${ui.esc(m.t)}</b><span>${ui.esc(m.d)}</span></div>
              </div>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </section>

    <!-- ⑩ FAQ -->
    <section class="geo-sec">
      <div class="geo-sec-tag">常见问题</div>
      <h2 class="geo-sec-t">你可能想问</h2>
      <div class="geo-faq">
        ${faq
          .map(
            (f, i) => `<div class="geo-faq-item" data-i="${i}">
            <div class="geo-faq-q">${ui.esc(f.q)}<span class="geo-faq-ar">＋</span></div>
            <div class="geo-faq-a hide">${ui.esc(f.a)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑪ 留资 -->
    <section class="geo-sec geo-form-wrap" id="geo-form">
      <h2 class="geo-sec-t">免费诊断你的品牌</h2>
      <div class="geo-form-d">
        留个联系方式，我们帮你查一下：<b>现在在豆包、DeepSeek 里搜你所在的品类，你的品牌有没有被提到</b>。
        这个诊断不收费，也不要求你先签约。
      </div>
      <div class="geo-form">
        <div class="geo-field">
          <label>称呼 <span class="req">*</span></label>
          <input class="input" id="g-name" placeholder="怎么称呼你" maxlength="40">
        </div>
        <div class="geo-field">
          <label>手机号 <span class="req">*</span></label>
          <input class="input" id="g-phone" placeholder="方便联系你的电话" maxlength="30" inputmode="tel">
        </div>
        <div class="geo-field">
          <label>公司</label>
          <input class="input" id="g-company" placeholder="公司名称（选填）" maxlength="100">
        </div>
        <div class="geo-field">
          <label>对哪个服务包感兴趣</label>
          <select class="input" id="g-product">
            <option value="">还不确定，帮我推荐</option>
            ${packages
              .map(
                (p) =>
                  `<option value="${ui.esc(p.key)}">${ui.esc(p.name)}（${ui.esc(p.price)}${p.priceUnit ? ' / ' + ui.esc(p.priceUnit) : ''}）</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="geo-field full">
          <label>想解决的问题</label>
          <textarea class="textarea" id="g-message" rows="3" placeholder="例如：客户在豆包里搜「XX 设备哪家好」，出来的都是竞品，想知道怎么改（选填）" maxlength="1000"></textarea>
        </div>
        <button class="geo-submit" id="g-submit">提交，等我们联系你</button>
        <div class="geo-form-tip">${ui.esc(meta.contactNote || '')}</div>
      </div>
    </section>

    <!-- 免责说明 -->
    <div class="geo-disclaimer">${ui.esc(meta.disclaimer || '')}</div>
  </div>`;

  return {
    title: 'GEO 推广',
    content: html,
    showBack: true,
    async mount(root) {
      root.querySelector('.geo-faq')?.addEventListener('click', (e) => {
        const item = e.target.closest('.geo-faq-item');
        if (!item) return;
        const a = item.querySelector('.geo-faq-a');
        const ar = item.querySelector('.geo-faq-ar');
        const open = !a.classList.contains('hide');
        a.classList.toggle('hide', open);
        ar.textContent = open ? '＋' : '－';
        item.classList.toggle('open', !open);
      });

      root.querySelector('.geo-prods')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act="detail"]');
        if (!btn) return;
        const p = packages.find((x) => x.key === btn.dataset.key);
        if (p) openPackageDetail(p);
      });

      const submitBtn = root.querySelector('#g-submit');
      submitBtn?.addEventListener('click', async () => {
        const pick = (s) => (root.querySelector(s)?.value || '').trim();
        const body = {
          name: pick('#g-name'),
          phone: pick('#g-phone'),
          company: pick('#g-company'),
          product: pick('#g-product'),
          message: pick('#g-message'),
          source: 'geo-page',
        };
        if (!body.name) return ui.toast('请填写称呼', 'err');
        if (!body.phone) return ui.toast('请填写手机号', 'err');

        submitBtn.disabled = true;
        submitBtn.textContent = '提交中…';
        try {
          const res = await service.geoLead(body);
          root.querySelector('.geo-form').innerHTML = `
            <div class="geo-form-done">
              <div class="geo-done-ico">✅</div>
              <div class="geo-done-t">已收到</div>
              <div class="geo-done-d">${ui.esc((res && res.message) || '我们会在 1 个工作日内联系你')}</div>
              <div class="geo-done-s">我们会先做一次免费的 AI 品牌可见度扫描，再跟你聊怎么改。</div>
            </div>`;
        } catch (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = '提交，等我们联系你';
          ui.toast(err.message || '提交失败，请稍后重试', 'err');
        }
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* 服务包交付清单弹层                                                  */
/* ------------------------------------------------------------------ */
function openPackageDetail(p) {
  const items = (p.deliverables || [])
    .map((x) => `<div class="geo-deliver">✓ <span>${ui.esc(x)}</span></div>`)
    .join('');

  ui.openSheet({
    title: p.name,
    className: 'sheet-lg',
    content: `
      <div class="geo-detail">
        <div class="geo-detail-tag">${ui.esc(p.tagline)}</div>
        <div class="geo-detail-price"><b>${ui.esc(p.price)}</b><span>${ui.esc(p.priceUnit)}</span></div>
        <div class="geo-detail-desc">${ui.esc(p.desc)}</div>
        <div class="geo-detail-for"><b>适合谁：</b>${ui.esc(p.bestFor || '')}</div>
        <div class="geo-detail-sub">交付清单</div>
        ${items || '<div class="dim">待补充</div>'}
        ${p.note ? `<div class="geo-pkg-note">${ui.esc(p.note)}</div>` : ''}
      </div>`,
  });
}

export default { renderGeo };
