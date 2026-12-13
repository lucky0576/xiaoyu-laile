/**
 * 丽水经济技术开发区 · 招商专题页（#/lishui）
 *
 * 内容来源：园区官方介绍材料（PPT 导出的 PDF，已提取文字）+ 官方公众号简介。
 * 所有数字（44 个项目、百亿产值、30 亿母基金、86.82 亿基金规模、15 条航线…）
 * 均取自该材料，不做润色放大。
 *
 * 页面结构：
 *   1. 头图区：定位 + 四大招引方向 + 关键数据
 *   2. 重点招引四大产业（半导体 / 健康医药 / 成套装备 / 新材料）
 *   3. 交通区位
 *   4. 资金与要素保障
 *   5. 配套与服务
 *   6. 全国招募招商大使 100 人（报名表单）
 *   7. 对接方式
 *
 * 关于「招商大使」的措辞原则：
 *   奖励标准不写具体数字。园区侧的政策由园区定，平台不能替它承诺；
 *   所以写成「按项目落地情况一事一议，以正式协议为准」。
 *   宁可少说，也不能让报名的人拿着页面来找平台兑现一句没依据的话。
 */
import * as ui from './ui.js';
import { api } from './api.js';
import { openQuickShare, setupWechatTopicShare, isWechatBrowser } from './share.js';

const INDUSTRIES = [
  {
    id: 'semi',
    icon: '🔬',
    name: '特色半导体',
    pos: '以关键材料为核心',
    badges: ['省"万亩千亿"新产业平台', '省级示范性数字经济产业园', '省级特色产业集群协同区'],
    facts: [
      '累计落地半导体产业项目 44 个',
      '2025 年规上工业产值突破百亿元',
      '已形成"芯片设计—硅片材料—晶圆制造—背道加工"功率半导体体系',
    ],
    target: '半导体材料 · 晶圆制造 · 芯片设计 · 封装测试 · 半导体设备',
  },
  {
    id: 'med',
    icon: '💊',
    name: '健康医药',
    pos: '中药为基础，化学药与器械为主导',
    badges: ['浙大丽水生命健康联合创新中心', '诺贝尔专家工作站', '省级小微企业园'],
    facts: [
      '已落地浙江大学丽水生命健康联合创新中心',
      '建有诺贝尔专家工作站、众益企业研究院',
      '与复旦大学宁波研究院共建健康医药产业园，入选省级小微企业园',
    ],
    target: '原料药与制剂 · 制药装备 · 医疗器械 · 大健康产品',
  },
  {
    id: 'equip',
    icon: '⚙️',
    name: '成套装备',
    pos: '高端装备三条产业链',
    badges: ['机器人与数控机床省级集群协同区', '省级"链长制"优秀示范', '国内唯一滚动部件 CMA 实验室'],
    facts: [
      '汽车空调及零部件、滚动功能部件、智控泵阀三条链',
      '滚动功能部件以"工业母机关键核心零部件"入选省级集群协同区',
      '嘉利工业、方正电机创成省级未来工厂，延锋安道拓进入试点',
    ],
    target: '汽车零部件 · 滚动功能部件 · 智能控制泵阀 · 成套装备制造',
  },
  {
    id: 'mat',
    icon: '🧪',
    name: '新材料',
    pos: '面向半导体与先进制造配套',
    badges: ['招引方向'],
    facts: [
      '面向半导体材料、金属新材料、复合材料、绿色合成革材料等方向',
      '与区内半导体、装备制造形成上下游配套',
    ],
    target: '半导体材料 · 合金与复合材料 · 功能薄膜 · 绿色合成革',
  },
];

/*
 * 园区知名企业与科研平台。
 * 全部取自园区官方介绍材料里点名提到的对象，没有做「据说」「知名企业云集」这类虚写。
 */
/*
 * 产业配图：从园区官方介绍 PDF 里抽出来的实景照片与效果图，
 * 已缩放到宽 1400、JPEG 质量 82，放在 public/static/lishui/。
 * 每张的来源页记在注释里，便于以后核对。
 */
const IMG = {
  hero: '/static/lishui/hero-panorama.jpg',      // PDF 第 4 页：园区全景（城市与山地）
  aerial: '/static/lishui/park-aerial.jpg',      // 第 11 页：山间城市航拍
  semi: '/static/lishui/ind-semi.jpg',           // 第 10 页：特色半导体新产业平台入口
  med: '/static/lishui/ind-med.jpg',             // 第 18 页：健康医药建筑群效果图
  equip: '/static/lishui/ind-equip.jpg',         // 第 17 页：工业机器人车间实景
  equipPark: '/static/lishui/equip-park.jpg',    // 第 15 页：滚动功能部件产业园效果图
  mat: '/static/lishui/ind-mat.jpg',             // 第 16 页：工业园区厂区航拍
  air: '/static/lishui/traffic-air.jpg',         // 第 6 页：机场飞机降落
  hsr: '/static/lishui/traffic-hsr.jpg',         // 第 5 页：高铁效果图
  service: '/static/lishui/service-center.jpg', // 第 21 页：产业创新服务中心
};

const IND_IMG = {
  semi: IMG.semi,
  med: IMG.med,
  equip: IMG.equip,
  mat: IMG.mat,
};

/* 入驻咨询表单选项：与后端 services/kfq-inquiry.js 保持一致 */
const INDUSTRY_CHOICES = ['半导体', '健康医药', '成套装备', '新材料', '其他'];

const INQ_INTENTS = [
  { id: 'land', name: '要土地自建' },
  { id: 'plant', name: '要标准/定制厂房' },
  { id: 'both', name: '两者都在看' },
];

