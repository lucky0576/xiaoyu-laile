/**
 * 把任意一条信息做成短视频（没有视频也能做）
 *
 * 用户需求：所有项目都可以制作成短视频 —— 但绝大多数信息只有图片和文字。
 * 所以这里用「封面图 + 标题 + 关键信息」合成竖版视频（不含二维码/联系电话）：
 *
 *   背景：封面图铺满 720x1280（等比放大 + 裁切），压暗一点让文字看得清
 *   上部：分类 / 城市 / 行业小标签
 *   中部：标题（自动折行，最多 4 行）
 *   下部：品牌条「小鱼来了 · 免费发布产业需求」
 *
 * 有视频的信息不走这里（那条路已经在 publish 时自动生成并烧好标题）。
 */

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import db from '../store/db.js';
import { config } from '../config.js';
import { httpError } from '../http/app.js';
import { listFiles, looksLikeDocImage, registerStoredFile } from './files.js';
import { ensureCoverForShort, resolveCoverPath } from './cover-auto.js';
import shortVideoProfileSvc from './short-video-profile.js';
import aigcLabel from './aigc-label.js';

const execFileAsync = promisify(execFile);

const W = 720;
const H = 1280;
const DURATION = 20; // 秒（默认 20 秒；发布页可选 20/40/60/90）
const FPS = 20;

/**
 * 每个视频的背景配色：按 类目 + 视频 ID 从多组配色中确定，避免所有片子一个颜色。
 * c0/c1 是渐变两端（作为底色/叠加色），accent 用在角标等强调元素。
 */
const VIDEO_PALETTES = {
  project: [['0B2A4A', '1E4E8C', '60A5FA'], ['14213D', '2B4C7E', '7DD3FC']],
  trade: [['063B36', '0F766E', '34D399'], ['0A3A4A', '0E7490', '22D3EE']],
  subsidy: [['4A2B0F', 'B45309', 'FBBF24'], ['3F1D0B', '9A3412', 'FB923C']],
  tech: [['2E1065', '6D28D9', 'C4B5FD'], ['3B0764', 'A21CAF', 'F0ABFC']],
  event: [['4C0519', 'BE123C', 'FB7185'], ['450A0A', 'B91C1C', 'FCA5A5']],
  contest: [['052E16', '15803D', '86EFAC'], ['064E3B', '047857', '6EE7B7']],
  invest: [['2E1065', '7E22CE', 'E9D5FF'], ['172554', '1D4ED8', '93C5FD']],
  bidding: [['1E293B', '334155', '94A3B8'], ['0F172A', '1E3A8A', '60A5FA']],
  other: [['0B2A4A', '1E4E8C', '60A5FA'], ['0B3B3C', '115E59', '5EEAD4']],
};
function pickVideoPalette(listing) {
  const cat = String((listing && listing.category) || 'other');
  const pool = VIDEO_PALETTES[cat] || VIDEO_PALETTES.other;
  const h = crypto.createHash('md5').update(String((listing && listing.id) || 'xyl')).digest();
  const row = pool[h[0] % pool.length];
  return { c0: row[0], c1: row[1], accent: row[2] };
}

const FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  'C:\\Windows\\Fonts\\msyh.ttc',
];

