// 多平台分发引擎纯函数测试（不联网）
// 跑法：node tests/distribution.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PLATFORMS, loadPublishedItems, buildPack, buildAllPacks, buildWeChatArticle,
  maskPhones, filterItems, siteOrigin,
} from '../src/services/distribution.js';

const sample = {
  type: 'listings', typeLabel: '信息/项目', id: 'l_test_1',
  title: '山东东营 200MW 渔光互补光伏电站 EPC 总承包招标（8.6亿元）',
  summary: '合作方式：EPC · 金额：8.6亿元 · 规模：200MW · 地点：东营市',
  body: '项目位于山东省东营市垦利区，利用 4200 亩坑塘水面建设渔光互补光伏电站。\n联系人：张工 13800001234 微信：zhang_energy\n' + '详细内容。'.repeat(200),
  sourceName: '小鱼来了', sourceUrl: 'https://www.xiaoyulaile.icu/#/detail/l_test_1',
  publishedAt: '2026-12-20T07:43:19.003Z', tags: ['光伏', 'EPC', '招标'],
};

test('平台清单：8 个平台，只有公众号可 API 自动推草稿', () => {
  assert.equal(PLATFORMS.length, 8);
  const api = PLATFORMS.filter((p) => p.canApi).map((p) => p.id);
  assert.deepEqual(api, ['wechat']);
  for (const p of PLATFORMS) {
    assert.ok(p.name && p.entryUrl, p.id);
    assert.ok(p.titleMax > 0 && p.bodyMax > 0, p.id);
  }
});

test('全量内容：四类都已发布内容全部纳入', () => {
  const items = loadPublishedItems();
  assert.ok(items.length >= 280, '当前应有 280+ 条已发布内容，实际 ' + items.length);
  const byType = {};
  for (const it of items) byType[it.type] = (byType[it.type] || 0) + 1;
  for (const t of ['listings', 'news', 'hz_notices', 'kfq_news']) {
    assert.ok((byType[t] || 0) > 0, '缺少类型 ' + t);
  }
});

test('手机号打码：所有平台正文都不出现未打码手机号', () => {
  assert.equal(maskPhones('联系张工 13800001234'), '联系张工 138****1234');
  for (const p of PLATFORMS) {
    const pack = buildPack(sample, p.id);
    const all = pack.title + '\n' + pack.body + '\n' + (pack.html || '');
    assert.ok(!/1[3-9]\d{9}/.test(all), p.id + ' 仍有未打码手机号');
  }
});

test('平台格式限制：标题/正文不超上限', () => {
  for (const p of PLATFORMS) {
    const pack = buildPack(sample, p.id);
    assert.ok(pack.title.length <= p.titleMax, p.id + ' 标题超长 ' + pack.title.length + '/' + p.titleMax);
    assert.ok(pack.body.length <= p.bodyMax, p.id + ' 正文超长 ' + pack.body.length + '/' + p.bodyMax);
    assert.ok(pack.body.length > 0, p.id + ' 正文为空');
  }
  const xhs = buildPack(sample, 'xiaohongshu');
  assert.ok(xhs.title.length <= 20);
  assert.ok(xhs.body.length <= 1000);
  assert.ok(xhs.tags.length <= 10);
});

test('公众号文章：内联样式 HTML + 摘要 ≤120 + 阅读原文指向站内', () => {
  const art = buildWeChatArticle(sample);
  assert.ok(art.title.length <= 64);
  assert.ok(art.digest.length <= 120);
  assert.ok(art.html.includes('style='));
  assert.equal(art.content_source_url, sample.sourceUrl);
  assert.ok(!art.html.includes('13800001234'));
});

test('确定性：同一输入同一条内容两次生成完全一致', () => {
  assert.deepEqual(buildAllPacks(sample), buildAllPacks(sample));
});

test('筛选与站内地址：type/q 过滤可用，公众号原文链接用站点域名', () => {
  assert.ok(siteOrigin().startsWith('http'));
  assert.deepEqual(filterItems([sample], { type: 'news' }), []);
  assert.equal(filterItems([sample], { q: '渔光互补' }).length, 1);
});
