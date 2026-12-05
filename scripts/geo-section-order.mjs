/**
 * 打印 GEO 页实际渲染出来的区块顺序
 *
 * 用途：确认页面结构真的按产品通案排列，而不是我以为的顺序。
 * 用法：node scripts/geo-section-order.mjs [baseUrl]
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const BASE = process.argv[2] || 'https://xiaoyulaile.online';
const ROOT = process.cwd();
const TMP = await fsp.mkdtemp(path.join(os.tmpdir(), 'geo-order-'));

await fsp.writeFile(path.join(TMP, 'package.json'), '{"type":"module"}', 'utf8');
await fsp.writeFile(path.join(TMP, 'api.js'), 'export const service = {};\n', 'utf8');
await fsp.writeFile(
  path.join(TMP, 'ui.js'),
  'export function esc(s){return s==null?"":String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}\n'
    + 'export function toast(){}\nexport function openSheet(){}\n'
    + 'export default {esc,toast,openSheet};\n',
  'utf8',
);

const src = await fsp.readFile(path.join(ROOT, 'public/static/views-geo.js'), 'utf8');
await fsp.writeFile(path.join(TMP, 'views-geo.js'), src, 'utf8');

const res = await fetch(`${BASE}/api/geo/meta`);
const payload = (await res.json()).data;

const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
apiStub.service.geoMeta = async () => payload;
const mod = await import('file://' + path.join(TMP, 'views-geo.js').replace(/\\/g, '/'));
const out = await mod.renderGeo({ nav() {}, state: {} });
const html = out.content;

const h2s = [...html.matchAll(/<h2 class="geo-sec-t">([\s\S]*?)<\/h2>/g)].map((m) =>
  m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
);

console.log(`  共 ${h2s.length} 个区块，按页面实际顺序：\n`);
h2s.forEach((t, i) => console.log(`  ${String(i + 1).padStart(2)}. ${t}`));

// 图片位置
const imgs = [...html.matchAll(/<img src="(\/static\/geo-quote\/[^"]+)"/g)].map((m) => m[1]);
console.log(`\n  通案原图 ${imgs.length} 张：`);
imgs.forEach((u) => console.log(`   · ${u}`));

console.log(`\n  HTML 总长: ${html.length}`);

await fsp.rm(TMP, { recursive: true, force: true });
