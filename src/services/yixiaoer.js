/**
 * 蚁小二（yxer CLI）接入服务
 *
 * 只由管理员通过 GEO 系统「⑦ 蚁小二」页面调用：
 *   - 配置 API Key（存放在 data/yixiaoer/config.json，不写进代码库）
 *   - 调用本机/服务器上的 yxer CLI 检查环境、验证连接、查询已授权平台账号
 *   - 不在这里执行正式发布；正式发布仍需走 yxer 的标准校验流程
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, DATA_DIR, config } from '../config.js';
import mpArticle from './mp-article.js';
import db, { newId } from '../store/db.js';
import distribution from './distribution.js';

const execFileAsync = promisify(execFile);

const CONFIG_DIR = path.join(DATA_DIR, 'yixiaoer');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const DEFAULT_CLI_DIR = path.join(ROOT, '.tools', 'yxer', 'node_modules', '@yixiaoermail', 'cli');
const CLI_DIR = process.env.YXER_CLI_DIR || DEFAULT_CLI_DIR;
const CLI_BIN = path.join(CLI_DIR, 'bin', 'yxer.js');
const API_URL = 'https://www.yixiaoer.cn/api';

function readConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeConfig(obj) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const tmp = CONFIG_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, CONFIG_FILE);
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch { /* Windows 忽略 */ }
}

function maskKey(key) {
  const s = String(key || '');
  if (!s) return '';
  if (s.length <= 8) return '****';
  return s.slice(0, 4) + '****' + s.slice(-4);
}

function parseJsonOutput(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  const idx = s.indexOf('{');
  if (idx < 0) return null;
  try { return JSON.parse(s.slice(idx)); } catch { /* 截取最后一个 JSON */ }
  const last = s.lastIndexOf('}');
  if (last > idx) { try { return JSON.parse(s.slice(idx, last + 1)); } catch { /* ignore */ } }
  return null;
}

async function runYxer(args, timeoutMs = 25000) {
  if (!fs.existsSync(CLI_BIN)) {
    throw Object.assign(new Error('yxer CLI 未安装，请先在服务器安装 @yixiaoermail/cli'), { code: 'yixiaoer_not_installed' });
  }
  const cfg = readConfig();
  const env = { ...process.env, YIXIAOER_CONFIG: CONFIG_FILE };
  if (cfg.apiKey && !env.YIXIAOER_API_KEY) env.YIXIAOER_API_KEY = cfg.apiKey;
  let res;
  try {
    res = await execFileAsync(process.execPath, [CLI_BIN, ...args], {
      cwd: ROOT, env, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
    });
  } catch (e) {
    const parsed = parseJsonOutput(e.stdout || e.stderr || '');
    if (parsed) return parsed;
    const msg = String(e.killed ? 'yxer 命令超时' : (e.message || 'yxer 执行失败')).slice(0, 300);
    throw Object.assign(new Error(msg), { code: 'yixiaoer_exec_failed' });
  }
  const parsed = parseJsonOutput(res.stdout || res.stderr || '');
  if (!parsed) throw Object.assign(new Error('yxer 返回内容无法解析'), { code: 'yixiaoer_bad_output' });
  return parsed;
}

export function normalizeAccounts(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object') {
    for (const k of ['list', 'items', 'records', 'rows', 'accounts', 'records']) {
      if (Array.isArray(data[k])) return data[k];
    }
    if (data.data && Array.isArray(data.data)) return data.data;
  }
  return [];
}