const ENTERPRISES = [
  {
    group: '半导体',
    icon: '🔬',
    items: [
      { name: '深圳民德电子', desc: '上市公司，在区内先后投资晶睿电子、广芯微电子、芯微泰克、广微集成、浙江丽隽、熙芯微' },
      { name: '晶睿电子 / 广芯微电子', desc: '硅片材料与晶圆制造环节' },
      { name: '芯微泰克 / 广微集成 / 浙江丽隽', desc: '芯片设计与封测配套，串起"设计—材料—制造—背道加工"链条' },
    ],
  },
  {
    group: '装备制造',
    icon: '⚙️',
    items: [
      { name: '嘉利工业', desc: '汽车空调及零部件，创成省级未来工厂' },
      { name: '方正电机', desc: '汽车空调及零部件，创成省级未来工厂' },
      { name: '延锋安道拓', desc: '进入省级未来工厂试点' },
    ],
  },
  {
    group: '医药健康',
    icon: '💊',
    items: [
      { name: '众益企业研究院', desc: '企业级科研平台，支撑中药与制剂研发' },
      { name: '健康医药产业园', desc: '与复旦大学宁波研究院联手打造，入选省级小微企业园' },
    ],
  },
  {
    group: '科研平台',
    icon: '🎓',
    items: [
      { name: '浙江大学丽水生命健康联合创新中心', desc: '生命健康方向的校地共建平台' },
      { name: '诺贝尔专家工作站', desc: '引进国际顶尖专家的合作载体' },
      { name: '杭州电子科技大学 / 复旦大学', desc: '引进的科研平台，另有全国技工院校首家全产业半导体工匠学院' },
    ],
  },
];

/*
 * 招商短剧《丽水之约》分集大纲。
 *
 * 为什么先给大纲而不是直接发视频：
 * 短剧要真拍出来才有画面，编不出视频。这里把「讲什么故事」写实，
 * 影视团队或企业愿意合作时可以直接照着拍；页面也标清「剧本筹备中」，
 * 不冒充已上线剧集。
 */
const DRAMA = {
  title: '《丽水之约》',
  subtitle: '八集招商短剧 · 讲一个山城怎么把工业做起来',
  status: '剧本筹备中 · 待开机',
  logline: '1993 年还是省级开发区的山城，三十年后拿出百亿产值、44 个半导体项目和一个机场。这部剧讲它怎么做到的。',
  episodes: [
    ['山城的选择', '1993 年，山多地少的丽水决定办工业，设立省级经济开发区；没人相信山里能长出制造业。'],
    ['一张硅片', '不追整机、不拼规模，从关键材料切入，招来第一家做半导体材料的企业。'],
    ['四十四块拼图', '从芯片设计到硅片材料、晶圆制造、背道加工，一条功率半导体链条在山谷里接了起来。'],
    ['工业母机的骨头', '滚动功能部件被卡脖子多年，这群人把精度做到国内唯一具备成体系检测能力的 CMA 实验室水平。'],
    ['一根空调管的全球生意', '嘉利工业、方正电机、延锋安道拓——三家企业把汽车空调零部件做成了省级未来工厂。'],
    ['山里的实验室', '浙大生命健康联合创新中心、诺贝尔专家工作站落地，中医药和化学药在这里长出新枝。'],
    ['翅膀长出来', '2025 年 7 月丽水机场通航，15 分钟车程，1.5 小时到杭州——山门被彻底打开。'],
    ['下一个十年', '30 亿母基金、近 300 亿社会资本、100 位招商大使，故事从招商开始，往产业深处走。'],
  ],
};

const TRAFFIC = [
  { icon: '🚄', t: '高铁', d: '30 分钟到温州 · 1.5 小时到杭州 · 2.5 小时到上海' },
  { icon: '🛣️', t: '高速', d: '金丽温高速贯穿全区，丽龙高速连通域内' },
  { icon: '✈️', t: '机场', d: '丽水机场 2025 年 7 月在经开区通航，辖区企业 15 分钟车程；已开北京、上海、深圳、广州、贵阳、重庆、成都等 15+ 航线' },
  { icon: '🚢', t: '水运', d: '经水腊公路直达千吨级腊口港区，水路联通温州港' },
];

const MONEY = [
  { k: '30 亿', v: '绿色产业母基金' },
  { k: '10 支', v: '下设子基金' },
  { k: '86.82 亿', v: '基金总规模' },
  { k: '32 个', v: '母基金已签约项目' },
  { k: '42.88 亿', v: '协议总投资' },
  { k: '近 300 亿', v: '撬动社会资本' },
];

const SUPPORT = [
  '土地储备充足，可满足各类产业项目用地需求',
  '在宁波、上海布局产业飞地，便于拓展市场、对接资源',
  '国际会展中心、北师大丽水实验学校、华师大附属丽水学校、第一人民医院、全民健身中心',
  '引进复旦大学、杭州电子科技大学等科研平台；丽水首家技师学院',
  '全国技工院校首家全产业半导体工匠学院；全省首批"产教融合示范基地"',
  '社区党群服务中心：党建、政务、人才、生活一体化服务',
];

const WHO = [
  '手里有想扩产、想搬迁、想新建基地的企业资源',
  '商会、协会、校友会、产业联盟的负责人或骨干',
  '投资机构、产业园运营商、企业服务机构的从业者',
  '熟悉本地产业、愿意做产业对接的退休干部与行业专家',
];

const DUTY = [
  '把符合四大产业方向的企业线索推荐给园区',
  '协助组织企业到丽水实地考察',
  '在双方之间传递信息，推动项目进入实质洽谈',
];

const GAIN = [
  '平台招商信息优先获取，项目线索优先对接',
  '进入招商大使专属对接群，与园区招商部门直接沟通',
  '平台个人主页与专题页展示（自愿公开时）',
  '项目落地后的激励：按落地情况一事一议，以正式协议为准',
];

