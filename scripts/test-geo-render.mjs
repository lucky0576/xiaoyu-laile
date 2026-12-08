/**
 * GEO 页模板烟测（不需要浏览器）
 *
 * 沙箱里无头浏览器起不来（mojo platform_channel 拒绝访问），
 * 但模板拼接的错（变量没定义、字段名写错、条件分支塌了）必须在上线前抓出来。
 *
 * 做法：
 *   1. 把 views-geo.js 复制到临时目录
 *   2. 把 './api.js' 和 './ui.js' 换成桩模块
 *   3. 用真实 /api/geo/meta 的返回喂进去，调用 renderGeo
 *   4. 检查输出 HTML 里该有的都有、不该有的没有
 *
 * 用法：node scripts/test-geo-render.mjs [baseUrl]
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const BASE = process.argv[2] || 'https://xiaoyulaile.icu';
const ROOT = process.cwd();
const TMP = await fsp.mkdtemp(path.join(os.tmpdir(), 'geo-render-'));

/* 临时目录里没有 package.json，Node 会按 CJS 解析 .js → 补一个 type:module */
await fsp.writeFile(path.join(TMP, 'package.json'), '{"type":"module"}', 'utf8');

/* ---------- 桩：api.js ---------- */
await fsp.writeFile(
  path.join(TMP, 'api.js'),
  'export const service = {};\n',
  'utf8',
);

/* ---------- 桩：ui.js ---------- */
await fsp.writeFile(
  path.join(TMP, 'ui.js'),
  `
export function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
export function toast() {}
export function openSheet() {}
export default { esc, toast, openSheet };
`,
  'utf8',
);

/* ---------- 复制并改写视图 ---------- */
let src = await fsp.readFile(path.join(ROOT, 'public/static/views-geo.js'), 'utf8');
src = src.replace(/from '\.\/api\.js'/, "from './api.js'").replace(/from '\.\/ui\.js'/, "from './ui.js'");
await fsp.writeFile(path.join(TMP, 'views-geo.js'), src, 'utf8');

/* ---------- 拿数据：--local 用仓库里的 data/geo.js，否则打接口 ---------- */
let payload;

if (process.argv.includes('--local')) {
  /*
   * 本地模式：直接读 src/data/geo.js 拼出和路由一样的结构。
   * 这样改完代码不用先部署就能验渲染。
   */
  const g = await import('file://' + path.join(ROOT, 'src/data/geo.js').replace(/\\/g, '/'));
  payload = {
    meta: g.GEO_META,
    trend: g.GEO_TREND,
    evolution: g.SHELF_EVOLUTION,
    gaps: g.GEO_GAPS,
    capability: g.GEO_CAPABILITY,
    packages: g.GEO_PACKAGES,
    steps: g.GEO_STEPS,
    cases: g.GEO_CASES,
    principles: g.GEO_PRINCIPLES,
    risks: g.GEO_RISKS,
    methodCreate: g.GEO_METHOD_CREATE,
    methodDart: g.GEO_METHOD_DART,
    faq: g.GEO_FAQ,
    media: g.GEO_MEDIA,
    core: g.GEO_CORE,
    quote: g.GEO_QUOTE,
    shift: g.GEO_SHIFT,
    logic: g.GEO_LOGIC,
    chaos: g.GEO_CHAOS,
    choose: g.GEO_CHOOSE,
    asset: g.GEO_ASSET,
    sell: g.GEO_SELL,
  };
  console.log('  数据源：本地 src/data/geo.js');
} else {
  const res = await fetch(`${BASE}/api/geo/meta`);
  if (!res.ok) {
    console.error(`拉取 ${BASE}/api/geo/meta 失败：HTTP ${res.status}`);
    process.exit(1);
  }
  payload = (await res.json()).data;
  console.log(`  数据源：${BASE}/api/geo/meta`);
}

/* ---------- 注入数据后渲染 ---------- */
const mod = await import('file://' + path.join(TMP, 'views-geo.js').replace(/\\/g, '/'));

// renderGeo 里调用 service.geoMeta()，这里把桩对象的成员补上
const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
apiStub.service.geoMeta = async () => payload;

const root = {
  querySelector: () => null,
  querySelectorAll: () => [],
};

const out = await mod.renderGeo({ nav() {}, state: {}, refreshMe: async () => {} });
const html = out?.content || '';

