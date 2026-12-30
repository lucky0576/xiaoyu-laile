/**
 * 小鱼来了 — 运行时配置
 *
 * 所有配置都可以通过环境变量或项目根目录的 .env 文件覆盖。
 * 没有任何必填项：不配置 AI / 微信 / 邮件时，平台会自动使用内置的
 * 本地规则引擎与演示模式，保证开箱即跑。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ------------------------------------------------------------------ */
/* .env 加载（零依赖）                                                  */
/* ------------------------------------------------------------------ */
function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  let raw = '';
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const eq = s.indexOf('=');
    if (eq < 1) continue;
    const key = s.slice(0, eq).trim();
    let val = s.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadDotEnv();

const env = (k, d = '') => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);
const num = (k, d) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) ? v : d;
};
const bool = (k, d = false) => {
  const v = process.env[k];
  if (v === undefined || v === '') return d;
  return /^(1|true|yes|on)$/i.test(v);
};

/* ------------------------------------------------------------------ */
/* 密钥：首次启动自动生成并落盘，避免每次重启导致登录态失效              */
/* ------------------------------------------------------------------ */
const SECRET_FILE = path.join(ROOT, 'data', '.secret');
function persistentSecret() {
  const fromEnv = env('SESSION_SECRET');
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (s.length >= 32) return s;
    }
  } catch {
    /* ignore */
  }
  const s = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
  } catch {
    /* ignore */
  }
  return s;
}