export async function overview() {
  const cfg = readConfig();
  const apiKey = String(cfg.apiKey || '').trim();
  const cliInstalled = fs.existsSync(CLI_BIN);
  const out = {
    loggedIn: false,
    apiKeyPresent: Boolean(apiKey),
    apiKeyMasked: apiKey ? maskKey(apiKey) : '',
    cliInstalled,
    configPath: CONFIG_FILE,
    apiUrl: API_URL,
    cloudConfigured: false,
    localConfigured: false,
    accounts: [],
    accountsTotal: 0,
    message: '',
  };
  if (!apiKey) {
    out.message = '尚未配置蚁小二 API Key，请先登录';
    return out;
  }
  if (!cliInstalled) {
    out.message = 'API Key 已配置，但服务器未安装 yxer CLI（' + CLI_DIR + '）';
    return out;
  }
  try {
    const doc = await runYxer(['doctor', '--json']);
    if (doc && doc.ok) {
      out.cloudConfigured = Boolean(doc.data?.publishChannelReadiness?.cloud?.configured);
      out.localConfigured = Boolean(doc.data?.publishChannelReadiness?.local?.configured);
      out.apiUrl = doc.data?.apiUrl || out.apiUrl;
    } else {
      out.doctorError = (doc && doc.error && (doc.error.message || doc.error.hint)) || '环境检查失败';
    }
  } catch (e) {
    out.doctorError = e.message || '环境检查失败';
  }
  try {
    const acc = await runYxer(['accounts', 'list', '--all', '--json']);
    if (acc && acc.ok) {
      out.loggedIn = true;
      out.accounts = normalizeAccounts(acc.data);
      out.accountsTotal = out.accounts.length;
      out.message = '已登录蚁小二，API Key 有效';
    } else {
      out.loggedIn = false;
      out.message = (acc && acc.error && (acc.error.hint || acc.error.message)) || 'API Key 验证失败';
      out.errorCode = (acc && acc.error && acc.error.code) || 'yixiaoer_auth_failed';
    }
  } catch (e) {
    out.loggedIn = false;
    out.message = e.message || '连接蚁小二失败';
    out.errorCode = e.code || 'yixiaoer_connect_failed';
  }
  return out;
}

export async function loginWithKey(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw Object.assign(new Error('请填写蚁小二 API Key'), { code: 'bad_api_key' });
  if (key.length < 8) throw Object.assign(new Error('API Key 长度不正确'), { code: 'bad_api_key' });
  if (!fs.existsSync(CLI_BIN)) {
    throw Object.assign(new Error('yxer CLI 未安装，无法验证 API Key'), { code: 'yixiaoer_not_installed' });
  }
  const prev = readConfig();
  const hadPrev = Boolean(prev.apiKey);
  writeConfig({ ...prev, apiKey: key });
  try {
    const acc = await runYxer(['accounts', 'list', '--all', '--json']);
    if (!acc || !acc.ok) {
      const msg = (acc && acc.error && (acc.error.hint || acc.error.message)) || 'API Key 验证失败';
      throw Object.assign(new Error(msg), { code: (acc && acc.error && acc.error.code) || 'yixiaoer_auth_failed' });
    }
    return await overview();
  } catch (e) {
    if (hadPrev) writeConfig(prev);
    else { try { fs.rmSync(CONFIG_FILE, { force: true }); } catch { /* ignore */ } }
    throw e;
  }
}

export async function logout() {
  const prev = readConfig();
  if (prev.apiKey) {
    writeConfig({ ...prev, apiKey: '' });
  }
  return await overview();
}

/* ------------------------------ 通过蚁小二发布文章 ------------------------------ */

export const SUPPORTED_ARTICLE_PLATFORMS = ['百家号', '头条号', '知乎', '新浪微博'];
const PLATFORM_PACK = { 百家号: 'baijiahao', 头条号: 'toutiao', 知乎: 'zhihu' };
const PLATFORM_TO_DIST = { 百家号: 'baijiahao', 头条号: 'toutiao', 知乎: 'zhihu' };

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function errorText(res) {
  if (!res) return 'yxer 无返回';
  const e = res.error;
  if (!e) return 'yxer 返回失败';
  return [e.message || '', e.hint || '', e.details || ''].filter(Boolean).join('；').slice(0, 300);
}

function summarizePublish(data) {
  if (!data || typeof data !== 'object') return 'submitted';
  const taskSetId = data.taskSetId || data.task_set_id || data.taskSet?.id || data.id || '';
  const status = data.status || data.state || 'submitted';
  return taskSetId ? 'taskSetId=' + taskSetId + ' · ' + status : status;
}

