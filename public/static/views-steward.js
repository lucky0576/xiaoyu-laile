/**
 * 小鱼来了 — 主理人（#/steward）
 *
 * 三类：城市主理人 / 行业主理人 / 渠道主理人
 *
 * 2026-11 起收年费，流程：
 *   提交申请 → 审核（1~3 工作日）→ 审核通过 → 付年费 → 管理员确认到账 → 开通一年
 *
 * 和服务商的区别：
 *   服务商 = 能干活的公司（EPC、设计、施工…）
 *   主理人 = 帮平台在一个城市 / 一个行业 / 一条渠道里张罗事的人
 */

import * as ui from './ui.js';
import { service, isLoggedIn } from './api.js';
import { openQuickShare, setupWechatTopicShare } from './share.js';

/* 三类主理人的文案（价格从后台 meta 拿，前台不写死） */
const KIND_META = [
  {
    id: 'city',
    icon: '🏙️',
    name: '城市主理人',
    sub: '一个城市 / 一个区县',
    desc: '帮平台在你所在的城市组织活动、对接本地项目与资源。',
    need: ['本地人或有本地资源', '每月能组织 1 场活动', '能对接政府 / 园区 / 商协会'],
    gift: '赠送 1 个城市主理人名额（价值 ¥9,800）+ 2 个行业主理人名额（价值 ¥9,600）+ 2 个渠道主理人名额（价值 ¥5,960）',
    gain: ['期权激励', '本市主理人独家身份', '本地活动优先推荐位', '本市项目线索优先对接', '活动收益分成', '赠送 1 个城市主理人名额 + 2 个行业主理人名额 + 2 个渠道主理人名额', '代理项目佣金（城市主理人比例最高）', '有机会免费参加杭州科技经理人考试（初级，价值 ¥2,000）'],
    field: 'city',
    placeholder: '你负责的城市，如：杭州 / 台州椒江',
    fieldLabel: '负责城市',
  },
  {
    id: 'industry',
    icon: '🏭',
    name: '行业主理人',
    sub: '一个行业方向',
    desc: '深耕一个行业，负责该行业的内容、专家与项目对接。',
    need: ['该行业 3 年以上经验', '能判断项目质量', '有行业人脉或专家资源'],
    gift: '赠送 1 个行业主理人名额（价值 ¥4,800）+ 2 个渠道主理人名额（价值 ¥5,960）',
    gain: ['期权激励', '行业内容署名与曝光', '行业项目优先推送', '行业报告联合发布', '行业活动主讲席位', '赠送 1 个行业主理人名额 + 2 个渠道主理人名额', '代理项目佣金（行业主理人比例）', '有机会免费参加杭州科技经理人考试（初级，价值 ¥2,000）'],
    field: 'industry',
    placeholder: '你深耕的行业，如：储能 / 光伏 / 新材料',
    fieldLabel: '负责行业',
  },
  {
    id: 'channel',
    icon: '🔗',
    name: '渠道主理人',
    sub: '一条渠道 / 一批客户',
    desc: '手里有稳定的客户或渠道，帮平台把服务推给需要的人。',
    need: ['有企业客户资源', '能对接决策人', '有服务交付或转介绍经验'],
    gift: '赠送 1 个渠道主理人名额（价值 ¥2,980）',
    gain: ['期权激励', '服务佣金 / 分成', '合作方案支持', '联合拜访与培训', '渠道专属物料', '赠送 1 个渠道主理人名额（价值 ¥2,980）', '代理项目佣金（渠道主理人比例）', '有机会免费参加杭州科技经理人考试（初级，价值 ¥2,000）'],
    field: 'channel',
    placeholder: '你的渠道类型，如：商协会 / 园区服务商 / 财税代理',
    fieldLabel: '渠道类型',
    // 赠送名额显示价值：1 个渠道主理人名额 = 年费 ¥2,980
    giftValue: 2980,
  },
];

const money = (n) => '¥' + Number(n || 0).toLocaleString('zh-CN');

