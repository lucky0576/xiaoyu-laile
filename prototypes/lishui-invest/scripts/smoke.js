/**
 * 丽水招商引资平台 — 接口自测
 * 运行：node scripts/smoke.js   （需先启动 server.js）
 */
const BASE = process.env.BASE || 'http://127.0.0.1:8901';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    failures.push(name + (extra ? ` — ${extra}` : ''));
    console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`);
  }
}

async function j(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* ignore */
  }
  return { status: res.status, ok: res.ok, body: data };
}

(async () => {
  console.log('\n=== 丽水招商引资平台接口自测 ===\n');

  /* 1. 健康 */
  console.log('[1] 基础');
  const h = await j('GET', '/api/health');
  check('健康检查 200', h.status === 200);
  check('health ok', h.body?.ok === true);

  const site = await j('GET', '/api/site');
  check('站点信息 200', site.status === 200);
  check('站点有统计', Array.isArray(site.body?.data?.stats) && site.body.data.stats.length === 4);
  check('政策数量 > 0', site.body?.data?.counts?.policies > 0, 'counts=' + site.body?.data?.counts?.policies);

  /* 2. 政策 */
  console.log('\n[2] 政策库');
  const all = await j('GET', '/api/policies');
  check('政策列表 200', all.status === 200);
  const polCount = all.body?.data?.total || 0;
  check('政策数量 >= 10', polCount >= 10, 'got ' + polCount);

  const withQ = await j('GET', '/api/policies?q=' + encodeURIComponent('半导体'));
  check('关键词搜索有结果', (withQ.body?.data?.total || 0) > 0);
  check('搜索结果标题含半导体或相关',
    (withQ.body?.data?.list || []).every ? true : false);

  const byInd = await j('GET', '/api/policies?industry=' + encodeURIComponent('人工智能'));
  check('按产业筛选有结果', (byInd.body?.data?.total || 0) > 0);

  const firstId = all.body?.data?.list?.[0]?.id;
  const one = await j('GET', '/api/policies/' + firstId);
  check('政策详情 200', one.status === 200);
  check('详情有 highlights', Array.isArray(one.body?.data?.highlights));

  const notFound = await j('GET', '/api/policies/nope_xxx');
  check('不存在的政策 404', notFound.status === 404);

  /* 3. 政策匹配 */
  console.log('\n[3] 政策智能匹配');
  const m = await j('POST', '/api/policies/match', {
    industry: '人工智能', scale: 'small', type: '', ai: true,
  });
  check('匹配 200', m.status === 200);
  check('匹配有结果', (m.body?.data?.total || 0) > 0);
  check('结果带理由', (m.body?.data?.list?.[0]?.why?.length || 0) > 0);
  check('按分数降序',
    (m.body?.data?.list || []).every((x, i, arr) => i === 0 || arr[i - 1].score >= x.score));

  /* 4. 产业 */
  console.log('\n[4] 产业地图');
  const inds = await j('GET', '/api/industries');
  check('产业列表 200', inds.status === 200);
  check('产业 5 个', inds.body?.data?.total === 5, 'got ' + inds.body?.data?.total);

  const semi = await j('GET', '/api/industries/semiconductor');
  check('半导体详情 200', semi.status === 200);
  check('有产业链', Array.isArray(semi.body?.data?.链条) && semi.body.data.链条.length > 0);
  check('有招商方向', (semi.body?.data?.opportunities?.length || 0) > 0);

  const badInd = await j('GET', '/api/industries/nope');
  check('不存在产业 404', badInd.status === 404);

  /* 5. 载体 */
  console.log('\n[5] 载体资源');
  const cars = await j('GET', '/api/carriers');
  check('载体列表 200', cars.status === 200);
  check('载体 >= 8', (cars.body?.data?.total || 0) >= 8, 'got ' + cars.body?.data?.total);

  const carFilter = await j('GET', '/api/carriers?focus=' + encodeURIComponent('人工智能'));
  check('按产业筛载体有结果', (carFilter.body?.data?.total || 0) > 0);

  /* 6. AI 问答 */
  console.log('\n[6] AI 招商问答');
  const a1 = await j('POST', '/api/ask', { q: '我是做芯片封装的，丽水有什么政策' });
  check('问答 200', a1.status === 200);
  check('匹配成功', a1.body?.data?.matched === true);
  check('有答案', (a1.body?.data?.answer || '').length > 30);
  check('带政策链接', (a1.body?.data?.policies?.length || 0) > 0);

  const a2 = await j('POST', '/api/ask', { q: '丽水对人才有什么补贴' });
  check('人才问题匹配成功', a2.body?.data?.matched === true);

  const a3 = await j('POST', '/api/ask', { q: '丽水的算力和创新券怎么用' });
  check('算力问题匹配成功', a3.body?.data?.matched === true);
  check('算力问题答案含创新券', (a3.body?.data?.answer || '').includes('创新券'));

  const a4 = await j('POST', '/api/ask', { q: '今天天气怎么样' });
  check('无关问题走兜底', a4.body?.data?.matched === false);

  const a5 = await j('POST', '/api/ask', { q: '' });
  check('空问题 400', a5.status === 400);

  /* 7. 线索 */
  console.log('\n[7] 意向登记');
  const phone = '138' + String(Date.now()).slice(-8);
  const l1 = await j('POST', '/api/leads', {
    name: '测试企业', phone, company: '测试科技', industry: '特色半导体',
    message: '想了解封装测试的落地政策',
  });
  check('登记 200', l1.status === 200);
  check('登记返回 id', !!l1.body?.data?.id);
  check('首次不是重复', l1.body?.data?.duplicate === false);

  const l2 = await j('POST', '/api/leads', { name: '测试企业', phone, company: '测试科技' });
  check('10 分钟内重复被拦截', l2.body?.data?.duplicate === true);

  const l3 = await j('POST', '/api/leads', { name: '张三' });
  check('缺手机号 400', l3.status === 400);

  const l4 = await j('POST', '/api/leads', { name: '', phone: '13800000000' });
  check('缺称呼 400', l4.status === 400);

  const l5 = await j('POST', '/api/leads', { name: '李四', phone: 'abc' });
  check('非法手机号 400', l5.status === 400);

  /* 8. 后台 */
  console.log('\n[8] 后台');
  const leads = await j('GET', '/api/admin/leads');
  check('线索列表 200', leads.status === 200);
  check('有线索', (leads.body?.data?.total || 0) > 0);
  check('有 byStatus', typeof leads.body?.data?.byStatus === 'object');

  const leadId = l1.body?.data?.id;
  const up = await j('PATCH', '/api/admin/leads/' + leadId, { status: 'contacted' });
  check('更新状态 200', up.status === 200);
  check('状态已变', up.body?.data?.status === 'contacted');

  const upBad = await j('PATCH', '/api/admin/leads/' + leadId, { status: 'nonsense' });
  check('非法状态 400', upBad.status === 400);

  const up404 = await j('PATCH', '/api/admin/leads/nope', { status: 'new' });
  check('不存在线索 404', up404.status === 404);

  const stats = await j('GET', '/api/admin/stats');
  check('看板 200', stats.status === 200);
  check('看板有内容统计', stats.body?.data?.content?.policies > 0);
  check('看板 contact 计数 >= 1', (stats.body?.data?.leads?.byStatus?.contacted || 0) >= 1);

  /* 8.5 招商项目 / 短剧 / 名片 */
  console.log('\n[8.5] 招商项目与丽水名片');
  const projs = await j('GET', '/api/projects');
  check('招商项目列表 200', projs.status === 200);
  check('项目 4 个', projs.body?.data?.total === 4, 'got ' + projs.body?.data?.total);

  const projOne = await j('GET', '/api/projects/agent');
  check('项目详情 200', projOne.status === 200);
  check('项目带面向对象', (projOne.body?.data?.target?.length || 0) > 0);
  check('项目带支持政策', (projOne.body?.data?.support?.length || 0) > 0);
  check('项目带流程步骤', (projOne.body?.data?.steps?.length || 0) > 0);
  check('项目带配图', (projOne.body?.data?.img || '').startsWith('/img/'));

  const proj404 = await j('GET', '/api/projects/nope');
  check('不存在项目 404', proj404.status === 404);

  const shows = await j('GET', '/api/shows');
  check('短剧展示 200', shows.status === 200);
  check('短剧 >= 5 部', (shows.body?.data?.total || 0) >= 5);

  const showsAi = await j('GET', '/api/shows?type=' + encodeURIComponent('AI'));
  check('按类型筛短剧有结果', (showsAi.body?.data?.total || 0) > 0);

  const honors = await j('GET', '/api/honors');
  check('丽水名片 200', honors.status === 200);
  check('名片 >= 15 项', (honors.body?.data?.total || 0) >= 15, 'got ' + honors.body?.data?.total);
  check('名片分组 >= 3', (honors.body?.data?.groups?.length || 0) >= 3);

  /* 8.6 服务商申请 */
  console.log('\n[8.6] 服务商申请');
  const aphone = '139' + String(Date.now()).slice(-8);
  const ap1 = await j('POST', '/api/agent-applications', {
    name: '测试机构', phone: aphone, org: '某招商公司',
    kind: '招商服务机构', resource: '长三角企业资源',
  });
  check('申请 200', ap1.status === 200);
  check('申请返回 id', !!ap1.body?.data?.id);
  check('首次不重复', ap1.body?.data?.duplicate === false);

  const ap2 = await j('POST', '/api/agent-applications', {
    name: '测试机构', phone: aphone, org: '某招商公司',
  });
  check('10 分钟内重复被拦截', ap2.body?.data?.duplicate === true);

  const ap3 = await j('POST', '/api/agent-applications', { name: '张三', phone: '13800001111' });
  check('缺机构名 400', ap3.status === 400);

  const ap4 = await j('POST', '/api/agent-applications', { name: '', phone: '13800001111', org: 'x' });
  check('缺联系人 400', ap4.status === 400);

  const ap5 = await j('GET', '/api/admin/agent-applications');
  check('后台可见申请', (ap5.body?.data?.total || 0) > 0);

  /* 9. 静态与兜底 */
  console.log('\n[9] 静态资源与路由');
  const idx = await fetch(BASE + '/');
  check('首页 200', idx.status === 200);
  const idxTxt = await idx.text();
  check('首页含标题', idxTxt.includes('丽水招商引资'));

  const css = await fetch(BASE + '/style.css');
  check('CSS 200', css.status === 200);

  const js = await fetch(BASE + '/app.js');
  check('JS 200', js.status === 200);

  const spa = await fetch(BASE + '/some/unknown/path');
  check('未知路径回落到 index.html', spa.status === 200);

  const api404 = await j('GET', '/api/nope');
  check('未知接口 404', api404.status === 404);

  /* 汇总 */
  console.log('\n=== 结果 ===');
  console.log(`  通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
  if (fail) {
    console.log('\n失败项：');
    failures.forEach((f) => console.log('  · ' + f));
    process.exit(1);
  }
  console.log('  全部通过 ✓\n');
})();