export async function renderLishui(ctx) {
  let stats = { goal: 100, total: 0, approved: 0, pending: 0, waitlist: 0, remaining: 100 };
  try {
    const r = await api.get('/api/ambassador/stats');
    if (r && r.goal) stats = r;
  } catch {
    /* 拿不到就用默认值，不阻塞页面 */
  }

  /*
   * 只取与本园区相关的内容：关键词「丽水」。
   * 不按关键词过滤的话，专题页会把全平台的直播和短视频都铺上来，
   * 变成第二个首页，反而看不出这是丽水的地盘。
   */
  let lives = [];
  let shorts = [];
  let dramas = [];
  let plots = [];
  let news = [];
  let lastCrawlAt = '';
  try {
    const [lv, sh, dr] = await Promise.all([
      api.get('/api/feeds', { type: 'live', q: '丽水', limit: 6 }).catch(() => ({ items: [] })),
      api.get('/api/feeds', { type: 'short', q: '丽水', limit: 6 }).catch(() => ({ items: [] })),
      api.get('/api/dramas', { q: '丽水', size: 6 }).catch(() => ({ items: [] })),
    ]);
    /*
     * 关键词「丽水」只是第一层过滤，还得是招商主题。
     * 否则会把「遂昌县中医院采购公告」这类丽水辖区的普通短视频也铺进来 ——
     * 它们确实是丽水的，但不是招商内容，放在这个页面上会误导。
     * 所以再过一层招商语义：园区/经开区/产业/投资/落地/签约/厂房/地块/基金/政策。
     */
    const ZHAOSHANG = /招商|园区|经开区|开发区|产业|投资|落户|落地|签约|厂房|地块|用地|基金|政策|推介/;
    const zsHit = (f) =>
      ZHAOSHANG.test(
        `${f.title || ''} ${f.description || ''} ${(f.tags || []).join(' ')}`,
      );
    lives = (lv.items || []).filter(zsHit);
    shorts = (sh.items || []).filter(zsHit);
    dramas = dr.items || [];

    /*
     * 地块与厂房：从「政府招商」分类里取 land / plant 两类。
     * 没有就如实显示空态 —— 面积、价格、位置这些必须由园区发布，
     * 平台不能凭空编（编出来企业真来看地就砸了）。
     */
    try {
      const pr = await api.get('/api/listings', {
        category: 'invest',
        status: 'published',
        pageSize: 30,
      });
      plots = (pr.items || []).filter((x) => x.type === 'land' || x.type === 'plant');
    } catch {
      /* 忽略 */
    }

    /*
     * 园区最新动态：来自官网 kfq.lishui.gov.cn 的定时抓取
     * （后端 src/services/kfq-news.js，每 6 小时一次）。
     */
    try {
      const nr = await api.get('/api/kfq/news', { limit: 40 });
      news = nr.items || [];
      lastCrawlAt = nr.lastCrawlAt || '';
    } catch {
      /* 官网抓取失败不影响页面主体 */
    }
  } catch {
    /* 拿不到内容不影响页面主体 */
  }

  /*
   * 从官网「公示公告」里挑出真正跟钱有关的申报类通知。
   * 这些是园区实际在发的专项资金通知（境外投资、住宿餐饮、批发业、知识产权奖补…），
   * 比页面上写「政策以文件为准」有用得多 —— 企业能直接照着去申报。
   */
  const POLICY_RE = /资金|奖励|奖补|补贴|申报|专项|扶持|兑现|资助/;
  const policyNotices = news
    .filter((x) => x.col === 'notice' && POLICY_RE.test(x.title))
    .slice(0, 6);

  const latestNews = news.slice(0, 10);

  const pct = Math.min(100, Math.round(((stats.approved || 0) / (stats.goal || 100)) * 100));

  /* 园区知名企业 */
  const entHtml = ENTERPRISES.map(
    (g) => `<div class="ls-ent-group">
      <div class="ls-ent-h">${g.icon} ${ui.esc(g.group)}</div>
      <div class="ls-ent-list">
        ${g.items
          .map(
            (it) => `<div class="ls-ent">
              <b>${ui.esc(it.name)}</b>
              <span>${ui.esc(it.desc)}</span>
            </div>`,
          )
          .join('')}
      </div>
    </div>`,
  ).join('');

  /* 直播 / 短视频 卡片 */
  const mediaCard = (f) => {
    const cover = f.coverUrl ? ui.safeUrl(f.coverUrl) : '';
    const isLive = f.type === 'live';
    const badge = isLive ? (f.liveStatus === 'live' ? '直播中' : '直播') : '短视频';
    return `<a class="ls-media${isLive && f.liveStatus === 'live' ? ' is-live' : ''}" href="#/live/${ui.esc(f.id)}">
      ${
        cover
          ? `<span class="ls-media-cov" style="background-image:url('${ui.esc(cover)}')"></span>`
          : `<span class="ls-media-cov ls-media-cov-empty">${isLive ? '📡' : '▶'}</span>`
      }
      <span class="ls-media-body">
        <b>${ui.esc(String(f.title || '未命名').slice(0, 30))}</b>
        <span><i class="ls-media-badge">${badge}</i>${
          f.owner && f.owner.nickname ? ' ' + ui.esc(f.owner.nickname) : ''
        }</span>
      </span>
    </a>`;
  };

  /* 空态：说清楚「现在没有」以及「怎么才会有」 */
  const emptyBox = (icon, title, desc, ctaText, ctaHref) => `<div class="ls-empty">
    <div class="ls-empty-ico">${icon}</div>
    <div class="ls-empty-t">${ui.esc(title)}</div>
    <div class="ls-empty-d">${ui.esc(desc)}</div>
    <a class="btn btn-sm mt8" href="${ctaHref}">${ui.esc(ctaText)}</a>
  </div>`;

  const indHtml = INDUSTRIES.map(
    (i) => `<div class="ls-card">
      <div class="ls-card-img" style="background-image:url('${IND_IMG[i.id] || ''}')"></div>
      <div class="ls-card-h">
        <span class="ls-card-ico">${i.icon}</span>
        <span class="ls-card-n">${ui.esc(i.name)}</span>
      </div>
      <div class="ls-card-pos">${ui.esc(i.pos)}</div>
      <div class="ls-badges">${i.badges.map((b) => `<span class="ls-badge">${ui.esc(b)}</span>`).join('')}</div>
      <ul class="ls-ul">${i.facts.map((f) => `<li>${ui.esc(f)}</li>`).join('')}</ul>
      <div class="ls-target"><b>招引方向</b>${ui.esc(i.target)}</div>
    </div>`,
  ).join('');

  /*
   * 头图右侧的视频位。
   *
   * 电脑端头图左侧文字只占大约一半宽度，右半边长期是空的（只有背景照片），
   * 所以把视频放这里：有丽水招商短视频就播最新那条，没有就摆一个「视频位」，
   * 说明发布后会出现在这里，避免出现一个纯空框。
   */
  const heroShort = shorts[0] || null;
  const heroVideo = heroShort
    ? `<a class="ls-hero-video" href="#/live/${ui.esc(heroShort.id)}">
        <span class="ls-hero-video-cov" style="background-image:url('${ui.esc(
          ui.safeUrl(heroShort.coverUrl || IMG.aerial),
        )}')">
          <span class="ls-hero-video-play">▶</span>
          <span class="ls-hero-video-badge">招商短视频</span>
        </span>
        <span class="ls-hero-video-t">${ui.esc(String(heroShort.title || '招商短视频').slice(0, 26))}</span>
        <span class="ls-hero-video-more">点开播放 · 全部短视频 ›</span>
      </a>`
    : `<div class="ls-hero-video is-empty">
        <span class="ls-hero-video-cov" style="background-image:url('${IMG.aerial}')">
          <span class="ls-hero-video-play is-dim">▶</span>
          <span class="ls-hero-video-badge">视频位</span>
        </span>
        <span class="ls-hero-video-t">招商短视频 · 直播回放</span>
        <span class="ls-hero-video-more">
          还没有内容，<a href="#/feed/new?type=short">发第一条 ›</a>
        </span>
      </div>`;

  const html = `<div class="page ls-page">
    <div class="ls-hero" style="background-image:linear-gradient(135deg,rgba(8,58,102,.93) 0%,rgba(16,104,148,.87) 55%,rgba(20,150,150,.82) 100%),url('${IMG.hero}');background-size:cover;background-position:center">
      <div class="ls-hero-left">
      <div class="ls-hero-badge">🏭 国家级经济技术开发区</div>
      <h1 class="ls-hero-t">丽水经济技术开发区</h1>
      <div class="ls-hero-slogan">秀水丽山，欢迎你</div>
      <div class="ls-hero-sub">浙西南中心城市 ·「一脉三城」战略中的智创南城</div>
      <div class="ls-hero-keys">
        <span>半导体</span><span>健康医药</span><span>成套装备</span><span>新材料</span>
      </div>
      <div class="ls-hero-d">
        1993 年设立为省级经济开发区，2014 年升级为国家级经济技术开发区。
        面向全国招引四大产业方向的企业到丽水投资建厂。
      </div>
      <div class="ls-hero-stats">
        <div><b>44</b><span>半导体项目</span></div>
        <div><b>百亿</b><span>2025 年规上产值</span></div>
        <div><b>30 亿</b><span>产业母基金</span></div>
        <div><b>1.5h</b><span>高铁到杭州</span></div>
      </div>
      <div class="ls-hero-cta">
        <button class="btn btn-primary" id="ls-go-inquiry" type="button">我要入驻 · 立即咨询</button>
        <button class="btn" id="ls-go-amb" type="button">报名招商大使</button>
        <button class="btn" id="ls-share" type="button">分享</button>
      </div>
      </div>
      <div class="ls-hero-side">${heroVideo}</div>
    </div>

    <h2 class="ls-h2">重点招引四大产业</h2>
    <div class="ls-grid">${indHtml}</div>

    <h2 class="ls-h2">交通区位</h2>
    <div class="ls-list">
      ${TRAFFIC.map(
        (x) => `<div class="ls-row">
          <span class="ls-row-ico">${x.icon}</span>
          <span class="ls-row-body"><b>${ui.esc(x.t)}</b>${ui.esc(x.d)}</span>
        </div>`,
      ).join('')}
    </div>
    <div class="ls-photo-row">
      <a class="ls-photo" href="javascript:;" style="background-image:url('${IMG.hsr}')" data-photo="${IMG.hsr}">
        <span>高铁：1.5 小时到杭州</span>
      </a>
      <a class="ls-photo" href="javascript:;" style="background-image:url('${IMG.air}')" data-photo="${IMG.air}">
        <span>丽水机场 2025 年 7 月通航</span>
      </a>
    </div>

    <h2 class="ls-h2">资金与要素保障</h2>
    <div class="ls-money">
      ${MONEY.map((m) => `<div class="ls-money-item"><b>${ui.esc(m.k)}</b><span>${ui.esc(m.v)}</span></div>`).join('')}
    </div>
    <div class="ls-photo-wide" style="background-image:url('${IMG.aerial}')">
      <span>丽水经开区 · 山水之间的产业新城</span>
    </div>
    <div class="card card-pad mt12">
      <div class="ls-photo-inline" style="background-image:url('${IMG.service}')"></div>
      <ul class="ls-ul">${SUPPORT.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
    </div>

    <h2 class="ls-h2">招商政策与要素支持</h2>
    <div class="ls-policy">
      <div class="ls-policy-item">
        <div class="ls-policy-h">💰 基金支持</div>
        <div class="ls-policy-b">
          30 亿元绿色产业母基金，下设 10 支子基金，总规模 <b>86.82 亿元</b>；
          母基金已签约 32 个项目，协议总投资约 42.88 亿元，撬动社会资本近 300 亿元。
        </div>
      </div>
      <div class="ls-policy-item">
        <div class="ls-policy-h">🏭 用地与厂房</div>
        <div class="ls-policy-b">
          土地储备充足，可满足各类产业项目用地需求；标准厂房、定制厂房可按项目需求对接
          （详见下方「地块与厂房资源」）。
        </div>
      </div>
      <div class="ls-policy-item">
        <div class="ls-policy-h">🌏 产业飞地</div>
        <div class="ls-policy-b">
          在宁波、上海布局产业飞地，为企业在长三角拓展市场、对接资源提供便利。
        </div>
      </div>
      <div class="ls-policy-item">
        <div class="ls-policy-h">🎓 人才与产教</div>
        <div class="ls-policy-b">
          引进丽水市首家技师学院；成立全国技工院校首家全产业半导体工匠学院；
          创成全省首批「产教融合示范基地」，可对接技能人才定向培养。
        </div>
      </div>
    </div>
    <div class="ls-note">
      <b>关于具体价格与补贴</b>
      土地出让价格、税收优惠、设备与装修补贴等标准，由园区按产业方向、投资强度、
      用地规模「一事一议」。<b>本页不列具体数字</b> —— 政策口径以园区正式文件为准，
      页面写死容易与文件不一致，反而误导企业。需要正式政策文件或落地测算，
      请通过页面底部「对接方式」向园区索取。
    </div>

    ${
      policyNotices.length
        ? `<div class="ls-policy-live">
            <div class="ls-policy-live-h">📢 近期可申报的资金与奖补<span>来自园区官网「公示公告」</span></div>
            ${policyNotices
              .map(
                (x) => `<a class="ls-policy-live-item" href="${ui.esc(x.url)}" target="_blank" rel="noopener noreferrer nofollow">
                  <span class="ls-policy-live-date">${ui.esc(x.date || '')}</span>
                  <span class="ls-policy-live-t">${ui.esc(String(x.title || '').slice(0, 60))}</span>
                </a>`,
              )
              .join('')}
            <div class="ls-policy-live-f">以上为园区官网原文链接，申报条件、材料与截止时间以公告为准。</div>
          </div>`
        : ''
    }

    <h2 class="ls-h2">地块与厂房资源</h2>
    ${
      plots.length
        ? `<div class="ls-plots">${plots
            .map(
              (x) => `<a class="ls-plot" href="#/detail/${ui.esc(x.id)}">
                <span class="ls-plot-tag">${ui.esc(x.typeName || '地块厂房')}</span>
                <b>${ui.esc(String(x.title || '').slice(0, 34))}</b>
                <span class="ls-plot-meta">${ui.esc(
                  (x.cities || []).map((c) => c.name).join('、') || '丽水',
                )}</span>
              </a>`,
            )
            .join('')}</div>`
        : `<div class="ls-empty">
            <div class="ls-empty-ico">🗺️</div>
            <div class="ls-empty-t">园区尚未在本平台发布具体地块与厂房</div>
            <div class="ls-empty-d">
              地块面积、容积率、出让价格、厂房租金这些必须由园区逐块发布。
              平台不代填数字 —— 编出来的数据企业真来看地就露馅了。
              需要现成的地块清单与报价，可向园区索取最新版本。
            </div>
            <div class="row gap8 mt8" style="justify-content:center;flex-wrap:wrap">
              <a class="btn btn-sm" href="#/publish?category=invest">园区发布地块/厂房</a>
              <a class="btn btn-sm btn-primary" href="#/detail/l_mxlquew9up39vi">向园区索取清单</a>
            </div>
          </div>`
    }

    <h2 class="ls-h2">落地流程</h2>
    <div class="ls-steps">
      ${[
        ['初步对接', '说明拟投项目与产品、投资规模、用地或厂房需求、预计投产时间'],
        ['实地考察', '园区安排地块与厂房现场查看，介绍交通、配套与周边产业'],
        ['方案洽谈', '明确用地面积、投资强度、建设周期、政策支持与配套条件'],
        ['签订协议', '签订投资协议 / 入园协议，锁定地块或厂房'],
        ['拿地或交厂', '工业用地按招拍挂程序取得；标准厂房按协议交付'],
        ['审批与开工', '立项、环评、能评、规划与施工许可，具备条件后开工'],
        ['投产与达产', '设备进场、试生产、达产验收，同步申报各类扶持政策'],
      ]
        .map(
          ([t, d], i) => `<div class="ls-step">
            <span class="ls-step-no">${i + 1}</span>
            <span class="ls-step-body"><b>${ui.esc(t)}</b><span>${ui.esc(d)}</span></span>
          </div>`,
        )
        .join('')}
    </div>
    <div class="ls-note">
      以上为通用流程，用于让企业心里有数。<b>具体环节、办理时限与材料清单以园区管委会要求为准</b>，
      不同供地方式（出让 / 租赁 / 标准厂房）流程会有差异，洽谈时会逐项确认。
    </div>

    <h2 class="ls-h2">园区最新动态</h2>
    ${
      latestNews.length
        ? `<div class="ls-news">
            ${latestNews
              .map(
                (x) => `<a class="ls-news-item" href="${ui.esc(x.url)}" target="_blank" rel="noopener noreferrer nofollow">
                  <span class="ls-news-col">${ui.esc(x.colName || '')}</span>
                  <span class="ls-news-t">${ui.esc(String(x.title || '').slice(0, 52))}</span>
                  <span class="ls-news-d">${ui.esc(x.date || '')}</span>
                </a>`,
              )
              .join('')}
            <div class="ls-news-f">
              以上抓取自园区官网
              <a href="https://kfq.lishui.gov.cn/index.html" target="_blank" rel="noopener noreferrer nofollow">kfq.lishui.gov.cn</a>
              ${lastCrawlAt ? `，数据更新于 ${ui.esc(String(lastCrawlAt).slice(0, 16).replace('T', ' '))}` : ''}
            </div>
          </div>`
        : `<div class="ls-empty">
            <div class="ls-empty-ico">📰</div>
            <div class="ls-empty-t">官网资讯暂未抓取到</div>
            <div class="ls-empty-d">系统每 6 小时自动从 kfq.lishui.gov.cn 抓一次，稍后再看。</div>
          </div>`
    }

    <h2 class="ls-h2">园区知名企业</h2>
    <div class="ls-ent-wrap">${entHtml}</div>

    <h2 class="ls-h2">招商直播</h2>
    ${
      lives.length
        ? `<div class="ls-media-grid">${lives.map(mediaCard).join('')}</div>
           <div class="center mt8"><a class="tiny" href="#/feeds?type=live">看全部直播 ›</a></div>`
        : emptyBox(
            '📡',
            '近期暂无丽水招商直播',
            '政策宣讲、地块推介、企业走访都可以开直播。开播时标题带「丽水」和招商关键词，就会出现在本页。',
            '发起招商直播',
            '#/feed/new?type=live',
          )
    }

    <h2 class="ls-h2">招商短剧《丽水之约》</h2>
    ${
      dramas.length
        ? `<div class="ls-media-grid">${dramas
            .map(
              (d) => `<a class="ls-media" href="#/drama/${ui.esc(d.id)}">
                ${
                  d.coverUrl
                    ? `<span class="ls-media-cov" style="background-image:url('${ui.esc(ui.safeUrl(d.coverUrl))}')"></span>`
                    : '<span class="ls-media-cov ls-media-cov-empty">🎞</span>'
                }
                <span class="ls-media-body">
                  <b>${ui.esc(String(d.title || '未命名').slice(0, 28))}</b>
                  <span><i class="ls-media-badge">短剧</i> ${d.totalEpisodes || 0} 集</span>
                </span>
              </a>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="ls-drama">
      <div class="ls-drama-h">
        <span class="ls-drama-tag">${ui.esc(DRAMA.status)}</span>
        <div class="ls-drama-t">${ui.esc(DRAMA.title)}</div>
        <div class="ls-drama-sub">${ui.esc(DRAMA.subtitle)}</div>
        <div class="ls-drama-log">${ui.esc(DRAMA.logline)}</div>
      </div>
      <div class="ls-eps">
        ${DRAMA.episodes
          .map(
            ([t, d], i) => `<div class="ls-ep">
              <span class="ls-ep-no">${i + 1}</span>
              <span class="ls-ep-body"><b>${ui.esc(t)}</b><span>${ui.esc(d)}</span></span>
            </div>`,
          )
          .join('')}
      </div>
      <div class="ls-drama-foot">
        <span>剧本与分集大纲已完成，欢迎影视团队、企业联合出品，或提供真实故事线索。</span>
        <a class="btn btn-sm" href="#/contact">联系合作</a>
      </div>
    </div>

    <div class="ls-amb" id="ls-amb">
      <div class="ls-amb-h">
        <span class="ls-amb-tag">全国招募</span>
        <h2 class="ls-amb-t">招商大使 100 人</h2>
        <div class="ls-amb-d">
          把身边想扩产、想建基地的企业，对接到丽水。你提供线索，园区负责洽谈落地。
        </div>
        <div class="ls-progress">
          <div class="ls-progress-bar"><i style="width:${pct}%"></i></div>
          <div class="ls-progress-txt">
            已确认 <b>${stats.approved || 0}</b> / ${stats.goal || 100} 人${
              stats.pending ? ` ·  ${stats.pending} 人待确认` : ''
            }${
              stats.remaining > 0
                ? ` ·  还剩 <b>${stats.remaining}</b> 个名额`
                : ' ·  本期名额已满，可报名候补'
            }
          </div>
        </div>
      </div>

      <div class="ls-three">
        <div class="ls-col">
          <div class="ls-col-t">👤 谁能做</div>
          <ul class="ls-ul">${WHO.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="ls-col">
          <div class="ls-col-t">🤝 做什么</div>
          <ul class="ls-ul">${DUTY.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="ls-col">
          <div class="ls-col-t">🎁 你能得到</div>
          <ul class="ls-ul">${GAIN.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="card card-pad mt16">
        <div class="strong mb8">填写报名信息</div>
        <div class="ls-form">
          <div class="ls-field"><label>姓名 <i>*</i></label><input class="input" id="amb-name" maxlength="20" placeholder="怎么称呼你"></div>
          <div class="ls-field"><label>手机 <i>*</i></label><input class="input" id="amb-phone" inputmode="numeric" maxlength="20" placeholder="方便招商部门联系你"></div>
          <div class="ls-field"><label>所在城市</label><input class="input" id="amb-city" maxlength="20" placeholder="如 杭州"></div>
          <div class="ls-field"><label>单位 / 身份</label><input class="input" id="amb-org" maxlength="40" placeholder="公司、商会、机构或职务"></div>
          <div class="ls-field"><label>主要行业</label><input class="input" id="amb-ind" maxlength="20" placeholder="如 半导体、医药、装备"></div>
          <div class="ls-field"><label>微信（选填）</label><input class="input" id="amb-wx" maxlength="30" placeholder="便于加群"></div>
        </div>
        <div class="ls-field mt8">
          <label>你手上的资源（选填）</label>
          <textarea class="input" id="amb-res" rows="3" maxlength="500"
            placeholder="例如：认识 5 家想扩产的汽车零部件厂，2 家在做半导体材料"></textarea>
        </div>
        <div class="tiny dim mt8" id="amb-hint">提交后我们会在 3 个工作日内联系你，确认合作方式。</div>
        <button class="btn btn-primary btn-block mt12" id="amb-submit" type="button">提交报名</button>
        <div class="tiny dim center mt8">报名免费。项目落地后的激励按实际情况另行商定，以正式协议为准。</div>
      </div>
    </div>

    <h2 class="ls-h2">入驻咨询</h2>
    <div class="ls-inq" id="ls-inq">
      <div class="ls-inq-h">
        <div class="ls-inq-t">想来丽水建厂？先把需求留下</div>
        <div class="ls-inq-d">
          填完之后，园区招商部门会按你的产业方向和用地/厂房需求对接。
          不用注册也能提交，联系信息只给招商部门看。
        </div>
      </div>
      <div class="card card-pad mt12">
        <div class="ls-form">
          <div class="ls-field">
            <label>企业名称 <i>*</i></label>
            <input class="input" id="inq-company" maxlength="60" placeholder="营业执照上的名称">
          </div>
          <div class="ls-field">
            <label>联系人 <i>*</i></label>
            <input class="input" id="inq-name" maxlength="20" placeholder="怎么称呼你">
          </div>
          <div class="ls-field">
            <label>手机 <i>*</i></label>
            <input class="input" id="inq-phone" inputmode="numeric" maxlength="20" placeholder="方便招商部门联系你">
          </div>
          <div class="ls-field">
            <label>意向产业</label>
            <select class="input" id="inq-industry">
              <option value="">请选择</option>
              ${INDUSTRY_CHOICES.map((x) => `<option value="${ui.esc(x)}">${ui.esc(x)}</option>`).join('')}
            </select>
          </div>
          <div class="ls-field">
            <label>落地方式</label>
            <select class="input" id="inq-intent">
              <option value="unsure">还没定，先了解</option>
              ${INQ_INTENTS.map(
                (x) => `<option value="${ui.esc(x.id)}">${ui.esc(x.name)}</option>`,
              ).join('')}
            </select>
          </div>
          <div class="ls-field">
            <label>投资规模</label>
            <input class="input" id="inq-amount" maxlength="30" placeholder="如 5000 万元 / 暂未测算">
          </div>
          <div class="ls-field">
            <label>用地或厂房需求</label>
            <input class="input" id="inq-area" maxlength="50" placeholder="如 30 亩 / 8000 平方米厂房">
          </div>
        </div>
        <div class="ls-field mt8">
          <label>补充说明（选填）</label>
          <textarea class="input" id="inq-msg" rows="3" maxlength="800"
            placeholder="项目情况、工艺需求、用电用水、期望投产时间等"></textarea>
        </div>
        <div class="tiny dim mt8" id="inq-hint">提交后招商部门会尽快联系你，信息仅用于招商对接。</div>
        <button class="btn btn-primary btn-block mt12" id="inq-submit" type="button">提交入驻咨询</button>
      </div>
    </div>

    <h2 class="ls-h2">对接方式</h2>
    <div class="card card-pad">
      <div class="small">有意向到丽水投资建厂的企业，或想推荐企业的招商大使，可通过以下方式联系：</div>
      <ul class="ls-ul mt8">
        <li>在本页下方报名招商大使，由平台转接园区招商部门</li>
        <li>在「政府招商」分类页对应信息下留言</li>
        <li>建议提供：拟投项目与产品、投资规模、用地或厂房需求、预计投产时间</li>
      </ul>
      <div class="row gap8 mt12">
        <a class="btn btn-primary" href="#/list/invest">看招商信息</a>
        <a class="btn" href="#/contact">联系我们</a>
      </div>
    </div>

    <div class="tiny dim center mt24" style="line-height:1.7">
      本页信息整理自丽水经济技术开发区公开介绍材料，<br>
      具体产业政策、用地指标与配套条件以园区管委会正式口径为准。
    </div>
  </div>`;

  return {
    title: '丽水经开区招商',
    content: html,
    showBack: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      /* ---------------- 分享 ---------------- */
      const shareUrl = location.origin + '/#/lishui';
      const shareTitle = '秀水丽山，欢迎你｜丽水经济技术开发区招商';
      const shareDesc =
        '半导体 · 健康医药 · 成套装备 · 新材料｜30 亿母基金 · 1.5 小时到杭州 · 机场已通航｜'
        + '全国招募招商大使 100 人';
      const shareImg = location.origin + IMG.hero;
      const inWx = isWechatBrowser();

      /*
       * 微信内先把 JS-SDK 的分享卡片配好：
       * 用户在微信里点右上角「···」转发给好友/朋友圈时，卡片会带上标题、描述和头图。
       * 不配的话微信只会抓 <title> 和首图，卡片很难看。
       */
      if (inWx) {
        setupWechatTopicShare({
          title: shareTitle,
          desc: shareDesc,
          url: shareUrl,
          image: shareImg,
        }).catch(() => {});
      }

      const copyText = async (text) => {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch {
          /* 落到下面的兜底 */
        }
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
      };

      /** 拼一份可直接粘进公众号编辑器的图文 */
      const buildMpArticle = () => {
        const L = [];
        L.push(`【标题】${shareTitle}`);
        L.push(`【摘要】半导体 · 健康医药 · 成套装备 · 新材料`);
        L.push('');
        L.push('一、园区定位');
        L.push(
          '丽水经济技术开发区，1993 年设立为省级经济开发区，2014 年升级为国家级经济技术开发区，'
            + '位于丽水浙西南中心城市，是「一脉三城」战略格局中的「智创南城」。',
        );
        L.push('');
        L.push('二、重点招引四大产业');
        INDUSTRIES.forEach((i, n) => {
          L.push(`${n + 1}. ${i.name}（${i.pos}）`);
          L.push(`   招引方向：${i.target}`);
        });
        L.push('');
        L.push('三、交通区位');
        L.push('高铁 30 分钟到温州、1.5 小时到杭州、2.5 小时到上海；金丽温高速贯穿全区；');
        L.push('丽水机场 2025 年 7 月在经开区通航，辖区企业 15 分钟车程，已开通 15 条以上航线。');
        L.push('');
        L.push('四、资金与要素保障');
        L.push(
          '30 亿元绿色产业母基金，下设 10 支子基金，总规模 86.82 亿元；'
            + '已签约 32 个项目，协议总投资约 42.88 亿元，撬动社会资本近 300 亿元。',
        );
        L.push('土地储备充足；在宁波、上海布局产业飞地。');
        L.push('');
        L.push('五、现有企业与平台');
        ENTERPRISES.forEach((g) => {
          L.push(`${g.group}：${g.items.map((x) => x.name).join('、')}`);
        });
        L.push('');
        L.push('六、全国招募招商大使 100 人');
        L.push('把身边想扩产、想建基地的企业对接到丽水，你提供线索，园区负责洽谈落地。');
        L.push('');
        L.push(`七、入驻咨询与详情 → ${shareUrl}`);
        L.push('');
        L.push('（以上正文可直接粘贴到公众号编辑器；具体政策、价格与用地指标以园区正式文件为准。）');
        return L.join('\n');
      };

      $('#ls-share')?.addEventListener('click', () => {
        ui.openSheet({
          title: '分享这个专题',
          content: `
            <div class="share-mode active" data-share="poster">
              <div class="ico">🖼️</div>
              <div class="grow">
                <div class="strong">分享到微信 / 朋友圈</div>
                <div class="tiny dim">生成带二维码的图片，发朋友圈或微信群，对方扫码看专题</div>
              </div>
            </div>
            <div class="share-mode" data-share="mp">
              <div class="ico">📰</div>
              <div class="grow">
                <div class="strong">生成公众号图文</div>
                <div class="tiny dim">整理成标题 + 摘要 + 正文，一键复制，粘进公众号编辑器即可</div>
              </div>
            </div>
            <div class="share-mode" data-share="link">
              <div class="ico">🔗</div>
              <div class="grow">
                <div class="strong">复制链接</div>
                <div class="tiny dim">复制专题页地址，粘贴到任意地方</div>
              </div>
            </div>
            ${
              inWx
                ? `<div class="tiny dim mt10" style="line-height:1.7">
                     你现在就在微信里：也可以直接点右上角「···」→ 发送给朋友 / 分享到朋友圈，
                     卡片标题和头图已经配好了。
                   </div>`
                : `<div class="tiny dim mt10" style="line-height:1.7">
                     手机上想发朋友圈，用「分享到微信 / 朋友圈」生成海报，长按保存后发出去。
                   </div>`
            }`,
          onMount: (sheet, close) => {
            sheet.querySelectorAll('[data-share]').forEach((el) => {
              el.addEventListener('click', async () => {
                const mode = el.dataset.share;
                if (mode === 'poster') {
                  // 复用已有的快速分享（海报 + 链接 + 系统分享三合一）
                  // 先按 openSheet 给的 close 关掉本层，避免两个弹层叠在一起
                  close();
                  openQuickShare({
                    title: shareTitle,
                    desc: shareDesc,
                    url: shareUrl,
                    image: shareImg,
                    tag: '丽水经开区招商',
                  });
                  return;
                }
                if (mode === 'mp') {
                  const ok = await copyText(buildMpArticle());
                  ui.toast(
                    ok ? '公众号图文已复制，粘到编辑器即可' : '复制失败，请手动选择',
                    ok ? 'ok' : 'err',
                  );
                  return;
                }
                const ok = await copyText(shareUrl);
                ui.toast(ok ? '链接已复制' : '复制失败，请手动复制', ok ? 'ok' : 'err');
              });
            });
          },
        });
      });

      // 头图 CTA → 滚到对应区域（不能用 href="#xxx"，那会改 hash 跳路由）
      $('#ls-go-amb')?.addEventListener('click', () => {
        $('#ls-amb')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      $('#ls-go-inquiry')?.addEventListener('click', () => {
        $('#ls-inq')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      const hint = $('#amb-hint');
      const say = (text, color) => {
        if (!hint) return;
        hint.textContent = text;
        hint.style.color = color || '';
      };

      /* ---------------- 入驻咨询 ---------------- */
      const inqHint = $('#inq-hint');
      const sayInq = (text, color) => {
        if (!inqHint) return;
        inqHint.textContent = text;
        inqHint.style.color = color || '';
      };

      $('#inq-submit')?.addEventListener('click', async () => {
        const btn = $('#inq-submit');
        if (btn && btn.disabled) return;
        const payload = {
          company: ($('#inq-company')?.value || '').trim(),
          name: ($('#inq-name')?.value || '').trim(),
          phone: ($('#inq-phone')?.value || '').trim(),
          industry: ($('#inq-industry')?.value || '').trim(),
          intent: ($('#inq-intent')?.value || '').trim(),
          investAmount: ($('#inq-amount')?.value || '').trim(),
          areaNeed: ($('#inq-area')?.value || '').trim(),
          message: ($('#inq-msg')?.value || '').trim(),
          source: 'lishui-topic',
        };
        if (!payload.company) return sayInq('请填写企业名称', '#c0392b');
        if (!payload.name) return sayInq('请填写联系人', '#c0392b');
        if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
          return sayInq('请填写 11 位手机号', '#c0392b');
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = '提交中…';
        }
        try {
          const r = await api.post('/api/kfq/inquiry', payload);
          sayInq(
            r && r.updated
              ? '信息已更新，招商部门会尽快联系你'
              : '提交成功，招商部门会尽快联系你',
            '#0e8f5f',
          );
          ui.toast('入驻咨询已提交', 'ok');
          if (btn) btn.textContent = '已提交';
        } catch (err) {
          sayInq(err.message || '提交失败，请稍后重试', '#c0392b');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '提交入驻咨询';
          }
        }
      });

      $('#amb-submit')?.addEventListener('click', async () => {
        const btn = $('#amb-submit');
        if (btn && btn.disabled) return;
        const payload = {
          name: ($('#amb-name')?.value || '').trim(),
          phone: ($('#amb-phone')?.value || '').trim(),
          city: ($('#amb-city')?.value || '').trim(),
          org: ($('#amb-org')?.value || '').trim(),
          industry: ($('#amb-ind')?.value || '').trim(),
          wechat: ($('#amb-wx')?.value || '').trim(),
          resources: ($('#amb-res')?.value || '').trim(),
          source: 'lishui-topic',
        };
        if (!payload.name) return say('请填写姓名', '#c0392b');
        if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
          return say('请填写 11 位手机号', '#c0392b');
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = '提交中…';
        }
        try {
          const r = await api.post('/api/ambassador', payload);
          const st = r?.stats || {};
          if (r?.updated) {
            say('信息已更新，我们会尽快联系你', '#0e8f5f');
          } else if (r?.status === 'waitlist') {
            say('本期名额已满，你已进入候补名单，有名额释放会优先联系你', '#b45309');
          } else {
            say('报名成功，我们会在 3 个工作日内联系你', '#0e8f5f');
          }
          if (st.goal) {
            const p2 = Math.min(100, Math.round(((st.approved || 0) / st.goal) * 100));
            const bar = root.querySelector('.ls-progress-bar > i');
            if (bar) bar.style.width = p2 + '%';
            const txt = root.querySelector('.ls-progress-txt');
            if (txt) {
              txt.innerHTML =
                `已确认 <b>${st.approved || 0}</b> / ${st.goal} 人` +
                (st.pending ? ` ·  ${st.pending} 人待确认` : '') +
                (st.remaining > 0
                  ? ` ·  还剩 <b>${st.remaining}</b> 个名额`
                  : ' ·  本期名额已满，可报名候补');
            }
          }
          ui.toast('报名已提交', 'ok');
          if (btn) btn.textContent = '已提交';
        } catch (err) {
          say(err.message || '提交失败，请稍后重试', '#c0392b');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '提交报名';
          }
        }
      });
    },
  };
}
