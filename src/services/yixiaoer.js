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
import { ROOT, DATA_DIR } from '../config.js';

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

export default { overview, loginWithKey, logout, normalizeAccounts };