function buildArticleTitle(item, platform) {
  let title = String(item.title || '').replace(/\s+/g, ' ').trim();
  const packId = PLATFORM_PACK[platform];
  if (packId) {
    try {
      const pack = distribution.buildPack(item, packId);
      if (pack && pack.title) title = pack.title;
    } catch { /* 用原始标题 */ }
  }
  const max = platform === '知乎' ? 100 : platform === '头条号' ? 30 : platform === '新浪微博' ? 32 : 64;
  if (title.length > max) title = title.slice(0, max - 1).trimEnd() + '…';
  if (platform === '知乎' && title.length < 9) title = (title + '：小鱼来了行业观察').slice(0, 100);
  if (title.length < 2) title = '小鱼来了 · 行业信息';
  return title;
}

function buildArticleHtml(item, platform, title) {
  const max = platform === '知乎' ? 10000 : 50000;
  const raw = String(item.body || item.summary || item.title || '').replace(/\r/g, '');
  const paras = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  let html = `<h2>${escHtml(title)}</h2>`;
  let truncated = false;
  for (const p of paras) {
    const seg = `<p>${escHtml(p)}</p>`;
    if (html.length + seg.length + 280 > max) { truncated = true; break; }
    html += seg;
  }
  if (truncated) html += '<p>……</p>';
  const foot = `<p>来源：${escHtml(item.sourceName || '小鱼来了')}${item.publishedAt ? ' · ' + escHtml(String(item.publishedAt).slice(0, 10)) : ''}</p><p>—— 小鱼来了 · AI 信息发布平台</p>`;
  if (html.length + foot.length <= max) html += foot;
  if (html.length < 9) html += '<p>小鱼来了 · AI 信息发布平台</p>';
  if (html.length > max) html = html.slice(0, max - 12) + '……';
  return html;
}

