/**
 * 小鱼来了 — 企业服务（#/services）
 *
 * 给政府、园区、产业基金、企业看的服务页：
 * 私有化部署 / 信息代运营 / AI 尽调报告 / 产业级解决方案 等按需加购项。
 *
 * 联系路径：全部引导到站内「联系我」表单（topic=system/consult），
 * 提交后由管理员（平台负责人）接收并回复，不暴露其他人的联系方式。
 */

import * as ui from './ui.js';
import { shareText, copyWithFeedback } from './clipboard.js';
import { withSlogan } from './slogan.js';
import { COMPANY } from './company.js';

const PLANS = [
  {
    id: 'deploy',
    priceValue: 38000,
    icon: '🏛️',
    name: '私有化部署',
    tag: '最推荐 · 政府 / 园区 / 国企',
    price: '3.8 万 / 年',
    priceNote: '首年含部署 5 万',
    desc: '把整套平台装到你自己机房，数据不出内网。',
    includes: [
      '全部功能：信息发布、检索、AI 解析、招投标采集、会员管理',
      '部署到客户服务器（2 核 2G 即可运行，无需另购数据库）',
      '5 个工作日交付 + 2 小时培训 + 3 个月免费运维',
      '可按需接入本地数据源与内部系统',
    ],
    topic: 'system',
    about: '我想了解【私有化部署】方案',
  },
  {
    id: 'operate',
    priceValue: 28000,
    icon: '📝',
    name: '信息代运营',
    tag: '中小企业 / 工程项目方',
    price: '3,000 元 / 月',
    priceNote: '年付 2.8 万',
    desc: '你只管把资料丢过来，整理发布和转发我们做。',
    includes: [
      '每月 20 条信息整理与发布',
      '每周 1 次定向转发到合作渠道',
      '对接线索反馈（谁看了、谁问了）',
      '信息字段规范化，提高被搜到的概率',
    ],
    topic: 'consult',
    about: '我想了解【信息代运营】服务',
  },
  {
    id: 'report',
    priceValue: 800,
    icon: '🔍',
    name: 'AI 项目尽调报告',
    tag: '投资机构 / 需要评估项目的企业',
    price: '800 元 / 份',
    priceNote: '10 份起 6000 元',
    desc: '单项目分析报告，2 个工作日交付。',
    includes: [
      '项目要素梳理 + 结构化字段',
      '工商与资质核验、行业对标',
      '风险提示与可信度评分',
      'PDF 交付，8~12 页',
    ],
    topic: 'consult',
    about: '我想了解【AI 尽调报告】',
  },
  {
    id: 'bid-assistant',
    priceValue: 10000,
    icon: '📑',
    name: 'AI自动化招投标助手（仅限杭州）',
    tag: '仅限杭州 · 400 万以下小额交易',
    price: '10,000 元 / 年',
    priceNote: '一套 · 年费',
    desc: '仅限杭州，面向 400 万以下小额交易：自动寻标、读标、匹配资质、编制/核查标书、读取 CA 完成投标。',
    includes: [
      'AI 自动寻标：读招标公告/PDF/压缩包，按资质业绩匹配 400 万以下项目',
      '智能做标与核查：匹配资信业绩、模拟评分、资格性/响应性/形式性检查',
      'CA 读取与投标操作：打开网页、登录、上传标书、签到与结果查询',
      '杭州各区细则、材料清单与关键节点提醒',
    ],
    topic: 'consult',
    about: '我想了解【AI自动化招投标助手（小额交易400万以下·仅限杭州）】一套 10,000 元/年',
    note: '政策与平台规则以各区交易中心、招标文件最新通知为准；软件交付范围以合同为准。',
  },
  {
    id: 'finance',
    priceValue: 100000,
    icon: '💰',
    name: '企业融资服务',
    tag: '中小企业 / 项目方 / 需要融资的产业项目',
    price: '10 万起 / 年',
    priceNote: '或按融资额 3%–5% 计',
    desc: '帮你把项目讲清楚、把投资人找对，按进度推进。',
    includes: [
      '融资材料整理：商业计划书、财务预测、一页纸项目摘要',
      '投资人筛选与对接：按行业、阶段、区域定向推荐 20–30 家',
      '路演与跟进：安排路演、收集反馈、维护投资人关系',
      '尽调支持：协助整理尽调清单、配合资料准备',
      '条款沟通：协助理解估值、对赌、回购等常见条款',
      '按阶段交付，每阶段有明确产出物与时间节点',
    ],
    topic: 'invest',
    about: '我想了解【企业融资服务】',
    note:
      '本服务为融资顾问服务，不承诺融资结果、不代持资金、不承诺任何收益；' +
      '基础服务费与成功费按合同约定，涉及资金往来一律走对公账户。',
  },
];

/**
 * 创业辅导（OPC 陪跑）—— 2026-11 新增
 *
 * 来源：上城区 OPC 创业辅导服务报价单（编号 OPC-2026-11）
 * 三档递进：后一档包含前一档全部内容；一次性服务费，不成功不收费。
 */
/**
 * 平台订阅（主体产品）
 *
 * 与下文的「增值服务」是两层关系：
 *   订阅 = 打包买整套平台，按月/季/年付费，开箱即用
 *   增值服务 = 按需单买某一项（部署、数据、代运营、尽调等）
 *
 * 年度付费客户另赠 GEO 推广额度，档位越高额度越大。
 */
