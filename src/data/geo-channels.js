/**
 * GEO 分发渠道登记表（信源分发）
 *
 * 为什么需要它：GEO 的效果 = 内容被 AI 引用。而 AI 的中文答案大量来自
 * 「搜索引擎能收录、且被反复引用」的站点。只发公众号等于自说自话，
 * 必须把同一篇内容分发到多个可被收录的平台。
 *
 * ⚠️ 数据说明（重要）
 * 这些平台的开通条件、审核尺度、是否允许外链**经常变**，
 * 所以每条都带 `verified` 字段：
 *   - `pending`  = 按常识整理的，**没有实测过**，发布前必须人工核验
 *   - `verified` = 我们实际注册/发布成功过，`verifiedAt` 记日期
 * 不要拿 pending 的条当事实对外承诺。
 *
 * 维护：新增平台往数组里加一条即可；页面与文档都读这一份。
 */

export const CHANNEL_CATS = {
  media: { label: '自媒体 / 内容平台', note: '流量大、收录快，但多数限制外链' },
  news: { label: '新闻客户端 / 资讯站', note: '偏新闻稿，审核严，适合企业动态' },
  vertical: { label: '行业垂直站 / B2B', note: '采购与招投标人群集中，商业平台多需付费' },
  official: { label: '官方 / 公共服务平台', note: '权威、免费，但只能发布自有项目信息' },
  qa: { label: '知识 / 问答 / 百科', note: 'AI 训练语料的主要来源，优先级最高' },
  paid: { label: '付费发稿 / 新闻源', note: '花钱买收录，注意灰色渠道风险' },
  own: { label: '自有阵地', note: '完全可控，是其他渠道的内容源头' },
  community: { label: '论坛 / 社区 / 社群', note: '长尾流量，人工成本高' },
};

/**
 * 字段说明
 *  cat        分类（见 CHANNEL_CATS）
 *  register   开通条件
 *  cost       免费 / 付费 / 免费+付费
 *  link       正文能否放外链（'yes' | 'no' | 'limited' | 'unknown'）
 *  publish    发布方式：'api' 程序化 | 'auto' 可半自动 | 'manual' 只能人工
 *  index      对「被搜索引擎/AI 收录」的价值：'high' | 'mid' | 'low'
 *  effort     单篇人力成本估计（分钟）
 *  priority   1 最高，3 最低
 *  verified   'pending' | 'verified'
 */
