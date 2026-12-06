/**
 * AI 培训（产学融合）/ 大厂供应商入库 渲染烟测
 *
 * 沙箱里无头浏览器起不来（mojo platform_channel 拒绝访问），
 * 但模板拼接错误必须上线前抓出来。
 * 做法：复制视图到临时目录、桩掉依赖、喂真实数据、断言 HTML。
 *
 * 用法：
 *   node scripts/test-training-suppliers.mjs --local
 *   XYLL_TEST_TOKEN=<admin> node scripts/test-training-suppliers.mjs http://127.0.0.1:8787
 *
 * 管理端接口要登录态。没传 token 时相关断言标记「跳过」而不是失败。
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const BASE = process.argv.find((a) => a.startsWith('http')) || 'https://xiaoyulaile.online';
const LOCAL = process.argv.includes('--local');
const TOKEN = process.env.XYLL_TEST_TOKEN || '';
const ROOT = process.cwd();
const TMP = await fsp.mkdtemp(path.join(os.tmpdir(), 'tr-sp-'));

let fail = 0;
const check = (label, html, needle, want = true) => {
  const has = String(html).includes(needle);
  const pass = want ? has : !has;
  if (!pass) fail++;
  console.log(`  ${pass ? '✅' : '❌'} ${label}${pass ? '' : `（${want ? '缺少' : '仍存在'} ${needle.slice(0, 40)}）`}`);
};
const skip = (label) => console.log(`  ⏭  ${label}（未提供 XYLL_TEST_TOKEN）`);

/* ---------- 桩 ---------- */
await fsp.writeFile(path.join(TMP, 'package.json'), '{"type":"module"}', 'utf8');
await fsp.writeFile(path.join(TMP, 'api.js'), 'export const service = {};\n', 'utf8');
await fsp.writeFile(
  path.join(TMP, 'ui.js'),
  'export function esc(s){return s==null?"":String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}\n'
    + 'export function toast(){}\nexport function openSheet(){}\n'
    + 'export function confirmDialog(){return Promise.resolve(true);}\n'
    + 'export function promptDialog(){return Promise.resolve("");}\n'
    + 'export function copyText(){return Promise.resolve(true);}\n'
    + 'export default {esc,toast,openSheet,confirmDialog,promptDialog,copyText};\n',
  'utf8',
);

