#!/usr/bin/env node
/**
 * 登记「服务号已发内容」，供订阅号文末的「往期精选」互推使用
 *
 * 为什么要单独维护：文末要带「服务号发过去的内容 + 链接」，
 * 但平台不知道你在公众号后台手动发了什么。发完在这里登记一条，
 * 下次生成文章时就会自动带上（默认取最近 5 条）。
 *
 * 用法：
 *   node scripts/mp-record-published.mjs --title="12月招投标精选" --url="https://mp.weixin.qq.com/s/xxxx"
 *   node scripts/mp-record-published.mjs --account=sub --title="..." --url="..." --date=2026-12-20
 *   node scripts/mp-record-published.mjs --list
 *   node scripts/mp-record-published.mjs --remove=3      # 删第 3 条（从 1 数）
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'data', 'mp-published.json');

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};

async function read() {
  try {
    const j = JSON.parse(await fs.readFile(FILE, 'utf8'));
    return { service: j.service || [], sub: j.sub || [] };
  } catch {
    return { service: [], sub: [] };
  }
}

const data = await read();

if (argv.includes('--list')) {
  for (const acc of ['service', 'sub']) {
    console.log(`${acc === 'service' ? '服务号' : '订阅号'}（${data[acc].length} 条）`);
    data[acc].forEach((x, i) => console.log(`  ${i + 1}. ${x.date || ''} ${x.title}${x.url ? `\n     ${x.url}` : ''}`));
  }
  process.exit(0);
}

const removeIdx = arg('remove');
if (removeIdx) {
  const n = Number(removeIdx);
  const acc = arg('account', 'service');
  if (!data[acc] || n < 1 || n > data[acc].length) {
    console.error(`没有第 ${n} 条（${acc} 共 ${data[acc]?.length || 0} 条）`);
    process.exit(1);
  }
  const [gone] = data[acc].splice(n - 1, 1);
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2), 'utf8');
  console.log(`已删除：${gone.title}`);
  process.exit(0);
}

const title = arg('title');
const url = arg('url');
const acc = arg('account', 'service');
const importFile = arg('import');

/**
 * 批量导入：一行一篇，格式「标题 | 链接」或「标题 链接」。
 * 为什么支持文件：公众号后台的「发表记录」一页能复制十几条，
 * 一条条敲命令太慢，也容易漏。
 */
if (importFile) {
  let txt;
  try {
    txt = await fs.readFile(importFile, 'utf8');
  } catch {
    console.error(`读不到文件：${importFile}`);
    process.exit(1);
  }
  const rows = txt
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const m = l.match(/^(.+?)\s*[|｜\t]\s*(\S+)$/) || l.match(/^(.+?)\s+(https?:\/\/\S+)$/);
      return m ? { title: m[1].trim(), url: m[2].trim() } : { title: l, url: '' };
    });

  if (!rows.length) {
    console.error('文件里没有可导入的行（一行一篇：标题 | 链接）');
    process.exit(1);
  }

  const today = arg('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  for (const r of rows) {
    data[acc] = [...(data[acc] || []), { ...r, date: today, at: new Date().toISOString() }];
  }
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2), 'utf8');
  console.log(`已从 ${importFile} 导入 ${rows.length} 条到 ${acc === 'service' ? '服务号' : '订阅号'}`);
  rows.forEach((r, i) => console.log(`  ${i + 1}. ${r.title}${r.url ? '\n     ' + r.url : '（没链接，只显示标题）'}`));
  console.log(`\n合计 ${data[acc].length} 条；下次生成文章时文末「往期精选」自动带最近 5 条。`);
  process.exit(0);
}

if (!title) {
  console.error('缺 --title=（也可以 --list 查看已登记）');
  process.exit(1);
}
if (!['service', 'sub'].includes(acc)) {
  console.error('--account 只能是 service / sub');
  process.exit(1);
}

data[acc] = [...(data[acc] || []), { title, url, date: arg('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), at: new Date().toISOString() }];
await fs.mkdir(path.dirname(FILE), { recursive: true });
await fs.writeFile(FILE, JSON.stringify(data, null, 2), 'utf8');

console.log(`已登记到 ${acc === 'service' ? '服务号' : '订阅号'}：${title}`);
console.log(`合计 ${data[acc].length} 条。下次生成文章时，文末「往期精选」会自动带上最近 5 条。`);
