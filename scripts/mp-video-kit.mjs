#!/usr/bin/env node
/**
 * 【在服务器上运行】视频插入清单：把本期带视频的文章，视频先传进微信素材库，
 * 再生成一份「哪篇插哪个视频」的清单，后台手动插入时照着点即可。
 *
 * 为什么只能半自动（2026-12-31 实测）：
 *   · 正文里塞 `<iframe class="video_iframe" data-mpvid=...>` → 微信**直接删掉**
 *     （回读草稿只剩文字，iframe 消失）
 *   · material/add_material?type=video 只返回 media_id，不返回可播放地址或 vid
 *   · 后台编辑器「插入视频」会生成 vid，这是页面行为，API 没有对应入口
 *   所以能自动化的部分是：上传素材 + 生成清单；最后一步「插入」必须人在后台点。
 *
 * 用法：node scripts/mp-video-kit.mjs /opt/xiaoyu-laile/data/mp-8/2026-12-30 [--account=sub]
 */

import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const dir = argv.find((a) => !a.startsWith('--'));
const accountArg = argv.find((a) => a.startsWith('--account='));
const account = accountArg ? accountArg.split('=')[1] : 'sub';
if (!dir) { console.error('用法: node scripts/mp-video-kit.mjs <dir> [--account=sub]'); process.exit(1); }

const ROOT = '/opt/xiaoyu-laile';
const env = {};
for (const f of [path.join(ROOT, '.secrets.env'), path.join(ROOT, '.env')]) {
  try {
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* ignore */ }
}
const KEYS = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const appid = env[KEYS[0]];
const secret = env[KEYS[1]];
if (!secret) { console.error(`缺 ${KEYS[1]}`); process.exit(1); }

const payload = JSON.parse(fs.readFileSync(path.join(dir, 'articles.json'), 'utf8'));
const withVideo = (payload.articles || []).filter((a) => a.video && a.video.videoUrl);
console.log(`本期 ${(payload.articles || []).length} 篇，其中带视频 ${withVideo.length} 篇`);
if (!withVideo.length) {
  console.log('没有带视频的文章，不需要生成清单');
  process.exit(0);
}

// 用项目自己的文件服务把 /files/<id>/<name> 解析成磁盘路径
const { getFile } = await import(path.join(ROOT, 'src/services/files.js'));

const tk = await (await fetch('https://api.weixin.qq.com/cgi-bin/stable_token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
  signal: AbortSignal.timeout(20000),
})).json();
if (!tk.access_token) { console.error('token 失败', tk.errcode, tk.errmsg); process.exit(1); }

const rows = [];
for (const [i, a] of (payload.articles || []).entries()) {
  if (!a.video || !a.video.videoUrl) continue;
  const m = String(a.video.videoUrl).match(/\/files\/(f_[A-Za-z0-9]+)\//);
  const fileId = m ? m[1] : '';
  const file = fileId ? getFile(fileId) : null;
  if (!file || !file.path) {
    console.log(`  ✗ 第 ${i + 1} 篇找不到视频文件（${a.video.videoUrl}）`);
    rows.push({ idx: i + 1, title: a.title, file: '(缺失)', mediaId: '', note: '视频文件缺失，跳过' });
    continue;
  }
  const buf = fs.readFileSync(file.path);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: 'video/mp4' }), path.basename(file.path));
  form.append('description', JSON.stringify({
    title: String(a.title).slice(0, 60),
    introduction: `小鱼来了 · 本条配视频（${Math.round((a.video.durationSec || 0)) || '—'} 秒）`,
  }));
  const up = await (await fetch(`https://api.weixin.qq.com/cgi-bin/material/add_material?access_token=${tk.access_token}&type=video`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(180000),
  })).json();
  if (!up.media_id) {
    console.log(`  ✗ 第 ${i + 1} 篇上传失败 ${up.errcode} ${up.errmsg}`);
    rows.push({ idx: i + 1, title: a.title, file: path.basename(file.path), mediaId: '', note: `上传失败 ${up.errcode}` });
    continue;
  }
  console.log(`  ✓ 第 ${i + 1} 篇视频已进素材库 ${String(up.media_id).slice(0, 16)}…`);
  rows.push({ idx: i + 1, title: a.title, file: path.basename(file.path), mediaId: up.media_id, note: '' });
}

const md = `# 视频插入清单 · ${payload.date || path.basename(dir)}

> 微信 API 不能在正文内嵌视频（实测：iframe 会被直接删掉），
> 视频已经帮你**上传到公众号素材库**，在后台按下面的顺序插入即可（每篇约 10 秒）。

## 操作步骤

1. 打开公众号后台 → 草稿箱 → 打开这一期
2. 滑到「▶ 本条配有短视频」那块，点正文里的**视频**按钮 → 选「素材库」
3. 按下面的标题找到对应视频（我上传时用的就是文章标题）→ 插入
4. 8 篇文章重复即可

## 本期需要插入的视频

${rows.map((r) => `- **第 ${r.idx} 篇** ${r.title}\n  - 视频文件：${r.file}\n  - 素材 media_id：${r.mediaId || '(上传失败)'}${r.note ? `\n  - 备注：${r.note}` : ''}`).join('\n\n')}

## 说明

- 正文里的「▶ 本条配有短视频」块已经把「阅读原文」指到了平台播放页，
  所以**即使不插入视频，读者也能看**；插入是为了在微信里直接播。
- 想以后全自动，只有一条路：视频号（需人工发，且无发布 API）。
`;

const out = path.join(dir, '视频插入清单.md');
fs.writeFileSync(out, md, 'utf8');
console.log(`\n清单已生成：${out}（${rows.filter((r) => r.mediaId).length} 条可插入）`);
