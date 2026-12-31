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
 *   默认只建草稿（「发表」由人到公众号后台点）。
 *   2026-12-31 起支持自动发布：建完草稿后调用 freepublish/submit（发布能力，非群发），
 *   公众号会生成永久文章链接并公开可见，无需人工去后台点「发表」。
 */
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT } from '../config.js';
import {
  getAccessToken, mpConfigured, accountCreds, configuredAccounts, MP_ACCOUNTS,
} from './mp-sync.js';

const execFileAsync = promisify(execFile);
const API = 'https://api.weixin.qq.com';

/**
 * 用脚本生成 900×383 封面。
 * mp-daily-cover.py 需要 <date-dir>/article.json 存在，所以先把文章落盘。
 *
 * @returns {Promise<{path:string, fallback:boolean, reason:string}>}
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

  if (!needRedraw) return { path: coverPath, fallback: false, reason: '' };

  await fs.rm(coverPath, { force: true });

  const script = path.join(ROOT, 'scripts', 'mp-daily-cover.py');
  try {
    await execFileAsync('python3', [script, '--date-dir', dateDir, '--title', article.title], {
      cwd: ROOT,
      timeout: 60000,
      maxBuffer: 4 * 1024 * 1024,
    });
    await fs.access(coverPath);
    return { path: coverPath, fallback: false, reason: '' };
  } catch (err) {
    /*
     * 兜底：服务器没装 Pillow（或 python3 不存在）时，别让整条推送死在这。
     * 用仓库里预置的通用封面顶上 —— 草稿照样建得出来，
     * 人在后台确认内容时换掉封面即可（比「推不进去」好得多）。
     */
    const fallback = path.join(ROOT, 'public', 'static', 'mp', 'default-cover.png');
    const hasFallback = await fs.access(fallback).then(() => true, () => false);
    if (!hasFallback) throw err;
    console.warn(
      `[mp-push] 封面生成失败（${String(err.message || err).split('\n')[0]}），改用通用封面 ${fallback}`,
    );
    return { path: fallback, fallback: true, reason: String(err.message || err).split('\n')[0] };
  }
}

/**
 * 客户端直接传封面（base64 PNG）。
 *
 * 为什么需要这条路：服务器上的封面是 python + Pillow 画的，
 * 一旦机器没装 Pillow（2026-12-08 就是），整个推送就卡在生成封面上。
 * 让调用方把画好的图直接发过来，服务器只负责上传，彻底绕开这个依赖。
 */
export async function saveCoverFromBase64(dateDir, b64) {
  const raw = String(b64 || '').replace(/^data:image\/\w+;base64,/, '');
  if (!raw) return '';
  const buf = Buffer.from(raw, 'base64');
  if (!buf.length) throw Object.assign(new Error('封面 base64 解析为空'), { code: 'mp_bad_cover' });
  if (buf.length > 10 * 1024 * 1024) {
    throw Object.assign(new Error('封面超过 10MB（微信上限）'), { code: 'mp_cover_too_big' });
  }
  // 只认 PNG/JPEG 魔数，别把别的文件传上去
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
  if (!isPng && !isJpg) {
    throw Object.assign(new Error('封面必须是 PNG 或 JPEG'), { code: 'mp_bad_cover' });
  }
  await fs.mkdir(dateDir, { recursive: true });
  const p = path.join(dateDir, isPng ? 'cover.png' : 'cover.jpg');
  await fs.writeFile(p, buf);
  return p;
}

/** 上传图片到永久素材库，拿 thumb_media_id（草稿封面必须用它） */
async function uploadCover(coverPath, account = 'service') {
  const token = await getAccessToken(false, account);
  const buf = await fs.readFile(coverPath);
  const isJpg = /\.jpe?g$/i.test(coverPath);
  const form = new FormData();
  form.append('media', new Blob([buf], { type: isJpg ? 'image/jpeg' : 'image/png' }), path.basename(coverPath));

  const res = await fetch(
    `${API}/cgi-bin/material/add_material?access_token=${token}&type=image`,
    { method: 'POST', body: form },
  );
  const j = await res.json();
  if (!j.media_id) {
    const e = new Error(`封面素材上传失败：${j.errcode || ''} ${j.errmsg || '未知错误'}`);
    e.code = 'mp_cover_upload_failed';
    e.errcode = j.errcode;
    throw e;
  }
  return j.media_id;
}

