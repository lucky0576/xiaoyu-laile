#!/usr/bin/env node
/**
 * 生成「公众号粘贴包」：把一篇稿子拆成人能照着填的几个文件
 *
 * 为什么需要：
 *   公众号 API 通不了时（未认证主体 / IP 白名单 / 服务器没部署），
 *   仍然要把稿子发出去。粘贴包把「标题 / 摘要 / 原文链接 / 正文 / 封面」
 *   拆成独立文件，复制→粘贴→传图，不用在 JSON 里翻。
 *
 * 用法：
 *   node scripts/mp-paste-pack.mjs --dirs=data/mp-geo/2026-12-19,data/mp/2026-12-18
 *   node scripts/mp-paste-pack.mjs --dirs=... --out=粘贴包
 *
 * 产出（默认 out=公众号粘贴包/<日期-类型>/）：
 *   1-标题.txt        一行，直接 Ctrl+A Ctrl+C
 *   2-摘要.txt        一行
 *   3-原文链接.txt    填到「原文链接」
 *   4-正文.html       浏览器打开→全选复制→粘到编辑器（保留样式）
 *   cover.png         封面，900×383
 *   0-这份怎么发.md   逐步说明 + 字数自检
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

const dirs = String(arg('dirs', '')).split(',').map((s) => s.trim()).filter(Boolean);
if (!dirs.length) {
  console.error('用法：node scripts/mp-paste-pack.mjs --dirs=data/mp-geo/2026-12-19,data/mp/2026-12-18');
  process.exit(1);
}

const outRoot = path.resolve(ROOT, arg('out') || '公众号粘贴包');

/** 判断这篇是哪种内容：靠目录名和字段猜，避免写死 */
function kindOf(dir, art) {
  if (/mp-geo/.test(dir)) return { tag: 'GEO获客文', slug: 'geo' };
  if (/mp\//.test(dir.replace(/\\/g, '/'))) return { tag: '招投标速览', slug: 'news' };
  return { tag: art.kind === 'bidding' ? '招投标' : '文章', slug: 'post' };
}

function dateOf(dir, art) {
  const m = String(dir).match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : String(art.date || 'undated');
}

function pastePage(title, html) {
  // 手机/桌面浏览都能直接全选复制；白底、无额外样式干扰
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>${title.replace(/</g, '&lt;')}</title>
<style>
  body{margin:0;padding:24px 0;background:#fff;}
  p{margin:0;}
  .hint{max-width:677px;margin:0 auto 16px;padding:10px 14px;background:#fff8e6;
        border:1px solid #ffe1a8;border-radius:8px;font:14px/1.6 -apple-system,"Microsoft YaHei",sans-serif;color:#8a6d3b;}
  .hint b{color:#664d03;}
</style>
</head><body>
<div class="hint">在浏览器里 <b>Ctrl+A</b> 全选（或从下面第一行拖到最后一行），<b>Ctrl+C</b> 复制，
然后到公众号编辑器正文区 <b>Ctrl+V</b> 粘贴。<br>
不要用「粘贴无格式」，那会把排版全部丢掉。</div>
${html}
</body></html>`;
}

const made = [];
for (const d of dirs) {
  const dir = path.resolve(ROOT, d);
  let art;
  try {
    art = JSON.parse(await fs.readFile(path.join(dir, 'article.json'), 'utf8'));
  } catch {
    console.warn(`跳过（读不到 article.json）：${d}`);
    continue;
  }
  if (!art.html) {
    console.warn(`跳过（没有正文）：${d}`);
    continue;
  }

  const { tag, slug } = kindOf(d, art);
  const date = dateOf(dir, art);
  const packDir = path.join(outRoot, `${date}-${slug}`);
  await fs.mkdir(packDir, { recursive: true });

  const title = String(art.title || '').trim();
  const digest = String(art.digest || '').trim();
  const srcUrl = String(art.content_source_url || '').trim();

  await fs.writeFile(path.join(packDir, '1-标题.txt'), title, 'utf8');
  await fs.writeFile(path.join(packDir, '2-摘要.txt'), digest, 'utf8');
  await fs.writeFile(path.join(packDir, '3-原文链接.txt'), srcUrl, 'utf8');
  await fs.writeFile(path.join(packDir, '4-正文.html'), pastePage(title, art.html), 'utf8');

  // 封面：两篇的目录里都叫 cover.png；没有就提示
  let coverNote = '⚠ 这个目录里没有 cover.png，需要单独找一张 900×383 的图';
  for (const n of ['cover.png', 'cover.jpg']) {
    try {
      await fs.copyFile(path.join(dir, n), path.join(packDir, n));
      const st = await fs.stat(path.join(packDir, n));
      coverNote = `✅ 已放入 ${n}（${(st.size / 1024).toFixed(0)} KB，900×383）`;
      break;
    } catch {
      /* 找下一个 */
    }
  }

  /*
   * 正文里的 <img src="images/x.png"> 是**相对路径**，
   * 必须把 images/ 一起拷进粘贴包，否则打开 html 全是破图。
   */
  let imgNote = '';
  try {
    const names = await fs.readdir(path.join(dir, 'images'));
    const imgs = names.filter((n) => /\.(png|jpe?g|webp)$/i.test(n));
    if (imgs.length) {
      const target = path.join(packDir, 'images');
      await fs.mkdir(target, { recursive: true });
      for (const n of imgs) await fs.copyFile(path.join(dir, 'images', n), path.join(target, n));
      imgNote = `正文配图 ${imgs.length} 张（已放入 images/，打开 html 能看到）`;
    }
  } catch {
    /* 没有图片目录 */
  }

  const titleLen = title.length;
  const digestLen = digest.length;
  const bad = [];
  if (titleLen > 64) bad.push(`标题 ${titleLen} 字，超过 64 上限`);
  if (digestLen > 120) bad.push(`摘要 ${digestLen} 字，超过 120 上限`);
  if (!srcUrl) bad.push('没有原文链接（可留空）');

  const md = `# ${tag} · ${date}

## 这篇发出去是什么
- **标题**：${title}
- **摘要**：${digest || '（留空，微信会自动截取正文）'}
- **原文链接**：${srcUrl || '（无）'}

## 字数自检
- 标题 **${titleLen} / 64**
- 摘要 **${digestLen} / 120**
- 正文 ${String(art.html).length} 字符
${bad.length ? `\n⚠ ${bad.join('\n⚠ ')}\n` : '\n✅ 都在限制内\n'}

## 照着做（3 分钟）
1. 打开 \`1-标题.txt\` → 全选复制 → 粘到公众号「标题」
2. 打开 \`2-摘要.txt\` → 复制 → 粘到「摘要」（不填也行，微信会自动截）
3. 浏览器打开 \`4-正文.html\` → **Ctrl+A 全选 → Ctrl+C**
   → 到公众号编辑器正文区 **Ctrl+V**（**不要**选「粘贴无格式」，会丢排版）${imgNote ? `\n   → ${imgNote}；若粘贴后图没跟过来，把 \`images/\` 里的图**拖进编辑器对应位置**` : ''}
4. 打开 \`3-原文链接.txt\` → 复制 → 粘到「原文链接」
5. 封面：上传 \`cover.png\`（${coverNote.replace('✅ ', '').replace('⚠ ', '')}）
6. 点「预览」发到自己微信，手机上确认排版
7. 确认无误再发

## 提醒
- 草稿/发表不占群发次数；「群发」才占（服务号 4 次/月，订阅号 1 次/天）
- 正文里的外链点不了，唯一能跳的出口是「原文链接」
- 正文图片必须是微信自己的图床，所以这篇正文是纯文字
`;
  await fs.writeFile(path.join(packDir, '0-这份怎么发.md'), md, 'utf8');

  made.push({ packDir: path.relative(ROOT, packDir), tag, date, title, titleLen, digestLen, coverNote, bad });
}

/* 总目录 */
if (made.length) {
  const rootMd = `# 公众号粘贴包

${made.map((m) => `## ${m.date} · ${m.tag}
\`${m.packDir}\`

- ${m.title}
- 标题 ${m.titleLen}/64　摘要 ${m.digestLen}/120
- ${m.coverNote}
${m.bad.length ? `- ⚠ ${m.bad.join('；')}` : '- ✅ 字数合规'}
`).join('\n')}

## 通用步骤
1. 在 \`<日期-类型>/1-标题.txt\` 复制标题
2. \`2-摘要.txt\` 复制摘要（可留空）
3. 浏览器打开 \`4-正文.html\`，**Ctrl+A → Ctrl+C**，粘到公众号编辑器（**别用「粘贴无格式」**）
4. \`3-原文链接.txt\` → 粘到「原文链接」
5. 上传 \`cover.png\`
6. 预览 → 手机确认 → 发表

> 这些稿子同时适用服务号和订阅号，内容一样；两个号各自建草稿即可。
`;
  await fs.writeFile(path.join(outRoot, '0-先读我.md'), rootMd, 'utf8');
}

console.log(`\n粘贴包已生成：${path.relative(ROOT, outRoot)}\n`);
for (const m of made) {
  console.log(`  ${m.date} · ${m.tag}`);
  console.log(`    ${m.packDir}`);
  console.log(`    标题 ${m.titleLen}/64  摘要 ${m.digestLen}/120  ${m.coverNote}`);
  if (m.bad.length) console.log(`    ⚠ ${m.bad.join('；')}`);
}
console.log('\n先读 0-先读我.md。');
