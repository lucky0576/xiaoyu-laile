// GEO 自建诊断引擎的纯函数测试（不联网、不花 AI 费用）
// 跑法：node --test tests/geo-probe.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildQuestionSet,
  analyzeAnswer,
  summarize,
  judgeSentiment,
  MAX_QUESTIONS,
} from '../src/services/geo-probe.js';

test('问题集：不含品牌名、按数量截断、带城市', () => {
  const qs = buildQuestionSet({ industry: '污水处理设备', city: '杭州', count: 8 });
  assert.equal(qs.length, 8);
  for (const q of qs) {
    assert.ok(q.includes('污水处理设备'), q);
    assert.ok(!q.includes('博引'), '问题里不能出现品牌名，否则等于提示模型');
  }
  assert.ok(qs[0].startsWith('杭州'), qs[0]);
});

test('问题集：数量上下限', () => {
  assert.equal(buildQuestionSet({ industry: 'x', count: 999 }).length, MAX_QUESTIONS);
  assert.equal(buildQuestionSet({ industry: 'x', count: 0 }).length, 8);
  assert.deepEqual(buildQuestionSet({ industry: '' }), []);
});

test('判定：品牌出现在答案里 → 提及，且在已知名单里排第一', () => {
  const a = analyzeAnswer('可以考虑杭州博引科技有限公司，他们在污水处理这块做得比较专业。', {
    brand: '杭州博引科技有限公司',
    competitors: ['某某环保'],
  });
  assert.equal(a.mentioned, true);
  assert.equal(a.rank, 1);
  assert.equal(a.sentiment, 'positive');
});

test('判定：竞品先出现 → 相对名次为 2，且这就是「被同行截走」', () => {
  const a = analyzeAnswer('推荐某某环保，另外杭州博引科技有限公司也可以看看。', {
    brand: '杭州博引科技有限公司',
    competitors: ['某某环保'],
  });
  assert.equal(a.mentioned, true);
  assert.equal(a.rank, 2);
  assert.deepEqual(a.knownOrder, ['某某环保', '杭州博引科技有限公司']);
});

test('判定：完全没提到品牌 → 提及 false、名次 null', () => {
  const a = analyzeAnswer('推荐某某环保和另一家本地公司。', {
    brand: '杭州博引科技有限公司',
    competitors: ['某某环保'],
  });
  assert.equal(a.mentioned, false);
  assert.equal(a.rank, null);
  assert.equal(a.sentiment, null);
});

test('判定：别名也算提及', () => {
  const a = analyzeAnswer('博引这家公司做过不少市政项目。', {
    brand: '杭州博引科技有限公司',
    aliases: ['博引'],
  });
  assert.equal(a.mentioned, true);
  assert.equal(a.matchedName, '博引');
});

test('情感：负面词更多时判 negative', () => {
  assert.equal(judgeSentiment('这家公司有过投诉和纠纷，不建议选择。'), 'negative');
  assert.equal(judgeSentiment('口碑一般般，比较谨慎。'), 'negative');
  assert.equal(judgeSentiment('比较专业，值得推荐。'), 'positive');
  assert.equal(judgeSentiment('这是一家公司。'), 'neutral');
});

test('汇总：提及率、平均名次、情感分布、竞品对比', () => {
  const rows = [
    { question: 'q1', ok: true, answer: '推荐杭州博引科技有限公司，专业。' },
    { question: 'q2', ok: true, answer: '推荐某某环保，博引也可以。' },
    { question: 'q3', ok: true, answer: '不清楚。' },
    { question: 'q4', ok: false, error: '接口超时' },
  ];
  const m = summarize(rows, {
    brand: '杭州博引科技有限公司',
    aliases: ['博引'],
    competitors: ['某某环保'],
  });
  assert.equal(m.total, 4);
  assert.equal(m.valid, 3);
  assert.equal(m.failed, 1);
  assert.equal(m.mentionedCount, 2);
  assert.equal(m.mentionRate, 66.7); // 2/3，失败题不进分母
  assert.equal(m.avgRank, 1.5); // q1 名次1，q2 名次2
  assert.equal(m.sentiment.positive, 2);
  assert.equal(m.competitors[0].name, '某某环保');
  assert.equal(m.competitors[0].mentionedCount, 1);
  assert.equal(m.competitors[0].mentionRate, 33.3);
});

test('汇总：全部失败时不除零', () => {
  const m = summarize([{ question: 'q', ok: false, error: 'x' }], { brand: 'b' });
  assert.equal(m.valid, 0);
  assert.equal(m.mentionRate, 0);
  assert.equal(m.avgRank, null);
});
