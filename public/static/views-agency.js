/**
 * 代理项目专题（#/agency）
 *
 * 把小鱼来了在做的代理 / 合作项目汇总到一个入口：
 *   强脑科技（战略合作伙伴）、河上镇大桥福泽园公墓（代理项目）、
 *   中甲AI（产教培训）、360GEO（GEO 推广）、算力服务器投资（中算控股 × 硅普科技）。
 *
 * 每个项目都指向它自己的专题页；本页只做导航与概览，不重复写价格与政策，
 * 也不在公开页展示佣金比例（2026-12-21 用户要求）。
 */
import * as ui from './ui.js';

const ITEMS = [
  {
    href: '#/brainco',
    badge: '🧠 战略合作伙伴',
    name: '强脑科技 · BrainCo',
    desc: '脑机接口 + 具身智能 · 高校整体解决方案',
    chips: ['灵巧手', '双臂机器人', '32 通道脑电', '脑控机器人'],
    img: '/static/brainco/brainco-logo.png',
    tone: 'blue',
  },
  {
    href: '#/fuzeyuan',
    badge: '🕊️ 代理项目',
    name: '河上镇大桥福泽园公墓',
    desc: '萧山区河上镇 · 西大山倚靠 永兴河环抱 · 生态墓 / 精品墓 / 艺术设计墓',
    chips: ['单穴 ¥29,800 起', '双穴 ¥45,000 起', '杭州市内免费接送'],
    img: '/static/fuzeyuan/brochure-1.jpg',
    tone: 'green',
  },
  {
    href: '#/zhongjia',
    badge: '🎓 产教合作伙伴',
    name: '中甲AI · AI 培训',
    desc: 'AI 职业技能实训 · AIGC 影视创作 × AI 大模型开发',
    chips: ['20000㎡ 教学科研总部', '1000+ 联动高校', '真实项目实训', '人才输送'],
    art: '🎓',
    tone: 'orange',
  },
  {
    href: '#/geo',
    badge: '🤖 GEO 推广',
    name: '360GEO',
    desc: 'AI 搜索时代 · 让 AI 读懂并推荐你的品牌',
    chips: ['品牌可见度诊断', '品牌知识底座', '结构化内容', '效果监测'],
    art: '🤖',
    tone: 'purple',
  },
  {
    href: '#/suansuan',
    badge: '⚡ 代理项目',
    name: '算力服务器投资',
    desc: '中算控股 × 硅普科技 · 英伟达 Pro6000 推理算力 · 买卡托管 3 年，按月收租',
    chips: ['合作投入 15 万/卡', '月租 7,500 元/卡', '3 年闭口合同', '期满归对应子公司'],
    art: '⚡',
    tone: 'cyan',
  },
];

const APPLY_ABOUT = encodeURIComponent('我想了解【代理项目】合作');

export function renderAgency(ctx) {
  const html = `<div class="page ag-page">
    <div class="ag-hero">
      <div class="ag-hero-badge">🤝 代理项目专题</div>
      <div class="ag-hero-t">代理项目 · 精选合作</div>
      <div class="ag-hero-s">强脑科技 · 福泽园公墓 · 中甲AI · 360GEO · 算力服务器投资 —— 一个入口看全</div>
    </div>

    <div class="ag-list">
      ${ITEMS.map(
        (x) => `<a class="ag-card ag-${x.tone}" href="${x.href}">
          <div class="ag-art">${
            x.img
              ? `<img src="${ui.esc(x.img)}" alt="${ui.esc(x.name)}" loading="lazy">`
              : `<span>${ui.esc(x.art || '🤝')}</span>`
          }</div>
          <div class="ag-body">
            <div class="ag-badge">${ui.esc(x.badge)}</div>
            <div class="ag-name">${ui.esc(x.name)}</div>
            <div class="ag-desc">${ui.esc(x.desc)}</div>
            <div class="ag-chips">${x.chips.map((c) => `<span>${ui.esc(c)}</span>`).join('')}</div>
            <div class="ag-go">进入专题 ›</div>
          </div>
        </a>`,
      ).join('')}
    </div>

    <div class="ag-cta">
      <div class="ag-cta-t">想成为代理 / 渠道伙伴？</div>
      <div class="ag-cta-d">欢迎渠道伙伴、主理人、机构推荐客户或联合推广，合作细则面谈。</div>
      <div class="row gap8 mt12" style="flex-wrap:wrap">
        <a class="btn btn-primary" href="#/contact-us?topic=agency&about=${APPLY_ABOUT}">咨询代理合作</a>
        <a class="btn" href="#/steward">了解主理人 / 渠道合作 ›</a>
      </div>
    </div>

    <div class="ag-foot">本页为合作项目汇总导航；各项目详情、价格与政策以其专题页和园区 / 合作方正式口径为准。</div>
  </div>`;

  return { title: '代理项目专题', content: html, activeTab: 'home', showBack: true };
}

export default { renderAgency };
