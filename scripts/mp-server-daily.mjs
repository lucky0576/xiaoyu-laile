#!/usr/bin/env node
/**
 * 【在服务器上运行】每日自动出稿 + 推草稿（不依赖任何本地机器）
 *
 * 为什么要有它：本地的定时任务只有在 DSH 应用运行时才会执行，
 * 机器没开/应用没起就整场缺席（2026-12-23 就是这么漏的）。
 * 服务器 24 小时在线，把这件事交给它，就再也不用人肉补。
 *
 * 它做的事：
 *   ① 用 Asia/Shanghai 算今天
 *   ② 查草稿箱：今天这个号已经推过 → 直接退出（幂等）
 *   ③ 出稿：node scripts/mp-issue-8.mjs --date=<今天> --force
 *   ④ 推送：node scripts/mp-draft-push-server.mjs --bundle=data/mp-8/<今天> --account=<号>
 *   ⑤ 把结果写成一行日志（cron 会追加到 /var/log/xyll-mp.log）
 *
 * 用法：
 *   node scripts/mp-server-daily.mjs                     # 订阅号，今天，幂等
 *   node scripts/mp-server-daily.mjs --account=service --tag=service
 *   node scripts/mp-server-daily.mjs --force             # 忽略「今天已推过」
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.weixin.qq.com';
/*
 * 认「自己的稿子」用标题特征，而不是「今天有没有草稿」。
 * 2026-12-24 的教训：08:30 有另一个来源推的稿（标题没有前缀），
 * 只按日期判断会把它当成自己的，于是整天不再出稿。
 */
const OUR_PREFIX = /^(招投标|政策|项目|招商|供需|活动|科技|赛事|资讯|主理人|服务商|代理业务|关于小鱼来了|场景|大厂入驻|大厂与园区项目)｜/;

const argv = process.argv.slice(2);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};
const has = (n) => argv.includes(`--${n}`);

const account = arg('account', 'sub');
const tag = arg('tag', account === 'service' ? 'service' : '');
const force = has('force');
const date = arg('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const outName = tag ? `${date}-${tag}` : date;
const outDir = path.join(ROOT, 'data', 'mp-8', outName);

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);

/* ---------------- 凭据 ---------------- */
async function readEnv() {
  const out = {};
  for (const f of ['/opt/xiaoyu-laile/.secrets.env', '/opt/xiaoyu-laile/.env', path.join(ROOT, '.env')]) {
    try {
      for (const line of (await fs.readFile(f, 'utf8')).split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
        if (m && out[m[1]] === undefined) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    } catch { /* 没有就算了 */ }
  }
  return out;
}
const env = await readEnv();
const KEYS = account === 'service'
  ? ['WECHAT_APP_ID', 'WECHAT_APP_SECRET']
  : ['WECHAT_SUB_APP_ID', 'WECHAT_SUB_APP_SECRET'];
const PRESET = { sub: 'wxe9a1951ac87f77bc', service: 'wx459bd0c44dac2d28' };
const appid = env[KEYS[0]] || PRESET[account];
const secret = env[KEYS[1]];
if (!secret) {
  log(`✗ 缺凭据 ${KEYS[1]}，无法判断有没有推过、也推不了。`);
  process.exit(1);
}

/* ---------------- ① 幂等检查 ---------------- */
async function draftsToday() {
  const tk = await (await fetch(`${API}/cgi-bin/stable_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
    signal: AbortSignal.timeout(20000),
  })).json();
  if (!tk.access_token) throw new Error(`token 失败 ${tk.errcode} ${tk.errmsg}`);
  const r = await (await fetch(`${API}/cgi-bin/draft/batchget?access_token=${tk.access_token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offset: 0, count: 20, no_content: 1 }),
    signal: AbortSignal.timeout(25000),
  })).json();
  if (r.errcode) throw new Error(`batchget 失败 ${r.errcode} ${r.errmsg}`);
  const ours = [];
  const others = [];
  for (const it of r.item || []) {
    const d = new Date((it.update_time || 0) * 1000 + 8 * 3600e3).toISOString().slice(0, 10);
    if (d !== date) continue;
    const news = (it.content && it.content.news_item) || [];
    const titles = news.map((a) => String(a.title || ''));
    const prefixed = titles.filter((t) => OUR_PREFIX.test(t)).length;
    const rec = {
      mediaId: it.media_id,
      count: news.length,
      prefixed,
      time: new Date((it.update_time || 0) * 1000).toLocaleString('zh-CN'),
      firstTitle: titles[0] || '',
    };
    // 一条消息 8 篇 + 至少 5 篇带我们的前缀 → 认定是我们的稿
    if (news.length === 8 && prefixed >= 5) ours.push(rec);
    else others.push(rec);
  }
  return { ours, others };
}

if (!force) {
  try {
    const { ours, others } = await draftsToday();
    if (others.length) {
      log(`今天另有 ${others.length} 条非本系统草稿（无前缀），不影响本次出稿：`,
        others.map((o) => `${o.time}/${o.count}篇/${o.firstTitle.slice(0, 18)}`).join(' | '));
    }
    if (ours.length) {
      log(`今天（${date}）${account === 'service' ? '服务号' : '订阅号'}已有本系统草稿 ${ours.length} 条 →`, JSON.stringify(ours[0]), '跳过');
      process.exit(0);
    }
    log(`今天（${date}）还没有本系统的稿 → 开始出稿`);
  } catch (e) {
    log(`幂等检查失败（${e.message}）→ 按「没推过」继续`);
  }
}

/* ---------------- ② 出稿 ---------------- */
/*
 * 两个号的定位不同（用户 2026-12-23）：
 *   订阅号 = 追每天新增的项目 + 快到期的提醒
 *   服务号 = 本周精选（近 7 天窗口），偏深度
 * 所以这里按账号传对应的 profile，不要在 cron 里重复写。
 */
const profile = account === 'service' ? 'service' : 'sub';
const genArgs = [path.join(ROOT, 'scripts', 'mp-issue-8.mjs'), `--date=${date}`, '--force', `--profile=${profile}`];
if (tag) genArgs.push(`--tag=${tag}`);
log('出稿：', genArgs.slice(1).join(' '));
try {
  const { stdout } = await execFileAsync(process.execPath, genArgs, { cwd: ROOT, maxBuffer: 8e6, timeout: 300000 });
  console.log(stdout.trim().split('\n').slice(-12).join('\n'));
} catch (e) {
  log('✗ 出稿失败：', (e.stdout || e.message || '').split('\n').slice(-4).join(' | '));
  process.exit(1);
}

/* ---------------- ③ 推送 ---------------- */
log('推送：', `--bundle=${outDir} --account=${account}`);
try {
  const { stdout } = await execFileAsync(
    process.execPath,
    [path.join(ROOT, 'scripts', 'mp-draft-push-server.mjs'), `--bundle=${outDir}`, `--account=${account}`],
    { cwd: ROOT, maxBuffer: 8e6, timeout: 600000 },
  );
  console.log(stdout.trim().split('\n').slice(-6).join('\n'));
} catch (e) {
  log('✗ 推送失败：', (e.stdout || '') + (e.stderr || e.message || ''));
  process.exit(1);
}

log(`✓ 完成：${date} ${account === 'service' ? '服务号' : '订阅号'} 已进草稿箱`);