const SUB_PLANS = [
  {
    id: 'sub-basic',
    icon: '🌱',
    name: '基础版',
    tag: '普通企业 · 中小微',
    month: '1,980',
    quarter: '5,400',
    half: '10,400',
    year: '19,800',
    yearEq: '约 1,650 元/月',
    desc: '查政策、看产业、问 AI，一个人也能用得上。',
    includes: [
      '政策库 / 产业地图 / 载体库全量',
      '政策智能匹配',
      'AI 招商问答 50 次/月',
      '意向登记 10 条/月',
    ],
    geo: 'GEO 诊断报告 + 1 次监测',
    topic: 'consult',
  },
  {
    id: 'sub-pro',
    icon: '📈',
    name: '专业版',
    tag: '规模企业 · 上市公司',
    month: '4,980',
    quarter: '13,500',
    half: '26,000',
    year: '49,800',
    yearEq: '约 4,150 元/月',
    desc: '能留线索、能导数据，招商部门能真正用起来。',
    includes: [
      '基础版全部功能',
      'AI 招商问答 300 次/月',
      '意向登记 50 条/月',
      '线索后台与状态流转',
      '数据导出 Excel',
    ],
    geo: 'GEO 问题库 30 个 + 内容 40 篇/年',
    hit: true,
    hot: '最多人选',
    topic: 'consult',
  },
  {
    id: 'sub-flag',
    icon: '🏢',
    name: '旗舰版',
    tag: '央国企 · 集团总部',
    month: '11,800',
    quarter: '32,000',
    half: '62,000',
    year: '118,000',
    yearEq: '约 9,833 元/月',
    desc: '能集成、能定制页面，集团多部门协同。',
    includes: [
      '专业版全部功能',
      'AI 问答不限次',
      '意向登记 200 条/月',
      '开放接口 API',
      '定制专题页 1 个/年',
      '专属客户经理',
    ],
    geo: 'GEO 问题库 60 个 + 内容 80 篇/年',
    topic: 'system',
  },
  {
    id: 'sub-gov',
    icon: '🏛️',
    name: '政务版',
    tag: '政府机构 · 产业园区',
    month: '19,800',
    quarter: '53,500',
    half: '104,000',
    year: '198,000',
    yearEq: '约 16,500 元/月',
    desc: '换自己的标、有人驻场培训，直接对企业开放。',
    includes: [
      '旗舰版全部功能',
      '意向登记不限量',
      '定制专题页不限',
      '独立域名与品牌',
      '驻场培训 2 次/年',
      '数据本地化部署可选',
    ],
    geo: 'GEO 完整服务（问题库 120 个 + 内容 160 篇 + 月度监测）',
    topic: 'system',
  },
];

/**
 * 信息提醒包（订阅加购 / 年付赠送）
 *
 * 平台上的信息是流动的：新政策、新招标、新项目、新需求每天在变。
 * 提醒包解决的是「不用天天上来刷，有事直接推给你」。
 * 三种渠道：微信（实时）、邮箱（汇总）、短信（重要信息）。
 */
const ALERT_PLANS = [
  {
    id: 'alert-std',
    icon: '🔔',
    name: '标准提醒包',
    tag: '微信 + 邮箱',
    month: '199',
    quarter: '549',
    half: '1,020',
    year: '1,980',
    desc: '新政策、新招标、新项目、新需求，按你订阅的产业、城市、关键词推给你。',
    includes: [
      '微信推送（服务号 / 小程序订阅消息）',
      '邮箱每日汇总（可改为每周）',
      '自选 3 个板块',
      '按城市 + 关键词筛选',
      '可随时在后台改订阅条件',
    ],
    gift: '基础版 / 专业版 年付客户免费赠送',
    giftTo: ['sub-basic', 'sub-pro'],
    topic: 'consult',
  },
  {
    id: 'alert-pro',
    icon: '📢',
    name: '加强提醒包',
    tag: '微信 + 邮箱 + 短信',
    month: '499',
    quarter: '1,349',
    half: '2,560',
    year: '4,980',
    desc: '在标准版基础上加短信。招标截止、新政策发布这类重要信息，直接发到手机上。',
    includes: [
      '标准提醒包全部内容',
      '短信提醒 500 条 / 月',
      '不限板块数量',
      '优先推送（比标准版早 2 小时）',
      '可指定接收人（多手机号）',
    ],
    gift: '旗舰版 / 政务版 年付客户免费赠送',
    giftTo: ['sub-flag', 'sub-gov'],
    hit: true,
    topic: 'consult',
  },
];

/** 当前选中的计费周期（月/季/半年/年），模块级共享 */
let CUR_PERIOD = 'year';

/**
 * 服务商拿货价（渠道专享）
 *
 * 服务商 = 能干活的公司（渠道商、代理、集成商…），
 * 从平台按折扣拿货，再自行定价卖给终端客户，差价即利润。
 * 折扣按拿货周期递增：周期越长折扣越低。
 */
const RESELLER_PRICES = [
  {
    id: 'rs-brainco',
    icon: '🧠',
    name: '强脑科技（BrainCo）',
    note: '脑机接口、专注力训练等产品线',
    m3: '95 折',
    m6: '9 折',
    y1: '8.5 折',
    topic: 'agency',
  },
  {
    id: 'rs-geo',
    icon: '🤖',
    name: 'GEO 推广',
    note: '生成式引擎优化，让 AI 回答时优先推荐客户品牌',
    m3: '8 折',
    m6: '7 折',
    y1: '6 折',
    hit: true,
    topic: 'agency',
  },
];

