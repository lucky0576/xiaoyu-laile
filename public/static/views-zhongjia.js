/**
 * 中甲AI × 小鱼来了 · 产教合作专题页（#/zhongjia）
 *
 * 中甲教育科技有限公司（品牌「中甲AI」）：
 *   AI 职业技能实训，两大方向 —— AIGC 影视创作 / AI 大模型开发。
 *   20000㎡ 教学科研总部（杭州钱塘区），1000+ 联动高校，1000+ 就业合作单位。
 *
 * 本页说明「中甲 × 小鱼来了」的产教合作：
 *   中甲出人才与课程，小鱼来了出产业信息与真实项目，形成「人才 ↔ 产业」闭环。
 *
 * 资料口径：中甲官网（www.zhongjiaai.com）+ 公司简介材料；数据以其官方为准。
 */

import * as ui from './ui.js';

const STATS = [
  { n: '20000㎡', l: '教学科研总部' },
  { n: '1000+', l: '联动高校资源' },
  { n: '1000+', l: '就业合作单位' },
  { n: '12 所', l: '校企合作院校' },
];

const TRACKS = [
  {
    icon: '🎬',
    name: 'AIGC 影视创作',
    sub: '内容创作 · 接单就业方向',
    tools: '编剧 / 导演 / 文生图 / 图生视频 / 商业片交付 / 达芬奇调色',
    plans: [
      { name: 'AIGC 短剧创作专攻班', meta: '45 天 · 5 阶段 · 120+ 模块 · 15+ 实战项目', price: '21,800' },
      { name: 'AIGC 全能创作旗舰班', meta: '90 天 · 7 阶段 · 260+ 模块 · 25+ 实战项目', price: '29,800' },
    ],
    link: 'https://www.zhongjiaai.com/courses.html#aigc-std',
  },
  {
    icon: '🧠',
    name: 'AI 大模型开发',
    sub: '技术开发 · 高薪就业方向',
    tools: 'RAG 检索增强 / Agent 智能体 / LangGraph / MCP / 微调量化部署',
    plans: [
      { name: 'AI 大模型应用研发班', meta: '3 个月 · 2 大阶段 · 200+ 技术模块 · 200+ 企业级项目', price: '咨询' },
      { name: '全栈 + 算法工程师旗舰班', meta: '4.5 个月 · 3 大阶段 · 260+ 技术模块', price: '咨询' },
    ],
    link: 'https://www.zhongjiaai.com/courses.html#llm-std',
  },
];

/** 五大合作方向：中甲出人才与课程，小鱼来了出产业与项目 */
const COOPS = [
  {
    icon: '🤝',
    no: '01',
    title: '人才输送',
    desc: '中甲结业的 AIGC / 大模型学员，直通小鱼来了的合作企业与短剧基地。',
    points: [
      '按企业岗位画像定向推荐，不是海投简历',
      '学员作品集随简历一起给（AI 短剧、广告片、RAG 项目）',
      '入职后跟踪 3 个月，不合适可补推',
    ],
    from: '中甲出人才',
    to: '小鱼来了出岗位',
  },
  {
    icon: '🎯',
    no: '02',
    title: '真实项目实训',
    desc: '把产业里的真活交给学员练手——真需求、真交付、真结算。',
    points: [
      '丽水招商宣传内容、城市招商片、企业形象片',
      '企业 AI 客服 / 知识库 / 智能体搭建（大模型方向）',
      '项目由小鱼来了对接，中甲组织学员承接，验收后结算',
    ],
    from: '小鱼来了出项目',
    to: '中甲出产能',
  },
  {
    icon: '🏗️',
    no: '03',
    title: '共建实训基地',
    desc: '在丽水 AI 短剧基地设「中甲实训点」，把课堂搬到产业现场。',
    points: [
      '学员进驻基地实训，直接参与在产项目',
      '中甲师资 + 基地算力与场景，边学边产',
      '优秀学员可留基地或推荐至合作影视机构',
    ],
    from: '基地出场景',
    to: '中甲出课程',
  },
  {
    icon: '📣',
    no: '04',
    title: '联合招生',
    desc: '小鱼来了的区域渠道（含 200 名招商主理人）为中甲导流生源。',
    points: [
      '城市主理人 / 商协会渠道推荐学员，按报名结算',
      '小鱼来了站内开设 AI 学习专区，内容由中甲提供',
      '试听课、公开课联合举办',
    ],
    from: '小鱼来了出渠道',
    to: '中甲出课程',
  },
  {
    icon: '🏢',
    no: '05',
    title: '企业内训',
    desc: '中甲的师资给小鱼来了的企业客户做 AI 能力升级培训。',
    points: [
      'AIGC 内容生产：市场部 / 品牌部 / 电商团队',
      '大模型应用：技术团队的 RAG、Agent、私有化部署',
      '按企业场景定制大纲，可上门授课',
    ],
    from: '小鱼来了出客户',
    to: '中甲出师资',
  },
];

