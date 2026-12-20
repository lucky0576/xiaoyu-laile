/**
 * 个人 AI 人像 / 短视频设置路由
 *
 * GET    /api/users/me/short-video-settings
 * POST   /api/users/me/short-video-settings   (multipart: photo, voice, displayName, voiceGender, enabled, consent)
 * DELETE /api/users/me/short-video-settings
 */
import { data, fail, mustAuth, str, bool, rateLimit } from './_util.js';
import { saveUploads, deleteFile } from '../services/files.js';
import svc from '../services/short-video-profile.js';

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_VOICE_BYTES = 25 * 1024 * 1024;

function isAudioLike(f) {
  if (!f) return false;
  const ext = String(f.ext || '').toLowerCase();
  const mime = String(f.mime || '').toLowerCase();
  return f.kind === 'audio' || mime.startsWith('audio/') || ['.mp3', '.m4a', '.wav', '.ogg', '.webm', '.aac'].includes(ext);
}

export default function registerShortVideoProfileRoutes(app) {
  app.get('/api/users/me/short-video-settings', (req, res) => {
    const user = mustAuth(req);
    const profile = svc.getProfile(user.id);
    return data(res, {
      profile: svc.publicProfile(profile),
      defaultName: user.nickname || '',
      maxVoiceSeconds: 15,
      scenes: svc.SCENES.map((s) => ({
        ...s,
        previewUrl: s.id === 'auto' ? '' : '/static/scenes/' + s.id + '.png',
      })),
      introExample: svc.introTextFor(user.nickname || '小鱼来了用户'),
      outroExample: svc.outroTextFor(user.nickname || '小鱼来了用户'),
    });
  });

  app.post('/api/users/me/short-video-settings', async (req, res) => {
    const user = mustAuth(req);
    const rl = rateLimit(`svp:${user.id}`, 8, 60_000);
    if (!rl.ok) return fail(res, `操作太频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    let saved = [];
    const cleanup = () => {
      for (const f of saved) {
        try { deleteFile(f.id); } catch { /* ignore */ }
      }
    };
    try {
      saved = await saveUploads(req, { ownerId: user.id, extract: false });
      const b = req.body || {};
      const photo = saved.find((f) => f.role === 'photo') || null;
      const voice = saved.find((f) => f.role === 'voice') || null;
      const existing = svc.getProfile(user.id);

      const consent = bool(b.consent) || Boolean(existing?.consentAt);
      if (!consent) {
        cleanup();
        return fail(res, '请先勾选确认：照片和语音为本人所有或已获授权，并同意用于生成我的 AI 人像短视频', 400, 'consent_required');
      }
      if (photo) {
        if (photo.kind !== 'image') {
          cleanup();
          return fail(res, '形象照片必须是图片文件（JPG / PNG / WebP）', 400, 'bad_photo');
        }
        if (Number(photo.size) > MAX_PHOTO_BYTES) {
          cleanup();
          return fail(res, '形象照片请控制在 15MB 以内', 400, 'photo_too_large');
        }
      }
      if (voice) {
        if (!isAudioLike(voice)) {
          cleanup();
          return fail(res, '语音请上传音频文件（MP3 / M4A / WAV / WebM）', 400, 'bad_voice');
        }
        if (Number(voice.size) > MAX_VOICE_BYTES) {
          cleanup();
          return fail(res, '语音请控制在 25MB 以内', 400, 'voice_too_large');
        }
      }
      if (!existing?.photoFileId && !photo) {
        cleanup();
        return fail(res, '请上传个人形象照片', 400, 'photo_required');
      }
      if (!existing?.voiceFileId && !voice) {
        cleanup();
        return fail(res, '请录制或上传语音', 400, 'voice_required');
      }

      const displayName = str(b.displayName, 20);
      const voiceGender = ['auto', 'female', 'male'].includes(String(b.voiceGender || 'auto'))
        ? String(b.voiceGender || 'auto')
        : 'auto';
      const scene = b.scene === undefined || b.scene === '' ? (existing?.scene || 'auto') : svc.normalizeScene(b.scene);
      const enabled = b.enabled === undefined ? true : bool(b.enabled);

      const profile = await svc.saveProfile({
        user,
        photoRec: photo,
        voiceRec: voice,
        displayName,
        voiceGender,
        scene,
        enabled,
        consent,
      });
      return data(res, { profile: svc.publicProfile(profile) }, existing ? 200 : 201);
    } catch (err) {
      cleanup();
      if (err.status) return fail(res, err.message, err.status, err.code || 'short_video_settings_failed');
      console.warn('[short-video-settings] 保存失败:', err?.message || err);
      return fail(res, err?.message || '保存失败，请稍后重试', 500, 'short_video_settings_failed');
    }
  });

  app.delete('/api/users/me/short-video-settings', (req, res) => {
    const user = mustAuth(req);
    const deleted = svc.deleteProfile(user.id);
    return data(res, { deleted });
  });
}