/* ---------- 数据 ---------- */
async function callApi(pathname) {
  if (LOCAL) {
    if (pathname === '/api/training/meta') {
      const g = await import('file://' + path.join(ROOT, 'src/data/training.js').replace(/\\/g, '/'));
      return {
        meta: g.TRAINING_META,
        stats: g.TRAINING_STATS,
        partnerTypes: g.PARTNER_TYPES,
        groups: g.TRAINING_GROUPS,
        coopModels: g.COOP_MODELS,
        benefits: g.PARTNER_BENEFITS,
        partnerFlow: g.PARTNER_FLOW,
        partnerFaq: g.PARTNER_FAQ,
        intentOptions: g.PARTNER_INTENT_OPTIONS,
        tracks: g.TRAINING_TRACKS,
        jobs: g.TRAINING_JOBS,
        teachers: g.TRAINING_TEACHERS,
        facts: g.TRAINING_FACTS,
        flow: g.TRAINING_FLOW,
        perks: g.TRAINING_PERKS,
        intents: g.TRAINING_INTENTS,
        faq: g.TRAINING_FAQ,
      };
    }
    if (pathname.startsWith('/api/admin/training/partners')) {
      return { items: [], total: 0, stats: { total: 0 }, statuses: ['new'] };
    }
    if (pathname.startsWith('/api/admin/training/enrollments')) {
      return { items: [], total: 0, stats: { total: 0 }, statuses: ['new'] };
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

/* ================= ① AI 培训（产学融合）================= */
{
  const src = await fsp.readFile(path.join(ROOT, 'public/static/views-training.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-training.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.trainingMeta = async () => ({ data: await callApi('/api/training/meta') });

  const mod = await import('file://' + path.join(TMP, 'views-training.js').replace(/\\/g, '/'));
  const out = await mod.renderTraining({ state: {}, nav() {} }, {});
  const html = out.content;

  console.log(`① AI 培训页（产学融合）  HTML ${html.length}`);
  check('标题定位', html, '产学融合');
  check('Hero 主张', html, '把 AI 课程搬进学校');
  check('三方主体', html, '中甲AI');
  check('三方分工区', html, 'tr-roles');
  check('我们出产业', html, '产业与项目');
  check('合作对象区', html, 'tr-ptype');
  check('合作对象含退役军人', html, '退役军人事务');
  check('定向培养区', html, 'tr-group');
  check('定向人群-退役军人', html, '🎖️');
  check('定向人群-成班引导', html, '适合成班学');
  check('高校类型', html, '高校 / 职业院校');
  check('培训机构类型', html, '培训机构');
  check('企业类型', html, '企业');
  check('合作模式区', html, 'tr-model');
  check('共建产业学院', html, '共建产业学院');
  check('订单班', html, '订单班 / 定向培养');
  check('师资培训', html, '师资培训 / 双师型');
  check('三方各得什么', html, 'tr-benefit');
  check('课程底座价格', html, '21,800');
  check('旗舰班价格', html, '29,800');
  check('合作流程 5 步', html, 'tr-flow-5');
  check('合作 FAQ', html, '分账怎么算');
  check('机构合作表单', html, 'p-submit');
  check('机构名字段', html, 'p-org');
  check('学员入口保留', html, 't-submit');
  check('不承诺包就业', html, '包就业');
  check('无 undefined', html, 'undefined', false);
  check('无 [object Object]', html, '[object Object]', false);
  console.log();
}

/* ================= ② 培训管理端 ================= */
{
  const src = await fsp.readFile(path.join(ROOT, 'public/static/views-admin-training.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-admin-training.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.adminTrainingPartners = async () => ({
    data: await callApi('/api/admin/training/partners'),
  });
  apiStub.service.adminTrainingList = async () => ({
    data: await callApi('/api/admin/training/enrollments'),
  });

  const mod = await import('file://' + path.join(TMP, 'views-admin-training.js').replace(/\\/g, '/'));
  const out = await mod.renderAdminTraining({ state: { user: { isAdmin: true } }, nav() {} });
  const html = out.content;

  console.log(`② 培训管理端  HTML ${html.length}`);
  check('标题', html, 'AI 培训 · 管理');
  check('两个 tab', html, 'trm-tabs');
  check('机构合作 tab', html, '机构合作');
  check('学员报名 tab', html, '学员报名');
  check('漏斗统计', html, 'trm-stat');
  check('机构面板', html, 'data-panel="partner"');
  check('学员面板', html, 'data-panel="enroll"');
  check('空态提示', html, 'spa-empty');
  check('无 undefined', html, 'undefined', false);

  /* 非管理员拦截 */
  const out2 = await mod.renderAdminTraining({ state: { user: null }, nav() {} });
  check('非管理员被拦截', out2.content, 'trm-tabs', false);
  check('拦截有提示', out2.content, '管理员');
  console.log();
}

/* ================= ③ 大厂入库列表 ================= */
{
  const src = await fsp.readFile(path.join(ROOT, 'public/static/views-suppliers.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-suppliers.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.supplierMeta = async () => ({ data: await callApi('/api/suppliers/meta') });
  apiStub.service.supplierList = async () => ({ data: await callApi('/api/suppliers?pageSize=60') });

  const mod = await import('file://' + path.join(TMP, 'views-suppliers.js').replace(/\\/g, '/'));
  const out = await mod.renderSuppliers({ state: {}, nav() {} }, {});
  const html = out.content;

  console.log(`③ 大厂入库页  HTML ${html.length}`);
  check('标题（新文案）', html, '入驻大厂供应商');
  check('标题副句', html, '让你的企业起飞');
  check('通用五步-容器', html, 'sp-steps');
  check('五步圆形图标', html, 'sp-step-circle');
  check('五步序号徽标', html, 'sp-step-badge');
  check('五步箭头连接', html, 'sp-steps-arrow');
  check('五步首步图标', html, '🔍');
  check('分类筛选', html, 'sp-chip');

  const hasEmpty = html.includes('sp-empty');
  const hasCards = html.includes('sp-card');
  if (hasEmpty || hasCards) {
    console.log(`  ✅ 空态或卡片（${hasCards ? '有卡片' : '空态'}）`);
  } else {
    fail++;
    console.log('  ❌ 既没有空态也没有卡片');
  }

  if (hasCards) {
    check('卡片显示入库类型', html, 'sp-card-kind');
    check('按类型筛选条', html, 'sp-filter-kind');
  } else {
    skip('卡片显示入库类型');
    skip('按类型筛选条');
  }
  /* 按 DOM 类名判断，别用正文文案——「几乎每家都要」也是五步第一步描述里的一句话 */
  check('已移除-常备材料区块', html, 'sp-materials', false);
  check('已移除-常见门槛区块', html, 'sp-thresholds', false);
  check('已移除-门槛小标题', html, '大厂通常卡这几项', false);
  check('易错点', html, '业绩材料不成组');
  check('免责声明', html, '以对应企业官方最新公告为准');
  check('无 undefined', html, 'undefined', false);
  console.log();
}

/* ================= ④ 入库管理端 ================= */
{
  const src = await fsp.readFile(path.join(ROOT, 'public/static/views-admin-suppliers.js'), 'utf8');
  await fsp.writeFile(path.join(TMP, 'views-admin-suppliers.js'), src, 'utf8');

  const apiStub = await import('file://' + path.join(TMP, 'api.js').replace(/\\/g, '/'));
  apiStub.service.adminSupplierList = async () => ({ data: await callApi('/api/admin/suppliers') });

  const canAdmin = LOCAL || Boolean(TOKEN);
  const mod = await import('file://' + path.join(TMP, 'views-admin-suppliers.js').replace(/\\/g, '/'));
  const out = await mod.renderAdminSuppliers({ state: { user: { isAdmin: true } }, nav() {} });
  const html = out.content;

  console.log(`④ 入库管理端  HTML ${html.length}`);
  check('标题', html, '大厂供应商入库 · 管理');
  check('三个 tab', html, 'spa-tab');
  check('批量导入', html, 'spa-textarea');
  check('TSV 示例', html, 'spa-tsv');
  check('单条表单', html, 'f-company');
  if (canAdmin) {
    check('字段说明', html, 'spa-field-row');
    check('同名覆盖说明', html, '同名会覆盖');
  } else {
    skip('字段说明');
    skip('同名覆盖说明');
  }
  check('无 undefined', html, 'undefined', false);
  console.log();
}

await fsp.rm(TMP, { recursive: true, force: true });

if (fail) {
  console.log(`❌ ${fail} 项未通过`);
  process.exit(1);
}
console.log('✅ 全部通过');
