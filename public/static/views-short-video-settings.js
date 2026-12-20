/**
 * 小鱼来了 — 我的 → 短视频设置
 *
 * 上传个人形象照片 + 语音 → 生成 AI 人像；
 * 之后给自己发布的信息生成短视频时，自动按「开头 + 内容 + 结尾」三段生成。
 */
import { service, isLoggedIn } from './api.js';
import * as ui from './ui.js';

function escAttr(s) {
  return ui.esc(String(s ?? '')).replace(/"/g, '&quot;');
}

/** 把手机拍的大照片压到最长边 1080 的 JPG，减少上传体积 */
function shrinkPhoto(file) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        try {
          const max = 1080;
          const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const c = canvas.getContext('2d');
          c.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          canvas.toBlob(
            (blob) => {
              if (!blob) return resolve(file);
              resolve(new File([blob], 'portrait.jpg', { type: 'image/jpeg' }));
            },
            'image/jpeg',
            0.9,
          );
        } catch {
          URL.revokeObjectURL(url);
          resolve(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    } catch {
      resolve(file);
    }
  });
}

export async function renderShortVideoSettings(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/short-video-settings');
    return { title: '短视频设置', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>', noTab: true };
  }

  let data;
  try {
    data = await service.myShortVideoSettings();
  } catch (err) {
    ui.toast(err.message || '加载设置失败', 'err');
    data = { profile: null, defaultName: ctx.state.user?.nickname || '', maxVoiceSeconds: 20 };
  }
  const p = data.profile || null;
  const defaultName = p?.displayName || data.defaultName || ctx.state.user?.nickname || '';
  const maxVoiceSeconds = data.maxVoiceSeconds || 20;
  const generatedDay = p?.generatedAt ? String(p.generatedAt).slice(0, 10) : '';
  const gender = p?.voiceGender || 'auto';
  const enabled = p ? p.enabled !== false : true;
  const scenes = data.scenes || [{ id: 'auto', name: '自动（跟随信息封面）', previewUrl: '' }];
  const selectedScene = p?.scene || 'auto';
  const sceneName = scenes.find((s) => s.id === selectedScene)?.name || '自动';

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="row between">
        <div class="strong" style="font-size:17px">🎭 我的 AI 人像</div>
        <span class="badge ${p ? (enabled ? 'ok' : 'gray') : 'warn'}">${p ? (enabled ? '已开启' : '未开启') : '未设置'}</span>
      </div>
      <div class="tiny dim mt8">
        录入个人形象照片和语音，生成你的 AI 人像。之后给你发布的信息生成短视频时，会自动生成
        <b>开头 + 内容 + 结尾</b> 三段式：开头和结尾是你的 AI 人像，中间是信息内容。
      </div>
      ${p?.avatarUrl
        ? `<div class="row gap12 mt12" style="align-items:flex-start">
            <img src="${ui.esc(p.avatarUrl)}" alt="AI 人像" style="width:112px;height:112px;object-fit:cover;border-radius:14px;border:2px solid var(--line);flex:none">
            <div class="grow" style="min-width:0">
              <div class="strong">${ui.esc(p.displayName || defaultName)}</div>
              <div class="tiny dim mt4">AI 人像已生成${generatedDay ? ` · ${ui.esc(generatedDay)}` : ''}</div>
              <div class="tiny dim mt4">视频场景：${ui.esc(sceneName)}</div>
              ${p.voiceUrl ? `<audio controls preload="none" src="${ui.esc(p.voiceUrl)}" style="width:100%;max-width:250px;height:34px;margin-top:8px"></audio>` : '<div class="tiny dim mt4">未录入语音</div>'}
            </div>
          </div>`
        : '<div class="tiny dim mt12">还没有设置。上传一张清晰正面照和一段语音即可生成。</div>'}
    </div>

    <div class="card card-pad mt12">
      <div class="field">
        <label>称呼 / 署名 <span style="color:var(--danger)">*</span></label>
        <input class="input" id="svp-name" maxlength="20" value="${escAttr(defaultName)}" placeholder="例如：卢云 / 小鱼来了运营">
        <div class="hint">会出现在 AI 人像短视频的开头字幕里</div>
      </div>

      <div class="field">
        <label>个人形象照片 <span style="color:var(--danger)">*</span></label>
        <input type="file" id="svp-photo" accept="image/*" class="input">
        <div class="hint">正面、胸部以上、光线均匀、不戴墨镜 / 口罩；只使用本人或已获授权的照片。</div>
        <div id="svp-photo-prev" class="mt8"></div>
      </div>

      <div class="field">
        <label>语音 <span style="color:var(--danger)">*</span></label>
        <div class="tiny dim mb8">录一段 3~10 秒的自我介绍，会作为视频开头使用；请用你自己的声音。</div>
        <div class="row gap8" style="flex-wrap:wrap;align-items:center">
          <button type="button" class="btn" id="svp-rec">🎤 开始录音</button>
          <label class="btn" style="cursor:pointer;margin:0">📁 上传音频
            <input type="file" id="svp-voice-file" accept="audio/*" style="display:none">
          </label>
          <span class="tiny dim" id="svp-rec-status"></span>
        </div>
        <div id="svp-voice-prev" class="mt8"></div>
        <div class="hint">例如：「大家好，我是XXX，今天和你分享一条产业信息。」（最长 ${maxVoiceSeconds} 秒）</div>
      </div>

      <div class="field">
        <label>正文 AI 配音音色</label>
        <select class="input" id="svp-gender">
          <option value="auto"${gender === 'auto' ? ' selected' : ''}>自动</option>
          <option value="female"${gender === 'female' ? ' selected' : ''}>女声</option>
          <option value="male"${gender === 'male' ? ' selected' : ''}>男声</option>
        </select>
        <div class="hint">用于视频中间的正文旁白；开头优先使用你录制的本人语音。</div>
      </div>

      <div class="field">
        <label>视频场景 <span class="tiny dim">（AI 人像背景）</span></label>
        <div class="tiny dim mb8">选择开头 / 结尾里 AI 人像所处的场景。</div>
        <div id="svp-scenes" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
          ${scenes
            .map(
              (s) => `<button type="button" data-scene="${ui.esc(s.id)}" style="padding:0;border:2px solid ${s.id === selectedScene ? 'var(--brand,#0b74ff)' : 'var(--line)'};border-radius:12px;overflow:hidden;background:var(--card,#fff);cursor:pointer;text-align:center">
                ${s.previewUrl
                  ? `<img src="${ui.esc(s.previewUrl)}" alt="${ui.esc(s.name)}" style="display:block;width:100%;height:84px;object-fit:cover">`
                  : '<div style="height:84px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted,#888);background:linear-gradient(135deg,#dfe8f2,#f5f8fc)">跟随封面</div>'}
                <div style="padding:6px 4px;font-size:12px;color:var(--text,#222)">${ui.esc(s.name)}</div>
              </button>`,
            )
            .join('')}
        </div>
      </div>

      <label class="row gap8 mt12" style="align-items:flex-start">
        <input type="checkbox" id="svp-enabled"${enabled ? ' checked' : ''}>
        <span class="small">生成我发布的短视频时，使用我的 AI 人像（开头 + 内容 + 结尾）</span>
      </label>
      <label class="row gap8 mt8" style="align-items:flex-start">
        <input type="checkbox" id="svp-consent"${p?.hasPhoto ? ' checked' : ''}>
        <span class="small">我确认照片和语音为本人所有或已获授权，并同意用于生成我的 AI 人像短视频</span>
      </label>
      <button class="btn btn-primary btn-block mt16" id="svp-save">${p ? '保存并重新生成 AI 人像' : '生成 AI 人像'}</button>
      ${p ? '<button class="btn btn-block mt8" id="svp-delete" style="color:var(--danger)">删除我的 AI 人像设置</button>' : ''}
    </div>

    <div class="tiny dim mt12">
      隐私说明：照片、语音和人像仅用于生成你的短视频，不会公开展示在你的个人主页；
      删除设置或注销账号时会一并清除。
    </div>
  </div>`;

  return {
    title: '短视频设置',
    content: html,
    showBack: true,
    activeTab: 'me',
    async mount(root) {
      let photoFile = null;
      let selectedScene = p?.scene || 'auto';
      let voiceFile = null;
      let voiceObjectUrl = '';
      let photoObjectUrl = '';
      let recorder = null;
      let chunks = [];
      let recTimer = null;
      let recStart = 0;

      const photoInput = root.querySelector('#svp-photo');
      const photoPrev = root.querySelector('#svp-photo-prev');
      const voicePrev = root.querySelector('#svp-voice-prev');
      const voiceInput = root.querySelector('#svp-voice-file');
      const recBtn = root.querySelector('#svp-rec');
      const recStatus = root.querySelector('#svp-rec-status');
      const saveBtn = root.querySelector('#svp-save');
      const delBtn = root.querySelector('#svp-delete');
      const sceneWrap = root.querySelector('#svp-scenes');

      sceneWrap?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-scene]');
        if (!b) return;
        selectedScene = b.getAttribute('data-scene') || 'auto';
        sceneWrap.querySelectorAll('[data-scene]').forEach((x) => {
          x.style.borderColor = x === b ? 'var(--brand,#0b74ff)' : 'var(--line)';
        });
      });

      photoInput?.addEventListener('change', async () => {
        const raw = photoInput.files?.[0];
        if (!raw) return;
        if (!/^image\//i.test(raw.type || '')) {
          ui.toast('请选择图片文件（JPG / PNG / WebP）', 'err');
          photoInput.value = '';
          return;
        }
        photoFile = await shrinkPhoto(raw);
        if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
        photoObjectUrl = URL.createObjectURL(photoFile);
        photoPrev.innerHTML = `<div class="row gap12" style="align-items:center">
          <img src="${photoObjectUrl}" alt="形象照片预览" style="width:88px;height:88px;object-fit:cover;border-radius:12px;border:2px solid var(--line);flex:none">
          <div class="tiny dim">已选择新照片，保存后会重新生成 AI 人像</div>
        </div>`;
      });

      function showVoice(file) {
        voiceFile = file;
        if (voiceObjectUrl) URL.revokeObjectURL(voiceObjectUrl);
        voiceObjectUrl = URL.createObjectURL(file);
        voicePrev.innerHTML = `<div>
          <audio controls preload="metadata" src="${voiceObjectUrl}" style="width:100%;max-width:280px;height:34px"></audio>
          <div class="tiny dim mt4">已选择语音：${ui.esc(file.name || '语音')}（${Math.max(1, Math.round(file.size / 1024))} KB）</div>
        </div>`;
      }

      voiceInput?.addEventListener('change', () => {
        const f = voiceInput.files?.[0];
        if (!f) return;
        if (!/^(audio|video)\//i.test(f.type || '') && !/\.(mp3|m4a|wav|ogg|webm|aac)$/i.test(f.name || '')) {
          ui.toast('请选择音频文件（MP3 / M4A / WAV / WebM）', 'err');
          voiceInput.value = '';
          return;
        }
        showVoice(f);
        ui.toast('语音已选择，可点击试听', 'ok');
      });

      function stopRecTimer() {
        if (recTimer) {
          clearInterval(recTimer);
          recTimer = null;
        }
      }

      recBtn?.addEventListener('click', async () => {
        if (recorder && recorder.state === 'recording') {
          try { recorder.stop(); } catch { /* ignore */ }
          return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
          ui.toast('当前浏览器不支持录音，请改用「上传音频」', 'err');
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(
            (m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m),
          ) || '';
          recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
          chunks = [];
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size) chunks.push(e.data);
          };
          recorder.onstop = () => {
            stopRecTimer();
            try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
            const type = recorder?.mimeType || 'audio/webm';
            const blob = new Blob(chunks, { type });
            const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
            const file = new File([blob], `voice.${ext}`, { type });
            recorder = null;
            if (recBtn) recBtn.textContent = '🎤 开始录音';
            if (recStatus) recStatus.textContent = '';
            if (file.size < 1200) {
              ui.toast('录音太短，请重录', 'err');
              return;
            }
            showVoice(file);
            ui.toast('录音完成，可点击试听', 'ok');
          };
          recorder.start();
          if (recBtn) recBtn.textContent = '⏹ 停止录音';
          if (recStatus) recStatus.textContent = '录音中…可以说：大家好，我是XXX，今天和你分享一条产业信息。';
          recStart = Date.now();
          recTimer = setInterval(() => {
            const s = Math.round((Date.now() - recStart) / 1000);
            if (recStatus) recStatus.textContent = `录音中 ${s}s / ${maxVoiceSeconds}s…`;
            if (s >= maxVoiceSeconds) {
              try { recorder?.stop(); } catch { /* ignore */ }
            }
          }, 500);
        } catch (err) {
          ui.toast('无法使用麦克风：' + (err?.message || '请在浏览器设置里允许麦克风权限'), 'err');
        }
      });

      saveBtn?.addEventListener('click', async () => {
        const name = String(root.querySelector('#svp-name')?.value || '').trim();
        const consent = Boolean(root.querySelector('#svp-consent')?.checked);
        if (!name) return ui.toast('请填写称呼 / 署名', 'err');
        if (!photoFile && !p?.hasPhoto) return ui.toast('请上传个人形象照片', 'err');
        if (!voiceFile && !p?.hasVoice) return ui.toast('请录制或上传语音', 'err');
        if (!consent) return ui.toast('请先勾选授权确认', 'err');
        if (recorder && recorder.state === 'recording') {
          try { recorder.stop(); } catch { /* ignore */ }
          return ui.toast('请先停止录音并确认试听，再保存', 'info');
        }
        const fd = new FormData();
        if (photoFile) fd.append('photo', photoFile, photoFile.name || 'portrait.jpg');
        if (voiceFile) fd.append('voice', voiceFile, voiceFile.name || 'voice.webm');
        fd.append('displayName', name);
        fd.append('voiceGender', String(root.querySelector('#svp-gender')?.value || 'auto'));
        fd.append('scene', selectedScene);
        fd.append('enabled', root.querySelector('#svp-enabled')?.checked ? '1' : '0');
        fd.append('consent', '1');
        const old = saveBtn.textContent;
        saveBtn.disabled = true;
        saveBtn.textContent = '正在上传…';
        try {
          await service.saveShortVideoSettings(fd, {
            onProgress: (pct) => {
              saveBtn.textContent = pct >= 100 ? '正在生成 AI 人像…' : `上传中 ${pct}%`;
            },
          });
          ui.toast('AI 人像已生成，之后生成短视频会自动使用', 'ok');
          ctx.nav(`#/short-video-settings?r=${Date.now()}`);
        } catch (err) {
          ui.toast(err.message || '保存失败', 'err');
          saveBtn.disabled = false;
          saveBtn.textContent = old;
        }
      });

      delBtn?.addEventListener('click', async () => {
        const ok = await ui.confirmDialog({
          title: '删除我的 AI 人像设置',
          message: '删除后，之后生成短视频将恢复为普通版（不再有你的 AI 人像开头和结尾）。确定删除吗？',
          okText: '删除',
          danger: true,
        });
        if (!ok) return;
        try {
          await service.deleteShortVideoSettings();
          ui.toast('已删除 AI 人像设置', 'ok');
          ctx.nav(`#/short-video-settings?r=${Date.now()}`);
        } catch (err) {
          ui.toast(err.message || '删除失败', 'err');
        }
      });
    },
  };
}
