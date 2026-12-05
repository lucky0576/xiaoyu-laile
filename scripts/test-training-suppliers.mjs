/**
 * AI 培训 / 大厂供应商入库 渲染烟测
 *
 * 沙箱里无头浏览器起不来，但模板拼接错误必须上线前抓出来。
 * 做法同 test-geo-render.mjs：复制视图到临时目录、桩掉依赖、喂真实数据、断言。
 *
 * 用法：
 *   node scripts/test-training-suppliers.mjs --local
 *   node scripts/test-training-suppliers.mjs http://127.0.0.1:8787
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const BASE = process.argv.find((a) => a.startsWith('http')) || 'https://xiaoyulaile.online';
/*
 * 管理端接口要登录态。想验 importDoc/字段说明就传 token：
 *   XYLL_TEST_TOKEN=xxx node scripts/test-training-suppliers.mjs http://127.0.0.1:8787
 * 没传时不打管理端接口，相关断言自动标记为「跳过」。
 */
const TOKEN = process.env.XYLL_TEST_TOKEN || '';
const LOCAL = process.argv.includes('--local');
const ROOT = process.cwd();
const TMP = await fsp.mkdtemp(path.join(os.tmpdir(), 'tr-sp-'));

let fail = 0;
const check = (label, html, needle, want = true) => {
  const has = String(html).includes(needle);
  const pass = want ? has : !has;
  if (!pass) fail++;
  console.log(`  ${pass ? '✅' : '❌'} ${label}${pass ? '' : `（${want ? '缺少' : '仍存在'} ${needle.slice(0, 40)}）`}`);
};

/* ---------- 桩 ---------- */
await fsp.writeFile(path.join(TMP, 'package.json'), '{"type":"module"}', 'utf8');
await fsp.writeFile(path.join(TMP, 'api.js'), 'export const service = {};\n', 'utf8');
await fsp.writeFile(
  path.join(TMP, 'ui.js'),
  'export function esc(s){return s==null?"":String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}\n'
    + 'export function toast(){}\nexport function openSheet(){}\nexport function confirmDialog(){return Promise.resolve(true);}\nexport function copyText(){return Promise.resolve(true);}\n'
    + 'export default {esc,toast,openSheet,confirmDialog,copyText};\n',
  'utf8',
);

/* ---------- 拉数据 ---------- */
async function callApi(pathname) {
  if (LOCAL) {
    // 本地模式直接读仓库数据
    if (pathname === '/api/training/meta') {
      const g = await import('file://' + path.join(ROOT, 'src/data/training.js').replace(/\\/g, '/'));
      return {
        meta: g.TRAINING_META,
        stats: g.TRAINING_STATS,
        tracks: g.TRAINING_TRACKS,
        jobs: g.TRAINING_JOBS,
        teachers: g.TRAINING_TEACHERS,
        facts: g.TRAINING_FACTS,
        flow: g.TRAINING_FLOW,
        faq: g.TRAINING_FAQ,
        perks: g.TRAINING_PERKS,
        intents: g.TRAINING_INTENTS,
      };
    }
    if (pathname === '/api/suppliers/meta') {
      const g = await import('file://' + path.join(ROOT, 'src/data/suppliers.js').replace(/\\/g, '/'));
      return {
        meta: g.SUPPLIER_META,
        categories: g.SUPPLIER_CATEGORIES,
        difficulty: g.SUPPLIER_DIFFICULTY,
        flow: g.SUPPLIER_FLOW,
        materials: g.SUPPLIER_MATERIALS,
        thresholds: g.SUPPLIER_THRESHOLDS,
        pitfalls: g.SUPPLIER_PITFALLS,
        total: 0,
      };
    }
    if (pathname.startsWith('/api/suppliers')) {
      return { items: [], total: 0, page: 1, pageSize: 60, pages: 1, byCategory: {} };
    }
    if (pathname === '/api/admin/suppliers') {
      const g = await import('file://' + path.join(ROOT, 'src/data/suppliers.js').replace(/\\/g, '/'));
      return {
        items: [],
        total: 0,
        categories: g.SUPPLIER_CATEGORIES,
        difficulty: g.SUPPLIER_DIFFICULTY,
        importDoc: g.SUPPLIER_IMPORT_DOC,
      };
    }
    throw new Error('未知路径 ' + pathname);
  }
  const headers = TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {};
  const r = await fetch(BASE + pathname, { headers });
  if (!r.ok) throw new Error(`${pathname} → HTTP ${r.status}`);
  return (await r.json()).data;
}

console.log(`  数据源：${LOCAL ? '本地 src/data/*.js' : BASE}\n`);

