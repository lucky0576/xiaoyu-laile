/**
 * 小鱼来了 — GEO 推广
 *
 * 路由：#/geo
 *
 * 内容来源：360 智见产品通案 3.0（32 页）+ GEO 电商版基础版（17 页）+ 3.0 标准版报价单
 *
 * 页面逻辑（按读者决策顺序排）：
 *   ① 你可能没听过 GEO，先给一个能秒懂的定义和趋势数据
 *   ② 为什么现在必须做 —— 三次货架迁移，AI 答案是新货架
 *   ③ 不做的四个具体损失
 *   ④ 三个版本与价格（让不同预算的人都能对上号）
 *   ⑤ 怎么交付（五步闭环）
 *   ⑥ 真实案例（有数字，可核验）
 *   ⑦ 我们的合规立场（把行业乱象摆出来，反向建立信任）
 *   ⑧ FAQ
 *   ⑨ 留资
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
  const products = d.products || [];
  const steps = d.steps || [];
  const cases = d.cases || [];
  const principles = d.principles || [];
  const risks = d.risks || [];
  const methodCreate = d.methodCreate || [];
  const methodDart = d.methodDart || [];
  const faq = d.faq || [];

  const html = `
  <div class="page geo-page">

    <!-- ① Hero -->
    <section class="geo-hero">
      <div class="geo-hero-badge">🚀 ${ui.esc(meta.operator || '360 智见')} · GEO 推广</div>
      <h1 class="geo-hero-t">让 AI 在回答时<br>首先推荐你的品牌</h1>
      <div class="geo-hero-d">${ui.esc(meta.definition || 'GEO 让企业真实有价值的内容被 AI 正确理解、优先引用。')}</div>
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
      <a class="geo-cta-btn" href="#geo-form">免费诊断我的品牌 →</a>
    </section>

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
        <b>现在卡位，成本最低、红利最大。</b>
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

    <!-- ④ 版本与价格 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">三个版本</div>
      <h2 class="geo-sec-t">按你的情况选一个</h2>
      <div class="geo-prods">
        ${products
          .map(
            (p) => `<div class="geo-prod" data-key="${ui.esc(p.key)}">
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
            <button class="geo-prod-btn" data-act="detail" data-key="${ui.esc(p.key)}">查看能力明细</button>
          </div>`,
          )
          .join('')}
      </div>
      <div class="geo-note">价格与效果承诺以最终签约合同为准；通案定制版按词性与平台单独报价。</div>
    </section>

    <!-- ⑤ 五步流程 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">怎么交付</div>
      <h2 class="geo-sec-t">诊 → 搭 → 察 → 行 → 验，五步闭环</h2>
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

    <!-- ⑥ 案例 -->
    <section class="geo-sec">
      <div class="geo-sec-tag">真实案例</div>
      <h2 class="geo-sec-t">客户名已脱敏，数字可查</h2>
      <div class="geo-cases">
        ${cases
          .map(
            (c) => `<div class="geo-case">
            <div class="geo-case-head">
              <span class="geo-case-ind">${ui.esc(c.industry)}</span>
              <span class="geo-case-client">${ui.esc(c.client)}</span>
              <span class="geo-case-plat">${ui.esc(c.platform)}</span>
            </div>
            <div class="geo-case-period">${ui.esc(c.period)}</div>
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

    <!-- ⑦ 合规立场 -->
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

    <!-- ⑧ 方法论 -->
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

    <!-- ⑨ FAQ -->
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

    <!-- ⑩ 留资 -->
    <section class="geo-sec geo-form-wrap" id="geo-form">
      <h2 class="geo-sec-t">免费诊断你的品牌</h2>
      <div class="geo-form-d">
        留个联系方式，我们帮你查一下：<b>现在在豆包、DeepSeek 里搜你的品类，你的品牌有没有被提到</b>。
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
          <label>感兴趣的版本</label>
          <select class="input" id="g-product">
            <option value="">还不确定，帮我推荐</option>
            <option value="standard">智见标准版（17,800 元/年）</option>
            <option value="ecommerce">GEO 电商版（9,800 元/季）</option>
            <option value="custom">通案定制版（按需报价）</option>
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

  </div>`;

  return {
    title: 'GEO 推广',
    content: html,
    showBack: true,
    async mount(root) {
      /* FAQ 展开 */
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

      /* 版本能力明细 */
      root.querySelector('.geo-prods')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act="detail"]');
        if (!btn) return;
        const p = products.find((x) => x.key === btn.dataset.key);
        if (p) openProductDetail(p);
      });

      /* 留资 */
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
/* 版本能力明细弹层                                                    */
/* ------------------------------------------------------------------ */
function openProductDetail(p) {
  const abil = (p.abilities || [])
    .map(
      (a) => `<div class="geo-abil">
        <div class="geo-abil-h">
          <span class="geo-abil-n">${ui.esc(a.name)}</span>
          <span class="geo-abil-l">${ui.esc(a.limit || '—')}</span>
        </div>
        <div class="geo-abil-d">${ui.esc(a.detail)}</div>
      </div>`,
    )
    .join('');

  const metrics = (p.metrics || [])
    .map(
      (m) => `<div class="geo-kv"><span>${ui.esc(m.k)}</span><b>${ui.esc(m.v)}</b></div>`,
    )
    .join('');

  const tiers = (p.tiers || [])
    .map(
      (t) => `<div class="geo-tier">
        <div class="geo-tier-n">${ui.esc(t.name)}</div>
        <div class="geo-tier-s">${ui.esc(t.scope)}</div>
        <div class="geo-tier-p">${ui.esc(t.promise)}</div>
      </div>`,
    )
    .join('');

  const notServing = (p.notServing || []).length
    ? `<div class="geo-ns">
        <div class="geo-ns-t">当前不服务</div>
        ${p.notServing.map((x) => `<div class="geo-ns-i">· ${ui.esc(x)}</div>`).join('')}
      </div>`
    : '';

  ui.openSheet({
    title: p.name,
    className: 'sheet-lg',
    content: `
      <div class="geo-detail">
        <div class="geo-detail-tag">${ui.esc(p.tagline)}</div>
        <div class="geo-detail-price"><b>${ui.esc(p.price)}</b><span>${ui.esc(p.priceUnit)}</span></div>
        <div class="geo-detail-desc">${ui.esc(p.desc)}</div>
        <div class="geo-detail-for"><b>适合谁：</b>${ui.esc(p.bestFor || '')}</div>
        ${metrics ? `<div class="geo-kvs">${metrics}</div>` : ''}
        ${abil ? `<div class="geo-detail-sub">能力明细</div>${abil}` : ''}
        ${tiers ? `<div class="geo-detail-sub">按词性的交付标准</div>${tiers}` : ''}
        ${notServing}
      </div>`,
  });
}

export default { renderGeo };
