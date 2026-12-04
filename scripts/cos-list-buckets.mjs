#!/usr/bin/env node
/**
 * 用当前 .env 里的 COS 密钥列出账号下所有存储桶
 *
 * 目的：用户只知道 SecretId/SecretKey，不知道 Bucket 名和 Region。
 * 腾讯云的 GET Service 接口能直接列出来，省得让用户去控制台翻。
 *
 * 用法：node scripts/cos-list-buckets.mjs
 */
import crypto from 'node:crypto';

import fs from 'node:fs';
import path from 'node:path';

/* .env 里有中文注释和特殊字符，直接 source 会炸，自己按行解析 */
function loadEnvFile() {
  const file = path.join(process.cwd(), '.env');
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

const env = { ...loadEnvFile(), ...process.env };
const id = env.COS_SECRET_ID || '';
const key = env.COS_SECRET_KEY || '';

if (!id || !key) {
  console.error('缺 COS_SECRET_ID / COS_SECRET_KEY');
  process.exit(2);
}

const hmac = (k, d) => crypto.createHmac('sha1', k).update(d).digest('hex');

function authFor(method, pathname, host) {
  const now = Math.floor(Date.now() / 1000);
  const keyTime = `${now};${now + 3600}`;
  const signKey = hmac(key, keyTime);
  const stringToSign = [
    method.toLowerCase(),
    pathname,
    '',
    `host=${encodeURIComponent(host).toLowerCase()}`,
    '',
  ].join('\n');
  const sig = hmac(signKey, stringToSign);
  return [
    'q-sign-algorithm=sha1',
    `q-ak=${id}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    'q-url-param-list=',
    `q-signature=${sig}`,
  ].join('&');
}

const host = 'service.cos.myqcloud.com';
const res = await fetch(`https://${host}/`, {
  headers: { Authorization: authFor('get', '/', host), Host: host },
});

const xml = await res.text();
console.log(`HTTP ${res.status}`);

if (res.status !== 200) {
  console.log(xml.slice(0, 1200));
  process.exit(1);
}

const names = [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((m) => m[1]);
const locs = [...xml.matchAll(/<Location>([^<]+)<\/Location>/g)].map((m) => m[1]);

if (!names.length) {
  console.log('该账号下还没有存储桶，需要先创建一个');
  process.exit(0);
}

console.log(`共 ${names.length} 个存储桶：`);
names.forEach((n, i) => {
  console.log(`  ${n}   地域: ${locs[i] || '未知'}`);
});