/* ---------- ① 培训页 ---------- */
{
  let src = await fsp.readFile(path.join(ROOT, 'public/static/views-training.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-training.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.trainingMeta = async () => ({ data: await callApi('/api/training/meta') });

  const mod = await import('file://' + path.join(TMP, 'views-training.js').replace(/\\/g, '/'));
  const out = await mod.renderTraining({ state: {}, nav() {} }, {});
  const html = out.content;

  console.log(`① AI 培训页  HTML ${html.length}`);
  check('标题', html, '学 AI');
  check('授权招生标识', html, '中甲AI');
  check('代理商身份说明', html, '授权招生合作方');
  check('统计', html, 'tr-stat');
  check('AIGC 班型与价格', html, '21,800');
  check('旗舰班价格', html, '29,800');
  check('大模型班型', html, 'AI 大模型应用研发班');
  check('就业区间', html, '10,500 — 19,800');
  check('师资卡', html, 'tr-teacher');
  check('办学信息', html, 'tr-fact');
  check('报名流程', html, 'tr-flow');
  check('额外权益', html, 'tr-perk');
  check('FAQ', html, 'tr-faq');
  check('报名表单', html, 't-submit');
  check('不承诺包就业声明', html, '包就业');
  check('无 undefined', html, 'undefined', false);
  check('无 [object Object]', html, '[object Object]', false);
  console.log();
}

/* ---------- ② 入库列表页 ---------- */
{
  let src = await fsp.readFile(path.join(ROOT, 'public/static/views-suppliers.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-suppliers.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.supplierMeta = async () => ({ data: await callApi('/api/suppliers/meta') });
  apiStub.service.supplierList = async () => ({ data: await callApi('/api/suppliers?pageSize=60') });

  const mod = await import('file://' + path.join(TMP, 'views-suppliers.js').replace(/\\/g, '/'));
  const out = await mod.renderSuppliers({ state: {}, nav() {} }, {});
  const html = out.content;

  console.log(`② 大厂入库页  HTML ${html.length}`);
  check('标题', html, '大厂供应商入库');
  check('副标题', html, '先看清门槛和入口');
  check('统计区', html, 'sp-stat');
  check('通用五步', html, 'sp-flow');
  check('五步第一步', html, '找对入口');
  check('分类筛选', html, 'sp-chip');
  check('空态或列表', html, 'sp-empty');
  check('常备材料', html, 'sp-material');
  check('材料-营业执照', html, '营业执照');
  check('门槛', html, 'sp-threshold');
  check('易错点', html, 'sp-pitfall');
  check('易错点-业绩', html, '业绩材料不成组');
  check('免责声明', html, '以对应企业官方最新公告为准');
  check('无 undefined', html, 'undefined', false);
  check('无 [object Object]', html, '[object Object]', false);
  console.log();
}

/* ---------- ③ 管理页 ---------- */
{
  let src = await fsp.readFile(path.join(ROOT, 'public/static/views-admin-suppliers.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-admin-suppliers.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.adminSupplierList = async () => ({ data: await callApi('/api/admin/suppliers') });
  const canAdmin = LOCAL || Boolean(TOKEN);

  const mod = await import('file://' + path.join(TMP, 'views-admin-suppliers.js').replace(/\\/g, '/'));
  const out = await mod.renderAdminSuppliers({ state: { user: { isAdmin: true } }, nav() {} });
  const html = out.content;

  console.log(`③ 入库管理页  HTML ${html.length}`);
  check('标题', html, '大厂供应商入库 · 管理');
  check('三个 tab', html, 'spa-tab');
  check('批量导入面板', html, 'spa-textarea');
  if (canAdmin) check('字段说明', html, 'spa-field-row');
  else console.log('  ⏭  字段说明（未提供 XYLL_TEST_TOKEN，跳过管理端校验）');
  check('TSV 示例', html, 'spa-tsv');
  check('JSON 示例', html, 'spa-json');
  check('单条表单', html, 'f-company');
  check('分类下拉', html, 'f-category');
  if (canAdmin) check('同名覆盖说明', html, '同名会覆盖');
  else console.log('  ⏭  同名覆盖说明（同上，跳过）');
  check('无 undefined', html, 'undefined', false);
  check('无 [object Object]', html, '[object Object]', false);
  console.log();
}

/* ---------- ④ 非管理员拦截 ---------- */
{
  const mod = await import('file://' + path.join(TMP, 'views-admin-suppliers.js').replace(/\\/g, '/'));
  const out = await mod.renderAdminSuppliers({ state: { user: null }, nav() {} });
  console.log('④ 权限拦截');
  check('非管理员看不到表单', out.content, 'f-company', false);
  check('提示需要权限', out.content, '管理员');
  console.log();
}

await fsp.rm(TMP, { recursive: true, force: true });

if (fail) {
  console.log(`❌ ${fail} 项未通过`);
  process.exit(1);
}
console.log('✅ 全部通过');
