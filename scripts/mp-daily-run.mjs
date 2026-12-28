#!/usr/bin/env node
/**
 * 订阅号「一条命令」：出稿 → 打包 → 推送
 *
 * 背景：本地出口 IP 天天变，微信接口会报 40164；服务器 IP 110.40.188.37 是长期加白的。
 * 所以流程是「本地生成 → 打包 → 交给服务器推」。
 * 如果本机恰好也在白名单，会自动走本地直推，省一步。
 *
 * 用法：
 *   node scripts/mp-daily-run.mjs                       # 今天
 *   node scripts/mp-daily-run.mjs --date=2026-12-22     # 指定日期
 *   node scripts/mp-daily-run.mjs --force               # 覆盖当天已生成的
 *   node scripts/mp-daily-run.mjs --local               # 只试本地直推
 *   node scripts/mp-daily-run.mjs --pack-only           # 只出包，不推
 *   node scripts/mp-daily-run.mjs --remote              # 尝试自动 scp+ssh 到服务器推送
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const has = (n) => argv.includes(`--${n}`);
const arg = (n, d = '') => {
  const hit = argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`));
  if (!hit) return d;
  const i = hit.indexOf('=');
  return i === -1 ? '1' : hit.slice(i + 1);
};

const todayCn = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const date = arg('date') || todayCn;
const account = arg('account', 'sub');
/*
 * --tag：产物后缀，用来区分两个号。
 *   订阅号（每天）：data/mp-8/<date>
 *   服务号（每周一）：data/mp-8/<date>-service
 * 两个号共用同一份台账，所以内容天然不重复。
 */
const tag = arg('tag', account === 'service' ? 'service' : '');
const outName = tag ? `${date}-${tag}` : date;
const force = has('force');
const packOnly = has('pack-only');
const localOnly = has('local');
const remote = has('remote');
/*
 * --if-missing：幂等模式。先问服务器「今天这个号推过了吗」，
 * 推过就什么都不做，没推才继续。
 *
 * 为什么需要：定时任务只在应用开着的时候才会执行。2026-12-23 的 09:30
 * 那一次就因为机器/应用没在跑而整场缺席，晚上还得人手补。
 * 有了它，可以一天挂多次（09:30 / 20:00），先到先推，后来的自动跳过。
 */
const ifMissing = has('if-missing');
const HOST = arg('host', '110.40.188.37');
const SSH_USER = arg('ssh-user', 'root');

const run = (args, opts = {}) => execFileAsync(process.execPath, args, { cwd: ROOT, maxBuffer: 8e6, ...opts });

function banner(t) {
  console.log(`\n${'='.repeat(58)}\n${t}\n${'='.repeat(58)}`);
}

/* ---------------------- ⓞ 幂等检查（--if-missing） ---------------------- */
async function alreadyPushedToday() {
  const today = date;
  try {
    const { stdout } = await execFileAsync(
      'ssh',
      ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', `${SSH_USER}@${HOST}`,
        `node /opt/xiaoyu-laile/scripts/mp-draft-status.mjs ${account} ${today}`],
      { timeout: 40000, maxBuffer: 4e6 },
    );
    /*
     * 服务器脚本返回 JSON：{ ok, ours:[], others:[] }
     * ok 的依据是「8 篇 + 至少 5 篇标题带我们的前缀」，而不是「今天有没有草稿」——
     * 2026-12-24 就是被 08:30 另一来源的稿骗掉了整天。
     */
    const line = stdout.trim().split('\n').filter(Boolean).pop() || '{}';
    const st = JSON.parse(line);
    if (st.others && st.others.length) {
      console.log(`  今天另有 ${st.others.length} 条非本系统草稿（无前缀），忽略`);
    }
    return st.ok === true;
  } catch (e) {
    console.log(`  幂等检查失败（${(e.message || '').split('\n')[0]}），按「没推过」处理`);
    return false;
  }
}

/* ------------------------- ① 出稿 ------------------------- */
if (ifMissing) {
  banner(`ⓞ 幂等检查（${date} / ${account === 'service' ? '服务号' : '订阅号'}）`);
  if (await alreadyPushedToday()) {
    console.log(`今天已经推过 ${date} 的稿子，跳过。`);
    process.exit(0);
  }
  console.log('今天还没推过 → 继续出稿推送');
}

banner(`① 出稿（${date}）`);
const outDir = path.join(ROOT, 'data', 'mp-8', outName);
const exists = await fs.access(path.join(outDir, 'articles.json')).then(() => true).catch(() => false);

if (exists && !force) {
  console.log('已存在当天稿件，跳过生成（要重出加 --force）');
} else {
const genArgs = [path.join(ROOT, 'scripts', 'mp-issue-8.mjs'), `--date=${date}`];
if (tag) genArgs.push(`--tag=${tag}`);
/*
 * 必须把 account 翻译成 profile（2026-12-28 踩过）：
 * 只传 --tag=service 而不传 --profile，生成器会用默认的订阅号规则，
 * 结果是「订阅号格式的内容被推进服务号」。两个号的板块结构完全不同，不能只靠目录名区分。
 */
genArgs.push(`--profile=${account === 'service' ? 'service' : 'sub'}`);
  if (force || exists) genArgs.push('--force');
  const { stdout } = await run(genArgs);
  const tail = stdout.trim().split('\n').slice(-10).join('\n');
  console.log(tail);
}