export const DATA_DIR = path.resolve(ROOT, env('DATA_DIR', 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const TMP_DIR = path.join(DATA_DIR, 'tmp');
export const PUBLIC_DIR = path.join(ROOT, 'public');

/*
 * 高德地图 Web 服务 Key（地理编码 + 静态地图）。
 * 空字符串时自动退回 OpenStreetMap，功能不会挂。
 */
export const AMAP_KEY = env('AMAP_KEY', '');

for (const d of [DATA_DIR, UPLOAD_DIR, TMP_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

export const config = {
  appName: env('APP_NAME', '小鱼来了'),

  /*
   * ICP 备案号。
   * 展示位置：首页页脚、关于页、备案页。链接统一指向工信部备案管理系统。
   */
  icpNumber: env('ICP_NUMBER', '浙ICP备2026106644号-1 · 浙ICP备2026116570号'),

  appSlogan: env('APP_SLOGAN', '小鱼来了 · AI 驱动的产业互联网 B2B B2G平台｜让每一条好项目，都被对的人看见'),

  /*
   * ICP 备案进度提示：会出现在「转发分享的文案」和「微信转发卡片描述」里。
   *
   * 注意这里不能直接用 env()：env() 把空字符串当成「没配置」并回退到默认值，
   * 那样 ICP_NOTICE= 就关不掉提示了。这里区分三种状态：
   *   .env 里没有这一项        -> 用默认文案（默认是显示）
   *   ICP_NOTICE=              -> 空，表示关掉
   *   ICP_NOTICE=off / 0 / false / none -> 也当关掉（手滑写成这些词也能关）
   *   ICP_NOTICE=别的文案      -> 用这条文案
   */
  icpNotice: (() => {
    const raw = process.env.ICP_NOTICE;
    // 备案已于 2026-12-01 下证，默认不显示提示（要临时提示时用 ICP_NOTICE 覆盖）
    if (raw === undefined) return '';
    const t = String(raw).trim();
    if (!t || ['off', '0', 'false', 'none', 'no'].includes(t.toLowerCase())) return '';
    return t;
  })(),

  host: env('HOST', '0.0.0.0'),
  port: num('PORT', 8787),
  /** 对外可访问的根地址，用于生成分享链接与二维码。留空则用请求头推断。 */
  publicBaseUrl: env('PUBLIC_BASE_URL', '').replace(/\/+$/, ''),
  /**
   * 站点主域名（不带协议、不带结尾斜杠）。
   *
   * 换域名时**只改这一个**，或者用 SITE_DOMAIN 环境变量覆盖：
   *   备案期间跑旧域名：SITE_DOMAIN=xiaoyulaile.online
   *   切到新域名后：     SITE_DOMAIN=www.xiaoyulaile.icu
   * 生成二维码 / 分享链接 / 封面水印 / 公众号落款都读它。
   */
  siteDomain: env('SITE_DOMAIN', 'www.xiaoyulaile.icu').replace(/^https?:\/\//, '').replace(/\/+$/, ''),


  sessionSecret: persistentSecret(),
  // 登录态自动保存 48 小时（2 天）；「记住登录」不再延长到 365 天
  sessionDays: num('SESSION_DAYS', 2),

  /* ---------------------------------------------------------------- */
  /* 视觉理解：智谱 GLM-4V-Flash（完全免费）                              */
  /*   用于短视频抽帧识别画面内容                                        */
  /* ---------------------------------------------------------------- */
  /*
   * 浏览器渲染服务（可选）。
   *
   * 有些页面是纯前端渲染的：服务端直接 fetch 只能拿到空壳 HTML，
   * 正文要等 JS 跑完才出现。这类页面靠正则和文本抽取永远抓不到。
   *
   * 这里接一个独立的渲染服务（headless Chromium），
   * 服务端抓取失败且判定为 SPA 时回退调用它。
   * 未配置 RENDER_SERVICE_URL 时该回退自动关闭，行为与以前完全一致。
   */
  render: {
    serviceUrl: env('RENDER_SERVICE_URL', '').replace(/\/+$/, ''),
    token: env('RENDER_TOKEN', ''),
    timeoutMs: num('RENDER_TIMEOUT_MS', 45000),
  },

  vision: {
    baseUrl: env('VISION_BASE_URL', 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, ''),
    apiKey: env('ZHIPU_API_KEY', ''),
    model: env('VISION_MODEL', 'Qwen/Qwen3-VL-30B-A3B-Instruct'),
    timeoutMs: num('VISION_TIMEOUT_MS', 60000),
    // 主模型过载（503）或限流（429）时依次降级尝试
    fallbackModels: env(
      'VISION_FALLBACK_MODELS',
      'Qwen/Qwen3-VL-30B-A3B-Instruct,Qwen/Qwen3-VL-32B-Instruct',
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },

  /* ---------------------------------------------------------------- */
  /* 语音转写：硅基流动 SenseVoiceSmall                                  */
  /*   用于短视频/直播音频转文字                                         */
  /* ---------------------------------------------------------------- */
  asr: {
    baseUrl: env('ASR_BASE_URL', 'https://api.siliconflow.cn/v1').replace(/\/+$/, ''),
    apiKey: env('SILICONFLOW_API_KEY', ''),
    model: env('ASR_MODEL', 'FunAudioLLM/SenseVoiceSmall'),
    timeoutMs: num('ASR_TIMEOUT_MS', 90000),
  },

  /** 上传限制 */
  maxUploadBytes: num('MAX_UPLOAD_BYTES', 512 * 1024 * 1024), // 512MB，支持视频
  maxJsonBytes: num('MAX_JSON_BYTES', 8 * 1024 * 1024),

  /* ---------------------------------------------------------------- */
  /* AI：任何 OpenAI 兼容接口都能用（DeepSeek / 通义 / Moonshot / GPT） */
  /* ---------------------------------------------------------------- */
  ai: {
    baseUrl: env('AI_BASE_URL', 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
    apiKey: env('AI_API_KEY', ''),
    model: env('AI_MODEL', 'deepseek-chat'),
    timeoutMs: num('AI_TIMEOUT_MS', 60000),
    /** 关闭后强制使用内置本地规则引擎 */
    enabled: bool('AI_ENABLED', true),
  },
 
  /* ---------------------------------------------------------------- */
  /* 融资收款账户（敏感，只放 .env，不进仓库）                            */
  /* ---------------------------------------------------------------- */
  invest: {
    bankName: env('INVEST_BANK_NAME', ''),
    bankCard: env('INVEST_BANK_CARD', ''),
    bankBranch: env('INVEST_BANK_BRANCH', ''),
  },

  /* ---------------------------------------------------------------- */
  /* 抖音开放平台（账号绑定）                                            */
  /*   未配置时按「抖音号」手工绑定，配置后走 OAuth 授权。                 */
  /* ---------------------------------------------------------------- */
  douyin: {
    clientKey: env('DOUYIN_CLIENT_KEY', ''),
    clientSecret: env('DOUYIN_CLIENT_SECRET', ''),
    redirectUri: env('DOUYIN_REDIRECT_URI', ''),
    /** 允许在未配置抖音应用时使用一键演示登录（与微信一致） */
    demoMode: bool('DOUYIN_DEMO_MODE', true),
  },

  /* ---------------------------------------------------------------- */
  /* 联网检索：为项目补充同类案例                                        */
  /*   未配置时不会去网上搜，而是回退到内置行业基准，                       */
  /*   界面上会如实标注来源，绝不把内置数据说成"实时检索结果"。             */
  /* ---------------------------------------------------------------- */
  search: {
    /** serper | bocha | bing，留空表示不启用实时检索 */
    provider: env('SEARCH_PROVIDER', '').toLowerCase(),
    apiKey: env('SEARCH_API_KEY', ''),
    timeoutMs: num('SEARCH_TIMEOUT_MS', 12000),
  },

  /* ---------------------------------------------------------------- */
  /* 微信：公众号（网页授权 + JS-SDK 分享）与开放平台（扫码/APP 登录）  */
  /* ---------------------------------------------------------------- */
  wechat: {
    /*
     * 双号矩阵：
     *   服务号（WECHAT_APP_ID）—— 做功能：网页授权登录、自定义分享、场景对接
     *   订阅号（WECHAT_SUB_APP_ID）—— 做内容：每天 1 次群发 × 8 篇
     *
     * 为什么分开：服务号群发每自然月只有 4 次，撑不起「每天发内容」；
     * 订阅号每天 1 次正好补上。两者各有一个 AppID，互不干扰。
     */
    appId: env('WECHAT_APP_ID', ''),
    appSecret: env('WECHAT_APP_SECRET', ''),
    /** 订阅号：用于每日内容分发（每天 1 次群发） */
    subAppId: env('WECHAT_SUB_APP_ID', ''),
    subAppSecret: env('WECHAT_SUB_APP_SECRET', ''),
    subToken: env('WECHAT_SUB_TOKEN', ''),
    /** 开放平台网站应用，用于 PC 扫码登录 */
    openAppId: env('WECHAT_OPEN_APP_ID', ''),
    openAppSecret: env('WECHAT_OPEN_APP_SECRET', ''),
    token: env('WECHAT_TOKEN', ''),
    /** 允许在未配置微信时使用一键演示登录 */
    demoMode: bool('WECHAT_DEMO_MODE', true),
  },

  /* ---------------------------------------------------------------- */
  /* 邮件登录 / 通知                                                    */
  /* ---------------------------------------------------------------- */
  smtp: {
    host: env('SMTP_HOST', ''),
    port: num('SMTP_PORT', 465),
    secure: bool('SMTP_SECURE', true),
    user: env('SMTP_USER', ''),
    pass: env('SMTP_PASS', ''),
    from: env('SMTP_FROM', ''),
  },

  /** 短信：未配置真实网关时，验证码写入控制台并（仅演示模式）随响应返回 */
  sms: {
    provider: env('SMS_PROVIDER', 'demo'),
    demoReturnCode: bool('SMS_DEMO_RETURN_CODE', true),
  },

  payments: {
    provider: env('PAYMENT_PROVIDER', 'offline'),
    /** 居间费/报名费的平台服务费率 */
    platformFeeRate: num('PLATFORM_FEE_RATE', 0.03),
  },

  /** 线上会议：默认为内置的 WebRTC 房间；可换成第三方 SDK 的入会模板 */
  meeting: {
    provider: env('MEETING_PROVIDER', 'builtin'),
    externalUrlTemplate: env('MEETING_URL_TEMPLATE', ''),
  },
};

/** 是否已经接入真实 AI */
export const aiConfigured = () => Boolean(config.ai.apiKey && config.ai.enabled);
export const wechatConfigured = () =>
  Boolean(config.wechat.appId && config.wechat.appSecret);

export default config;

/**
 * 资讯合规模式（ICP 备案期间用）。
 *   true   对外只给「标题 + 摘要 + 原文链接」，不下发正文全文；
 *          管理员仍然能看全文（运营需要）。
 *   false  恢复全文展示。
 * 用环境变量 NEWS_BRIEF=0 可以关掉，不必改代码。
 */
// 备案已完成，默认展示全文；如需临时收紧，把 NEWS_BRIEF 设为 1
export const NEWS_BRIEF = String(process.env.NEWS_BRIEF ?? '0') !== '0';
