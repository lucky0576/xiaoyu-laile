/**
 * 看一下大厂入库页「通用五步」实际渲染成什么结构
 *
 * 专门验证：圆形数量 = 5、箭头数量 = 4、箭头不会跑到第一步前面。
 *
 * 用法：node scripts/check-steps-render.mjs
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.cwd();
const TMP = await fsp.mkdtemp(path.join(os.tmpdir(), 'flow-'));

await fsp.writeFile(path.join(TMP, 'package.json'), '{"type":"module"}', 'utf8');
await fsp.writeFile(path.join(TMP, 'api.js'), 'export const service = {};\n', 'utf8');
await fsp.writeFile(
  path.join(TMP, 'ui.js'),
  'export function esc(s){return s==null?"":String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}\n'
    + 'export function toast(){}\nexport function openSheet(){}\n'
    + 'export function confirmDialog(){return Promise.resolve(true);}\n'
    + 'export function promptDialog(){return Promise.resolve("");}\n'
    + 'export default {esc,toast,openSheet,confirmDialog,promptDialog};\n',
  'utf8',
);

const src = await fsp.readFile(path.join(ROOT, 'public/static/views-suppliers.js'), 'utf8');
await fsp.writeFile(path.join(TMP, 'views-suppliers.js'), src, 'utf8');

const g = await import('file://' + path.join(ROOT, 'src/data/suppliers.js').replace(/\\/g, '/'));
const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));

apiStub.service.supplierMeta = async () => ({
  data: {
    meta: g.SUPPLIER_META,
    categories: g.SUPPLIER_CATEGORIES,
    kinds: g.SUPPLIER_KINDS,
    difficulty: g.SUPPLIER_DIFFICULTY,
    flow: g.SUPPLIER_FLOW,
    materials: g.SUPPLIER_MATERIALS,
    thresholds: g.SUPPLIER_THRESHOLDS,
    pitfalls: g.SUPPLIER_PITFALLS,
    total: 0,
  },
});
apiStub.service.supplierList = async () => ({
  data: { items: [], total: 0, byCategory: {}, byKind: {} },
});

const mod = await import('file://' + path.join(TMP, 'views-suppliers.js').replace(/\\/g, '/'));
const out = await mod.renderSuppliers({ state: {}, nav() {} }, {});
const html = out.content;

/* 只截五步那一段 */
const start = html.indexOf('<div class="sp-steps">');
const end = html.indexOf('<!--', start) > 0 ? html.indexOf('<!--', start) : html.length;
const seg = html.slice(start, end);

const tokens = [
  ...seg.matchAll(/sp-steps-arrow|sp-step-badge">(\d+)<|sp-step-ico">([^<]*)<|sp-step-t">([^<]*)</g),
];

console.log('  五步渲染顺序：\n');
let circles = 0;
let arrows = 0;
let firstIsArrow = false;
let idx = 0;

for (const m of tokens) {
  if (m[0] === 'sp-steps-arrow') {
    arrows += 1;
    if (idx === 0) firstIsArrow = true;
    console.log('     → 箭头');
    idx += 1;
  } else if (m[1]) {
    circles += 1;
    console.log(`     ◯ ${m[1]}`);
    idx += 1;
  } else if (m[2]) {
    console.log(`       图标 ${m[2]}`);
  } else if (m[3]) {
    console.log(`       ${m[3]}`);
  }
}

console.log(`\n  圆形 ${circles} 个（应为 5）`);
console.log(`  箭头 ${arrows} 个（应为 4）`);
console.log(`  第一个元素是箭头：${firstIsArrow ? '❌ 是（不对）' : '✅ 否（正确）'}`);
console.log(`  页面标题：${g.SUPPLIER_META.title}`);
console.log(`  已移除区块 sp-materials：${html.includes('sp-materials') ? '❌ 仍存在' : '✅ 已移除'}`);
console.log(`  已移除区块 sp-thresholds：${html.includes('sp-thresholds') ? '❌ 仍存在' : '✅ 已移除'}`);

const ok = circles === 5 && arrows === 4 && !firstIsArrow
  && !html.includes('sp-materials') && !html.includes('sp-thresholds');

await fsp.rm(TMP, { recursive: true, force: true });

if (!ok) {
  console.log('\n❌ 结构不符合预期');
  process.exit(1);
}
console.log('\n✅ 结构正确');
