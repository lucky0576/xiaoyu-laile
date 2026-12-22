/**
 * GEO 分发渠道清单 · 数据完整性测试
 *
 * 这份清单会被页面渲染、也会被人工照着注册平台，所以结构必须稳定：
 * 少一个字段页面就崩一列，id 重复会让「我的进度」互相覆盖。
 *
 * 跑法：node tests/geo-channels.test.mjs
 */

import assert from 'node:assert/strict';
import { GEO_CHANNELS, CHANNEL_CATS, channelStats, channelsByCat } from '../src/data/geo-channels.js';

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

test('清单非空且数量合理', () => {
  assert.ok(Array.isArray(GEO_CHANNELS), '应导出数组');
  assert.ok(GEO_CHANNELS.length >= 20, `至少 20 个平台，实际 ${GEO_CHANNELS.length}`);
});

test('每个平台都有必填字段', () => {
  const need = ['id', 'name', 'cat', 'register', 'cost', 'link', 'publish', 'index', 'priority', 'note', 'verified'];
  for (const c of GEO_CHANNELS) {
    for (const k of need) {
      assert.ok(c[k] !== undefined && c[k] !== '', `${c.id || c.name} 缺字段 ${k}`);
    }
  }
});

test('id 不重复', () => {
  const seen = new Set();
  for (const c of GEO_CHANNELS) {
    assert.ok(!seen.has(c.id), `id 重复：${c.id}`);
    seen.add(c.id);
  }
});

test('cat 必须在分类表里', () => {
  for (const c of GEO_CHANNELS) {
    assert.ok(CHANNEL_CATS[c.cat], `${c.id} 的分类 ${c.cat} 不在 CHANNEL_CATS 里`);
  }
});

test('枚举值合法', () => {
  const ok = {
    link: ['yes', 'no', 'limited', 'unknown'],
    publish: ['api', 'auto', 'manual'],
    index: ['high', 'mid', 'low'],
    verified: ['pending', 'verified'],
  };
  for (const c of GEO_CHANNELS) {
    for (const [k, allowed] of Object.entries(ok)) {
      assert.ok(allowed.includes(c[k]), `${c.id} 的 ${k}=${c[k]} 不合法`);
    }
    assert.ok([1, 2, 3].includes(c.priority), `${c.id} 的 priority 应是 1/2/3`);
    assert.ok(Number.isFinite(c.effort) && c.effort >= 0, `${c.id} 的 effort 应是非负数字`);
  }
});

test('标 verified 的必须有核验日期', () => {
  for (const c of GEO_CHANNELS) {
    if (c.verified === 'verified') {
      assert.match(String(c.verifiedAt || ''), /^\d{4}-\d{2}-\d{2}$/, `${c.id} 标了已核验但没写 verifiedAt`);
    }
  }
});

test('统计口径自洽', () => {
  const st = channelStats();
  assert.equal(st.total, GEO_CHANNELS.length);
  assert.equal(st.verified + st.pending, st.total);
  assert.equal(st.auto, GEO_CHANNELS.filter((c) => c.publish === 'api').length);
  assert.equal(st.free, GEO_CHANNELS.filter((c) => c.cost === '免费').length);
});

test('按分类分组不丢条目', () => {
  const by = channelsByCat();
  const sum = Object.values(by).reduce((n, list) => n + list.length, 0);
  assert.equal(sum, GEO_CHANNELS.length);
});

test('至少覆盖「自有 / 问答 / 自媒体」三类（GEO 的三个主战场）', () => {
  const by = channelsByCat();
  for (const cat of ['own', 'qa', 'media']) {
    assert.ok((by[cat] || []).length > 0, `缺分类 ${cat}`);
  }
});

test('自有阵地里的两个公众号都已核验（我们实际跑通了 API 推送）', () => {
  const own = GEO_CHANNELS.filter((c) => c.cat === 'own');
  const subs = own.find((c) => c.id === 'mp-sub');
  const svc = own.find((c) => c.id === 'mp-service');
  assert.ok(subs && subs.verified === 'verified', '订阅号应标为已核验');
  assert.ok(svc && svc.verified === 'verified', '服务号应标为已核验');
});

const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
process.exit(failed.length ? 1 : 0);
