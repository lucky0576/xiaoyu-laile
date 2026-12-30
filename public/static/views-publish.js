/**
 * 小鱼来了 — 发布页
 *
 * 流程：输入文字 / 导入文件 → AI 生成主标题与副标题 + 可靠性解析 → 补充要素 → 选择有效期 → 发布
 */
import { api, service, isLoggedIn } from './api.js';
import * as ui from './ui.js';
import { aiCardHtml, fileCardHtml } from './components.js';
import { applyAutoCover } from './cover.js';
import { mountPublishBatch } from './publish-batch.js';

const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.dwg,.dxf,.zip,.rar,.7z,.tar,.gz,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.m4a';

/* ------------------------------------------------------------------ */
/* 浏览器插件导入通道                                                   */
/* ------------------------------------------------------------------ */
/*
 * 插件的「内容脚本」跑在隔离世界里，拿不到页面上的 window.__xyllExtImport，
 * 但 DOM 事件能跨世界传递 —— 所以用自定义事件把数据送进来。
 *
 * 这个监听器只在模块加载时注册一次；真正的落笔由发布页 mount 时挂上的
 * window.__xyllExtImport 完成，避免每次进发布页都叠加一个监听器。
 */
if (typeof document !== 'undefined' && !globalThis.__xyllExtListenerBound) {
  globalThis.__xyllExtListenerBound = true;
  document.addEventListener('xyll-ext-import', (ev) => {
    const fn = globalThis.__xyllExtImport;
    if (typeof fn === 'function' && ev && ev.detail) {
      try {
        fn(ev.detail);
      } catch {
        /* 插件数据有问题不该影响页面 */
      }
    }
  });
}

/* ------------------------------------------------------------------ */
/* 导入：拖拽 / 文件夹                                                  */
/* ------------------------------------------------------------------ */

const ACCEPT_EXTS = ACCEPT.split(',').map((s) => s.trim().replace(/^\./, '').toLowerCase()).filter(Boolean);
const IMPORT_LIMIT = 300;

/**
 * 发布前的联系方式提醒。
 *
 * 这里只是**提示**，真正的隐藏由服务端（src/lib/contact-mask.js）执行 ——
 * 前端提示可以被绕过，服务端遮蔽才是那道人拦不住的关。
 * 所以两边的规则不需要逐字一致，提示宁可宽一点。
 */
const CONTACT_HINT = [
  { kind: '手机号', re: /(?:\+?86[\s-]?)?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/g },
  { kind: '邮箱', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { kind: '社交账号', re: /(?:微信|weixin|wechat|wx|vx|VX|V信|QQ|qq|企鹅)\s*(?:号|号码|ID|id)?\s*[:：]?\s*[A-Za-z0-9_-]{4,20}/g },
  { kind: '固定电话', re: /0\d{2,3}[\s-]\d{7,8}/g },
  { kind: '服务电话', re: /[48]00[\s-]?\d{3}[\s-]?\d{4}/g },
];

function hintContacts(text) {
  const s = String(text || '').replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const kinds = [];
  let count = 0;
  for (const { kind, re } of CONTACT_HINT) {
    re.lastIndex = 0;
    const m = s.match(re);
    if (m && m.length) {
      count += m.length;
      kinds.push(kind);
    }
  }
  return { count, kinds: [...new Set(kinds)] };
}

/**
 * 过滤掉系统文件、空文件与不支持的类型。
 * 文件夹导入很容易带出 .DS_Store、~$xxx.docx 这类垃圾，不过滤会白传一堆。
 */
export function filterImportable(list, limit = IMPORT_LIMIT) {
  const out = [];
  let skipped = 0;
  for (const f of list || []) {
    const name = f?.name || '';
    if (!name) { skipped++; continue; }
    // Office 临时文件、macOS 资源分支、隐藏文件
    if (name.startsWith('~$') || name.startsWith('.') || name.startsWith('._')) { skipped++; continue; }
    if (!f.size) { skipped++; continue; }
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    if (ext && !ACCEPT_EXTS.includes(ext)) { skipped++; continue; }
    if (out.length >= limit) { skipped++; continue; }
    out.push(f);
  }
  return { files: out, skipped };
}

/**
 * 把拖进来的内容展开成文件列表，**支持文件夹**。
 *
 * 为什么不能直接用 dataTransfer.files：
 *   拖文件夹时 files 里只有目录项（部分浏览器干脆为空），
 *   必须走 webkitGetAsEntry() 递归遍历目录。
 *
 * readEntries 每次最多返回 100 条，要反复读到空为止，否则大文件夹会漏文件。
 */
export async function filesFromDataTransfer(dt) {
  const { items, files } = dt || {};
  const canWalk = items && items.length && typeof items[0]?.webkitGetAsEntry === 'function';
  if (!canWalk) return [...(files || [])];

  const roots = [];
  for (const it of items) {
    if (it.kind !== 'file') continue;
    const entry = it.webkitGetAsEntry?.();
    if (entry) roots.push(entry);
  }
  if (!roots.length) return [...(files || [])];

  const out = [];
  const walk = async (entry, depth) => {
    if (!entry || depth > 8 || out.length >= IMPORT_LIMIT) return;
    if (entry.isFile) {
      const f = await new Promise((res) => entry.file(res, () => res(null)));
      if (f) out.push(f);
      return;
    }
    if (!entry.isDirectory) return;
    const reader = entry.createReader();
    for (let round = 0; round < 200; round++) {
      // 必须反复读，一次最多 100 条
      const batch = await new Promise((res) => reader.readEntries(res, () => res([])));
      if (!batch || !batch.length) break;
      for (const child of batch) {
        if (out.length >= IMPORT_LIMIT) break;
        await walk(child, depth + 1);
      }
    }
  };

  for (const r of roots) {
    if (out.length >= IMPORT_LIMIT) break;
    await walk(r, 0);
  }
  return out;
}


/* ================================================================== */
/* 发布页 —— 短视频 / 直播                                              */
/* ================================================================== */
async function renderPublishMedia(ctx, type, taxonomy) {
  let genTitle = null;
  const isLive = type === 'live';
  const isAdmin = Boolean(ctx.state?.user?.isAdmin);
  const catGrid = `
    <div class="cat-grid">
      ${(taxonomy.categories || []).map((c) => `<a class="cat-card" href="#/publish?category=${c.id}">
        <div class="ico">${c.icon}</div><div class="name">${ui.esc(c.name)}</div>
        <div class="desc">${ui.esc(c.desc || (c.types || []).slice(0, 2).map((t) => t.name).join('/'))}</div>
      </a>`).join('')}
      ${MEDIA_BLOCKS.map((m) => `<a class="cat-card ${m.id === type ? 'active' : ''}" href="${m.href || '#/publish?category=' + m.id}" style="${m.id === type ? 'border-color:var(--brand);background:var(--brand-050)' : ''}">
        <div class="ico">${m.icon}</div><div class="name">${ui.esc(m.name)}</div>
        <div class="desc">${ui.esc(m.desc)}</div>
      </a>`).join('')}
    </div>`;

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="strong mb8">1. 选择发布板块</div>
      ${catGrid}
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">2. ${isLive ? '创建直播间' : '上传短视频'}</div>

      <div class="pub-title-box mt12">
        <div class="row between mb8">
          <div class="strong" style="font-size:13.5px">📝 发布标题</div>
          <button class="btn btn-sm btn-outline" id="pm-ai" type="button" style="font-size:11.5px;padding:3px 10px">🤖 AI 生成</button>
        </div>
        <div class="field">
          <label>主标题</label>
          <input class="input" id="pm-title" maxlength="80" placeholder="${isLive ? '例如：东营 200MW 光伏项目现场直播' : '例如：200MW 光伏电站现场实拍'}">
          <div class="tiny dim mt6 hide" id="pm-ai-hint"></div>
          <div class="chips mt8 hide" id="pm-ai-alts"></div>
        </div>
        <div class="field">
          <label>副标题 <span class="tiny dim">（选填）</span></label>
          <input class="input" id="pm-subtitle" maxlength="120" placeholder="一句话补充，会显示在首页轮播">
        </div>
        <div class="tiny dim">这两项会作为信息标题显示，留空由 AI 生成。</div>
      </div>

      <div class="url-import mb12">
        <div class="row between mb6">
          <div class="strong" style="font-size:13px">🔗 从链接导入</div>
          <span class="tiny dim">自动生成标题</span>
        </div>
        <div class="row gap8" style="align-items:center">
          <input class="input grow" id="pm-url-src" maxlength="800" placeholder="粘贴相关新闻 / 公告 / 公众号文章链接">
          <button class="btn btn-sm btn-primary" id="pm-url-import" type="button" style="flex:none">导入</button>
        </div>
        <div class="tiny dim mt6" id="pm-url-tip">抓取网页正文，用 AI 生成标题与副标题</div>
      </div>

      ${isLive ? `
        <div class="field">
          <label>直播简介 <span class="tiny dim">（选填）</span></label>
          <textarea class="textarea" id="pm-desc" rows="3" maxlength="2000" placeholder="这场直播会讲什么？观众可以提前了解"></textarea>
        </div>
        <div class="row between">
          <span class="small">设置观看密码</span>
          <label class="switch"><input type="checkbox" id="pm-pass-on"><span class="slider"></span></label>
        </div>
        <div class="field hide" id="pm-pass-field">
          <label>观看密码</label>
          <input class="input" id="pm-pass" maxlength="8" placeholder="观众进入直播间需要输入">
        </div>
        <div class="warn-note mt12">
          创建后会进入直播间，点「开始直播」才会向观众推流。<br>
          直播时长上限 8 小时，结束后可查看回放与 AI 纪要。
        </div>
      ` : `
        <div class="upload-zone" id="pm-drop">
          <div class="upload-zone-ico">🎬</div>
          <div class="upload-zone-main" id="pm-video-hint">把短视频拖到这里，或点下面选择<br><span class="tiny dim">30~100MB 视频会先在浏览器压缩再上传；更大的由服务器自动压缩</span></div>
          <div class="upload-zone-sub">MP4 / MOV / WebM，建议 1080p 以内、单条 200MB 以内 · <b>一次最多 3 条</b></div>
          <div class="row gap8 mt12" style="justify-content:center">
            <button class="btn btn-sm btn-outline" id="pm-video-btn" type="button">📎 选择视频（最多 3 条）</button>
          </div>
        </div>
        <input type="file" id="pm-video-input" accept="video/*,.mp4,.mov,.m4v,.webm,.avi,.mkv,.3gp" multiple style="display:none">
        <div id="pm-video-list" class="pm-video-list mt8"></div>
        <div id="pm-video-preview" class="mt8"></div>

        <div class="field mt12">
          <label>视频简介 <span class="tiny dim">（选填）</span></label>
          <textarea class="textarea" id="pm-desc" rows="3" maxlength="2000" placeholder="介绍一下这条视频讲什么"></textarea>
        </div>

        <div class="field">
          <label>封面图 <span class="tiny dim">（选填，不传自动截取）</span></label>
          <input type="file" id="pm-cover-input" accept="image/*" class="input">
        </div>

      `}

      <button class="btn btn-primary btn-block mt16" id="pm-submit" style="height:48px;font-size:15px">
        ${isLive ? '📡 创建直播间' : '🎬 发布短视频'}
      </button>
      <div class="tiny dim center mt8" id="pm-status"></div>
    </div>
  </div>`;

  return {
    title: isLive ? '发布直播' : '发布短视频',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'publish',
    mount(root) {
      const $ = (s) => root.querySelector(s);
      const status = $('#pm-status');
      let videoFile = null;
      let coverFile = null;
      // 一次最多发 3 条，这里存 [{ file, meta, cover }]
      const MAX_VIDEOS = 3;
      let videoFiles = [];
      // 注意：autoCover 必须声明在 mount 作用域。
      // 之前写在 if (!isLive) 块里，提交处理器在块外，
      // 一发布短视频就报 autoCover is not defined。
      let autoCover = null;


      if (!isLive) {
        const drop = $('#pm-drop');
        const input = $('#pm-video-input');

        let videoMeta = null;

        /* 解析视频：时长 / 分辨率 + 抽 3 帧（10% / 50% / 90% 处） */
        const probeVideo = (file) => new Promise((resolve) => {
          const v = document.createElement('video');
          v.preload = 'auto';
          v.muted = true;
          v.playsInline = true;
          v.src = URL.createObjectURL(file);

          const result = { duration: 0, width: 0, height: 0, frames: [], frame: null, coverCanvas: null };
          const timeouts = [];
          let finished = false;

          const finish = () => {
            if (finished) return;
            finished = true;
            timeouts.forEach(clearTimeout);
            try { URL.revokeObjectURL(v.src); } catch {}
            result.frame = result.coverCanvas;
            resolve(result);
          };

          const drawTo = (w, h, quality) => {
            const c = document.createElement('canvas');
            // 控制体积：长边不超过 720
            const scale = Math.min(1, 720 / Math.max(w || 1, h || 1));
            c.width = Math.max(1, Math.round((w || 640) * scale));
            c.height = Math.max(1, Math.round((h || 360) * scale));
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            return c;
          };

          v.onloadedmetadata = () => {
            result.duration = v.duration || 0;
            result.width = v.videoWidth || 0;
            result.height = v.videoHeight || 0;
            // 三帧按 10% / 50% / 90% 取，短视频也保证不重复
            const dur = result.duration || 0;
            const marks = dur > 1
              ? [dur * 0.1, dur * 0.5, dur * 0.9]
              : [0, 0, 0];
            let idx = 0;
            const seekNext = () => {
              if (idx >= marks.length) return;
              try { v.currentTime = Math.min(marks[idx], Math.max(0, dur - 0.05)); } catch { finish(); }
            };
            v.onseeked = () => {
              try {
                const c = drawTo(result.width, result.height);
                if (!result.coverCanvas) result.coverCanvas = c;
                try {
                  result.frames.push(c.toDataURL('image/jpeg', 0.72));
                } catch { /* 跨域等异常忽略 */ }
              } catch { /* ignore */ }
              idx += 1;
              if (idx >= marks.length) finish();
              else seekNext();
            };
            seekNext();
          };

          v.onerror = () => finish();
          // 兜底：6 秒还没抽完就放弃
          /*
           * 解析超时：手机拍的 4K 视频动不动几百 MB，
           * 6 秒内读不出元数据是常事，超时后会拿不到封面。
           * 按体积放宽：<20MB 给 8 秒，之后每 20MB 加 4 秒，最多 30 秒。
           */
          const sizeMb = (file && file.size ? file.size : 0) / 1048576;
          const probeTimeout = Math.min(30000, 8000 + Math.max(0, Math.floor((sizeMb - 20) / 20)) * 4000);
          timeouts.push(setTimeout(finish, probeTimeout));
        });

        const canvasToBlob = (canvas) => new Promise((resolve) => {
          try { canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86); } catch { resolve(null); }
        });

        /* 把 Float32 采样写成 16-bit PCM WAV */
        const encodeWav = (samples, sampleRate) => {
          const len = samples.length;
          const buf = new ArrayBuffer(44 + len * 2);
          const view = new DataView(buf);
          const writeStr = (off, s) => {
            for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
          };
          writeStr(0, 'RIFF');
          view.setUint32(4, 36 + len * 2, true);
          writeStr(8, 'WAVE');
          writeStr(12, 'fmt ');
          view.setUint32(16, 16, true);
          view.setUint16(20, 1, true);      // PCM
          view.setUint16(22, 1, true);      // 单声道
          view.setUint32(24, sampleRate, true);
          view.setUint32(28, sampleRate * 2, true);
          view.setUint16(32, 2, true);
          view.setUint16(34, 16, true);
          writeStr(36, 'data');
          view.setUint32(40, len * 2, true);
          let off = 44;
          for (let i = 0; i < len; i++) {
            const s = Math.max(-1, Math.min(1, samples[i]));
            view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
            off += 2;
          }
          return new Blob([buf], { type: 'audio/wav' });
        };

        /* 从视频里解码音频，降采样到 16k 单声道，最多取 180 秒 */
        const extractAudio = async (file) => {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          let ctx = null;
          try {
            ctx = new AC();
            const ab = await file.arrayBuffer();
            const audioBuf = await ctx.decodeAudioData(ab.slice(0));

            const src = audioBuf.getChannelData(0);
            const srcRate = audioBuf.sampleRate;
            const targetRate = 16000;
            const maxSamples = targetRate * 180;
            const ratio = srcRate / targetRate;
            const outLen = Math.min(Math.floor(src.length / ratio), maxSamples);
            const out = new Float32Array(outLen);
            // 简单线性重采样
            for (let i = 0; i < outLen; i++) {
              const pos = i * ratio;
              const i0 = Math.floor(pos);
              const i1 = Math.min(i0 + 1, src.length - 1);
              const frac = pos - i0;
              out[i] = src[i0] * (1 - frac) + src[i1] * frac;
            }
            return { blob: encodeWav(out, targetRate), seconds: Math.round(audioBuf.duration || 0), truncated: (audioBuf.duration || 0) > 180 };
          } catch {
            return null;
          } finally {
            try { ctx && ctx.close(); } catch {}
          }
        };

        /* 调后端 AI 生成标题 */
        genTitle = async (force = false) => {
          const hintEl = $('#pm-ai-hint');
          const altEl = $('#pm-ai-alts');
          const btn = $('#pm-ai');
          const titleEl = $('#pm-title');
          const descVal = ($('#pm-desc')?.value || '').trim();
          if (!videoFile && !isLive) {
            if (hintEl) { hintEl.classList.remove('hide'); hintEl.textContent = '先选择视频，AI 会读取视频信息生成标题'; }
            return;
          }
          if (!force && titleEl.value.trim()) return;

          btn.disabled = true;
          btn.textContent = '生成中…';
          if (hintEl) { hintEl.classList.remove('hide'); hintEl.textContent = '正在解析视频并生成标题…'; }
          let transcript = '';
          try {
            // 先尝试转写音频（只有短视频才有音频）
            if (videoFile && !isLive) {
              if (hintEl) hintEl.textContent = '正在提取音频并转写…';
              try {
                const aud = await extractAudio(videoFile);
                if (aud && aud.blob && aud.blob.size > 2000) {
                  const fd2 = new FormData();
                  fd2.append('file', aud.blob, 'audio.wav');
                  const tr = await service.feedTranscribe(fd2).catch(() => null);
                  if (tr && tr.text) {
                    transcript = tr.text;
                    if (hintEl) hintEl.textContent = `已转写 ${aud.seconds} 秒语音，正在生成标题…`;
                  } else if (tr && tr.note) {
                    if (hintEl) hintEl.textContent = `音频未转写（${tr.note}），继续生成标题…`;
                  }
                }
              } catch { /* 没音频就跳过 */ }
            }

            const r = await service.feedAiTitle({
              kind: type,
              filename: videoFile ? videoFile.name : '',
              durationSec: Math.round(videoMeta?.duration || 0),
              width: videoMeta?.width || 0,
              height: videoMeta?.height || 0,
              text: descVal,
              frames: (videoMeta?.frames || []).slice(0, 3),
              transcript,
            });
            if (r.title) titleEl.value = r.title;
            if (r.subtitle && !$('#pm-subtitle').value.trim()) $('#pm-subtitle').value = r.subtitle;

            const meta = [];
            if (videoMeta?.duration) meta.push(`时长 ${Math.round(videoMeta.duration)} 秒`);
            if (videoMeta?.width) meta.push(`${videoMeta.width}×${videoMeta.height}`);
            if (hintEl) {
              const parsed = r.parsed || {};
              const bits = [];
              if (meta.length) bits.push('已解析 ' + meta.join(' · '));
              if (parsed.frames) bits.push(`识别了 ${parsed.frames} 帧画面`);
              if (parsed.transcript) bits.push(`转写了 ${parsed.transcript.length} 字语音`);
              hintEl.textContent = `${bits.length ? bits.join('，') + '，' : ''}${r.source === 'ai' ? 'AI 已生成标题，可直接修改' : '已用规则引擎生成标题（AI 暂不可用）'}`;
              if (parsed.visionNote && !parsed.vision) {
                hintEl.textContent += `（视觉未启用：${parsed.visionNote}）`;
              }
            }

            // 备选标题
            if (altEl && (r.alternatives || []).length) {
              altEl.classList.remove('hide');
              altEl.innerHTML = (r.alternatives || [])
                .map((a) => `<a class="chip" data-alt="${ui.esc(a.title)}">${ui.esc(a.title)}</a>`)
                .join('');
              altEl.querySelectorAll('[data-alt]').forEach((el) =>
                el.addEventListener('click', () => {
                  titleEl.value = el.dataset.alt;
                  altEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === el));
                })
              );
            }
          } catch (err) {
            if (hintEl) hintEl.textContent = `生成失败：${err.message || '请手动填写标题'}`;
          } finally {
            btn.disabled = false;
            btn.textContent = '🤖 AI 生成';
          }
        };

        /* 渲染已选视频列表 */
        const renderVideoList = () => {
          const box = $('#pm-video-list');
          if (!box) return;
          if (!videoFiles.length) { box.innerHTML = ''; return; }
          box.innerHTML = `
            <div class="tiny dim mb6">已选 ${videoFiles.length} / ${MAX_VIDEOS} 条${videoFiles.length > 1 ? '（第 1 条用你填的标题，其余自动生成）' : ''}</div>
            ${videoFiles.map((it, i) => `<div class="pm-video-item">
              <span class="pv-idx">${i + 1}</span>
              <span class="pv-name">${ui.esc(it.file.name)}</span>
              <span class="pv-size">${(it.file.size / 1024 / 1024).toFixed(1)} MB</span>
              <button type="button" class="pv-del" data-vdel="${i}" aria-label="移除">✕</button>
            </div>`).join('')}`;
          box.querySelectorAll('[data-vdel]').forEach((b) =>
            b.addEventListener('click', () => {
              const i = Number(b.dataset.vdel);
              videoFiles.splice(i, 1);
              syncPrimary();
              renderVideoList();
              renderPreview();
            })
          );
        };

        /* 把第一个视频同步到 videoFile / videoMeta / autoCover（兼容原有单条逻辑） */
        const syncPrimary = () => {
          const first = videoFiles[0];
          videoFile = first?.file || null;
          videoMeta = first?.meta || null;
          autoCover = first?.cover || null;
          const hint = $('#pm-video-hint');
          if (hint) {
            /*
             * 手机上（尤其微信内置浏览器、iOS Safari）<input multiple> 会被忽略，
             * 一次只能选一条。所以这里必须明确告诉用户「还能再加几条、点按钮继续」，
             * 否则用户以为只能发一条就走了。
             */
            if (!videoFiles.length) {
              hint.innerHTML = '把短视频拖到这里，或点下面选择';
            } else if (videoFiles.length < MAX_VIDEOS) {
              const left = MAX_VIDEOS - videoFiles.length;
              hint.innerHTML =
                `已选择 <b>${videoFiles.length}</b> / ${MAX_VIDEOS} 条` +
                `<br><span class="tiny" style="color:#0b74ff">还能再加 ${left} 条 —— 点下面「选择视频」继续选</span>`;
            } else {
              hint.innerHTML =
                `已选择 <b>${videoFiles.length}</b> / ${MAX_VIDEOS} 条` +
                `<br><span class="tiny dim">已达上限，发布时会逐条上传</span>`;
            }
          }

          // 按钮文案也跟着变，让「还能加」这件事更显眼
          const vbtn = $('#pm-video-btn');
          if (vbtn) {
            const left = MAX_VIDEOS - videoFiles.length;
            vbtn.textContent = left > 0
              ? `📎 ${videoFiles.length ? `再加一条（还差 ${left} 条）` : `选择视频（最多 ${MAX_VIDEOS} 条）`}`
              : `✅ 已选满 ${MAX_VIDEOS} 条`;
            vbtn.disabled = left <= 0;
            vbtn.style.opacity = left <= 0 ? '.55' : '';
          }
        };

        /* 渲染第一个视频的播放器 + 抽帧 */
        const renderPreview = () => {
          const box = $('#pm-video-preview');
          if (!box) return;
          const first = videoFiles[0];
          if (!first) { box.innerHTML = ''; return; }
          const url = URL.createObjectURL(first.file);
          box.innerHTML = `<video src="${url}" controls playsinline style="width:100%;border-radius:12px;max-height:320px;background:#000"></video>`;
          if ((first.meta?.frames || []).length) {
            box.insertAdjacentHTML('beforeend',
              `<div class="parsed-frames">${first.meta.frames
                .map((u) => `<img src="${u}" alt="">`)
                .join('')}</div>
              <div class="tiny dim mt4">已抽取 3 帧画面，AI 会据此识别内容${videoFiles.length > 1 ? '（仅第 1 条显示）' : ''}</div>`);
          }
          if (first.cover) {
            box.insertAdjacentHTML('beforeend',
              '<div class="tiny dim mt6">已自动截取封面帧（也可以自己上传封面替换）</div>');
          }
        };

        const setVideos = async (fileList) => {
          /*
           * 视频类型判断要宽一点。
           * 手机上（尤其微信内置浏览器、部分安卓文件选择器）
           * File.type 经常是空字符串，只认 MIME 会把用户选的视频直接丢掉，
           * 表现为「选了文件但提示请选择视频文件」。
           * 所以 MIME 为空时按扩展名兜底。
           */
          const VIDEO_EXT = /\.(mp4|mov|m4v|webm|avi|mkv|3gp|flv|mpeg|mpg|ts)$/i;
          const isVideoFile = (f) => {
            const mime = String(f.type || '');
            if (/^video\//i.test(mime)) return true;
            // mov 有时被识别成 application/octet-stream，交给扩展名判断
            if (!mime || mime === 'application/octet-stream') return VIDEO_EXT.test(f.name || '');
            return false;
          };
          const files = [...(fileList || [])].filter(isVideoFile);
          if (!files.length) {
            const names = [...(fileList || [])].map((f) => f.name).slice(0, 3).join('、');
            return ui.toast(
              names ? `这些不是视频文件：${names}` : '请选择视频文件（mp4 / mov / webm）',
              'err',
            );
          }

          const room = MAX_VIDEOS - videoFiles.length;
          if (room <= 0) return ui.toast(`最多 ${MAX_VIDEOS} 条，请先移除已有的`, 'err');
          if (files.length > room) ui.toast(`最多 ${MAX_VIDEOS} 条，只取了前 ${room} 个`, 'err');

          if (status) status.textContent = '正在解析视频…';
          for (const raw of files.slice(0, room)) {
            let f = raw;
            // 30~100MB 的视频先在浏览器压缩，上传更快；失败则原样上传（服务端兜底压缩）
            try {
              const vc = await import('./video-compress.js');
              if (vc.canCompressVideo(f)) {
                if (status) status.textContent = `正在压缩视频（${Math.round(f.size / 1048576)}MB）…`;
                const r = await vc.compressVideo(f, {
                  onProgress: (p) => {
                    if (status) status.textContent = `正在压缩视频 ${Math.round(p * 100)}%…`;
                  },
                });
                if (r.compressed) {
                  ui.toast(`视频已压缩 ${(r.saved / 1048576).toFixed(1)}MB，上传更快`, 'ok');
                  f = r.file;
                }
              }
            } catch {
              /* 浏览器压缩失败不影响发布 */
            }
            if (status) status.textContent = '正在解析视频…';
            const meta = await probeVideo(f);
            let cover = null;
            if (meta?.frame) {
              const blob = await canvasToBlob(meta.frame);
              if (blob) {
                cover = new File(
                  [blob],
                  `${(f.name || 'video').replace(/\.[^.]+$/, '')}-cover.jpg`,
                  { type: 'image/jpeg' },
                );
              }
            }
            videoFiles.push({ file: f, meta, cover });
          }
          syncPrimary();
          renderVideoList();
          renderPreview();
          if (status) status.textContent = '';
          if (genTitle && !$('#pm-title').value.trim()) await genTitle();

          // 大视频提示：上传完成后服务端会自动压缩（720p/540p/480p）
          const bigVideos = videoFiles.filter((v) => (v.file.size || 0) > 30 * 1048576);
          if (bigVideos.length) {
            ui.toast(
              `有 ${bigVideos.length} 个视频较大，上传后会自动压缩（约 720p），播放更流畅`,
              'ok',
            );
          }
        };

        $('#pm-video-btn').addEventListener('click', () => input.click());
        input.addEventListener('change', () => {
          const files = [...input.files];
          input.value = '';
          setVideos(files);
        });
        drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('dragging'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
        drop.addEventListener('drop', (e) => {
          e.preventDefault();
          drop.classList.remove('dragging');
          setVideos(e.dataTransfer.files);
        });

        $('#pm-cover-input').addEventListener('change', (e) => {
          coverFile = e.target.files[0] || null;
        });

        $('#pm-ai').addEventListener('click', () => { if (genTitle) genTitle(true); });

        /* 从链接导入：抓正文 → AI 生成标题副标题 */
        const pmUrlBtn = $('#pm-url-import');
        if (pmUrlBtn) {
          pmUrlBtn.addEventListener('click', async () => {
            const u = ($('#pm-url-src')?.value || '').trim();
            const tip = $('#pm-url-tip');
            const say = (m, c) => { if (tip) { tip.textContent = m || ''; tip.style.color = c || ''; } };
            if (!u) { say('请先粘贴链接', '#c0392b'); return; }
            if (!/^https?:\/\//i.test(u)) { say('链接要以 http:// 或 https:// 开头', '#c0392b'); return; }

            pmUrlBtn.disabled = true;
            pmUrlBtn.textContent = '抓取中…';
            say('正在抓取并解析…');
            try {
              const r = await service.aiFetchUrl(u);
              if (!r || !r.ok) { say(r?.note || '解析失败', '#c0392b'); return; }
              say(`✅ 已解析 ${r.chars} 字，正在生成标题…`, '#0e8f5f');

              // 用抓到的正文请求 AI 生成标题
              const gen = await service.feedAiTitle({ text: (r.text || '').slice(0, 1800), filename: r.title || '', kind: isLive ? 'live' : 'short' });
              const t = gen?.titles || {};
              if (t.title) $('#pm-title').value = t.title;
              if (t.subtitle) $('#pm-subtitle').value = t.subtitle;
              if (isLive && t.desc && $('#pm-desc')) $('#pm-desc').value = t.desc;
              say(t.title ? `✅ 已生成标题：${t.title}` : '已导入正文，可手动填写标题', '#0e8f5f');
              ui.toast('链接已导入', 'ok');
            } catch (err) {
              say(err.message || '导入失败', '#c0392b');
            } finally {
              pmUrlBtn.disabled = false;
              pmUrlBtn.textContent = '导入';
            }
          });
        }
      } else {
        $('#pm-pass-on').addEventListener('change', (e) => {
          $('#pm-pass-field').classList.toggle('hide', !e.target.checked);
        });
      }

      $('#pm-submit').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        let title = ($('#pm-title').value || '').trim();
        if (!title) {
          // 留空则现场生成一次
          if (genTitle) await genTitle(true);
          title = ($('#pm-title').value || '').trim();
        }
        if (!title) return ui.toast('请填写标题，或点「AI 生成」', 'err');
        if (!isLive && !videoFile) return ui.toast('请选择短视频文件', 'err');

        /*
         * 视频体积提醒：服务器到大陆的链路经常只有几 KB/s，
         * 几十 MB 的视频会传很久。先让用户知道，别等到一半才放弃。
         */
        if (!isLive && videoFile && videoFile.size > 15 * 1024 * 1024) {
          const mb = (videoFile.size / 1048576).toFixed(1);
          const ok = await ui.confirmDialog({
            title: '视频较大，可能传很久',
            message:
              `这个视频 ${mb}MB。当前网络较慢时，上传可能要十几分钟甚至更久。\n\n` +
              '建议先在微信里把视频发给自己（会自动压缩），再保存上传；' +
              '或用剪映导出 720p。\n\n仍要直接上传吗？',
            okText: '仍然上传',
          });
          if (!ok) return;
        }

        btn.disabled = true;
        const oldText = btn.textContent;

        /* ---- 多条：逐条上传 ---- */
        if (!isLive && videoFiles.length > 1) {
          const total = videoFiles.length;
          const baseSubtitle = ($('#pm-subtitle').value || '').trim();
          const baseDesc = ($('#pm-desc')?.value || '').trim();
          const ids = [];
          try {
            for (let i = 0; i < total; i++) {
              const it = videoFiles[i];
              btn.textContent = `上传中… (${i + 1}/${total})`;
              if (status) status.textContent = `正在发布第 ${i + 1} / ${total} 条…`;

              // 第 1 条用用户填的标题；其余用各自抽帧让 AI 生成
              let itemTitle = title;
              if (i > 0) {
                itemTitle = '';
                try {
                  const g = await service.feedAiTitle({
                    kind: 'short',
                    filename: it.file.name,
                    durationSec: Math.round(it.meta?.duration || 0),
                    width: it.meta?.width || 0,
                    height: it.meta?.height || 0,
                    frames: (it.meta?.frames || []).slice(0, 3),
                  });
                  itemTitle = (g?.titles?.title || '').trim();
                } catch { /* 失败就用兜底 */ }
                if (!itemTitle) itemTitle = `${title} ${i + 1}`;
              }

              /*
               * 视频先分片上传（>2MB 自动切片，每片 1MB），
               * 再用 fileId 建记录 —— 一次性 multipart 在手机上行下会超时。
               */
              const vidRec = await api.uploadFile(it.file, {
                onProgress: (pct) => {
                  if (status) status.textContent = `正在上传第 ${i + 1} / ${total} 条… ${pct}%`;
                  btn.textContent = `上传中… (${i + 1}/${total}) ${pct}%`;
                },
              });
              const vidId = (vidRec?.files?.[0] || vidRec)?.id || '';
              if (!vidId) throw new Error('视频上传失败，未拿到文件 ID');

              const coverToSend = coverFile && i === 0 ? coverFile : it.cover;
              let coverId = '';
              if (coverToSend) {
                try {
                  const cv = await api.uploadFile(coverToSend);
                  coverId = (cv?.files?.[0] || cv)?.id || '';
                } catch { /* 封面失败不影响发布 */ }
              }

              const r = await service.createFeedJson({
                type: 'short',
                title: itemTitle,
                subtitle: total > 1 && i > 0 ? '' : baseSubtitle,
                description: baseDesc,
                fileId: vidId,
                coverFileId: coverId,
              });
              ids.push(r.feed.id);
            }
            if (status) status.textContent = '';
            ui.toast(`已发布 ${ids.length} 条短视频`, 'ok');
            ctx.nav('#/shorts');
          } catch (err) {
            ui.toast(
              ids.length ? `已发布 ${ids.length} 条，第 ${ids.length + 1} 条失败：${err.message}` : err.message || '发布失败',
              'err',
            );
            btn.disabled = false;
            btn.textContent = oldText;
          }
          return;
        }

        btn.textContent = isLive ? '创建中…' : '上传中…';
        try {
          const subtitleVal = ($('#pm-subtitle').value || '').trim();
          const descVal = ($('#pm-desc').value || '').trim();

          let r;
          if (isLive) {
            // 直播没有视频文件，直接建
            const withPass = $('#pm-pass-on').checked;
            r = await service.createFeedJson({
              type,
              title,
              subtitle: subtitleVal,
              description: descVal,
              usePassword: withPass ? 1 : 0,
              password: withPass ? ($('#pm-pass').value || '').trim() : '',
            });
          } else {
            /*
             * 短视频：先分片上传视频（慢网也不会被 nginx 掐断），
             * 封面同理，最后用 fileId 建记录。
             */
            if (status) status.textContent = '正在上传视频…';
            const vidRec = await api.uploadFile(videoFile, {
              onProgress: (pct) => {
                if (status) status.textContent = `正在上传视频… ${pct}%`;
                btn.textContent = `上传中… ${pct}%`;
              },
            });
            const vidId = (vidRec?.files?.[0] || vidRec)?.id || '';
            if (!vidId) throw new Error('视频上传失败，未拿到文件 ID');

            const coverToSend = coverFile || autoCover;
            let coverId = '';
            if (coverToSend) {
              if (status) status.textContent = '正在上传封面…';
              try {
                const cv = await api.uploadFile(coverToSend);
                coverId = (cv?.files?.[0] || cv)?.id || '';
              } catch { /* 封面失败不影响发布 */ }
            }

            if (status) status.textContent = '正在发布…';
            btn.textContent = '发布中…';
            r = await service.createFeedJson({
              type,
              title,
              subtitle: subtitleVal,
              description: descVal,
              fileId: vidId,
              coverFileId: coverId,
            });
          }
          ui.toast(isLive ? '直播间已创建' : '短视频已发布', 'ok');
          /*
           * 跳转要分类型：
           *   直播 → 直播间 #/live/:id
           *   短视频 → 视频列表 #/shorts
           * 之前一律跳到 #/live/:id，短视视频会落到直播间页面报「不存在」，
           * 用户就以为「发布失败」—— 其实服务端已经 201 成功了。
           */
          if (isLive) ctx.nav(`#/live/${r.feed.id}`);
          else ctx.nav('#/shorts');
        } catch (err) {
          ui.toast(err.message || '发布失败', 'err');
          btn.disabled = false;
          btn.textContent = oldText;
        }
      });
    },
  };
}