/** 建草稿 */
async function addDraft({ title, digest, html, thumbMediaId, sourceUrl, author }, account = 'service') {
  const token = await getAccessToken(false, account);
  const payload = {
    articles: [
      {
        title: String(title || '').slice(0, 64),
        author: String(author || '小鱼来了').slice(0, 8),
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
    const e = new Error(`建草稿失败：${j.errcode || ''} ${j.errmsg || '未知错误'}`);
    e.code = 'mp_draft_failed';
    e.errcode = j.errcode;
    e.hint = DRAFT_ERROR_HINTS[j.errcode] || '';
    throw e;
  }
  return j.media_id;
}

/** 常见错误码翻译成人话，直接给到调用方（管理端会显示） */
const DRAFT_ERROR_HINTS = {
  48001: '这个号没有草稿接口权限：未认证的公众号调不了 draft/add，需要认证（个人主体订阅号不支持）',
  40164: '服务器 IP 不在公众号 IP 白名单里，去「设置与开发 → 基本配置 → IP 白名单」加上',
  40001: 'access_token 无效（AppSecret 不对，或两个号的 token 串了）',
  40007: 'thumb_media_id 无效：封面素材没传成功，或用的不是本账号上传的素材',
  45009: '接口调用太频繁，等配额恢复',
  53404: '账号已被限制使用该接口（违规运营/未实名）',
};

/**
 * 一键推送到公众号草稿箱
 *
 * @param {object} article  getDailyArticle() 的返回值（title/digest/html/content_source_url）
 * @param {object} [opts]
 * @param {'service'|'sub'|'both'} [opts.account='service']  推到哪个号
 * @param {string} [opts.coverBase64]  客户端直接给封面（绕开服务器 Pillow）
 * @returns {{results:Array<{account,name,ok,mediaId?,error?,code?,errcode?}>, mediaId?:string, coverPath:string}}
 */
export async function pushToDraft(article, opts = {}) {
  if (!article || article.empty || !article.html) {
    const e = new Error('没有可推送的文章内容');
    e.code = 'mp_empty';
    throw e;
  }

  const wanted = opts.account === 'both' ? MP_ACCOUNTS.slice() : [opts.account || 'service'];
  const targets = wanted.filter((a) => {
    if (!MP_ACCOUNTS.includes(a)) return false;
    return true;
  });
  if (!targets.length) {
    const e = new Error(`account 只能是 service / sub / both（收到 ${opts.account}）`);
    e.code = 'mp_bad_account';
    throw e;
  }

  const ready = targets.filter((a) => mpConfigured(a));
  if (!ready.length) {
    const e = new Error(
      `公众号未配置：${targets.map((a) => (a === 'sub' ? '订阅号' : '服务号')).join('、')}都缺 AppID / AppSecret`,
    );
    e.code = 'mp_not_configured';
    e.status = configuredAccounts();
    throw e;
  }

  /*
   * 封面目录：日报用日期（data/mp/2026-12-03），
   * 单条信息用 listingId（data/mp/listing-<id>），互不覆盖。
   */
  const coverKey = article.coverKey || article.date;
  const dateDir = path.join(ROOT, 'data', 'mp', coverKey);

  let coverInfo;
  if (opts.coverBase64) {
    coverInfo = { path: await saveCoverFromBase64(dateDir, opts.coverBase64), fallback: false, reason: '' };
  } else {
    coverInfo = await ensureCover(dateDir, article);
  }
  const coverPath = coverInfo.path;

  const results = [];

  // 要求推、但没配密钥的号，也如实列出来（否则调用方以为两个号都成了）
  for (const a of targets) {
    if (ready.includes(a)) continue;
    results.push({
      account: a,
      name: a === 'sub' ? '订阅号' : '服务号',
      ok: false,
      code: 'mp_not_configured',
      error: a === 'sub'
        ? '订阅号未配置：服务器 .env 缺 WECHAT_SUB_APP_ID / WECHAT_SUB_APP_SECRET'
        : '服务号未配置：服务器 .env 缺 WECHAT_APP_ID / WECHAT_APP_SECRET',
      skipped: true,
    });
  }

  for (const account of ready) {
    const name = account === 'sub' ? '订阅号' : '服务号';
    try {
      const thumbMediaId = await uploadCover(coverPath, account);
      const mediaId = await addDraft(
        {
          title: article.title,
          digest: article.digest,
          html: article.html,
          thumbMediaId,
          sourceUrl: article.content_source_url,
          author: opts.author,
        },
        account,
      );
      results.push({ account, name, ok: true, mediaId });
    } catch (e) {
      results.push({
        account,
        name,
        ok: false,
        error: e.message,
        code: e.code || 'mp_push_failed',
        errcode: e.errcode,
        hint: e.hint || '',
      });
    }
  }

  const okOnes = results.filter((r) => r.ok);
  const out = {
    results,
    coverPath,
    // 用了通用兜底封面要如实回传，管理端好提示「记得换封面」
    coverFallback: coverInfo.fallback,
    coverFallbackReason: coverInfo.reason || '',
    mode: 'draft',
    mediaId: okOnes[0]?.mediaId,
  };

  // 一个都没成功 → 抛出去，让接口返回失败态（带上每个号的原因）
  if (!okOnes.length) {
    const e = new Error(
      results.map((r) => `${r.name}：${r.hint || r.error}`).join('；'),
    );
    e.code = results[0].code || 'mp_push_failed';
    e.results = results;
    throw e;
  }
  return out;
}

/**
 * 把草稿箱里的一篇草稿提交「发布」（freepublish/submit）—— 自动发布，不需要人到后台点发表。
 * 注意：这是「发布」不是「群发」；接口返回 publish_id，发布结果异步生效，可再用 getPublishStatus 查询。
 */
export async function publishDraft(account, mediaId) {
  if (!mediaId) {
    const e = new Error('缺少草稿 mediaId，无法发布');
    e.code = 'mp_no_media_id';
    throw e;
  }
  const token = await getAccessToken(false, account);
  const res = await fetch(`${API}/cgi-bin/freepublish/submit?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_id: String(mediaId) }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.errcode) {
    const e = new Error(j.errmsg || `公众号发布失败（HTTP ${res.status}）`);
    e.errcode = j.errcode;
    e.code = 'mp_publish_failed';
    e.hint = j.errcode === 48001 ? '这个号没有发布接口权限' : '';
    throw e;
  }
  return { publishId: String(j.publish_id || ''), msgDataId: String(j.msg_data_id || '') };
}

/** 查询 freepublish 发布状态（publish_status：0 成功 / 1 发布中 / 2 原创校验失败 / 3 常规失败 / 4 平台审核失败 / 5 发布成功） */
export async function getPublishStatus(account, publishId) {
  const token = await getAccessToken(false, account);
  const res = await fetch(`${API}/cgi-bin/freepublish/get?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publish_id: String(publishId) }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.errcode) {
    const e = new Error(j.errmsg || `查询发布状态失败（HTTP ${res.status}）`);
    e.errcode = j.errcode;
    throw e;
  }
  const item = (j.article_detail && Array.isArray(j.article_detail.item) && j.article_detail.item[0]) || {};
  return {
    publishId: String(j.publish_id || publishId),
    status: j.publish_status,
    failIdx: Array.isArray(j.fail_idx) ? j.fail_idx : [],
    articleUrl: item.article_url || '',
    articleId: item.article_id || '',
  };
}

export default { pushToDraft, saveCoverFromBase64, publishDraft, getPublishStatus };
