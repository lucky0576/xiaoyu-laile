/**
 * AIGC 隐式标识与生成台账
 *
 * 依据：
 *   《人工智能生成合成内容标识办法》
 *   《网络安全技术 人工智能生成合成内容标识方法》（GB 45438-2025）
 *
 * 做法：
 *   1. 每次生成合成内容分配唯一内容编号 ProduceID；
 *   2. 视频（MP4）在容器元数据写入 AIGC 字段（标准 JSON 结构）+ comment 副本；
 *      音频（WAV / MP3）在文件元数据写入同一 JSON（comment 等字段）；
 *      文本类不涉及隐式标识，仅记录生成台账；
 *   3. 台账按天追加写入 data/aigc-logs/aigc-ledger-YYYYMMDD.jsonl，留存 180 天；
 *      每条记录含内容编号、模态、文件、大小、SHA-256、制作要素、显式标识说明。
 *
 * 设计原则：元数据写入失败则抛出错误（不让未标识的生成内容继续进入业务），
 *          台账写入失败只告警（不影响主流程，但会留下 warn 日志）。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DATA_DIR } from '../config.js';

const execFileAsync = promisify(execFile);

export const AIGC_PRODUCER = '杭州硕鱼科技有限公司';
export const AIGC_PRODUCER_CODE = '91330108MAKRA7183D';
export const AIGC_PRODUCT = '小鱼来了';
export const AIGC_SITE = 'https://www.xiaoyulaile.icu';
export const AIGC_RETENTION_DAYS = 180;
export const AIGC_LEDGER_DIR = path.join(DATA_DIR, 'aigc-logs');

const PREFIX = { video: 'V', audio: 'A', text: 'T' };

function beijingDateKey(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
  return `${get('year')}${get('month')}${get('day')}`;
}

function beijingIsoDate(d = new Date()) {
  const k = beijingDateKey(d);
  return `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
}

/** 生成唯一内容编号：XYLL-AIGC-{V|A|T}-YYYYMMDD-XXXXXXXX */
export function newContentId(modality = 'video') {
  const prefix = PREFIX[modality] || 'X';
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `XYLL-AIGC-${prefix}-${beijingDateKey()}-${rand}`;
}

/**
 * 构造标准隐式标识对象：
 *   Label               生成合成内容属性（1=人工智能生成合成内容）
 *   ContentProducer     服务提供者名称
 *   ProduceID           内容编号
 *   ReservedCode1       服务提供者编码（统一社会信用代码）
 *   ContentPropagator   传播平台名称（本平台自有传播）
 *   PropagateID         传播内容编号（与 ProduceID 一致）
 *   ReservedCode2       预留（标识版本与站点）
 */
export function buildAigcMetadata({ contentId, modality = 'video' }) {
  const id = contentId || newContentId(modality);
  return {
    AIGC: {
      Label: '1',
      ContentProducer: AIGC_PRODUCER,
      ProduceID: id,
      ReservedCode1: `USCC:${AIGC_PRODUCER_CODE}`,
      ContentPropagator: AIGC_PRODUCER,
      PropagateID: id,
      ReservedCode2: `AIGC v1.0; site:${AIGC_SITE}`,
    },
  };
}

export function sha256Text(text) {
  return crypto.createHash('sha256').update(String(text ?? ''), 'utf8').digest('hex');
}

export async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(filePath);
    s.on('error', reject);
    s.on('data', (c) => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
  });
}

/** 读取文件容器标签（ffprobe） */
export async function readFormatTags(filePath) {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=format_name,duration,size:format_tags', '-of', 'json', filePath],
    { timeout: 20000, maxBuffer: 2 * 1024 * 1024 },
  );
  const parsed = JSON.parse(String(stdout || '{}'));
  return {
    format: parsed.format?.format_name || '',
    duration: Number(parsed.format?.duration) || 0,
    size: Number(parsed.format?.size) || 0,
    tags: parsed.format?.tags || {},
  };
}

