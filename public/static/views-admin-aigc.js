/**
 * 小鱼来了 — 后台：AIGC 标识与生成台账（只读）
 *
 * 依据《人工智能生成合成内容标识办法》《网络安全技术 人工智能生成合成内容标识方法》：
 *   · 视频/音频生成内容写入隐式标识（元数据），每条内容分配唯一编号；
 *   · 文本类输出不涉及隐式标识，但留存生成日志；
 *   · 台账按天落盘 data/aigc-logs/aigc-ledger-YYYYMMDD.jsonl，留存 180 天。
 *
 * 入口：#/admin-aigc（管理后台首页卡片「AIGC 标识与生成台账」）
 */
import { service } from './api.js';
import * as ui from './ui.js';

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function fmtSize(n) {
  const v = Number(n) || 0;
  if (!v) return '—';
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1048576).toFixed(2)} MB`;
}

const MODALITY = { video: '视频', audio: '音频', text: '文本' };
const EVENT = {
  video_generated: '视频生成（MP4）',
  audio_synthesized: '语音合成（TTS）',
  text_generated: '文本生成（大模型）',
};

export async function renderAdminAigc(ctx) {
  if (!ctx.state.user?.isAdmin) {
    return {
      title: 'AIGC 标识与生成台账',
      showBack: true,
      content: '<div class="page"><div class="empty">只有管理员可以访问</div></div>',
    };
  }

  let res = null;
  let err = '';
  try {
    res = await service.adminAigcLogs({ limit: 100 });
  } catch (e) {
    err = e?.message || '加载失败';
  }
  const items = res?.items || [];
  const files = res?.files || [];
  const countBy = (m) => items.filter((x) => x.modality === m).length;
  const verified = items.filter((x) => x.metadataVerified?.verified).length;

  const metaBlock = (it) => {
    if (!it.metadata) {
      if (it.modality === 'text') {
        return `<div class="tiny dim" style="margin-top:8px">文本类输出不涉及隐式标识（依《标识办法》留存生成日志）：任务 <b>${ui.esc(it.task || 'chat')}</b> · 模型 <b>${ui.esc(it.model || '—')}</b> · 字符数 <b>${ui.esc(String(it.charCount ?? '—'))}</b> · SHA-256 <code>${ui.esc(it.sha256 || '—')}</code></div>`;
      }
      return '';
    }
    return `<pre style="white-space:pre-wrap;word-break:break-all;background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:8px;font-size:12px;line-height:1.65;font-family:Consolas,'Courier New',monospace;margin:10px 0 8px">${ui.esc(JSON.stringify(it.metadata, null, 2))}</pre>`;
  };

  const rowHtml = (it) => {
    const meta = it.metadata?.AIGC;
    return `<div class="card card-pad" style="margin-bottom:12px;border-left:4px solid ${it.modality === 'video' ? '#b45309' : it.modality === 'audio' ? '#0e7490' : '#475569'}">
      <div class="row between" style="gap:12px;flex-wrap:wrap;align-items:center">
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
          <span class="badge" style="background:#b45309;color:#fff">${ui.esc(MODALITY[it.modality] || it.modality || '—')}</span>
          <span class="badge">${ui.esc(EVENT[it.event] || it.event || '生成')}</span>
          <span class="strong" style="font-family:Consolas,monospace;font-size:13px">${ui.esc(it.contentId || '—')}</span>
          ${it.metadataVerified?.verified ? '<span class="badge" style="background:#047857;color:#fff">元数据 ffprobe 校验通过</span>' : ''}
        </div>
        <div class="tiny dim">${ui.esc(fmtTime(it.loggedAt))}</div>
      </div>
      <div class="tiny" style="margin-top:8px;line-height:1.9;color:#334155">
        ${it.fileName ? `文件：<b>${ui.esc(it.fileName)}</b> · ${fmtSize(it.size)} · ` : ''}
        ${it.sha256 ? `SHA-256：<code style="font-size:11px">${ui.esc(it.sha256)}</code>` : ''}
      </div>
      ${it.filePath ? `<div class="tiny dim" style="margin-top:4px;word-break:break-all">存放路径：${ui.esc(it.filePath)}${it.url ? ` · 访问地址 ${ui.esc(it.url)}` : ''}</div>` : ''}
      ${meta ? `<div class="tiny" style="margin-top:8px;color:#334155"><b>制作要素：</b>Label=${ui.esc(meta.Label)}（人工智能生成合成内容） · 服务提供者=${ui.esc(meta.ContentProducer)} · 内容编号=${ui.esc(meta.ProduceID)} · 传播平台=${ui.esc(meta.ContentPropagator)} · 传播编号=${ui.esc(meta.PropagateID)}</div>` : ''}
      ${metaBlock(it)}
      <div class="tiny dim" style="line-height:1.8"><b>显式标识：</b>${ui.esc(it.explicitLabel || '—')}${it.implicitLabelMethod ? ` ｜ <b>隐式标识：</b>${ui.esc(it.implicitLabelMethod)}` : ''}</div>
    </div>`;
  };

  const content = `<div class="page">
    <div class="card card-pad" style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#f8fafc">
      <div style="font-size:20px;font-weight:700">🛡 AIGC 标识与生成台账</div>
      <div class="tiny" style="margin-top:8px;line-height:1.8;color:#cbd5e1">
        依据《人工智能生成合成内容标识办法》《网络安全技术 人工智能生成合成内容标识方法》（GB 45438-2025）<br/>
        视频（MP4）与音频（WAV/MP3）写入 AIGC 隐式标识；文本类输出不涉及隐式标识，依法留存生成日志。
      </div>
      <div class="row" style="gap:10px;margin-top:14px;flex-wrap:wrap">
        <span class="badge" style="background:#f59e0b;color:#111">视频 ${countBy('video')}</span>
        <span class="badge" style="background:#06b6d4;color:#082f49">音频 ${countBy('audio')}</span>
        <span class="badge" style="background:#94a3b8;color:#0f172a">文本 ${countBy('text')}</span>
        <span class="badge" style="background:#10b981;color:#022c22">元数据校验通过 ${verified}</span>
      </div>
      <div class="tiny" style="margin-top:12px;color:#94a3b8;line-height:1.9">
        日志目录：<code>${ui.esc(res?.dir || 'data/aigc-logs')}</code> · 留存 ${ui.esc(String(res?.retentionDays ?? 180))} 天 ·
        当前读取 ${ui.esc(String(res?.total ?? items.length))} 条记录 / ${files.length} 个日志文件
      </div>
    </div>

    ${err ? `<div class="card card-pad" style="margin-top:12px;color:#b91c1c">加载失败：${ui.esc(err)}</div>` : ''}

    <div class="card card-pad" style="margin-top:12px">
      <div class="strong" style="font-size:14px">📁 后台日志存放记录</div>
      <div class="tiny dim" style="margin-top:6px;line-height:1.8">JSONL 只追加写入，按天分文件；每条包含内容编号、模态、制作要素、文件存储路径、大小、SHA-256 与显式标识说明。</div>
      <div style="margin-top:8px;font-family:Consolas,monospace;font-size:12px;line-height:1.9">
        ${files.length
          ? files.slice(0, 8).map((f) => `<div>${ui.esc(f.name)} <span class="dim">· ${fmtSize(f.size)} · ${ui.esc(fmtTime(f.mtime))}</span></div>`).join('')
          : '<div class="dim">暂无日志文件</div>'}
      </div>
    </div>

    <div style="margin-top:14px">
      ${items.length ? items.map(rowHtml).join('') : '<div class="empty">暂无 AIGC 生成记录</div>'}
    </div>
  </div>`;

  return { title: 'AIGC 标识与生成台账', showBack: true, content };
}

export default { renderAdminAigc };
