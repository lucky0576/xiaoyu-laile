#!/usr/bin/env node
/**
 * 从腾讯云 COS 一键恢复数据
 *
 * 设计原则：宁可恢复失败，也不能把现在能用的数据弄坏。
 *
 * 流程：
 *   1. 列远端备份 / 或指定某一份
 *   2. 下载到临时目录
 *   3. 【校验】gzip 完整性 + 每个 JSON 能否解析 + 关键集合条数
 *   4. 【快照】把当前 data/ 打到 backups/safety/pre-restore-<时间>/
 *   5. 【停服务】systemctl stop
 *   6. 【替换】解压覆盖 data/collections（可选含 uploads）
 *   7. 【起服务】
 *   8. 【体检】健康检查 + 关键接口
 *   9. 任何一步失败 → 自动回滚到第 4 步的快照
 *
 * 用法：
 *   node scripts/restore-from-cos.mjs --list
 *   node scripts/restore-from-cos.mjs --check --latest        只下载校验，不动线上
 *   node scripts/restore-from-cos.mjs --restore --latest      真恢复（会二次确认）
 *   node scripts/restore-from-cos.mjs --restore xyll-db-20261204-1342.tar.gz
 *   node scripts/restore-from-cos.mjs --rollback <快照目录名>
 *
 * 参数：
 *   --yes          跳过二次确认（自动化场景用）
 *   --with-uploads 连 data/uploads 一起恢复（仅 full 备份有）
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import COS from 'cos-nodejs-sdk-v5';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data');
const COLLECTIONS = path.join(DATA, 'collections');
const SAFETY = path.join(ROOT, 'backups', 'safety');
const TMP = path.join(ROOT, 'backups', '.restore-tmp');
const SERVICE = 'xiaoyu-laile';
const HEALTH = 'http://127.0.0.1:8787/api/health';

/* ---------------- 配置 ---------------- */

function loadEnv() {
  const file = path.join(ROOT, '.env');
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[k] = v;
  }
  return out;
}

const env = { ...loadEnv(), ...process.env };
const cfg = {
  secretId: env.COS_SECRET_ID || '',
  secretKey: env.COS_SECRET_KEY || '',
  bucket: env.COS_BUCKET || '',
  region: env.COS_REGION || '',
  prefix: (env.COS_PREFIX || 'xyll-backup').replace(/^\/+|\/+$/g, ''),
};

const cos = new COS({ SecretId: cfg.secretId, SecretKey: cfg.secretKey });

const getBucket = (a) => new Promise((r, j) => cos.getBucket(a, (e, d) => (e ? j(e) : r(d))));
const getObject = (a) => new Promise((r, j) => cos.getObject(a, (e, d) => (e ? j(e) : r(d))));

/* ---------------- 工具 ---------------- */

function log(msg) {
  console.log(msg);
}
function ok(msg) {
  console.log('  ✅ ' + msg);
}
function warn(msg) {
  console.log('  ⚠  ' + msg);
}
function bad(msg) {
  console.log('  ❌ ' + msg);
}

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe', ...opts });
}

function serviceActive() {
  try {
    return sh('systemctl', ['is-active', SERVICE]).trim() === 'active';
  } catch {
    return false;
  }
}