function tagOf(tags, key) {
  const want = String(key).toLowerCase();
  for (const [k, v] of Object.entries(tags || {})) {
    if (String(k).toLowerCase() === want) return String(v ?? '');
  }
  return '';
}

/** 从文件元数据里解析出 AIGC 标识对象（供校验 / 管理端查看） */
export async function readAigcMetadata(filePath) {
  const r = await readFormatTags(filePath);
  const raw = tagOf(r.tags, 'AIGC') || tagOf(r.tags, 'comment');
  let parsed = null;
  try {
    const j = JSON.parse(raw);
    parsed = j?.AIGC ? j : null;
  } catch {
    parsed = null;
  }
  return { ...r, raw, aigc: parsed?.AIGC || null };
}

/**
 * 把 AIGC JSON 写入文件元数据（原地替换，失败抛出）。
 * 视频：MP4 自定义 AIGC tag + comment；音频：WAV comment；MP3/M4A 同。
 */
export async function embedAigcMetadata(filePath, metadata, { title = '' } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const json = JSON.stringify(metadata);
  const contentId = metadata?.AIGC?.ProduceID || '';
  if (!contentId) throw new Error('缺少 AIGC 内容编号');
  const tmp = `${filePath}.aigc.tmp${ext}`;
  const baseTitle = title || `小鱼来了 AI 生成内容 ${contentId}`;
  const common = [
    '-metadata', `title=${baseTitle}`,
    '-metadata', `artist=${AIGC_PRODUCER}`,
    '-metadata', `album=${contentId}`,
    '-metadata', `comment=${json}`,
    '-metadata', `description=本文件为人工智能生成合成内容，内容编号 ${contentId}，服务提供者 ${AIGC_PRODUCER}`,
    '-metadata', `copyright=${AIGC_PRODUCER}`,
  ];
  let args;
  if (['.mp4', '.m4v', '.mov'].includes(ext)) {
    args = [
      '-y', '-loglevel', 'error', '-i', filePath,
      '-map', '0', '-c', 'copy', '-map_metadata', '-1',
      ...common,
      '-metadata', `AIGC=${json}`,
      '-movflags', '+faststart+use_metadata_tags',
      '-f', 'mp4', tmp,
    ];
  } else if (ext === '.wav') {
    args = ['-y', '-loglevel', 'error', '-i', filePath, '-c', 'copy', ...common, '-f', 'wav', tmp];
  } else if (ext === '.mp3') {
    args = ['-y', '-loglevel', 'error', '-i', filePath, '-c', 'copy', ...common, '-metadata', `AIGC=${json}`, '-id3v2_version', '3', '-f', 'mp3', tmp];
  } else {
    throw new Error(`不支持的 AIGC 隐式标识文件类型：${ext}`);
  }
  try {
    await execFileAsync('ffmpeg', args, { timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
    let st;
    try {
      st = fs.statSync(tmp);
    } catch {
      throw new Error('AIGC 元数据写入后未生成临时文件');
    }
    if (!st.size) throw new Error('AIGC 元数据写入后文件为空');
    // 先校验临时文件，校验通过才替换原文件
    const check = await readFormatTags(tmp);
    const raw = tagOf(check.tags, 'AIGC') || tagOf(check.tags, 'comment');
    if (!raw || !raw.includes(contentId)) {
      throw new Error('AIGC 元数据写入校验失败（未在文件中检出内容编号）');
    }
    fs.renameSync(tmp, filePath);
    return {
      verified: true,
      verifiedAt: new Date().toISOString(),
      tool: 'ffprobe',
      format: check.format,
      tags: {
        title: tagOf(check.tags, 'title'),
        artist: tagOf(check.tags, 'artist'),
        comment: tagOf(check.tags, 'comment'),
        AIGC: tagOf(check.tags, 'AIGC'),
        description: tagOf(check.tags, 'description'),
      },
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

let lastCleanupDay = '';

function cleanupOldLedgers() {
  const today = beijingDateKey();
  if (lastCleanupDay === today) return;
  lastCleanupDay = today;
  try {
    const cutoff = Date.now() - AIGC_RETENTION_DAYS * 86400000;
    for (const f of fs.readdirSync(AIGC_LEDGER_DIR)) {
      const m = /^aigc-ledger-(\d{4})(\d{2})(\d{2})\.jsonl$/.exec(f);
      if (!m) continue;
      const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00+08:00`);
      if (Number.isFinite(t) && t < cutoff) {
        try {
          fs.unlinkSync(path.join(AIGC_LEDGER_DIR, f));
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** 追加一条 AIGC 生成台账（按天 JSONL，留存 180 天） */
export async function recordAigc(entry = {}) {
  try {
    fs.mkdirSync(AIGC_LEDGER_DIR, { recursive: true });
    cleanupOldLedgers();
    const now = new Date();
    const rec = {
      ...entry,
      id: `aigc_${crypto.randomBytes(6).toString('hex')}`,
      loggedAt: now.toISOString(),
      loggedAtBeijing: now.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
      producer: AIGC_PRODUCER,
      producerCode: AIGC_PRODUCER_CODE,
      retentionDays: AIGC_RETENTION_DAYS,
      expireAt: new Date(now.getTime() + AIGC_RETENTION_DAYS * 86400000).toISOString(),
    };
    const file = path.join(AIGC_LEDGER_DIR, `aigc-ledger-${beijingDateKey(now)}.jsonl`);
    fs.appendFileSync(file, JSON.stringify(rec) + '\n', 'utf8');
    return rec;
  } catch (err) {
    console.warn('[aigc-label] 台账写入失败:', err?.message || err);
    return null;
  }
}

/**
 * 视频：写入隐式标识（registerStoredFile 之前调用）。
 * 返回的 meta / verification 交给 logVideoGenerated 在登记入库后写台账。
 */
export async function prepareVideoAigc(filePath, { avatarApplied = false } = {}) {
  const contentId = newContentId('video');
  const metadata = buildAigcMetadata({ contentId, modality: 'video' });
  const verification = await embedAigcMetadata(filePath, metadata, {
    title: `小鱼来了 AI 生成短视频 ${contentId}`,
  });
  return {
    contentId,
    metadata,
    metadataJson: JSON.stringify(metadata),
    verification,
    explicitLabel:
      '视频画面左上角常驻「AI 生成」；AI 人像片段含「AI 人像播报」「小鱼来了 · AI 人像」；同步语音旁白开头「本视频由人工智能生成」；短视频标签「AI生成」',
    avatarApplied: Boolean(avatarApplied),
  };
}

/** 视频入库后写台账（记录最终存储路径、文件大小、SHA-256） */
export async function logVideoGenerated({
  contentId,
  metadata,
  metadataJson,
  verification,
  explicitLabel,
  avatarApplied,
  fileId,
  fileName,
  filePath,
  url,
  listingId,
  userId,
  extra = {},
}) {
  let sha = '';
  let size = 0;
  try {
    size = fs.statSync(filePath).size;
    sha = await sha256File(filePath);
  } catch {
    /* ignore */
  }
  return recordAigc({
    event: 'video_generated',
    contentId,
    modality: 'video',
    contentType: avatarApplied ? 'AI 口播短视频（含 AI 人像片段）' : 'AI 短视频',
    fileId,
    fileName,
    filePath,
    url,
    size,
    sha256: sha,
    listingId: listingId || '',
    userId: userId || '',
    metadata,
    metadataJson,
    metadataVerified: verification,
    explicitLabel,
    implicitLabelMethod: 'MP4 容器元数据（AIGC 字段 + comment）',
    ...extra,
  });
}

/** 音频：写入隐式标识 + 记台账（TTS 合成结果落盘后调用） */
export async function labelAudioFile(filePath, { fileName = '', task = 'tts', extra = {} } = {}) {
  const contentId = newContentId('audio');
  const metadata = buildAigcMetadata({ contentId, modality: 'audio' });
  const verification = await embedAigcMetadata(filePath, metadata, {
    title: `小鱼来了 AI 语音 ${contentId}`,
  });
  const st = fs.statSync(filePath);
  const sha = await sha256File(filePath);
  const rec = await recordAigc({
    event: 'audio_synthesized',
    contentId,
    modality: 'audio',
    contentType: 'AI 语音旁白（TTS）',
    fileName: fileName || path.basename(filePath),
    filePath,
    size: st.size,
    sha256: sha,
    task,
    metadata,
    metadataJson: JSON.stringify(metadata),
    metadataVerified: verification,
    explicitLabel: '合成语音为视频旁白时，开头播报「本视频由人工智能生成」；视频画面同步标注「AI 生成」',
    implicitLabelMethod: '音频文件元数据（comment 字段写入 AIGC JSON）',
    ...extra,
  });
  return { contentId, metadata, verification, record: rec };
}

/** 文本：不涉及隐式标识，记录生成台账（不保存原文，仅长度与摘要） */
export async function recordTextGeneration({ task = 'chat', text = '', model = '', contentId = '' } = {}) {
  const id = contentId || newContentId('text');
  return recordAigc({
    event: 'text_generated',
    contentId: id,
    modality: 'text',
    contentType: 'AI 生成文本',
    task,
    model,
    charCount: String(text || '').length,
    sha256: sha256Text(text),
    explicitLabel: '交互界面「AI 生成」「AI 解析」「AI 生成，可直接改」等提示；文本输出为草稿，用户确认后发布',
    implicitLabelMethod: '文本类输出不涉及隐式标识；依《标识办法》留存生成日志',
  });
}

/** 管理后台：读取近期台账 */
export async function listAigcLedger({ limit = 200, modality = '' } = {}) {
  const max = Math.min(Math.max(Number(limit) || 200, 1), 1000);
  const out = { dir: AIGC_LEDGER_DIR, retentionDays: AIGC_RETENTION_DAYS, files: [], items: [], total: 0 };
  try {
    if (!fs.existsSync(AIGC_LEDGER_DIR)) return out;
    const files = fs.readdirSync(AIGC_LEDGER_DIR)
      .filter((f) => /^aigc-ledger-\d{8}\.jsonl$/.test(f))
      .sort()
      .reverse();
    out.files = files.map((f) => {
      const st = fs.statSync(path.join(AIGC_LEDGER_DIR, f));
      return { name: f, size: st.size, mtime: st.mtime.toISOString() };
    });
    const all = [];
    for (const f of files) {
      let lines;
      try {
        lines = fs.readFileSync(path.join(AIGC_LEDGER_DIR, f), 'utf8').split('\n').filter(Boolean);
      } catch {
        continue;
      }
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
          const rec = JSON.parse(lines[i]);
          if (modality && rec.modality !== modality) continue;
          all.push(rec);
        } catch {
          /* skip broken line */
        }
      }
      if (all.length >= max * 3) break;
    }
    all.sort((a, b) => String(b.loggedAt || '').localeCompare(String(a.loggedAt || '')));
    out.total = all.length;
    out.items = all.slice(0, max);
  } catch (err) {
    out.error = String(err?.message || err);
  }
  return out;
}

export default {
  AIGC_PRODUCER,
  AIGC_PRODUCER_CODE,
  AIGC_PRODUCT,
  AIGC_SITE,
  AIGC_RETENTION_DAYS,
  AIGC_LEDGER_DIR,
  newContentId,
  buildAigcMetadata,
  sha256Text,
  sha256File,
  readFormatTags,
  readAigcMetadata,
  embedAigcMetadata,
  recordAigc,
  prepareVideoAigc,
  logVideoGenerated,
  labelAudioFile,
  recordTextGeneration,
  listAigcLedger,
};
