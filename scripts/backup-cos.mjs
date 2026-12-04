#!/usr/bin/env node
/**
 * 备份上传到腾讯云 COS
 *
 * 早期版本是自己算 q-sign-algorithm=sha1 签名，实际跑起来 SignatureDoesNotMatch
 * （GET Service 和 PUT Object 都失败，密钥本身没错）。
 * 改用官方 SDK，签名交给它处理，少一个踩坑点。
 *
 * 依赖：cos-nodejs-sdk-v5（服务器上 npm install --no-save 装过；
 *       加进 crontab 前建议 npm install --save 固化）
 *
 * 配置（.env）：
 *   COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION
 *   COS_PREFIX（可选，默认 xyll-backup）
 *
 * 用法：
 *   node scripts/backup-cos.mjs --latest        上传最新一份 daily 备份
 *   node scripts/backup-cos.mjs <文件路径>       上传指定文件
 *   node scripts/backup-cos.mjs --list          列出远端对象
 *   node scripts/backup-cos.mjs --prune 30      删除 30 天前的远端备份
 *   node scripts/backup-cos.mjs --latest --prune 30   上传 + 清理
 */
import fs from 'node:fs';
import path from 'node:path';
import COS from 'cos-nodejs-sdk-v5';

const ROOT = process.cwd();

/* .env 里有中文和特殊字符，自己解析，不要 source */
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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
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

const missing = ['secretId', 'secretKey', 'bucket', 'region'].filter((k) => !cfg[k]);
if (missing.length) {
  console.error('缺少配置：' + missing.join(', '));
  console.error('需要 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION');
  process.exit(2);
}

const cos = new COS({ SecretId: cfg.secretId, SecretKey: cfg.secretKey });

const putObject = (args) =>
  new Promise((resolve, reject) => {
    cos.putObject(args, (err, data) => (err ? reject(err) : resolve(data)));
  });

const getBucket = (args) =>
  new Promise((resolve, reject) => {
    cos.getBucket(args, (err, data) => (err ? reject(err) : resolve(data)));
  });

const deleteObject = (args) =>
  new Promise((resolve, reject) => {
    cos.deleteObject(args, (err, data) => (err ? reject(err) : resolve(data)));
  });

function latestDaily() {
  const dir = path.join(ROOT, 'backups', 'daily');
  if (!fs.existsSync(dir)) throw new Error('backups/daily 目录不存在');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.tar.gz')).sort();
  if (!files.length) throw new Error('backups/daily 里没有备份文件');
  return path.join(dir, files[files.length - 1]);
}

async function main() {
  const argv = process.argv.slice(2);

  /* ---- 列远端 ---- */
  if (argv.includes('--list')) {
    const data = await getBucket({
      Bucket: cfg.bucket,
      Region: cfg.region,
      Prefix: `${cfg.prefix}/`,
      MaxKeys: 1000,
    });
    const items = data.Contents || [];
    const total = items.reduce((n, o) => n + Number(o.Size || 0), 0);
    console.log(`远端对象 ${items.length} 个，合计 ${(total / 1048576).toFixed(1)} MB`);
    for (const o of items.slice(-20)) {
      console.log(`  ${o.Key}  ${(Number(o.Size) / 1048576).toFixed(1)}MB  ${o.LastModified}`);
    }
    return;
  }

  /* ---- 决定上传哪个文件 ---- */
  let local;
  if (argv.includes('--latest')) {
    local = latestDaily();
  } else {
    local = argv.find((a) => !a.startsWith('--'));
  }

  if (local) {
    const name = path.basename(local);
    const size = fs.statSync(local).size;
    const key = `${cfg.prefix}/daily/${name}`;
    await putObject({
      Bucket: cfg.bucket,
      Region: cfg.region,
      Key: key,
      Body: fs.createReadStream(local),
      ContentLength: size,
    });
    console.log(`已上传 ${name}  ${(size / 1048576).toFixed(1)}MB → cos://${cfg.bucket}/${key}`);
  }

  /* ---- 清理旧备份 ---- */
  const idx = argv.indexOf('--prune');
  if (idx >= 0) {
    const days = Number(argv[idx + 1] || 30);
    const cutoff = Date.now() - days * 864e5;
    const data = await getBucket({
      Bucket: cfg.bucket,
      Region: cfg.region,
      Prefix: `${cfg.prefix}/daily/`,
      MaxKeys: 1000,
    });
    let removed = 0;
    for (const o of data.Contents || []) {
      const m = String(o.Key).match(/xyll-db-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})\.tar\.gz$/);
      if (!m) continue;
      // 备份文件名里的时间按北京时间算
      const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00`);
      if (Number.isFinite(t) && t < cutoff) {
        await deleteObject({ Bucket: cfg.bucket, Region: cfg.region, Key: o.Key });
        console.log(`  已删除过期备份 ${o.Key}`);
        removed += 1;
      }
    }
    console.log(`清理 ${days} 天前的远端备份：删除 ${removed} 个`);
  }
}

main().catch((e) => {
  console.error('失败：' + (e?.message || e));
  process.exit(1);
});
