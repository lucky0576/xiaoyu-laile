#!/usr/bin/env node
/**
 * 生成公众号「一期 8 篇」的 issue.json + 每篇封面（900×383）。
 *
 * 用法（在服务器上用 /opt/xiaoyu-laile/data 的数据）：
 *   DATA_DIR=/opt/xiaoyu-laile/data node scripts/mp-build-issue.mjs --account=sub --date=2026-12-19 --out=/tmp/mp-issue/sub
 *   DATA_DIR=/opt/xiaoyu-laile/data node scripts/mp-build-issue.mjs --account=service --date=2026-12-19 --out=/tmp/mp-issue/service
 *
 * 输出目录结构：
 *   <out>/issue.json          { account, date, kicker, articles: [ { title, digest, html, content_source_url } ] }
 *   <out>/a1/article.json     给封面脚本读的标题/日期
 *   <out>/a1/cover.png        封面 900×383
 *   ... a2 ... a8
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};

const account = (arg('account', 'sub') || 'sub').toLowerCase();
const date = arg('date', '') || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const outDir = path.resolve(ROOT, arg('out') || `data/mp-issues/${account}-${date}`);
const printOnly = argv.includes('--no-cover');

const mod = await import('../src/services/mp-issue-builder.js');
const builder = mod.default || mod;

const issue = account === 'service' ? builder.buildServiceIssue({ date }) : builder.buildSubIssue({ date });

if (!issue || !issue.articles || !issue.articles.length) {
  console.error(`  没有可生成的 ${account} 内容（${date}）`);
  process.exit(2);
}
if (issue.articles.length > 8) {
  console.warn(`  ⚠️ 微信一期最多 8 篇，当前 ${issue.articles.length} 篇，已截断`);
  issue.articles = issue.articles.slice(0, 8);
}

await fs.mkdir(outDir, { recursive: true });
const plain = {
  account: issue.account,
  date: issue.date,
  kicker: issue.kicker,
  title: issue.title || '',
  articles: issue.articles.map((a) => ({
    title: a.title,
    digest: a.digest,
    html: a.html,
    content_source_url: a.content_source_url,
  })),
};
await fs.writeFile(path.join(outDir, 'issue.json'), JSON.stringify(plain, null, 2), 'utf8');

console.log(`  ${account} · ${date} · ${plain.articles.length} 篇`);
plain.articles.forEach((a, i) => {
  console.log(`   ${i + 1}. ${String(a.title).slice(0, 56)}`);
  console.log(`      -> ${a.content_source_url}`);
});

if (!printOnly) {
  const coverScript = path.join(ROOT, 'scripts', 'mp-daily-cover.py');
  for (let i = 0; i < plain.articles.length; i += 1) {
    const dir = path.join(outDir, `a${i + 1}`);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, 'article.json'),
      JSON.stringify({ title: plain.articles[i].title, date: plain.date, kicker: plain.kicker }, null, 2),
      'utf8',
    );
    try {
      await execFileAsync('python3', [
        coverScript,
        '--date-dir', dir,
        '--title', plain.articles[i].title,
        '--kicker', plain.kicker,
        '--footer', 'www.xiaoyulaile.icu',
        '--out', path.join(dir, 'cover.png'),
      ], { cwd: ROOT, timeout: 60000 });
      console.log(`   cover a${i + 1} ✓`);
    } catch (e) {
      console.warn(`   cover a${i + 1} ✗ ${String(e.message || e).slice(0, 120)}`);
    }
  }
}

console.log(`\n  输出目录：${outDir}`);