const COACH_PLANS = [
  {
    id: 'coach-basic',
    priceValue: 3000,
    icon: '🧭',
    name: '基础陪跑',
    tag: '刚注册或准备注册',
    price: '3,000 元',
    priceNote: '一次性 · 2 周交付',
    desc: '先摸清政策和入口，知道能拿哪些钱。',
    includes: [
      '杭州 OPC 政策与资金通道梳理（专项 1 亿元/年 · 基金 10 亿元 · 担保贷 50 万 · 场景补助 300 万）',
      '资格条件适用性判断：能不能申、差什么',
      '申报材料清单 + 时间倒排表 1 份',
      '创业沙龙 / 赛事推荐与报名协助 ≥ 5 场',
      '微信答疑 30 天',
    ],
  },
  {
    id: 'coach-biz',
    priceValue: 5000,
    icon: '📐',
    name: '业务梳理',
    tag: '有产品或雏形，说不清客户是谁',
    price: '5,000 元',
    priceNote: '一次性 · 3 周交付',
    desc: '讲清楚你靠什么赚钱。',
    includes: [
      '含「基础陪跑」全部内容',
      '申报材料预审 1 轮',
      '业务梳理 2 小时：定位 / 客户 / 收入模型',
      '一页纸业务梳理稿 1 份',
      '商业计划书 / 一页纸打磨 1 轮',
      '业务推广（渠道、内容、节奏）1 个月',
      '投资沙龙 / 路演专场推荐 1 次',
      '微信答疑 45 天',
    ],
  },
  {
    id: 'coach-grow',
    priceValue: 10000,
    icon: '🚀',
    name: '推广与对接',
    tag: '业务已跑起来，缺曝光与资本',
    price: '10,000 元',
    priceNote: '一次性 · 6 周交付',
    desc: '见到人，或拿到钱。',
    includes: [
      '含「业务梳理」全部内容',
      '申报材料预审 2 轮',
      '业务梳理 3 次',
      '商业计划书 / 一页纸打磨 2 轮',
      '业务推广 3 个月',
      '投资沙龙 / 路演专场推荐 3 次 + 1 场定向路演',
      '投资人一对一 或 政府相关部门对接 1 次',
      '微信答疑 60 天',
    ],
  },
];

/**
 * 大额合作档位（几十万 ~ 几百万）。
 * 这类不是「买软件」，是「一起做一件事」，所以按项目报，
 * 但必须给出起价区间 —— 否则对方不知道要不要谈。
 */
const BIG_PLANS = [
  {
    id: 'gov',
    priceValue: 200000,
    icon: '🏛️',
    name: '政府招商线索服务',
    tag: '区县招商部门 / 园区 / 国资平台',
    price: '20 万起 / 年',
    priceNote: '按服务范围确定，不含落地奖励',
    desc: '不承诺帮你招到企业，而是把「该找谁」这件事做扎实。',
    includes: [
      '按本地产业定位，整理目标企业清单（含迁址意向、扩产计划）',
      '每月提供 10–20 家匹配企业线索，附企业情况与决策人岗位',
      '协助对接联络（邮件 / 电话 / 引荐），跟进结果如实反馈',
      '协助组织招商推介会或企业考察（每年 2 场）',
      '线索跟进台账，全过程留痕，可随时查看进度',
      '输出年度招商分析报告（产业分布、竞品区域、政策对比）',
    ],
    topic: 'consult',
    about: '我想了解【政府招商线索服务】',
    note: '本服务交付的是线索与对接协助，不对企业最终是否落地作承诺；落地奖励与后续服务另行协商。',
  },
  {
    id: 'region',
    priceValue: 300000,
    icon: '🤝',
    name: '区域独家合作',
    tag: '一个市 / 一个区县，独占运营',
    price: '30 万起 / 年',
    priceNote: '按区域人口与产业规模浮动',
    desc: '你出本地资源，我们出平台与运营体系，收益分成。',
    includes: [
      '指定区域独家使用权，不再授权第二家',
      '平台本地化部署 + 本地数据源接入',
      '联合品牌运营（「XX 市产业信息平台」）',
      '我们负责产品迭代与技术支持，你负责本地渠道',
      '收益分成比例按投入协商，一般 6:4 到 7:3',
    ],
    topic: 'agency',
    about: '我想聊【区域独家合作】',
  },
  {
    id: 'industry',
    priceValue: 1000000,
    icon: '🏗️',
    name: '产业级整体解决方案',
    tag: '政府平台 / 产业基金 / 园区集团',
    price: '100 万起 / 年',
    priceNote: '含定制开发、数据治理与驻场服务',
    desc: '不是一个网站，是一套区域产业信息基础设施。',
    includes: [
      '区域产业数据库建设（项目 / 企业 / 政策 / 基金）',
      '定制开发：与本地政务系统、招商系统对接',
      '数据治理：清洗、去重、字段标准化、质量监控',
      '专属项目组：产品 + 开发 + 数据 + 实施',
      '驻场服务与年度运营报告',
      '可按需扩展至多区县、多业务线',
    ],
    topic: 'system',
    about: '我想聊【产业级整体解决方案】（百万级项目）',
  },
  {
    id: 'capital',
    priceValue: 3000000,
    icon: '💼',
    name: '产业资本合作',
    tag: '产业基金 / 国资平台 / 上市公司',
    price: '300 万起',
    priceNote: '股权投资或联合设立专项基金',
    desc: '不只是服务采购 —— 我们也在寻找长期资本合作方。',
    includes: [
      '股权投资：本轮种子轮 / 天使轮开放',
      '联合设立产业信息专项基金',
      '我们提供平台能力与数据资产，对方提供资金与产业资源',
      '可签对赌：约定用户规模、区域覆盖、收入里程碑',
      '尽调材料齐全：软著、财务、代码可审计',
    ],
    topic: 'invest',
    about: '我想聊【产业资本合作】（投资 / 联合基金）',
  },
];

/**
 * 企业服务入口卡（复用到联系我 / 我的 / 成为服务商 等页面）
 * 统一文案，避免各页面价格不一致。
 */
