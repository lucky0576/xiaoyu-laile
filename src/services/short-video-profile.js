/**
 * 个人 AI 人像 / 短视频设置
 *
 * 用途：
 *   · 用户在「我的 → 短视频设置」上传个人形象照片 + 语音
 *   · 服务端生成专属 AI 人像（avatar PNG，用于短视频开头和结尾）
 *   · 之后用户给自己发布的信息生成短视频时，走「开头 + 内容 + 结尾」三段式
 *
 * 存储：short_video_profiles 集合，一条用户一条记录。
 * 照片 / 语音 / 人像 都是 files 集合里的普通文件，通过 fileId 关联；
 * 公开接口只返回 file 的 url，不返回服务器路径。
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import db, { newId } from '../store/db.js';
import { httpError } from '../http/app.js';
import { getFile, registerStoredFile, deleteFile } from './files.js';

const execFileAsync = promisify(execFile);
const profiles = () => db.collection('short_video_profiles');

const FFMPEG = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_BIN || 'ffprobe';

const MAX_DISPLAY_NAME = 20;
const MAX_VOICE_SECONDS = 15;

/** 可选拍摄/出镜场景（视频开头、结尾的 AI 人像背景） */
export const SCENES = [
  { id: 'auto', name: '自动（跟随信息封面）' },
  { id: 'subway', name: '地铁' },
  { id: 'office', name: '办公室' },
  { id: 'park', name: '公园' },
  { id: 'airport', name: '飞机场' },
  { id: 'street', name: '街上' },
  { id: 'cafe', name: '咖啡厅' },
  { id: 'meeting', name: '会议室' },
  { id: 'mall', name: '商场' },
  { id: 'train', name: '高铁' },
  { id: 'study', name: '书房' },
];
const SCENE_IDS = new Set(SCENES.map((s) => s.id));

export function normalizeScene(v) {
  const s = String(v || '').trim();
  return SCENE_IDS.has(s) ? s : 'auto';
}

/** 场景背景图在服务器上的本地路径；auto 或文件不存在返回空字符串 */
export function sceneBackgroundPath(scene) {
  const id = normalizeScene(scene);
  if (id === 'auto') return '';
  try {
    const p = path.resolve(import.meta.dirname, '../../public/static/scenes', id + '.png');
    return fs.existsSync(p) ? p : '';
  } catch {
    return '';
  }
}

