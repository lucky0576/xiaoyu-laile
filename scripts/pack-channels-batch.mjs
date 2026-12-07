/**
 * 在服务器上打包「视频号待发包」
 *
 * 为什么在服务器上打包：
 *   479 条短视频与封面都在 /opt/xiaoyu-laile/data/files/ 下，
 *   逐个下载很慢；在服务器上复制 + zip，只传一个包回来。
 *
 * 产出：
 *   /tmp/wechat-channels-pack/视频号待发-首批/
 *     NN-视频.mp4     成片（720x1280 竖版，可直接传视频号）
 *     NN-封面.jpg     封面图
 *     NN-文案.txt     标题 / 正文 / 话题（最下面一段可整段粘贴）
 *     待发清单.md     总览
 *     待发清单.csv    CSV（utf-8-sig，Excel 直接开）
 *     README.txt
 *   /tmp/视频号待发-首批.zip
 *
 * 用法（在 /opt/xiaoyu-laile 下）：
 *   node scripts/pack-channels-batch.mjs          # 首批 20 条
 *   node scripts/pack-channels-batch.mjs 40       # 40 条
 *   node scripts/pack-channels-batch.mjs 40 all   # 带上招投标
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import db from '../src/store/db.js';
import art from '../src/services/mp-listing-article.js';

const ROOT = '/opt/xiaoyu-laile';
const STAGE = '/tmp/wechat-channels-pack';
const DIRNAME = '视频号待发-首批';
const OUT = path.join(STAGE, DIRNAME);

// 招投标公告默认不进首批：适合平台内检索，不适合视频号公域传播
const QUOTA = [
  ['project', 10, '项目'],
  ['trade', 6, '贸易'],
  ['event', 2, '活动'],
  ['subsidy', 2, '政策补贴'],
];
const QUOTA_ALL = [['bidding', 20, '招投标']];

/**
 * /files/<fileId>/<名字> → 磁盘绝对路径
 *
 * 踩过的坑：一开始按 URL 路径直接拼 data/files/...，
 * 但实际文件存在 data/uploads/YYYY/MM/<fileId>.<ext>，
 * 结果 20 条全被跳过（找不到文件）。
 * 正确做法：从 URL 里取出 fileId，去 files 集合查 path 字段。
 */
function localPath(url) {
  if (!url) return '';
  const m = /^\/files\/([^/]+)\//.exec(url);
  if (!m) return '';
  const rec = db.collection('files').findOne((x) => x && x.id === m[1]);
  if (rec && rec.path && fs.existsSync(rec.path)) return rec.path;
  return '';
}

function csvCell(v) {
  return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
}

/**
 * 把 SVG 封面渲染成 PNG
 *
 * 自动配图类的封面是 SVG（文本卡片），视频号封面只认 JPG/PNG。
 * 服务器上有 playwright，用它把 SVG 渲染成 1080x1440 的 PNG。
 * 渲染失败不算致命（视频号也能直接从视频里截封面），只提示。
 */
async function svgCoversToPng(dir) {
  const svgs = fs.readdirSync(dir).filter((f) => f.endsWith('-封面.svg'));
  if (!svgs.length) return 0;
  let done = 0;
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1080, height: 1440 } });
    for (const f of svgs) {
      const svgPath = path.join(dir, f);
      const pngPath = svgPath.replace(/\.svg$/, '.png');
      try {
        const svg = fs.readFileSync(svgPath, 'utf8');
        await page.setContent(
          `<html><body style="margin:0">${svg.replace(/<svg /, '<svg width="1080" height="1440" ')}</body></html>`,
          { waitUntil: 'load' });
        await page.screenshot({ path: pngPath });
        fs.rmSync(svgPath);
        done += 1;
      } catch (e) {
        console.log(`  封面转换失败（保留 SVG）: ${f}  ${String(e).slice(0, 60)}`);
      }
    }
    await browser.close();
  } catch (e) {
    console.log(`  playwright 不可用，SVG 封面保持原样: ${String(e).slice(0, 60)}`);
  }
  return done;
}

