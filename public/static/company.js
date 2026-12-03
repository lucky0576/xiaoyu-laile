/**
 * 公司主体信息（单一信息源）
 *
 * 来源：营业执照（2026-11-23 核发，杭州高新技术产业开发区（滨江）市场监督管理局）
 *
 * 为什么单独放一个文件：
 *   统一社会信用代码、注册地址、法定代表人这些信息会同时出现在
 *   关于页、隐私政策、用户协议、备案页、发票/合同模板里。
 *   以前这些是散在各处手写的字符串，改一次要翻遍全站，还容易漏。
 *   现在全部从这里取，营业执照更新只改这一个文件。
 *
 * 注意：这里只放「对外公开」的工商登记信息。
 *   营业执照图片、身份证、公章等高敏材料不要放进仓库。
 */

export const COMPANY = {
  /** 工商登记全称 */
  name: '杭州硕鱼科技有限公司',
  /** 对外品牌名 */
  brand: '小鱼来了',
  /** 统一社会信用代码（18 位） */
  creditCode: '91330108MAKRA7183D',
  /** 企业类型 */
  type: '有限责任公司（自然人独资）',
  /** 法定代表人 */
  legalPerson: '卢云',
  /** 注册资本 */
  registeredCapital: '壹佰万元整',
  /** 成立日期 */
  establishedAt: '2026-11-23',
  /** 注册地址 */
  address: '浙江省杭州市滨江区西兴街道滨文路7号1幢24楼2402-4室',
  /** 登记机关 */
  registry: '杭州高新技术产业开发区（滨江）市场监督管理局',
  /** 经营范围（营业执照原文，长句） */
  scope:
    '软件开发；人工智能应用软件开发；人工智能基础软件开发；人工智能理论与算法软件开发；' +
    '人工智能行业应用系统集成服务；人工智能通用应用系统；软件销售；信息系统集成服务；' +
    '信息技术咨询服务；数据处理和存储支持服务；大数据服务；互联网数据服务；' +
    '数字内容制作服务（不含出版发行）；数字文化创意内容应用服务；数字文化创意软件开发；' +
    '专业设计服务；图文设计制作；广告设计、代理；广告制作；广告发布；摄像及视频制作服务；' +
    '组织文化艺术交流活动；互联网销售（除销售需要许可的商品）；' +
    '计算机软硬件及辅助设备批发；计算机软硬件及辅助设备零售；' +
    '信息咨询服务（不含许可类信息咨询服务）；企业管理咨询；市场营销策划；企业形象策划；' +
    '品牌管理；会议及展览服务；项目策划与公关服务；政府采购代理服务；创业空间服务；园区管理服务。',
  /** 对外联系方式 */
  contact: {
    /** 备案 / 商务联系人 */
    contactName: '卢云',
    phone: '13456693544',
    /** 展示用的分隔写法 */
    phonePretty: '134 5669 3544',
    email: 'service@xiaoyulaile.online',
    /** 备案专用邮箱 */
    icpEmail: 'luyun@shouyu.com',
  },
  /** 网站域名（不带协议） */
  domain: 'www.xiaoyulaile.icu',
  /** ICP 备案号（2026-12-01 下证，工信部备案管理系统可查） */
  icpNumber: '浙ICP备2026106644号-1',
  /** ICP 备案查询地址（工信部官方） */
  icpUrl: 'https://beian.miit.gov.cn/',

  /**
   * 对公收款信息（购买服务时展示）
   *
   * 留空则不展示具体账号，改为提示「请联系客服获取账户信息」。
   * 填了之后前端会自动显示。支付宝 / 微信对公支付待开通后填 enabled。
   */
  payment: {
    /** 对公银行转账（杭州银行基本存款账户，2026-11-30 开户） */
    bank: {
      enabled: true,
      bankName: '杭州银行股份有限公司杭州白马湖小微综合支行',
      accountName: '杭州硕鱼科技有限公司',
      accountNo: '3301041060010513343',
      /** 基本存款账户编号（银行核准号，对公转账可用） */
      accountCode: 'J9034228022101',
      note: '转账时请在附言注明「单位名称 + 购买版本」',
    },
    /** 对公支付宝（待开通） */
    alipay: { enabled: false, note: '对公支付宝正在申请中' },
    /** 对公微信支付（待开通） */
    wechat: { enabled: false, note: '对公微信支付正在申请中' },
  },
};

/** 一行式主体描述：杭州硕鱼科技有限公司（小鱼来了） */
/**
 * 运行时覆盖站点域名。
 *
 * company.js 是静态文件，读不到服务端 env；但服务端会把生效的
 * SITE_DOMAIN 从 /api/site 下发，app 启动时调这个方法同步过来。
 * 这样换域名只改服务端一个环境变量，前端自动跟随。
 */
export function setSiteDomain(domain) {
  const d = String(domain || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (d) COMPANY.domain = d;
}

export function companyLine() {
  return `${COMPANY.name}（${COMPANY.brand}）`;
}

/** 工商信息键值对，给「关于/备案」页直接渲染 */
export function companyRegistryRows() {
  return [
    { k: '企业名称', v: COMPANY.name },
    { k: '统一社会信用代码', v: COMPANY.creditCode },
    { k: '企业类型', v: COMPANY.type },
    { k: '法定代表人', v: COMPANY.legalPerson },
    { k: '注册资本', v: COMPANY.registeredCapital },
    { k: '成立日期', v: COMPANY.establishedAt },
    { k: '注册地址', v: COMPANY.address },
    { k: '登记机关', v: COMPANY.registry },
    { k: 'ICP 备案号', v: COMPANY.icpNumber },
  ];
}

export default COMPANY;