export function serviceEntryHtml(opts = {}) {
  /* 展开模式：直接列出全部服务（价格从低到高），点一条进对应卡片 */
  if (opts.expanded) {
    const byPrice = (a, b) => (a.priceValue || 0) - (b.priceValue || 0);
    const all = [...PLANS, ...BIG_PLANS].sort(byPrice);
    return `<div class="cu-svc-block">
      <div class="cu-svc-block-head">
        <div class="strong">🏛️ 企业服务</div>
        <a class="tiny" href="#/services" style="color:#0b74ff;text-decoration:none">看完整介绍 ›</a>
      </div>
      <div class="cu-svc-block-sub">以下服务由平台负责人直接对接，点任意一项看详情</div>
      <div class="cu-svc-rows">
        ${all
          .map(
            (p) => `<a class="cu-svc-row" href="#/services?p=${encodeURIComponent(p.id)}">
              <span class="cu-svc-row-ico">${p.icon}</span>
              <span class="cu-svc-row-body">
                <span class="cu-svc-row-name">${ui.esc(p.name)}</span>
                <span class="cu-svc-row-tag">${ui.esc(p.tag)}</span>
              </span>
              <span class="cu-svc-row-price">${ui.esc(p.price)}</span>
            </a>`,
          )
          .join('')}
        <a class="cu-svc-row" href="#/services?p=coach-basic">
          <span class="cu-svc-row-ico">🧭</span>
          <span class="cu-svc-row-body">
            <span class="cu-svc-row-name">创业辅导（OPC 陪跑）</span>
            <span class="cu-svc-row-tag">上城区政策 / 赛事 / 投融资对接</span>
          </span>
          <span class="cu-svc-row-price">3,000 元起</span>
        </a>
      </div>
    </div>`;
  }

  const tip = opts.tip || '私有化部署 3.8 万起 · 政府招商线索 20 万起 · 产业级方案 100 万起';
  return `<a class="cu-svc-entry" href="#/services">
    <div class="cu-svc-ico">🏛️</div>
    <div class="cu-svc-body">
      <div class="cu-svc-t">企业服务 · 私有化部署 / 数据 / 招商 / 合作</div>
      <div class="cu-svc-d">${tip}</div>
    </div>
    <div class="cu-svc-go">看报价 ›</div>
  </a>`;
}

/**
 * 购买弹层：展示对公账户，并说明支付宝 / 微信对公支付待开通
 */
function openBuySheet(plans, id, period) {
  const p = plans.find((x) => x.id === id);
  if (!p) return;

  const pay = COMPANY.payment || {};
  const bank = pay.bank || {};
  const hasBank = bank.enabled && (bank.bankName || bank.accountNo);

  const curP = period || CUR_PERIOD || 'year';
  const P_LABEL = { month: '月付', quarter: '季付', half: '半年付', year: '年付' };
  const priceRows = [];
  if (p.month) priceRows.push(['month', '月付', `${p.month} 元`]);
  if (p.quarter) priceRows.push(['quarter', '季付', `${p.quarter} 元`]);
  if (p.half) priceRows.push(['half', '半年付', `${p.half} 元`]);
  if (p.year) priceRows.push(['year', '年付', `${p.year} 元`]);

  const payHtml = `
    <div class="buy-pay-tabs">
      <div class="buy-pay-item on">
        <span class="buy-pay-ico">🏦</span>
        <div>
          <b>对公银行转账</b>
          <span>企业 / 单位客户，可开增值税发票</span>
        </div>
      </div>
      <div class="buy-pay-item off">
        <span class="buy-pay-ico">💙</span>
        <div>
          <b>支付宝对公</b>
          <span>${ui.esc(pay.alipay?.note || '待开通')}</span>
        </div>
      </div>
      <div class="buy-pay-item off">
        <span class="buy-pay-ico">💚</span>
        <div>
          <b>微信对公支付</b>
          <span>${ui.esc(pay.wechat?.note || '待开通')}</span>
        </div>
      </div>
    </div>
    ${
      hasBank
        ? `<div class="buy-bank">
             <div class="buy-bank-row"><span>户名</span><b>${ui.esc(bank.accountName || COMPANY.name)}</b></div>
             <div class="buy-bank-row"><span>开户行</span><b>${ui.esc(bank.bankName)}</b></div>
             <div class="buy-bank-row">
               <span>账号</span>
               <b class="buy-monos">${ui.esc(bank.accountNo)}</b>
             </div>
             ${
               bank.accountCode
                 ? `<div class="buy-bank-row"><span>基本户核准号</span><b class="buy-monos">${ui.esc(bank.accountCode)}</b></div>`
                 : ''
             }
             <div class="buy-bank-row buy-bank-act">
               <button class="buy-copy" type="button" id="buy-copy-acct">📋 复制账号</button>
               <button class="buy-copy buy-copy2" type="button" id="buy-copy-bank">📋 复制开户行</button>
             </div>
             <div class="buy-bank-note">${ui.esc(bank.note || '')}</div>
           </div>`
        : `<div class="buy-bank buy-bank-empty">
             对公账户信息请联系客服获取：
             <b>${ui.esc(COMPANY.contact.phonePretty || COMPANY.contact.phone)}</b>
             （支付宝 / 微信对公支付开通后会自动显示在这里）
           </div>`
    }
  `;

  ui.openSheet({
    title: `购买：${p.name}`,
    className: 'sheet-lg',
    content: `
      <div class="buy-wrap">
        <div class="buy-head">
          <div class="buy-name">${p.icon || ''} ${ui.esc(p.name)}</div>
          <div class="buy-tag">${ui.esc(p.tag || '')}</div>
        </div>

        <div class="buy-prices">
          ${priceRows
            .map(
              ([pk, k, v]) => `<div class="buy-price-row${pk === curP ? ' on' : ''}">
                <span>${ui.esc(k)}${pk === curP ? ' · 已选' : ''}</span>
                <b>${ui.esc(v)}</b>
              </div>`,
            )
            .join('')}
        </div>

        <div class="buy-sec-t">
          当前选择：<b>${ui.esc(P_LABEL[curP] || curP)}</b>
          —— 在页面上切换周期可改，或直接告诉我们
        </div>
        ${payHtml}

        <div class="buy-sec-t">购买流程</div>
        <div class="buy-flow">
          <div>1. 选择版本与周期，确认金额</div>
          <div>2. 对公转账（附言注明单位与版本）</div>
          <div>3. 转账凭证发客服微信 / 邮箱</div>
          <div>4. 1 个工作日内开通账号并开发票</div>
        </div>

        <div class="buy-contact">
          客服电话 / 微信：<b>${ui.esc(COMPANY.contact.phonePretty || COMPANY.contact.phone)}</b><br>
          邮箱：<b>${ui.esc(COMPANY.contact.email)}</b>
        </div>
      </div>`,
  });

  /* 复制按钮 */
  setTimeout(() => {
    const bindCopy = (id, text, label) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', async () => {
        const ok = await ui.copyText(text);
        ui.toast(ok ? `${label}已复制` : '复制失败，请手动选择', ok ? 'success' : '');
      });
    };
    bindCopy('buy-copy-acct', bank.accountNo || '', '对公账号');
    bindCopy('buy-copy-bank', bank.bankName || '', '开户行');
  }, 0);
}