/* 代理项目佣金（表格：项目 / 渠道 / 行业 / 城市 / 备注） */
const COMMISSION = [
  { name: '江浙沪光伏开发', ch: '0.1–0.4 元/W', ind: '0.1–0.4 元/W', city: '0.1–0.4 元/W', note: '约 1MW ≈ 10 万元收入（按 0.1 元/W 测算）' },
  { name: 'AI 线下培训', ch: '10%', ind: '12%', city: '13%', note: '20 人开班' },
  { name: '杭州公墓', ch: '7%', ind: '9%', city: '11%', note: '按成交结算' },
  { name: '强脑科技出售', ch: '7%', ind: '9%', city: '11%', note: '按成交结算' },
  { name: '360GEO', ch: '20%', ind: '30%', city: '40%', note: '按签约金额结算' },
  { name: '算力服务投资', ch: '3%', ind: '5%', city: '6%', note: '按成交金额结算' },
  { name: '工程项目推进成功', ch: '60%', ind: '70%', city: '80%', note: '项目推进成功佣金' },
  { name: '签订新增代理项目', ch: '—', ind: '—', city: '—', note: '小鱼来了只收取利润的 10%（其余 90% 归主理人）' },
];

const STATUS_TEXT = { pending: '审核中', approved: '已通过', rejected: '未通过' };
const STATUS_BADGE = { pending: 'warn', approved: 'ok', rejected: 'gray' };

function payLabel(s) {
  if (s.paymentStatus === 'paid' && s.expiresAt) {
    const t = Date.parse(s.expiresAt);
    const ok = Number.isFinite(t) && t > Date.now();
    return ok ? `有效期至 ${ui.fmtDate(s.expiresAt)}` : '已到期';
  }
  if (s.paymentStatus === 'claimed') return '已提交付款，等待核对';
  if (s.status === 'approved') return '待支付服务费';
  return '';
}

function mineHtml(items) {
  if (!items.length) return '';
  return `<div class="card card-pad mt12">
    <div class="strong mb8">📋 我的主理人申请</div>
    ${items
      .map((s) => {
        const pay = payLabel(s);
        // 申请提交后就能付：只要没被驳回、钱还没到账，就给付款入口
        const needPay = s.status !== 'rejected' && s.paymentStatus !== 'paid';
        return `<div class="st-mine">
          <div class="st-mine-head">
            <span class="st-mine-name">${ui.esc(s.kindName || '')}</span>
            <span class="badge ${STATUS_BADGE[s.status] || 'gray'}">${STATUS_TEXT[s.status] || s.status}</span>
          </div>
          <div class="st-mine-meta">${ui.esc(
            [s.city, s.industry, s.channel].filter(Boolean).join(' · ') || '未填写定位',
          )} · ${ui.fmtRelative(s.createdAt)}</div>
          <div class="st-mine-fee">${ui.esc(s.planName || '年付')} ${money(s.fee)}${s.months ? `（开通 ${Number(s.months)} 个月）` : ''}${pay ? ' · ' + ui.esc(pay) : ''}</div>
          ${s.reason ? `<div class="st-mine-reason">原因：${ui.esc(s.reason)}</div>` : ''}
          ${
            needPay
              ? `<button class="btn btn-sm btn-primary mt8" type="button" data-pay="${ui.esc(s.id)}" data-fee="${s.fee}" data-kindname="${ui.esc(
                  s.kindName || '',
                )}" data-planname="${ui.esc(s.planName || '')}">💳 支付${ui.esc(s.planName || '年付')} ${money(s.fee)}</button>`
              : ''
          }
        </div>`;
      })
      .join('')}
  </div>`;
}