export const GEO_CHANNELS = [
  /* ---------------- 自有阵地 ---------------- */
  {
    id: 'site-news', name: '官网 · 资讯栏目（小鱼来了站内 news）', cat: 'own',
    register: '自有', cost: '免费', link: 'yes', publish: 'api', index: 'high', effort: 0, priority: 1,
    note: '内容的源头。所有分发的正文都从站内详情页取，一条信息一个 URL，方便 AI 抓取与引用。',
    verified: 'verified', verifiedAt: '2026-12-20',
  },
  {
    id: 'mp-sub', name: '订阅号 小鱼来了AI', cat: 'own',
    register: '已认证订阅号', cost: '免费', link: 'no', publish: 'api', index: 'mid', effort: 1, priority: 1,
    note: '每天 1 次群发，一次最多 8 篇。正文外链不可点，只能靠「阅读原文」。已完成自动推送。',
    verified: 'verified', verifiedAt: '2026-12-20',
  },
  {
    id: 'mp-service', name: '服务号 小鱼来了AI产业平台', cat: 'own',
    register: '已认证服务号', cost: '免费', link: 'no', publish: 'api', index: 'mid', effort: 1, priority: 1,
    note: '群发 4 次/月，每周一期。同样是 API 直推草稿。',
    verified: 'verified', verifiedAt: '2026-12-23',
  },
  {
    id: 'geo-site', name: '官网 GEO 系统（免费诊断页）', cat: 'own',
    register: '自有', cost: '免费', link: 'yes', publish: 'api', index: 'high', effort: 0, priority: 1,
    note: '把诊断结论做成可公开访问的页面，是「被人搜到 + 被 AI 引用」的抓手。',
    verified: 'verified', verifiedAt: '2026-12-20',
  },

  /* ---------------- 知识 / 问答 / 百科（AI 语料主来源，优先级最高）---------------- */
  {
    id: 'baike-baidu', name: '百度百科', cat: 'qa',
    register: '账号 + 词条审核（需权威来源，企业词条通常要营业执照+官网）',
    cost: '免费', link: 'limited', publish: 'manual', index: 'high', effort: 60, priority: 1,
    note: 'AI 答「某某公司是做什么的」时引用率最高的中文来源之一。企业词条审核严，先做「品牌词条 + 创始人词条」。',
    verified: 'pending',
  },
  {
    id: 'zhihu', name: '知乎（回答 / 文章 / 机构号）', cat: 'qa',
    register: '手机号注册即可；机构号需企业认证',
    cost: '免费', link: 'limited', publish: 'manual', index: 'high', effort: 25, priority: 1,
    note: '长尾搜索与 AI 引用都很好。做法：针对「XX 行业怎么做 GEO」「XX 设备采购怎么找供应商」这类真实问题写干货回答，末尾自然带出品牌。',
    verified: 'pending',
  },
  {
    id: 'baidu-zhidao', name: '百度知道 / 百度经验', cat: 'qa',
    register: '百度账号', cost: '免费', link: 'no', publish: 'manual', index: 'mid', effort: 15, priority: 2,
    note: '百度自家生态，收录稳。别刷自问自答，容易被删。',
    verified: 'pending',
  },
  {
    id: 'baidu-wenku', name: '百度文库 / 道客巴巴 / 豆丁网', cat: 'qa',
    register: '账号，部分需实名', cost: '免费+付费', link: 'no', publish: 'manual', index: 'mid', effort: 20, priority: 2,
    note: '把行业报告、选型手册做成 PDF 传上去，标题里带品牌与行业词，搜索长尾能吃到。',
    verified: 'pending',
  },

  /* ---------------- 自媒体 / 内容平台 ---------------- */
  {
    id: 'baijiahao', name: '百家号（百度）', cat: 'media',
    register: '百度账号 + 实名 + 领域选择', cost: '免费', link: 'limited', publish: 'manual', index: 'high', effort: 12, priority: 1,
    note: '百度搜索权重最高的一档，收录最快。同一篇内容原样发也能被百度搜到。',
    verified: 'pending',
  },
  {
    id: 'toutiao', name: '头条号（今日头条）', cat: 'media',
    register: '手机号 + 实名', cost: '免费', link: 'limited', publish: 'manual', index: 'high', effort: 12, priority: 1,
    note: '推荐流量大；同时被头条搜索收录。适合把公众号内容改成「标题党一点」再发。',
    verified: 'pending',
  },
  {
    id: 'sohuhao', name: '搜狐号', cat: 'media',
    register: '手机号注册，部分领域需资质', cost: '免费', link: 'limited', publish: 'manual', index: 'high', effort: 10, priority: 1,
    note: '搜狐新闻源在百度收录不错，是性价比很高的一档。',
    verified: 'pending',
  },
  {
    id: 'neteasehao', name: '网易号', cat: 'media',
    register: '手机号注册', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 10, priority: 2,
    note: '同上，收录一般但成本低。',
    verified: 'pending',
  },
  {
    id: 'qq-kai', name: '企鹅号（腾讯内容开放平台）', cat: 'media',
    register: 'QQ/微信登录 + 实名', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 10, priority: 2,
    note: '分发到腾讯新闻、天天快报等；与公众号内容互通性一般。',
    verified: 'pending',
  },
  {
    id: 'uc-dayu', name: '大鱼号（UC / 优酷）', cat: 'media',
    register: '手机号注册', cost: '免费', link: 'limited', publish: 'manual', index: 'low', effort: 10, priority: 3,
    note: '量在下滑，优先级低。',
    verified: 'pending',
  },
  {
    id: 'ifeng', name: '凤凰号 / 大风号', cat: 'news',
    register: '手机号注册，部分需邀请', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 12, priority: 3,
    note: '审核偏严，财经/产业内容较友好。',
    verified: 'pending',
  },
  {
    id: 'sina-kandian', name: '新浪看点 / 新浪号', cat: 'news',
    register: '微博账号 / 新浪账号', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 12, priority: 2,
    note: '与微博可联动。',
    verified: 'pending',
  },
  {
    id: 'qichacha-360', name: '快传号（360）', cat: 'news',
    register: '360 账号', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 12, priority: 3,
    note: '360 搜索生态，B 端搜索仍有一定量。',
    verified: 'pending',
  },
  {
    id: 'weibo', name: '微博（企业号 / 超话）', cat: 'media',
    register: '手机号；企业认证需营业执照', cost: '免费+付费', link: 'limited', publish: 'auto', index: 'mid', effort: 8, priority: 2,
    note: '适合做话题与短资讯，长文不适合。',
    verified: 'pending',
  },
  {
    id: 'xiaohongshu', name: '小红书（企业号 / 笔记）', cat: 'media',
    register: '手机号；企业号需认证费', cost: '免费+付费', link: 'no', publish: 'manual', index: 'mid', effort: 15, priority: 2,
    note: 'B 端客户也在用；但行业属性弱，把「招投标信息」讲成人话更好发。',
    verified: 'pending',
  },
  {
    id: 'douyin', name: '抖音（企业号）', cat: 'media',
    register: '手机号 + 企业认证（600 元/年）', cost: '付费', link: 'no', publish: 'manual', index: 'mid', effort: 30, priority: 3,
    note: '需要视频产能；我们有视频号合成能力，可复用素材。',
    verified: 'pending',
  },
  {
    id: 'shipinhao', name: '视频号', cat: 'media',
    register: '绑定公众号/微信号', cost: '免费', link: 'limited', publish: 'manual', index: 'mid', effort: 30, priority: 2,
    note: '微信生态内闭环，适合把公众号文章转成短视频。',
    verified: 'pending',
  },
  {
    id: 'bilibili', name: 'B 站专栏 / 视频', cat: 'media',
    register: '手机号；专栏需转正', cost: '免费', link: 'limited', publish: 'manual', index: 'low', effort: 40, priority: 3,
    note: '受众偏年轻，产业内容转化弱。',
    verified: 'pending',
  },
  {
    id: 'jianshu', name: '简书', cat: 'media',
    register: '手机号注册', cost: '免费', link: 'limited', publish: 'manual', index: 'low', effort: 12, priority: 3,
    note: '收录一般，作为备份阵地。',
    verified: 'pending',
  },
  {
    id: 'douban', name: '豆瓣（日记 / 小组）', cat: 'community',
    register: '手机号注册', cost: '免费', link: 'yes', publish: 'manual', index: 'low', effort: 12, priority: 3,
    note: '收录不错但人群不对口。',
    verified: 'pending',
  },

  /* ---------------- 行业垂直 / B2B ---------------- */
  {
    id: 'bid-public', name: '中国招标投标公共服务平台（全国电子招标）', cat: 'official',
    register: '企业实名注册（免费）', cost: '免费', link: 'no', publish: 'manual', index: 'high', effort: 40, priority: 1,
    note: '国家平台，权威性最高。发布的是「招标公告/中标公示」类信息，不是软文。',
    verified: 'pending',
  },
  {
    id: 'ccgp', name: '中国政府采购网（及各省分网）', cat: 'official',
    register: '采购人/代理机构权限', cost: '免费', link: 'no', publish: 'manual', index: 'high', effort: 30, priority: 1,
    note: '政府采购公告的官方出口，AI 引「政府采购信息」时优先看这里。',
    verified: 'pending',
  },
  {
    id: 'ggzy-local', name: '各省市公共资源交易中心（含区县小额平台）', cat: 'official',
    register: '多为公开浏览，发布需交易主体', cost: '免费', link: 'no', publish: 'manual', index: 'high', effort: 20, priority: 1,
    note: '我们的数据源就在这里（富阳、浙江等地）。反向分发时只能作为「信息来源」引用。',
    verified: 'verified', verifiedAt: '2026-12-20',
  },
  {
    id: 'chinabidding', name: '中国采购与招标网 / 必联网 / 千里马招标网', cat: 'vertical',
    register: '多为会员制', cost: '付费', link: 'limited', publish: 'manual', index: 'mid', effort: 20, priority: 3,
    note: '商业招标网站，发自己的项目信息通常要会员费。**先谈合作价再决定**，别默认要买。',
    verified: 'pending',
  },
  {
    id: '1688', name: '1688（生意经 / 商机） / 慧聪网 / 中国供应商', cat: 'vertical',
    register: '企业认证 + 会员', cost: '免费+付费', link: 'limited', publish: 'manual', index: 'mid', effort: 25, priority: 3,
    note: '供需类信息适合放这里，但平台本身抽成/会员费不一。',
    verified: 'pending',
  },
  {
    id: 'huanjing', name: '北极星电力网 / 中国环保在线 / 化工 707 等行业站', cat: 'vertical',
    register: '投稿邮箱 / 通讯员账号', cost: '免费+付费', link: 'limited', publish: 'manual', index: 'high', effort: 20, priority: 2,
    note: '行业媒体投稿：给编辑发 PDF 或链接，署名「通讯员」。收录好、可信度高，**值得逐个谈**。',
    verified: 'pending',
  },

  /* ---------------- 付费发稿 / 新闻源 ---------------- */
  {
    id: 'pr-newswire', name: '美通社 / 商业新闻源（如中新网、中国网、环球网投稿）', cat: 'paid',
    register: '企业主体 + 稿件审核', cost: '付费', link: 'limited', publish: 'manual', index: 'high', effort: 40, priority: 3,
    note: '一篇几百到几千元，收录稳定、可被 AI 引用。**只在有真实新闻点时用**，硬广会被拒。',
    verified: 'pending',
  },
  {
    id: 'softad', name: '软文发稿平台（媒介盒子 / 软文街 等）', cat: 'paid',
    register: '充值即发', cost: '付费', link: 'limited', publish: 'auto', index: 'low', effort: 10, priority: 3,
    note: '⚠️ 风险：多数是垃圾站群，收录不稳定，甚至被判作弊。要用只选「网站质量可查、能核对收录」的。',
    verified: 'pending',
  },
];

/** 页面与脚本共用的小工具 */
export const LINK_LABEL = { yes: '可放链接', no: '不能放', limited: '受限/间接', unknown: '未知' };
export const INDEX_LABEL = { high: '高（易被 AI 引用）', mid: '中', low: '低' };
export const PUBLISH_LABEL = { api: 'API 自动', auto: '半自动', manual: '人工' };

export function channelsByCat() {
  const out = {};
  for (const c of GEO_CHANNELS) {
    if (!out[c.cat]) out[c.cat] = [];
    out[c.cat].push(c);
  }
  return out;
}

export function channelStats() {
  const total = GEO_CHANNELS.length;
  const verified = GEO_CHANNELS.filter((c) => c.verified === 'verified').length;
  const auto = GEO_CHANNELS.filter((c) => c.publish === 'api').length;
  const free = GEO_CHANNELS.filter((c) => c.cost === '免费').length;
  return { total, verified, pending: total - verified, auto, free };
}

export default { CHANNEL_CATS, GEO_CHANNELS, channelsByCat, channelStats, LINK_LABEL, INDEX_LABEL, PUBLISH_LABEL };
