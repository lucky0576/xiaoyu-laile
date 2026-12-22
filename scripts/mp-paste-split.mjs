#!/usr/bin/env node
/**
 * 把「一次 8 篇」的产物拆成 8 个粘贴目录（推送被 IP 白名单挡住时的兜底）
 *
 * 每个目录里：
 *   1-标题.txt / 2-摘要.txt / 3-原文链接.txt / 4-正文.html / cover.png
 *
 * 用法：node scripts/mp-paste-split.mjs --dir=data/mp-8/2026-12-22 --out=公众号粘贴包
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};

const src = path.resolve(ROOT, arg('dir'));
const outRoot = path.resolve(ROOT, arg('out', '公众号粘贴包'));
const payload = JSON.parse(await fs.readFile(path.join(src, 'articles.json'), 'utf8'));
const articles = payload.articles || [];
const date = payload.date || path.basename(src);

const base = path.join(outRoot, `${date}-8篇`);
await fs.copyFile(path.join(src, 'images'), null).catch(() => {}); // 忽略：目录不能当文件复制
await fs.mkdir(base, { recursive: true });

const guide = [];
for (let i = 0; i < articles.length; i += 1) {
  const a = articles[i];
  const dir = path.join(base, `${i + 1}-${String(a.label || '文章')}`);
  await fs.mkdir(dir, { recursive: true });

  await fs.writeFile(path.join(dir, '1-标题.txt'), a.title, 'utf8');
  await fs.writeFile(path.join(dir, '2-摘要.txt'), a.digest || '', 'utf8');
  await fs.writeFile(path.join(dir, '3-原文链接.txt'), a.content_source_url || '', 'utf8');

  // 封面：从源目录拷过来（图片路径是 images/aN.png 或 images/aN-card.png）
  let coverName = '';
  if (a.cover) {
    const from = path.join(src, a.cover);
    try {
      const ext = path.extname(a.cover) || '.png';
      coverName = `cover${ext}`;
      await fs.copyFile(from, path.join(dir, coverName));
    } catch {
      coverName = '';
    }
  }
  // 正文里的图片改成同目录相对路径，方便在浏览器里预览
  let html = a.html || '';
  if (coverName) html = html.replace(/src="images\/[^"]+"/g, `src="${coverName}"`);

  await fs.writeFile(
    path.join(dir, '4-正文.html'),
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${a.title}</title>
<style>body{margin:0;padding:24px 0;background:#fff;}p{margin:0;}</style></head><body>
${html}
</body></html>`,
    'utf8',
  );

  guide.push(`${i + 1}. ${a.title}\n   目录：${path.relative(outRoot, dir)}\n   封面：${coverName || '（无）'}`);
}

const readme = `# ${date} · 订阅号 8 篇（粘贴包）

> 正常情况是用 API 直接推进草稿箱；这次推送被 IP 白名单挡住，
> 所以拆成 8 个目录，手工在公众号后台一篇篇建（微信一条群发最多 8 篇）。

## 怎么发

1. 公众号后台 → 图文消息 → 新建
2. 第 1 篇：标题、摘要从 txt 复制；正文用浏览器打开 \`4-正文.html\`，全选复制，粘到编辑器
3. 封面用目录里的 \`cover.png\`（900×383，微信要求 2.35:1）
4. 原文链接填 \`3-原文链接.txt\` 里的地址
5. 建好后点「+」继续添加第 2 篇，直到 8 篇
6. 全部建好后预览，确认无误再群发

## 目录清单

${guide.join('\n\n')}
`;

await fs.writeFile(path.join(base, '0-怎么发.md'), readme, 'utf8');
console.log(`已拆出 ${articles.length} 个粘贴目录：${path.relative(ROOT, base)}`);
articles.forEach((a, i) => console.log(`  ${i + 1}. [${a.label}] ${a.title.slice(0, 40)}`));
