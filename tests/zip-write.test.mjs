/**
 * ZIP 打包器测试（批量下载用）
 *
 * 为什么值得单独测：自己写的 zip 编码如果 CRC 或偏移算错，
 * 文件能下载但解压报「压缩包损坏」，用户在 Windows 上一句话也看不懂。
 * 这里用项目自带的 readZip 做往返校验，再做一次「已知 CRC」对照。
 *
 * 跑法：node tests/zip-write.test.mjs
 */

import assert from 'node:assert/strict';
import { createZip, crc32, uniqueNames, estimateZipSize } from '../src/lib/zip-write.js';
import { readZip, isZip } from '../src/lib/zip.js';

const results = [];
const test = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
    console.log(`✔ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`✖ ${name}\n   ${err.message}`);
  }
};

test('CRC32 与标准值一致（"abc" = 352441c2）', () => {
  assert.equal(crc32(Buffer.from('abc')).toString(16), '352441c2');
  assert.equal(crc32(Buffer.from('')).toString(16), '0');
});

test('打出来的包能被 readZip 认出来', () => {
  const zip = createZip([{ name: 'a.txt', data: Buffer.from('hello') }]);
  assert.ok(isZip(zip), 'isZip 应为 true');
});

test('往返解压内容逐字节一致', () => {
  const payload = Buffer.from('VIDEO-'.repeat(500));
  const zip = createZip([{ name: 'v.mp4', data: payload }]);
  const back = readZip(zip);
  assert.equal(back.length, 1);
  assert.equal(back[0].name, 'v.mp4');
  assert.equal(Buffer.compare(back[0].data, payload), 0);
});

test('中文与特殊字符文件名可用', () => {
  const zip = createZip([
    { name: '小鱼来了-短视频-2026-12-26.zip', data: Buffer.from('x') },
    { name: 'a/b:c*d?.mp4', data: Buffer.from('y') },   // 非法字符应被替换
  ]);
  const back = readZip(zip);
  assert.equal(back.length, 2);
  assert.ok(back[0].name.includes('小鱼来了'));
  assert.ok(!back[1].name.includes('/'), '路径分隔符应被替换掉');
  assert.ok(!back[1].name.includes(':'), '冒号应被替换掉');
});

test('多条目顺序与数量正确', () => {
  const items = Array.from({ length: 5 }, (_, i) => ({ name: `v${i}.mp4`, data: Buffer.from(`data${i}`) }));
  const back = readZip(createZip(items));
  assert.equal(back.length, 5);
  back.forEach((f, i) => assert.equal(f.name, `v${i}.mp4`));
});

test('空包也是合法 zip', () => {
  const zip = createZip([]);
  assert.ok(isZip(zip));
  assert.equal(readZip(zip).length, 0);
});

test('同名文件自动加序号，避免互相覆盖', () => {
  const out = uniqueNames(['a.mp4', 'a.mp4', 'A.MP4', 'b.mp4']);
  assert.equal(out[0], 'a.mp4');
  assert.equal(out[1], 'a(1).mp4');
  assert.equal(out[2], 'A(2).MP4');
  assert.equal(out[3], 'b.mp4');
});

test('体积估算接近真实（store 模式）', () => {
  const sizes = [1000, 2000];
  const real = createZip([
    { name: 'a.mp4', data: Buffer.alloc(1000, 1) },
    { name: 'b.mp4', data: Buffer.alloc(2000, 2) },
  ]).length;
  assert.ok(Math.abs(estimateZipSize(sizes) - real) < 200, `估算偏差过大：估 ${estimateZipSize(sizes)} 实 ${real}`);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
process.exit(failed.length ? 1 : 0);