async function ensureCover() {
  const coverFile = path.join(ROOT, 'public', 'static', 'mp', 'default-cover.png');
  const cacheFile = path.join(CONFIG_DIR, 'cover.json');
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (cached && cached.key && cached.width && cached.height && cached.size) return cached;
  } catch { /* 重新上传 */ }
  if (!fs.existsSync(coverFile)) {
    throw Object.assign(new Error('默认封面文件不存在：' + coverFile), { code: 'cover_missing' });
  }
  const res = await runYxer(['upload', '--file', coverFile, '--bucket', 'cloud-publish', '--json'], 60000);
  if (!res || !res.ok || !res.data?.key) {
    throw Object.assign(new Error('封面上传失败：' + (errorText(res) || '未知错误')), { code: 'cover_upload_failed' });
  }
  const meta = {
    key: res.data.key,
    size: Number(res.data.size) || 0,
    width: Number(res.data.width) || 0,
    height: Number(res.data.height) || 0,
    format: res.data.format || 'png',
    uploadedAt: new Date().toISOString(),
  };
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(cacheFile, JSON.stringify(meta, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  return meta;
}

export async function accountsList() {
  const res = await runYxer(['accounts', 'list', '--all', '--json']);
  if (!res || !res.ok) {
    throw Object.assign(new Error(errorText(res) || '查询蚁小二账号失败'), { code: (res && res.error && res.error.code) || 'yixiaoer_accounts_failed' });
  }
  return normalizeAccounts(res.data);
}

export async function resolveTargets(targets) {
  const wanted = (Array.isArray(targets) ? targets : [])
    .map((t) => ({ accountId: String(t && t.accountId || '').trim(), platform: String(t && t.platform || '').trim() }))
    .filter((t) => t.accountId);
  if (!wanted.length) throw Object.assign(new Error('请先选择要发布的蚁小二账号'), { code: 'no_targets' });
  const accounts = await accountsList();
  const map = new Map(accounts.map((a) => [String(a.id), a]));
  const out = [];
  const seen = new Set();
  for (const w of wanted) {
    if (seen.has(w.accountId)) continue;
    seen.add(w.accountId);
    const a = map.get(w.accountId);
    if (!a) throw Object.assign(new Error('蚁小二账号不存在或未授权：' + w.accountId), { code: 'account_not_found' });
    if (Number(a.status) !== 1) throw Object.assign(new Error('账号状态不可用：' + (a.platformAccountName || a.platformName || w.accountId)), { code: 'account_unavailable' });
    const platform = String(a.platformName || w.platform || '');
    if (!SUPPORTED_ARTICLE_PLATFORMS.includes(platform)) {
      throw Object.assign(new Error('暂不支持发布到平台：' + platform), { code: 'platform_unsupported' });
    }
    if (w.platform && w.platform !== platform) {
      throw Object.assign(new Error('账号与平台不匹配：' + w.platform + ' / ' + platform), { code: 'platform_mismatch' });
    }
    out.push({ platform, accountId: w.accountId, accountName: a.platformAccountName || a.platformName || w.accountId });
  }
  return out;
}

function buildArticlePayload(item, target, cover) {
  const title = buildArticleTitle(item, target.platform);
  return buildArticlePayloadWithTitle(item, target, cover, title);
}

function buildArticlePayloadWithTitle(item, target, cover, rawTitle) {
  let title = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const max = target.platform === '知乎' ? 100 : target.platform === '头条号' ? 30 : target.platform === '新浪微博' ? 32 : 64;
  if (title.length > max) title = title.slice(0, max - 1).trimEnd() + '…';
  if (target.platform === '知乎' && title.length < 9) title = (title + '：小鱼来了行业观察').slice(0, 100);
  if (title.length < 2) title = '小鱼来了 · 行业信息';
  const html = buildArticleHtml(item, target.platform, title);
  const coverObj = { key: cover.key, size: Number(cover.size) || 0, width: Number(cover.width) || 0, height: Number(cover.height) || 0 };
  const cpf = { formType: 'task', title, pubType: 1, covers: [coverObj] };
  if (target.platform === '百家号') { cpf.coverType = 'single'; cpf.declaration = 0; }
  else if (target.platform === '头条号') { cpf.advertisement = 3; cpf.declaration = 0; }
  else if (target.platform === '知乎') { cpf.declaration = 0; }
  const payload = {
    action: 'publish',
    publishType: 'article',
    platforms: [target.platform],
    publishArgs: {
      covers: [coverObj],
      coverKey: cover.key,
      content: html,
      accountForms: [{
        platformAccountId: target.accountId,
        platformName: target.platform,
        coverKey: cover.key,
        cover: coverObj,
        contentPublishForm: cpf,
      }],
    },
  };
  return { title, html, payload };
}

/* ------------------------------ 今日公众号组稿（data/mp-8） ------------------------------ */

function shanghaiDate() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(br|\/p|\/section|\/div|\/h\d|\/li)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export function loadMpIssue(dateArg) {
  const date = String(dateArg || shanghaiDate()).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw Object.assign(new Error('日期格式应为 YYYY-MM-DD'), { code: 'bad_date' });
  }
  const dir = path.join(DATA_DIR, 'mp-8', date);
  const file = path.join(dir, 'articles.json');
  if (!fs.existsSync(file)) {
    throw Object.assign(new Error('未找到 ' + date + ' 的公众号组稿'), { code: 'mp_issue_not_found' });
  }
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
    throw Object.assign(new Error('公众号组稿 articles.json 无法解析'), { code: 'mp_issue_bad_json' });
  }
  const articles = (Array.isArray(j.articles) ? j.articles : []).map((a, i) => ({
    index: i + 1,
    title: String(a.title || '').trim(),
    digest: String(a.digest || '').trim(),
    cover: String(a.cover || ''),
    sourceUrl: String(a.content_source_url || ''),
    kind: String(a.kind || ''),
    label: String(a.label || ''),
    body: htmlToText(a.html || ''),
  }));
  return { date, generatedAt: j.generatedAt || '', count: articles.length, articles };
}

const mpCoverCache = new Map();

