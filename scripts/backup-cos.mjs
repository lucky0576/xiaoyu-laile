#!/usr/bin/env node
/**
 * 备份上传到腾讯云 COS
 *
 * 不引 SDK，自己算 XML API 的签名（v5），少一个依赖少一处坑。
 * 依赖环境变量或 .env：
 *   COS_SECRET_ID      访问密钥 SecretId
 *   COS_SECRET_KEY     访问密钥 SecretKey
 *   COS_BUCKET         bucket 名（含 appid，如 xyll-1250000000）
 *   COS_REGION         地域，如 ap-shanghai
 *   COS_PREFIX         可选，对象前缀，默认 xyll-backup
 *
 * 用法：
 *   node scripts/backup-cos.mjs <本地文件>           上传单个文件
 *   node scripts/backup-cos.mjs --latest            上传 backups/daily 里最新一份
 *   node scripts/backup-cos.mjs --prune 30          顺带删掉 30 天前的远端对象
 *   node scripts/backup-cos.mjs --list              列出远端现有对象
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../src/config.js';

const API = 'https://{bucket}.cos.{region}.myqcloud.com';

function loadEnv() {
  const get = (k) => process.env[k] || '';
  return {
    secretId: get('COS_SECRET_ID'),
    secretKey: get('COS_SECRET_KEY'),
    bucket: get('COS_BUCKET'),
    region: get('COS_REGION'),
    prefix: (get('COS_PREFIX') || 'xyll-backup').replace(/\/+$/, ''),
  };
}

function hmacSha1(key, data) {
  return crypto.createHmac('sha1', key).update(data).digest('hex');
}
function sha1(data) {
  return crypto.createHash('sha1').update(data).digest('hex');
}

/**
 * COS 签名（q-sign-algorithm=sha1）
 */
function sign({ secretId, secretKey }, { method, pathname, host }) {
  const now = Math.floor(Date.now() / 1000);
  const keyTime = `${now};${now + 3600}`;
  const signKey = hmacSha1(secretKey, keyTime);

  // 参与签名的头只有 host
  const headerList = 'host';
  const httpHeaders = `host=${encodeURIComponent(host).toLowerCase()}`;
  // 参与签名的 URL 参数为空
  const urlParamList = '';
  const httpParameters = '';

  const stringToSign = [
    method.toLowerCase(),
    pathname,
    httpParameters,
    httpHeaders,
    '',
  ].join('\n');

  const signature = hmacSha1(signKey, stringToSign);

  return [
    'q-sign-algorithm=sha1',
    `q-ak=${secretId}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    `q-header-list=${headerList}`,
    `q-url-param-list=${urlParamList}`,
    `q-signature=${signature}`,
  ].join('&');
}

function buildUrl(cfg, key) {
  const host = `${cfg.bucket}.cos.${cfg.region}.myqcloud.com`;
  const pathname = '/' + key.split('/').map(encodeURIComponent).join('/');
  return { host, pathname, url: `https://${host}${pathname}` };
}

async function putObject(cfg, localFile, remoteKey) {
  const buf = await fs.readFile(localFile);
  const { host, pathname, url } = buildUrl(cfg, remoteKey);
  const auth = sign(cfg, { method: 'put', pathname, host });

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(buf.length),
    },
    body: buf,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`上传失败 HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  return { url, size: buf.length };
}

async function listObjects(cfg, max = 1000) {
  const host = `${cfg.bucket}.cos.${cfg.region}.myqcloud.com`;
  const pathname = '/';
  const now = Math.floor(Date.now() / 1000);
  const keyTime = `${now};${now + 3600}`;
  const signKey = hmacSha1(cfg.secretKey, keyTime);
  const stringToSign = ['get', '/', '', `host=${encodeURIComponent(host).toLowerCase()}`, ''].join('\n');
  const signature = hmacSha1(signKey, stringToSign);
  const auth = [
    'q-sign-algorithm=sha1',
    `q-ak=${cfg.secretId}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    'q-url-param-list=',
    `q-signature=${signature}`,
  ].join('&');

  const res = await fetch(`https://${host}/?max-keys=${max}`, {
    headers: { Authorization: auth, Host: host },
  });
  if (!res.ok) throw new Error(`列举失败 HTTP ${res.status}`);
  const xml = await res.text();
  const keys = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
  const sizes = [...xml.matchAll(/<Size>(\d+)<\/Size>/g)].map((m) => Number(m[1]));
  return keys.map((k, i) => ({ key: k, size: sizes[i] || 0 }));
}

async function deleteObject(cfg, key) {
  const { host, pathname, url } = buildUrl(cfg, key);
  const auth = sign(cfg, { method: 'delete', pathname, host });
  const res = await fetch(url, { method: 'DELETE', headers: { Authorization: auth } });
  return res.ok;
}

async function latestDaily() {
  const dir = path.join(ROOT, 'backups', 'daily');
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.tar.gz'));
  if (!files.length) throw new Error('backups/daily 里没有备份文件');
  files.sort();
  return path.join(dir, files[files.length - 1]);
}

async function main() {
  const argv = process.argv.slice(2);
  const cfg = loadEnv();

  const missing = ['secretId', 'secretKey', 'bucket', 'region'].filter((k) => !cfg[k]);
  if (missing.length) {
    console.error('缺少配置：' + missing.join(', '));
    console.error('需要 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION');
    process.exit(2);
  }

  if (argv.includes('--list')) {
    const items = await listObjects(cfg);
    const total = items.reduce((n, i) => n + i.size, 0);
    console.log(`远端对象 ${items.length} 个，合计 ${(total / 1048576).toFixed(1)} MB`);
    for (const i of items.slice(-20)) {
      console.log(`  ${i.key}  ${(i.size / 1048576).toFixed(1)}MB`);
    }
    return;
  }

  let local;
  if (argv.includes('--latest')) {
    local = await latestDaily();
  } else {
    local = argv.find((a) => !a.startsWith('--'));
  }
  if (!local) {
    console.error('用法：node scripts/backup-cos.mjs <文件> | --latest | --list');
    process.exit(2);
  }

  const name = path.basename(local);
  const remoteKey = `${cfg.prefix}/daily/${name}`;
  const r = await putObject(cfg, local, remoteKey);
  console.log(`已上传 ${name}  ${(r.size / 1048576).toFixed(1)}MB`);
  console.log(`  ${r.url}`);

  // 保留策略
  const idx = argv.indexOf('--prune');
  if (idx >= 0) {
    const days = Number(argv[idx + 1] || 30);
    const cutoff = Date.now() - days * 864e5;
    const items = await listObjects(cfg);
    let removed = 0;
    for (const it of items) {
      const m = it.key.match(/xyll-db-(\d{8})-(\d{4})\.tar\.gz$/);
      if (!m) continue;
      const t = Date.parse(`${m[1].slice(0,4)}-${m[1].slice(4,6)}-${m[1].slice(6,8)}T${m[2].slice(0,2)}:${m[2].slice(2,4)}:00+08:00`);
      if (Number.isFinite(t) && t < cutoff) {
        if (await deleteObject(cfg, it.key)) removed += 1;
      }
    }
    console.log(`清理 ${days} 天前的远端备份：删除 ${removed} 个`);
  }
}

main().catch((e) => {
  console.error('失败：' + (e?.message || e));
  process.exit(1);
});