/*
 * 四段视频逐帧核对过内容，字幕按实际画面写，别按想象写：
 *   v3（0:25 竖屏）= 就业学员风采墙，学员卡片上有入行企业、薪资提升对比
 *   v1（1:42 竖屏）= 校区大厅实景，老师口播讲专业方向
 *   v2（2:20 横屏）= 前台「中甲」大字墙，讲 AIGC 是什么
 *   v4（3:16 横屏）= 招聘网站录屏，AI 岗位在招什么、给多少钱
 */
const VIDEOS = [
  { src: '/zhongjia/v3.mp4', tag: '就业', cap: '学员就业风采墙：入行企业、薪资提升对比' },
  { src: '/zhongjia/v1.mp4', tag: '校区', cap: '校区实景 · 老师讲专业方向' },
  { src: '/zhongjia/v2.mp4', tag: '校区', cap: '校区实景 · 用一个例子说清 AIGC' },
  { src: '/zhongjia/v4.mp4', tag: '就业', cap: '招聘网站实拍：AI 岗位在招什么、给多少钱' },
];

const TEACHERS = [
  { name: '刘六鹏', role: 'AIGC 全流程实战讲师', desc: '精通 Nano Banana2 / 即梦 / 可灵 / 海螺全工具链；2026 AI 刘伯温大赛「遇见数字人」赛道金枫奖；漫剧代表作《曹顶抗倭》《粼光少女》。' },
  { name: '路一鸣', role: 'AIGC 导演 · 漫剧讲师', desc: '参与《星游记》《罗小黑战记》等头部国漫；起点签约作家；作品获香港科技大学人工智能电影节最佳学生影片等多项国际奖项。' },
  { name: '潘波', role: '影视动漫导演 · 漫剧讲师', desc: '动漫专业中级职称，原浙江中南卡通三维动画主管；国产动画《中国熊猫》第二季导演；多部环幕影片与 AIGC 辅助影片导演。' },
  { name: 'summer', role: 'AI 大模型高级讲师', desc: '十年全栈架构，覆盖军工 / 金融 / 电商 / 区块链 / 物联网六大行业；曾任上市集团 AI 讲师（指导学员 300+）、宇信科技高级架构师。' },
];

const JOBS = [
  { track: 'AIGC 影视创作', roles: 'AIGC 导演 / 视觉内容生成师 / 短剧策划 / 数字人设计师', range: '7,600 — 11,500 元/月' },
  { track: 'AI 大模型开发', roles: 'RAG 开发 / AI Agent 工程师 / 全栈工程师 / 大模型应用', range: '10,500 — 19,800 元/月' },
];

