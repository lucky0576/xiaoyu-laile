/**
 * GEO 平台注册表测试
 *
 * 为什么值得测：这份表是「能不能测某平台」的唯一依据。
 * 若把文心/元宝误标成 available，页面会勾上、诊断会调一个不存在的模型，
 * 客户看到的是一份"0 有效题"的报告——那是误判，比报错更糟。
 *
 * 跑法：node tests/geo-platforms.test.mjs
 */

import assert from 'node:assert/strict';
import { GEO_PLATFORMS, platformsPublic, findPlatform, resolvePlatforms } from '../src/data/geo-platforms.js';

const results = [];
const test = (name, fn) => {
  try { fn(); results.push(true); console.log(`✔ ${name}`); }
  catch (e) { results.push(false); console.log(`✖ ${name}\n   ${e.message}`); }
};

test('平台表非空', () => {
  assert.ok(Array.isArray(GEO_PLATFORMS) && GEO_PLATFORMS.length >= 5);
});

test('必填字段齐全、id 唯一', () => {
  const seen = new Set();
  for (const p of GEO_PLATFORMS) {
    for (const k of ['id', 'name', 'vendor', 'model', 'available', 'note']) {
      assert.ok(p[k] !== undefined, `${p.id || p.name} 缺字段 ${k}`);
    }
    assert.ok(!seen.has(p.id), `id 重复：${p.id}`);
    seen.add(p.id);
  }
});

test('available=true 的必须有 model（否则会调空模型）', () => {
  for (const p of GEO_PLATFORMS.filter((x) => x.available)) {
    assert.ok(String(p.model || '').trim().length > 0, `${p.name} 标了可用但没写模型`);
  }
});

test('available=false 的要写清原因（note 不为空）', () => {
  for (const p of GEO_PLATFORMS.filter((x) => !x.available)) {
    assert.ok(String(p.note || '').trim().length >= 6, `${p.name} 标了不可用但没写原因`);
  }
});

test('覆盖用户点名的平台：豆包 / DeepSeek / 文心 / 千问 / Kimi / 元宝', () => {
  const names = GEO_PLATFORMS.map((p) => p.name);
  const must = ['豆包', 'DeepSeek', '文心一言', '通义千问', 'Kimi', '腾讯元宝'];
  for (const m of must) assert.ok(names.includes(m), `缺平台：${m}`);
});

test('platformsPublic 的 available 与表一致', () => {
  const pub = platformsPublic();
  const expect = GEO_PLATFORMS.filter((p) => p.available).map((p) => p.id);
  assert.deepEqual(pub.available, expect);
  assert.deepEqual(pub.defaultIds, expect);
});

test('resolvePlatforms：不传 → 全部可用平台', () => {
  const got = resolvePlatforms();
  assert.equal(got.length, GEO_PLATFORMS.filter((p) => p.available).length);
});

test('resolvePlatforms：传不可用平台 → 被过滤掉（不假装能测）', () => {
  const got = resolvePlatforms(['ernie', 'yuanbao', 'doubao']);
  assert.equal(got.length, 1);
  assert.equal(got[0].id, 'doubao');
});

test('resolvePlatforms：传未知 id → 空数组（路由层据此报 400）', () => {
  assert.equal(resolvePlatforms(['nope']).length, 0);
});

test('resolvePlatforms：去重', () => {
  const got = resolvePlatforms(['doubao', 'doubao', 'deepseek']);
  assert.equal(got.length, 2);
});

test('findPlatform 能按 id 取到、未知 id 返回 null', () => {
  assert.equal(findPlatform('kimi').name, 'Kimi');
  assert.equal(findPlatform('nope'), null);
});

const failed = results.filter((x) => !x).length;
console.log(`\n通过 ${results.length - failed} 项，失败 ${failed} 项`);
process.exit(failed ? 1 : 0);
