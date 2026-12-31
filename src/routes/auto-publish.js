/**
 * 小鱼来了 — 「我的 → 自动发布」接口
 *
 * 平台：
 *   · 公众号（订阅号 / 服务号）：复用 /api/mp/daily + /api/mp/push-draft（推草稿箱）
 *   · 视频号：复用既有浏览器自动化 scripts/channels-browser-publish.py（白天号 / 夜间号）
 *   · 小红书：浏览器自动化 scripts/social-publish.py（需先用 scripts/xhs-login.py 登录）
 *   · 抖音：浏览器自动化 scripts/social-publish.py（需先用 scripts/douyin-login.py 登录）
 *
 * 全部接口仅管理员可用；发布为本平台官方账号对外发布，普通用户不可操作。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, DATA_DIR } from '../config.js';
import { data, fail, mustAuth } from './_util.js';
import * as mpConfig from '../services/mp-config.js';
import yixiaoer from '../services/yixiaoer.js';

const execFileAsync = promisify(execFile);

function todayCN() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function exists(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}
function clip(s, n) {
  return String(s || '').slice(0, n);
}
function dataUrlPng(file) {
  try {
    const buf = fs.readFileSync(file);
    if (!buf.length) return '';
    return 'data:image/png;base64,' + buf.toString('base64');
  } catch {
    return '';
  }
}
function fileAgeMs(file) {
  try {
    return Date.now() - fs.statSync(file).mtimeMs;
  } catch {
    return Infinity;
  }
}

const loginRunning = new Set(); // xiaohongshu / douyin
const socialBusy = new Set(); // xiaohongshu / douyin
const channelBusy = new Set(); // day / night
const articleBusy = new Set(); // toutiao / weibo / baidu

/* 今日头条 / 微博 / 百度：通过蚁小二已授权账号发布平台当天汇总文章 */
const ARTICLE_PLATFORMS = {
  toutiao: { name: '今日头条', yx: '头条号' },
  weibo: { name: '微博', yx: '新浪微博' },
  baidu: { name: '百度', yx: '百家号' },
};
let yxCache = { at: 0, accounts: [] };
async function yxAccounts() {
  if (Date.now() - yxCache.at < 60000 && yxCache.accounts.length) return yxCache.accounts;
  const all = await yixiaoer.accountsList();
  yxCache = { at: Date.now(), accounts: Array.isArray(all) ? all : [] };
  return yxCache.accounts;
}
function readArticleRecords() {
  const file = path.join(DATA_DIR, 'auto-publish', 'article-ledger.jsonl');
  const out = [];
  try {
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').slice(-60);
    for (const ln of lines) {
      try {
        const r = JSON.parse(ln);
        if (r) out.push(r);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  return out.slice(-20).reverse();
}
function appendArticleRecord(rec) {
  try {
    const dir = path.join(DATA_DIR, 'auto-publish');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'article-ledger.jsonl'), JSON.stringify(rec) + '\n', 'utf8');
  } catch {
    /* ignore */
  }
}

function socialBase(platform) {
  return path.join(DATA_DIR, platform === 'xiaohongshu' ? 'xiaohongshu' : 'douyin');
}
function socialStatus(platform) {
  const base = socialBase(platform);
  const st = readJson(path.join(base, 'login-status.json'), {}) || {};
  const runningStatuses = ['starting', 'waiting', 'scanned', 'refreshing', 'code_requested'];
  const running =
    loginRunning.has(platform) ||
    (runningStatuses.includes(String(st.status || '')) && fileAgeMs(path.join(base, 'login-status.json')) < 150000);
  const loginScript = platform === 'xiaohongshu' ? 'xhs-login.py' : 'douyin-login.py';
  return {
    platform,
    name: platform === 'xiaohongshu' ? '小红书' : '抖音',
    loggedIn: st.status === 'success',
    status: st.status || 'unknown',
    updatedAt: st.updatedAt || '',
    error: st.error || '',
    running,
    loginScriptReady: exists(path.join(ROOT, 'scripts', loginScript)),
    publishScriptReady: exists(path.join(ROOT, 'scripts', 'social-publish.py')),
    qrDataUrl: st.status !== 'success' ? dataUrlPng(path.join(base, 'login-qr.png')) : '',
  };
}

function readSocialRecords(platform) {
  const file = path.join(DATA_DIR, 'auto-publish', 'social-ledger.jsonl');
  const out = [];
  try {
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').slice(-80);
    for (const ln of lines) {
      try {
        const r = JSON.parse(ln);
        if (r && r.platform === platform) out.push(r);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  return out.slice(-12).reverse();
}
function appendSocialRecord(rec) {
  try {
    const dir = path.join(DATA_DIR, 'auto-publish');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'social-ledger.jsonl'), JSON.stringify(rec) + '\n', 'utf8');
  } catch {
    /* ignore */
  }
}

function channelsOverview() {
  const base = path.join(DATA_DIR, 'wechat-channels');
  const cfg = readJson(path.join(base, 'accounts.json'), {}) || {};
  const login = {
    day: readJson(path.join(base, 'login-status.json'), {}) || {},
    night: readJson(path.join(base, 'login-status-night.json'), {}) || {},
  };
  const ledger = readJson(path.join(base, 'ledger.json'), {}) || {};
  const today = todayCN();
  const rawItems = ((ledger.days || {})[today] || {}).items || [];
  const items = rawItems.map((it) => {
    const dir = it.stageDir || it.dir || '';
    return {
      index: Number(it.index) || 0,
      account: it.account || 'day',
      title: it.title || it.listingTitle || '',
      category: it.category || '',
      status: it.status || '',
      publishedAt: it.publishedAt || '',
      dir,
      hasVideo: Boolean(dir && exists(path.join(dir, 'video.mp4'))),
    };
  });
  const accounts = ['day', 'night'].map((k) => {
    const c = cfg[k] || {};
    const st = login[k] || {};
    return {
      key: k,
      name: c.name || (k === 'day' ? '白天账号' : '夜间账号'),
      role: c.role || k,
      loggedIn: st.status === 'success',
      status: st.status || 'unknown',
      wechatChannelId: c.wechat_channel_id || '',
    };
  });
  return {
    today,
    accounts,
    items,
    published: items.filter((i) => String(i.status).startsWith('published')).length,
    pending: items.filter((i) => !String(i.status).startsWith('published')).length,
    busy: { day: channelBusy.has('day'), night: channelBusy.has('night') },
  };
}

function requireAdmin(req, res) {
  const user = mustAuth(req);
  if (!user.isAdmin) {
    fail(res, '只有管理员可以使用自动发布', 403, 'forbidden');
    return null;
  }
  return user;
}

export default function registerAutoPublishRoutes(app) {
  /** 全部平台总览（状态 / 今日队列 / 最近记录） */
  app.get('/api/auto-publish/overview', async (req, res) => {
    const user = requireAdmin(req, res);
    if (!user) return;
    const mp = mpConfig.accountsPublic().map((a) => ({
      account: a.account,
      name: a.name,
      nickname: a.nickname || '',
      configured: Boolean(a.configured),
      needSecret: Boolean(a.needSecret),
      appIdMasked: a.appIdMasked || '',
    }));
    let articles = [];
    try {
      const accs = await yxAccounts();
      articles = Object.entries(ARTICLE_PLATFORMS).map(([id, meta]) => {
        const a = accs.find((x) => String(x.platformName || '') === meta.yx && Number(x.status) === 1);
        return { id, name: meta.name, yxName: meta.yx, ready: Boolean(a), accountName: a ? a.platformAccountName || a.platformName || '' : '' };
      });
    } catch (e) {
      articles = Object.entries(ARTICLE_PLATFORMS).map(([id, meta]) => ({
        id,
        name: meta.name,
        yxName: meta.yx,
        ready: false,
        accountName: '',
        error: String(e?.message || e).slice(0, 120),
      }));
    }
    return data(res, {
      today: todayCN(),
      mp,
      articles,
      channels: channelsOverview(),
      xiaohongshu: socialStatus('xiaohongshu'),
      douyin: socialStatus('douyin'),
      records: {
        xiaohongshu: readSocialRecords('xiaohongshu'),
        douyin: readSocialRecords('douyin'),
        articles: readArticleRecords(),
      },
    });
  });

  /** 今日头条 / 微博 / 百度：把当天汇总文章通过蚁小二自动发布 */
  app.post('/api/auto-publish/article/publish', async (req, res) => {
    const user = requireAdmin(req, res);
    if (!user) return;
    const platform = String(req.body?.platform || '');
    const meta = ARTICLE_PLATFORMS[platform];
    if (!meta) return fail(res, '不支持的平台', 400, 'bad_platform');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || '')) ? String(req.body.date) : todayCN();
    if (articleBusy.has(platform)) return fail(res, meta.name + '正在发布中，请稍候', 409, 'busy');
    articleBusy.add(platform);
    const startedAt = new Date().toISOString();
    try {
      const r = await yixiaoer.publishDailyArticle(date, [meta.yx]);
      const first = (r.results || [])[0] || {};
      appendArticleRecord({
        at: new Date().toISOString(),
        startedAt,
        platform,
        name: meta.name,
        date,
        title: r.title || '',
        ok: Boolean(r.ok),
        taskSetId: first.taskSetId || '',
        accountName: first.accountName || '',
        error: first.error || '',
      });
      if (!r.ok) {
        return res.status(500).json({
          ok: false,
          error: '发布失败：' + String(first.error || (r.results || []).map((x) => x.error).filter(Boolean).join('；') || '未知错误').slice(0, 200),
          data: { result: r },
        });
      }
      return data(res, { platform, name: meta.name, result: r });
    } catch (e) {
      appendArticleRecord({ at: new Date().toISOString(), startedAt, platform, name: meta.name, date, title: '', ok: false, error: String(e?.message || e).slice(0, 200) });
      return fail(res, (e?.message || '发布失败').slice(0, 240), 500, e?.code || 'publish_failed');
    } finally {
      articleBusy.delete(platform);
    }
  });

  /** 视频号：立即发一条（trigger 既有浏览器自动发布脚本） */
  app.post('/api/auto-publish/channels/publish', async (req, res) => {
    const user = requireAdmin(req, res);
    if (!user) return;
    const account = String(req.body?.account || 'day') === 'night' ? 'night' : 'day';
    const script = path.join(ROOT, 'scripts', 'channels-browser-publish.py');
    if (!exists(script)) return fail(res, '视频号自动发布脚本不存在', 400, 'no_script');
    if (channelBusy.has(account)) return fail(res, '该账号正在发布中，请稍候', 409, 'busy');
    channelBusy.add(account);
    try {
      const { stdout } = await execFileAsync('python3', [script, '--account', account, '--max-publish', '1'], {
        cwd: ROOT,
        timeout: 480000,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      const line = String(stdout || '')
        .split('\n')
        .reverse()
        .find((l) => l.startsWith('BROWSER_PUBLISH_RESULT '));
      let result = null;
      if (line) {
        try {
          result = JSON.parse(line.slice('BROWSER_PUBLISH_RESULT '.length));
        } catch {
          /* ignore */
        }
      }
      return data(res, { account, result, output: String(stdout || '').slice(-600) });
    } catch (err) {
      const out = String(err?.stdout || '');
      const line = out.split('\n').reverse().find((l) => l.startsWith('BROWSER_PUBLISH_RESULT '));
      let result = null;
      if (line) {
        try {
          result = JSON.parse(line.slice('BROWSER_PUBLISH_RESULT '.length));
        } catch {
          /* ignore */
        }
      }
      return res.status(500).json({ ok: false, error: '发布失败：' + (err?.message || '脚本异常').slice(0, 160), data: { result, output: out.slice(-600) } });
    } finally {
      channelBusy.delete(account);
    }
  });

  /** 小红书 / 抖音：启动登录（后台运行脚本，页面轮询状态并展示二维码） */
  app.post('/api/auto-publish/social/login', (req, res) => {
    const user = requireAdmin(req, res);
    if (!user) return;
    const platform = String(req.body?.platform || '');
    if (!['xiaohongshu', 'douyin'].includes(platform)) return fail(res, '不支持的平台', 400, 'bad_platform');
    const script = path.join(ROOT, 'scripts', platform === 'xiaohongshu' ? 'xhs-login.py' : 'douyin-login.py');
    if (!exists(script)) return fail(res, (platform === 'xiaohongshu' ? '小红书' : '抖音') + '登录脚本尚未安装', 400, 'no_script');
    const base = socialBase(platform);
    const stFile = path.join(base, 'login-status.json');
    const st = readJson(stFile, {}) || {};
    const runningStatuses = ['starting', 'waiting', 'scanned', 'refreshing', 'code_requested'];
    if (loginRunning.has(platform) || (runningStatuses.includes(String(st.status || '')) && fileAgeMs(stFile) < 150000)) {
      return data(res, { started: false, running: true });
    }
    try {
      fs.mkdirSync(base, { recursive: true });
      // 清掉旧二维码，避免页面展示上一轮已失效的码
      try {
        fs.rmSync(path.join(base, 'login-qr.png'), { force: true });
      } catch {
        /* ignore */
      }
      const outFd = fs.openSync(path.join(base, 'login-run.log'), 'a');
      const child = spawn('python3', [script], {
        cwd: ROOT,
        detached: true,
        stdio: ['ignore', outFd, outFd],
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      loginRunning.add(platform);
      child.on('exit', () => loginRunning.delete(platform));
      child.unref();
      return data(res, { started: true });
    } catch (err) {
      loginRunning.delete(platform);
      return fail(res, '启动登录失败：' + (err?.message || '未知错误'), 500, 'spawn_failed');
    }
  });

  /** 小红书 / 抖音：把今天的一条短视频发到对应平台 */
  app.post('/api/auto-publish/social/publish', async (req, res) => {
    const user = requireAdmin(req, res);
    if (!user) return;
    const platform = String(req.body?.platform || '');
    if (!['xiaohongshu', 'douyin'].includes(platform)) return fail(res, '不支持的平台', 400, 'bad_platform');
    const index = Number(req.body?.index) || 0;
    const script = path.join(ROOT, 'scripts', 'social-publish.py');
    if (!exists(script)) return fail(res, '该平台发布脚本尚未安装', 400, 'no_script');
    const status = socialStatus(platform);
    if (!status.loggedIn) return fail(res, '请先扫码登录' + status.name + '，再发布', 400, 'login_required');
    const ledger = readJson(path.join(DATA_DIR, 'wechat-channels', 'ledger.json'), {}) || {};
    const today = todayCN();
    const items = ((ledger.days || {})[today] || {}).items || [];
    const it = items.find((x) => Number(x.index) === index);
    const pkgDir = it && (it.stageDir || it.dir || '');
    if (!it || !pkgDir) return fail(res, '今天没有这条视频', 404, 'not_found');
    const video = path.join(pkgDir, 'video.mp4');
    if (!exists(video)) return fail(res, '视频文件不存在', 404, 'no_video');
    if (socialBusy.has(platform)) return fail(res, status.name + '正在发布中，请稍候', 409, 'busy');
    socialBusy.add(platform);
    const title = clip(it.title || it.listingTitle || '', platform === 'xiaohongshu' ? 20 : 30);
    const desc = clip(it.description || it.intro || it.title || '', 1000);
    const cover = path.join(pkgDir, 'cover.png');
    const startedAt = new Date().toISOString();
    try {
      const { stdout } = await execFileAsync(
        'python3',
        [script, '--platform', platform === 'xiaohongshu' ? 'xhs' : 'douyin', '--video', video, '--title', title, '--desc', desc, '--cover', exists(cover) ? cover : ''],
        { cwd: ROOT, timeout: 420000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
      );
      const line = String(stdout || '')
        .split('\n')
        .reverse()
        .find((l) => l.startsWith('SOCIAL_PUBLISH_RESULT '));
      let result = null;
      if (line) {
        try {
          result = JSON.parse(line.slice('SOCIAL_PUBLISH_RESULT '.length));
        } catch {
          /* ignore */
        }
      }
      if (!result) result = { ok: false, status: 'unknown', error: '未收到发布结果' };
      appendSocialRecord({
        at: new Date().toISOString(),
        startedAt,
        platform,
        index,
        title,
        ok: Boolean(result.ok),
        status: result.status || '',
        url: result.url || '',
        error: result.error || '',
      });
      if (!result.ok) return res.status(500).json({ ok: false, error: result.error || '发布失败', data: { result } });
      return data(res, { platform, index, result });
    } catch (err) {
      const out = String(err?.stdout || '');
      const line = out.split('\n').reverse().find((l) => l.startsWith('SOCIAL_PUBLISH_RESULT '));
      let result = null;
      if (line) {
        try {
          result = JSON.parse(line.slice('SOCIAL_PUBLISH_RESULT '.length));
        } catch {
          /* ignore */
        }
      }
      const errMsg = (result && result.error) || err?.message || '发布失败';
      appendSocialRecord({
        at: new Date().toISOString(),
        startedAt,
        platform,
        index,
        title,
        ok: false,
        status: (result && result.status) || 'error',
        url: '',
        error: String(errMsg).slice(0, 200),
      });
      return res.status(500).json({ ok: false, error: '发布失败：' + String(errMsg).slice(0, 160), data: { result, output: out.slice(-600) } });
    } finally {
      socialBusy.delete(platform);
    }
  });
}
