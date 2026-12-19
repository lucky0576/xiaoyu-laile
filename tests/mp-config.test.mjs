// 公众号双号凭据存储的可测部分（只读 + 参数校验，不写库）
// 跑法：node tests/mp-config.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import mpConfig from '../src/services/mp-config.js';

test('账号元信息覆盖服务号与订阅号', () => {
  assert.deepEqual(Object.keys(mpConfig.MP_ACCOUNT_META).sort(), ['service', 'sub']);
  for (const a of Object.values(mpConfig.MP_ACCOUNT_META)) {
    assert.ok(a.name && a.role && a.contentRule, '每个号都要有名称/用途/群发规则');
    assert.ok(a.envIdKey.startsWith('WECHAT_'), '要能告诉用户缺哪个环境变量');
  }
});

test('对外状态绝不包含 AppSecret', () => {
  const list = mpConfig.accountsPublic();
  assert.equal(list.length, 2);
  for (const a of list) {
    assert.equal(a.appSecret, undefined, 'AppSecret 不能出现在对外结构里');
    assert.equal(typeof a.configured, 'boolean');
    assert.equal(typeof a.secretSet, 'boolean');
    // 打码后不能是可用的完整 AppID
    if (a.appIdMasked) assert.ok(a.appIdMasked.includes('****'), 'AppID 必须打码');
  }
});

test('有 AppID 没 AppSecret 时标记 needSecret（最常见的半配置）', () => {
  const eff = mpConfig.effectiveCreds('sub');
  if (eff && eff.appId && !eff.appSecret) {
    const sub = mpConfig.accountsPublic().find((x) => x.account === 'sub');
    assert.equal(sub.needSecret, true);
    assert.equal(sub.configured, false, '缺 Secret 不算配置完成');
  }
});

test('未知账号一律拒绝，不会静默写错', () => {
  assert.throws(() => mpConfig.saveAccount('wechat', { appId: 'x' }), (e) => e.code === 'bad_account');
  assert.throws(() => mpConfig.clearAccount('wechat'), (e) => e.code === 'bad_account');
  assert.equal(mpConfig.effectiveCreds('wechat'), null);
});

test('envPresence 只返回布尔，不泄露值', () => {
  const p = mpConfig.envPresence();
  assert.deepEqual(Object.keys(p).sort(), ['service', 'sub']);
  for (const v of Object.values(p)) assert.equal(typeof v, 'boolean');
});