function healthOk() {
  try {
    const out = sh('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '5', HEALTH]);
    return out.trim() === '200';
  } catch {
    return false;
  }
}

function waitHealth(sec = 25) {
  for (let i = 0; i < sec; i++) {
    if (healthOk()) return i + 1;
    sh('sleep', ['1']);
  }
  return 0;
}

/* ---------------- 远端操作 ---------------- */

async function listRemote() {
  const d = await getBucket({
    Bucket: cfg.bucket,
    Region: cfg.region,
    Prefix: `${cfg.prefix}/`,
    MaxKeys: 1000,
  });
  return (d.Contents || [])
    .filter((o) => String(o.Key).endsWith('.tar.gz'))
    .map((o) => ({
      key: o.Key,
      name: String(o.Key).split('/').pop(),
      size: Number(o.Size || 0),
      at: o.LastModified,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function pickRemote(cliFile) {
  const items = await listRemote();
  if (!items.length) throw new Error('COS 上没有备份文件');
  if (cliFile && cliFile !== '--latest') {
    const hit = items.find((i) => i.name === cliFile || i.key === cliFile || i.name.includes(cliFile));
    if (!hit) throw new Error(`COS 上找不到 ${cliFile}`);
    return hit;
  }
  return items[items.length - 1];
}

/* ---------------- 校验 ---------------- */

/**
 * 校验一个备份包是否可恢复。
 * 返回 { files: [{name, count}], ok }
 */
function verifyArchive(file) {
  // ① gzip 完整性
  try {
    sh('gzip', ['-t', file]);
  } catch {
    throw new Error('gzip 校验失败：压缩包损坏');
  }

  // ② 解到临时目录
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  sh('tar', ['-xzf', file, '-C', TMP]);

  // ③ 每个 JSON 都要能解析
  const collDir = path.join(TMP, 'data', 'collections');
  if (!fs.existsSync(collDir)) throw new Error('备份里没有 data/collections');

  const files = [];
  let broken = 0;
  for (const f of fs.readdirSync(collDir)) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(collDir, f);
    try {
      const v = JSON.parse(fs.readFileSync(full, 'utf8'));
      const n = Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0;
      files.push({ name: f, count: n });
    } catch {
      broken++;
    }
  }
  if (broken) throw new Error(`${broken} 个 JSON 损坏，拒绝恢复`);

  // ④ 关键集合必须非空
  const critical = ['users.json', 'listings.json'];
  for (const c of critical) {
    const hit = files.find((f) => f.name === c);
    if (!hit) throw new Error(`备份缺少关键集合 ${c}`);
    if (hit.count === 0) throw new Error(`备份里 ${c} 是空的，拒绝恢复（会清空线上数据）`);
  }

  return { files, collDir };
}

/* ---------------- 快照与回滚 ---------------- */

function snapshotCurrent(tag) {
  fs.mkdirSync(SAFETY, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dir = path.join(SAFETY, `${tag}-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });

  const tar = path.join(dir, 'data-collections.tar.gz');
  sh('tar', ['-czf', tar, '-C', ROOT, 'data/collections']);
  return dir;
}

function rollbackFrom(snapshotDir) {
  const tar = path.join(snapshotDir, 'data-collections.tar.gz');
  if (!fs.existsSync(tar)) throw new Error('快照文件不存在：' + tar);
  sh('tar', ['-xzf', tar, '-C', ROOT]);
  log(`  已回滚到快照 ${path.basename(snapshotDir)}`);
}

/* ---------------- 主流程 ---------------- */

async function main() {
  const argv = process.argv.slice(2);
  const has = (f) => argv.includes(f);
  const val = (f) => {
    const i = argv.indexOf(f);
    return i >= 0 ? argv[i + 1] : '';
  };

  if (!cfg.secretId || !cfg.secretKey || !cfg.bucket || !cfg.region) {
    console.error('缺少 COS 配置（COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION）');
    process.exit(2);
  }

  /* ---- 列远端 ---- */
  if (has('--list')) {
    const items = await listRemote();
    log(`COS 上共 ${items.length} 份备份：`);
    for (const i of items) {
      log(`  ${i.name}  ${(i.size / 1048576).toFixed(1)}MB  ${i.at}`);
    }
    return;
  }

  /* ---- 回滚到已有快照 ---- */
  const rb = val('--rollback');
  if (rb) {
    const dir = path.join(SAFETY, rb);
    if (!fs.existsSync(dir)) throw new Error('快照不存在：' + dir);
    log(`回滚到 ${dir}`);
    if (serviceActive()) {
      log('  停服务…');
      sh('systemctl', ['stop', SERVICE]);
    }
    rollbackFrom(dir);
    log('  起服务…');
    sh('systemctl', ['start', SERVICE]);
    const t = waitHealth();
    if (t) ok(`服务已恢复（${t}s）`);
    else bad('服务未恢复健康，请人工检查');
    return;
  }

  const target = await pickRemote(val('--restore') || (has('--check') ? '--latest' : ''));

  log('');
  log('════════════════════════════════════════');
  log('  选中备份：' + target.name);
  log(`  大小 ${(target.size / 1048576).toFixed(1)}MB   时间 ${target.at}`);
  log('════════════════════════════════════════');
  log('');

  /* ---- 下载 ---- */
  fs.mkdirSync(path.join(ROOT, 'backups'), { recursive: true });
  const localFile = path.join(ROOT, 'backups', '.restore-src.tar.gz');
  log('① 从 COS 下载…');
  await getObject({
    Bucket: cfg.bucket,
    Region: cfg.region,
    Key: target.key,
    Output: fs.createWriteStream(localFile),
  });
  ok(`已下载 ${(fs.statSync(localFile).size / 1048576).toFixed(1)}MB`);
  log('');

  /* ---- 校验 ---- */
  log('② 校验备份完整性…');
  const v = verifyArchive(localFile);
  ok(`gzip 完好，${v.files.length} 个集合全部可解析`);
  const show = v.files.filter((f) => ['users.json', 'listings.json', 'contacts.json'].includes(f.name));
  for (const f of show) log(`     ${f.name}: ${f.count} 条`);
  log('');

  if (has('--check')) {
    ok('校验通过。加 --restore 执行真正的恢复。');
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.rmSync(localFile, { force: true });
    return;
  }

  if (!has('--restore')) {
    log('这是校验模式。要真正恢复请加 --restore');
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.rmSync(localFile, { force: true });
    return;
  }

  /* ---- 二次确认 ---- */
  if (!has('--yes')) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const ans = await rl.question(
      `\n即将用 ${target.name} 覆盖线上数据，当前数据会先快照到 backups/safety/。\n输入 yes 继续：`,
    );
    rl.close();
    if (ans.trim().toLowerCase() !== 'yes') {
      log('已取消');
      fs.rmSync(TMP, { recursive: true, force: true });
      fs.rmSync(localFile, { force: true });
      return;
    }
  }

  /* ---- 快照当前数据 ---- */
  log('');
  log('③ 快照当前数据（出问题自动回滚用）…');
  const snapDir = snapshotCurrent('pre-restore');
  ok('快照：' + path.relative(ROOT, snapDir));

  const wasRunning = serviceActive();
  let swapped = false;

  try {
    /* ---- 停服务 ---- */
    log('');
    log('④ 停服务…');
    if (wasRunning) sh('systemctl', ['stop', SERVICE]);
    // 等进程真正退出，避免内存回写覆盖我们刚换的文件
    sh('sleep', ['2']);
    ok('已停止');

    /* ---- 替换 ---- */
    log('');
    log('⑤ 替换数据…');
    fs.mkdirSync(COLLECTIONS, { recursive: true });
    // 先清掉旧的 json，避免备份里没有的集合残留
    for (const f of fs.readdirSync(COLLECTIONS)) {
      if (f.endsWith('.json')) fs.rmSync(path.join(COLLECTIONS, f), { force: true });
    }
    let n = 0;
    for (const f of fs.readdirSync(v.collDir)) {
      if (!f.endsWith('.json')) continue;
      fs.copyFileSync(path.join(v.collDir, f), path.join(COLLECTIONS, f));
      n++;
    }
    swapped = true;
    ok(`已恢复 ${n} 个集合`);

    /* ---- uploads ---- */
    if (has('--with-uploads')) {
      const up = path.join(TMP, 'data', 'uploads');
      if (fs.existsSync(up)) {
        const dst = path.join(DATA, 'uploads');
        fs.mkdirSync(dst, { recursive: true });
        sh('bash', ['-c', `cp -a "${up}/." "${dst}/"`]);
        ok('已恢复 uploads');
      } else {
        warn('备份里没有 uploads（daily 备份不含上传文件）');
      }
    }

    /* ---- 起服务 ---- */
    log('');
    log('⑥ 起服务…');
    sh('systemctl', ['start', SERVICE]);
    const t = waitHealth();
    if (!t) throw new Error('服务启动后健康检查失败');
    ok(`服务健康（${t}s）`);

    /* ---- 体检 ---- */
    log('');
    log('⑦ 数据体检…');
    const body = sh('curl', ['-s', '--max-time', '8', 'http://127.0.0.1:8787/api/listings?pageSize=1']);
    const j = JSON.parse(body);
    const total = j?.data?.total;
    ok(`列表接口可用，信息总数 ${total}`);

    log('');
    log('════════════════════════════════════════');
    log('  ✅ 恢复成功');
    log(`  备份来源：${target.name}`);
    log(`  恢复前快照：${path.relative(ROOT, snapDir)}`);
    log('  如需撤销：node scripts/restore-from-cos.mjs --rollback ' + path.basename(snapDir));
    log('════════════════════════════════════════');
  } catch (e) {
    bad('恢复过程中出错：' + (e?.message || e));
    if (swapped) {
      log('');
      log('  正在自动回滚…');
      try {
        if (serviceActive()) sh('systemctl', ['stop', SERVICE]);
        sh('sleep', ['1']);
        rollbackFrom(snapDir);
        sh('systemctl', ['start', SERVICE]);
        const t = waitHealth();
        if (t) ok(`已回滚并恢复服务（${t}s）`);
        else bad('回滚后服务仍未健康，请人工介入');
      } catch (e2) {
        bad('回滚也失败了：' + (e2?.message || e2));
        bad('请手工用 ' + snapDir + ' 恢复');
      }
    } else {
      log('  数据未被修改，服务状态：' + (serviceActive() ? '运行中' : '已停止'));
      if (wasRunning && !serviceActive()) {
        sh('systemctl', ['start', SERVICE]);
        log('  已重新拉起服务');
      }
    }
    process.exit(1);
  } finally {
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.rmSync(localFile, { force: true });
  }
}

main().catch((e) => {
  console.error('失败：' + (e?.message || e));
  process.exit(1);
});