export function renderServices(ctx) {
  /* 服务商拿货价只对年度会员开放 */
  const isAnnual = Boolean(ctx?.state?.user?.annualMember);

  /* 按年化价格从低到高排：客户从上往下看，是「从小到大」的采购阶梯 */
  const byPrice = (a, b) => (a.priceValue || 0) - (b.priceValue || 0);
  const sortedPlans = [...PLANS].sort(byPrice);
  const sortedBig = [...BIG_PLANS].sort(byPrice);

  const html = `<div class="page svc-page">
    <div class="svc-hero">
      <div class="svc-hero-t">🏛️ 企业服务</div>
      <div class="svc-hero-d">
        给政府、园区、产业基金和企业提供产业信息平台订阅，
        以及 <b>部署、数据、运营与分析</b>增值服务。
      </div>
      <div class="svc-hero-tags">
        <span>零第三方依赖</span><span>可部署内网</span><span>数据不出本地</span>
      </div>
    </div>

    <div class="svc-section-title">📦 平台订阅（主体产品）</div>
    <div class="svc-section-sub">
      按月付、季付、半年付、年付四种方式，开箱即用，不需要定制开发，3—5 个工作日就能用上。
      季付约 9 折、半年约 8.7 折、年付约 8.3 折。
      <b>年付客户另赠 GEO 推广额度与信息提醒包</b>（档位越高赠得越多，详见每张卡底部）。
      首次接触可先申请 <b>1 周免费体验</b>，觉得合适再签。
    </div>

    <!--
      限时签约优惠：只做提示，不改上面的标价。
      3—5 折是个区间，落到具体客户要看版位、签约年限和结算方式，
      所以这里不下结论、不写死数字，只说「签约时按报价单核定」，
      避免客户拿页面上的数字来对账。
    -->
    <div class="svc-promo">
      <span class="svc-promo-ico">🔥</span>
      <div class="svc-promo-txt">
        <b>限时签约优惠：2027 年 6 月前签约，可享 3—5 折</b>
        折扣按版位、签约年限与结算方式核定，原价见下方各档；
        具体折扣以签约时的正式报价单为准。
      </div>
    </div>

    <div class="svc-trial">
      <span class="svc-trial-ico">🎁</span>
      <div class="svc-trial-txt">
        <b>免费体验 1 周（7 天）</b>：首次使用本平台的单位，每家限 1 次，体验期内开放
        <b>专业版全部功能</b>（AI 问答 300 次/月、意向登记 50 条/月）。
        提交营业执照或单位证明，1 个工作日内开通。到期可转付费；不续费降级为只读模式，数据保留 30 天可导出。
      </div>
    </div>

    <div class="svc-period" id="svc-period">
      <button type="button" data-p="month">月付</button>
      <button type="button" data-p="quarter">季付<em>省 9%</em></button>
      <button type="button" data-p="half">半年付<em>省 12%</em></button>
      <button type="button" data-p="year" class="on">年付<em>省 17%</em></button>
    </div>

    <div class="svc-sub-grid">
      ${SUB_PLANS.map(
        (p) => `<div class="svc-sub-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          ${p.hot ? `<span class="svc-sub-badge">${ui.esc(p.hot)}</span>` : ''}
          <div class="svc-sub-head">
            <span class="svc-sub-ico">${p.icon}</span>
            <div>
              <div class="svc-sub-name">${ui.esc(p.name)}</div>
              <div class="svc-sub-tag">${ui.esc(p.tag)}</div>
            </div>
          </div>
          <div class="svc-sub-prices">
            <div class="svc-pitem" data-p="month">
              <span class="svc-plabel">月付</span>
              <b>${ui.esc(p.month)} 元</b>
            </div>
            <div class="svc-pitem" data-p="quarter">
              <span class="svc-plabel">季付</span>
              <b>${ui.esc(p.quarter)} 元</b>
              <span class="svc-psave">比月付省 9%</span>
            </div>
            <div class="svc-pitem" data-p="half">
              <span class="svc-plabel">半年付</span>
              <b>${ui.esc(p.half)} 元</b>
              <span class="svc-psave">比月付省 12%</span>
            </div>
            <div class="svc-pitem" data-p="year">
              <span class="svc-plabel">年付</span>
              <b>${ui.esc(p.year)} 元</b>
              <span class="svc-psave">比月付省 17%</span>
            </div>
            <div class="svc-sub-eq">${ui.esc(p.yearEq)}</div>
          </div>
          <div class="svc-sub-desc">${ui.esc(p.desc)}</div>
          <div class="svc-sub-list">
            ${p.includes.map((x) => `<div class="svc-sub-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
          </div>
          <div class="svc-sub-geo">🎁 年付赠 1 年 GEO 推广</div>
          <div class="svc-sub-geo svc-sub-geo2">🔔 年付赠 ${ui.esc(
            p.id === 'sub-flag' || p.id === 'sub-gov'
              ? '加强提醒包（含短信）'
              : '标准提醒包（微信 + 邮箱）',
          )}</div>
          <button class="btn btn-primary btn-block mt12" type="button"
                  data-buy="${ui.esc(p.id)}">
            立即购买
          </button>
        </div>`,
      ).join('')}
    </div>
    <div class="svc-note" style="margin-top:10px">
      ⚠️ 以上为含税价。政务版可走政府采购流程，支持按财政年度分期；
      央国企可按集团采购框架协议议价。数据本地化部署为可选项，费用另议。
    </div>

    <div class="svc-section-title">🔔 信息提醒包（可单买，年付送）</div>
    <div class="svc-section-sub">
      平台上的信息是流动的——新政策、新招标、新项目、新需求每天都在变。
      提醒包解决的是「<b>不用天天上来刷，有事直接推给你</b>」。
      三种渠道：<b>微信</b>实时、<b>邮箱</b>汇总、<b>短信</b>重要信息。
      订阅年付客户按档位免费赠送，没订阅的也可以单独买。
    </div>

    <div class="svc-alert-grid">
      ${ALERT_PLANS.map(
        (p) => `<div class="svc-alert-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          <div class="svc-alert-head">
            <span class="svc-alert-ico">${p.icon}</span>
            <div>
              <div class="svc-alert-name">${ui.esc(p.name)}</div>
              <div class="svc-alert-tag">${ui.esc(p.tag)}</div>
            </div>
          </div>
          <div class="svc-alert-prices">
            <div class="svc-pitem" data-p="month">
              <span class="svc-plabel">月付</span><b>${ui.esc(p.month)} 元</b>
            </div>
            <div class="svc-pitem" data-p="quarter">
              <span class="svc-plabel">季付</span><b>${ui.esc(p.quarter)} 元</b>
              <span class="svc-psave">省 9%</span>
            </div>
            <div class="svc-pitem" data-p="half">
              <span class="svc-plabel">半年付</span><b>${ui.esc(p.half)} 元</b>
              <span class="svc-psave">省 12%</span>
            </div>
            <div class="svc-pitem" data-p="year">
              <span class="svc-plabel">年付</span><b>${ui.esc(p.year)} 元</b>
              <span class="svc-psave">省 17%</span>
            </div>
          </div>
          <div class="svc-alert-desc">${ui.esc(p.desc)}</div>
          <div class="svc-sub-list">
            ${p.includes.map((x) => `<div class="svc-sub-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
          </div>
          <div class="svc-alert-gift">🎁 ${ui.esc(p.gift)}</div>
          <button class="btn btn-primary btn-block mt12" type="button"
                  data-buy="${ui.esc(p.id)}">
            立即购买
          </button>
        </div>`,
      ).join('')}
    </div>
    <div class="svc-note" style="margin-top:10px">
      ⚠️ 短信有成本，超出 500 条/月按 0.1 元/条计；微信推送依赖服务号模板消息，
      未关注服务号时自动改走邮箱。提醒内容只做「有变化才推送」，不做每日广告轰炸。
    </div>

    <div class="svc-section-title">🧩 增值服务（按需加购）</div>
    <div class="svc-section-sub">
      以下不是在卖「一套软件」，是按需单买某一项能力——
      已订阅的客户可以按需加购，没订阅的也可以单独买。
      按价格从低到高排列。
    </div>

    ${sortedPlans.map(
      (p) => `<div class="svc-card" id="svc-${ui.esc(p.id)}">
        <div class="svc-head">
          <div class="svc-ico">${p.icon}</div>
          <div class="svc-title">
            <div class="svc-name">${ui.esc(p.name)}</div>
            <div class="svc-tag">${ui.esc(p.tag)}</div>
          </div>
          <button class="svc-share" type="button" data-share="${ui.esc(p.id)}" aria-label="分享这个服务">↗ 分享</button>
        </div>
        <div class="svc-price">
          <b>${ui.esc(p.price)}</b>
          <span>${ui.esc(p.priceNote)}</span>
        </div>
        <div class="svc-desc">${ui.esc(p.desc)}</div>
        <div class="svc-list">
          ${p.includes.map((x) => `<div class="svc-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
        </div>
        ${p.note ? `<div class="svc-note">⚠️ ${ui.esc(p.note)}</div>` : ''}
        <a class="btn btn-primary btn-block mt12"
           href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(p.about)}">
          咨询这个方案
        </a>
      </div>`,
    ).join('')}

    <div class="svc-section-title">🧭 创业辅导 · 上城区 OPC 陪跑</div>
    <div class="svc-section-sub">
      面向 AI 时代一人公司（OPC）创业者。核心不是讲课，而是把你和上城区已经落地的
      政策资金通道、创业赛事、投融资平台接起来——这些通道本身都是公开的，
      收费买的是判断、材料和对接效率。三档递进，后一档包含前一档全部内容。
    </div>

    <div class="svc-coach-chips">
      <span>OPC 专项资金 1 亿元/年</span>
      <span>专项基金 10 亿元（首期 1 亿）</span>
      <span>创业担保贷款最高 50 万元</span>
      <span>场景建设补助最高 300 万元</span>
      <span>山南投融汇撮合融资 20 亿元+</span>
    </div>

    <div class="svc-coach-grid">
      ${COACH_PLANS.map(
        (p) => `<div class="svc-coach-card" id="svc-${ui.esc(p.id)}">
          <div class="svc-coach-head">
            <span class="svc-coach-ico">${p.icon}</span>
            <span class="svc-coach-name">${ui.esc(p.name)}</span>
            <button class="svc-share" type="button" data-share="${ui.esc(p.id)}" aria-label="分享这个档位">↗</button>
          </div>
          <div class="svc-coach-tag">${ui.esc(p.tag)}</div>
          <div class="svc-coach-price"><b>${ui.esc(p.price)}</b><span>${ui.esc(p.priceNote)}</span></div>
          <div class="svc-coach-desc">${ui.esc(p.desc)}</div>
          <div class="svc-coach-list">
            ${p.includes.map((x) => `<div class="svc-coach-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
          </div>
          <a class="btn btn-primary btn-block mt12"
             href="#/contact-us?topic=consult&about=${encodeURIComponent(`我想了解【创业辅导·${p.name} ${p.price}】`)}">
            咨询这个档位
          </a>
        </div>`,
      ).join('')}
    </div>

    <div class="svc-note" style="margin-top:10px">
      ⚠️ 边界：政策资金由主管部门评审，<b>不承诺获批</b>；「投资人见面」只承诺安排真实会面机会，
      <b>不承诺融资金额</b>；见面以实际可约到的档期为准，约不到按未完成部分退费；
      材料需真实，虚假材料导致的申报失败不在服务责任范围内；政策口径以主管部门最新公告为准。
    </div>
    <div class="svc-coach-flow">
      <b>服务流程：</b>确认档位 → 付款 → 3 个工作日内首次沟通 → 按清单交付 → 答疑期内随时提问
    </div>
    <a class="btn btn-outline btn-block mt12" href="/docs/创业辅导服务报价单-上城区OPC.xlsx" download>
      ⬇️ 下载报价单（Excel，含三档对比与政策清单）
    </a>

    <div class="svc-section-title">💼 大额合作（几十万 ~ 几百万）</div>
    <div class="svc-section-sub">
      下面这几档不是「买一套软件」，是「一起做一件事」。
      按项目报，但给起价 —— 免得双方浪费时间。按价格从低到高排列。
    </div>

    ${sortedBig.map(
      (p) => `<div class="svc-card svc-card-big" id="svc-${ui.esc(p.id)}">
        <div class="svc-head">
          <div class="svc-ico">${p.icon}</div>
          <div class="svc-title">
            <div class="svc-name">${ui.esc(p.name)}</div>
            <div class="svc-tag">${ui.esc(p.tag)}</div>
          </div>
          <button class="svc-share" type="button" data-share="${ui.esc(p.id)}" aria-label="分享这个服务">↗ 分享</button>
        </div>
        <div class="svc-price">
          <b>${ui.esc(p.price)}</b>
          <span>${ui.esc(p.priceNote)}</span>
        </div>
        <div class="svc-desc">${ui.esc(p.desc)}</div>
        <div class="svc-list">
          ${p.includes.map((x) => `<div class="svc-li"><span class="svc-dot">✓</span>${ui.esc(x)}</div>`).join('')}
        </div>
        ${p.note ? `<div class="svc-note">⚠️ ${ui.esc(p.note)}</div>` : ''}
        ${
          p.id === 'industry'
            ? `<a class="btn btn-outline btn-block mt12" href="/docs/region-industry-info-plan.pptx" download>
                 ⬇️ 下载方案 PPT（12 页）
               </a>`
            : ''
        }
        <a class="btn btn-primary btn-block mt12"
           href="#/contact-us?topic=${encodeURIComponent(p.topic)}&about=${encodeURIComponent(p.about)}">
          咨询这个合作
        </a>
      </div>`,
    ).join('')}

    <div class="svc-section-title">🤝 服务商拿货价（渠道专享）</div>
    <div class="svc-section-sub">
      仅对<b>签约服务商</b>开放。签约后按以下折扣从平台拿货，
      再自行定价卖给终端客户，差价即你的利润。
      拿货周期越长，折扣越低。
      ${
        isAnnual
          ? '<br><span style="color:#15803d;font-weight:700">✓ 你是年度会员，拿货价已解锁</span>'
          : '<br><span style="color:#9a3412;font-weight:700">🔒 拿货价为年度会员专享，购买任意年付订阅后自动解锁</span>'
      }
    </div>

    <div class="svc-rs-grid">
      ${RESELLER_PRICES.map(
        (p) => `<div class="svc-rs-card${p.hit ? ' svc-hit' : ''}" id="svc-${ui.esc(p.id)}">
          <div class="svc-rs-head">
            <span class="svc-rs-ico">${p.icon}</span>
            <div>
              <div class="svc-rs-name">${ui.esc(p.name)}</div>
              <div class="svc-rs-note">${ui.esc(p.note)}</div>
            </div>
          </div>
          <div class="svc-rs-prices${isAnnual ? '' : ' svc-rs-locked'}">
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
          }
        </div>`,
      ).join('')}
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📌 服务商拿货规则</div>
      <div class="small muted" style="line-height:1.95">
        · <b>准入</b>：签约服务商 + 完成资质审核（营业执照、过往案例）<br>
        · <b>折扣</b>：按拿货周期计算，周期越长折扣越低；续约按新周期重算<br>
        · <b>结算</b>：对公转账，先款后货；一次性拿货可开增值税发票<br>
        · <b>区域</b>：签约区域内的客户线索优先分配给你<br>
        · <b>价格保护</b>：终端零售价由平台统一发布，服务商不得低于该价格销售<br>
        · <b>退出</b>：合作期满未续约，已售客户的售后由平台承接
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📋 服务流程</div>
      <div class="small muted" style="line-height:2">
        1. 你在下方点「咨询这个方案」，留下需求与联系方式<br>
        2. 我们 1 个工作日内联系你，确认范围与报价<br>
        3. 签订合同，付 50% 首款<br>
        4. 交付并验收，付尾款，开增值税发票<br>
        5. 进入服务期，含 3 个月免费运维
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">🤝 其他合作方式</div>
      <div class="small muted" style="line-height:1.9">
        · <b>联合运营</b>：区域独家合作，你出资源我们出平台<br>
        · <b>渠道代理</b>：帮你所在地区的客户做部署与代运营<br>
        · <b>定制开发</b>：按你的业务场景扩展功能
      </div>
      <a class="btn btn-outline btn-block mt12" href="#/contact-us?topic=agency&about=我想聊【联合运营 / 渠道代理】合作">
        聊聊合作
      </a>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📥 方案材料</div>
      <div class="small muted" style="line-height:1.9">
        百万级项目需要正式方案。可以先把材料下载下来，内部讨论后再约沟通。
      </div>
      <a class="btn btn-outline btn-block mt12" href="/docs/region-industry-info-plan.pptx" download>
        ⬇️ 区域产业信息基础设施建设方案（PPT，12 页）
      </a>
    </div>

    <div class="svc-contact">
      <div class="svc-contact-t">联系谁</div>
      <div class="svc-contact-d">
        以上服务由平台负责人直接对接，站内提交后由他本人回复。<br>
        <b>电话 / 微信：13456693544</b><br>
        <b>邮箱：<a href="mailto:service@xiaoyulaile.icu" style="color:#0b74ff">service@xiaoyulaile.icu</a></b><br>
        工作时间：周一至周六 9:00–21:00
      </div>
    </div>

    <div class="tiny dim center mt16" style="padding-bottom:24px">
      小鱼来了 · 让每一条好项目，都被对的人看见
    </div>
  </div>`;

  /* 绑定「立即购买」 */
  const allPlans = [...SUB_PLANS, ...ALERT_PLANS];
  setTimeout(() => {
    /* 周期切换 */
    const urlPeriod = new URLSearchParams(location.search).get('period');
    if (['month', 'quarter', 'half', 'year'].includes(urlPeriod)) CUR_PERIOD = urlPeriod;
    const pbar = document.getElementById('svc-period');
    const applyPeriod = (pv) => {
      CUR_PERIOD = pv;
      document.querySelectorAll('.svc-pitem').forEach((el) => {
        el.classList.toggle('on', el.dataset.p === pv);
      });
      document.querySelectorAll('.svc-sub-eq').forEach((el) => {
        el.style.display = pv === 'year' ? '' : 'none';
      });
      if (pbar) {
        pbar.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('on', b.dataset.p === pv);
        });
      }
    };
    if (pbar) {
      pbar.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => applyPeriod(b.dataset.p));
      });
    }
    applyPeriod(CUR_PERIOD);

    document.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () =>
        openBuySheet(allPlans, btn.dataset.buy, CUR_PERIOD),
      );
    });
    // 支持 ?buy=<id> 直接打开购买弹层（销售发链接给客户用）
    const autoBuy = new URLSearchParams(location.search).get('buy');
    if (autoBuy) openBuySheet(allPlans, autoBuy, CUR_PERIOD);
  }, 0);

  return {
    title: '企业服务',
    content: html,
    showBack: true,
    activeTab: '',
    mount(root) {
      /* ---------------- 每个服务单独分享 ---------------- */
      const allPlans = [...PLANS, ...BIG_PLANS, ...COACH_PLANS];
      const planById = new Map(allPlans.map((p) => [p.id, p]));

      const urlOf = (id) => `${location.origin}/#/services?p=${encodeURIComponent(id)}`;
      const textOf = (p) =>
        withSlogan(`小鱼来了 · 企业服务｜${p.name}\n${p.price}（${p.priceNote}）\n${p.desc}\n${urlOf(p.id)}`);

      root.querySelectorAll('[data-share]').forEach((btn) => {
        btn.addEventListener('click', async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const p = planById.get(btn.dataset.share);
          if (!p) return;
          const url = urlOf(p.id);
          const text = textOf(p);
          /*
           * 手机优先走系统分享（能直接发微信）；
           * 电脑或微信内置浏览器调不起来时，退回复制链接。
           */
          const shared = await shareText({ title: `小鱼来了 · ${p.name}`, text: withSlogan(`【${p.name}】${p.price}｜${p.desc}`), url });
          if (shared) return;
          await copyWithFeedback(text, { okText: '已复制，可直接发给对方' }, ui);
        });
      });

      /* ---------------- 分享链接直达某个服务 ---------------- */
      const hashQuery = location.hash.split('?')[1] || '';
      const targetId = new URLSearchParams(hashQuery).get('p') || '';
      if (targetId) {
        const card = root.querySelector('#svc-' + CSS.escape(targetId));
        if (card) {
          card.classList.add('svc-hit');
          setTimeout(() => {
            window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
          }, 120);
        }
      }
    },
  };
}

export default { renderServices };