function cjkFont() {
  for (const p of FONT_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/** drawtext 参数里的路径要转义冒号与反斜杠 */
function escPath(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:');
}

/** 按字符宽度折行（CJK 算 1 个全宽，英文数字算 0.55） */
function wrapTitle(text, size, maxWidth) {
  const lines = [];
  let cur = '';
  let w = 0;
  for (const ch of String(text || '')) {
    const code = ch.codePointAt(0);
    const cw = code >= 0x2e80 ? size : /[A-Za-z0-9]/.test(ch) ? size * 0.56 : size * 0.34;
    if (w + cw > maxWidth && cur) {
      lines.push(cur);
      cur = ch;
      w = cw;
    } else {
      cur += ch;
      w += cw;
    }
    if (lines.length >= 4) break;
  }
  if (cur && lines.length < 4) lines.push(cur);
  return lines.length ? lines : ['（无标题）'];
}

async function ffmpegOk() {
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * AI 人像开头 / 结尾小段（720x1280, 20fps）
 *
 * 三段式的「开头」「结尾」都用用户自己的形象照片生成的人像；
 * 与正文共用同一套编码参数，方便后面直接 concat。
 */
async function renderAvatarSegment({ kind, avatar, coverPath, sceneBg = '', listingId, voice, voiceGender, stamp }) {
  const font = cjkFont();
  if (!font) throw httpError(500, '服务器缺少中文字体，暂时无法生成视频');
  const isIntro = kind === 'intro';
  const name = String(avatar.displayName || '小鱼来了用户').replace(/[\r\n]/g, ' ').slice(0, 20);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `svp-${kind}-${stamp}-`));
  const nameFile = path.join(work, 'name.txt');
  const subFile = path.join(work, 'sub.txt');
  fs.writeFileSync(nameFile, name, 'utf8');
  fs.writeFileSync(subFile, isIntro ? '为你分享这条产业信息' : '感谢观看', 'utf8');
  const out = path.join(work, `${kind}.mp4`);
  let audioFile = '';
  let ttsFile = '';
  try {
    if (voice) {
      if (isIntro && avatar.voicePath) {
        audioFile = avatar.voicePath;
      } else {
        const text = isIntro ? avatar.introText : avatar.outroText;
        if (text) {
          try {
            const ttsMod = await import('./tts.js');
            const t = await ttsMod.synthesize(text, { gender: voiceGender, seed: `${listingId}-${kind}` });
            if (t && t.path) {
              ttsFile = t.path;
              audioFile = t.path;
            }
          } catch { /* TTS 不可用时退化为无声 */ }
        }
      }
    }
    let audioDur = 0;
    if (audioFile) audioDur = Number(avatar.voiceDuration && isIntro && avatar.voicePath ? avatar.voiceDuration : 0) || (await shortVideoProfileSvc.probeDuration(audioFile)) || 0;
    const dur = audioFile ? Math.max(2.8, Math.min(15, audioDur + 0.4)) : 3.0;
    const hasSceneBg = Boolean(sceneBg && fs.existsSync(sceneBg));
    const bgSource = hasSceneBg ? sceneBg : coverPath;
    const bgArgs = bgSource && fs.existsSync(bgSource)
      ? ['-loop', '1', '-t', dur.toFixed(2), '-i', bgSource]
      : ['-f', 'lavfi', '-t', dur.toFixed(2), '-i', `color=c=0x0B2A4A:s=${W}x${H}:r=${FPS}`];
    const avArgs = ['-loop', '1', '-t', dur.toFixed(2), '-i', avatar.avatarPath];
    const audioArgs = audioFile
      ? ['-i', audioFile]
      : ['-f', 'lavfi', '-t', dur.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'];
    const vf = [
      hasSceneBg
        ? `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},eq=brightness=-0.26:saturation=0.92[bg]`
        : `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=26,eq=brightness=-0.30:saturation=0.85[bg]`,
      '[1:v]scale=520:520[av]',
      '[bg][av]overlay=(W-w)/2:220[withav]',
      `[withav]drawtext=fontfile='${escPath(font)}':text='AI 人像播报':fontcolor=white@0.92:fontsize=28:box=1:boxcolor=0xB45309@0.92:boxborderw=14:x=(w-text_w)/2:y=110,` +
        `drawtext=fontfile='${escPath(font)}':textfile='${escPath(nameFile)}':fontcolor=white:fontsize=52:x=(w-text_w)/2:y=800,` +
        `drawtext=fontfile='${escPath(font)}':textfile='${escPath(subFile)}':fontcolor=white@0.9:fontsize=28:x=(w-text_w)/2:y=890,` +
        `drawtext=fontfile='${escPath(font)}':text='小鱼来了 · AI 人像':fontcolor=white@0.85:fontsize=24:box=1:boxcolor=black@0.45:boxborderw=12:x=(w-text_w)/2:y=h-170,` +
        `drawtext=fontfile='${escPath(font)}':text='AI 生成':fontcolor=white:fontsize=28:box=1:boxcolor=0xB45309@0.92:boxborderw=14:x=28:y=54[out]`,
    ].join(';');
    const af = `[2:a]aresample=44100,aformat=channel_layouts=stereo,apad,atrim=0:${dur.toFixed(3)},asetpts=N/SR/TB,afade=t=in:st=0:d=0.1,afade=t=out:st=${Math.max(0, dur - 0.2).toFixed(2)}:d=0.15[a]`;
    await execFileAsync('ffmpeg', [
      '-y', '-loglevel', 'error',
      ...bgArgs, ...avArgs, ...audioArgs,
      '-filter_complex', `${vf};${af}`,
      '-map', '[out]', '-map', '[a]',
      '-t', dur.toFixed(2), '-r', String(FPS),
      '-c:v', 'libx264', '-crf', '27', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-threads', '2',
      '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-ac', '2',
      '-movflags', '+faststart', '-f', 'mp4', out,
    ], { timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
    if (!fs.existsSync(out) || !fs.statSync(out).size) throw httpError(500, 'AI 人像片段生成失败');
    return { path: out, duration: dur, cleanup: [work], ttsFile };
  } catch (err) {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ }
    if (ttsFile) { try { fs.unlinkSync(ttsFile); } catch { /* ignore */ } }
    throw err;
  }
}

/** 把 开头 + 正文 + 结尾 三段直接拼接；copy 失败时退回 concat 滤镜重编码 */
async function concatAvatarParts({ intro, contentPath, outro, stamp }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `svp-concat-${stamp}-`));
  const listFile = path.join(work, 'list.txt');
  const out = path.join(work, 'final.mp4');
  const list = [intro.path, contentPath, outro.path]
    .map((p) => `file '${String(p).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
  fs.writeFileSync(listFile, list + '\n', 'utf8');
  try {
    await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', out], { timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
  } catch {
    await execFileAsync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', intro.path, '-i', contentPath, '-i', outro.path,
      '-filter_complex', '[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]',
      '-map', '[v]', '-map', '[a]', '-r', String(FPS),
      '-c:v', 'libx264', '-crf', '27', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-threads', '2',
      '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out,
    ], { timeout: 240000, maxBuffer: 4 * 1024 * 1024 });
  }
  if (!fs.existsSync(out) || !fs.statSync(out).size) throw httpError(500, 'AI 人像视频拼接失败');
  return { path: out, cleanup: [work] };
}

/**
 * 找到这条信息能用作底图的图片（跳过证件/名片/营业执照）
 */
function coverImageOf(listing) {
  const records = listFiles(listing.files || []);
  const images = records.filter((f) => f && f.kind === 'image' && !looksLikeDocImage(f));
  const chosen = images[0] || records.find((f) => f && f.kind === 'image');
  return chosen || null;
}

/* ------------------------------------------------------------------ */
/* 动态背景（多底图轮播 + 慢推拉 + 交叉淡化，2026-12-31）                  */
/* ------------------------------------------------------------------ */
function bgSeedOf(s) {
  let h = 0;
  for (const ch of String(s || 'xyl')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

/** 用 ffmpeg gradients 生成一张与当前视频配色一致的品牌渐变底图（720x1280） */
async function makeGradientBg(palette, outPath, variant = 0) {
  const { c0, c1, accent } = palette || {};
  const seq =
    variant === 1
      ? [c1, c0, accent, c1]
      : variant === 2
        ? [c0, accent, c1, c0]
        : [c0, c1, accent, c0];
  await execFileAsync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi',
      '-i', `gradients=s=${W}x${H}:c0=0x${seq[0]}:c1=0x${seq[1]}:c2=0x${seq[2]}:c3=0x${seq[3]}:x0=0:y0=0:x1=${W}:y1=${H}:nb_colors=4:duration=1:speed=0.00001`,
      '-frames:v', '1', outPath,
    ],
    { timeout: 30000 },
  );
  return fs.existsSync(outPath) && fs.statSync(outPath).size > 2000;
}

/**
 * 生成动态背景视频：项目图片（最多 4 张）+ 品牌渐变底图补齐到至少 3 张，
 * 每段 5.5–10 秒、慢推拉（Ken Burns）、段间 0.8 秒交叉淡化。
 * @returns {Promise<{path:string, cleanup:string[]}|null>} 失败返回 null（调用方回退静态底图）
 */
async function buildDynamicBackground({ images = [], total = 20, seed = '', palette = null } = {}) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mkts-bg-'));
  try {
    const pool = [];
    const seen = new Set();
    for (const p of images) {
      if (!p || seen.has(p)) continue;
      if (!/\.(png|jpe?g|webp|bmp)$/i.test(String(p))) continue;
      try {
        if (fs.existsSync(p) && fs.statSync(p).size > 2000) {
          seen.add(p);
          pool.push(p);
        }
      } catch {
        /* ignore */
      }
      if (pool.length >= 4) break;
    }
    /* 不足 3 张时用当前视频配色的渐变底图补齐，保证整条视频背景一定会变化 */
    let guard = 0;
    while (pool.length < 3 && guard < 2) {
      const g = path.join(work, `grad-${pool.length}.png`);
      try {
        if (await makeGradientBg(palette, g, guard % 3)) pool.push(g);
      } catch {
        /* ignore */
      }
      guard += 1;
    }
    if (pool.length < 2) throw new Error('可用底图不足 2 张');

    const fade = 0.8;
    const segDur = Math.min(10, Math.max(5.5, total / 5.5));
    const nSeg = Math.max(2, Math.ceil((total - fade) / (segDur - fade)));
    const seq = Array.from({ length: nSeg }, (_, i) => pool[i % pool.length]);
    const args = ['-y', '-loglevel', 'error'];
    const filters = [];
    for (let i = 0; i < seq.length; i += 1) {
      args.push('-loop', '1', '-t', segDur.toFixed(2), '-r', String(FPS), '-i', seq[i]);
      filters.push(
        `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` +
          `zoompan=z='min(zoom+0.0006,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},setsar=1,format=yuv420p[v${i}]`,
      );
    }
    let last = 'v0';
    for (let i = 1; i < seq.length; i += 1) {
      const offset = (i * (segDur - fade)).toFixed(2);
      filters.push(`[${last}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset}[x${i}]`);
      last = `x${i}`;
    }
    const out = path.join(work, 'bg.mp4');
    args.push(
      '-filter_complex', filters.join(';'),
      '-map', `[${last}]`,
      '-t', total.toFixed(2),
      '-r', String(FPS),
      '-c:v', 'libx264', '-crf', '24', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-threads', '2',
      '-an', '-movflags', '+faststart',
      out,
    );
    await execFileAsync('ffmpeg', args, { timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(out) || fs.statSync(out).size < 2000) throw new Error('动态背景输出为空');
    return { path: out, cleanup: [work] };
  } catch (err) {
    try {
      fs.rmSync(work, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    console.warn('[make-short] 动态背景生成失败，回退静态底图:', err?.message || err);
    return null;
  }
}

/**
 * 生成视频文件并登记为附件
 * @param {object} p
 * @param {object} p.listing 信息（新闻也能传：只要有 id/title/subtitle/text）
 * @param {object} p.user 发布者
 * @param {string} p.baseUrl 站点地址（保留参数，视频已不含二维码）
 * @param {number} p.seconds 目标时长：20 / 40 / 60 / 90（默认 20）
 * @param {boolean} p.voice 是否配旁白（默认 true）
 * @param {string} [p.coverPathOverride] 指定底图本地路径（新闻用封面图时传）
 * @returns {Promise<{record:object, width:number, height:number, duration:number, voiceApplied:boolean}|null>}
 */
export async function renderListingVideo({
  listing,
  user,
  baseUrl = '',
  seconds = DURATION,
  voice = true,
  voiceGender = 'auto',
  blurCover = false,
  coverPathOverride = '',
  avatarProfileOverride = undefined,
  sceneOverride = '',
  extraBgPaths = [],
}) {
  if (!listing) return null;
  const avatarProfile = avatarProfileOverride !== undefined
    ? avatarProfileOverride
    : shortVideoProfileSvc.getActiveAvatar(listing.ownerId || user?.id || '');
  const effectiveScene = shortVideoProfileSvc.normalizeScene(sceneOverride || avatarProfile?.scene || 'auto');
  const sceneBgPath = shortVideoProfileSvc.sceneBackgroundPath(effectiveScene);
  const effectiveVoiceGender = voiceGender === 'auto' && avatarProfile?.voiceGender && ['male', 'female'].includes(avatarProfile.voiceGender)
    ? avatarProfile.voiceGender
    : voiceGender;
  if (!(await ffmpegOk())) throw httpError(500, '服务器缺少 ffmpeg，暂时无法生成视频');
  const font = cjkFont();
  if (!font) throw httpError(500, '服务器缺少中文字体，暂时无法生成视频');

  const title = String(listing.title || '').trim() || '小鱼来了';
  const cover = coverPathOverride ? { path: coverPathOverride } : coverImageOf(listing);
  /*
   * 没有封面不再报错。
   * 用户要求「没有封面就自动生成」：上层会先自动配图；
   * 万一自动配图也失败，这里用纯色品牌底图兜底，保证短视频一定能生成。
   */
  const hasCover = Boolean(cover && cover.path && fs.existsSync(cover.path));
  const isBidding = listing.category === 'bidding' || Boolean(listing.bidding);
  const palette = pickVideoPalette(listing);

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const tmpTitle = path.join(os.tmpdir(), `mkts-${stamp}.txt`);
  const tmpOut = path.join(os.tmpdir(), `mkts-${stamp}.mp4`);
  let ttsFile = null;
  const extraCleanup = [];

  /*
   * 视频里不出现联系方式 / 二维码（用户 2026-11 要求）
   *   · 标题、城市行业行、旁白里如果带手机号，统一抹掉
   *   · 不再生成和叠加二维码
   *   · 旁白不再提「扫码」
   */
  const sanitize = (s) =>
    String(s || '')
      .replace(/1[3-9]\d{9}/g, '')
      .replace(/(?:\+?86[-\s]?)?1[3-9]\d{9}/g, '')
      .replace(/\b\d{3,4}[-—]\d{7,8}\b/g, '')
      .replace(/扫码[^，。；、]*[，。；、]?/g, '')
      .replace(/二维码[^，。；、]*[，。；、]?/g, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

  try {
    /* 标题分两段：主标题按 46px 折行，最多 4 行 */
    let videoTitle = sanitize(title) || '小鱼来了';
    if (isBidding) {
      videoTitle = videoTitle
        .replace(/[\u200b-\u200d\ufeff]/g, '')
        .replace(/[（(]?(交易|招标|中标|更正|答疑|结果|采购|成交)公告[）)]?$/g, '')
        .trim() || '招投标公告';
    }
    const titleLines = wrapTitle(videoTitle, 46, W - 120);
    fs.writeFileSync(tmpTitle, titleLines.join('\n'), 'utf8');

    const cityName = (listing.cities || [])[0];
    const city = typeof cityName === 'string' ? cityName : cityName?.name || '';
    const industry = (listing.industries || [])[0];
    const ind = typeof industry === 'string' ? industry : industry?.name || '';
    // 「其他」这种占位值不要写进视频，显得敷衍
    const metaParts = [city, ind]
      .map((v) => String(v || '').trim())
      .filter((v) => v && !/^其他/.test(v));
    const metaLine = sanitize(metaParts.join(' · ')) || '小鱼来了 · 产业信息';

    /* ---------- 旁白（不提扫码，不带电话） ---------- */
    let audioDuration = 0;
    let voiceApplied = false;
    let voiceAppliedGender = 'none';
    if (voice) {
      try {
        const ttsMod = await import('./tts.js');
        let narration;
        if (isBidding) {
          const b = listing.bidding || {};
          const region = b.region || city || '浙江';
          const shortTitle = String(videoTitle || '')
            .replace(/^[^｜|]{1,8}[｜|]/, '')
            .slice(0, 26);
          const parts = [
            `${region}招投标新闻`,
            shortTitle,
            b.budget ? `预算${b.budget}` : '',
            b.bidDeadline ? `投标截止${b.bidDeadline}` : '',
            '小鱼来了，产业信息播报。',
          ];
          narration = sanitize(parts.filter(Boolean).join('。')).replace(/。+/g, '。');
        } else {
          narration = sanitize(
            [videoTitle, metaLine, '上小鱼来了，免费发布产业需求。'].filter(Boolean).join('。'),
          ).replace(/。+/g, '。');
        }
        /* 显式标识（音频模态）：旁白开头播报，提示内容由人工智能生成 */
        narration = `本视频由人工智能生成。${narration}`.replace(/。+/g, '。');
        const t = await ttsMod.synthesize(narration, { gender: effectiveVoiceGender, seed: listing.id });
        if (t && t.path) {
          ttsFile = t.path;
          audioDuration = t.duration || 0;
          voiceApplied = true;
          voiceAppliedGender = t.gender || 'female';
        }
      } catch {
        /* TTS 不可用就退化成无声视频 */
      }
    }

    /*
     * 时长：至少是用户选的秒数；如果旁白更长，就顺延到旁白结束 +1 秒，
     * 否则语音会被硬切掉半句。
     */
    const target = Math.max(Number(seconds) || DURATION, voiceApplied ? Math.ceil(audioDuration) + 1 : 0);
    const total = Math.min(Math.max(target, 5), 90);

    /*
     * 动态背景（2026-12-31 用户要求「项目发布的短视频背景要变换一下」）：
     * 项目图片 + 同配色渐变底图轮播，每段慢推拉、段间交叉淡化；
     * 失败时回退下面的静态「封面模糊 + 渐变叠加」底图。
     */
    const bgVideo = await buildDynamicBackground({
      images: [...(blurCover ? [] : [hasCover ? cover.path : '']), ...extraBgPaths],
      total,
      seed: listing.id || title,
      palette,
    });
    if (bgVideo) extraCleanup.push(...bgVideo.cleanup);

    const gradFilter = `gradients=s=${W}x${H}:r=${FPS}:d=${total}:c0=0x${palette.c0}:c1=0x${palette.c1}:x0=0:y0=0:x1=${W}:y1=${H}`;
    const bgFilter = bgVideo
      ? `[0:v]eq=brightness=-0.12:saturation=0.95,drawbox=x=0:y=0:w=iw:h=ih:color=black@0.22:t=fill[bg]`
      : hasCover
      ? `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},${blurCover ? 'gblur=sigma=28,eq=brightness=-0.2:saturation=0.85' : 'gblur=sigma=16,eq=brightness=-0.14:saturation=0.85'}[bgimg];${gradFilter}[grad];[bgimg][grad]blend=all_mode=normal:all_opacity=0.55[bg]`
      : `${gradFilter}[bg]`;
    const filter = [
      // 背景：动态轮播底图；无动态背景时退回「封面模糊 + 按类目/视频ID变化的双色渐变」
      bgFilter,
      // 新闻播报顶栏（招投标）
      ...(isBidding
        ? [
            `[bg]drawtext=fontfile=${escPath(font)}:text='小鱼来了 · 新闻播报':fontcolor=white:fontsize=30:` +
              `box=1:boxcolor=0x${palette.accent}@0.92:boxborderw=16:x=(w-text_w)/2:y=90[newstag]`,
          ]
        : []),
      // 标题（居中偏上）
      `[${isBidding ? 'newstag' : 'bg'}]drawtext=fontfile=${escPath(font)}:textfile=${escPath(tmpTitle)}:fontcolor=white:fontsize=46:line_spacing=16:` +
        `box=1:boxcolor=black@0.42:boxborderw=26:x=(w-text_w)/2:y=h*0.30[withtitle]`,
      // 城市 / 行业 / 来源 小字
      `[withtitle]drawtext=fontfile=${escPath(font)}:text='${(isBidding ? `${(listing.bidding || {}).region || ''} · ${(listing.bidding || {}).projectType || '招投标'}` : metaLine).replace(/'/g, '')}':fontcolor=white@0.85:fontsize=30:` +
        `x=(w-text_w)/2:y=h*0.30+h*0.20[t2]`,
      // 底部品牌条（无二维码、无联系方式）
      `[t2]drawtext=fontfile=${escPath(font)}:text='${isBidding ? '小鱼来了 · 浙江招投标专题' : '小鱼来了 · 免费发布产业需求'}':fontcolor=white@0.92:fontsize=28:` +
        `box=1:boxcolor=black@0.5:boxborderw=16:x=(w-text_w)/2:y=h-220,` +
        // 显式标识（视频模态）：画面左上角常驻「AI 生成」
        `drawtext=fontfile=${escPath(font)}:text='AI 生成':fontcolor=white:fontsize=30:box=1:boxcolor=0x${palette.accent}@0.92:boxborderw=16:x=28:y=54[out]`,
    ].join(';') + ';[1:a]apad[aout]';

    const args = ['-y', '-loglevel', 'error'];
    if (bgVideo) {
      args.push('-i', bgVideo.path);
    } else if (hasCover) {
      args.push('-loop', '1', '-i', cover.path);
    } else {
      // 纯色品牌底图（720x1280），不需要任何图片素材
      args.push('-f', 'lavfi', '-t', String(total), '-i', `color=c=0x${palette.c0}:s=${W}x${H}:r=${FPS}`);
    }
    if (voiceApplied && ttsFile) {
      args.push('-i', ttsFile);
    } else {
      args.push('-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
    }
    args.push(
      '-filter_complex', filter,
      '-map', '[out]', '-map', '[aout]',
      '-t', String(total), '-r', String(FPS),
      '-c:v', 'libx264', '-crf', '27', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-threads', '2',
      '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-ac', '2', '-shortest',
      '-movflags', '+faststart', '-f', 'mp4', tmpOut,
    );
    await execFileAsync('ffmpeg', args, { timeout: 180000, maxBuffer: 4 * 1024 * 1024 });

    if (!fs.existsSync(tmpOut)) throw httpError(500, '视频生成失败');
    if (!fs.statSync(tmpOut).size) throw httpError(500, '视频生成失败（空文件）');

    let finalPath = tmpOut;
    let finalDuration = total;
    let avatarApplied = false;
    let avatarTimeline = null;
    if (avatarProfile && avatarProfile.avatarPath && fs.existsSync(avatarProfile.avatarPath)) {
      try {
        const introPart = await renderAvatarSegment({
          kind: 'intro',
          avatar: avatarProfile,
          coverPath: hasCover ? cover.path : '',
          sceneBg: sceneBgPath,
          listingId: listing.id,
          voice,
          voiceGender: effectiveVoiceGender,
          stamp,
        });
        extraCleanup.push(...introPart.cleanup);
        if (introPart.ttsFile) extraCleanup.push(introPart.ttsFile);
        const outroPart = await renderAvatarSegment({
          kind: 'outro',
          avatar: avatarProfile,
          coverPath: hasCover ? cover.path : '',
          sceneBg: sceneBgPath,
          listingId: listing.id,
          voice,
          voiceGender: effectiveVoiceGender,
          stamp,
        });
        extraCleanup.push(...outroPart.cleanup);
        if (outroPart.ttsFile) extraCleanup.push(outroPart.ttsFile);
        const merged = await concatAvatarParts({ intro: introPart, contentPath: tmpOut, outro: outroPart, stamp });
        extraCleanup.push(...merged.cleanup);
        finalPath = merged.path;
        finalDuration = Number((introPart.duration + total + outroPart.duration).toFixed(2));
        avatarApplied = true;
        avatarTimeline = { intro: introPart.duration, content: total, outro: outroPart.duration };
      } catch (err) {
        // 人像片段合成失败不能拖垮整条视频：退回普通版，用户在设置页可重新生成人像后再试
        console.warn('[make-short] AI 人像片段合成失败，回退普通版:', err?.message || err);
        finalPath = tmpOut;
        finalDuration = total;
        avatarApplied = false;
        avatarTimeline = null;
      }
    }

    if (!fs.existsSync(finalPath)) throw httpError(500, '视频生成失败');
    const st = fs.statSync(finalPath);
    if (!st.size) throw httpError(500, '视频生成失败（空文件）');

    /*
     * AIGC 隐式标识（《人工智能生成合成内容标识办法》/ GB 45438-2025）：
     * 在最终 MP4 容器写入 AIGC 元数据（Label=1、服务提供者、内容编号等），
     * 写入并 ffprobe 校验通过后才登记入库；入库后补记后台台账（含存储路径与 SHA-256）。
     */
    const aigcInfo = await aigcLabel.prepareVideoAigc(finalPath, { avatarApplied });

    const record = await registerStoredFile({
      srcPath: finalPath,
      name: `项目短视频-${listing.id.slice(-6)}${avatarApplied ? '-AI人像' : ''}.mp4`,
      mime: 'video/mp4',
      opts: { extract: false, ownerId: user?.id || '', listingId: listing.id },
    });

    try {
      await aigcLabel.logVideoGenerated({
        ...aigcInfo,
        fileId: record.id,
        fileName: record.name,
        filePath: record.path,
        url: record.url,
        listingId: listing.id,
        userId: user?.id || listing.ownerId || '',
      });
    } catch (err) {
      console.warn('[make-short] AIGC 台账写入失败:', err?.message || err);
    }

    return {
      record,
      width: W,
      height: H,
      duration: finalDuration,
      voiceApplied,
      voiceGender: voiceApplied ? voiceAppliedGender : 'none',
      avatarApplied,
      avatarTimeline,
      scene: avatarApplied ? effectiveScene : '',
    };
  } finally {
    for (const p of [...extraCleanup, tmpTitle, tmpOut, ttsFile]) {
      if (!p) continue;
      try {
        fs.rmSync(p, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * 给信息生成短视频并创建 feed（同一信息只保留一条自动短视频）
 * @param {object} p
 * @param {object} p.listing
 * @param {object} p.user
 * @param {string} p.baseUrl
 * @param {number} p.seconds 20 / 40 / 60 / 90
 * @param {boolean} p.voice 是否配旁白
 */
export async function makeShortForListing({ listing, user, baseUrl = '', seconds = DURATION, voice = true, voiceGender = 'auto', force = false, scene = '' }) {
  const feedsCol = db.collection('feeds');
  const ownerId = listing.ownerId || user?.id || '';
  const avatarProfile = shortVideoProfileSvc.getActiveAvatar(ownerId);
  const effectiveScene = shortVideoProfileSvc.normalizeScene(scene || avatarProfile?.scene || 'auto');
  const avatarVersion = avatarProfile ? `${avatarProfile.updatedAt}|${effectiveScene}` : '';
  const existing = feedsCol.findOne(
    (f) => f.listingId === listing.id && f.type === 'short' && f.autoMade,
  );
  // 已有视频：如果用户的 AI 人像设置没变（并且不是强制重生成），直接复用
  if (existing && !force && String(existing.avatarProfileVersion || '') === avatarVersion) {
    return {
      feed: existing,
      existed: true,
      voiceApplied: Boolean(existing.voiceApplied),
      voiceGender: existing.voiceGender || 'none',
      duration: existing.durationSec,
      avatarApplied: Boolean(existing.avatarApplied),
    };
  }

  /*
   * 没有封面就自动配一张 —— 用户要求「生成短视频，如果没有封面，自动配图」。
   * 顺序：已有图片附件 → 已有 coverUrl 对应的本地文件 → 自动配图（网络图 → 本地卡片）
   * 配好后回写 listing.coverUrl / coverFileId，列表页也能看到。
   */
  /*
   * 视频底图的选法（2026-11 修正「文字出现在外面」）：
   *
   * 之前会直接拿 listing.coverUrl 当底图，但封面是自动配图时，
   * 封面本身已经把大标题烧进图里（那是给列表页看的），
   * 视频又画一遍标题 → 画面里出现两套字，而且封面上的大字被裁到两侧，
   * 就是用户看到的「文字出现在外面」。
   *
   * 现在：
   *   · 用户自己上传的图片附件 → 直接用（没有烧字）
   *   · 自动配图封面（role=auto-cover / auto-cover-plain）→ 重新生成一份「无字底图」
   *   · 实在没有就退化成模糊底图（gblur），保证不出现第二套字
   */
  let coverPath = '';
  let blurCover = false;
  let coverRecordId = '';
  const coverCleanup = [];
  const imgRecs = [];
  try {
    for (const id of listing.files || []) {
      const rec = db.collection('files').get(id);
      if (rec && (rec.kind === 'image' || looksLikeDocImage(rec)) && rec.path && !rec.titleBurned) {
        imgRecs.push(rec);
      }
    }
  } catch {
    /* ignore */
  }

  if (!imgRecs.length && listing.coverUrl) {
    // 判断这个封面是不是我们自己合成的（合成封面带标题，不能当视频底图）
    let role = '';
    try {
      const rec = db.collection('files').findOne((f) => f && f.url === listing.coverUrl);
      role = rec?.role || '';
    } catch {
      /* ignore */
    }
    if (role === 'auto-cover' || role === 'auto-cover-plain') {
      coverPath = '';
      blurCover = false;
    } else {
      coverPath = resolveCoverPath(listing.coverUrl, listing.coverFileId);
    }
  }

  if (!coverPath && !imgRecs.length) {
    const gen = await ensureCoverForShort({
      title: listing.title,
      category: listing.category || 'project',
      city: (listing.cities || [])[0] || '',
      industry: (listing.industries || [])[0] || '',
      kindLabel: '',
      ownerId: listing.ownerId,
      refId: listing.id,
    });
    if (gen) {
      // 视频用「无字底图」，封面存「带标题的图」
      coverPath = gen.videoPath || gen.path;
      coverRecordId = gen.record?.id || '';
      coverCleanup.push(...(gen.cleanup || []));
      // 只有原本没有封面时才回写，避免把用户已有的封面换掉
      if (!listing.coverUrl) {
        try {
          db.collection('listings').update(listing.id, {
            coverUrl: gen.record.url,
            coverFileId: gen.record.id,
          });
          listing.coverUrl = gen.record.url;
          listing.coverFileId = gen.record.id;
        } catch {
          /* ignore */
        }
      }
    } else if (listing.coverUrl) {
      // 自动配图失败但有旧封面 → 用旧封面，但让它糊掉，避免重复字
      coverPath = resolveCoverPath(listing.coverUrl, listing.coverFileId);
      blurCover = Boolean(coverPath);
    }
  }

  /* 自动配图全都失败时：本地生成一张纯色底图，视频照样能出 */
  if (!coverPath) {
    try {
      const bg = path.join(os.tmpdir(), `shortplain-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`);
      await execFileAsync(
        'ffmpeg',
        ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0x${pickVideoPalette(listing).c0}:s=${W}x${H}`, '-frames:v', '1', bg],
        { timeout: 30000 },
      );
      if (fs.existsSync(bg) && fs.statSync(bg).size > 1000) {
        coverPath = bg;
        coverCleanup.push(bg);
      }
    } catch {
      /* renderListingVideo 内部还有纯色兜底 */
    }
  }

  /*
   * 项目还没有封面：顺手生成一张「带标题」的封面写回项目，
   * 列表页 / 详情页也不再是空白（用户要求封面自动生成）。
   */
  if (!listing.coverUrl) {
    try {
      const coverMod = await import('./cover.js');
      const firstCity = (listing.cities || [])[0];
      const firstInd = (listing.industries || [])[0];
      const c = await coverMod.generateCoverFile({
        title: listing.title,
        category: listing.category || 'project',
        city: typeof firstCity === 'string' ? firstCity : firstCity?.name || '',
        industry: typeof firstInd === 'string' ? firstInd : firstInd?.name || '',
        kindLabel: listing.typeName || '',
      });
      if (c && c.url) {
        db.collection('listings').update(listing.id, { coverUrl: c.url, coverFileId: c.id });
        listing.coverUrl = c.url;
        listing.coverFileId = c.id;
        coverRecordId = coverRecordId || c.id;
      }
    } catch {
      /* 封面补不上不影响视频生成 */
    }
  }

  let made = null;
  try {
    made = await renderListingVideo({
      listing,
      user,
      baseUrl,
      seconds,
      voice,
      voiceGender,
      coverPathOverride: coverPath,
      blurCover,
      extraBgPaths: imgRecs.map((r) => r && r.path).filter(Boolean),
      avatarProfileOverride: avatarProfile,
      sceneOverride: effectiveScene,
    });
  } finally {
    for (const p of coverCleanup) {
      try {
        fs.unlinkSync(p);
      } catch {
        /* ignore */
      }
    }
  }
  if (!made) throw httpError(500, '视频生成失败');

  const feedsSvc = await import('./feeds.js');
  const extra = {
    autoMade: true,
    autoMadeAt: new Date().toISOString(),
    voiceApplied: Boolean(made.voiceApplied),
    voiceGender: made.voiceGender || 'none',
    durationSec: made.duration,
    avatarApplied: Boolean(made.avatarApplied),
    avatarScene: made.scene || '',
    avatarProfileVersion: avatarVersion,
    avatarTimeline: made.avatarTimeline || null,
  };
  let feed;
  if (existing) {
    // 已有自动短视频（例如用户刚设置/更新了 AI 人像）：更新同一条 feed，不产生重复卡
    const oldFileId = existing.fileId;
    feed = feedsSvc.updateFeed(existing.id, user, {
      fileId: made.record.id,
      coverFileId: coverRecordId || existing.coverFileId || listing.coverFileId || '',
      title: String(listing.title || '').slice(0, 80) || existing.title,
      subtitle: String(listing.subtitle || '').slice(0, 120),
      description: String(listing.text || '').slice(0, 300),
    }) || existing;
    feedsCol.update(existing.id, extra);
    try {
      const filesMod = await import('./files.js');
      if (oldFileId && oldFileId !== made.record.id) filesMod.deleteFile(oldFileId);
    } catch { /* ignore */ }
    feed = feedsCol.get(existing.id) || feed;
  } else {
    feed = await feedsSvc.createFeed({
      user,
      body: {
        type: 'short',
        title: String(listing.title || '').slice(0, 80) || '项目短视频',
        subtitle: String(listing.subtitle || '').slice(0, 120),
        description: String(listing.text || '').slice(0, 300),
        listingId: listing.id,
        coverFileId: coverRecordId || listing.coverFileId || '',
        tags: ['项目视频', 'AI生成'],
        featured: true,
      },
      files: [made.record],
    });
    feed = feedsCol.update(feed.id, extra) || feed;
  }
  try {
    db.collection('listings').update(listing.id, {
      shortVideoUrl: (made.record && made.record.url) || '',
      shortVideoFeedId: feed.id,
    });
  } catch { /* 不影响短视频本身 */ }
  return {
    feed,
    existed: Boolean(existing),
    regenerated: Boolean(existing),
    voiceApplied: Boolean(made.voiceApplied),
    voiceGender: made.voiceGender || 'none',
    duration: made.duration,
    avatarApplied: Boolean(made.avatarApplied),
  };
}

/**
 * 新闻资讯 → 短视频
 *
 * 和项目的区别：
 *   · 素材是 news（title/summary/text/coverUrl/attachments）
 *   · 视频里不出现二维码和联系方式
 *   · 封面优先用资讯自己的封面图；没有就本地生成一张资讯卡片
 */
export async function makeShortFromNews({ news, user, baseUrl = '', seconds = 20, voice = true, voiceGender = 'auto', scene = '' }) {
  if (!news) throw httpError(404, '资讯不存在');
  const feedsCol = db.collection('feeds');
  const existing = feedsCol.findOne((f) => f.newsId === news.id && f.type === 'short' && f.autoMade);
  if (existing) return { feed: existing, existed: true, voiceApplied: Boolean(existing.voiceApplied) };

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let coverPath = '';
  const tmpCover = [];
  try {
    /* 1. 资讯自己的封面图（本地文件或外链） */
    coverPath = resolveCoverPath(news.coverUrl, '');
    const coverUrl = String(news.coverUrl || '').trim();
    if (!coverPath && coverUrl && /^https?:\/\//i.test(coverUrl)) {
      // 外链封面：下载到临时文件
      try {
        const res = await fetch(coverUrl, { signal: AbortSignal.timeout(20000) });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          const p = path.join(os.tmpdir(), `newscov-${stamp}.img`);
          fs.writeFileSync(p, buf);
          coverPath = p;
          tmpCover.push(p);
        }
      } catch {
        /* ignore */
      }
    }

    /*
     * 2. 没有封面：自动配图（网络图优先，失败用本地卡片）
     *    配好的图会登记为文件并回写 news.coverUrl，资讯列表/详情也能看到。
     */
    if (!coverPath) {
      const gen = await ensureCoverForShort({
        title: news.title,
        category: 'news',
        city: '',
        industry: '',
        kindLabel: '资讯',
        ownerId: news.authorId || '',
        refId: news.id,
      });
      if (gen) {
        coverPath = gen.videoPath || gen.path;
        tmpCover.push(...(gen.cleanup || []));
        try {
          db.collection('news').update(news.id, {
            coverUrl: gen.record.url,
            coverFileId: gen.record.id,
          });
          news.coverUrl = gen.record.url;
        } catch {
          /* ignore */
        }
      }
    }
    if (!coverPath) throw httpError(500, '没有可用封面，自动配图也失败了');

    const qrText = `${String(baseUrl || `https://${config.siteDomain}`).replace(/\/+$/, '')}/#/news/${news.id}`;
    const made = await renderListingVideo({
      listing: {
        id: news.id,
        ownerId: news.authorId || user?.id || '',
        title: news.title,
        subtitle: news.summary || '',
        text: news.text || '',
        files: [],
      },
      user,
      baseUrl,
      seconds,
      voice,
      voiceGender,
      coverPathOverride: coverPath,
      sceneOverride: scene,
    });
    if (!made) throw httpError(500, '视频生成失败');

    const feedsSvc = await import('./feeds.js');
    const feed = await feedsSvc.createFeed({
      user,
      body: {
        type: 'short',
        title: String(news.title || '').slice(0, 80) || '资讯短视频',
        subtitle: String(news.summary || '').slice(0, 120),
        description: String(news.text || '').slice(0, 300),
        coverFileId: '',
        tags: ['资讯视频', 'AI生成'],
        featured: true,
      },
      files: [made.record],
    });
    feedsCol.update(feed.id, {
      autoMade: true,
      autoMadeAt: new Date().toISOString(),
      newsId: news.id,
      voiceApplied: Boolean(made.voiceApplied),
      voiceGender: made.voiceGender || 'none',
      durationSec: made.duration,
    });
    return {
      feed,
      existed: false,
      voiceApplied: Boolean(made.voiceApplied),
      voiceGender: made.voiceGender || 'none',
      duration: made.duration,
      avatarApplied: Boolean(made.avatarApplied),
    };
  } finally {
    for (const p of tmpCover) {
      try {
        fs.unlinkSync(p);
      } catch {
        /* ignore */
      }
    }
  }
}

export default { renderListingVideo, makeShortForListing, makeShortFromNews };