async function main() {
  const argv = process.argv.slice(2);
  const want = parseInt(argv[0] || '20', 10);
  const includeBidding = argv[1] === 'all';

  const allRows = db.collection('listings').all()
    .filter((r) => r && !r.deletedAt && r.shortVideoUrl);

  const recent = (rows) => rows.slice().sort((a, b) =>
    String(b.publishedAt || b.createdAt || '').localeCompare(String(a.publishedAt || a.createdAt || '')));

  const quota = includeBidding ? QUOTA.concat(QUOTA_ALL) : QUOTA;

  let picked = [];
  for (const [cat, n, label] of quota) {
    const rows = recent(allRows.filter((r) => r.category === cat));
    picked = picked.concat(rows.slice(0, n).map((r) => ({ row: r, label })));
  }
  picked.sort((a, b) => String(b.row.publishedAt || b.row.createdAt || '')
    .localeCompare(String(a.row.publishedAt || a.row.createdAt || '')));
  picked = picked.slice(0, want);

  if (fs.existsSync(STAGE)) fs.rmSync(STAGE, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const index = [];
  let n = 0;

  for (const { row, label } of picked) {
    const cap = await art.getShortCaption({ listingId: row.id });
    const vid = localPath(row.shortVideoUrl);
    if (!vid || !fs.existsSync(vid)) {
      console.log(`  跳过（视频文件不在磁盘）: ${String(row.title || '').slice(0, 34)}`);
      continue;
    }
    n += 1;
    const pre = String(n).padStart(2, '0');
    fs.copyFileSync(vid, path.join(OUT, `${pre}-视频${path.extname(vid) || '.mp4'}`));

    const cov = localPath(row.coverUrl);
    let coverName = '';
    if (cov && fs.existsSync(cov)) {
      coverName = `${pre}-封面${path.extname(cov) || '.jpg'}`;
      fs.copyFileSync(cov, path.join(OUT, coverName));
    }

    fs.writeFileSync(path.join(OUT, `${pre}-文案.txt`),
      `【标题】\n${cap.title}\n\n【正文】\n${cap.intro}\n\n` +
      `【话题】\n${cap.tags.join(' ')}\n\n【可直接粘贴】\n${cap.plain}\n`, 'utf8');

    const sizeMb = fs.statSync(vid).size / 1024 / 1024;
    index.push({
      no: n, label, title: cap.title, intro: cap.intro, tags: cap.tags.join(' '),
      id: row.id, size: sizeMb, video: row.shortVideoUrl, cover: row.coverUrl || '',
    });
    console.log(`  ${pre}  ${label.padEnd(5)} ${sizeMb.toFixed(1).padStart(5)}MB  ${cap.title.slice(0, 38)}`);
  }

  // ---------- 清单 ----------
  const md = [
    '# 视频号待发包 · 首批', '',
    `共 **${index.length} 条**。每条含 \`视频.mp4\`（720×1280 竖版）+ \`文案.txt\` + \`封面.jpg\`。`, '',
    '> 视频号没有内容发布接口，需在「视频号助手」网页或微信 App 手动上传。',
    '> `文案.txt` 最下面「可直接粘贴」那段可整段复制到视频号描述里。', '',
    '| # | 类型 | 标题 | 话题 | 体积 |', '|---|---|---|---|---|',
  ];
  for (const it of index) {
    md.push(`| ${String(it.no).padStart(2, '0')} | ${it.label} | ${it.title} | ${it.tags} | ${it.size.toFixed(1)}MB |`);
  }
  md.push('', '## 上传步骤', '',
    '1. 打开视频号助手 https://channels.weixin.qq.com → 发表动态 → 视频',
    '2. 选 `NN-视频.mp4`；封面用 `NN-封面.jpg`，或在视频里截一帧',
    '3. 描述：打开 `NN-文案.txt`，复制最下面「可直接粘贴」那一段',
    '4. 话题已含在描述里（`#` 开头，视频号会自己识别）',
    '5. 建议每天 1—3 条，别一次全发（短时间大量发布有限流风险）', '');
  fs.writeFileSync(path.join(OUT, '待发清单.md'), md.join('\n'), 'utf8');

  const csv = ['序号,类型,标题,正文,话题,体积MB,listingId,视频URL,封面URL'];
  for (const it of index) {
    csv.push([it.no, csvCell(it.label), csvCell(it.title), csvCell(it.intro), csvCell(it.tags),
      it.size.toFixed(1), it.id, it.video, it.cover].join(','));
  }
  fs.writeFileSync(path.join(OUT, '待发清单.csv'), '\ufeff' + csv.join('\n'), 'utf8');

  fs.writeFileSync(path.join(OUT, 'README.txt'),
    `视频号待发包 · 首批\n共 ${index.length} 条。\n\n` +
    '每个序号三个文件：\n' +
    '  NN-视频.mp4   成片，720×1280 竖版，直接传\n' +
    '  NN-封面.jpg   封面图（可选，视频号也能从视频里截）\n' +
    '  NN-文案.txt   标题 / 正文 / 话题，最下面一段可整段粘贴\n\n' +
    '清单见 待发清单.md（人看）与 待发清单.csv（表格工具打开）\n\n' +
    '注意：视频号没有内容发布 API，只能手动上传。\n' +
    '建议每天 1—3 条，避免短时间大量发布被限流。\n', 'utf8');

  // ---------- SVG 封面转 PNG ----------
  const conv = await svgCoversToPng(OUT);
  if (conv) console.log(`  SVG 封面已转 PNG: ${conv} 张`);

  // ---------- 打包 ----------
  const zipPath = '/tmp/视频号待发-首批.zip';
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath);
  execFileSync('zip', ['-qr', zipPath, DIRNAME], { cwd: STAGE });

  console.log('');
  console.log(`  打包完成: ${zipPath}  ${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(1)} MB`);
  console.log(`  条数: ${index.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
