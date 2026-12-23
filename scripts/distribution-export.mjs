#!/usr/bin/env node
/**
 * 导出「多平台分发包」到本地目录（不联网、不调用第三方平台）
 *
 * 用法：
 *   node scripts/distribution-export.mjs --out=..\多平台分发包-2026-12-24
 *   node scripts/distribution-export.mjs --type=news --q=光伏
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PLATFORMS, loadPublishedItems, filterItems, buildAllPacks, siteOrigin,
} from '../src/services/distribution.js';

function arg(name, def = '') {
  const hit = process.argv.find((x) => x === '--' + name || x.startsWith('--' + name + '='));
  if (!hit) return def;
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1);
  const i = process.argv.indexOf(hit);
  return process.argv[i + 1] || def;
}

const type = arg('type', '');
const q = arg('q', '');
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const outDir = path.resolve(arg('out', path.join('data', 'distribution-export', stamp)));
const items = filterItems(loadPublishedItems(), { type, q });

await fs.mkdir(outDir, { recursive: true });

function fence(text) {
  return '```\n' + String(text || '').replace(/```/g, '``\`') + '\n```';
}

const manifest = {
  generatedAt: new Date().toISOString(),
  site: siteOrigin(),
  total: items.length,
  platforms: PLATFORMS.map((p) => ({ id: p.id, name: p.name, canApi: p.canApi, mode: p.mode, entryUrl: p.entryUrl })),
  items: [],
};

const sorted = PLATFORMS.slice().sort((a, b) => a.order - b.order);
for (const p of sorted) {
  const lines = [
    '# 小鱼来了 · ' + p.name + ' 分发包',
    '',
    '> 生成时间：' + manifest.generatedAt,
    '> 共 ' + items.length + ' 条 · ' + p.tips,
    p.canApi ? '> 可 API 自动推草稿箱；请在 GEO 系统「⑤ 多平台发布」中操作。' : '> 无官方发布 API：复制到平台后台发布后，回 GEO 系统标记「已发布」并回填链接。',
    '',
  ];
  items.forEach((it, idx) => {
    const pack = buildAllPacks(it).find((x) => x.platform === p.id);
    lines.push('## ' + (idx + 1) + '. [' + it.typeLabel + '] ' + it.title);
    lines.push('- 来源：' + (it.sourceName || '') + (it.publishedAt ? ' · ' + String(it.publishedAt).slice(0, 10) : ''));
    lines.push('- 原文：' + (it.sourceUrl || ''));
    if (pack.tags && pack.tags.length) lines.push('- 话题：' + pack.tags.join(' '));
    if (pack.platform === 'wechat') lines.push('- 摘要：' + pack.digest + '（' + pack.digest.length + '/' + pack.digestMax + '）');
    lines.push('');
    lines.push('### 标题（' + pack.title.length + '/' + pack.titleMax + '）');
    lines.push(pack.title);
    lines.push('');
    lines.push('### 正文（' + pack.body.length + '/' + pack.bodyMax + '）');
    lines.push(fence(pack.body));
    if (pack.warnings && pack.warnings.length) {
      lines.push('');
      lines.push('> ⚠️ ' + pack.warnings.join('；'));
    }
    lines.push('');
  });
  const name = String(p.order).padStart(2, '0') + '-' + p.id + '-' + p.name + '.md';
  await fs.writeFile(path.join(outDir, name), lines.join('\n'), 'utf8');
}

for (const it of items) {
  const packs = buildAllPacks(it);
  manifest.items.push({
    type: it.type, typeLabel: it.typeLabel, id: it.id, title: it.title,
    sourceName: it.sourceName, sourceUrl: it.sourceUrl, publishedAt: it.publishedAt,
    packs: packs.map((x) => ({ platform: x.platform, title: x.title, titleCount: x.titleCount, bodyCount: x.bodyCount, warnings: x.warnings })),
  });
}
await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

const readme = [
  '# 小鱼来了 · 多平台分发包',
  '',
  '- 生成时间：' + manifest.generatedAt,
  '- 内容条数：' + items.length + '（信息/项目 + 新闻 + 政策公告）',
  '- 平台：' + sorted.map((p) => p.name).join('、'),
  '- 明细清单：manifest.json',
  '',
  '## 各平台文件',
  ...sorted.map((p) => {
    const name = String(p.order).padStart(2, '0') + '-' + p.id + '-' + p.name + '.md';
    return '- ' + name + '：' + p.name + '（' + p.titleMax + ' 字标题 / ' + p.bodyMax + ' 字正文' + (p.canApi ? '，可 API 推草稿' : '，无官方 API，人工发布') + '）';
  }),
  '',
  '## 发布方式',
  '1. 微信公众号：在 GEO 系统「⑤ 多平台发布」中选中内容点「推公众号草稿」，再到公众号后台确认发表。',
  '2. 其他平台：打开对应平台文件复制标题/正文/话题，到平台发布页人工发布；发布后回 GEO 系统标记「已发布」并回填链接。',
  '3. 所有手机号已按平台对外发布规则打码；不要用浏览器模拟登录自动发，存在封号风险。',
  '',
].join('\n');
await fs.writeFile(path.join(outDir, 'README.md'), readme, 'utf8');

console.log('导出完成：' + outDir);
console.log('内容 ' + items.length + ' 条 × 平台 ' + sorted.length + ' 个');
for (const p of sorted) console.log(' - ' + String(p.order).padStart(2, '0') + '-' + p.id + '-' + p.name + '.md');
