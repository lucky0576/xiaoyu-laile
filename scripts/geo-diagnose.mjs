#!/usr/bin/env node
/**
 * 命令行跑一次 GEO 诊断（在服务器上用，或本地配好 AI_API_KEY 时用）。
 *
 * 用法：
 *   node scripts/geo-diagnose.mjs --brand=杭州博引科技有限公司 --industry=污水处理设备 --city=杭州
 *   node scripts/geo-diagnose.mjs --brand=... --industry=... --competitors=某某环保,另一家 --limit=20
 *   node scripts/geo-diagnose.mjs --list              # 看历史
 *   node scripts/geo-diagnose.mjs --show=geo_xxx      # 看某一份
 *
 * 为什么要这个脚本：
 *   给客户出报告时不想开网页、也不想暴露管理员 token；
 *   定时复跑（cron）也走它——每次都存一份，两次一比就知道有没有变好。
 */

import geoProbe from '../src/services/geo-probe.js';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] === undefined ? '1' : m[2]] : [a, '1'];
  }),
);

function line(s = '') { process.stdout.write(s + '\n'); }

if (args.list) {
  const items = await geoProbe.listDiagnoses(30);
  if (!items.length) line('还没有诊断记录。');
  for (const it of items) {
    line(`  ${it.createdAt.slice(0, 16).replace('T', ' ')}  ${String(it.brand).padEnd(18)} 提及率 ${it.mentionRate}%  平均名次 ${it.avgRank ?? '-'}  (${it.id})`);
  }
  process.exit(0);
}

if (args.show) {
  const r = await geoProbe.getDiagnosis(args.show);
  if (!r) {
    line('没找到这份报告。');
    process.exit(1);
  }
  line(JSON.stringify(r.metrics?.perQuestion || r, null, 2));
  process.exit(0);
}

const brand = args.brand;
const industry = args.industry;
if (!brand || !industry) {
  line('缺参数。至少要：--brand=品牌名 --industry=行业词（例如「污水处理设备」）');
  process.exit(1);
}

const split = (v) => String(v || '').split(/[,，、]/).map((x) => x.trim()).filter(Boolean);

line(`诊断：${brand} / ${industry}${args.city ? ' / ' + args.city : ''}`);
line(`模型：${geoProbe.probeModelName()}（固定模型，不走降级）`);
line('提问中…（每题一次真实调用，请稍等）');

const report = await geoProbe.runDiagnose({
  brand,
  industry,
  city: args.city || '',
  aliases: split(args.aliases),
  competitors: split(args.competitors),
  limit: Number(args.limit) || 8,
}).catch((e) => {
  if (e.code === 'ai_not_configured') {
    line('');
    line('✗ 这台机器没配 AI_API_KEY。');
    line('  诊断必须用固定模型真实提问，不能用免费通道（换了模型，数字就不可比）。');
    line('  在服务器上跑，或 export AI_API_KEY=... 后再试。');
  } else {
    line('');
    line(`✗ 诊断失败：${e.message}`);
  }
  process.exit(1);
});

const m = report.metrics;
line('');
line(`报告 ${report.id}  （有效 ${m.valid}/${m.total} 题，失败 ${m.failed}）`);
line(`  提及率    ${m.mentionRate}%   （${m.mentionedCount}/${m.valid}）`);
line(`  平均名次  ${m.avgRank ?? '—'}${m.avgRank ? '（只在已知名单里排）' : ''}`);
line(`  情感      正面 ${m.sentiment.positive} / 中性 ${m.sentiment.neutral} / 负面 ${m.sentiment.negative}`);
for (const c of m.competitors) line(`  竞品 ${c.name}  提及率 ${c.mentionRate}%（${c.mentionedCount}）`);
if (report.stopped) line(`  ⚠ ${report.stopped}`);
line('');
line('逐题：');
for (const q of m.perQuestion) {
  const tag = !q.ok ? '✗ 失败' : q.mentioned ? `✓ 第${q.rank ?? '?'}名 ${q.sentiment || ''}` : '— 未提及';
  line(`  ${tag.padEnd(16)} ${q.question}`);
}
line('');
line(`已存档：data/geo/diagnoses/${report.id}.json`);