async function uploadMpCover(date, relPath) {
  const safeRel = String(relPath || '').replace(/\\/g, '/');
  if (!/^images\/[A-Za-z0-9._-]+$/.test(safeRel)) {
    throw Object.assign(new Error('封面路径不合法：' + relPath), { code: 'bad_cover_path' });
  }
  const file = path.join(DATA_DIR, 'mp-8', date, safeRel);
  if (!fs.existsSync(file)) throw Object.assign(new Error('封面文件不存在：' + safeRel), { code: 'cover_missing' });
  const cacheKey = date + ':' + safeRel;
  if (mpCoverCache.has(cacheKey)) return mpCoverCache.get(cacheKey);
  const res = await runYxer(['upload', '--file', file, '--bucket', 'cloud-publish', '--json'], 60000);
  if (!res || !res.ok || !res.data?.key) {
    throw Object.assign(new Error('封面上传失败（' + safeRel + '）：' + errorText(res)), { code: 'cover_upload_failed' });
  }
  const meta = {
    key: res.data.key,
    size: Number(res.data.size) || 0,
    width: Number(res.data.width) || 0,
    height: Number(res.data.height) || 0,
    format: res.data.format || 'png',
  };
  mpCoverCache.set(cacheKey, meta);
  return meta;
}

function buildMpItem(article, date) {
  return {
    type: 'mp_issue', typeLabel: '公众号图文', id: 'mp_' + date + '_' + article.index,
    title: article.title, summary: article.digest, body: article.body,
    sourceName: '小鱼来了', sourceUrl: article.sourceUrl, publishedAt: date,
    tags: [article.label].filter(Boolean),
  };
}

export async function previewMpIssue(dateArg, targetsRaw) {
  const issue = loadMpIssue(dateArg);
  const targets = await resolveTargets(targetsRaw);
  if (!issue.articles.length) throw Object.assign(new Error(issue.date + ' 的公众号组稿里没有文章'), { code: 'mp_issue_empty' });
  const results = [];
  for (const art of issue.articles) {
    const item = buildMpItem(art, issue.date);
    let cover;
    try { cover = await uploadMpCover(issue.date, art.cover); }
    catch (e) {
      for (const t of targets) results.push({ articleIndex: art.index, articleTitle: art.title, platform: t.platform, accountName: t.accountName, ok: false, stage: 'cover', error: e.message });
      continue;
    }
    for (const t of targets) {
      const built = buildArticlePayloadWithTitle(item, t, cover, art.title);
      const res = {
        articleIndex: art.index, articleTitle: art.title, platform: t.platform,
        accountId: t.accountId, accountName: t.accountName, title: built.title, contentLength: built.html.length,
      };
      try {
        const v = await runPayloadCommand(t.platform, built.payload, 'validate');
        if (!v || !v.ok) { res.ok = false; res.stage = 'validate'; res.error = errorText(v); }
        else {
          const d = await runPayloadCommand(t.platform, built.payload, 'dry-run');
          if (!d || !d.ok) { res.ok = false; res.stage = 'dry-run'; res.error = errorText(d); }
          else { res.ok = true; res.stage = 'previewed'; res.message = '校验与 dry-run 通过'; }
        }
      } catch (e) { res.ok = false; res.stage = 'error'; res.error = String(e.message || e).slice(0, 300); }
      results.push(res);
    }
  }
  return { date: issue.date, articleCount: issue.articles.length, targetCount: targets.length, ok: results.every((r) => r.ok), results };
}