const payload = JSON.parse(await fs.readFile(path.join(outDir, 'articles.json'), 'utf8'));
console.log(`\n共 ${payload.articles.length} 篇：`);
payload.articles.forEach((a, i) => console.log(`  ${i + 1}. ${a.title}`));

/* ------------------------- ② 本地试推 ------------------------- */
let pushedLocally = false;
if (!packOnly) {
  banner('② 本地直推（试一下白名单是否已包含本机）');
  try {
    const { stdout } = await run([
      path.join(ROOT, 'scripts', 'mp-push-8.mjs'),
      `--dir=data/mp-8/${outName}`, `--account=${account}`,
    ]);
    console.log(stdout.trim().split('\n').slice(-4).join('\n'));
    pushedLocally = stdout.includes('草稿已建');
  } catch (e) {
    const msg = `${e.stdout || ''}${e.stderr || ''}`;
    if (msg.includes('40164')) console.log('本机 IP 不在白名单（40164）→ 转服务器推送');
    else console.log(`本地直推失败：${msg.split('\n').slice(0, 3).join(' ')}`);
  }
}

if (pushedLocally) {
  banner('完成');
  console.log('草稿已进公众号草稿箱，去后台预览确认。');
  process.exit(0);
}
if (localOnly) process.exit(1);

/* ------------------------- ③ 打包 ------------------------- */
banner('③ 打包（文章 + 图片 + 服务器端脚本）');
const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'xyll-d8-'));
await fs.mkdir(path.join(stage, 'bundle'), { recursive: true });
await fs.copyFile(path.join(outDir, 'articles.json'), path.join(stage, 'bundle', 'articles.json'));
await fs.cp(path.join(outDir, 'images'), path.join(stage, 'bundle', 'images'), { recursive: true });
await fs.copyFile(path.join(ROOT, 'scripts', 'mp-draft-push-server.mjs'), path.join(stage, 'mp-draft-push-server.mjs'));

const tarball = path.join(ROOT, `draft-8-server-${outName}.tar.gz`);
await fs.rm(tarball, { force: true });
await execFileAsync('tar', ['-czf', tarball, '-C', stage, '.'], { maxBuffer: 4e6 });
const size = (await fs.stat(tarball)).size;
console.log(`包：${path.basename(tarball)}（${(size / 1024).toFixed(0)} KB）`);
await fs.rm(stage, { recursive: true, force: true });

/* ------------------------- ④ 服务器推送 ------------------------- */
banner('④ 推送');
const sshTarget = `${SSH_USER}@${HOST}`;
const remoteDir = `/tmp/draft-${outName}`;
const remoteCmd = `mkdir -p ${remoteDir} && tar xzf /tmp/${path.basename(tarball)} -C ${remoteDir} && cd /opt/xiaoyu-laile && node ${remoteDir}/mp-draft-push-server.mjs --bundle=${remoteDir}/bundle --account=${account}`;

async function sshWorks() {
  try {
    await execFileAsync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', sshTarget, 'true'], { timeout: 20000 });
    return true;
  } catch {
    return false;
  }
}

if (remote) {
  if (await sshWorks()) {
    console.log(`免密登录可用，自动上传并推送 → ${sshTarget}`);
    await execFileAsync('scp', ['-o', 'BatchMode=yes', tarball, `${sshTarget}:/tmp/`], { timeout: 180000 });
    console.log('上传完成，开始远程推送…');
    const child = spawn('ssh', ['-o', 'BatchMode=yes', sshTarget, remoteCmd], { stdio: 'inherit' });
    child.on('exit', (code) => {
      console.log(code === 0 ? '\n✓ 服务器推送完成，去公众号草稿箱看。' : `\n✗ 远程执行失败（exit ${code}）`);
      process.exit(code === 0 ? 0 : 1);
    });
  } else {
    console.log(`无法免密登录 ${sshTarget}（本机 SSH 密钥未被授权）→ 请手工执行下面两步：`);
  }
} else {
  console.log('要自动推送加 --remote（需要本机能免密 SSH 到服务器）；否则手工执行下面两步：');
}

if (!remote || !(await sshWorks())) {
  console.log(`
  第 1 步（本机）：
    scp "${tarball}" ${sshTarget}:/tmp/

  第 2 步（服务器）：
    mkdir -p ${remoteDir} && tar xzf /tmp/${path.basename(tarball)} -C ${remoteDir}
    cd /opt/xiaoyu-laile && node ${remoteDir}/mp-draft-push-server.mjs --bundle=${remoteDir}/bundle --account=${account}

  看到「✓ 草稿已建」就成功了，去公众号后台草稿箱预览。
`);
}