console.log(`  HTML 长度: ${html.length}`);
console.log(`  title: ${out?.title}`);
console.log('');

/* ---------- 断言 ---------- */
const checks = [
  ['Hero 新标题', 'GEO 产品推广'],
  ['Hero 副标题', '让客户找你'],
  ['旧 Hero 文案已移除', '首先推荐你的品牌', false],
  /* 不再依赖第三方 GEO 工具：登录块与演示账户必须消失（2026-12-08 决策） */
  ['已移除第三方登录块', 'geo-login', false],
  ['已移除第三方工具域名', 'huiyouhua', false],
  ['已移除演示账户名', '杭州博引科技有限公司', false],
  ['已移除演示密码', '369369', false],
  ['媒体矩阵', 'geo-media'],
  ['四大能力', 'geo-core'],
  /* ---- 通案 p2~p9 ---- */
  ['大变局区块', 'geo-shift'],
  ['大变局标题', 'AI 搜索重构流量入口'],
  ['失语危机', '失语'],
  ['能抓住GEO', '能抓住 GEO 的品牌'],
  ['实现逻辑区块', 'geo-logic'],
  ['实现逻辑四步', '深度读懂品牌'],
  ['权威信源分发', '权威信源分发'],
  ['行业乱象区块', 'geo-chaos'],
  ['乱象 AI投毒', 'AI 投毒'],
  ['负面案例', 'geo-chaos-case'],
  ['怎么选区块', 'geo-choose'],
  ['选型四标准', '信源优'],
  ['资产化区块', 'geo-asset'],
  ['场景化匹配', '场景化匹配'],
  /* ---- 通案 p30 售卖政策 / 报价单 ---- */
  ['报价单区块', 'geo-quote'],
  ['报价单图片渲染', 'geo-shot'],
  ['报价单图片地址', '/static/geo-quote/tongan-p30.png'],
  ['报价单表头-词性', '<th>词性</th>'],
  ['报价单表头-效果', '<th>效果</th>'],
  ['品牌词交付标准', '保障正面及中立内容占比'],
  ['品类词保排名', '1 词条保 80% 排名前三'],
  ['关键意图', '1 关键意图 + 20 意图词条'],
  ['电商版块', 'geo-ecom'],
  ['电商版价格', '9,800'],
  ['电商版推荐率', '≥50%'],
  ['电商版出卡率', '≥80%'],
  ['电商准入四指标', '粉丝 ≥4000'],
  /* ---- 通案 p31 媒体矩阵 ---- */
  ['媒体矩阵区块', 'geo-media'],
  ['媒体矩阵图片', '/static/geo-quote/tongan-p31.png'],
  ['平台偏好', 'geo-prefs'],
  ['DeepSeek 偏好', '什么值得买'],
  ['五步流程仍在', '诊 · 品牌可见度扫描'],
  ['FAQ 仍在', 'geo-faq'],
  ['留资表单仍在', 'geo-form'],
  ['无未替换占位', 'undefined', false],
  ['无 [object Object]', '[object Object]', false],
];

let fail = 0;
for (const [label, needle, want = true] of checks) {
  const has = html.includes(needle);
  const pass = want ? has : !has;
  if (!pass) fail++;
  console.log(`  ${pass ? '✅' : '❌'} ${label}${pass ? '' : `（${want ? '缺少' : '仍存在'} ${needle}）`}`);
}

/* ---------- 首页宫格 ---------- */
console.log('');
let home = await fsp.readFile(path.join(ROOT, 'public/static/views-home.js'), 'utf8');
const gridChecks = [
  ['电商贸易', true],
  ['群聊会议', true],
  ['产品推广让客户找你', true],
  ["t: '贸易采供'", false],
  ["t: '会议'", false],
];
for (const [needle, want] of gridChecks) {
  const has = home.includes(needle);
  const pass = want ? has : !has;
  if (!pass) fail++;
  console.log(`  ${pass ? '✅' : '❌'} 首页 ${needle}${pass ? '' : `（${want ? '缺少' : '仍存在'}）`}`);
}

/* ---------- 清理 ---------- */
await fsp.rm(TMP, { recursive: true, force: true });

console.log('');
if (fail) {
  console.log(`❌ ${fail} 项未通过`);
  process.exit(1);
}
console.log('✅ 全部通过');