/* 短视频 / 直播：属于 feeds 集合，与项目类 listings 是两套模型，单独走一个表单 */
const MEDIA_BLOCKS = [
  { id: 'drama', icon: '🎬', name: '短剧', desc: '上传剧集，上架短剧频道', href: '#/publish-drama' },
  { id: 'short', icon: '🎬', name: '短视频', desc: '上传视频，首页轮播展示' },
  { id: 'live', icon: '📡', name: '直播', desc: '建直播间，实时推流互动' },
  { id: 'news', icon: '📰', name: '新闻资讯', desc: '行业新闻 · 政策解读 · 企业动态' },
];

/**
 * 发布新闻资讯。
 *
 * 跟「发布信息」不是一张表 —— 资讯走 news 集合，
 * 所以这里有独立表单，字段也更像编辑后台：
 * 标题 / 摘要 / 正文 / 封面 / 来源 / 标签。
 */
/**
 * 发布新闻资讯。
 *
 * 三种输入方式：
 *   1. 手写（标题 / 摘要 / 正文）
 *   2. 粘贴链接 → 自动抓正文、标题、封面
 *   3. 拖入图片 / 文件 / 视频 → 图片作封面，其余作附件
 *
 * 附件跟正文一起提交，详情页能预览 PDF/PPT（复用 /api/preview）和播放视频。
 */
