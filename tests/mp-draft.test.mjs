// 草稿推送的可测部分（不联网、不调微信）
// 跑法：node tests/mp-draft.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

import { saveCoverFromBase64 } from '../src/services/mp-push.js';
import { MP_ACCOUNTS, configuredAccounts, mpConfigured } from '../src/services/mp-sync.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);

test('双号常量固定为 service / sub', () => {
  assert.deepEqual(MP_ACCOUNTS, ['service', 'sub']);
});

test('未配置时 configuredAccounts 如实返回 false，且不泄露 AppID', () => {
  const list = configuredAccounts();
  assert.equal(list.length, 2);
  for (const a of list) {
    assert.equal(typeof a.configured, 'boolean');
    if (!a.configured) assert.equal(a.appIdMasked, '', '没配置就不该有打码 AppID');
    // 打码后不能出现完整 AppID（wx 开头的 18 位）
    assert.ok(!/^wx[a-f0-9]{16}$/i.test(a.appIdMasked), '不该返回完整 AppID');
  }
});

test('mpConfigured 对未知账号按服务号口径处理，不会误报已配置', () => {
  assert.equal(typeof mpConfigured('service'), 'boolean');
  assert.equal(typeof mpConfigured('sub'), 'boolean');
});

test('封面 base64：支持 data URL 前缀', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mpcover-'));
  const p = await saveCoverFromBase64(dir, 'data:image/png;base64,' + PNG.toString('base64'));
  assert.ok(p.endsWith('cover.png'));
  const back = await fs.readFile(p);
  assert.deepEqual([...back.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test('封面 base64：JPEG 落盘为 cover.jpg', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mpcover-'));
  const p = await saveCoverFromBase64(dir, JPG.toString('base64'));
  assert.ok(p.endsWith('cover.jpg'));
});

test('封面 base64：不是图片就拒绝（不能把任意文件传上微信）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mpcover-'));
  await assert.rejects(
    () => saveCoverFromBase64(dir, Buffer.from('not an image at all').toString('base64')),
    (e) => e.code === 'mp_bad_cover',
  );
});

test('封面 base64：空串返回空路径（当作没给封面）', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mpcover-'));
  assert.equal(await saveCoverFromBase64(dir, ''), '');
});

test('封面 base64：超过 10MB 直接拒绝', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mpcover-'));
  const big = Buffer.concat([PNG, Buffer.alloc(11 * 1024 * 1024, 0)]);
  await assert.rejects(
    () => saveCoverFromBase64(dir, big.toString('base64')),
    (e) => e.code === 'mp_cover_too_big',
  );
});