export async function renderSteward(ctx) {
  if (!isLoggedIn()) {
    ctx.nav(`#/login?redirect=${encodeURIComponent('#/steward')}`);
    return { title: '成为主理人', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>' };
  }

  const [metaRes, mineRes, listRes, payRes] = await Promise.all([
    service.stewardMeta().catch(() => ({})),
    service.stewardMine().catch(() => ({ items: [] })),
    service.stewards({}).catch(() => ({ items: [] })),
    service.levels().catch(() => ({})),
  ]);
  const counts = metaRes?.counts || {};
  const fees = metaRes?.fees || {};
  const payCfg = payRes?.payment || {};
  const mine = mineRes?.items || [];
  const active = listRes?.items || [];
  const prices = metaRes?.prices || {};
  const plans = (metaRes?.plans && metaRes.plans.length ? metaRes.plans : [
    { id: 'month', name: '月付', months: 1 },
    { id: 'quarter', name: '季度付', months: 3 },
    { id: 'year', name: '年付', months: 12 },
  ]);
  const planNameOf = (pid) => (plans.find((p) => p.id === pid) || {}).name || pid;
  const priceOf = (kind, plan) => {
    const p = prices[kind];
    if (p && Number.isFinite(Number(p[plan]))) return Number(p[plan]);
    const y = Number(fees[kind] || 0);
    if (plan === 'month') return Math.round(y / 10);
    if (plan === 'quarter') return Math.round(y / 10) * 3;
    return y;
  };
  // 费用从小到大：渠道（¥2,980）→ 行业（¥4,800）→ 城市（¥9,800）
  const sortedKinds = [...KIND_META].sort((a, b) => priceOf(a.id, 'year') - priceOf(b.id, 'year'));

  const html = `<div class="page st-page">
    <div class="st-hero">
      <div class="st-hero-t">🤝 成为主理人</div>
      <div class="st-hero-d">
        平台不自己铺人 —— 每个城市、每个行业、每条渠道，
        由一位<b>主理人</b>来张罗。你出人脉和判断，我们出平台和工具。
      </div>
      <div class="st-hero-tags">
        <span>城市主理人 5 个</span>
        <span>行业主理人 20 个</span>
        <span>渠道主理人 50 个</span>
      </div>
      <div class="mt12"><button class="btn btn-sm" id="st-share-top" type="button">🔗 分享给朋友</button></div>
      <div class="tiny dim mt8" style="line-height:1.85">
        🎓 主理人<b>有机会免费参加杭州科技经理人考试（初级，价值 ¥2,000）</b>。
      </div>
      <div class="tiny dim mt8" style="line-height:1.85">
        🎁 三类主理人均享 <b>期权激励</b>；城市主理人赠送 <b>1 个城市主理人名额（价值 ¥9,800）+ 2 个行业主理人名额（价值 ¥9,600）+ 2 个渠道主理人名额（价值 ¥5,960）</b>；行业主理人赠送 <b>1 个行业主理人名额（价值 ¥4,800）+ 2 个渠道主理人名额（价值 ¥5,960）</b>；渠道主理人赠送 <b>1 个渠道主理人名额（价值 ¥2,980）</b>。
      </div>
      <div class="tiny dim mt8" style="line-height:1.85">
        💳 支持 <b>月付 / 季度付 / 年付</b>；费用按 <b>月付 ‹ 季度付 ‹ 年付</b> 递增，年付最省。
      </div>
    </div>

    <div class="card card-pad mt12" id="st-intro-video">
      <div class="row between mb8" style="align-items:center">
        <div class="strong">🎬 视频介绍｜主理人计划</div>
        <button class="btn btn-sm" id="st-share" type="button">🔗 分享</button>
      </div>
      <video controls playsinline preload="metadata" poster="/static/intro/steward-poster.jpg"
        style="width:100%;border-radius:12px;display:block;background:#000;aspect-ratio:16/9;object-fit:contain">
        <source src="/static/intro/steward-intro.mp4" type="video/mp4">
        你的浏览器不支持视频播放，<a href="/static/intro/steward-intro.mp4" target="_blank" rel="noopener">点此观看视频介绍</a>。
      </video>
      <div class="tiny dim mt8">86 秒看懂主理人计划：35 岁以后的出路 · 5 席城市 · 20 席行业 · 50 席渠道 · 佣金与权益。</div>
    </div>

    <div class="card card-pad mt12" id="st-option-plan">
      <div class="strong mb8">🎁 主理人期权奖励计划</div>
      <div class="small muted" style="line-height:1.9">
        · <b>适用对象</b>：通过审核并开通的<b>城市 / 行业 / 渠道主理人</b>（服务费有效期内）。<br>
        · <b>奖励形式</b>：公司<b>期权</b>，签订《期权授予协议》，通过持股平台 / 股权代持持有。<br>
        · <b>授予方式</b>：<b>基础授予</b>（首次开通并完成首年考核）+ <b>贡献追加</b>（年度项目落地、客户签约、活动与内容贡献达标）。<br>
        · <b>成熟安排</b>：<b>4 年成熟，满 1 年成熟 25%</b>，之后每满一年成熟 25%；退出时未成熟部分自动失效。<br>
        · <b>名额赠送</b>：城市主理人赠送 1 个城市主理人名额（价值 ¥9,800）+ 2 个行业主理人名额（价值 ¥9,600）+ 2 个渠道主理人名额（价值 ¥5,960）；行业主理人赠送 1 个行业主理人名额（价值 ¥4,800）+ 2 个渠道主理人名额（价值 ¥5,960）；渠道主理人赠送 1 个渠道主理人名额（价值 ¥2,980）。<br>
        · 具体额度、行权价格与条件以双方签署的《期权授予协议》为准；期权为长期激励，不构成固定薪资或收益承诺。
      </div>
    </div>

    <div class="card card-pad mt12" id="st-commission">
      <div class="strong mb8">💰 代理项目佣金</div>
      <div class="small muted mb8" style="line-height:1.8">主理人推荐并促成的代理项目，按下表比例结算佣金：</div>
      <div class="st-comm-wrap">
        <table class="st-comm-table">
          <thead><tr><th>项目</th><th>渠道主理人佣金</th><th>行业主理人佣金</th><th>城市主理人佣金</th><th>备注</th></tr></thead>
          <tbody>
            ${COMMISSION.map((c) => `<tr>
              <td class="st-comm-name">${ui.esc(c.name)}</td>
              <td class="rate">${ui.esc(c.ch)}</td>
              <td class="rate">${ui.esc(c.ind)}</td>
              <td class="rate">${ui.esc(c.city)}</td>
              <td class="st-comm-note">${ui.esc(c.note || '')}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="tiny dim mt8" style="line-height:1.75">· 佣金比例按主理人类型（渠道 / 行业 / 城市）分档，具体以《主理人合作协议》及单个项目约定为准；<br>· 光伏 1MW 约 10 万元收入按 0.1 元/W 测算，最终以项目实际装机容量与合同为准。</div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">💳 关于费用（月付 / 季度付 / 年付）</div>
      <div class="small muted" style="line-height:1.9">
        · 主理人是<b>独家身份</b>（一个城市 / 一个行业 / 一条渠道只授权一位），所以要收服务费，
          避免占坑不用。<br>
        · <b>三种付费方式</b>：<b>月付</b>（年费的 1/10，开通 1 个月）&lt;<b>季度付</b>（月付 × 3，开通 3 个月）&lt;<b>年付</b>（年费原价，开通 12 个月，最划算）。<br>
        · 流程：提交申请并选择付费方式（<b>同时即可付款</b>）→ 审核 1~3 个工作日 + 确认到账 → 按所选周期开通。<br>
        · 审核与付款并行：钱先到、审核后通过，两者都齐了才开通主理人身份。<br>
        · <b>若审核未通过，已付费用原路全额退回</b>；开通后 30 天内不满意也可申请全额退款。<br>
        · 到期前 30 天会提醒续费，不续则自动下架主理人身份。
      </div>
    </div>

    <div class="card card-pad mt12" id="st-perk-exam">
      <div class="strong mb8">🎓 主理人专属权益 · 杭州科技经理人考试（初级）</div>
      <div class="small muted" style="line-height:1.9">
        · 成为主理人后，<b>有机会免费参加杭州科技经理人考试（初级）</b>，<b>价值 ¥2,000</b>。<br>
        · 具体考期、名额与报名方式以平台当期通知为准；名额有限，先到先得。
      </div>
    </div>

    ${sortedKinds.map(
      (k) => `<div class="st-card" data-kind-card="${k.id}">
        <div class="st-card-head">
          <div class="st-card-ico">${k.icon}</div>
          <div class="st-card-title">
            <div class="st-card-name">${ui.esc(k.name)}</div>
            <div class="st-card-sub">${ui.esc(k.sub)}</div>
          </div>
          <button class="btn btn-sm btn-primary" data-apply="${k.id}" type="button">申请</button>
        </div>
        <div class="st-fee-row">
          <div class="st-fee">月付 <b>${money(priceOf(k.id, 'month'))}</b>/月　·　季度付 <b>${money(priceOf(k.id, 'quarter'))}</b>/季　·　年付 <b>${money(priceOf(k.id, 'year'))}</b>/年 <span class="st-gift">年付最省</span></div>
          ${k.gift ? `<div class="st-gift">🎁 ${ui.esc(k.gift)}</div>` : ''}
        </div>
        <div class="st-card-desc">${ui.esc(k.desc)}</div>
        <div class="st-two-col">
          <div>
            <div class="st-col-t">需要什么</div>
            ${k.need.map((x) => `<div class="st-li">· ${ui.esc(x)}</div>`).join('')}
          </div>
          <div>
            <div class="st-col-t">能得到什么</div>
            ${k.gain.map((x) => `<div class="st-li">· ${ui.esc(x)}</div>`).join('')}
          </div>
        </div>
      </div>`,
    ).join('')}

    ${mineHtml(mine)}

    ${
      active.length
        ? `<div class="card card-pad mt12">
            <div class="strong mb8">👥 已开通的主理人（${active.length}）</div>
            ${active
              .slice(0, 20)
              .map(
                (s) => `<div class="st-row">
                  <span class="st-row-kind">${ui.esc(s.kindName || '')}</span>
                  <span class="st-row-name">${ui.esc(s.name || '')}</span>
                  <span class="st-row-meta">${ui.esc([s.city, s.industry, s.channel].filter(Boolean).join(' · '))}</span>
                </div>`,
              )
              .join('')}
          </div>`
        : ''
    }

    <div class="tiny dim center mt16" style="padding-bottom:24px">
      对合作方式有疑问？<a href="#/contact-us" style="color:#0b74ff">写信给管理员 ›</a>
    </div>
  </div>`;

  return {
    title: '成为主理人',
    content: html,
    showBack: true,
    mount(root) {
      /* ---------------- 视频 / 分享 ---------------- */
      const stewardShareUrl = location.href.split('#')[0] + '#/steward';
      const stewardShareDesc = '城市主理人 5 个 · 行业主理人 20 个 · 渠道主理人 50 个。你出人脉和判断，我们出平台和工具：期权激励、项目佣金、赠送主理人名额，还有机会免费参加杭州科技经理人考试（初级，价值 ¥2,000）。';
      const shareSteward = () => {
        try {
          openQuickShare({
            title: '小鱼来了 · 主理人计划',
            desc: stewardShareDesc,
            url: stewardShareUrl,
            image: '/static/intro/steward-poster.jpg',
            tag: '小鱼来了 · 主理人计划',
          }).catch(() => ui.toast('分享失败，请稍后重试', 'err'));
        } catch (e) {
          ui.toast('分享失败，请稍后重试', 'err');
        }
      };
      root.querySelector('#st-share')?.addEventListener('click', shareSteward);
      root.querySelector('#st-share-top')?.addEventListener('click', shareSteward);
      try {
        setupWechatTopicShare({
          title: '小鱼来了 · 主理人计划',
          desc: '城市主理人 5 个 · 行业主理人 20 个 · 渠道主理人 50 个。期权激励 + 项目佣金，等你来。',
          url: stewardShareUrl,
          image: '/static/intro/steward-poster.jpg',
        }).catch(() => {});
      } catch (e) {}

      /* ---------------- 申请表单 ---------------- */
      const openForm = (kindId) => {
        const k = KIND_META.find((x) => x.id === kindId);
        if (!k) return;
        let planId = 'year';
        const feeOf = (pid) => priceOf(k.id, pid);
        const planName = (pid) => planNameOf(pid);
        const mask = document.createElement('div');
        mask.className = 'cbook-mask';
        mask.innerHTML = `<div class="cbook-sheet cbook-form">
          <div class="cbook-head">
            <div class="strong">${k.icon} 申请${ui.esc(k.name)}</div>
            <button class="cbook-x" type="button" aria-label="关闭">✕</button>
          </div>
          <div class="st-form-fee">应付：<b id="st-pay-amount">${money(feeOf(planId))}</b> · 审核通过后支付</div>
          ${k.gift ? `<div class="st-form-gift">🎁 ${ui.esc(k.gift)}</div>` : ''}
          <div class="cbook-fields">
            <label class="cbook-label">付费方式 <span class="cbook-req">*必选</span></label>
            <div class="chips mb12" id="st-plan-pick">
              ${plans
                .map(
                  (p) =>
                    `<a class="chip ${p.id === planId ? 'active' : ''}" data-plan="${p.id}" href="javascript:void(0)">${ui.esc(p.name)} ${money(feeOf(p.id))}</a>`,
                )
                .join('')}
            </div>
            <div class="tiny dim mb8" id="st-plan-hint">月付 1 个月 · 季度付 3 个月 · 年付 12 个月（年付最省）</div>
            <label class="cbook-label">${ui.esc(k.fieldLabel)} <span class="cbook-req">*必填</span></label>
            <input class="input" id="st-field" maxlength="60" placeholder="${ui.esc(k.placeholder)}">
            <label class="cbook-label">姓名 <span class="cbook-req">*必填</span></label>
            <input class="input" id="st-name" maxlength="40" value="${ui.esc(ctx.state.user?.nickname || '')}">
            <label class="cbook-label">手机号</label>
            <input class="input" id="st-phone" maxlength="20" inputmode="tel" value="${ui.esc(ctx.state.user?.phone || '')}">
            <label class="cbook-label">微信</label>
            <input class="input" id="st-wechat" maxlength="40" placeholder="微信号（选填）">
            <label class="cbook-label">你的资源 / 优势 <span class="tiny dim">（选填，写清楚更容易过）</span></label>
            <textarea class="input" id="st-res" rows="3" maxlength="800" placeholder="例如：在杭州有 3 个产业园区关系，每年组织 6 场活动"></textarea>
            <label class="cbook-label">自我介绍 <span class="tiny dim">（选填）</span></label>
            <textarea class="input" id="st-intro" rows="2" maxlength="800"></textarea>
            <label class="st-agree">
              <input type="checkbox" id="st-agree-fee">
              <span>我已知晓：审核通过后需支付 <b id="st-agree-amount">${money(feeOf(planId))}</b>（<span id="st-agree-plan">${ui.esc(planName(planId))}</span>），才能开通主理人身份</span>
            </label>
          </div>
          <button class="btn btn-primary btn-block mt12" id="st-submit" type="button">提交申请</button>
          <div class="tiny dim center mt8">提交后可直接付款，审核 1~3 个工作日；未通过全额退款</div>
        </div>`;
        document.body.appendChild(mask);
        const close = () => mask.remove();
        mask.querySelector('.cbook-x').addEventListener('click', close);
        mask.addEventListener('click', (e) => {
          if (e.target === mask) close();
        });
        mask.querySelector('#st-field').focus();

        /* 切换 月付 / 季度付 / 年付：同步金额与确认文案 */
        const syncPlan = () => {
          mask.querySelector('#st-pay-amount').textContent = money(feeOf(planId));
          mask.querySelector('#st-agree-amount').textContent = money(feeOf(planId));
          mask.querySelector('#st-agree-plan').textContent = planName(planId);
          const months = (plans.find((p) => p.id === planId) || {}).months || 12;
          mask.querySelector('#st-plan-hint').textContent = `${planName(planId)}：开通 ${months} 个月${planId === 'year' ? '（最划算）' : ''}`;
        };
        mask.querySelector('#st-plan-pick')?.addEventListener('click', (e) => {
          const a = e.target.closest('[data-plan]');
          if (!a) return;
          e.preventDefault();
          planId = a.getAttribute('data-plan') || 'year';
          mask.querySelectorAll('#st-plan-pick [data-plan]').forEach((x) => x.classList.toggle('active', x === a));
          syncPlan();
        });

        mask.querySelector('#st-submit').addEventListener('click', async () => {
          const value = (mask.querySelector('#st-field').value || '').trim();
          const name = (mask.querySelector('#st-name').value || '').trim();
          const phone = (mask.querySelector('#st-phone').value || '').trim();
          const wechat = (mask.querySelector('#st-wechat').value || '').trim();
          const agreed = mask.querySelector('#st-agree-fee').checked;
          if (!value) return ui.toast(`请填写${k.fieldLabel}`, 'err');
          if (!name) return ui.toast('请填写姓名', 'err');
          if (!phone && !wechat) return ui.toast('手机号或微信至少填一个', 'err');
          if (!agreed) return ui.toast('请先勾选「已知晓费用」', 'err');

          const body = {
            kind: k.id,
            plan: planId,
            name,
            phone,
            wechat,
            resources: (mask.querySelector('#st-res').value || '').trim(),
            intro: (mask.querySelector('#st-intro').value || '').trim(),
          };
          if (k.id === 'city') body.city = value;
          if (k.id === 'industry') body.industry = value;
          if (k.id === 'channel') body.channel = value;

          const btn = mask.querySelector('#st-submit');
          btn.disabled = true;
          btn.textContent = '提交中…';
          try {
            const r = await service.stewardApply(body);
            const app = r?.application || r || {};
            close();
            ui.toast('申请已提交，可直接付款', 'ok');
            /*
             * 提交后直接进付款：审核与付款并行，
             * 钱到账 + 审核通过 → 开通一年；审核没过则全额退款。
             */
            if (app.id) openPay(app.id, app.fee || feeOf(planId), k.name, app.planName || planName(planId));
            else ctx.nav(`#/steward?t=${Date.now()}`);
          } catch (err) {
            ui.toast(err.message || '提交失败', 'err');
            btn.disabled = false;
            btn.textContent = '提交申请';
          }
        });
      };

      root.querySelectorAll('[data-apply]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openForm(btn.getAttribute('data-apply'));
        });
      });

      /* ---------------- 付服务费（扫码 / 转账 + 我已付款） ---------------- */
      const openPay = (id, fee, kindName, planNameArg = '') => {
        const pay = payCfg || {};
        const mask = document.createElement('div');
        mask.className = 'cbook-mask';
        mask.innerHTML = `<div class="cbook-sheet cbook-form">
          <div class="cbook-head">
            <div>
              <div class="strong">💳 支付服务费</div>
              <div class="tiny dim">${ui.esc(kindName)}${planNameArg ? ' · ' + ui.esc(planNameArg) : ''} · ${money(fee)}</div>
            </div>
            <button class="cbook-x" type="button" aria-label="关闭">✕</button>
          </div>
          <div class="pay-tabs" style="margin-top:10px">
            <button class="pay-tab on" data-mode="wechat" type="button">💚 微信</button>
            <button class="pay-tab" data-mode="alipay" type="button">💙 支付宝</button>
            <button class="pay-tab" data-mode="bank" type="button">🏦 银行卡</button>
          </div>
          <div class="pay-body">
            <div class="pay-pane" data-pane="wechat">
              ${
                pay.wechatQr
                  ? `<img class="pay-qr" src="${ui.esc(ui.safeUrl(pay.wechatQr))}" alt="微信收款码">
                     <div class="pay-qr-tip">微信「扫一扫」付款</div>
                     ${pay.wechatName ? `<div class="pay-qr-name">收款人：${ui.esc(pay.wechatName)}</div>` : ''}`
                  : '<div class="empty">暂未配置微信收款码，请用银行卡转账</div>'
              }
            </div>
            <div class="pay-pane hide" data-pane="alipay">
              ${
                pay.alipayQr
                  ? `<img class="pay-qr" src="${ui.esc(ui.safeUrl(pay.alipayQr))}" alt="支付宝收款码">
                     <div class="pay-qr-tip">支付宝「扫一扫」付款</div>
                     ${pay.alipayName ? `<div class="pay-qr-name">收款人：${ui.esc(pay.alipayName)}</div>` : ''}`
                  : '<div class="empty">暂未配置支付宝收款码</div>'
              }
            </div>
            <div class="pay-pane hide" data-pane="bank">
              ${
                pay.bankAccount
                  ? `<div class="pay-bank">
                       <div class="pay-bank-row"><span>开户行</span><b>${ui.esc(pay.bankName || '—')}</b></div>
                       <div class="pay-bank-row"><span>户名</span><b>${ui.esc(pay.bankHolder || '—')}</b></div>
                       <div class="pay-bank-row hi"><span>卡号</span><b class="pay-card" data-copy="${ui.esc(
                         pay.bankAccount,
                       )}">${ui.esc(pay.bankAccount)}</b></div>
                     </div>
                     <button class="btn btn-outline btn-block mt8" id="st-copy-card" type="button">复制卡号</button>
                     <div class="pay-qr-tip">转账后请点下方「我已付款」</div>`
                  : '<div class="empty">暂未配置银行卡信息，请联系管理员</div>'
              }
            </div>
          </div>
          <button class="btn btn-primary btn-block mt12" id="st-paid" type="button">我已付款</button>
          <div class="tiny dim center mt8">管理员核对到账后开通（一般 1 个工作日内）</div>
        </div>`;
        document.body.appendChild(mask);
        const close = () => mask.remove();
        mask.querySelector('.cbook-x').addEventListener('click', close);
        mask.addEventListener('click', (e) => {
          if (e.target === mask) close();
        });
        mask.querySelector('.pay-tabs').addEventListener('click', (e) => {
          const b = e.target.closest('[data-mode]');
          if (!b) return;
          mask.querySelectorAll('.pay-tab').forEach((x) => x.classList.toggle('on', x === b));
          mask.querySelectorAll('.pay-pane').forEach((p) => {
            p.classList.toggle('hide', p.getAttribute('data-pane') !== b.dataset.mode);
          });
        });
        mask.querySelector('#st-copy-card')?.addEventListener('click', async () => {
          const { copyWithFeedback } = await import('./clipboard.js');
          await copyWithFeedback(String(pay.bankAccount || ''), { okText: '卡号已复制' }, ui);
        });

        mask.querySelector('#st-paid').addEventListener('click', async () => {
          const btn = mask.querySelector('#st-paid');
          btn.disabled = true;
          btn.textContent = '提交中…';
          try {
            await service.stewardClaimPaid(id);
            ui.toast('已提交，管理员核对到账后开通', 'ok');
            close();
            ctx.nav(`#/steward?t=${Date.now()}`);
          } catch (err) {
            ui.toast(err.message || '提交失败', 'err');
            btn.disabled = false;
            btn.textContent = '我已付款';
          }
        });
      };

      root.querySelectorAll('[data-pay]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          openPay(btn.getAttribute('data-pay'), Number(btn.getAttribute('data-fee')) || 0, btn.getAttribute('data-kindname') || '', btn.getAttribute('data-planname') || '');
        });
      });
    },
  };
}

export default { renderSteward };
