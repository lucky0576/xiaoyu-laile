// 广告位配置（流量主）逻辑测试
// 跑法：node tests/ads-config.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const tmpDir = path.join(process.cwd(), '.tmp-ads-test-' + process.pid);
fs.mkdirSync(tmpDir, { recursive: true });
process.on('exit', () => { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ } });
process.env.DATA_DIR = tmpDir;

const { default: adsSvc, AD_SLOT_DEFS } = await import('../src/services/ads.js');

test('默认关闭时前端拿不到任何广告位', () => {
  const pub = adsSvc.adsConfigPublic();
  assert.equal(pub.enabled, false);
  assert.deepEqual(pub.slots, {});
});

test('保存配置：百度联盟代码 / 360 代码 / AdSense 单元', () => {
  const saved = adsSvc.saveAdsSettings({
    enabled: true,
    adsenseClient: 'ca-pub-1234567890123456',
    slots: {
      home_mid: { enabled: true, provider: 'baidu', height: 150, code: '<script src="//example.com/baidu.js"></script>' },
      home_bottom: { enabled: true, provider: 'adsense', adsenseSlot: '1234567890', height: 120 },
      detail_bottom: { enabled: false, provider: '360', code: '<script>void 0</script>' },
    },
  });
  assert.equal(saved.enabled, true);
  assert.equal(saved.slots.length, AD_SLOT_DEFS.length);
  const pub = adsSvc.adsConfigPublic();
  assert.equal(pub.enabled, true);
  assert.ok(pub.slots.home_mid, '已开启且填了代码的百度广告位应返回');
  assert.equal(pub.slots.home_mid.provider, 'baidu');
  assert.equal(pub.slots.home_mid.height, 150);
  assert.ok(pub.slots.home_bottom, 'AdSense 客户端+广告单元齐全时应返回');
  assert.equal(pub.slots.home_bottom.adsenseSlot, '1234567890');
  assert.equal(pub.slots.detail_bottom, undefined, '未启用的广告位不能下发');
});

test('缺代码 / 缺 AdSense ID 的广告位不会下发', () => {
  adsSvc.saveAdsSettings({
    enabled: true,
    adsenseClient: 'ca-pub-1234567890123456',
    slots: {
      home_mid: { enabled: true, provider: 'baidu', code: '' },
      home_bottom: { enabled: true, provider: 'adsense', adsenseSlot: '' },
      detail_bottom: { enabled: true, provider: '360', code: 'ok' },
    },
  });
  const pub = adsSvc.adsConfigPublic();
  assert.deepEqual(Object.keys(pub.slots), ['detail_bottom']);
});

test('非法格式直接报错，不静默存坏配置', () => {
  assert.throws(() => adsSvc.saveAdsSettings({ enabled: true, adsenseClient: 'pub-123' }), /ca-pub-/);
  assert.throws(() => adsSvc.saveAdsSettings({
    enabled: true,
    adsenseClient: 'ca-pub-1234567890123456',
    slots: { home_bottom: { enabled: true, provider: 'adsense', adsenseSlot: 'abc' } },
  }), /数字/);
});

test('总开关关闭后公开配置清空', () => {
  adsSvc.saveAdsSettings({
    enabled: false,
    adsenseClient: 'ca-pub-1234567890123456',
    slots: { home_mid: { enabled: true, provider: 'baidu', code: 'x' } },
  });
  assert.deepEqual(adsSvc.adsConfigPublic(), { enabled: false, adsenseClient: '', slots: {} });
});

test('未知 provider 归一为 off，不展示', () => {
  adsSvc.saveAdsSettings({ enabled: true, slots: { home_mid: { enabled: true, provider: 'hack', code: 'x' } } });
  assert.equal(adsSvc.adsConfigPublic().slots.home_mid, undefined);
  const admin = adsSvc.adminAdsSettings();
  assert.equal(admin.slots.find((s) => s.id === 'home_mid').provider, 'off');
});
