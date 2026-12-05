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

const BASE = process.argv[2] || 'https://xiaoyulaile.online';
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

/* ---------- 拿真实数据 ---------- */
const res = await fetch(`${BASE}/api/geo/meta`);
if (!res.ok) {
  console.error(`拉取 ${BASE}/api/geo/meta 失败：HTTP ${res.status}`);
  process.exit(1);
}
const payload = (await res.json()).data;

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
  ['登录区块', 'geo-login'],
  ['登录按钮', 'geo-login-btn'],
  ['登录地址', 'huiyouhua.com/login.html'],
  ['演示账户公司', '杭州博引科技有限公司'],
  ['演示账户密码', '369369'],
  ['媒体矩阵', 'geo-media'],
  ['四大能力', 'geo-core'],
  ['报价单区块', 'geo-quote'],
  ['报价单表头', '<th>服务项</th>'],
  ['电商版价格', '9,800'],
  ['基础包价格', '12,800'],
  ['标准包价格', '28,800'],
  ['交付标准列', '品牌推荐率 ≥50%'],
  ['单独计费项', 'geo-quote-extra'],
  ['报价说明', 'geo-quote-terms'],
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