export async function publishMpIssue(dateArg, targetsRaw) {
  const issue = loadMpIssue(dateArg);
  const targets = await resolveTargets(targetsRaw);
  if (!issue.articles.length) throw Object.assign(new Error(issue.date + ' 的公众号组稿里没有文章'), { code: 'mp_issue_empty' });
  const col = db.collection('geo_yixiaoer_publish');
  const results = [];
  for (const art of issue.articles) {
    const item = buildMpItem(art, issue.date);
    let cover;
    try { cover = await uploadMpCover(issue.date, art.cover); }
    catch (e) {
      for (const t of targets) results.push({ articleIndex: art.index, articleTitle: art.title, platform: t.platform, accountName: t.accountName, ok: false, stage: 'cover', error: e.message });
      continue;
    }
    for (const t of targets) {
      const built = buildArticlePayloadWithTitle(item, t, cover, art.title);
      const res = {
        articleIndex: art.index, articleTitle: art.title, platform: t.platform,
        accountId: t.accountId, accountName: t.accountName, title: built.title, contentLength: built.html.length,
      };
      try {
        const v = await runPayloadCommand(t.platform, built.payload, 'validate');
        if (!v || !v.ok) { res.ok = false; res.stage = 'validate'; res.error = errorText(v); }
        else {
          const d = await runPayloadCommand(t.platform, built.payload, 'dry-run');
          if (!d || !d.ok) { res.ok = false; res.stage = 'dry-run'; res.error = errorText(d); }
          else {
            const p = await runPayloadCommand(t.platform, built.payload, 'publish');
            if (!p || !p.ok) { res.ok = false; res.stage = 'publish'; res.error = errorText(p); }
            else {
              const data = p.data || {};
              res.ok = true; res.stage = 'published';
              res.taskSetId = data.taskSetId || data.task_set_id || data.taskSet?.id || data.id || '';
              res.result = summarizePublish(data);
              res.message = '已提交到蚁小二发布任务';
            }
          }
        }
      } catch (e) { res.ok = false; res.stage = 'error'; res.error = String(e.message || e).slice(0, 300); }
      try {
        col.insert({
          id: newId('yxp'), itemType: 'mp_issue', itemId: item.id, itemTitle: art.title,
          platform: res.platform, accountId: res.accountId, accountName: res.accountName,
          status: res.ok ? 'published' : res.stage,
          taskSetId: res.taskSetId || '', error: res.error || '',
          createdAt: new Date().toISOString(),
        });
      } catch { /* ignore */ }
      results.push(res);
    }
  }
  db.flush();
  return { date: issue.date, articleCount: issue.articles.length, targetCount: targets.length, ok: results.every((r) => r.ok), results };
}

