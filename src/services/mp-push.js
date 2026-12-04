/**
 * 公众号草稿推送
 *
 * 认证后（2026-12-03 起）draft/add、material/add_material 都已开通，
 * 之前 48001 api unauthorized 的时代结束了。
 *
 * 流程：
 *   生成好的文章（标题/摘要/正文 HTML）
 *     → 生成 900×383 封面（调 scripts/mp-daily-cover.py，需要服务器有 Pillow）
 *     → material/add_material?type=image 换成 thumb_media_id
 *     → draft/add 建草稿
 *   「发表」永远留给人点：订阅号一天只能群发一次，API 发出去收不回。
 */
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT } from '../config.js';
import { getAccessToken, mpConfigured } from './mp-sync.js';

const execFileAsync = promisify(execFile);
const API = 'https://api.weixin.qq.com';

/**
 * 用脚本生成 900×383 封面。
 * mp-daily-cover.py 需要 <date-dir>/article.json 存在，所以先把文章落盘。
 */
async function ensureCover(dateDir, article) {
  await fs.mkdir(dateDir, { recursive: true });

  const articlePath = path.join(dateDir, 'article.json');
  const coverPath = path.join(dateDir, 'cover.png');

  /*
   * 标题变了就必须重画封面。
   * 之前只判断 cover.png 存不存在，结果标题改了封面还是旧字
   * （2026-12-03 踩过：标题已改「140 条新公告，覆盖 23 个城市」，
   *   封面还写着被截断的老标题）。
   */
  let needRedraw = true;
  try {
    const old = JSON.parse(await fs.readFile(articlePath, 'utf8'));
    const hasCover = await fs.access(coverPath).then(() => true, () => false);
    needRedraw = !hasCover || old.title !== article.title;
  } catch {
    needRedraw = true;
  }

  await fs.writeFile(
    articlePath,
    JSON.stringify(
      {
        date: article.date || article.coverKey || '',
        title: article.title,
        stats: article.stats,
        content_source_url: article.content_source_url,
      },
      null,
      2,
    ),
    'utf8',
  );

  if (!needRedraw) return coverPath;

  await fs.rm(coverPath, { force: true });

  const script = path.join(ROOT, 'scripts', 'mp-daily-cover.py');
  await execFileAsync('python3', [script, '--date-dir', dateDir, '--title', article.title], {
    cwd: ROOT,
    timeout: 60000,
    maxBuffer: 4 * 1024 * 1024,
  });

  await fs.access(coverPath);
  return coverPath;
}

/** 上传图片到永久素材库，拿 thumb_media_id（草稿封面必须用它） */
async function uploadCover(coverPath) {
  const token = await getAccessToken();
  const buf = await fs.readFile(coverPath);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: 'image/png' }), 'cover.png');

  const res = await fetch(
    `${API}/cgi-bin/material/add_material?access_token=${token}&type=image`,
    { method: 'POST', body: form },
  );
  const j = await res.json();
  if (!j.media_id) {
    throw new Error(`封面素材上传失败：${j.errcode || ''} ${j.errmsg || '未知错误'}`);
  }
  return j.media_id;
}

/** 建草稿 */
async function addDraft({ title, digest, html, thumbMediaId, sourceUrl }) {
  const token = await getAccessToken();
  const payload = {
    articles: [
      {
        title: String(title || '').slice(0, 64),
        author: '小鱼来了',
        digest: String(digest || '').slice(0, 120),
        content: html,
        content_source_url: sourceUrl || '',
        thumb_media_id: thumbMediaId,
        need_open_comment: 0,
        only_fans_can_comment: 0,
      },
    ],
  };

  const res = await fetch(`${API}/cgi-bin/draft/add?access_token=${token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const j = await res.json();
  if (!j.media_id) {
    throw new Error(`建草稿失败：${j.errcode || ''} ${j.errmsg || '未知错误'}`);
  }
  return j.media_id;
}

/**
 * 一键推送到公众号草稿箱
 *
 * @param {object} article  getDailyArticle() 的返回值
 * @returns {{mediaId:string, coverPath:string, mode:string}}
 */
export async function pushToDraft(article) {
  if (!mpConfigured()) {
    const e = new Error('公众号 AppID / AppSecret 未配置');
    e.code = 'mp_not_configured';
    throw e;
  }
  if (!article || article.empty || !article.html) {
    const e = new Error('没有可推送的文章内容');
    e.code = 'mp_empty';
    throw e;
  }

  /*
   * 封面目录：日报用日期（data/mp/2026-12-03），
   * 单条信息用 listingId（data/mp/listing-<id>），互不覆盖。
   */
  const coverKey = article.coverKey || article.date;
  const dateDir = path.join(ROOT, 'data', 'mp', coverKey);
  const coverPath = await ensureCover(dateDir, article);
  const thumbMediaId = await uploadCover(coverPath);
  const mediaId = await addDraft({
    title: article.title,
    digest: article.digest,
    html: article.html,
    thumbMediaId,
    sourceUrl: article.content_source_url,
  });

  return { mediaId, coverPath, mode: 'draft' };
}

export default { pushToDraft };