function cleanDisplayName(v, fallback = '') {
  return String(v ?? '')
    .replace(/[\r\n\t"'\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DISPLAY_NAME) || fallback;
}

export function introTextFor(displayName) {
  const name = cleanDisplayName(displayName, '小鱼来了用户');
  return `大家好，我是${name}，今天和你分享一条产业信息。`;
}

export function outroTextFor(displayName) {
  const name = cleanDisplayName(displayName, '小鱼来了用户');
  return `感谢观看，我是${name}。小鱼来了，让每一条好项目，都被对的人看见。`;
}

/** 给不同 ffmpeg 版本用的兜底提示（与 make-short 的字体候选保持一致） */
export function ffmpegBin() {
  if (process.env.FFMPEG_BIN) return process.env.FFMPEG_BIN;
  // 本地 Windows 开发：项目自带 ffmpeg，在 PATH 里找不到时兜底
  try {
    const local = path.resolve(import.meta.dirname, '../../data-tools/ffmpeg/ffmpeg.exe');
    if (fs.existsSync(local)) return local;
  } catch {
    /* ignore */
  }
  return 'ffmpeg';
}

export function ffprobeBin() {
  if (process.env.FFPROBE_BIN) return process.env.FFPROBE_BIN;
  try {
    const local = path.resolve(import.meta.dirname, '../../data-tools/ffmpeg/ffprobe.exe');
    if (fs.existsSync(local)) return local;
  } catch {
    /* ignore */
  }
  return 'ffprobe';
}

/** 读取音频 / 视频时长（秒）；解析失败返回 0，不抛错 */
export async function probeDuration(file) {
  if (!file) return 0;
  try {
    const { stdout } = await execFileAsync(
      ffprobeBin(),
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
      { timeout: 15000, maxBuffer: 1024 * 1024 },
    );
    const n = Number(String(stdout || '').trim());
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    /* 某些 Windows 环境 ffprobe 不可用，下面用 ffmpeg 再兜底一次 */
  }
  try {
    await execFileAsync(ffmpegBin(), ['-hide_banner', '-i', file], { timeout: 15000, maxBuffer: 1024 * 1024 });
  } catch (err) {
    const m = /Duration:\s*(\d+):(\d+):(\d+\.\d+)/.exec(String(err?.stderr || ''));
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  return 0;
}

/**
 * 用个人照片生成 AI 人像 PNG（720×720）：
 *   模糊放大背景 + 居中竖版人像 + 金色细框
 * 只需要 ffmpeg，不依赖外部服务；失败会抛 httpError。
 */
export async function generateAvatarImage({ photoPath, outPath }) {
  if (!photoPath || !fs.existsSync(photoPath)) throw httpError(400, '形象照片不存在，请重新上传');
  const filter = [
    '[0:v]scale=720:720:force_original_aspect_ratio=increase,crop=720:720,gblur=sigma=24,eq=brightness=-0.18:saturation=0.9[bg]',
    '[0:v]scale=560:720:force_original_aspect_ratio=increase,crop=560:720,eq=saturation=1.05:contrast=1.03,unsharp=5:5:0.5[fg]',
    '[bg][fg]overlay=80:0,drawbox=x=80:y=0:w=560:h=720:color=0xF3D38A@0.85:t=3,format=rgb24[out]',
  ].join(';');
  try {
    await execFileAsync(
      ffmpegBin(),
      ['-y', '-loglevel', 'error', '-i', photoPath, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', outPath],
      { timeout: 90000, maxBuffer: 8 * 1024 * 1024 },
    );
  } catch (err) {
    const detail = String(err?.stderr || err?.message || '').slice(-300);
    console.warn('[short-video-profile] 生成 AI 人像失败:', detail);
    throw httpError(500, 'AI 人像生成失败，请换一张清晰的正面照片再试');
  }
  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 1000) {
    throw httpError(500, 'AI 人像生成失败（空文件）');
  }
  return outPath;
}

export function publicProfile(p) {
  if (!p) return null;
  return {
    displayName: p.displayName || '',
    voiceGender: p.voiceGender || 'auto',
    scene: normalizeScene(p.scene),
    enabled: Boolean(p.enabled),
    photoUrl: p.photoUrl || '',
    voiceUrl: p.voiceUrl || '',
    avatarUrl: p.avatarUrl || '',
    voiceDuration: Number(p.voiceDuration) || 0,
    generatedAt: p.generatedAt || p.updatedAt || '',
    updatedAt: p.updatedAt || '',
    introText: introTextFor(p.displayName),
    outroText: outroTextFor(p.displayName),
    hasPhoto: Boolean(p.photoFileId),
    hasVoice: Boolean(p.voiceFileId),
  };
}

export function getProfile(userId) {
  if (!userId) return null;
  return profiles().findOne((p) => p && p.userId === userId) || null;
}

/**
 * 给「生成短视频」用的有效人像配置。
 * 未开启、缺人像文件或文件丢失都返回 null，视频退化为原来的普通版。
 */
export function getActiveAvatar(userId) {
  const p = getProfile(userId);
  if (!p || !p.enabled || !p.avatarFileId) return null;
  const avatar = getFile(p.avatarFileId);
  if (!avatar || !avatar.path || !fs.existsSync(avatar.path)) return null;
  const voice = p.voiceFileId ? getFile(p.voiceFileId) : null;
  const voicePath = voice && voice.path && fs.existsSync(voice.path) ? voice.path : '';
  const photo = p.photoFileId ? getFile(p.photoFileId) : null;
  return {
    userId,
    displayName: cleanDisplayName(p.displayName, '小鱼来了用户'),
    voiceGender: p.voiceGender || 'auto',
    scene: normalizeScene(p.scene),
    updatedAt: p.updatedAt || '',
    avatarPath: avatar.path,
    photoPath: photo && photo.path && fs.existsSync(photo.path) ? photo.path : avatar.path,
    voicePath,
    voiceDuration: Number(p.voiceDuration) || 0,
    introText: introTextFor(p.displayName),
    outroText: outroTextFor(p.displayName),
  };
}

/**
 * 保存设置并生成 AI 人像。
 * photoRec / voiceRec 是本次新上传后的文件记录；没有上传就沿用旧文件。
 */
export async function saveProfile({
  user,
  photoRec = null,
  voiceRec = null,
  displayName = '',
  voiceGender = 'auto',
  scene = 'auto',
  enabled = true,
  consent = false,
} = {}) {
  if (!user?.id) throw httpError(401, '请先登录', 'unauthorized');
  const existing = getProfile(user.id);
  const photoFileId = photoRec?.id || existing?.photoFileId || '';
  const voiceFileId = voiceRec?.id || existing?.voiceFileId || '';
  if (!photoFileId) throw httpError(400, '请上传个人形象照片');
  if (!voiceFileId) throw httpError(400, '请录制或上传语音');

  const photo = getFile(photoFileId);
  const voice = getFile(voiceFileId);
  if (!photo || !photo.path || !fs.existsSync(photo.path)) throw httpError(400, '形象照片文件不存在，请重新上传');
  if (!voice || !voice.path || !fs.existsSync(voice.path)) throw httpError(400, '语音文件不存在，请重新录制或上传');

  // 统一一下语音文件的 kind：浏览器 MediaRecorder 的 .webm 会被 EXT_KIND 识别成 video
  if (voiceRec && voiceRec.kind !== 'audio') {
    try {
      db.collection('files').update(voiceRec.id, { kind: 'audio' });
      voice.kind = 'audio';
    } catch {
      /* ignore */
    }
  }

  const voiceDuration = await probeDuration(voice.path);
  if (voiceDuration && voiceDuration > MAX_VOICE_SECONDS + 0.5) {
    if (voiceRec && !existing?.voiceFileId) deleteFile(voiceRec.id);
    throw httpError(400, `语音请控制在 ${MAX_VOICE_SECONDS} 秒以内（当前约 ${Math.ceil(voiceDuration)} 秒）`);
  }

  const name = cleanDisplayName(displayName, cleanDisplayName(existing?.displayName, cleanDisplayName(user.nickname, '小鱼来了用户')));
  const gender = ['auto', 'female', 'male'].includes(String(voiceGender)) ? String(voiceGender) : 'auto';

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const tmpAvatar = path.join(os.tmpdir(), `svp-avatar-${stamp}.png`);
  let avatarRec = null;
  try {
    await generateAvatarImage({ photoPath: photo.path, outPath: tmpAvatar });
    avatarRec = await registerStoredFile({
      srcPath: tmpAvatar,
      name: `AI人像-${String(user.id).slice(-6)}.png`,
      mime: 'image/png',
      opts: { ownerId: user.id, role: 'svp-avatar', extract: false },
    });
    const now = new Date().toISOString();
    const patch = {
      userId: user.id,
      displayName: name,
      voiceGender: gender,
      scene: normalizeScene(scene === 'auto' || scene ? scene : existing?.scene),
      enabled: Boolean(enabled),
      photoFileId,
      photoUrl: photo.url || '',
      voiceFileId,
      voiceUrl: voice.url || '',
      voiceDuration,
      avatarFileId: avatarRec.id,
      avatarUrl: avatarRec.url || '',
      consentAt: consent ? now : existing?.consentAt || '',
      generatedAt: now,
      updatedAt: now,
    };
    const oldPhoto = existing?.photoFileId;
    const oldVoice = existing?.voiceFileId;
    const oldAvatar = existing?.avatarFileId;
    const updated = existing
      ? profiles().update(existing.id, patch)
      : profiles().insert({ id: newId('svp'), ...patch });
    // 生成成功后再清旧文件，避免中途失败把用户旧设置弄丢
    for (const oldId of [oldPhoto, oldVoice, oldAvatar]) {
      if (oldId && oldId !== photoFileId && oldId !== voiceFileId && oldId !== avatarRec.id) {
        try { deleteFile(oldId); } catch { /* ignore */ }
      }
    }
    return updated;
  } finally {
    try {
      if (fs.existsSync(tmpAvatar)) fs.unlinkSync(tmpAvatar);
    } catch {
      /* ignore */
    }
  }
}

export function deleteProfile(userId) {
  const p = getProfile(userId);
  if (!p) return false;
  for (const fid of [p.photoFileId, p.voiceFileId, p.avatarFileId]) {
    if (fid) {
      try { deleteFile(fid); } catch { /* ignore */ }
    }
  }
  profiles().remove(p.id);
  return true;
}

export default {
  publicProfile,
  getProfile,
  getActiveAvatar,
  saveProfile,
  deleteProfile,
  generateAvatarImage,
  probeDuration,
  introTextFor,
  outroTextFor,
  ffmpegBin,
  ffprobeBin,
  SCENES,
  normalizeScene,
  sceneBackgroundPath,
};