export function renderZhongjia(ctx) {
  const html = `<div class="page zj-page">

    <!-- Hero -->
    <div class="zj-hero">
      <div class="zj-hero-badge">产教合作 · 中甲AI × 小鱼来了</div>
      <h1 class="zj-hero-t">把课堂，<br>接进产业里。</h1>
      <div class="zj-hero-d">
        中甲AI 培养会做 AI 的人，小鱼来了 提供要做 AI 的事。<br>
        <b>让学会的人有活干，让要人的企业有人用。</b>
      </div>
      <div class="zj-hero-tags">
        <span>AIGC 影视创作</span><span>AI 大模型开发</span><span>真实项目实训</span>
      </div>
    </div>

    <!-- 数据 -->
    <div class="zj-stats">
      ${STATS.map((s) => `<div class="zj-stat"><div class="zj-stat-n">${ui.esc(s.n)}</div><div class="zj-stat-l">${ui.esc(s.l)}</div></div>`).join('')}
    </div>

    <!-- 中甲是谁 -->
    <div class="card card-pad mt16">
      <div class="zj-sec-t">🏫 中甲AI 是谁</div>
      <div class="zj-sec-d">
        中甲教育科技有限公司（品牌「中甲AI」）成立于 2025 年，总部位于杭州市钱塘区，
        专注 AI 职业技能培训、项目实战与就业孵化。深耕职业教育二十余年积淀，All in AI 职业技能赛道。
      </div>
      <div class="zj-facts">
        <div><span>总部</span><b>杭州钱塘区 · 20000㎡ 教学科研总部</b></div>
        <div><span>地址</span><b>浙江省杭州市钱塘区白杨街道学林街 280 号 21 幢产教融合大楼 A 区</b></div>
        <div><span>模式</span><b>省属高校校内办学 · 线下全日制面授 · 四位一体督学</b></div>
        <div><span>备案</span><b>浙ICP备2026079887号-1</b></div>
      </div>
    </div>

    <!-- 两条赛道 -->
    <div class="zj-sec-t mt20">🎓 两大实训学科</div>
    <div class="zj-sec-d">内容创作与技术开发两条主线，覆盖从兴趣入门到高薪就业的完整成长路径。</div>
    <div class="zj-tracks">
      ${TRACKS.map(
        (t) => `<div class="zj-track">
          <div class="zj-track-head">
            <span class="zj-track-ico">${t.icon}</span>
            <div>
              <div class="zj-track-name">${ui.esc(t.name)}</div>
              <div class="zj-track-sub">${ui.esc(t.sub)}</div>
            </div>
          </div>
          <div class="zj-track-tools">${ui.esc(t.tools)}</div>
          ${t.plans
            .map(
              (p) => `<div class="zj-plan">
                <div class="zj-plan-name">${ui.esc(p.name)}</div>
                <div class="zj-plan-meta">${ui.esc(p.meta)}</div>
                <div class="zj-plan-price">${ui.esc(p.price)}${p.price === '咨询' ? '' : ' 元'}</div>
              </div>`,
            )
            .join('')}
          <a class="zj-track-link" href="${ui.esc(t.link)}" target="_blank" rel="noopener">查看完整课程大纲 ↗</a>
        </div>`,
      ).join('')}
    </div>

    <!-- 五大合作方向 -->
    <div class="zj-sec-t mt24">🤝 我们怎么合作：五个方向</div>
    <div class="zj-sec-d">
      中甲出人才、课程与师资，小鱼来了出产业信息、真实项目与区域渠道。
      五个方向可以单独启动，也可以打包推进。
    </div>
    <div class="zj-coops">
      ${COOPS.map(
        (c) => `<div class="zj-coop">
          <div class="zj-coop-top">
            <span class="zj-coop-no">${ui.esc(c.no)}</span>
            <span class="zj-coop-ico">${c.icon}</span>
            <span class="zj-coop-title">${ui.esc(c.title)}</span>
          </div>
          <div class="zj-coop-desc">${ui.esc(c.desc)}</div>
          <div class="zj-coop-list">
            ${c.points.map((p) => `<div class="zj-coop-li">· ${ui.esc(p)}</div>`).join('')}
          </div>
          <div class="zj-coop-flow">
            <span>${ui.esc(c.from)}</span><i>→</i><span>${ui.esc(c.to)}</span>
          </div>
        </div>`,
      ).join('')}
    </div>

    <!-- 视频 -->
    <div class="zj-sec-t mt24">🎥 看看中甲的课堂与作品</div>
    <div class="zj-sec-d">以下是中甲AI 的教学与作品实拍。点击播放，全屏观看效果更好。</div>
    <div class="zj-videos">
      ${VIDEOS.map(
        (v) => `<div class="zj-video">
          <video controls preload="metadata" playsinline src="${ui.esc(v.src)}"></video>
          <div class="zj-video-cap"><span class="zj-video-tag">${ui.esc(v.tag)}</span>${ui.esc(v.cap)}</div>
        </div>`,
      ).join('')}
    </div>

    <!-- 师资 -->
    <div class="zj-sec-t mt24">👨‍🏫 师资（节选）</div>
    <div class="zj-sec-d">大模型方向讲师来自科大讯飞、吉利、追觅等企业一线；AIGC 方向由影视导演与商业内容创作者组成——所教即所用。</div>
    <div class="zj-teachers">
      ${TEACHERS.map(
        (t) => `<div class="zj-teacher">
          <div class="zj-teacher-name">${ui.esc(t.name)}</div>
          <div class="zj-teacher-role">${ui.esc(t.role)}</div>
          <div class="zj-teacher-desc">${ui.esc(t.desc)}</div>
        </div>`,
      ).join('')}
    </div>

    <!-- 就业 -->
    <div class="zj-sec-t mt24">💼 结业去向与薪资区间</div>
    <div class="zj-sec-d">以下为中甲公开的结业学员去向区间（姓名与公司已脱敏，数据以其官方为准）。</div>
    <div class="zj-jobs">
      ${JOBS.map(
        (j) => `<div class="zj-job">
          <div class="zj-job-track">${ui.esc(j.track)}</div>
          <div class="zj-job-roles">${ui.esc(j.roles)}</div>
          <div class="zj-job-range">${ui.esc(j.range)}</div>
        </div>`,
      ).join('')}
    </div>

    <!-- 就业合作单位（节选） -->
    <div class="card card-pad mt20">
      <div class="zj-sec-t" style="margin-top:0">🏢 中甲的合作单位（节选）</div>
      <div class="zj-sec-d">AIGC 方向对接影视内容机构，大模型方向对接科技与产业企业。</div>
      <div class="zj-partners">
        <div class="zj-partner-line"><b>AIGC</b><span>中影集团 · 长影集团 · 横店影视 · 华策影视 · 浙江影视传媒中心 · 与光同尘 · 剧汇影视 · 奇树有鱼 · 飞猪 等</span></div>
        <div class="zj-partner-line"><b>大模型</b><span>海康威视 · 浪潮 · 蚂蚁集团 · 菜鸟集团 · 字节跳动（杭州）· 百度（上海/杭州）· 科大讯飞 · 每日互动 · 华数 等</span></div>
      </div>
    </div>

    <!-- 边界说明 -->
    <div class="zj-note">
      ⚠️ 说明：本页课程价格、师资、就业数据、合作单位均引自中甲AI 官方公开信息，以中甲官方发布为准。
      合作方向为双方正在推进的框架，具体条款一事一议。
    </div>

    <!-- CTA -->
    <div class="zj-cta">
      <div class="zj-cta-t">想聊合作？</div>
      <div class="zj-cta-d">
        无论你是企业想招 AI 人才、院校想共建实训、还是机构想联合招生，都可以直接联系我们。
      </div>
      <a class="btn btn-primary btn-block mt12" href="#/contact-us?topic=agency&about=${encodeURIComponent('我想了解【中甲AI 产教合作】')}">
        咨询产教合作
      </a>
      <div class="zj-cta-sub">
        也可以直接看中甲官网：
        <a href="https://www.zhongjiaai.com" target="_blank" rel="noopener">www.zhongjiaai.com ↗</a>
      </div>
    </div>

  </div>`;

  return { title: '中甲AI · 产教合作', content: html, showBack: true };
}
