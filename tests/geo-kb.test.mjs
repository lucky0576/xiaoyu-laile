// GEO 企业知识库 7 大模块测试（纯函数，不联网）
// 跑法：node tests/geo-kb.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import { templateKb } from '../src/services/geo-kb.js';
import { KB_DEFAULT, normalizeKB, kbScore } from '../public/geo/assets/geo.js';

test('模板覆盖 7 大模块字段，且不编造客户案例', () => {
  const kb = templateKb({ isAdmin: true });
  for (const k of Object.keys(KB_DEFAULT)) {
    if (k === 'updatedAt') continue;
    assert.ok(k in kb, '模板缺少字段 ' + k);
  }
  assert.equal(kb.brand, '杭州硕鱼科技有限公司');
  assert.equal(kb.shortName, '小鱼来了');
  assert.ok(kb.registeredAddress.includes('滨江区'));
  assert.ok(kb.phone);
  assert.ok(kb.products.length >= 3);
  assert.deepEqual(kb.cases, [], '没有真实客户案例时必须为空');
  assert.deepEqual(kb.honors, []);
});

test('七模块评分：模板得分 81；补齐全部字段满分 100', () => {
  const tpl = templateKb({ isAdmin: true });
  assert.equal(kbScore(tpl).score, 81);

  const full = {
    brand: '杭州硕鱼科技有限公司', shortName: '小鱼来了', aliases: ['小鱼来了'],
    registeredAddress: '地址', officeAddress: '', phone: '0571-1', site: 'https://x', city: '杭州',
    intro: '给杭州中小企业做 GEO 的服务商，固定模型可复测。',
    industry: 'GEO 优化', serviceAreas: '杭州', audience: '中小企业', priceRange: '1 万/年',
    serviceProcess: '诊断 -> 交付', keywords: ['GEO优化 | P0 | DeepSeek、豆包'], competitors: ['同行A'],
    products: [{ name: '基础包', desc: '说明', price: '12800' }], advantages: '固定模型可复测', guarantee: '不承诺位次',
    faqs: ['GEO 能保证第一名吗？ | 不承诺固定排名位次，只承诺可验收指标。'],
    painSolutions: ['信息分散 | 搭建统一知识库 | 诊断复测'],
    boundaries: '适用于杭州本地企业', forbiddenClaims: '不使用保证排名第一等表述',
    quals: ['执照'], honors: ['ISO'], ip: ['软著'], endorsements: ['协会'],
    cases: ['某客户 | 痛点 | 方案 | 提升 50%'],
    officialAccounts: ['公众号'], platforms: ['地图'], slogan: '口号', extra: '简介',
  };
  const s = kbScore(full);
  assert.equal(s.score, 100);
  assert.equal(s.items.length, 29);
});

test('旧版知识库迁移：缺字段自动补齐、类型归一化', () => {
  const old = {
    brand: '老公司', industry: '老行业', city: '杭州', site: 'https://old',
    aliases: ['老名'], competitors: [], products: [{ name: '产品A', desc: '描述', price: '100' }],
    quals: ['ISO9001'], cases: ['案例一'],
  };
  const kb = normalizeKB(old);
  assert.equal(kb.version, 2);
  assert.equal(kb.brand, '老公司');
  assert.deepEqual(kb.honors, []);
  assert.deepEqual(kb.officialAccounts, []);
  assert.ok(kb.products[0].name === '产品A');
  const s = kbScore(kb);
  assert.ok(s.score > 0 && s.score < 100);
});