async function renderPublishNews(ctx) {
  let tags = [];
  try {
    const meta = await service.newsMeta();
    tags = (meta.tags || []).filter((t) => t.id && t.name).slice(0, 8);
  } catch {
    tags = [];
  }

  const html = `<div class="page">
    <div class="card card-pad" id="news-card">
      <div class="strong mb8">📰 发布新闻资讯</div>
      <div class="tiny dim mb12">
        行业新闻、政策解读、企业动态都可以发。可以直接粘链接，也可以把图片 / 文件 / 视频拖进来。
      </div>

      <a class="cat-card mb12" href="#/publish?category=project" style="display:inline-flex;padding:8px 12px">
        <span class="tiny">← 想发项目 / 活动 / 贸易？点这里</span>
      </a>

      <!-- 从链接导入 -->
      <div class="url-import mb12">
        <div class="row between mb6">
          <div class="strong" style="font-size:13px">🔗 从链接导入</div>
          <span class="tiny dim">自动抓取标题、正文和封面</span>
        </div>
        <div class="row gap8" style="align-items:center">
          <input class="input grow" id="news-url" maxlength="800" placeholder="粘贴新闻 / 公众号 / 招标公告链接">
          <button class="btn btn-sm btn-primary" id="news-url-btn" type="button" style="flex:none">导入</button>
        </div>
        <div class="tiny dim mt6" id="news-url-tip">抓取后可再手动改</div>
      </div>

      <!-- 批量导入链接 -->
      <div class="url-import mb12" id="news-batch-card">
        <div class="row between mb6">
          <div class="strong" style="font-size:13px">📚 批量导入链接 <span class="tiny dim">（每行一个，最多 10 条）</span></div>
          <button class="btn btn-sm" data-batch-toggle type="button">展开</button>
        </div>
        <div class="tiny dim">一次粘贴多条新闻链接，逐条抓取为独立草稿（标题 / 正文 / 配图），可逐条编辑后再批量发布。</div>
        <div data-batch-body class="hide mt8">
          <textarea class="textarea" id="news-batch-urls" style="min-height:88px" placeholder="每行粘贴一个新闻链接，例如：&#10;https://example.com/news/1.html&#10;https://example.com/news/2.html"></textarea>
          <div class="row gap8 mt8" style="flex-wrap:wrap">
            <button class="btn btn-sm btn-primary" data-batch-fetch type="button">批量抓取并生成草稿</button>
            <button class="btn btn-sm" data-batch-publish type="button" disabled>批量发布草稿</button>
            <button class="btn btn-sm" data-batch-clear type="button">清空</button>
          </div>
          <div class="tiny dim mt6" data-batch-tip></div>
          <div class="mt8" data-batch-list></div>
          <div class="tiny dim mt6">抓取为「原样导入」，不调用 AI 改写；草稿仅保存在本机浏览器，发布后才会公开。</div>
        </div>
      </div>

      <!-- 拖入 -->
      <div class="news-drop" id="news-drop">
        <div class="nd-ico">📥</div>
        <div class="nd-t">把图片 / 文件 / 视频拖到这里</div>
        <div class="nd-d">图片自动作封面 · 文档和视频作为附件 · 也可以点这里选文件</div>
        <input type="file" id="news-file-input" multiple hidden
          accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,.7z,.dwg,.dxf,.dwf,.dgn">
      </div>

      <!-- AI 帮写：把素材贴到正文框，点这里自动出标题 / 摘要 / 正文 -->
      <div class="ai-write-bar mt12">
        <div class="awb-txt">
          <div class="awb-t">不想自己写？把素材贴进「正文」，点这里</div>
          <div class="tiny dim">AI 会重新组织成一条资讯，不编造素材里没有的内容</div>
        </div>
        <button class="btn btn-sm btn-primary" id="news-ai-write" type="button" style="flex:none">🤖 AI 帮写</button>
      </div>

      <div class="field mt12">
        <label>标题 <span style="color:#e74c3c">*</span></label>
        <input class="input" id="news-title" maxlength="200" placeholder="一句话说清这条资讯的核心">
        <div class="tiny dim mt4"><span id="news-title-count">0</span>/200</div>
      </div>

      <div class="field">
        <label>摘要 <span class="tiny dim">（选填，列表里显示）</span></label>
        <textarea class="textarea" id="news-summary" maxlength="200" style="min-height:66px" placeholder="一两句话说清重点"></textarea>
      </div>

      <div class="field">
        <label>正文 <span style="color:#e74c3c">*</span></label>
        <textarea class="textarea" id="news-text" style="min-height:220px" placeholder="正文内容，至少 20 字。空行即分段。"></textarea>
        <div class="tiny dim mt4"><span id="news-text-count">0</span> 字（至少 20 字）</div>
      </div>

      <div class="field">
        <label>封面图 <span class="tiny dim">（选填，拖入图片会自动填这里）</span></label>
        <div class="row gap8" style="align-items:center">
          <button class="btn btn-sm" id="news-cover-btn" type="button">📷 选择图片</button>
          <input type="file" id="news-cover-input" accept="image/*" hidden>
          <span class="tiny dim" id="news-cover-name">未选择</span>
        </div>
        <img id="news-cover-prev" class="hide" alt=""
          style="margin-top:8px;width:100%;max-width:320px;border-radius:10px;display:block">
      </div>

      <div class="field">
        <label>附件 <span class="tiny dim">（选填，文档 / 视频 / 图片都行）</span></label>
        <div id="news-files" class="news-files"></div>
      </div>

      <div class="field">
        <label>来源 <span class="tiny dim">（选填，默认「小鱼来了」）</span></label>
        <input class="input" id="news-source" maxlength="60" placeholder="比如：小鱼来了 / 某某协会 / 转载自 xx">
      </div>

      <div class="field">
        <label>标签 <span class="tiny dim">（选填，最多 3 个）</span></label>
        <div class="chips" id="news-tags">
          ${tags.length
            ? tags.map((t) => `<a class="chip" href="javascript:;" data-tag="${ui.esc(t.id)}">${t.icon || ''} ${ui.esc(t.name)}</a>`).join('')
            : '<span class="tiny dim">暂无可用标签</span>'}
        </div>
      </div>

      <button class="btn btn-primary btn-block mt12" id="news-submit" type="button">发布资讯</button>
      <div class="tiny dim center mt8" id="news-tip"></div>
    </div>
  </div>`;

  return {
    title: '发布新闻资讯',
    content: html,
    showBack: true,
    activeTab: 'publish',
    async mount(root) {
      const $ = (sel) => root.querySelector(sel);
      const say = (msg, color) => {
        const tip = $('#news-tip');
        if (tip) {
          tip.textContent = msg || '';
          tip.style.color = color || '#8a94a6';
        }
      };

      /* ---------------- 字数统计 ---------------- */
      const titleEl = $('#news-title');
      const textEl = $('#news-text');
      titleEl?.addEventListener('input', () => {
        const c = $('#news-title-count');
        if (c) c.textContent = String(titleEl.value.length);
      });
      textEl?.addEventListener('input', () => {
        const c = $('#news-text-count');
        if (c) c.textContent = String(textEl.value.trim().length);
      });

      /* ---------------- 从链接导入 ---------------- */
      let coverFile = null;
      let coverPreviewUrl = '';
      let linkUrl = '';

      const importUrl = async () => {
        const u = String($('#news-url')?.value || '').trim();
        const tip = $('#news-url-tip');
        const setTip = (m, c) => {
          if (tip) {
            tip.textContent = m;
            tip.style.color = c || '';
          }
        };
        if (!u) return setTip('请先粘贴链接', '#c0392b');
        if (!/^https?:\/\//i.test(u)) return setTip('链接要以 http:// 或 https:// 开头', '#c0392b');

        const btn = $('#news-url-btn');
        btn.disabled = true;
        btn.textContent = '抓取中…';
        setTip('正在抓取并解析…');
        try {
          const r = await service.aiFetchUrl(u);
          if (!r || !r.ok) return setTip(r?.note || '解析失败', '#c0392b');
          linkUrl = u;

          // 标题：优先用网页标题，太短就别用
          // 标题可能抓成域名（公众号的 <title> 就是 mp.weixin.qq.com），这种别填
          const looksDomain = (v) =>
            /^https?:\/\//i.test(v) || /^(?:[\w-]+\.)+[a-z]{2,}$/i.test(v);
          const t = String(r.title || '').trim();
          if (t && t.length >= 4 && !looksDomain(t) && !titleEl.value.trim()) titleEl.value = t.slice(0, 200);
          titleEl.dispatchEvent(new Event('input'));

          // 正文
          const body = String(r.text || '').trim();
          // 正文保留原文全貌，不做截断
          if (body && !textEl.value.trim()) textEl.value = body;
          textEl.dispatchEvent(new Event('input'));

          // 摘要
          const sumEl = $('#news-summary');
          if (sumEl && !sumEl.value.trim() && body) sumEl.value = body.slice(0, 120);

          /*
           * 原文配图：第一张当封面，其余全部作为附件 ——
           * 「按源文件复制」不能把正文里的图丢掉。
           */
          const saved = Array.isArray(r.files) ? r.files : [];
          const first = saved[0];
          if (first && first.url && !coverPreviewUrl) {
            coverPreviewUrl = first.url;
            const prev = $('#news-cover-prev');
            if (prev) {
              prev.src = first.url;
              prev.classList.remove('hide');
              prev.style.display = 'block';
            }
            const nm = $('#news-cover-name');
            if (nm) nm.textContent = '已用网页配图';
          }
          // 去掉第一张（已作封面），其余进附件
          for (const f0 of saved.slice(first ? 1 : 0)) {
            if (!f0 || !f0.url) continue;
            if (picked.length >= 24) break;
            picked.push({ rec: f0, kind: 'image' });
          }
          paintFiles();

          const imgN = saved.length;
          if (!body && imgN) {
            /*
             * 图片型文章（公众号邀请函 / 海报最常见）：
             * 正文容器里只有图没有字，导入其实成功了，但用户看到「0 字」会以为失败。
             * 这里明确告诉他图已经拿到了，正文要自己补。
             */
            setTip(`⚠️ 这篇是图片型文章：已导入 ${imgN} 张图，正文没有文字，建议自己补两句说明`, '#b45309');
            ui.toast(`已导入 ${imgN} 张图，正文需要你补一下`, 'ok');
          } else if (!body) {
            setTip('这个链接没抓到正文（可能是登录页或纯图片页），可以换个链接，或直接粘贴文字', '#b45309');
          } else {
            setTip(`✅ 已按原文抓取 ${r.chars || body.length} 字${imgN ? ` + ${imgN} 张配图` : ''}`, '#0e8f5f');
            ui.toast('链接已导入', 'ok');
          }
        } catch (err) {
          setTip(err.message || '导入失败', '#c0392b');
        } finally {
          btn.disabled = false;
          btn.textContent = '导入';
        }
      };
      $('#news-url-btn')?.addEventListener('click', importUrl);
      $('#news-url')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          importUrl();
        }
      });

      /* ---------------- AI 帮写 ---------------- */
      $('#news-ai-write')?.addEventListener('click', async () => {
        const btn = $('#news-ai-write');
        const src = String($('#news-text')?.value || '').trim() || String($('#news-url')?.value || '').trim();
        if (!src) {
          ui.toast('先把素材贴到「正文」框里（链接也行）', 'err');
          $('#news-text')?.focus();
          return;
        }
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'AI 写作中…';
        say('AI 正在整理素材…');
        try {
          // 如果贴的是链接，先抓正文再交给 AI
          let source = src;
          if (!String($('#news-text')?.value || '').trim() && /^https?:\/\//i.test(src)) {
            say('正在抓取链接内容…');
            const r = await service.aiFetchUrl(src);
            if (r && r.ok && r.text) source = r.text;
          }

          const out = await service.newsWrite({ source, sourceName: String($('#news-source')?.value || '').trim() });
          if (!out || !out.ok) {
            say(out?.note || 'AI 生成失败', '#c0392b');
            ui.toast(out?.note || 'AI 生成失败', 'err');
            return;
          }
          titleEl.value = out.title || titleEl.value;
          textEl.value = out.text || textEl.value;
          const sumEl = $('#news-summary');
          if (sumEl && out.summary) sumEl.value = out.summary;
          titleEl.dispatchEvent(new Event('input'));
          textEl.dispatchEvent(new Event('input'));
          say(`✅ AI 已生成：${out.chars} 字，标题和摘要已填好`, '#0e8f5f');
          ui.toast('AI 帮写完成，可以再手动改', 'ok');
        } catch (err) {
          say(err.message || 'AI 生成失败', '#c0392b');
          ui.toast(err.message || 'AI 生成失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });

      /* ---------------- 封面 ---------------- */
      const setCoverFromFile = async (f) => {
        coverFile = f;
        const nameEl = $('#news-cover-name');
        if (nameEl) nameEl.textContent = `${f.name} · ${Math.round(f.size / 1024)} KB`;
        try {
          const dataUrl = await ui.readImageAsDataUrl(f, { maxSide: 1280, quality: 0.85 });
          coverPreviewUrl = dataUrl;
          const prev = $('#news-cover-prev');
          if (prev) {
            prev.src = dataUrl;
            prev.classList.remove('hide');
            prev.style.display = 'block';
          }
        } catch {
          /* 预览失败不影响上传 */
        }
      };

      const coverInput = $('#news-cover-input');
      $('#news-cover-btn')?.addEventListener('click', () => coverInput?.click());
      coverInput?.addEventListener('change', () => {
        const f = coverInput.files && coverInput.files[0];
        if (f) setCoverFromFile(f);
      });

      /* ---------------- 附件 ---------------- */
      const picked = []; // { file, name, size, kind }
      const kindOf = (f) => {
        const mime = String(f.type || '');
        const name = String(f.name || '').toLowerCase();
        if (/^image\//.test(mime)) return 'image';
        if (/^video\//.test(mime)) return 'video';
        if (/\.(pdf|docx?|xlsx?|pptx?|txt)$/.test(name) || mime.includes('pdf') || mime.includes('officedocument'))
          return 'doc';
        return 'other';
      };
      const ICON = { image: '🖼', video: '🎬', doc: '📄', other: '📎' };

      const paintFiles = () => {
        const box = $('#news-files');
        if (!box) return;
        if (!picked.length) {
          box.innerHTML = '<div class="tiny dim">还没有附件</div>';
          return;
        }
        box.innerHTML = picked
          .map((p, i) => {
            const nm = p.file ? p.file.name : (p.rec?.name || '附件');
            const sz = p.file ? p.file.size : Number(p.rec?.size) || 0;
            return `<div class="nf-row">
              <span class="nf-ico">${ICON[p.kind] || '📎'}</span>
              <span class="nf-name">${ui.esc(nm)}</span>
              <span class="nf-size">${Math.max(1, Math.round(sz / 1024))} KB</span>
              <button class="nf-x" type="button" data-i="${i}">✕</button>
            </div>`;
          })
          .join('');
      };
      paintFiles();

      $('#news-files')?.addEventListener('click', (ev) => {
        const btn = ev.target.closest('.nf-x');
        if (!btn) return;
        picked.splice(Number(btn.dataset.i), 1);
        paintFiles();
      });

      const addFiles = async (files) => {
        const list = [...files];
        for (const f of list) {
          const k = kindOf(f);
          // 第一张图片且还没有封面 → 直接当封面
          if (k === 'image' && !coverFile && !coverPreviewUrl) {
            await setCoverFromFile(f);
            continue;
          }
          if (picked.length >= 24) {
            ui.toast('附件最多 24 个', 'err');
            break;
          }
          picked.push({ file: f, kind: k });
        }
        paintFiles();
        if (list.length) say(`已添加 ${list.length} 个文件`, '#0e8f5f');
      };

      $('#news-file-input')?.addEventListener('change', (e) => {
        addFiles(e.target.files || []);
        e.target.value = '';
      });

      /* ---------------- 拖放 ---------------- */
      const drop = $('#news-drop');
      if (drop) {
        const multi = () => $('#news-file-input')?.click();
        drop.addEventListener('click', multi);
        let depth = 0;
        drop.addEventListener('dragenter', (e) => {
          e.preventDefault();
          depth += 1;
          drop.classList.add('over');
        });
        drop.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        });
        drop.addEventListener('dragleave', () => {
          depth = Math.max(0, depth - 1);
          if (!depth) drop.classList.remove('over');
        });
        drop.addEventListener('drop', (e) => {
          e.preventDefault();
          // 必须阻止冒泡，否则卡片上的兜底监听会再收一次，附件重复两份
          e.stopPropagation();
          depth = 0;
          drop.classList.remove('over');
          const files = e.dataTransfer?.files;
          if (files && files.length) addFiles(files);
        });
      }

      // 整张卡片也接受拖放，避免用户拖歪
      const card = $('#news-card');
      if (card) {
        card.addEventListener('dragover', (e) => {
          if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
        });
        card.addEventListener('drop', (e) => {
          if (!e.dataTransfer?.files?.length) return;
          e.preventDefault();
          // 拖到拖入区已经处理过了，这里不再重复
          if (e.target.closest('#news-drop')) return;
          addFiles(e.dataTransfer.files);
        });
      }

      /* ---------------- 标签 ---------------- */
      const tagPicked = new Set();
      $('#news-tags')?.addEventListener('click', (ev) => {
        const chip = ev.target.closest('[data-tag]');
        if (!chip) return;
        const id = chip.dataset.tag;
        if (tagPicked.has(id)) {
          tagPicked.delete(id);
          chip.classList.remove('active');
        } else {
          if (tagPicked.size >= 3) return ui.toast('最多选 3 个标签', 'err');
          tagPicked.add(id);
          chip.classList.add('active');
        }
      });

      /*
       * 资讯发布成功后：问一句要不要生成短视频。
       * 和项目发布同一套选择（20/40/60/90 秒 + 旁白），走 /api/news/:id/make-short。
       */
      const askNewsShort = (newsId) =>
        new Promise((resolve) => {
          if (!newsId) return resolve(false);
          let seconds = 20;
          let voiceGender = 'auto';
          let scene = '';
          const mask = document.createElement('div');
          mask.className = 'cbook-mask';
          mask.innerHTML = `<div class="cbook-sheet">
            <div class="cbook-head">
              <div>
                <div class="strong">🎬 要不要生成资讯短视频？</div>
                <div class="tiny dim">用资讯标题 + 背景图合成竖版视频，可配旁白（可选男女声）</div>
              </div>
              <button class="cbook-x" type="button" aria-label="关闭">✕</button>
            </div>
            <div style="display:flex;gap:8px;margin:12px 0 6px">
              ${[20, 40, 60, 90]
                .map(
                  (s) =>
                    `<button class="btn btn-sm ${s === seconds ? 'btn-primary' : ''}" type="button" data-nsec="${s}" style="flex:1">${s} 秒</button>`,
                )
                .join('')}
            </div>
            <label class="cbook-label" style="display:flex;align-items:center;gap:8px;margin-top:10px">
              <input type="checkbox" id="ns-voice" checked>
              <span>配旁白（自动朗读标题与摘要）</span>
            </label>
            <div class="row gap8 mt8" id="ns-gender-row">
              <button class="btn btn-sm btn-primary" type="button" data-ngender="auto" style="flex:1">🎙 自动</button>
              <button class="btn btn-sm" type="button" data-ngender="female" style="flex:1">👩 女声</button>
              <button class="btn btn-sm" type="button" data-ngender="male" style="flex:1">👨 男声</button>
            </div>
            <div class="mt8">
              <div class="cbook-label" style="margin-bottom:4px">AI 人像场景 <span class="tiny dim">（设置 AI 人像后生效）</span></div>
              <select id="ns-scene" class="input" style="width:100%;height:36px;font-size:13px;padding:0 8px">
                <option value="">使用短视频设置里的默认场景</option>
                <option value="subway">地铁</option>
                <option value="office">办公室</option>
                <option value="park">公园</option>
                <option value="airport">飞机场</option>
                <option value="street">街上</option>
                <option value="cafe">咖啡厅</option>
                <option value="meeting">会议室</option>
                <option value="mall">商场</option>
                <option value="train">高铁</option>
                <option value="study">书房</option>
              </select>
            </div>
            <div class="tiny dim mt6">生成约需 10~40 秒，完成后可在短视频里看到</div>
            <div class="row gap8 mt12">
              <button class="btn btn-primary grow" id="ns-go" type="button">生成短视频</button>
              <button class="btn grow" id="ns-skip" type="button">不用了</button>
            </div>
          </div>`;
          document.body.appendChild(mask);
          const close = (v) => {
            mask.remove();
            resolve(v);
          };
          mask.querySelector('.cbook-x').addEventListener('click', () => close(false));
          mask.querySelector('#ns-skip').addEventListener('click', () => close(false));
          mask.addEventListener('click', (e) => {
            if (e.target === mask) close(false);
          });
          mask.querySelectorAll('[data-nsec]').forEach((b) => {
            b.addEventListener('click', () => {
              seconds = Number(b.getAttribute('data-nsec')) || 20;
              mask.querySelectorAll('[data-nsec]').forEach((x) => x.classList.toggle('btn-primary', x === b));
            });
          });
          mask.querySelectorAll('[data-ngender]').forEach((b) => {
            b.addEventListener('click', () => {
              voiceGender = b.getAttribute('data-ngender') || 'auto';
              mask.querySelectorAll('[data-ngender]').forEach((x) => x.classList.toggle('btn-primary', x === b));
            });
          });
          mask.querySelector('#ns-go').addEventListener('click', async () => {
            const voice = Boolean(mask.querySelector('#ns-voice')?.checked);
            scene = String(mask.querySelector('#ns-scene')?.value || '');
            close(true);
            ui.showLoading(`正在生成 ${seconds} 秒资讯短视频…`);
            try {
              const r = await service.makeNewsShort(newsId, { seconds, voice, voiceGender, scene });
              ui.hideLoading();
              ui.toast(r && r.voiceApplied ? '短视频已生成（含旁白）' : '短视频已生成', 'ok');
              ctx.nav('#/shorts');
            } catch (err) {
              ui.hideLoading();
              ui.toast(err.message || '生成失败', 'err');
            }
          });
        });

      /* ---------------- 提交 ---------------- */
      const btn = $('#news-submit');
      btn?.addEventListener('click', async () => {
        const title = String(titleEl?.value || '').trim();
        const summary = String($('#news-summary')?.value || '').trim();
        const text = String(textEl?.value || '').trim();
        const sourceName = String($('#news-source')?.value || '').trim();

        if (title.length < 4) return ui.toast('标题至少 4 个字', 'err');
        if (text.length < 20) return ui.toast('正文至少 20 个字', 'err');

        btn.disabled = true;
        const old = btn.textContent;
        try {
          /* 附件和封面上传；单个失败不阻塞整体 */
          const attachments = [];
          const uploadOne = async (file) => {
            try {
              const up = await api.uploadFile(file);
              const f0 = (up && up.files && up.files[0]) || up;
              return f0 && f0.url ? f0 : null;
            } catch (err) {
              console.warn('[news] 上传失败:', file.name, err && err.message);
              return null;
            }
          };

          let coverUrl = coverPreviewUrl;
          if (coverFile) {
            btn.textContent = '上传封面…';
            const c = await uploadOne(coverFile);
            if (c) coverUrl = c.url;
            else coverUrl = '';
          }

          for (let i = 0; i < picked.length; i++) {
            const p = picked[i];
            // 网页配图导进来时已经上传好了，直接用
            if (p.rec) {
              attachments.push({
                id: p.rec.id,
                name: p.rec.name || '配图',
                mime: p.rec.mime || '',
                size: Number(p.rec.size) || 0,
                url: p.rec.url,
                kind: p.kind || 'image',
              });
              continue;
            }
            btn.textContent = `上传附件 ${i + 1}/${picked.length}…`;
            const rec = await uploadOne(p.file);
            if (rec) {
              attachments.push({
                id: rec.id,
                name: rec.name || p.file.name,
                mime: rec.mime || p.file.type,
                size: rec.size || p.file.size,
                url: rec.url,
                kind: p.kind,
              });
            }
          }

          btn.textContent = '发布中…';
          const r = await service.newsCreate({
            title,
            summary,
            text,
            coverUrl,
            sourceName,
            link: linkUrl,
            tags: [...tagPicked],
            attachments,
          });
          const id = (r && (r.id || (r.news && r.news.id))) || r?.data?.id;
          if (attachments.length < picked.length) {
            ui.toast(`已发布，${picked.length - attachments.length} 个附件上传失败`, 'err');
          } else {
            ui.toast('资讯已发布', 'ok');
          }
          // 问一句要不要生成短视频（失败不影响发布结果）
          try {
            await askNewsShort(id);
          } catch {
            /* ignore */
          }
          ctx.nav(id ? `#/news/${id}` : '#/news');
        } catch (err) {
          say(err.message || '发布失败', '#c0392b');
          ui.toast(err.message || '发布失败', 'err');
          btn.disabled = false;
          btn.textContent = old;
        }
      });

      mountPublishBatch({ root, kind: 'news', userId: ctx.state.user?.id || '' });
    },
  };
}

export async function renderPublish(ctx, params) {
  if (!isLoggedIn()) {
    ctx.nav(`#/login?redirect=${encodeURIComponent('#/publish')}`);
    return { title: '发布信息', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>', noTab: true };
  }

  const taxonomy = ctx.state.taxonomy || {};
  const editing = params.edit ? await service.listing(params.edit).then((r) => r.listing).catch(() => null) : null;
  const category = editing?.category || params.category || 'project';

  // 短剧有独立发布入口（#/publish-drama），这里兜底跳转
  if (!editing && category === 'drama') {
    ctx.nav('#/publish-drama');
    return { title: '发布短剧', content: '<div class="page"></div>', noTab: true };
  }

  // 新闻资讯走独立表单
  if (category === 'news') {
    return renderPublishNews(ctx);
  }

  // 短视频 / 直播走独立表单
  if (category === 'short' || category === 'live') {
    return renderPublishMedia(ctx, category, taxonomy);
  }

  const cat = (taxonomy.categories || []).find((c) => c.id === category) || { types: [] };

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="strong mb8">1. 选择发布板块</div>
      <div class="cat-grid">
        ${(taxonomy.categories || []).map((c) => `<a class="cat-card ${c.id === category ? 'active' : ''}" href="#/publish?category=${c.id}" style="${c.id === category ? 'border-color:var(--brand);background:var(--brand-050)' : ''}">
          <div class="ico">${c.icon}</div><div class="name">${ui.esc(c.name)}</div>
          <div class="desc">${ui.esc((c.types || []).slice(0, 2).map((t) => t.name).join('/'))}</div>
        </a>`).join('')}
        ${MEDIA_BLOCKS.map((m) => `<a class="cat-card ${m.id === category ? 'active' : ''}" href="${m.href || '#/publish?category=' + m.id}" style="${m.id === category ? 'border-color:var(--brand);background:var(--brand-050)' : ''}">
          <div class="ico">${m.icon}</div><div class="name">${ui.esc(m.name)}</div>
          <div class="desc">${ui.esc(m.desc)}</div>
        </a>`).join('')}
      </div>
    </div>

    ${editing ? '' : `<div class="card card-pad mt12" id="pub-batch-card">
      <div class="row between mb6">
        <div class="strong" style="font-size:13.5px">📚 批量导入链接 <span class="tiny dim">（每行一个，最多 10 条）</span></div>
        <button class="btn btn-sm" data-batch-toggle type="button">展开</button>
      </div>
      <div class="tiny dim">一次粘贴多条链接，逐条抓取为独立草稿（标题 / 正文 / 配图 / 原文链接），可逐条编辑后再批量发布。当前板块：${ui.esc(cat?.name || category)}。</div>
      <div data-batch-body class="hide mt8">
        <textarea class="textarea" id="pub-batch-urls" style="min-height:88px" placeholder="每行粘贴一个链接，例如：&#10;https://example.com/news/1.html&#10;https://example.com/news/2.html"></textarea>
        <div class="row gap8 mt8" style="flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" data-batch-fetch type="button">批量抓取并生成草稿</button>
          <button class="btn btn-sm" data-batch-publish type="button" disabled>批量发布草稿</button>
          <button class="btn btn-sm" data-batch-clear type="button">清空</button>
        </div>
        <div class="tiny dim mt6" data-batch-tip></div>
        <div class="mt8" data-batch-list></div>
        <div class="tiny dim mt6">抓取为「原样导入」，不调用 AI 改写；分类专属字段（如活动开始时间）沿用页面表单当前填写值。草稿仅保存在本机浏览器，发布后才会公开。</div>
      </div>
    </div>`}

    <div class="card card-pad mt12">
      <div class="strong mb8">2. 输入内容 或 导入文件</div>

      <div class="url-import mb12">
        <div class="row between mb6">
          <div class="strong" style="font-size:13px">🔗 从链接导入正文</div>
          <span class="tiny dim">自动抓取并解析</span>
        </div>
        <div class="row gap8" style="align-items:center">
          <input class="input grow" id="pub-url-src" maxlength="800" placeholder="粘贴招标公告 / 新闻 / 公众号文章链接">
          <button class="btn btn-sm btn-primary" id="pub-url-import" type="button" style="flex:none">导入</button>
        </div>
        <div class="tiny dim mt6" id="pub-url-tip">抓取后会解析出正文，并自动过滤广告、联系方式与二维码；接着点「第一步：AI 汇总资料」即可</div>
        <div id="pub-url-result" class="mt8"></div>

        <!--
          原文链接：只记录来源，不抓取正文（抓正文用上面的「从链接导入」）。
          之前把它整个去掉了，导致用户没法手动填写原文地址；
          这里保留可见输入框 + 实时格式校验，并明确和「导入」区分开。
        -->
        <div class="field mt12">
          <label>原文链接 <span class="dim">（选填）</span></label>
          <input class="input" id="pub-link" type="url" inputmode="url" maxlength="800"
            autocomplete="url" placeholder="https://… 政府公告或新闻原文地址"
            value="${ui.esc(editing?.link || '')}">
          <div class="hint" id="pub-link-hint">以 http:// 或 https:// 开头，发布后显示成「查看原文」</div>
        </div>
      </div>
      <div class="row between mb6">
        <div class="strong" style="font-size:13px">📝 项目情况</div>
        <div class="row gap12">
          <a class="tiny" href="javascript:;" id="pub-image-ocr" style="color:var(--brand,#0b74ff)">📷 截图/长图导入</a>
          <a class="tiny" href="javascript:;" id="pub-paste-import" style="color:var(--brand,#0b74ff)">📋 粘贴导入</a>
          <a class="tiny" href="javascript:;" id="pub-text-demo" style="color:var(--brand,#0b74ff)">填入示例</a>
        </div>
      </div>
      <input type="file" id="pub-image-ocr-input" accept="image/*" multiple hidden>
      <textarea class="textarea" id="pub-text" style="min-height:180px" placeholder="把项目情况写在这里，例如：
山东东营 200MW 渔光互补光伏电站 EPC 总承包招标
总投资约 8.6 亿元，工期 14 个月
要求电力工程施工总承包一级资质，近三年 100MW 以上业绩不少于 2 个">${ui.esc(editing?.text || '')}</textarea>
        <div class="warn-note hide mt8" id="pub-contact-warn"></div>

      <div class="upload-zone" id="pub-drop">
        <div class="upload-zone-ico">📥</div>
        <div class="upload-zone-main">把文件或<b>整个文件夹</b>拖到这里</div>
        <div class="upload-zone-sub" id="pub-drop-hint">PPT · Word · Excel · PDF · CAD · 图片 · 视频 · 压缩包；<b>只传图片也会自动识别文字填入正文</b></div>
        <div class="row gap8 mt12" style="justify-content:center;flex-wrap:wrap">
          <button class="btn btn-sm btn-outline" id="pub-import" type="button">📎 选择文件</button>
          <button class="btn btn-sm btn-outline" id="pub-import-dir" type="button">📁 选择文件夹</button>
          <button class="btn btn-sm btn-primary" id="pub-wechat-note" type="button">📋 微信笔记导入</button>
        </div>
      </div>
      <input type="file" id="pub-file-input" multiple accept="${ACCEPT}" style="display:none">
      <input type="file" id="pub-dir-input" webkitdirectory directory multiple style="display:none">
      <div class="row between mt8">
        <span class="tiny dim" id="pub-upload-status"></span>
      </div>
      <div id="pub-upload-queue"></div>
      <div id="pub-files" class="row wrap gap8 mt8"></div>

      <!-- 按品牌 / 型号自动找图（没上传图片时用） -->
      <div class="wphoto-box mt12" id="wphoto-box">
        <div class="row between" style="align-items:baseline">
          <div class="strong" style="font-size:13px">🔍 按品牌 / 型号自动找图</div>
          <span class="tiny dim">从公开图库检索，点一张设为封面</span>
        </div>
        <div class="row gap8 mt8">
          <input class="input grow" id="wphoto-q" maxlength="60" placeholder="例如：华为 SUN2000-100KTL 逆变器 / 杭州西奥电梯">
          <button class="btn btn-sm btn-primary" id="wphoto-go" type="button" style="flex:none">搜图</button>
        </div>
        <div class="tiny dim mt6" id="wphoto-tip">标题里带品牌或型号时，发布时会自动搜一批候选图；没选封面就默认用第一张</div>
        <div class="wphoto-grid" id="wphoto-grid"></div>
      </div>

      <div class="tiny dim mt8">AI 会自动读取上传文件里的文字（PPT / PDF / Word / Excel / 图片 / 视频画面），据此生成标题并解析项目。CAD 图纸（.dwg / .dxf）只保存下载，不解析内容。</div>
      <div class="upload-cert-hint">
        💡 <b>营业执照、身份证、备案证等证照材料，请上传到「企业资质认证」</b>，不要放在项目附件里 ——
        附件里的图片会被用作项目封面和分享图，证照信息可能因此公开显示。
        <a href="#/qualification" class="upload-cert-link">去认证 ›</a>
      </div>

      <div class="card card-pad mt12">
        <div class="row between mb8">
          <div class="strong">📝 内容段落（可选）</div>
          <span class="tiny dim">可加多段，每段独立配图</span>
        </div>
        <div class="tiny dim mb12">正文写不下的细节、分项说明、图纸附件，可以分成多段补充，每段可拖入文件，详情页按顺序展示。</div>
        <div id="pub-blocks"></div>
        <button class="btn btn-sm btn-outline btn-block mt8" id="pub-block-add" type="button">＋ 添加一个段落</button>
      </div>

      <div class="card card-pad mt12">
        <div class="row between">
          <div class="strong">📍 位置（可选）</div>
          <label class="switch"><input type="checkbox" id="pub-use-loc" ${editing?.location ? 'checked' : ''}><span class="slider"></span></label>
        </div>
        <div class="tiny dim mt4">可以只给自己留个记录，也可以公开到详情页方便对方线下对接。</div>
        <div id="pub-loc-body" class="${editing?.location ? '' : 'hide'} mt12">
          <div class="row gap8">
            <button class="btn btn-sm btn-outline" id="pub-loc-get" type="button">📡 获取当前位置</button>
            <span class="tiny dim" id="pub-loc-status" style="align-self:center"></span>
          </div>
          <div class="field mt8">
            <label>地址 <span class="tiny dim">（手填后点「定位」即可换成坐标）</span></label>
            <div class="row gap8">
              <input class="input grow" id="pub-address" maxlength="200" placeholder="如：上海市黄浦区人民广场" value="${ui.esc(editing?.location?.address || '')}">
              <button class="btn btn-sm btn-outline" id="pub-loc-search" type="button">🔍 定位</button>
            </div>
          </div>
          <div id="pub-loc-map" class="loc-map hide"></div>
          <div class="row between">
            <span class="small">对其他人公开位置</span>
            <label class="switch"><input type="checkbox" id="pub-loc-public" ${editing?.location?.public ? 'checked' : ''}><span class="slider"></span></label>
          </div>
          <div class="tiny dim mt4">关闭时仅你和管理员可见，用于线下对接前自己确认。</div>
        </div>
      </div>

      <div class="secret-box mt12">
        <div class="row between">
          <div class="strong">🔒 文件保密</div>
          <label class="switch"><input type="checkbox" id="pub-secret-enabled" ${editing?.fileSecret?.enabled ? 'checked' : ''}><span class="slider"></span></label>
        </div>
        <div class="tiny dim mt4">开启后，附件只能凭密码<b>在线查看</b>，页面不提供下载入口；密码在有效期内可用。</div>

        <div id="pub-secret-body" class="${editing?.fileSecret?.enabled ? '' : 'hide'}">
          <div class="field mt12">
            <label>查看密码 ${editing?.fileSecret?.hasPassword ? '<span class="tiny dim">（留空则不修改）</span>' : '<span style="color:var(--danger)">*</span>'}</label>
            <div class="row gap8">
              <input class="input" id="pub-secret-pwd" maxlength="32" placeholder="至少 4 位，请自行告知对方" style="flex:2">
              <button class="btn btn-sm" type="button" id="pub-secret-gen">随机生成</button>
            </div>
            <div class="tiny dim mt4">密码只以哈希形式保存，平台也无法查看原文，请自行记下。</div>
          </div>
          <div class="field">
            <label>有效期（发布者决定）</label>
            <select class="select" id="pub-secret-ttl">
              ${[1, 2, 3, 4, 6, 8, 12].map((h) => `<option value="${h}" ${Number(editing?.fileSecret?.ttlHours) === h ? 'selected' : (h === 6 && !editing?.fileSecret?.ttlHours ? 'selected' : '')}>${h} 小时</option>`).join('')}
            </select>
            <div class="tiny dim mt4">过期后需要重新输入密码。</div>
          </div>
          <div class="warn-note">⚠️ <b>如实说明</b>：浏览器无法真正阻止下载 —— 能看到的内容都可以被截图、录屏或另存。这里挡住的是「随手下载」这条路，并让每次访问都有据可查。</div>
        </div>
      </div>
    </div>


    <div class="card card-pad mt12">
      <div class="row between mb8">
        <div class="strong">3. AI 智能生成</div>        <span class="tiny dim">先汇总、再生成，可反复重来</span>
      </div>

      <div class="step-hint mb12">
        <b>第一步：AI 汇总资料</b> —— 把你填的文字和导入的文件先读一遍，汇总成一份结构化摘要。
        <br><b>第二步：生成项目信息</b> —— 基于汇总结果生成主副标题、关键词与可靠性分析。
      </div>

      <button class="btn btn-primary btn-block" id="pub-summarize">📋 第一步：AI 汇总资料</button>

      <div id="pub-summary" class="mt12"></div>

      <button class="btn btn-primary btn-block mt12" id="pub-ai" disabled>🤖 第二步：生成项目信息（主副标题 + 解析）</button>
      <div class="tiny dim center mt4" id="pub-ai-lock">请先完成第一步的资料汇总</div>

      <div class="pub-title-box mt16">
        <div class="row between mb8">
          <div class="strong" style="font-size:13.5px">📝 发布标题</div>
          <span class="tiny dim">AI 生成，可直接改</span>
        </div>
        <div class="field">
          <label>品牌 / 型号 <span class="tiny dim">（填了就自动生成产品名）</span></label>
          <div class="row gap8">
            <input class="input grow" id="pub-brand" maxlength="40" placeholder="品牌，如 戴尔">
            <input class="input grow" id="pub-model" maxlength="60" placeholder="型号，如 B300-3T">
            <button class="btn btn-sm" id="pub-pname" type="button" style="flex:none">✨ 生成</button>
          </div>
          <div class="tiny dim mt4" id="pub-pname-tip">规范成「品牌 + 型号 + 品类」，搜索结果和转发文案都更整齐</div>
          <div class="chips mt8" id="pub-pname-out"></div>
        </div>

        <div class="field">
          <label>主标题</label>
          <input class="input" id="pub-title" maxlength="120" placeholder="点上面「第二步」自动生成，也可以自己写" value="${ui.esc(editing?.title || '')}">
          <div class="chips mt8" id="pub-title-prefix">
            <span class="tiny dim" style="margin-right:4px">标题前缀：</span>
            ${['投资', '融资', 'EPC', '采购', '招标', '转让', '合作', '租赁', '服务', '招聘']
              .map((x) => `<a class="chip" data-prefix="${x}">${x}｜</a>`)
              .join('')}
          </div>
        </div>
        <div class="field">
          <label>副标题 <span class="tiny dim">（选填）</span></label>
          <input class="input" id="pub-subtitle" maxlength="200" placeholder="补充说明金额、规模、期限等关键信息" value="${ui.esc(editing?.subtitle || '')}">
        </div>
        <div class="tiny dim">这两项会作为信息标题显示，不填也能发布（会自动取正文首行）。</div>
      </div>

      <div id="pub-ai-result" class="mt12"></div>
      <div id="pub-split-box" class="mt12"></div>
    </div>

    <div class="card card-pad mt12" id="pub-fields" style="display:none">
      <div class="strong mb8">4. 补充信息要素</div>

      <div class="field">
        <label>类型</label>
        <select class="select" id="pub-type">
          <option value="">请选择</option>
          ${(cat.types || []).map((t) => `<option value="${ui.esc(t.id)}" ${editing?.type === t.id ? 'selected' : ''}>${ui.esc(t.name)}${t.desc ? `（${ui.esc(t.desc.slice(0, 20))}…）` : ''}</option>`).join('')}
        </select>
      </div>

      <div id="pub-cat-fields"></div>

      <label class="checkbox"><input type="checkbox" id="pub-ai-reply" checked> <span>允许 AI 助理代表我回复留言</span></label>
    </div>

    <div class="card card-pad mt12" id="pub-duration" style="display:none">
      <div class="strong mb8">5. 选择发布期限</div>
      <div class="chips" id="pub-duration-chips">
        ${(taxonomy.durations || []).map((d) => `<a class="chip ${d.days === 30 ? 'active' : ''}" data-days="${d.days}">${ui.esc(d.label)} · ${ui.esc(d.desc)}</a>`).join('')}
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="row between mb8">
        <div class="strong">📇 联系方式</div>
        <span class="tiny dim">选填 · 不公开显示</span>
      </div>

      <div class="contact-ai mb12">
        <div class="row between mb6">
          <div class="strong" style="font-size:13px">粘贴文字，自动填下面四项</div>
          <span class="tiny dim">AI 识别</span>
        </div>
        <textarea class="input" id="pub-contact-src" rows="2" maxlength="2000"
          placeholder="把名片、微信签名、聊天记录，或带联系方式的文字粘到这里，例如：&#10;联系人 张工 13800001234 微信 zhanggong888 山东鲁能新能源工程有限公司"></textarea>
        <div class="row gap8 mt8" style="align-items:center;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" id="pub-contact-ai" type="button">🤖 识别并填入</button>
          <button class="btn btn-sm" id="pub-contact-photo" type="button">📷 名片 / 截图</button>
          <button class="btn btn-sm" id="pub-contact-book" type="button">📇 从通讯录选择</button>
          <input type="file" id="pub-contact-photo-input" accept="image/*" hidden>
          <span class="tiny dim" id="pub-contact-ai-tip"></span>
        </div>
        <div class="tiny dim mt4">名片图可以直接拖到这块区域，或截图后 Ctrl+V 粘贴；填好的联系方式会同步进你的通讯录</div>
      </div>

      <div class="row gap8">
        <div class="field grow">
          <label>联系人</label>
          <input class="input" id="pub-contact-name" placeholder="称呼" value="${ui.esc(editing?.contact?.name || ctx.state.user?.nickname || '')}">
        </div>
        <div class="field grow">
          <label>联系电话</label>
          <input class="input" id="pub-phone" placeholder="手机号" value="${ui.esc(editing?.contact?.phone || ctx.state.user?.phone || '')}">
        </div>
      </div>
      <div class="row gap8">
        <div class="field grow">
          <label>微信号</label>
          <input class="input" id="pub-wechat" placeholder="选填" value="${ui.esc(editing?.contact?.wechat || ctx.state.user?.wechatId || '')}">
        </div>
        <div class="field grow">
          <label>企业名称</label>
          <input class="input" id="pub-company" placeholder="选填" value="${ui.esc(editing?.company || ctx.state.user?.company || '')}">
        </div>
      </div>
      <div class="privacy-note">
        🔒 <b>联系方式不会公开显示。</b>发布后只有你自己、管理员，以及已发起项目对接成为项目成员的人能看到电话与微信。
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="row between mb8">
        <div class="strong">🤝 居间信息</div>
        <span class="tiny dim">选填</span>
      </div>
      <div class="tiny dim mb12">
        介绍人、居间费、分成约定这类内容，<b>对读者完全不公开</b>，
        只有你自己和管理员能看到，方便内部对账与跟进。
      </div>
      <div class="row gap8">
        <div class="field grow">
          <label>居间方 / 介绍人</label>
          <input class="input" id="pub-im-party" maxlength="80" placeholder="姓名或公司"
            value="${ui.esc(editing?.intermediary?.party || '')}">
        </div>
        <div class="field grow">
          <label>居间费</label>
          <input class="input" id="pub-im-fee" maxlength="120" placeholder="如 成交额 1%，或 20 万"
            value="${ui.esc(editing?.intermediary?.fee || '')}">
        </div>
      </div>
      <div class="field">
        <label>补充说明 <span class="tiny dim">（选填）</span></label>
        <textarea class="textarea" id="pub-im-note" rows="2" maxlength="500"
          placeholder="分成节点、结算方式、需要注意的约定等">${ui.esc(editing?.intermediary?.note || '')}</textarea>
      </div>
      <div class="field">
        <label>额外可见人 <span class="tiny dim">（选填 · 手机号，多个用逗号分隔）</span></label>
        <input class="input" id="pub-im-viewers" maxlength="200"
          placeholder="比如你的合伙人、财务，填手机号即可"
          value="${ui.esc((editing?.intermediaryViewersMasked || editing?.intermediaryViewers || []).join('，'))}">
        <div class="tiny dim mt4">除了你自己和管理员，这些人也能看到居间信息。对方还没注册也可以先填。</div>
      </div>
    </div>

    <div class="card card-pad mt12" id="pub-actions" style="display:none">
      <div class="btn-group">
        <button class="btn" id="pub-draft">存为草稿</button>
        <button class="btn btn-primary" id="pub-submit">立即发布</button>
      </div>
      <div class="tiny dim mt8">发布后信息会按行业与城市推送给关注了相关领域的用户；留言区由 AI 助理协助应答。</div>
    </div>
  </div>`;

  return {
    title: editing ? '编辑信息' : '发布信息',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'publish',
    async mount(root) {
      /*
       * 浏览器插件导入入口。
       *
       * 有些页面服务端抓不到：纯前端渲染的（天翼AI 控制台这类）、
       * 需要登录才出内容的、或有限制反爬的。
       * 但用户自己的浏览器是「已登录 + 已渲染」的，插件在那里取正文最可靠。
       *
       * 插件抓完会打开本页并调用 window.__xyllExtImport(payload)。
       * 这里只负责填进去，绝不自动发布 —— 必须用户自己确认后点「立即发布」。
       */
      window.__xyllExtImport = (payload = {}) => {
        try {
          const p = payload || {};
          const setVal = (sel, val) => {
            if (!val) return false;
            const el = document.querySelector(sel);
            if (!el) return false;
            el.value = val;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          };
          const title = String(p.title || '').slice(0, 120);
          const text = String(p.text || '').slice(0, 40000);
          const filledTitle = setVal('#pub-title', title);
          const filledText = setVal('#pub-text', text);
          if (p.url) setVal('#pub-link', String(p.url).slice(0, 800));
          if (p.subtitle) setVal('#pub-subtitle', String(p.subtitle).slice(0, 200));
          if (filledText) {
            document.querySelector('#pub-text')?.scrollIntoView({ block: 'center' });
          }
          const chars = text.length;
          ui.toast(
            filledText
              ? `已从浏览器抓取 ${chars} 字，确认无误后点「立即发布」`
              : '插件没有抓到正文，可以手动粘贴或改用截图导入',
            filledText ? 'ok' : 'err',
          );
          return { ok: true, filledTitle, filledText, chars };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      };

      /* ---------------- 状态 ---------------- */
      let uploaded = (editing?.fileList || []).map((f) => ({ ...f }));
/*
 * 用户删掉的文件 id。
 * 慢网下上传要几十秒，用户等不及先点 ✕ 删掉，
 * 等上传完成时如果无条件 push 回去，图就又冒出来了 ——
 * 之前「取消了三次还在」就是这个原因。这里记下来，完成后丢弃。
 */
const removedFileIds = new Set();
      /*
       * 主图（封面）选择。
       * 后端 pickCover(files, body.coverId) 早就在读 coverId，但前端一直没传，
       * 所以永远落到「第一张图」。这里补上：多图时让用户自己点选主图。
       */
      let coverId = editing?.coverId || '';
      let aiResult = editing ? { titles: editing.ai?.titles, analysis: editing.ai?.analysis } : null;
      let durationDays = editing?.durationDays || 30;
      let busy = false;

      const $ = (s) => root.querySelector(s);
      const showSteps = () => {
        ['#pub-fields', '#pub-duration', '#pub-actions'].forEach((s) => {
          const el = $(s);
          if (el) el.style.display = '';
        });
      };

      /*
       * 缩略图要带鉴权才能取。
       *
       * 背景：/files/:id 对「非封面的项目附件」要求登录 +
       * 发布方/管理员/已授权才放行（防止爬虫批量抓附件），
       * 但 <img src> 不会带 Authorization 头，所以已发布信息的
       * 非封面图会 401，表现为缩略图裂开。
       * 这里用 fetch 带上令牌取成 blob，再转 objectURL。
       */
      const thumbCache = new Map();
      const loadThumb = async (f) => {
        if (!f || !f.url) return '';
        if (thumbCache.has(f.id)) return thumbCache.get(f.id);
        const token = localStorage.getItem('xyl_token') || '';
        try {
          const res = await fetch(f.url, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) throw new Error(String(res.status));
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          thumbCache.set(f.id, objUrl);
          return objUrl;
        } catch {
          // 取不到就退回原地址（未发布的文件本来就是公开的）
          thumbCache.set(f.id, f.url);
          return f.url;
        }
      };

      const isImageFile = (f) =>
        Boolean(f && f.url) &&
        (f.kind === 'image' || /^image\//i.test(String(f.mime || '')) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(f.url)));

      const renderFiles = () => {
        const box = $('#pub-files');
        const imgs = uploaded.filter(isImageFile);
        const others = uploaded.filter((f) => !isImageFile(f));

        /*
         * 主图兜底：选了但文件被删了 / 没选过，就落到第一张图。
         * 只有 1 张图时直接用它，不用让用户再点一次。
         */
        if (imgs.length && !imgs.some((f) => f.id === coverId)) {
          coverId = imgs[0].id;
        }
        if (!imgs.length) coverId = '';

        const multi = imgs.length >= 2;

        const imgGrid = imgs.length
          ? `<div class="cover-pick">
              <div class="cover-pick-head">
                <span class="strong">封面主图</span>
                <span class="tiny dim">${multi ? '点一下缩略图，把这张设为主图' : '只有一张图，已自动设为主图'}</span>
              </div>
              <div class="cover-grid">
                ${imgs
                  .map(
                    (f) => `<div class="cover-cell ${f.id === coverId ? 'active' : ''}" data-cover="${ui.esc(f.id)}">
                      <img src="${ui.esc(f.url)}" alt="">
                      ${f.id === coverId ? '<span class="cover-badge">主图</span>' : ''}
                      <button class="icon-btn cover-del" data-remove="${ui.esc(f.id)}" title="删除这张">✕</button>
                    </div>`,
                  )
                  .join('')}
              </div>
            </div>`
          : '';

        const otherList = others.length
          ? `<div class="file-other">${others
              .map(
                (f) => `<div style="position:relative;flex:1;min-width:200px">
                  ${fileCardHtml(f)}
                  <button class="icon-btn" data-remove="${ui.esc(f.id)}" style="position:absolute;right:2px;top:2px;font-size:14px">✕</button>
                </div>`,
              )
              .join('')}</div>`
          : '';

        box.innerHTML = imgGrid + otherList;

        $('#pub-upload-status').textContent = uploaded.length
          ? `已导入 ${uploaded.length} 个文件${imgs.length > 1 ? `（${imgs.length} 张图，主图已选）` : ''}`
          : '';

        // 异步把缩略图换成带鉴权取到的 blob URL
        imgs.forEach((f) => {
          loadThumb(f).then((src) => {
            if (!src) return;
            const cell = [...box.querySelectorAll('.cover-cell')].find((c) => c.dataset.cover === f.id);
            const img = cell && cell.querySelector('img');
            if (img && img.src !== src) img.src = src;
          });
        });
      };

      /* 点缩略图选主图 */
      $('#pub-files')?.addEventListener('click', (e) => {
        const cell = e.target.closest('[data-cover]');
        if (!cell) return;
        const id = cell.dataset.cover;
        if (!id || id === coverId) return;
        coverId = id;
        renderFiles();
        ui.toast('已设为主图', 'ok');
      });

      /* ---------------- 按品牌 / 型号自动找图 ---------------- */
      const wphotoGrid = $('#wphoto-grid');
      const wphotoTip = $('#wphoto-tip');
      let wphotoQuery = '';
      let wphotoBusy = false;

      const addAsCover = async (record) => {
        if (!record || !record.id) return;
        if (!uploaded.some((f) => f.id === record.id)) {
          uploaded = [
            ...uploaded,
            {
              id: record.id,
              url: record.url,
              name: record.name || '网图封面',
              kind: 'image',
              mime: 'image/jpeg',
            },
          ];
        }
        coverId = record.id;
        renderFiles();
        ui.toast('已用这张网图作封面', 'ok');
      };

      const paintWphoto = (items) => {
        if (!wphotoGrid) return;
        if (!items.length) {
          wphotoGrid.innerHTML = '';
          if (wphotoTip) wphotoTip.textContent = '没搜到合适的图，换个品牌 / 型号再试，或直接上传图片';
          return;
        }
        wphotoGrid.innerHTML = items
          .map(
            (it, idx) => `<button class="wphoto-cell" type="button" data-wphoto="${idx}" title="${ui.esc(it.title || '')}">
              <img src="${ui.esc(it.thumbUrl || it.url)}" alt="" loading="lazy">
              <span class="wphoto-meta">${ui.esc((it.artist || '') + ' · ' + (it.license || ''))}</span>
            </button>`,
          )
          .join('');
        wphotoGrid.dataset.items = JSON.stringify(items);
      };

      const runPhotoSearch = async (q) => {
        const query = String(q || '').trim();
        if (query.length < 2 || wphotoBusy) return;
        wphotoBusy = true;
        if (wphotoTip) wphotoTip.textContent = `正在检索「${query}」…`;
        try {
          const r = await service.searchPhotos(query);
          const items = (r && r.items) || [];
          wphotoQuery = query;
          paintWphoto(items);
          if (wphotoTip) {
            wphotoTip.textContent = items.length
              ? `找到 ${items.length} 张候选图，点一张设为封面（来源：Wikimedia Commons）`
              : '没搜到合适的图';
          }
        } catch (err) {
          if (wphotoTip) wphotoTip.textContent = err.message || '搜图失败';
        } finally {
          wphotoBusy = false;
        }
      };

      $('#wphoto-go')?.addEventListener('click', () => {
        runPhotoSearch($('#wphoto-q')?.value || $('#pub-title')?.value || '');
      });
      $('#wphoto-q')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          runPhotoSearch($('#wphoto-q')?.value || '');
        }
      });
      $('#wphoto-grid')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-wphoto]');
        if (!btn) return;
        const items = JSON.parse(wphotoGrid.dataset.items || '[]');
        const it = items[Number(btn.dataset.wphoto)];
        if (!it) return;
        btn.disabled = true;
        if (wphotoTip) wphotoTip.textContent = '正在保存这张图…';
        try {
          const rec = await service.mirrorImage(it.url);
          await addAsCover(rec);
          if (wphotoTip) wphotoTip.textContent = `已用「${it.title || '网图'}」作封面（${it.license || ''}）`;
        } catch (err) {
          ui.toast(err.message || '保存图片失败', 'err');
          if (wphotoTip) wphotoTip.textContent = '保存失败，换一张试试';
        } finally {
          btn.disabled = false;
        }
      });

      /*
       * 自动搜图：标题或正文里带品牌/型号时，用户点完标题框就自动搜一批
       * （没上传任何图片时才触发，避免打扰手动传图的用户）
       */
      let autoPhotoTried = false;
      const autoPhotoSearch = () => {
        if (autoPhotoTried || wphotoQuery) return;
        if (uploaded.some(isImageFile)) return;
        const title = String($('#pub-title')?.value || '').trim();
        if (title.length < 5) return;
        autoPhotoTried = true;
        const qEl = $('#wphoto-q');
        if (qEl && !qEl.value.trim()) qEl.value = title.slice(0, 40);
        runPhotoSearch(title.slice(0, 40));
      };
      $('#pub-title')?.addEventListener('blur', autoPhotoSearch);
      setTimeout(autoPhotoSearch, 1500);

      /* ---------------- 资质要求 / 商务条件 渲染辅助 ---------------- */
      const taxData = () => ctx.state.taxonomy || {};
      const qualLevels = () => taxData().qualificationLevels || ['不要求'];
      const termFields = () => taxData().businessTermFields || [];
      const qualPresets = () => taxData().projectQualificationPresets || [];

      const qualRowHtml = (q = {}) => `<div class="qual-row">
        <input class="input qual-name" list="qual-preset-list" placeholder="资质名称，如 电力工程施工总承包一级" value="${ui.esc(q.name || '')}">
        <div class="qual-meta">
          <select class="select qual-level">${qualLevels().map((l) => `<option ${q.level === l ? 'selected' : ''}>${ui.esc(l)}</option>`).join('')}</select>
          <label class="qual-req-wrap"><input type="checkbox" class="qual-req" ${q.required === false ? '' : 'checked'}> 必需</label>
          <button type="button" class="icon-btn qual-del" title="删除此项">✕</button>
        </div>
        <input class="input qual-note" placeholder="备注（选填），如 需提供证书扫描件" value="${ui.esc(q.note || '')}">
      </div>`;

      const termsHtml = (bt = {}) => termFields().map((f) => {
        const val = ui.esc(bt[f.key] || '');
        if (f.options) {
          return `<div class="field"><label>${ui.esc(f.label)}</label>
            <select class="select" data-term="${f.key}">
              <option value="">— 请选择 —</option>
              ${f.options.map((o) => `<option ${bt[f.key] === o ? 'selected' : ''}>${ui.esc(o)}</option>`).join('')}
            </select></div>`;
        }
        if (f.multiline) {
          return `<div class="field"><label>${ui.esc(f.label)}</label><textarea class="input" rows="2" data-term="${f.key}" placeholder="${ui.esc(f.placeholder || '')}">${val}</textarea></div>`;
        }
        return `<div class="field"><label>${ui.esc(f.label)}</label><input class="input" data-term="${f.key}" placeholder="${ui.esc(f.placeholder || '')}" value="${val}"></div>`;
      }).join('');

      const collectQualifications = (scope) => {
        const out = [];
        scope.querySelectorAll('#f-qual-list .qual-row').forEach((row) => {
          const name = row.querySelector('.qual-name')?.value?.trim();
          if (!name) return;
          out.push({
            name,
            level: row.querySelector('.qual-level')?.value || '',
            required: Boolean(row.querySelector('.qual-req')?.checked),
            note: row.querySelector('.qual-note')?.value?.trim() || '',
          });
        });
        return out;
      };

      const collectTerms = (scope) => {
        const out = {};
        scope.querySelectorAll('#f-terms [data-term]').forEach((el) => {
          const v = (el.value || '').trim();
          if (v) out[el.dataset.term] = v;
        });
        return out;
      };

      const bindQualBox = (scope) => {
        const box = scope.querySelector('#f-qual-box');
        if (!box) return;
        const list = box.querySelector('#f-qual-list');
        const needEl = scope.querySelector('#f-needQual');

        needEl?.addEventListener('change', () => box.classList.toggle('hide', !needEl.checked));

        box.querySelector('#f-qual-add')?.addEventListener('click', () => {
          list.insertAdjacentHTML('beforeend', qualRowHtml({}));
          list.lastElementChild?.querySelector('.qual-name')?.focus();
        });

        box.querySelector('#f-qual-preset')?.addEventListener('click', () => {
          ui.pickSheet({
            title: '选择常用资质（可多选）',
            options: qualPresets().map((p) => ({ value: p.id, label: p.name, desc: p.group })),
            multiple: true,
            onPick(ids) {
              if (!ids.length) return;
              const chosen = qualPresets().filter((p) => ids.includes(p.id));
              const existing = new Set([...list.querySelectorAll('.qual-name')].map((el) => el.value.trim()));
              for (const p of chosen) {
                if (existing.has(p.name)) continue;
                list.insertAdjacentHTML('beforeend', qualRowHtml({ name: p.name, required: true }));
                existing.add(p.name);
              }
            },
          });
        });

        list.addEventListener('click', (e) => {
          if (e.target.closest('.qual-del')) e.target.closest('.qual-row')?.remove();
        });
      };

      /* ---------------- 采购/供应：物资明细多条目 ---------------- */
      const tradeItemRowHtml = (it = {}) => `<div class="trade-item">
        <div class="row between mb4">
          <span class="tiny dim">物资</span>
          <button type="button" class="icon-btn trade-item-del" title="删除这一条">✕</button>
        </div>
        <input class="input" data-item="name" placeholder="品名，如 单晶硅光伏组件" value="${ui.esc(it.name || '')}">
        <div class="trade-grid">
          <input class="input" data-item="spec" placeholder="规格型号" value="${ui.esc(it.spec || '')}">
          <input class="input" data-item="quantity" placeholder="数量" value="${ui.esc(it.quantity || '')}">
          <input class="input" data-item="unit" placeholder="单位" value="${ui.esc(it.unit || '')}">
          <input class="input" data-item="price" placeholder="单价" value="${ui.esc(it.price || '')}">
        </div>
        <input class="input mt4" data-item="note" placeholder="备注（选填），如 品牌 / 交货期 / 质量标准" value="${ui.esc(it.note || '')}">
      </div>`;

      const collectTradeItems = (scope) => {
        const out = [];
        scope.querySelectorAll('#f-items .trade-item').forEach((row) => {
          const it = {};
          row.querySelectorAll('[data-item]').forEach((el) => { it[el.dataset.item] = el.value.trim(); });
          if (Object.values(it).some(Boolean)) out.push(it);
        });
        return out;
      };

      const bindTradeItems = (scope) => {
        const list = scope.querySelector('#f-items');
        if (!list) return;

        /* AI 自动汇总物资明细 */
        const aiBtn = scope.querySelector('#f-item-ai');
        const aiTip = scope.querySelector('#f-item-ai-tip');
        if (aiBtn) {
          aiBtn.addEventListener('click', async () => {
            const baseText = ($('#pub-text')?.value || '').trim();
            const full = importedText ? `${baseText}\n\n【从链接导入的正文】\n${importedText}` : baseText;
            if (!full && !uploaded.length) {
              if (aiTip) { aiTip.textContent = '请先在「2. 输入内容」里填写或导入资料'; aiTip.style.color = '#c0392b'; }
              return;
            }
            aiBtn.disabled = true;
            aiBtn.textContent = '汇总中…';
            if (aiTip) { aiTip.textContent = '正在从资料里提取物资…'; aiTip.style.color = ''; }
            try {
              const fd = api.form({ text: full, category, fileIds: uploaded.map((f) => f.id) });
              const r = await service.aiTradeItems(fd);
              const data = r?.data || r || {};
              if (!data.ok || !Array.isArray(data.items) || !data.items.length) {
                if (aiTip) { aiTip.textContent = data.note || '没识别出物资明细'; aiTip.style.color = '#c0392b'; }
                return;
              }
              list.innerHTML = data.items.map((it) => tradeItemRowHtml(it)).join('');
              if (aiTip) {
                aiTip.textContent = `✅ 已汇总 ${data.items.length} 条物资，可在下面逐条修改`;
                aiTip.style.color = '#0e8f5f';
              }
              ui.toast(`已汇总 ${data.items.length} 条物资`, 'ok');
            } catch (err) {
              if (aiTip) { aiTip.textContent = err.message || '汇总失败'; aiTip.style.color = '#c0392b'; }
            } finally {
              aiBtn.disabled = false;
              aiBtn.textContent = '🤖 AI 自动汇总物资';
            }
          });
        }
        scope.querySelector('#f-item-add')?.addEventListener('click', () => {
          list.insertAdjacentHTML('beforeend', tradeItemRowHtml({}));
          list.lastElementChild?.querySelector('[data-item="name"]')?.focus();
        });
        list.addEventListener('click', (e) => {
          if (!e.target.closest('.trade-item-del')) return;
          const rows = list.querySelectorAll('.trade-item');
          // 至少保留一行，否则用户不知道怎么再加回来
          if (rows.length <= 1) {
            rows[0].querySelectorAll('[data-item]').forEach((el) => { el.value = ''; });
            return;
          }
          e.target.closest('.trade-item')?.remove();
        });
      };

      /* ---------------- 悬赏配图 ---------------- */
      const bindBountyImgs = (scope) => {
        const pick = scope.querySelector('#f-bountyImg-pick');
        const input = scope.querySelector('#f-bountyImgs');
        const list = scope.querySelector('#f-bountyImg-list');
        if (!pick || !input || !list) return;

        // 复用页面顶部的通用上传逻辑，传完的图会自动进 uploaded，
        // 发布时第一张图会被后端选为封面。
        const render = () => {
          const imgs = uploaded.filter((f) => f.kind === 'image');
          list.innerHTML = imgs.length
            ? imgs.map((f) => `<div class="bounty-img-item">
                <img src="${ui.esc(ui.safeUrl(f.url || ''))}" alt="">
                <button type="button" class="bounty-img-del" data-del="${ui.esc(f.id)}" title="移除">✕</button>
                ${uploaded.filter((x) => x.kind === 'image')[0]?.id === f.id ? '<span class="bounty-img-cover">封面</span>' : ''}
              </div>`).join('')
            : '<div class="tiny dim">还没有配图</div>';
        };

        pick.addEventListener('click', () => input.click());
        input.addEventListener('change', async () => {
          const files = [...(input.files || [])];
          input.value = '';
          if (!files.length) return;
          await uploadFiles(files);
          render();
        });
        list.addEventListener('click', (e) => {
          const del = e.target.closest('[data-del]');
          if (!del) return;
          uploaded = uploaded.filter((f) => f.id !== del.dataset.del);
          renderFiles();
          render();
        });

        render();
      };

      const renderCatFields = () => {
        const box = $('#pub-cat-fields');
        if (category === 'event') {
          box.innerHTML = `
            <div class="field"><label>活动开始时间 <span style="color:#c2410c">*必填</span></label><input class="input" type="datetime-local" id="f-startAt" required value="${ui.esc((editing?.event?.startAt || '').slice(0, 16))}"></div>
            <div class="field"><label>活动结束时间</label><input class="input" type="datetime-local" id="f-endAt" value="${ui.esc((editing?.event?.endAt || '').slice(0, 16))}"></div>
            <div class="field"><label>活动地点</label><input class="input" id="f-address" placeholder="线上活动可留空并勾选线上" value="${ui.esc(editing?.event?.address || '')}"></div>
            <div class="row between mb12"><span class="small">线上活动</span><label class="switch"><input type="checkbox" id="f-online" ${editing?.event?.online ? 'checked' : ''}><span class="slider"></span></label></div>
            <div class="field"><label>名额</label><input class="input" type="number" id="f-capacity" placeholder="如 300" value="${editing?.event?.capacity || ''}"></div>
            <div class="row between mb12"><span class="small">需要在线支付报名费</span><label class="switch"><input type="checkbox" id="f-needPay" ${editing?.event?.needPay ? 'checked' : ''}><span class="slider"></span></label></div>
            <div class="field"><label>报名费（元）</label><input class="input" type="number" id="f-fee" placeholder="0 表示免费" value="${editing?.event?.fee || ''}"></div>
            <div class="field"><label>报名截止时间</label><input class="input" type="datetime-local" id="f-registerDeadline" value="${ui.esc((editing?.event?.registerDeadline || '').slice(0, 16))}"></div>
            <div class="field">
              <label>报名链接 <span class="tiny dim">（选填 · 主办方有自己的报名系统就填这里）</span></label>
              <input class="input" id="f-registerUrl" placeholder="https://… 填了就直接跳转对方报名页" value="${ui.esc(editing?.event?.registerUrl || '')}">
              <div class="tiny dim mt4">填了之后：详情页不再显示「立即报名」，改成「前往报名 ›」直接跳到这个链接，不占站内名额。</div>
            </div>
            <div class="field"><label>主办方</label><input class="input" id="f-organizer" value="${ui.esc(editing?.event?.organizer || ctx.state.user?.company || '')}"></div>`;
        } else if (category === 'bidding') {
          const b = editing?.bidding || {};
          box.innerHTML = `
            <div class="form-section-title">招投标信息</div>
            <div class="tiny dim mb12">标红的是必填，其余知道多少填多少；不填也能发。</div>

            <div class="field">
              <label>项目编号</label>
              <input class="input" id="b-no" maxlength="60" placeholder="如 ZJZC-2026-0315" value="${ui.esc(b.tenderNo || '')}">
            </div>
            <div class="row gap8">
              <div class="field grow">
                <label>招标人 <span style="color:var(--danger)">*</span></label>
                <input class="input" id="b-tenderer" maxlength="120" placeholder="采购单位 / 业主" value="${ui.esc(b.tenderer || '')}">
              </div>
              <div class="field grow">
                <label>代理机构</label>
                <input class="input" id="b-agency" maxlength="120" placeholder="招标代理公司" value="${ui.esc(b.agency || '')}">
              </div>
            </div>
            <div class="row gap8">
              <div class="field grow">
                <label>预算金额</label>
                <input class="input" id="b-budget" maxlength="60" placeholder="如 1280 万元" value="${ui.esc(b.budget || '')}">
              </div>
              <div class="field grow">
                <label>保证金</label>
                <input class="input" id="b-deposit" maxlength="60" placeholder="如 20 万元" value="${ui.esc(b.deposit || '')}">
              </div>
            </div>
            <div class="row gap8">
              <div class="field grow">
                <label>投标截止</label>
                <input class="input" type="datetime-local" id="b-deadline" value="${ui.esc((b.bidDeadline || '').slice(0, 16))}">
              </div>
              <div class="field grow">
                <label>开标时间</label>
                <input class="input" type="datetime-local" id="b-open" value="${ui.esc((b.bidOpenAt || '').slice(0, 16))}">
              </div>
            </div>
            <div class="field">
              <label>开标 / 递交地点</label>
              <input class="input" id="b-place" maxlength="160" placeholder="如 杭州市公共资源交易中心 3 号开标室" value="${ui.esc(b.place || '')}">
            </div>
            <div class="field">
              <label>资格要求</label>
              <textarea class="textarea" id="b-qual" rows="3" maxlength="600"
                placeholder="如：电力工程施工总承包一级，近三年 100MW 以上业绩不少于 2 个">${ui.esc(b.qualification || '')}</textarea>
            </div>
            <div class="field">
              <label>报名 / 联系方式</label>
              <input class="input" id="b-contact" maxlength="200" placeholder="如 张工 0571-8888xxxx" value="${ui.esc(b.contact || '')}">
            </div>
          `;
          return;
        } else if (category === 'trade') {
          const items = editing?.trade?.items || [];
          box.innerHTML = `
            <div class="field"><label>供需类型</label>
              <select class="select" id="f-tradeType">
                ${['采购', '供应', '租赁', '委托加工', '询价', '招标采购', '库存尾货', '代理经销', '物流仓储'].map((t) => `<option ${editing?.trade?.tradeType === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label>交易方式</label>
              <div class="chips" id="f-tradeMode">
                <a class="chip ${(editing?.trade?.tradeMode || 'spot') === 'spot' ? 'active' : ''}" href="javascript:;" data-mode="spot">现货</a>
                <a class="chip ${editing?.trade?.tradeMode === 'futures' ? 'active' : ''}" href="javascript:;" data-mode="futures">期货</a>
              </div>
              <div class="tiny dim mt4">现货＝立刻可交；期货＝约定未来某个时间交割</div>
            </div>

            <div class="field ${editing?.trade?.tradeMode === 'futures' ? '' : 'hide'}" id="f-futures-wrap">
              <label>期货周期 <span class="tiny dim">（选一个，或自己填）</span></label>
              <div class="chips mb8" id="f-futures-preset">
                ${['1 个月', '3 个月', '6 个月', '12 个月'].map((t) => `<a class="chip ${editing?.trade?.futuresTerm === t ? 'active' : ''}" href="javascript:;" data-term="${t}">${t}</a>`).join('')}
              </div>
              <input class="input" id="f-futuresTerm" maxlength="60"
                placeholder="也可以直接写，比如「2027 年 3 月交割」「90 天内」"
                value="${ui.esc(editing?.trade?.futuresTerm || '')}">
            </div>

            <div class="form-section-title mt16">期货报价档位</div>
            <div class="tiny dim mb8">同一批货，交期越短价格越高 —— 逐条填，2 条以上详情页用表格展示</div>
            <div id="f-tier-rows"></div>
            <button class="btn btn-sm btn-outline btn-block mt8" id="f-tier-add" type="button">＋ 添加一个交期档位</button>

            <div class="field mt16">
              <label>交割地 <span class="tiny dim">（选填 · 交割仓库 / 港口 / 发货地）</span></label>
              <input class="input" id="f-deliveryPlace" maxlength="80"
                placeholder="如「上海保税区仓库」「连云港港区」"
                value="${ui.esc(editing?.trade?.deliveryPlace || '')}">
            </div>

            <div class="form-section-title">物资明细</div>
            <div class="tiny dim mb8">多条物资可逐条添加，也可让 AI 从上面的内容自动汇总；<b>2 条以上会自动用表格展示</b>。</div>
            <div class="trade-ai-bar mb8">
              <button class="btn btn-sm btn-primary" id="f-item-ai" type="button">🤖 AI 自动汇总物资</button>
              <span class="tiny dim" id="f-item-ai-tip">从正文 / 导入的文件里提取品名、规格、数量、单位、单价</span>
            </div>
            <div id="f-items">${items.map(tradeItemRowHtml).join('')}</div>
            <button class="btn btn-sm mb16" id="f-item-add" type="button">＋ 添加一条物资</button>

            <div class="form-section-title">整单条件</div>
            <div class="field"><label>总数量</label><input class="input" id="f-quantity" placeholder="如 12 万吨 / 20 套（可留空）" value="${ui.esc(editing?.trade?.quantity || '')}"></div>
            <div class="field"><label>价格条件</label><input class="input" id="f-price" placeholder="如 月结 60 天 / 电议" value="${ui.esc(editing?.trade?.price || '')}"></div>
            <div class="field"><label>付款方式</label><input class="input" id="f-payment" placeholder="如 预付 30%，验收 60%" value="${ui.esc(editing?.trade?.payment || '')}"></div>
            <div class="field"><label>交付方式 / 地点</label><input class="input" id="f-delivery" value="${ui.esc(editing?.trade?.delivery || '')}"></div>
            <div class="field"><label>报价截止</label><input class="input" type="date" id="f-deadline" value="${ui.esc((editing?.trade?.deadline || '').slice(0, 10))}"></div>`;
          bindTradeItems(box);
          return;
        } else if (category === 'bounty') {
          const bt = editing?.bounty || {};
          const bountyTypes = ctx.state.taxonomy?.bountyTypes || [];
          box.innerHTML = `
            <div class="form-section-title">悬赏图片</div>
            <div class="tiny dim mb8">配一张图，列表和详情页会醒目很多。第一张图会自动作为封面。</div>
            <div class="bounty-img-box">
              <input type="file" id="f-bountyImgs" accept="image/*" multiple style="display:none">
              <button class="btn btn-sm" id="f-bountyImg-pick" type="button">🖼️ 选择悬赏图片</button>
              <span class="tiny dim" id="f-bountyImg-tip">支持 JPG / PNG / WebP，可多选</span>
            </div>
            <div class="bounty-img-list" id="f-bountyImg-list"></div>

            <div class="form-section-title">悬赏内容</div>
            <div class="field"><label>悬赏类型</label>
              <select class="select" id="f-bountyType">
                ${bountyTypes.map((t) => `<option value="${ui.esc(t.id)}" ${bt.bountyType === t.id || bt.bountyType === t.name ? 'selected' : ''}>${ui.esc(t.name)} — ${ui.esc(t.desc)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>赏金金额 <span style="color:var(--danger)">*</span></label>
              <div class="row gap8">
                <input class="input" id="f-reward" placeholder="如 50000" value="${ui.esc(bt.reward || '')}" style="flex:2">
                <select class="select" id="f-rewardUnit" style="flex:1">
                  ${['元', '万元'].map((u) => `<option ${bt.rewardUnit === u ? 'selected' : ''}>${u}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="field"><label>结算方式</label>
              <select class="select" id="f-settleMode">
                <option value="">请选择</option>
                ${(ctx.state.taxonomy?.bountySettleModes || []).map((m) => `<option ${bt.settleMode === m ? 'selected' : ''}>${ui.esc(m)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>参与资格</label>
              <select class="select" id="f-eligibility">
                <option value="">不限</option>
                ${(ctx.state.taxonomy?.bountyEligibility || []).map((m) => `<option ${bt.eligibility === m ? 'selected' : ''}>${ui.esc(m)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>中赏人数</label><input class="input" id="f-winnerCount" placeholder="如 1 / 3" value="${ui.esc(bt.winnerCount || '')}"></div>
            <div class="field"><label>悬赏截止时间</label><input class="input" type="date" id="f-bountyDeadline" value="${ui.esc((bt.deadline || '').slice(0, 10))}"></div>
            <div class="field"><label>交付要求</label><textarea class="input" rows="3" id="f-deliverable" placeholder="说明要交付什么、达到什么标准才算完成">${ui.esc(bt.deliverable || '')}</textarea></div>
            <div class="field"><label>补充说明（选填）</label><textarea class="input" rows="2" id="f-bountyExtra" placeholder="如：可提供资料清单、需签保密协议等">${ui.esc(bt.extra || '')}</textarea></div>`;
          bindBountyImgs(box);
          return;
        } else {
          const qs = editing?.project?.qualifications || [];
          const bt = editing?.project?.businessTerms || {};
          const needQ = editing?.project?.needQualification === true;
          box.innerHTML = `
            <div class="field"><label>金额 / 投资额</label><input class="input" id="f-investAmount" placeholder="如 8.6 亿元" value="${ui.esc(editing?.project?.investAmount || '')}"></div>
            <div class="field"><label>项目阶段</label><input class="input" id="f-stage" placeholder="如 已备案 / 已核准 / 施工中" value="${ui.esc(editing?.project?.stage || '')}"></div>
            <div class="field"><label>合作方式</label><input class="input" id="f-cooperation" placeholder="如 EPC 总承包 / 联合体投标" value="${ui.esc(editing?.project?.cooperation || '')}"></div>
            <div class="field"><label>工期 / 周期</label><input class="input" id="f-period" placeholder="如 14 个月" value="${ui.esc(editing?.project?.period || '')}"></div>
            <div class="field"><label>对接对象要求（概述）</label><textarea class="input" rows="2" id="f-target" placeholder="一句话说明希望和什么样的企业合作">${ui.esc(editing?.project?.target || '')}</textarea></div>

            <div class="form-section-title">是否需要对方具备资质</div>
            <label class="row gap8 mb12" style="cursor:pointer">
              <input type="checkbox" id="f-needQual" ${needQ ? 'checked' : ''}>
              <span class="small">需要对方提供企业资质证书（发布后将进入「上传资质审核」环节）</span>
            </label>
            <div id="f-qual-box" class="${needQ ? '' : 'hide'}">
              <datalist id="qual-preset-list">
                ${qualPresets().map((p) => `<option value="${ui.esc(p.name)}"></option>`).join('')}
              </datalist>
              <div id="f-qual-list">${qs.map(qualRowHtml).join('')}</div>
              <div class="row gap8 mb16">
                <button class="btn btn-sm" id="f-qual-add" type="button">＋ 添加资质</button>
                <button class="btn btn-sm" id="f-qual-preset" type="button">从常用资质选</button>
              </div>
            </div>

            <div class="form-section-title">商务条件</div>
            <div id="f-terms">${termsHtml(bt)}</div>`;
          bindQualBox(box);
          return;
        }

        // 贸易：现货 / 期货 切换，期货才显示周期
        const modeBox = box.querySelector('#f-tradeMode');
        const futuresWrap = box.querySelector('#f-futures-wrap');
        const termInput = box.querySelector('#f-futuresTerm');
        const presetBox = box.querySelector('#f-futures-preset');
        if (modeBox) {
          modeBox.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-mode]');
            if (!chip) return;
            const mode = chip.dataset.mode;
            modeBox.querySelectorAll('.chip').forEach((el) => el.classList.toggle('active', el === chip));
            futuresWrap?.classList.toggle('hide', mode !== 'futures');
            if (mode === 'futures') termInput?.focus();
          });
        }
        if (presetBox) {
          presetBox.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-term]');
            if (!chip) return;
            presetBox.querySelectorAll('.chip').forEach((el) => el.classList.toggle('active', el === chip));
            if (termInput) termInput.value = chip.dataset.term || '';
          });
        }
        if (termInput) {
          // 手动改输入框时，清掉预设的选中态
          termInput.addEventListener('input', () => {
            presetBox
              ?.querySelectorAll('.chip')
              .forEach((el) => el.classList.toggle('active', el.dataset.term === termInput.value.trim()));
          });
        }

        /* ---------------- 期货报价档位 ---------------- */
        const rowsBox = box.querySelector('#f-tier-rows');
        const addBtn = box.querySelector('#f-tier-add');

        const tierRow = (t = {}) => {
          const div = document.createElement('div');
          div.className = 'row gap8 mb8 tier-row';
          div.innerHTML = `
            <input class="input" data-k="term" style="flex:1;min-width:0" maxlength="40"
              placeholder="4-6 周" value="${ui.esc(t.term || '')}">
            <input class="input" data-k="price" style="flex:1;min-width:0" maxlength="60"
              placeholder="1180 万" value="${ui.esc(t.price || '')}">
            <button class="btn btn-sm" data-del type="button" title="删掉这一档">✕</button>`;
          return div;
        };

        if (rowsBox) {
          const initial = Array.isArray(editing?.trade?.futuresTiers) && editing.trade.futuresTiers.length
            ? editing.trade.futuresTiers
            : [{ term: '', price: '' }];
          for (const t of initial) rowsBox.appendChild(tierRow(t));

          addBtn?.addEventListener('click', () => {
            if (rowsBox.children.length >= 12) return ui.toast('最多 12 个档位', 'err');
            rowsBox.appendChild(tierRow());
            rowsBox.lastElementChild?.querySelector('input')?.focus();
          });

          rowsBox.addEventListener('click', (e) => {
            if (!e.target.closest('[data-del]')) return;
            if (rowsBox.children.length <= 1) return ui.toast('至少留一档', 'err');
            e.target.closest('.tier-row')?.remove();
          });
        }
      };

      const collectCategoryFields = () => {
        const v = (id) => $(id)?.value?.trim() || '';
        const c = (id) => Boolean($(id)?.checked);
        // 注意：这个函数和 renderCatFields 同级，拿不到它内部的局部变量 box，
        // 必须自己取一次容器，否则会 ReferenceError（项目/贸易发不出去）
        const catBox = $('#pub-cat-fields');
        if (category === 'event') {
          return {
            startAt: v('#f-startAt'), endAt: v('#f-endAt'), address: v('#f-address'), online: c('#f-online'),
            capacity: v('#f-capacity'), needPay: c('#f-needPay'), fee: v('#f-fee'),
            registerDeadline: v('#f-registerDeadline'), organizer: v('#f-organizer'),
            registerUrl: v('#f-registerUrl'),
          };
        }
        if (category === 'bounty') {
          return {
            bountyType: v('#f-bountyType'), reward: v('#f-reward'), rewardUnit: v('#f-rewardUnit'),
            settleMode: v('#f-settleMode'), eligibility: v('#f-eligibility'),
            winnerCount: v('#f-winnerCount'), deadline: v('#f-bountyDeadline'),
            deliverable: v('#f-deliverable'), extra: v('#f-bountyExtra'),
          };
        }
        if (category === 'bidding') {
          return {
            tenderNo: v('#b-no'),
            tenderer: v('#b-tenderer'),
            agency: v('#b-agency'),
            budget: v('#b-budget'),
            deposit: v('#b-deposit'),
            bidDeadline: v('#b-deadline'),
            bidOpenAt: v('#b-open'),
            bidPlace: v('#b-place'),
            qualification: v('#b-qual'),
            bidContact: v('#b-contact'),
          };
        }

        if (category === 'trade') {
          return {
            tradeType: v('#f-tradeType'),
            tradeMode: $('#f-tradeMode .chip.active')?.dataset.mode || 'spot',
            futuresTerm: v('#f-futuresTerm'),
            deliveryPlace: v('#f-deliveryPlace'),
            futuresTiers: [...(catBox?.querySelectorAll('.tier-row') || [])]
              .map((row) => ({
                term: row.querySelector('[data-k="term"]')?.value?.trim() || '',
                price: row.querySelector('[data-k="price"]')?.value?.trim() || '',
              }))
              .filter((t) => t.term || t.price),
            quantity: v('#f-quantity'), price: v('#f-price'),
            payment: v('#f-payment'), delivery: v('#f-delivery'), deadline: v('#f-deadline'),
            items: collectTradeItems(catBox),
          };
        }
        return {
          investAmount: v('#f-investAmount'), stage: v('#f-stage'), cooperation: v('#f-cooperation'),
          period: v('#f-period'), target: v('#f-target'),
          needQualification: c('#f-needQual') ? '1' : '0',
          qualifications: collectQualifications(catBox),
          businessTerms: collectTerms(catBox),
        };
      };

      /* ---------------- 导入文件：逐个上传 + 独立进度 ----------------
       *
       * 之前是把所有文件塞进一个 FormData 一次提交，只能拿到一个总百分比 ——
       * 一次选 10 个文件时，完全看不出哪个正在传、哪个卡住、哪个失败了。
       * 改成逐个上传：每个文件有自己的进度条、状态与失败重试。
       */
      let uploadTasks = [];

      const fmtSize = (n) => {
        const num = Number(n) || 0;
        if (num < 1024) return `${num} B`;
        const units = ['KB', 'MB', 'GB'];
        let v = num / 1024;
        let i = 0;
        while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
        return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
      };

      const renderUploadQueue = () => {
        const box = $('#pub-upload-queue');
        if (!box) return;
        // 上传成功的会进入下方「已导入」列表，这里只留未完成与失败的
        const visible = uploadTasks.filter((t) => t.status !== 'done');
        if (!visible.length) {
          box.innerHTML = '';
          return;
        }
        const doneCount = uploadTasks.filter((t) => t.status === 'done').length;
        const failedCount = visible.filter((t) => t.status === 'error').length;
        const uploading = visible.filter((t) => t.status === 'uploading' || t.status === 'parsing').length;
        const total = uploadTasks.length;
        const overall = total
          ? Math.round(uploadTasks.reduce((s, t) => s + (t.status === 'done' ? 100 : t.percent), 0) / total)
          : 0;

        const parsing = visible.filter((t) => t.status === 'parsing').length;
        const head = parsing
          ? `服务端正在解析 ${parsing} 个文件…`
          : uploading
            ? `正在上传 ${uploading} 个文件`
            : failedCount
              ? `${failedCount} 个文件上传失败`
              : '等待上传';

        box.innerHTML = `<div class="upload-queue">
          <div class="upload-queue-head">
            <span class="strong">${head}</span>
            <span class="tiny dim">总进度 ${overall}%${doneCount ? ` · 已完成 ${doneCount}` : ''}${
              failedCount ? ` · <span style="color:var(--danger)">失败 ${failedCount}</span>` : ''
            }</span>
          </div>
          ${visible.map((t) => {
            const speedTxt =
              t.status === 'uploading' && t.speed > 0
                ? ` · ${t.speed >= 1048576 ? (t.speed / 1048576).toFixed(1) + ' MB/s' : Math.max(1, Math.round(t.speed / 1024)) + ' KB/s'}`
                : '';
            const meta =
              t.status === 'uploading' ? `<b>${t.percent}%</b>${speedTxt}`
                : t.status === 'parsing' ? '<b>解析中…</b>'
                  : t.status === 'pending' ? '等待中'
                    : `<span style="color:var(--danger)">${ui.esc(t.error || '上传失败')}</span>`;
            // 解析阶段进度条走满并轻微流动，表示「还在忙」
            const pct = t.status === 'parsing' ? 100 : t.status === 'uploading' ? t.percent : t.status === 'error' ? 100 : 0;
            return `<div class="upload-item is-${t.status}">
              <div class="upload-item-main">
                <span class="upload-item-name" title="${ui.esc(t.name)}">${ui.esc(t.name)}</span>
                <span class="upload-item-meta">${fmtSize(t.size)} · ${meta}</span>
              </div>
              <div class="upload-bar"><i class="${t.status === 'error' ? 'err' : t.status === 'parsing' ? 'busy' : ''}" style="width:${pct}%"></i></div>
              ${t.status === 'error' ? `<button class="btn btn-sm btn-outline upload-retry" data-retry="${t.id}" type="button">重试</button>` : ''}
            </div>`;
          }).join('')}
        </div>`;
      };

      /*
       * 上传了一张图片（通常是名片/截图）后，自动试着识别联系方式。
       *
       * 用户的实际预期：我把名片传上来，联系人/电话/微信/公司就该自动填好，
       * 而不是还要再点一次「名片 / 截图」按钮。所以这里只做一次、只填空字段。
       */
      let autoCardTried = false;
      const autoRecognizeCard = async (rec, file) => {
        if (autoCardTried) return;
        if (!rec || rec.kind !== 'image' || !file) return;
        const $c = (s) => root.querySelector(s);
        const nameEl = $c('#pub-contact-name');
        const phoneEl = $c('#pub-phone');
        const wechatEl = $c('#pub-wechat');
        const companyEl = $c('#pub-company');
        // 用户已经填过就不动，避免覆盖手输内容
        if ([nameEl, phoneEl, wechatEl, companyEl].some((el) => el && el.value.trim())) return;
        if (file.size > 8 * 1024 * 1024) return;
        autoCardTried = true;
        try {
          const dataUrl = await ui.readImageAsDataUrl(file);
          if (!dataUrl || dataUrl.length > 5.5 * 1024 * 1024) return;
          const r = await service.aiContactImage([dataUrl]);
          if (!r || !r.ok) return;
          let n = 0;
          for (const [el, val] of [
            [nameEl, r.name],
            [phoneEl, r.phone],
            [wechatEl, r.wechat],
            [companyEl, r.company],
          ]) {
            if (!el || !val) continue;
            if (el.value.trim()) continue;
            el.value = val;
            n += 1;
          }
          if (n) ui.toast(`已从图片识别并填入 ${n} 项联系信息`, 'ok');
        } catch {
          /* 识别失败不影响上传，用户还能手动点「名片 / 截图」 */
        }
      };

      const uploadOne = async (task) => {
        task.status = 'uploading';
        task.percent = 0;
        task.error = '';
        task.speed = 0;
        task.startedAt = Date.now();
        renderUploadQueue();
        try {
          // 大文件自动走分片（由 api.uploadFile 内部判断），
          // 否则 12MB 在慢速上行下会超过 Cloudflare 的 100 秒上限，报 524
          const res = await api.uploadFile(task.file, {
            onProgress: (p) => {
              task.percent = p;
              /*
               * 慢网下用户最想知道「到底在动没有」：
               * 只显示 0% 会以为卡死，带上速度就知道是在传。
               * 用「已传字节 / 已用时间」估算，够用且不需要额外接口。
               */
              const elapsed = (Date.now() - task.startedAt) / 1000;
              if (elapsed > 0.8 && p > 0) {
                task.speed = ((task.size || 0) * (p / 100)) / elapsed;
              }
              renderUploadQueue();
            },
            // 字节传完 ≠ 完成：服务端还要合并分片、解析文档，
            // 这里必须给出反馈，否则看着像卡死
            onPhase: (phase) => {
              if (phase === 'parsing') {
                task.status = 'parsing';
                task.percent = 100;
                renderUploadQueue();
              }
            },
          });
          const rec = res.files?.[0];
          if (!rec) throw new Error('服务端未返回文件信息');
          if (removedFileIds.has(rec.id)) {
            /*
             * 用户在上传期间已经把它删掉了 —— 慢网下一个文件要几十秒，
             * 等在这里 push 回去，用户就会看到「删了又回来」。
             */
            task.discarded = true;
            task.status = 'done';
            task.percent = 100;
          } else {
            uploaded = [...uploaded, rec];
            task.status = 'done';
            task.percent = 100;
            task.fileId = rec.id;
            autoRecognizeCard(rec, task.file);
          }
        } catch (err) {
          task.status = 'error';
          task.error = err.message || '上传失败';
        }
        renderUploadQueue();
        // 渲染失败不能把整个上传流程带崩（否则队列已清空、列表又没内容，
        // 用户看到的就是「100% 之后什么都没有」）
        try {
          renderFiles();
        } catch (err) {
          console.warn('[publish] 文件列表渲染失败:', err.message);
          ui.toast('文件已上传，但列表渲染失败，请刷新页面', 'err');
        }
      };

      const uploadFiles = async (files) => {
        const fileSig = (f) => `${f.name || ''}::${f.size || 0}`;
        const inUploaded = new Set(uploaded.map((u) => `${u.name || ''}::${u.size || 0}`));
        const inQueue = new Set(
          uploadTasks.filter((t) => t.status === 'pending' || t.status === 'uploading').map((t) => fileSig(t.file)),
        );
        const dup = [];
        const list = [...files].filter((f) => {
          const sig = fileSig(f);
          if (inUploaded.has(sig) || inQueue.has(sig)) {
            dup.push(f.name || '文件');
            return false;
          }
          return true;
        });
        if (dup.length) ui.toast(`已自动跳过 ${dup.length} 个重复文件`, '');
        if (!list.length) return;
        // 上一批已完成的清掉，避免队列越来越长（失败的要留着重试）
        uploadTasks = uploadTasks.filter((t) => t.status !== 'done');
        const base = uploadTasks.length;
        const batch = list.map((f, i) => ({
          id: `up${Date.now().toString(36)}_${base + i}`,
          file: f,
          name: f.name || `文件${i + 1}`,
          size: f.size || 0,
          status: 'pending',
          percent: 0,
          speed: 0,
          startedAt: 0,
          error: '',
          fileId: '',
        }));
        uploadTasks = [...uploadTasks, ...batch];
        renderUploadQueue();

        // 顺序上传：并发会让进度互相干扰，也更占上行带宽
        for (const t of batch) {
          if (t.status === 'done') continue;
          await uploadOne(t);
        }

        // 只传图片时：上传完成后自动识别图片文字填入正文
        if (batch.some((t) => t.status === 'done')) {
          autoFillBodyFromImages().catch(() => {});
        }
        const ok = batch.filter((t) => t.status === 'done').length;
        const bad = batch.filter((t) => t.status === 'error').length;
        if (bad) {
          ui.toast(`${ok} 个上传成功，${bad} 个失败，可点「重试」`, 'err');
        } else if (ok) {
          const parsed = uploaded.filter((f) => (f.text || '').trim().length > 0).length;
          ui.toast(`已导入 ${ok} 个文件${parsed ? `，其中 ${parsed} 个已解析出文字` : ''}`, 'ok');
        }
      };

      /* ---------------- 联系方式实时提示 ---------------- */
      const contactWarn = $('#pub-contact-warn');
      const checkContacts = () => {
        if (!contactWarn) return;
        const text = `${$('#pub-title')?.value || ''} ${$('#pub-text')?.value || ''}`;
        const { count, kinds } = hintContacts(text);
        if (!count) {
          contactWarn.classList.add('hide');
          contactWarn.innerHTML = '';
          return;
        }
        contactWarn.classList.remove('hide');
        contactWarn.innerHTML = `⚠️ 检测到 <b>${count}</b> 处联系方式（${ui.esc(kinds.join('、'))}）。`
          + '平台规则：发布后对其他用户会自动隐藏为「【联系方式已隐藏】」。'
          + '建议改为在留言区沟通，或让对方通过平台发起对接。';
      };
      $('#pub-text')?.addEventListener('input', checkContacts);
      $('#pub-title')?.addEventListener('input', checkContacts);
      /* 标题前缀：投资｜ / 融资｜ / EPC｜ …… */
      root.querySelectorAll('#pub-title-prefix [data-prefix]').forEach((chip) => {
        chip.addEventListener('click', (ev) => {
          ev.preventDefault();
          const el = $('#pub-title');
          if (!el) return;
          const prefix = chip.dataset.prefix + '｜';
          const rest = String(el.value || '').trim().replace(/^[^｜|]{1,8}[｜|]/, '');
          el.value = prefix + rest;
          el.dispatchEvent(new Event('input'));
          el.focus();
        });
      });

      /* ---------------- 品牌 + 型号 → 产品名 ---------------- */
      const pnameBtn = $('#pub-pname');
      if (pnameBtn) {
        const out = $('#pub-pname-out');
        const tip = $('#pub-pname-tip');

        const run = async () => {
          const brand = ($('#pub-brand')?.value || '').trim();
          const model = ($('#pub-model')?.value || '').trim();
          if (!brand && !model) {
            ui.toast('先填品牌或型号', 'err');
            $('#pub-brand')?.focus();
            return;
          }
          const old = pnameBtn.textContent;
          pnameBtn.disabled = true;
          pnameBtn.textContent = '生成中…';
          try {
            const r = await service.productName({
              brand,
              model,
              category,
              hint: ($('#pub-text')?.value || '').slice(0, 300),
            });
            const names = (r && r.names) || [];
            if (!names.length) {
              ui.toast('没生成出来，直接把品牌型号填进标题也行', 'err');
              return;
            }
            const titleEl = $('#pub-title');
            if (titleEl) titleEl.value = names[0];

            if (out) {
              out.innerHTML =
                names.length > 1
                  ? `<span class="tiny dim" style="flex:none;display:flex;align-items:center">换个：</span>` +
                    names
                      .slice(1)
                      .map((x) => `<a class="chip" href="javascript:;" data-name="${ui.esc(x)}">${ui.esc(x)}</a>`)
                      .join('')
                  : '';
            }
            if (tip) {
              tip.textContent =
                r.source === 'ai'
                  ? 'AI 生成，点下面「换个」可以挑别的写法'
                  : '未接入 AI，按「品牌 型号」拼接';
            }
            ui.toast('已填进主标题', 'ok');
          } catch (err) {
            ui.toast(err.message || '生成失败', 'err');
          } finally {
            pnameBtn.disabled = false;
            pnameBtn.textContent = old;
          }
        };

        pnameBtn.addEventListener('click', run);
        $('#pub-model')?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            run();
          }
        });

        out?.addEventListener('click', (ev) => {
          const chip = ev.target.closest('[data-name]');
          if (!chip) return;
          ev.preventDefault();
          const titleEl = $('#pub-title');
          if (titleEl) titleEl.value = chip.getAttribute('data-name');
        });
      }

      /*
       * 补充信息要素自动填充。
       *
       * 以前导入链接/文件后，正文有了，但「补充信息要素」里招标人、
       * 预算、投标截止这些还得手打一遍 —— 明明原文里都写着。
       * 这里在第二步生成完、字段渲染出来之后，拿正文抽一次并回填。
       * 只填空输入框，用户已经填的一律不动。
       */
      const fillBiddingFields = async () => {
        if (category !== 'bidding') return;
        const box = $('#pub-cat-fields');
        if (!box || !$('#b-tenderer')) return; // 表单还没渲染
        const text = ($('#pub-text')?.value || '').trim();
        if (!text) return;

        const map = {
          tenderNo: '#b-no',
          tenderer: '#b-tenderer',
          agency: '#b-agency',
          budget: '#b-budget',
          deposit: '#b-deposit',
          bidDeadline: '#b-deadline',
          bidOpenAt: '#b-open',
          bidPlace: '#b-place',
          qualification: '#b-qual',
          bidContact: '#b-contact',
        };

        try {
          const r = await service.biddingFields({ text: text.slice(0, 8000) });
          const f = (r && r.fields) || {};
          let filled = 0;
          for (const [k, sel] of Object.entries(map)) {
            const el = $(sel);
            if (!el || !f[k]) continue;
            if (String(el.value || '').trim()) continue;
            el.value = f[k];
            filled += 1;
          }
          if (filled > 0) ui.toast(`已从正文自动填入 ${filled} 项要素，可修改`, 'ok');
        } catch {
          /* 抽取失败不影响手动填，静默即可 */
        }
      };

      /* 填入示例：给出可改的模板，不默认预填（免得用户没改就发了） */
      $('#pub-text-demo')?.addEventListener('click', () => {
        const ta = $('#pub-text');
        if (!ta) return;
        if (ta.value.trim()) {
          ui.toast('正文已有内容，清空后再点「填入示例」', 'err');
          return;
        }
        ta.value =
          '山东东营 200MW 渔光互补光伏电站 EPC 总承包招标\n' +
          '总投资约 8.6 亿元，工期 14 个月\n' +
          '要求电力工程施工总承包一级资质，近三年 100MW 以上业绩不少于 2 个';
        ta.focus();
        checkContacts?.();
        ui.toast('示例已填入，改成你的实际情况', 'ok');
      });

      /*
       * 原文链接：实时校验 + 自动识别。
       *
       * 两个用户真实会踩的坑：
       *   ① 粘贴「www.xxx.com」或「xxx.com/a」这种不带协议的地址 → 判格式错。
       *      这里自动补 https://，而不是让用户自己去改。
       *   ② 填了链接但正文还空着 → 给一个「顺手抓取正文」入口，
       *      不用再上去重粘一遍。
       */
      const linkEl = $('#pub-link');
      if (linkEl) {
        const looksLikeBareDomain = (v) =>
          /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(v);

        const checkLink = ({ autoFix = false } = {}) => {
          const hint = $('#pub-link-hint');
          if (!hint) return;
          let v = linkEl.value.trim();

          // 自动补协议：只在明显是裸域名时补，不碰用户已写的完整地址
          if (v && autoFix && looksLikeBareDomain(v)) {
            linkEl.value = `https://${v}`;
            v = linkEl.value.trim();
          }

          if (!v) {
            hint.textContent = '以 http:// 或 https:// 开头，发布后显示成「查看原文」';
            hint.style.color = '';
            return;
          }

          if (!/^https?:\/\/[^\s]+$/i.test(v)) {
            hint.textContent = '⚠️ 需要以 http:// 或 https:// 开头（直接粘域名会自动补全）';
            hint.style.color = '#c0392b';
            return;
          }

          /*
           * 格式正确时：
           *   · 永远给「预览原文」—— 发布前核对内容时不用自己去地址栏粘一遍
           *   · 正文还空着时再加「顺手抓取正文」，省得上去重粘
           */
          const bodyEmpty = !String($('#pub-text')?.value || '').trim();
          const navLink =
            '<a href="javascript:;" id="pub-link-preview" '
            + 'style="color:var(--brand,#0b74ff)">预览原文 ›</a>';
          const fetchLink =
            '<a href="javascript:;" id="pub-link-fetch" '
            + 'style="color:var(--brand,#0b74ff)">顺手抓取正文</a>';
          hint.innerHTML =
            '✅ 链接格式正确 · ' + navLink + (bodyEmpty ? ' · 正文还空着，' + fetchLink : '');
          hint.style.color = '#0e8f5f';

          hint.querySelector('#pub-link-preview')?.addEventListener('click', () => {
            const u = linkEl.value.trim();
            if (!/^https?:\/\//i.test(u)) return;
            // 过一遍 safeUrl，避免 javascript: 之类被当成地址打开
            const safe = ui.safeUrl ? ui.safeUrl(u) : u;
            if (!safe) return ui.toast('这个链接不能打开', 'err');
            window.open(safe, '_blank', 'noopener,noreferrer');
          });

          hint.querySelector('#pub-link-fetch')?.addEventListener('click', () => {
            const src = $('#pub-url-src');
            if (src) {
              src.value = linkEl.value.trim();
              src.scrollIntoView({ block: 'center' });
            }
            $('#pub-url-import')?.click();
          });
        };

        linkEl.addEventListener('input', () => checkLink());
        // 失焦时再补一次协议：输入过程中不打断用户
        linkEl.addEventListener('blur', () => checkLink({ autoFix: true }));
        // 粘贴的内容通常已经完整，粘完立刻识别
        linkEl.addEventListener('paste', () => setTimeout(() => checkLink({ autoFix: true }), 0));
        checkLink();
      }
      checkContacts();

      $('#pub-import').addEventListener('click', () => $('#pub-file-input').click());
      $('#pub-file-input').addEventListener('change', (e) => {
        const picked = [...e.target.files];
        e.target.value = '';
        const { files, skipped } = filterImportable(picked);
        if (skipped) ui.toast(`已跳过 ${skipped} 个不支持或空文件`, '');
        uploadFiles(files);
      });

      $('#pub-import-dir').addEventListener('click', () => $('#pub-dir-input').click());
      $('#pub-dir-input').addEventListener('change', (e) => {
        const picked = [...e.target.files];
        e.target.value = '';
        const { files, skipped } = filterImportable(picked);
        if (!files.length) return ui.toast('这个文件夹里没有可导入的文件', 'err');
        ui.toast(`从文件夹读取到 ${files.length} 个文件${skipped ? `，跳过 ${skipped} 个` : ''}`, 'ok');
        uploadFiles(files);
      });

      root.querySelector('#pub-files').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        // 拦住事件，别让它顺带触发「点缩略图设为主图」
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.remove;
        if (!id) return;
        removedFileIds.add(id);
        uploaded = uploaded.filter((f) => f.id !== id);
        if (coverId === id) coverId = '';
        renderFiles();
        ui.toast('已移除', 'ok');
      });

      // 上传失败的文件可以单独重试，不必重选整批
      root.querySelector('#pub-upload-queue').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-retry]');
        if (!btn) return;
        const task = uploadTasks.find((t) => t.id === btn.dataset.retry);
        if (!task) return;
        btn.disabled = true;
        btn.textContent = '重试中…';
        await uploadOne(task);
        if (task.status === 'done') ui.toast(`${task.name} 已重试成功`, 'ok');
      });

      /* ---------------- 微信笔记导入（文字 + 图片） ---------------- */
      /*
       * 使用场景：
       *   · 电脑微信里打开「笔记」→ 全选复制 → 在发布页 Ctrl/⌘+V 粘贴
       *   · 或直接把笔记拖进上传区（浏览器会给出 text/html）
       * 处理：
       *   · HTML → 纯文本，填进正文，首行填标题
       *   · 内嵌图片（data: / http(s)）→ 上传成平台文件（可当封面/附件）
       */
      const htmlToPlainText = (html) => {
        try {
          const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
          doc.querySelectorAll('script,style,iframe,noscript').forEach((el) => el.remove());
          doc.querySelectorAll('p,div,li,h1,h2,h3,h4,section,article').forEach((el) => el.append('\n'));
          doc.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
          const text = doc.body ? doc.body.textContent || '' : '';
          return text
            .replace(/\u00a0/g, ' ')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        } catch {
          return '';
        }
      };
      const extractImgSrcs = (html) => {
        const out = [];
        try {
          const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
          doc.querySelectorAll('img').forEach((img) => {
            const src = img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-original') || '';
            if (src && !out.includes(src)) out.push(src);
          });
        } catch {
          /* ignore */
        }
        return out.slice(0, 12);
      };
      const imgScheme = (src) => {
        if (/^data:image\//i.test(src)) return 'data';
        if (/^https?:\/\//i.test(src)) return 'http';
        if (/^file:\/\//i.test(src)) return 'file';
        if (/^blob:/i.test(src)) return 'blob';
        return 'other';
      };
      const dataUrlToFile = (dataUrl, idx) => {
        try {
          const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);
          if (!m) return null;
          const bin = atob(m[2]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
          const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
          return new File([arr], `微信笔记图片-${idx + 1}.${ext}`, { type: m[1] });
        } catch {
          return null;
        }
      };

      let noteImporting = false;
      const importWechatNote = async ({ html = '', text = '', files = [] }) => {
        /*
         * 先判断「剪贴板里其实只是一条链接」。
         *
         * 用户从浏览器复制一个公告地址、再点「微信笔记导入」时，
         * 早先会把它当笔记正文塞进去，提示「微信笔记已导入」，
         * 但用户真正想要的是把介绍抓下来 —— 这正是「链接用不了」的另一个来源。
         * 这里直接改成走抓取流程。
         */
        const onlyText = String(text || '').trim();
        const hasRealHtml = /<img|<p|<div|<h\d/i.test(String(html || ''));
        if (
          !files.length
          && !hasRealHtml
          && /^https?:\/\/[^\s<>"']+$/i.test(onlyText)
          && onlyText.length <= 800
        ) {
          ui.toast('识别到链接，正在抓取原文…', 'ok');
          const srcEl = $('#pub-url-src');
          if (srcEl) srcEl.value = onlyText;
          const linkInput = $('#pub-link');
          if (linkInput && !linkInput.value.trim()) {
            linkInput.value = onlyText;
            linkInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
          $('#pub-url-import')?.click();
          return;
        }

        const htmlText = htmlToPlainText(html);
        // 微信复制笔记时 text/plain 常把图片变成 [图片] 占位符；HTML 里文字更干净
        let plain = (htmlText || String(text || '')).trim();
        const placeholders = plain.match(/\[(图片|视频|文件|位置|语音|链接|动画表情)\]/g) || [];
        plain = plain.replace(/\[(图片|视频|文件|位置|语音|链接|动画表情)\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
        const imgs = extractImgSrcs(html);
        const allFiles = Array.from(files || []).filter(Boolean);
        const localFiles = allFiles.filter(
          (f) => /^image\//.test(f.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name || ''),
        );
        const otherFiles = allFiles.filter((f) => !localFiles.includes(f));
        clogPublish('note-parse', {
          htmlLen: html.length,
          htmlTextLen: htmlText.length,
          textLen: String(text || '').length,
          placeholders: placeholders.length,
          imgs: imgs.length,
          files: allFiles.length,
        });
        if (!plain && !imgs.length && !localFiles.length && !otherFiles.length) {
          ui.toast('没有识别到笔记内容（文字 / 图片 / 文件）', 'err');
          return;
        }
        if (noteImporting) return;
        noteImporting = true;
        try {
          const textEl = $('#pub-text');
          if (textEl && plain) {
            const prev = String(textEl.value || '').trim();
            textEl.value = (prev ? prev + '\n\n' : '') + plain;
            textEl.dispatchEvent(new Event('input'));
          }
          const titleEl = $('#pub-title');
          if (titleEl && !String(titleEl.value || '').trim() && plain) {
            const firstLine = plain.split('\n').map((x) => x.trim()).find(Boolean) || '';
            titleEl.value = firstLine.slice(0, 60);
            titleEl.dispatchEvent(new Event('input'));
          }

          /* 1) 剪贴板/拖拽里直接给出的图片文件 + data:image */
          const localList = [...localFiles];
          imgs.forEach((src, i) => {
            if (/^data:image\//i.test(src)) {
              const f = dataUrlToFile(src, i);
              if (f) localList.push(f);
            }
          });
          if (localList.length) {
            ui.toast(`正在上传笔记里的 ${localList.length} 张图片…`, 'ok');
            await uploadFiles(localList);
          }
          if (otherFiles.length) {
            ui.toast(`正在上传笔记里的 ${otherFiles.length} 个文件/视频…`, 'ok');
            await uploadFiles(otherFiles);
          }

          /* 2) HTML 里的 http(s) 图片（mmbiz 等）→ 后端下载登记 */
          const schemes = {};
          imgs.forEach((src) => {
            const k = imgScheme(src);
            schemes[k] = (schemes[k] || 0) + 1;
          });
          clogPublish('note-images', {
            total: imgs.length,
            schemes,
            files: localFiles.length,
            sample: imgs.slice(0, 3).map((x) => x.slice(0, 60)),
          });
          const remote = imgs.filter((src) => /^https?:\/\//i.test(src)).slice(0, 9);
          let remoteOk = 0;
          let remoteFail = 0;
          for (const src of remote) {
            try {
              const r = await api.post('/api/media/remote-image', { url: src });
              const rec = { id: r.id, url: r.url, name: r.name || '笔记图片', kind: 'image', size: 0 };
              if (!uploaded.some((f) => f.id === rec.id)) {
                uploaded = [...uploaded, rec];
                remoteOk += 1;
              }
            } catch (err) {
              remoteFail += 1;
              clogPublish('note-remote-fail', { err: String((err && err.message) || err), src: src.slice(0, 80) });
            }
          }
          if (remoteFail) {
            ui.toast(`笔记里有 ${remoteFail} 张网络图片下载失败（微信图床限制）`, 'err');
          }
          const fileImgs = imgs.filter((src) => imgScheme(src) === 'file').length;
          if (fileImgs) {
            ui.toast(`笔记里有 ${fileImgs} 张图片是微信本地缓存，网页无法直接读取；请截图粘贴，或右键图片另存为后拖入`, 'err');
          }
          clogPublish('note-import-done', { remoteOk, remoteFail, fileImgs, localFiles: localFiles.length });
          if (remoteOk) {
            try {
              renderFiles();
            } catch {
              /* ignore */
            }
          }
          const gotImgs = localList.length + remoteOk;
          if (placeholders.length && !gotImgs) {
            const kinds = [...new Set(placeholders.map((x) => x.slice(1, -1)))].join('、');
            ui.toast(
              `已导入文字；微信复制笔记时只带了占位符（${kinds}），没有带真实图片/视频/文件。请把图片另存或截图后 Ctrl+V，视频/文件另存后拖入`,
              'err',
            );
          } else {
            ui.toast(
              `微信笔记已导入${gotImgs ? `（${gotImgs} 张图片）` : ''}${otherFiles.length ? `，${otherFiles.length} 个文件` : ''}`,
              'ok',
            );
          }
        } catch (err) {
          ui.toast('笔记导入失败：' + (err.message || '未知错误'), 'err');
        } finally {
          noteImporting = false;
        }
      };

      /* 按钮：读剪贴板 */
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

      /* 上传图片后等 OCR 结果（服务端视觉识别图片文字） */
      const waitFileText = async (rec, tries = 15) => {
        let text = String(rec.text || '').trim();
        let n = 0;
        while (!text && n < tries) {
          await sleep(1200);
          try {
            const r = await api.get('/api/files/' + rec.id);
            text = String((r && r.text) || '').trim();
          } catch {
            /* 继续等 */
          }
          n += 1;
        }
        return text;
      };

      /*
       * 只上传了图片、正文还是空的时候：
       * 用平台视觉模型识别图片里的文字，自动填进正文/标题。
       * （活动通知、海报、截图这类内容最常用）
       */
      let autoFillPending = false;
      const autoFillBodyFromImages = async () => {
        if (autoFillPending) return;
        const textEl = $('#pub-text');
        if (!textEl) return;
        if (String(textEl.value || '').trim()) return; // 用户已经写了正文
        const imgs = uploaded.filter((f) => f && (f.kind === 'image' || /^image\//.test(f.mime || '')));
        if (!imgs.length) return;
        autoFillPending = true;
        try {
          const texts = [];
          for (const rec of imgs.slice(0, 3)) {
            const t = await waitFileText(rec, 10);
            if (t) texts.push(t);
            if (String($('#pub-text')?.value || '').trim()) return; // 期间用户自己写了
          }
          if (!texts.length) return;
          if (String($('#pub-text')?.value || '').trim()) return;
          const joined = texts.join('\n\n').replace(/【图片\s*\d*】/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
          textEl.value = joined;
          textEl.dispatchEvent(new Event('input'));
          const titleEl = $('#pub-title');
          if (titleEl && !String(titleEl.value || '').trim()) {
            const firstLine = joined.split('\n').map((x) => x.trim()).find(Boolean) || '';
            titleEl.value = firstLine.slice(0, 60);
            titleEl.dispatchEvent(new Event('input'));
          }
          ui.toast('已从图片中识别出文字，并自动填入正文', 'ok');
        } finally {
          autoFillPending = false;
        }
      };

      /*
       * 截图/长图导入：微信笔记可以「保存为图片」或直接截图，
       * 上传后由平台视觉模型识别图中文字，自动填进正文。
       */
      const importOcrImages = async (files) => {
        const imgs = Array.from(files || []).filter(
          (f) => f && (/^image\//.test(f.type || '') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || '')),
        );
        if (!imgs.length) {
          ui.toast('请选择图片（截图或长图）', 'err');
          return;
        }
        const before = new Set(uploaded.map((f) => f.id));
        ui.toast(`正在上传 ${imgs.length} 张图片并识别文字…`, 'ok');
        await uploadFiles(imgs);
        const fresh = uploaded.filter((f) => !before.has(f.id));
        const texts = [];
        if (fresh.length) ui.toast('图片已上传，正在识别图中文字（约 5~15 秒）…', 'ok');
        for (const rec of fresh) {
          const t = await waitFileText(rec);
          if (t) texts.push(t);
        }
        if (!texts.length) {
          ui.toast('图片已上传，但暂未识别出文字；可手动填写，或稍后重试', 'err');
          return;
        }
        const joined = texts.join('\n\n');
        const textEl = $('#pub-text');
        if (textEl) {
          const prev = String(textEl.value || '').trim();
          textEl.value = (prev ? prev + '\n\n' : '') + joined;
          textEl.dispatchEvent(new Event('input'));
        }
        const titleEl = $('#pub-title');
        if (titleEl && !String(titleEl.value || '').trim()) {
          const firstLine = joined.split('\n').map((x) => x.trim()).find(Boolean) || '';
          titleEl.value = firstLine.slice(0, 60);
          titleEl.dispatchEvent(new Event('input'));
        }
        ui.toast(`已识别 ${texts.length} 张图片的文字并填入正文`, 'ok');
      };
      $('#pub-image-ocr')?.addEventListener('click', (e) => {
        e.preventDefault();
        $('#pub-image-ocr-input')?.click();
      });
      $('#pub-image-ocr-input')?.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        await importOcrImages(files);
      });

      /* 剪贴板权限被浏览器限制时的兜底：开一个输入框，用粘贴事件拿内容 */
      const collectClipboard = (cd) => {
        const html = cd.getData ? cd.getData('text/html') || '' : '';
        const text = cd.getData ? cd.getData('text/plain') || '' : '';
        const files = [];
        try {
          if (cd.items) {
            for (const it of cd.items) {
              if (it.kind === 'file') {
                const f = it.getAsFile();
                if (f) files.push(f);
              }
            }
          }
        } catch {
          /* ignore */
        }
        try {
          Array.from(cd.files || []).forEach((f) => files.push(f));
        } catch {
          /* ignore */
        }
        return { html, text, files };
      };

      const openPasteSheet = () => {
        const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        ui.openSheet({
          title: '粘贴微信笔记',
          content: `<div class="tiny dim mb10">把微信笔记复制后，在下面框里按 <b>Ctrl+V</b>${
            isMobile ? '（手机：长按输入框 → 粘贴）' : ''
          }；截图也可以直接粘。粘贴后会自动识别文字、上传图片和文件。</div>
          <textarea class="textarea" id="pub-paste-box" rows="7" placeholder="点这里，然后按 ${
            isMobile ? '长按 → 粘贴' : 'Ctrl+V'
          }"></textarea>
          <div class="tiny dim mt8" id="pub-paste-info"></div>`,
          onMount(sheetEl, close) {
            const box = sheetEl.querySelector('#pub-paste-box');
            const info = sheetEl.querySelector('#pub-paste-info');
            if (!box) return;
            box.focus();
            box.addEventListener('paste', async (e) => {
              e.preventDefault();
              e.stopPropagation();
              const { html, text, files } = collectClipboard(e.clipboardData || {});
              if (info) {
                info.textContent = `已读取：文字 ${String(text || '').length} 字、HTML ${String(html || '').length} 字符、文件 ${files.length} 个`;
              }
              close();
              if (!html && !String(text || '').trim() && files.length) {
                await importOcrImages(files);
                return;
              }
              await importWechatNote({ html, text, files });
            });
            /* 用户直接手打/长按粘贴后，也允许点「完成」把内容导入 */
            const foot = sheetEl.querySelector('.sheet-foot, .sheet-actions, .mt12');
            if (foot && !foot.querySelector('#pub-paste-ok')) {
              const btn = document.createElement('button');
              btn.className = 'btn btn-sm btn-primary mt10';
              btn.id = 'pub-paste-ok';
              btn.type = 'button';
              btn.textContent = '只导入文字';
              btn.addEventListener('click', async () => {
                const text = String(box.value || '').trim();
                if (!text) return ui.toast('输入框是空的', 'err');
                await importWechatNote({ html: '', text, files: [] });
                close();
              });
              foot.appendChild(btn);
            }
          },
        });
      };

      const importFromClipboard = async () => {
        const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        try {
          if (isMobile) throw new Error('mobile-clipboard');
          if (navigator.clipboard && navigator.clipboard.read) {
            const items = await navigator.clipboard.read();
            const files = [];
            let html = '';
            let text = '';
            for (const item of items) {
              for (const type of item.types) {
                if (/^image\//.test(type)) {
                  const blob = await item.getType(type);
                  files.push(new File([blob], `剪贴板图片-${files.length + 1}.${type.split('/')[1] || 'png'}`, { type }));
                } else if (type === 'text/html') {
                  html = await (await item.getType(type)).text();
                } else if (type === 'text/plain') {
                  text = await (await item.getType(type)).text();
                }
              }
            }
            if (!html && !text && !files.length) throw new Error('empty');
            await importWechatNote({ html, text, files });
            return;
          }
          throw new Error('clipboard-read 不可用');
        } catch (err) {
          ui.toast('浏览器限制了剪贴板读取，已打开粘贴框：请在里面按 Ctrl+V 粘贴', 'err');
          openPasteSheet();
        }
      };
      root.querySelectorAll('#pub-wechat-note, #pub-paste-import').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          importFromClipboard();
        });
      });

      /* 粘贴：发布页任意位置 Ctrl/⌘+V */
      /*
       * 粘贴接管（把微信笔记 / 网页内容拆成正文 + 附件）。
       *
       * ⚠️ 这里的边界必须划清楚，否则会吃掉输入框里的粘贴：
       * 从网页或微信复制一个链接，剪贴板里**一定带 text/html**，
       * 早先只要看到 html 就 preventDefault + 走微信笔记导入，
       * 结果在「原文链接」「导入」输入框里粘链接时内容进不去输入框，
       * 反而弹出「微信笔记已导入」。
       *
       * 现在的规则：
       *   · 单行输入框（INPUT/SELECT）/ 可编辑区 → 一律放行，交还浏览器
       *   · 正文 TEXTAREA → 才接管（这才是粘贴微信笔记的真实意图）
       *   · 不在输入框里 → 接管（页面空白处粘内容进正文）
       */
      root.addEventListener('paste', async (e) => {
        const cd = e.clipboardData;
        if (!cd) return;
        const active = document.activeElement;
        const tag = active && active.tagName;
        if (tag === 'INPUT' || tag === 'SELECT') return;
        if (active && active.isContentEditable) return;
        const inField = tag === 'TEXTAREA';
        const html = cd.getData('text/html') || '';
        const text = cd.getData('text/plain') || '';
        const files = [];
        try {
          if (cd.items) {
            for (const it of cd.items) {
              if (it.kind === 'file') {
                const f = it.getAsFile();
                if (f) files.push(f);
              }
            }
          }
        } catch {
          /* ignore */
        }
        Array.from(cd.files || []).forEach((f) => files.push(f));
        if (!html && !files.length) {
          if (!inField && text) {
            e.preventDefault();
            const el = $('#pub-text');
            if (el) {
              el.value = (String(el.value || '').trim() ? String(el.value).trim() + '\n\n' : '') + text;
              el.dispatchEvent(new Event('input'));
            }
          }
          return;
        }
        e.preventDefault();
        await importWechatNote({ html, text, files });
        clogPublish('paste-import', { htmlLen: html.length, textLen: text.length, files: files.length });
      });

      /* ---------------- 拖拽上传（含文件夹） ---------------- */
      const dropZone = $('#pub-drop');
      const dropHint = $('#pub-drop-hint');
      const hintText = dropHint.textContent;
      let dragDepth = 0;

      const setDragging = (on) => {
        dropZone.classList.toggle('dragging', on);
        dropHint.innerHTML = on ? '<b>松开即可导入</b>' : hintText;
      };

      dropZone.addEventListener('dragenter', (e) => {
        e.preventDefault();
        dragDepth++;
        setDragging(true);
      });
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      });
      dropZone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) setDragging(false);
      });
      const clogPublish = (event, data) => {
        try {
          const payload = JSON.stringify({ event, data: data || null });
          if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/client-log', new Blob([payload], { type: 'application/json' }));
          } else {
            fetch('/api/client-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true });
          }
        } catch {
          /* ignore */
        }
      };

      /* 诊断日志：把微信拖入实际带的数据记下来（服务器 journalctl 可查） */
      const plog = (event, data) => {
        try {
          const payload = JSON.stringify({ event, data: data || null });
          if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/client-log', new Blob([payload], { type: 'application/json' }));
          } else {
            fetch('/api/client-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true });
          }
        } catch {
          /* ignore */
        }
      };

      plog('publish-mount', { ua: navigator.userAgent.slice(0, 120), v: 'v3' });

      /* 没有扩展名 / 类型未知的文件，按文件头猜真实类型（微信拖出来常见） */
      const sniffFileType = async (file) => {
        try {
          const buf = new Uint8Array(await file.slice(0, 64).arrayBuffer());
          const hex = Array.from(buf.slice(0, 16)).map((b) => b.toString(16).padStart(2, '0')).join('');
          if (hex.startsWith('89504e47')) return { ext: '.png', mime: 'image/png' };
          if (hex.startsWith('ffd8ff')) return { ext: '.jpg', mime: 'image/jpeg' };
          if (hex.startsWith('47494638')) return { ext: '.gif', mime: 'image/gif' };
          if (hex.startsWith('25504446')) return { ext: '.pdf', mime: 'application/pdf' };
          if (hex.startsWith('52494646') && hex.slice(16, 24) === '57454250') return { ext: '.webp', mime: 'image/webp' };
          if (hex.startsWith('504b0304')) {
            const chunk = await file.slice(0, 131072).text().catch(() => '');
            if (chunk.includes('word/')) return { ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
            if (chunk.includes('xl/')) return { ext: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
            if (chunk.includes('ppt/')) return { ext: '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
            return { ext: '.zip', mime: 'application/zip' };
          }
          const chunk = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
          const textHead = new TextDecoder('utf-8').decode(chunk);
          const bad = (textHead.match(/\uFFFD/g) || []).length;
          const printable = textHead.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, '').length;
          if (textHead && bad <= 2 && printable >= textHead.length * 0.92) {
            const low = textHead.trim().toLowerCase();
            if (low.startsWith('<') || low.includes('<!doctype') || low.includes('<html')) {
              return { ext: '.html', mime: 'text/html' };
            }
            return { ext: '.txt', mime: 'text/plain' };
          }
        } catch {
          /* ignore */
        }
        return null;
      };

      const handleDropped = async (dt) => {
        dragDepth = 0;
        setDragging(false);
        if (!dt) return;

        dropHint.innerHTML = '正在读取…';
        let picked = [];
        try {
          picked = await filesFromDataTransfer(dt);
        } catch (err) {
          dropHint.innerHTML = hintText;
          return ui.toast('读取拖入内容失败：' + err.message, 'err');
        }
        const droppedHtml = dt.getData('text/html') || '';
        const droppedText = dt.getData('text/plain') || '';
        const dtTypes = Array.from(dt.types || []);
        let itemInfo = [];
        try {
          itemInfo = Array.from(dt.items || []).map((it) => `${it.kind}:${it.type}`);
        } catch {
          /* ignore */
        }
        plog('wechat-drop', {
          items: itemInfo,
          types: dtTypes,
          files: picked.map((f) => ({ n: f.name || '', t: f.type || '', s: f.size || 0 })),
          htmlLen: droppedHtml.length,
          textLen: droppedText.length,
        });
        dropHint.innerHTML = hintText;

        try {
          /* 1) 没有任何文件：只有 HTML/文本 → 当笔记导入 */
          if (!picked.length) {
            if (droppedHtml || droppedText) {
              await importWechatNote({ html: droppedHtml, text: droppedText, files: [] });
              return;
            }
            return ui.toast(
              '微信这次拖出没有携带内容（微信客户端限制）。请在笔记里全选复制，然后到正文框 Ctrl+V 粘贴；截图也可以直接 Ctrl+V',
              'err',
            );
          }

          /* 2) 分类：笔记 html 文件 / 图片 / 已支持文件 / 未知文件 */
          const noteFiles = picked.filter((f) => /\.(html?|mht|mhtml)$/i.test(f.name || ''));
          const imgFiles = picked.filter((f) => /^image\//.test(f.type || '') || /^\s*$/.test(f.type || '') && /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name || ''));
          const others = picked.filter((f) => !noteFiles.includes(f) && !imgFiles.includes(f));
          const supported = [];
          const unknowns = [];
          for (const f of others) {
            const ext = String((f.name || '').match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase().replace('.', '');
            if (ext && ACCEPT_EXTS.includes(ext)) supported.push(f);
            else unknowns.push(f);
          }
          const fixed = [];
          for (const f of unknowns) {
            const sniff = await sniffFileType(f);
            if (sniff) fixed.push(new File([f], (f.name || '文件') + sniff.ext, { type: sniff.mime }));
            else fixed.push(f);
          }

          /* 3) 有 HTML / 文本 / 笔记文件 → 先导笔记，再把其余文件按附件上传 */
          let noteHtml = droppedHtml;
          if (!noteHtml && noteFiles.length) {
            try {
              noteHtml = await noteFiles[0].text();
            } catch {
              noteHtml = '';
            }
          }
          if (noteHtml || droppedText) {
            await importWechatNote({ html: noteHtml, text: droppedText, files: imgFiles });
            const rest = [...supported, ...fixed];
            if (rest.length) {
              const r = filterImportable(rest);
              if (r.files.length) uploadFiles(r.files);
            }
            return;
          }

          /* 4) 普通文件拖入（微信笔记里的文件走这里） */
          const { files, skipped } = filterImportable([...imgFiles, ...supported, ...fixed]);
          if (!files.length) {
            const names = picked.map((f) => (f.name || '(无文件名)') + (f.type ? ` [${f.type}]` : '')).slice(0, 3).join('、');
            return ui.toast(`拖入的文件都不受支持：${names}`, 'err');
          }
          if (skipped) ui.toast(`已跳过 ${skipped} 个不支持或空文件`, '');
          uploadFiles(files);
        } catch (err) {
          ui.toast('读取拖入内容失败：' + (err.message || '未知错误'), 'err');
        }
      };

      const onDrop = async (e) => {
        if (!e.dataTransfer) return;
        e.preventDefault();
        /* 关键：阻止冒泡，否则 window 上的 drop 会再触发一次 → 同一批文件上传 2 份 */
        e.stopPropagation();
        dragDepth = 0;
        setDragging(false);
        await handleDropped(e.dataTransfer);
      };
      dropZone.addEventListener('drop', onDrop);
      /* 整个页面都接受拖入：拖到虚线框外面也能识别（微信笔记常被拖偏） */
      window.addEventListener('drop', (e) => {
        if (!e.dataTransfer) return;
        if (e.defaultPrevented) return; // 已经由上传区处理过
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        onDrop(e);
      });
      dropZone.addEventListener('dragenter', (e) => {
        try {
          plog('wechat-dragenter', { types: Array.from((e.dataTransfer && e.dataTransfer.types) || []) });
        } catch {
          /* ignore */
        }
      });

      // 整个页面也接受拖拽，避免用户拖到附近没反应
      ['dragover', 'drop'].forEach((ev) => {
        window.addEventListener(ev, (e) => e.preventDefault());
      });

      /* ---------------- 文件保密 ---------------- */
      const secretToggle = $('#pub-secret-enabled');
      const secretBody = $('#pub-secret-body');
      secretToggle?.addEventListener('change', () => {
        secretBody.classList.toggle('hide', !secretToggle.checked);
      });
      $('#pub-secret-gen')?.addEventListener('click', () => {
        // 去掉容易看错的 0/O/1/l/I
        const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
        let out = '';
        const buf = new Uint32Array(8);
        (crypto.getRandomValues ? crypto : { getRandomValues: (a) => a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 4294967296); }) }).getRandomValues(buf);
        for (let i = 0; i < 8; i++) out += chars[buf[i] % chars.length];
        $('#pub-secret-pwd').value = out;
        ui.toast('已生成随机密码，请记下', 'ok');
      });

      /* ---------------- 第一步：AI 汇总资料 ---------------- */
      let digest = '';

      const renderSummary = (s, extracted) => {
        const box = $('#pub-summary');
        const facts = s.facts || {};
        const factRows = Object.entries({
          项目名称: facts.projectName,
          项目定位: facts.positioning,
          项目选址: facts.location,
          总投资: facts.totalInvest,
          本次融资: facts.funding,
          金额: facts.amount,
          规模: facts.scale,
          建设周期: facts.period,
          电价成本: facts.powerPrice,
          投资回报: facts.payback,
          投资者权益: facts.rights,
          建设内容: facts.scope,
          合作方式: facts.cooperation,
          资质要求: facts.requirements,
          付款条件: facts.payment,
        }).filter(([, v]) => v);

        box.innerHTML = `
          <div class="summary-card">
            <div class="row between mb8">
              <div class="strong">📋 资料汇总结果</div>
              <span class="badge ${s.source === 'ai' ? 'ok' : 'gray'}">${s.source === 'ai' ? '大模型汇总' : '内置规则汇总'}</span>
            </div>
            ${s.note ? `<div class="tiny" style="color:var(--danger)">${ui.esc(s.note)}</div>` : ''}

            <div class="field">
              <label>汇总摘要（可以直接修改，生成时会以此为准）</label>
              <textarea class="input" id="pub-digest" rows="5">${ui.esc(s.digest || '')}</textarea>
            </div>

            ${(s.points || []).length ? `<div class="field">
              <label>要点（${s.points.length} 条）</label>
              <ul class="summary-points">${s.points.map((p) => `<li>${ui.esc(p)}</li>`).join('')}</ul>
            </div>` : ''}

            ${factRows.length ? `<div class="field">
              <label>AI 提取的关键信息</label>
              <div class="kv-table">${factRows.map(([k, v]) => `<div class="kv"><span class="k">${ui.esc(k)}</span><span class="v">${ui.esc(v)}</span></div>`).join('')}</div>
            </div>` : ''}

            ${(s.missing || []).length ? `<div class="warn-note">
              ⚠️ <b>建议补充：</b>${s.missing.map(ui.esc).join('、')} —— 可以回到第 2 步补进正文，也可以直接生成。
            </div>` : ''}

            ${extracted?.chars ? `<div class="tiny dim mt8">已读取附件文字 ${extracted.chars} 字${(extracted.notes || []).length ? `；解析提示：${extracted.notes.map(ui.esc).join('；')}` : ''}</div>` : ''}
          </div>`;

        const digestEl = box.querySelector('#pub-digest');
        digest = digestEl.value;
        digestEl.addEventListener('input', () => { digest = digestEl.value; });
      };

      $('#pub-summarize').addEventListener('click', async () => {
        const rawText = $('#pub-text').value.trim();
        const text = importedText ? `${rawText}\n\n【从链接导入的正文】\n${importedText}` : rawText;
        if (!text && !uploaded.length) return ui.toast('请先输入文字、导入文件或链接', 'err');
        const btn = $('#pub-summarize');
        btn.disabled = true;
        btn.textContent = 'AI 正在汇总资料…';
        try {
          const fd = api.form({ text, category, fileIds: uploaded.map((f) => f.id) });
          const res = await service.aiSummarize(fd);
          renderSummary(res.summary || {}, res.extracted || {});
          const next = $('#pub-ai');
          next.disabled = false;
          const lock = $('#pub-ai-lock');
          if (lock) lock.style.display = 'none';
          ui.toast('汇总完成，可以生成项目信息了', 'ok');

          // 贸易类不拆分（一个采购清单本身就是一条）
          if (category !== 'trade') {
            checkSplit(fd, text);
          }
        } catch (err) {
          ui.toast(err.message, 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = '📋 第一步：AI 汇总资料（重新汇总）';
        }
      });

      /* ---------------- 多条目检测与拆分发布 ---------------- */
      const splitLabel = { project: '项目', bounty: '悬赏', event: '活动' };
      let splitItems = [];

      function renderSplitBox(items) {
        const box = $('#pub-split-box');
        if (!box) return;
        const unit = splitLabel[category] || '条目';
        if (!items || items.length < 2) { box.innerHTML = ''; return; }

        box.innerHTML = `<div class="split-box">
          <div class="split-head">🔀 检测到 ${items.length} 个独立的${unit}</div>
          <div class="split-desc">这段资料里包含多个${unit}，可以拆成 ${items.length} 条分别发布，每条独立成一条信息、各自推送给相关用户。</div>
          <div class="split-list">
            ${items.map((it, i) => `<div class="split-item">
              <span class="split-no">${i + 1}</span>
              <span class="split-t">${ui.esc(it.title)}</span>
            </div>`).join('')}
          </div>
          <div class="row gap8 mt12" style="flex-wrap:wrap">
            <button class="btn btn-primary grow" id="pub-split-go" type="button">🔀 拆分并发布 ${items.length} 条</button>
            <button class="btn btn-outline" id="pub-split-cancel" type="button" style="flex:none">不拆，只发这一条</button>
          </div>
          <div class="tiny dim mt6">拆分后每条为纯文字内容，附件不重复上传；发布后可在「我的」里逐条编辑。</div>
        </div>`;

        $('#pub-split-cancel')?.addEventListener('click', () => {
          splitItems = [];
          box.innerHTML = '';
        });

        $('#pub-split-go')?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = '发布中…';
          try {
            const ids = [];
            for (let i = 0; i < items.length; i++) {
              btn.textContent = `发布中… (${i + 1}/${items.length})`;
              const fd2 = api.form({
                category,
                type: $('#pub-type')?.value || '',
                title: items[i].title,
                subtitle: items[i].subtitle || '',
                text: items[i].text,
                durationDays,
                publish: '1',
                blocks: '[]',
                fileIds: [],
                contactName: $('#pub-contact-name')?.value || '',
                phone: $('#pub-phone')?.value || '',
                wechat: $('#pub-wechat')?.value || '',
                company: $('#pub-company')?.value || '',
          intermediaryParty: $('#pub-im-party')?.value || '',
          intermediaryFee: $('#pub-im-fee')?.value || '',
          intermediaryNote: $('#pub-im-note')?.value || '',
          intermediaryViewers: $('#pub-im-viewers')?.value || '',
              });
              const res = await service.createListing(fd2);
              const id = res?.listing?.id || res?.id;
              if (id) ids.push(id);
            }
            box.innerHTML = `<div class="split-box split-done">
              <div class="split-head">✅ 已发布 ${ids.length} 条</div>
              <div class="split-desc">${items.map((it, i) => `<a class="split-link" href="#/detail/${ids[i] || ''}">${i + 1}. ${ui.esc(it.title)}</a>`).join('')}</div>
              <button class="btn btn-primary btn-block mt8" type="button" onclick="location.hash='#/home'">回到首页</button>
            </div>`;
            ui.toast(`已发布 ${ids.length} 条`, 'ok');
          } catch (err) {
            btn.disabled = false;
            btn.textContent = `🔀 拆分并发布 ${items.length} 条`;
            ui.toast(err.message || '发布失败', 'err');
          }
        });
      }

      async function checkSplit(fd, text) {
        const box = $('#pub-split-box');
        if (box) box.innerHTML = '<div class="tiny dim center mt8">正在检查是否包含多个条目…</div>';
        try {
          const r = await service.aiSplit(fd);
          const data = r?.data || r || {};
          if (data && data.ok && data.count > 1 && Array.isArray(data.items) && data.items.length > 1) {
            splitItems = data.items;
            renderSplitBox(splitItems);
          } else if (box) {
            box.innerHTML = '';
          }
        } catch {
          if (box) box.innerHTML = '';
        }
        void text;
      }

      /* ---------------- 第二步：生成项目信息 ---------------- */
      $('#pub-ai').addEventListener('click', async () => {
        const rawText2 = $('#pub-text').value.trim();
        const text = importedText ? `${rawText2}\n\n【从链接导入的正文】\n${importedText}` : rawText2;
        if (!text && !uploaded.length) return ui.toast('请先输入文字内容或导入文件', 'err');
        const btn = $('#pub-ai');
        btn.disabled = true;
        btn.textContent = 'AI 正在生成项目信息…';
        try {
          const fd = api.form({
            text,
            category,
            fileIds: uploaded.map((f) => f.id),
            digest: digest || $('#pub-digest')?.value || '',
          });
          const res = await service.aiPreview(fd);
          aiResult = res;
          renderAiResult(res);
          showSteps();
          renderCatFields();
          // 字段渲染出来后立刻尝试回填（招投标等分类）
          await fillBiddingFields();
          ui.toast('AI 已完成生成与解析', 'ok');
        } catch (err) {
          ui.toast(err.message, 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = '🤖 第二步：生成项目信息（主副标题 + 解析）';
        }
      });

      const renderAiResult = (res) => {
        const box = $('#pub-ai-result');
        const titles = res.titles || {};
        const alts = (titles.alternatives || []).filter((a) => a.title && a.title !== titles.title);
        // 把 AI 生成的标题写进上方常驻输入框（不再重复渲染同名 input）
        const titleEl = $('#pub-title');
        const subEl = $('#pub-subtitle');
        if (titleEl && titles.title) titleEl.value = titles.title;
        if (subEl && titles.subtitle) subEl.value = titles.subtitle;
        box.innerHTML = `
          <div class="tiny dim mb8">${titles.source === 'ai' ? '由大模型生成' : '由内置规则引擎生成（未配置 AI_API_KEY）'}，已填入上方标题框，可直接修改</div>
          ${alts.length ? `<div class="field"><label>备选标题（点击替换）</label>
            <div class="chips">${alts.map((a) => `<a class="chip" data-alt="${ui.esc(a.title)}" data-alt-sub="${ui.esc(a.subtitle || '')}">${ui.esc(a.title.slice(0, 24))}…</a>`).join('')}</div>
          </div>` : ''}
          ${(res.titles?.keywords || []).length ? `<div class="field"><label>AI 提取的关键词</label>
            <div class="chips">${res.titles.keywords.map((k) => `<span class="chip soft">${ui.esc(k)}</span>`).join('')}</div>
          </div>` : ''}
          ${aiCardHtml({ reliability: res.analysis?.reliability, summary: res.analysis?.summary, source: res.analysis?.source })}
          ${(res.extracted?.notes || []).length ? `<div class="tiny dim mt8">文件解析提示：${res.extracted.notes.map(ui.esc).join('；')}</div>` : ''}
        `;
        box.querySelectorAll('[data-alt]').forEach((el) => {
          el.addEventListener('click', () => {
            $('#pub-title').value = el.dataset.alt;
            $('#pub-subtitle').value = el.dataset.altSub || '';
          });
        });
      };

      /* ---------------- 期限 ---------------- */
      $('#pub-duration-chips').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-days]');
        if (!chip) return;
        durationDays = Number(chip.dataset.days);
        root.querySelectorAll('#pub-duration-chips .chip').forEach((el) => el.classList.toggle('active', el === chip));
      });

      /* ---------------- 从链接导入正文 ---------------- */
      let importedText = '';
      /* 本次导入自动加进来的图片 id —— 「全部移除」用它精确撤回，不误删用户自己传的图 */
      let lastImportedImageIds = [];
      /*
       * 在「导入」框里粘好链接后，顺手把「原文链接」也填上，
       * 省得同一个地址要粘两次。
       */
      const urlSrcEl = $('#pub-url-src');
      if (urlSrcEl) {
        const mirrorToLink = () => {
          const v = String(urlSrcEl.value || '').trim();
          const linkInput = $('#pub-link');
          if (linkInput && !linkInput.value.trim() && /^https?:\/\//i.test(v)) {
            linkInput.value = v;
            linkInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        };
        urlSrcEl.addEventListener('paste', () => setTimeout(mirrorToLink, 0));
        urlSrcEl.addEventListener('blur', mirrorToLink);
      }

      const urlBtn = $('#pub-url-import');
      if (urlBtn) {
        const tip = $('#pub-url-tip');
        const box = $('#pub-url-result');
        const say = (msg, color) => {
          if (!tip) return;
          tip.textContent = msg || '';
          tip.style.color = color || '';
        };

        urlBtn.addEventListener('click', async () => {
          const url = ($('#pub-url-src')?.value || '').trim();
          if (!url) { say('请先粘贴链接', '#c0392b'); return; }
          if (!/^https?:\/\//i.test(url)) { say('链接要以 http:// 或 https:// 开头', '#c0392b'); return; }

          urlBtn.disabled = true;
          urlBtn.textContent = '抓取中…';
          say('正在抓取网页并解析正文…');
          if (box) box.innerHTML = '';
          /*
           * 纯 JS 渲染的页面要回退到浏览器渲染，一次 10–20 秒。
           * 这段等待里界面几乎不动，用户很容易以为没反应就反复点或直接关掉。
           *
           * 所以第 1 秒就先给一句「可能要等」，之后每秒更新已等待秒数 ——
           * 让人知道它还在跑，而不是卡死了。
           */
          let waited = 0;
          const tick = setInterval(() => {
            waited += 1;
            if (waited === 1) {
              say('正在抓取；若页面是纯前端渲染，会自动改用浏览器渲染，最长约 20 秒，请稍候…');
            } else if (waited >= 3) {
              say(`正在渲染，已等待 ${waited} 秒（最长约 20 秒）…`);
              urlBtn.textContent = `渲染中 ${waited}s`;
            }
          }, 1000);
          try {
            const r = await service.aiFetchUrl(url);
            if (!r || !r.ok) {
              /*
               * 抓不到正文时别只丢一句「失败」。
               * 后端会带回 reason（spa / login / empty）和可直接照做的 hint，
               * 这里把它显示出来，并给一个「改用截图导入」的入口 ——
               * 纯 JS 渲染或有登录墙的页面，截图 OCR 是唯一可行的路。
               */
              const hint = r?.note || r?.hint || '解析失败';
              const reason = r?.reason || '';
              if (tip) {
                const canOcr = reason === 'spa' || reason === 'login' || reason === 'empty';
                tip.innerHTML = ui.esc(hint)
                  + (canOcr
                    ? ' <a href="javascript:;" id="pub-url-to-ocr" style="color:var(--brand,#0b74ff);white-space:nowrap">改用截图导入 ›</a>'
                    : '');
                tip.style.color = '#c0392b';
                tip.querySelector('#pub-url-to-ocr')?.addEventListener('click', () => {
                  $('#pub-image-ocr')?.click();
                });
              }
              return;
            }
            importedText = r.text || '';

            /*
             * 抓到的正文要让人「看得见」。
             *
             * 原来只把它存进 importedText，等点「第一步：AI 汇总资料」时才追加，
             * 于是用户导入完看到的是：「✅ 已解析 1131 字」但正文框仍然空的，
             * 主观感受就是「链接没用」。
             *
             * 现在的规则：
             *   · 正文是空的 → 直接把抓到的内容填进去，并清掉 importedText，
             *     避免后面 AI 汇总时重复追加一遍
             *   · 正文已有内容 → 保持原样不动，仍走「追加」逻辑，
             *     不能覆盖用户自己写的东西
             */
            const bodyEl = $('#pub-text');
            const bodyEmpty = !String(bodyEl?.value || '').trim();
            let filledBody = false;
            if (bodyEl && bodyEmpty && importedText) {
              bodyEl.value = importedText;
              bodyEl.dispatchEvent(new Event('input', { bubbles: true }));
              importedText = '';
              filledBody = true;
            }

            /*
             * 网页里的图片自动变成附件。
             *
             * 「抓过来」和「要不要」是两件事：先把图收进附件，让人看得见；
             * 要不要留由用户决定 —— 逐张点 ✕，或下面那个「全部移除」一键清掉。
             */
            let addedImgs = 0;
            const addedIds = [];
            if (Array.isArray(r.files) && r.files.length) {
              const have = new Set(uploaded.map((f) => f.id));
              const add = r.files.filter((f) => f && f.id && !have.has(f.id));
              if (add.length) {
                uploaded = [...uploaded, ...add];
                renderFiles();
                addedImgs = add.length;
                add.forEach((f) => addedIds.push(f.id));
              }
            }
            // 记下这批自动导入的图片，供「全部移除」一键撤回
            lastImportedImageIds = addedIds;

            /*
             * 把正文里的 @@IMGN@@ 还原成「图文分段」。
             *
             * 抓取时每张图被换成 @@IMG1@@、@@IMG2@@…（与下载后的 srcIndex 对齐），
             * 这里按占位符切分：
             *   文字段 → 一个 block（纯文字）
             *   占位符 → 一个 block（只含那张图）
             * 详情页按 blocks 顺序渲染，图片就落回原文里的位置。
             *
             * 同时把占位符从正文框里剥掉 —— 正文框留给用户编辑纯文字，
             * 不能让他看到 @@IMG1@@ 这种内部标记。
             */
            const parseImageBlocks = (rawText, files) => {
              const byIndex = new Map();
              (files || []).forEach((f) => {
                if (f && f.srcIndex) byIndex.set(Number(f.srcIndex), f);
              });
              const parts = String(rawText || '').split(/@@IMG(\d+)@@/g);
              const out = [];
              let plain = '';
              for (let i = 0; i < parts.length; i += 1) {
                if (i % 2 === 0) {
                  const t = String(parts[i] || '').trim();
                  if (t) {
                    out.push({ text: t, files: [] });
                    plain += (plain ? '\n\n' : '') + t;
                  }
                } else {
                  const n = Number(parts[i]);
                  const f = byIndex.get(n);
                  if (f) out.push({ text: '', files: [f] });
                }
              }
              return { blocks: out, plain };
            };

            const parsed = parseImageBlocks(r.text || '', r.files || []);
            if (parsed.blocks.length) {
              const bodyEl2 = $('#pub-text');
              // 正文框只放纯文字（占位符已剥离）
              if (bodyEl2) {
                bodyEl2.value = parsed.plain;
                bodyEl2.dispatchEvent(new Event('input', { bubbles: true }));
              }
              // 图文分段写进 blocks，交给详情页按原顺序渲染
              blocks.length = 0;
              parsed.blocks.forEach((b) => blocks.push(b));
              if (typeof renderBlocks === 'function') renderBlocks();
              const imgBlocks = parsed.blocks.filter((b) => (b.files || []).length).length;
              if (imgBlocks) {
                setTimeout(() => {
                  ui.toast(`已按原文位置插入 ${imgBlocks} 张图片`, 'ok');
                }, 300);
              }
            }

            // 顺手把「相关链接」也填上（用户没填的话）
            const linkEl = $('#pub-link');
            if (linkEl && !linkEl.value.trim()) {
              linkEl.value = r.url || url;
              linkEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            /*
             * 结果要让人一眼看清「抓到了什么、动过什么」：
             *   · 图片：自动加进附件，不想要的点 ✕ 就能删（用户自己决定留不留）
             *   · 联系方式：后端已自动屏蔽，这里必须说明屏蔽了几处，
             *     不能悄悄改原文
             */
            const imgTip = addedImgs
              ? `，并导入 ${addedImgs} 张图片（不想要的点 ✕，或 `
                + '<a href="javascript:;" id="pub-url-drop-imgs" style="color:var(--brand,#0b74ff)">全部移除</a>）'
              : '';
            const maskTip = r.contactMasked
              ? `；已自动屏蔽 ${r.contactMasked} 处联系方式`
              : '';
            // 这里带「全部移除」链接，所以用 innerHTML 而不是 textContent
            if (tip) {
              tip.innerHTML =
                (filledBody
                  ? `✅ 已抓取 ${r.chars} 字${imgTip}${maskTip}`
                  : `✅ 已解析 ${r.chars} 字${imgTip}${maskTip}，正文已有内容未被覆盖`);
              tip.style.color = '#0e8f5f';
              tip.querySelector('#pub-url-drop-imgs')?.addEventListener('click', () => {
                const ids = new Set(lastImportedImageIds);
                if (!ids.size) return;
                uploaded = uploaded.filter((f) => !ids.has(f.id));
                ids.forEach((id) => removedFileIds.add(id));
                lastImportedImageIds = [];
                renderFiles();
                ui.toast(`已移除 ${ids.size} 张导入的图片`, 'ok');
                tip.innerHTML = `✅ 已抓取 ${r.chars} 字${maskTip}`;
              });
            }
            // 在结果卡片里也列出屏蔽详情，方便用户核对
            if (box && r.contactMasked) {
              const kinds = (r.contactKinds || []).join('、');
              box.insertAdjacentHTML(
                'beforeend',
                `<div class="tiny dim mt6">🔒 正文中的${kinds ? kinds + '等' : ''}联系方式已替换为「【联系方式已隐藏】」，共 ${r.contactMasked} 处；需要展示可自行补充。</div>`,
              );
            }
            if (box) {
              /*
               * 结果卡片直接把原文正文呈现出来 —— 不折叠、不截断。
               *
               * 发布前最需要判断的就是「抓到的到底是不是我要的内容、有没有抓全」，
               * 只给 400 字摘要再让人点「展开」，等于还是要去原文对照一遍。
               * 这里按原文顺序完整渲染，保留段落换行；限高可滚动，
               * 既不撑爆页面，又能直接读。
               */
              const previewUrl = ui.safeUrl ? ui.safeUrl(r.url || url) : (r.url || url);
              const bodyText = r.text || '';
              const needScroll = bodyText.length > 1200;
              box.innerHTML = `<div class="url-import-result">
                <div class="uir-head">
                  📄 ${ui.esc(r.title || '已导入')}
                  ${previewUrl ? `<a href="${ui.esc(previewUrl)}" target="_blank" rel="noopener noreferrer nofollow"
                    style="font-weight:400;font-size:12px;margin-left:8px;color:var(--brand,#0b74ff)">查看原网页 ›</a>` : ''}
                </div>
                <div class="uir-full-text" id="uir-full" style="
                  display:block;
                  -webkit-line-clamp:unset;
                  -webkit-box-orient:initial;
                  margin-top:8px;
                  white-space:pre-wrap;
                  word-break:break-word;
                  font-size:13.5px;
                  line-height:1.75;
                  color:var(--ink-2,#374151);
                  max-height:${needScroll ? 420 : 99999}px;
                  overflow-y:${needScroll ? 'auto' : 'visible'};
                  padding:10px 12px;
                  background:var(--bg-soft,#f8fafc);
                  border:1px solid var(--line,#e5e9f0);
                  border-radius:10px;
                ">${ui.esc(bodyText)}</div>
                ${needScroll ? '<div class="tiny dim mt6" style="text-align:right">正文较长，可在此区域内滚动阅读</div>' : ''}
                <div class="uir-foot">共 ${r.chars} 字${r.rawChars && r.rawChars > r.chars ? `（已滤掉 ${r.rawChars - r.chars} 字广告/联系方式）` : ''}${addedImgs ? ` · ${addedImgs} 张图片已加入附件` : ''} · 来自 ${ui.esc(r.host || '')}</div>
              </div>`;
            }
            ui.toast('链接已解析', 'ok');
          } catch (err) {
            say(err.message || '抓取失败', '#c0392b');
          } finally {
            clearInterval(tick);
            urlBtn.disabled = false;
            urlBtn.textContent = '导入';
          }
        });
      }

      /* ---------------- 联系人智能识别 ---------------- */
      const contactAiBtn = $('#pub-contact-ai');
      if (contactAiBtn) {
        const tip = $('#pub-contact-ai-tip');
        const say = (msg, color) => {
          if (!tip) return;
          tip.textContent = msg || '';
          tip.style.color = color || '';
        };

        contactAiBtn.addEventListener('click', async () => {
          const src = ($('#pub-contact-src')?.value || '').trim();
          if (!src) { say('请先粘贴一段文字', '#c0392b'); return; }

          contactAiBtn.disabled = true;
          contactAiBtn.textContent = '识别中…';
          say('正在识别…');
          try {
            const r = await service.aiContact(src);
            if (!r || !r.ok) {
              say(r?.note || '没识别到联系信息', '#c0392b');
              return;
            }
            /*
             * 点「识别并填入」就是要覆盖。
             *
             * 之前是「只在空字段填」，但联系人/电话两边默认预填了
             * 昵称和手机号，于是识别永远不生效 —— 用户看到的就是「识别不到姓名」。
             * 这里是显式点击，覆盖才符合预期。
             */
            const setVal = (sel, val) => {
              if (!val) return '';
              const el = $(sel);
              if (!el) return '';
              const before = el.value.trim();
              if (before === val) return '';
              el.value = val;
              return before ? 'update' : 'fill';
            };
            let filled = 0;
            let updated = 0;
            for (const [sel, val] of [
              ['#pub-contact-name', r.name],
              ['#pub-phone', r.phone],
              ['#pub-wechat', r.wechat],
              ['#pub-company', r.company],
            ]) {
              const how = setVal(sel, val);
              if (how === 'fill') filled++;
              else if (how === 'update') updated++;
            }

            const parts = [];
            if (r.name) parts.push(`联系人 ${r.name}`);
            if (r.phone) parts.push(`电话 ${r.phone}`);
            if (r.wechat) parts.push(`微信 ${r.wechat}`);
            if (r.company) parts.push(`企业 ${r.company}`);

            if (parts.length) {
              const verb = updated ? '已更新' : '已填入';
              say(`✅ ${verb}：${parts.join(' · ')}`, '#0e8f5f');
              ui.toast(updated ? '已覆盖原内容' : '已自动填入联系信息', 'ok');
            } else {
              say('没识别到联系信息，换个格式再试', '#c0392b');
            }
          } catch (err) {
            say(err.message || '识别失败', '#c0392b');
          } finally {
            contactAiBtn.disabled = false;
            contactAiBtn.textContent = '🤖 识别并填入';
          }
        });

        /* 从通讯录选择：手机通讯录（支持的浏览器）+ 平台通讯录（兜底） */
        $('#pub-contact-book')?.addEventListener('click', async () => {
          const fill = (name, phone, company) => {
            if (name) $('#pub-contact-name').value = name;
            if (phone) $('#pub-phone').value = phone;
            if (company) $('#pub-company').value = company;
          };

          // 1) 手机通讯录（Chrome Android 的 Contact Picker API）
          if (navigator.contacts && navigator.contacts.select) {
            try {
              const picked = await navigator.contacts.select(['name', 'tel'], { multiple: false });
              const c = picked && picked[0];
              if (c) {
                const name = (c.name || [])[0] || '';
                const phone = (c.tel || [])[0] || '';
                fill(name, phone);
                ui.toast('已从手机通讯录填入', 'ok');
                // 顺手存进平台通讯录
                try {
                  await api.post('/api/contacts/import', { source: 'phone', contacts: [{ name, phone }] });
                } catch {
                  /* ignore */
                }
                return;
              }
            } catch {
              /* 用户取消或权限拒绝 → 走平台通讯录 */
            }
          }

          // 2) 平台通讯录（服务端 /api/contacts）
          let items = [];
          try {
            const r = await api.get('/api/contacts?size=200');
            items = (r && r.items) || [];
          } catch {
            items = [];
          }
          if (!items.length) {
            ui.toast('通讯录还是空的：可以先粘贴文字识别，或在「通讯录」页导入', 'err');
            return;
          }

          // 简易选择弹层（带搜索）
          const mask = document.createElement('div');
          mask.className = 'cbook-mask';
          mask.innerHTML = `<div class="cbook-sheet">
            <div class="cbook-head">
              <div class="strong">📇 从通讯录选择</div>
              <button class="cbook-x" type="button" aria-label="关闭">✕</button>
            </div>
            <input class="input cbook-q" placeholder="搜索姓名 / 电话 / 公司">
            <div class="cbook-list"></div>
          </div>`;
          document.body.appendChild(mask);

          const listEl = mask.querySelector('.cbook-list');
          const paint = (kw) => {
            const q = String(kw || '').trim().toLowerCase();
            const rows = items.filter(
              (c) =>
                !q ||
                String(c.name || '').toLowerCase().includes(q) ||
                String(c.phone || '').includes(q) ||
                String(c.company || '').toLowerCase().includes(q),
            );
            listEl.innerHTML = rows.length
              ? rows
                  .slice(0, 100)
                  .map(
                    (c, i) => `<button class="cbook-item" type="button" data-i="${i}">
                      <span class="cbook-name">${ui.esc(c.name || c.phone || '未命名')}</span>
                      <span class="cbook-sub">${ui.esc([c.phone, c.wechat ? '微信 ' + c.wechat : '', c.company].filter(Boolean).join(' · '))}</span>
                    </button>`,
                  )
                  .join('')
              : '<div class="tiny dim" style="padding:14px;text-align:center">没有匹配的联系人</div>';
            listEl.querySelectorAll('[data-i]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const c = rows[Number(btn.dataset.i)];
                fill(c.name, c.phone, c.company);
                mask.remove();
                ui.toast('已填入联系方式', 'ok');
              });
            });
          };
          paint('');
          mask.querySelector('.cbook-q').addEventListener('input', (e) => paint(e.target.value));
          mask.querySelector('.cbook-x').addEventListener('click', () => mask.remove());
          mask.addEventListener('click', (e) => {
            if (e.target === mask) mask.remove();
          });
        });

        /* 名片 / 截图识别：选图 → 视觉模型抽字段 → 覆盖填入 */
        const photoBtn = $('#pub-contact-photo');
        const photoInput = $('#pub-contact-photo-input');
        if (photoBtn && photoInput) {
          photoBtn.addEventListener('click', () => {
            if (contactAiBtn.disabled) return;
            photoInput.value = '';
            photoInput.click();
          });

          /* 一张名片图：识别 → 覆盖填入四个字段 */
          const recognizeCard = async (file) => {
            if (!file) return;
            photoBtn.disabled = true;
            photoBtn.textContent = '识别中…';
            say('正在识别名片…');
            try {
              const dataUrl = await ui.readImageAsDataUrl(file);
              const r = await service.aiContactImage([dataUrl]);
              if (!r || !r.ok) {
                say(r?.note || '没识别到联系信息', '#c0392b');
                return;
              }
              let n = 0;
              for (const [sel, val] of [
                ['#pub-contact-name', r.name],
                ['#pub-phone', r.phone],
                ['#pub-wechat', r.wechat],
                ['#pub-company', r.company],
              ]) {
                if (!val) continue;
                const el = $(sel);
                if (!el) continue;
                el.value = val;
                n += 1;
              }
              const bits = [];
              if (r.name) bits.push(`联系人 ${r.name}`);
              if (r.phone) bits.push(`电话 ${r.phone}`);
              if (r.wechat) bits.push(`微信 ${r.wechat}`);
              if (r.company) bits.push(`企业 ${r.company}`);
              if (r.title) bits.push(r.title);
              say(n ? `✅ 已识别：${bits.join(' · ')}` : '名片上没读到可用字段', n ? '#0e8f5f' : '#c0392b');
              if (n) ui.toast('已从名片填入联系信息', 'ok');
            } catch (err) {
              say(err.message || '识别失败', '#c0392b');
            } finally {
              photoBtn.disabled = false;
              photoBtn.textContent = '📷 名片 / 截图';
            }
          };

          photoInput.addEventListener('change', () => {
            const f = photoInput.files && photoInput.files[0];
            if (f) recognizeCard(f);
          });

          // 名片图也能直接拖进来，或在输入框里 Ctrl+V 粘贴
          ui.bindImageDrop(photoBtn.closest('.contact-ai'), recognizeCard);
        }
      }

      /* ---------------- 内容段落 ---------------- */
      const blocks = [];
      const blocksHost = $('#pub-blocks');

      const blockFileHtml = (f, bi, fi) => {
        const rm = `<i class="pub-file-x" data-brm="${bi}:${fi}">×</i>`;
        if (f.kind === 'image') {
          return `<div class="pub-file-thumb">
            <img src="${ui.esc(ui.safeUrl(f.url))}" alt="">
            ${rm}
          </div>`;
        }
        return `<span class="pub-file-chip">📎 ${ui.esc(f.name || '附件')}${rm}</span>`;
      };

      const renderBlocks = () => {
        if (!blocksHost) return;
        blocksHost.innerHTML = blocks
          .map(
            (b, i) => `<div class="pub-block" data-bi="${i}" data-bdrop="${i}">
              <div class="row between mb6">
                <span class="tiny dim">段落 ${i + 1}</span>
                <button class="btn btn-sm" data-bdel="${i}" type="button" style="color:var(--danger)">删除段落</button>
              </div>
              <textarea class="input" data-btext="${i}" rows="3" maxlength="4000" placeholder="这一段的文字说明">${ui.esc(b.text || '')}</textarea>
              <div class="pub-drop mt6" data-bdropzone="${i}">
                <div class="pub-drop-hint">📎 把文件拖到这里，或点下面按钮选择</div>
                <div class="row gap8 mt6" style="align-items:center;justify-content:center">
                  <button class="btn btn-sm btn-outline" data-bpick="${i}" type="button">选择文件</button>
                  <span class="tiny dim" data-bstatus="${i}">${b.files.length ? b.files.length + ' 个文件' : '未添加文件'}</span>
                </div>
              </div>
              <div class="row wrap gap8 mt6" data-bfiles="${i}">
                ${b.files.map((f, fi) => blockFileHtml(f, i, fi)).join('')}
              </div>
              <input type="file" multiple data-bfile="${i}" style="display:none">
            </div>`
          )
          .join('');
      };

      const addBlock = () => {
        if (blocks.length >= 10) return ui.toast('最多添加 10 个段落', 'err');
        blocks.push({ text: '', files: [] });
        renderBlocks();
      };

      $('#pub-block-add')?.addEventListener('click', addBlock);

      blocksHost?.addEventListener('input', (e) => {
        const i = e.target.dataset && e.target.dataset.btext;
        if (i !== undefined) blocks[Number(i)].text = e.target.value;
      });

      blocksHost?.addEventListener('click', async (e) => {
        const del = e.target.closest('[data-bdel]');
        if (del) {
          blocks.splice(Number(del.dataset.bdel), 1);
          return renderBlocks();
        }
        const rm = e.target.closest('[data-brm]');
        if (rm) {
          const [bi, fi] = rm.dataset.brm.split(':').map(Number);
          blocks[bi].files.splice(fi, 1);
          return renderBlocks();
        }
        const pick = e.target.closest('[data-bpick]');
        if (pick) {
          const input = blocksHost.querySelector(`[data-bfile="${pick.dataset.bpick}"]`);
          input?.click();
          return;
        }
      });

      /** 往某个段落添加一批文件 */
      const addFilesToBlock = async (i, fileList) => {
        const list = [...(fileList || [])];
        if (!list.length) return;
        const st = blocksHost.querySelector(`[data-bstatus="${i}"]`);
        if (st) st.textContent = `上传中 0/${list.length}…`;
        let ok = 0;
        for (const f of list.slice(0, 20 - blocks[i].files.length)) {
          try {
            const res = await api.uploadFile(f);
            const rec = (res.files && res.files[0]) || res.file;
            if (rec) {
              blocks[i].files.push(rec);
              ok++;
            }
          } catch (err) {
            ui.toast(`${f.name} 上传失败`, 'err');
          }
          if (st) st.textContent = `上传中 ${ok}/${list.length}…`;
        }
        renderBlocks();
        if (ok) ui.toast(`已添加 ${ok} 个文件`, 'ok');
      };

      blocksHost?.addEventListener('change', async (e) => {
        const idx = e.target.dataset && e.target.dataset.bfile;
        if (idx === undefined) return;
        await addFilesToBlock(Number(idx), e.target.files);
      });

      /* 拖拽文件到段落 */
      blocksHost?.addEventListener('dragover', (e) => {
        const zone = e.target.closest('[data-bdropzone]');
        if (!zone) return;
        e.preventDefault();
        zone.classList.add('dragging');
      });
      blocksHost?.addEventListener('dragleave', (e) => {
        const zone = e.target.closest('[data-bdropzone]');
        if (zone) zone.classList.remove('dragging');
      });
      blocksHost?.addEventListener('drop', async (e) => {
        const zone = e.target.closest('[data-bdropzone]');
        if (!zone) return;
        e.preventDefault();
        zone.classList.remove('dragging');
        const bi = Number(zone.dataset.bdropzone);
        if (Number.isNaN(bi)) return;
        const dt = e.dataTransfer;
        if (!dt || !dt.files || !dt.files.length) return;
        await addFilesToBlock(bi, dt.files);
      });

      /* ---------------- 位置 ---------------- */
      let pubGeo = { lat: 0, lng: 0 };
      const useLocEl = $('#pub-use-loc');
      const locBody = $('#pub-loc-body');
      useLocEl?.addEventListener('change', () => locBody.classList.toggle('hide', !useLocEl.checked));

      if (editing?.location?.lat) pubGeo = { lat: editing.location.lat, lng: editing.location.lng };

      /*
       * 地图预览用 OpenStreetMap 的 embed 页面：
       * 不用加载任何第三方 JS 库，一个 iframe 就行，
       * 也不需要 Key（高德/百度都要企业 Key）。
       */
      const renderLocMap = () => {
        const box = $('#pub-loc-map');
        if (!box) return;
        if (!pubGeo.lat || !pubGeo.lng) {
          box.classList.add('hide');
          box.innerHTML = '';
          return;
        }
        /*
         * 地图走自己的服务端代理（/api/geo/staticmap）：
         *   · 服务端用高德静态地图出图，国内加载快、中文地名准
         *   · 高德 Key 不下发到前端，避免被刷额度
         * 标记由高德自己画（markers 参数），前端不用算像素位置。
         */
        const tile = `/api/geo/staticmap?lat=${pubGeo.lat}&lng=${pubGeo.lng}&zoom=15`;
        box.classList.remove('hide');
        /*
         * 地图瓦片用的是 OpenStreetMap，国内网络可能打不开。
         * 所以图片加载失败就把地图区块整个隐藏，只留坐标 + 高德链接 ——
         * 宁可少一张图，也不要给用户看一块碎图。
         * 「在地图上看」优先走高德 uri.amap.com，国内打开快且不需要 Key。
         */
        const amapUrl = `https://uri.amap.com/marker?position=${pubGeo.lng},${pubGeo.lat}&name=${encodeURIComponent('位置')}&coordinate=gaode&callnative=1`;
        box.innerHTML = `<div class="loc-map-box">
            <img src="${tile}" alt="位置地图">
            <span class="loc-map-attr">© 高德地图</span>
          </div>
          <div class="tiny dim mt4">坐标 ${pubGeo.lat.toFixed(5)}, ${pubGeo.lng.toFixed(5)} ·
            <a href="${amapUrl}" target="_blank" rel="noopener">在高德地图查看</a>
          </div>`;

        /*
         * 瓦片加载失败的兜底。
         * 不能用行内 onerror —— 站点有 CSP，行内事件处理器会被拦掉，
         * 结果是图片裂了但区块还占着位置。这里用 addEventListener 绑定，
         * 同时处理「已经失败过」的情况（naturalWidth 为 0）。
         */
        const mapImg = box.querySelector('.loc-map-box img');
        const hideMap = () => {
          const mb = box.querySelector('.loc-map-box');
          if (mb) mb.remove();
        };
        if (mapImg) {
          /*
           * 只在真报错时撤掉地图。
           *
           * 之前还加了「N 秒没加载出来就撤」的超时，结果是超时和图片加载在赛跑：
           * 服务端代理要先去高德取图再回传，慢的时候 6~7 秒，
           * 超时先到就把已经快加载完的地图删了 —— 用户看到的是「没有地图」。
           * 现在改成只在 error 时兜底，慢就慢点，别误杀。
           */
          mapImg.addEventListener('error', hideMap, { once: true });
        }
      };

      const setGeoStatus = (text) => {
        const st = $('#pub-loc-status');
        if (st) st.textContent = text || '';
      };

      if (pubGeo.lat) {
        setGeoStatus(`已记录坐标 ${pubGeo.lat.toFixed(4)}, ${pubGeo.lng.toFixed(4)}`);
        renderLocMap();
      }

      /* 地址 → 坐标 */
      const locSearchBtn = $('#pub-loc-search');
      locSearchBtn?.addEventListener('click', async () => {
        const addrEl = $('#pub-address');
        const q = (addrEl?.value || '').trim();
        if (!q) {
          ui.toast('请先填写地址', 'err');
          return;
        }
        locSearchBtn.disabled = true;
        locSearchBtn.textContent = '定位中…';
        setGeoStatus('正在解析地址…');
        try {
          const r = await service.geocode(q);
          const items = (r && r.items) || [];
          if (!items.length) {
            setGeoStatus('没找到这个地址，换个写法试试（如只写到区县）');
            ui.toast('没找到这个地址', 'err');
            return;
          }

          const apply = (it) => {
            pubGeo = { lat: it.lat, lng: it.lng };
            if (addrEl) addrEl.value = it.name;
            setGeoStatus(`✅ 已定位：${it.name.slice(0, 30)}`);
            renderLocMap();
            ui.toast('已定位到该地址', 'ok');
          };

          if (items.length === 1) {
            apply(items[0]);
            return;
          }

          // 多个候选：让用户选
          ui.openSheet({
            title: '选择准确地址',
            content: `<div class="loc-pick">
              ${items
                .map(
                  (it, i) => `<button type="button" class="loc-pick-item" data-i="${i}">
                    <div class="strong">${ui.esc(it.name.slice(0, 60))}</div>
                    <div class="tiny dim mt2">${it.lat.toFixed(5)}, ${it.lng.toFixed(5)}${
                      it.fallbackFrom ? ` · 按「${ui.esc(it.query || '')}」匹配` : ''
                    }</div>
                  </button>`,
                )
                .join('')}
            </div>`,
            onMount(sheetEl, close) {
              sheetEl.querySelectorAll('.loc-pick-item').forEach((b) => {
                b.addEventListener('click', () => {
                  const it = items[Number(b.dataset.i)];
                  close();
                  if (it) apply(it);
                });
              });
            },
          });
        } catch (err) {
          setGeoStatus(err.message || '地址解析失败');
          ui.toast(err.message || '地址解析失败', 'err');
        } finally {
          locSearchBtn.disabled = false;
          locSearchBtn.textContent = '🔍 定位';
        }
      });

      $('#pub-loc-get')?.addEventListener('click', () => {
        const st = $('#pub-loc-status');
        if (!navigator.geolocation) {
          if (st) st.textContent = '当前浏览器不支持定位，请手动填写地址';
          return;
        }
        if (st) st.textContent = '定位中…';
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            pubGeo = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            if (st) st.textContent = `已定位 ${pubGeo.lat.toFixed(4)}, ${pubGeo.lng.toFixed(4)}`;
            renderLocMap();
            ui.toast('已获取当前位置', 'ok');
            // 反查地址，省得用户自己写
            try {
              const r = await service.reverseGeocode(pubGeo.lat, pubGeo.lng);
              const addrEl = $('#pub-address');
              if (r && r.address && addrEl && !addrEl.value.trim()) {
                addrEl.value = r.address;
                if (st) st.textContent = `已定位并填好地址`;
              }
            } catch {
              /* 反查失败不影响坐标 */
            }
          },
          (err) => {
            if (st) st.textContent = err.code === 1 ? '定位被拒绝，请手动填写地址' : '定位失败，请手动填写地址';
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      });

      /*
       * 发布成功后问一句「要不要生成短视频」。
       * 用户诉求：项目发布后可选 20 / 40 / 60 / 90 秒，并且配语音。
       * 生成在后台做（十几到几十秒），所以这里给出明确进度提示。
       */
      const askShortVideo = (listing) =>
        new Promise((resolve) => {
          if (!listing || !listing.id) return resolve(false);
          let seconds = 20;
          let voice = true;
          let voiceGender = 'auto';
          let scene = '';
          const mask = document.createElement('div');
          mask.className = 'cbook-mask';
          mask.innerHTML = `<div class="cbook-sheet">
            <div class="cbook-head">
              <div>
                <div class="strong">🎬 要不要生成短视频？</div>
                <div class="tiny dim">自动带项目标题和背景图，可配旁白朗读</div>
              </div>
              <button class="cbook-x" type="button" aria-label="关闭">✕</button>
            </div>
            <div style="display:flex;gap:8px;margin:12px 0 6px">
              ${[20, 40, 60, 90]
                .map(
                  (s) =>
                    `<button class="btn btn-sm ${s === seconds ? 'btn-primary' : ''}" type="button" data-sec="${s}" style="flex:1">${s} 秒</button>`,
                )
                .join('')}
            </div>
            <label class="cbook-label" style="display:flex;align-items:center;gap:8px;margin-top:10px">
              <input type="checkbox" id="sv-voice" ${voice ? 'checked' : ''}>
              <span>配旁白（自动朗读标题与城市行业）</span>
            </label>
            <div class="row gap8 mt8" id="sv-gender-row">
              ${[
                ['auto', '🎙 自动'],
                ['female', '👩 女声'],
                ['male', '👨 男声'],
              ]
                .map(
                  ([v, label]) =>
                    `<button class="btn btn-sm ${v === voiceGender ? 'btn-primary' : ''}" type="button" data-gender="${v}" style="flex:1">${label}</button>`,
                )
                .join('')}
            </div>
            <div class="mt8">
              <div class="cbook-label" style="margin-bottom:4px">AI 人像场景 <span class="tiny dim">（设置 AI 人像后生效）</span></div>
              <select id="sv-scene" class="input" style="width:100%;height:36px;font-size:13px;padding:0 8px">
                <option value="">使用短视频设置里的默认场景</option>
                <option value="subway">地铁</option>
                <option value="office">办公室</option>
                <option value="park">公园</option>
                <option value="airport">飞机场</option>
                <option value="street">街上</option>
                <option value="cafe">咖啡厅</option>
                <option value="meeting">会议室</option>
                <option value="mall">商场</option>
                <option value="train">高铁</option>
                <option value="study">书房</option>
              </select>
            </div>
            <div class="tiny dim mt6">生成期间大约需要 10~40 秒，可以先去忙别的，完成后会在短视频列表里</div>
            <div class="row gap8 mt12">
              <button class="btn btn-primary grow" id="sv-go" type="button">生成短视频</button>
              <button class="btn grow" id="sv-skip" type="button">不用了</button>
            </div>
          </div>`;
          document.body.appendChild(mask);
          const close = (v) => {
            mask.remove();
            resolve(v);
          };
          mask.querySelector('.cbook-x').addEventListener('click', () => close(false));
          mask.querySelector('#sv-skip').addEventListener('click', () => close(false));
          mask.addEventListener('click', (e) => {
            if (e.target === mask) close(false);
          });
          mask.querySelectorAll('[data-sec]').forEach((b) => {
            b.addEventListener('click', () => {
              seconds = Number(b.getAttribute('data-sec')) || 20;
              mask.querySelectorAll('[data-sec]').forEach((x) => x.classList.toggle('btn-primary', x === b));
            });
          });
          mask.querySelectorAll('[data-gender]').forEach((b) => {
            b.addEventListener('click', () => {
              voiceGender = b.getAttribute('data-gender') || 'auto';
              mask.querySelectorAll('[data-gender]').forEach((x) => x.classList.toggle('btn-primary', x === b));
            });
          });
          mask.querySelector('#sv-go').addEventListener('click', async () => {
            voice = Boolean(mask.querySelector('#sv-voice')?.checked);
            scene = String(mask.querySelector('#sv-scene')?.value || '');
            close(true);
            ui.showLoading(`正在生成 ${seconds} 秒短视频…`);
            try {
              const r = await service.makeShort(listing.id, { seconds, voice, voiceGender, scene });
              ui.hideLoading();
              ui.toast(
                r && r.voiceApplied ? '短视频已生成（含旁白）' : '短视频已生成（无旁白）',
                'ok',
              );
              ctx.nav('#/shorts');
            } catch (err) {
              ui.hideLoading();
              ui.toast(err.message || '生成失败', 'err');
            }
          });
        });

      /* ---------------- 提交 ---------------- */
      const submit = async (publishNow) => {
        if (busy) return;
        const text = $('#pub-text').value.trim();
        if (!text && !uploaded.length) return ui.toast('请先输入文字内容或导入文件', 'err');

        /* 活动：开始时间必填（服务端也会校验，这里先拦住，少一次往返） */
        if (category === 'event') {
          const startEl = $('#f-startAt');
          if (!startEl || !String(startEl.value || '').trim()) {
            startEl?.focus();
            return ui.toast('请填写活动开始时间', 'err');
          }
        }

        const title = $('#pub-title')?.value?.trim() || aiResult?.titles?.title || text.split('\n')[0].slice(0, 60);
        const subtitle = $('#pub-subtitle')?.value?.trim() || aiResult?.titles?.subtitle || '';

        busy = true;
        const publishBtn = $('#pub-submit');
        const draftBtn = $('#pub-draft');
        if (publishBtn) publishBtn.textContent = '提交中…';
        if (draftBtn) draftBtn.disabled = true;

        let catFields = {};
        try {
          catFields = collectCategoryFields();
        } catch (err) {
          console.error('[publish] 收集分类字段失败:', err);
          busy = false;
          if (publishBtn) publishBtn.textContent = '立即发布';
          if (draftBtn) draftBtn.disabled = false;
          return ui.toast('表单读取失败：' + (err.message || err), 'err');
        }

        const fields = {
          category,
          text,
          title,
          subtitle,
          link: ($('#pub-link')?.value || '').trim(),
          type: $('#pub-type')?.value || '',
          durationDays,
          fileIds: uploaded.map((f) => f.id),
          coverId: coverId || '',
          contactName: $('#pub-contact-name')?.value || '',
          phone: $('#pub-phone')?.value || '',
          wechat: $('#pub-wechat')?.value || '',
          company: $('#pub-company')?.value || '',
          aiAutoReply: $('#pub-ai-reply')?.checked ? '1' : '0',
          // 文件保密：密码为空表示沿用原密码（编辑时）
          fileSecret: {
            enabled: Boolean($('#pub-secret-enabled')?.checked),
            password: $('#pub-secret-pwd')?.value || '',
            ttlHours: Number($('#pub-secret-ttl')?.value) || 6,
          },
          publish: publishNow ? '1' : '0',
          blocks: JSON.stringify(
            blocks
              .map((b) => ({ text: (b.text || '').trim(), files: b.files.map((f) => f.id) }))
              .filter((b) => b.text || b.files.length)
          ),
          location: $('#pub-use-loc')?.checked
            ? JSON.stringify({
                public: Boolean($('#pub-loc-public')?.checked),
                lat: pubGeo.lat || 0,
                lng: pubGeo.lng || 0,
                address: ($('#pub-address')?.value || '').trim(),
              })
            : '',
          ...catFields,
        };

        try {
          const fd = api.form(fields);
          if (editing) {
            await service.updateListing(editing.id, { ...fields });
            if (publishNow && editing.status !== 'published') await service.publishListing(editing.id, durationDays);
            ui.toast('已保存', 'ok');
            ctx.nav(`#/detail/${editing.id}`);
          } else {
            const res = await service.createListing(fd);
            // 没有上传图片时，自动生成一张项目配图并设为封面
            if (!uploaded.some((f) => f.kind === 'image')) {
              try {
                ui.showLoading('正在生成项目配图…');
                await applyAutoCover(res.listing.id, res.listing);
                ui.hideLoading();
              } catch (err) {
                ui.hideLoading();
                console.warn('[publish] 自动配图失败:', err.message);
              }
            }
            ui.toast(publishNow ? '发布成功！' : '已存为草稿', 'ok');
            if (publishNow) await askShortVideo(res.listing);
            ctx.nav(`#/detail/${res.listing.id}`);
          }
        } catch (err) {
          ui.toast(err.message, 'err');
        } finally {
          busy = false;
          if (publishBtn) publishBtn.textContent = '立即发布';
          if (draftBtn) draftBtn.disabled = false;
        }
      };

      $('#pub-submit').addEventListener('click', () => submit(true));
      $('#pub-draft').addEventListener('click', () => submit(false));

      /* ---------------- 批量导入链接 ---------------- */
      mountPublishBatch({
        root,
        kind: 'listing',
        category,
        userId: ctx.state.user?.id || '',
        getExtraFields: () => collectCategoryFields(),
        getDurationDays: () => durationDays,
      });

      /* ---------------- 编辑态回填 ---------------- */
      renderFiles();
      if (editing) {
        showSteps();
        renderCatFields();
        if (aiResult) renderAiResult(aiResult);
        const chip = root.querySelector(`#pub-duration-chips [data-days="${durationDays}"]`);
        if (chip) {
          root.querySelectorAll('#pub-duration-chips .chip').forEach((el) => el.classList.toggle('active', el === chip));
        }
      }
    },
  };
}