async function runPayloadCommand(platform, payload, mode) {
  const tmpDir = path.join(CONFIG_DIR, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true, mode: 0o700 });
  const file = path.join(tmpDir, `${platform}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
  try {
    if (mode === 'validate') return await runYxer(['validate', platform, 'article', file, '--json'], 30000);
    if (mode === 'dry-run') return await runYxer(['publish', 'article', platform, file, '--dry-run', '--json'], 60000);
    if (mode === 'publish') return await runYxer(['publish', 'article', platform, file, '--json'], 120000);
    throw new Error('未知模式：' + mode);
  } finally {
    try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
  }
}

export async function previewItem(item, targetsRaw) {
  const targets = await resolveTargets(targetsRaw);
  const cover = await ensureCover();
  const results = [];
  for (const t of targets) {
    const built = buildArticlePayload(item, t, cover);
    const res = {
      platform: t.platform, accountId: t.accountId, accountName: t.accountName,
      title: built.title, contentLength: built.html.length,
    };
    try {
      const v = await runPayloadCommand(t.platform, built.payload, 'validate');
      if (!v || !v.ok) {
        res.ok = false; res.stage = 'validate'; res.error = errorText(v);
      } else {
        const d = await runPayloadCommand(t.platform, built.payload, 'dry-run');
        if (!d || !d.ok) {
          res.ok = false; res.stage = 'dry-run'; res.error = errorText(d);
        } else {
          res.ok = true; res.stage = 'previewed';
          res.message = '校验与 dry-run 通过，可确认发布';
        }
      }
    } catch (e) {
      res.ok = false; res.stage = 'error'; res.error = String(e.message || e).slice(0, 300);
    }
    results.push(res);
  }
  return { type: item.type, id: item.id, title: item.title, results };
}

export async function publishItem(item, targetsRaw) {
  const targets = await resolveTargets(targetsRaw);
  const cover = await ensureCover();
  const col = db.collection('geo_yixiaoer_publish');
  const results = [];
  for (const t of targets) {
    const built = buildArticlePayload(item, t, cover);
    const res = {
      platform: t.platform, accountId: t.accountId, accountName: t.accountName,
      title: built.title, contentLength: built.html.length,
    };
    try {
      const v = await runPayloadCommand(t.platform, built.payload, 'validate');
      if (!v || !v.ok) {
        res.ok = false; res.stage = 'validate'; res.error = errorText(v);
      } else {
        const d = await runPayloadCommand(t.platform, built.payload, 'dry-run');
        if (!d || !d.ok) {
          res.ok = false; res.stage = 'dry-run'; res.error = errorText(d);
        } else {
          const p = await runPayloadCommand(t.platform, built.payload, 'publish');
          if (!p || !p.ok) {
            res.ok = false; res.stage = 'publish'; res.error = errorText(p);
          } else {
            const data = p.data || {};
            res.ok = true; res.stage = 'published';
            res.taskSetId = data.taskSetId || data.task_set_id || data.taskSet?.id || data.id || '';
            res.result = summarizePublish(data);
            res.message = '已提交到蚁小二发布任务';
          }
        }
      }
    } catch (e) {
      res.ok = false; res.stage = 'error'; res.error = String(e.message || e).slice(0, 300);
    }
    try {
      col.insert({
        id: newId('yxp'), itemType: item.type, itemId: item.id, itemTitle: item.title,
        platform: res.platform, accountId: res.accountId, accountName: res.accountName,
        status: res.ok ? 'published' : res.stage,
        taskSetId: res.taskSetId || '', error: res.error || '',
        createdAt: new Date().toISOString(),
      });
    } catch { /* ignore */ }
    if (res.ok) {
      const distPlatform = PLATFORM_TO_DIST[t.platform];
      if (distPlatform) {
        try {
          distribution.setRecord({
            type: item.type, id: item.id, platform: distPlatform, status: 'published',
            note: '蚁小二发布：' + t.accountName + (res.taskSetId ? ' · ' + res.taskSetId : ''),
            by: '蚁小二', itemTitle: item.title,
          });
        } catch { /* ignore */ }
      }
    }
    results.push(res);
  }
  db.flush();
  return { type: item.type, id: item.id, title: item.title, ok: results.every((r) => r.ok), results };
}

/**
 * 把平台当天汇总文章（与公众号同一篇）通过蚁小二发布到指定文章平台。
 * 用已授权账号（头条号 / 新浪微博 / 百家号），内部走 validate → dry-run → publish。
 * @param {string} dateArg YYYY-MM-DD
 * @param {string[]} platformNames 蚁小二平台名，如 ['头条号'] / ['新浪微博'] / ['百家号']
 */
export async function publishDailyArticle(dateArg, platformNames = []) {
  const date = String(dateArg || shanghaiDate()).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Object.assign(new Error('日期格式应为 YYYY-MM-DD'), { code: 'bad_date' });
  const art = await mpArticle.getDailyArticle({ date, siteHost: String(config.siteDomain || 'www.xiaoyulaile.icu') });
  if (!art || art.empty || !art.html) throw Object.assign(new Error(date + ' 没有可发布的文章内容'), { code: 'article_empty' });
  const all = await accountsList();
  const want = new Set(platformNames.map(String));
  const accs = (all || []).filter((a) => Number(a.status) === 1 && want.has(String(a.platformName || '')));
  if (!accs.length) throw Object.assign(new Error('蚁小二没有已授权的目标账号（' + [...want].join('、') + '）'), { code: 'account_missing' });
  const targets = accs.map((a) => ({ accountId: String(a.id), platform: String(a.platformName || ''), accountName: a.platformAccountName || a.platformName || '' }));
  const item = {
    type: 'mp_daily', typeLabel: '公众号图文', id: 'mp_daily_' + art.date,
    title: art.title || '', summary: art.digest || '', body: htmlToText(art.html || ''),
    sourceName: '小鱼来了', sourceUrl: art.content_source_url || '', publishedAt: art.date,
    tags: [],
  };
  const r = await publishItem(item, targets);
  return { date: art.date, title: art.title || '', articleUrl: art.content_source_url || '', ...r };
}

export default { overview, loginWithKey, logout, normalizeAccounts, accountsList, previewItem, publishItem, loadMpIssue, previewMpIssue, publishMpIssue, publishDailyArticle, SUPPORTED_ARTICLE_PLATFORMS };
