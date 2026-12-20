// 个人 AI 人像 / 短视频设置 —— 纯逻辑与参数校验测试（不调用 ffmpeg）
// 跑法：node tests/short-video-profile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 用临时数据目录，避免测试碰到真实 data/
const tmpDir = path.join(process.cwd(), '.tmp-svp-test-' + process.pid);
fs.mkdirSync(tmpDir, { recursive: true });
process.on('exit', () => { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ } });
process.env.DATA_DIR = tmpDir;

const { default: svc, introTextFor, outroTextFor, publicProfile, SCENES, normalizeScene, sceneBackgroundPath } = await import('../src/services/short-video-profile.js');

test('介绍文案使用称呼并清理换行与引号', () => {
  const name = '卢云\n"测试"';
  const intro = introTextFor(name);
  const outro = outroTextFor(name);
  assert.ok(intro.includes('大家好，我是'));
  assert.ok(intro.includes('今天和你分享一条产业信息'));
  assert.ok(outro.includes('感谢观看'));
  assert.ok(!intro.includes('\n'), '不能带换行');
  assert.ok(!intro.includes('"'), '不能带引号');
  assert.ok(introTextFor('').includes('小鱼来了用户'), '空名称要有兜底');
});

test('称呼最长 20 字', () => {
  const long = '一二三四五六七八九十一二三四五六七八九十超出部分';
  const intro = introTextFor(long);
  assert.ok(intro.includes('一二三四五六七八九十一二三四五六七八九十'));
  assert.ok(!intro.includes('超出'));
});

test('publicProfile 返回前端需要的字段且不泄露服务器路径', () => {
  const p = publicProfile({
    displayName: '卢云',
    voiceGender: 'male',
    enabled: 1,
    photoFileId: 'f1',
    voiceFileId: 'f2',
    avatarFileId: 'f3',
    photoUrl: '/files/f1/a.jpg',
    voiceUrl: '/files/f2/v.webm',
    avatarUrl: '/files/f3/avatar.png',
    voiceDuration: 5.2,
    generatedAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    path: '/secret/server/path.jpg',
  });
  assert.equal(p.displayName, '卢云');
  assert.equal(p.voiceGender, 'male');
  assert.equal(p.enabled, true);
  assert.equal(p.avatarUrl, '/files/f3/avatar.png');
  assert.equal(p.voiceDuration, 5.2);
  assert.equal(p.hasPhoto, true);
  assert.equal(p.hasVoice, true);
  assert.ok(p.introText && p.outroText);
  assert.equal(p.path, undefined, '不能把服务器路径带给前端');
  assert.equal(publicProfile(null), null);
});

test('未登录、缺照片、缺语音都不会静默成功', async () => {
  await assert.rejects(() => svc.saveProfile({}), /请先登录/);
  await assert.rejects(() => svc.saveProfile({ user: { id: 'u1' }, displayName: '测试' }), /请上传个人形象照片/);
});

test('没有设置时 getActiveAvatar / deleteProfile 安全返回', () => {
  assert.equal(svc.getActiveAvatar('not-exist'), null);
  assert.equal(svc.getProfile('not-exist'), null);
  assert.equal(svc.deleteProfile('not-exist'), false);
});

test('生成人像时照片不存在会报错', async () => {
  await assert.rejects(
    () => svc.generateAvatarImage({ photoPath: path.join(tmpDir, 'nope.jpg'), outPath: path.join(tmpDir, 'out.png') }),
    /形象照片不存在/,
  );
});

test('场景列表包含用户要求的场景，且每个场景都有背景图', () => {
  const ids = SCENES.map((s) => s.id);
  for (const want of ['auto', 'subway', 'office', 'park', 'airport', 'street', 'cafe', 'meeting', 'mall', 'train', 'study']) {
    assert.ok(ids.includes(want), '缺少场景 ' + want);
  }
  for (const s of SCENES) {
    assert.ok(s.name, '场景要有名称');
    if (s.id === 'auto') continue;
    const p = path.join(process.cwd(), 'public', 'static', 'scenes', s.id + '.png');
    assert.ok(fs.existsSync(p), '缺少场景背景图：' + s.id);
    assert.ok(fs.statSync(p).size > 1000, '场景背景图不能为空：' + s.id);
  }
  assert.equal(normalizeScene('subway'), 'subway');
  assert.equal(normalizeScene('not-a-scene'), 'auto');
  assert.equal(normalizeScene(''), 'auto');
  assert.equal(sceneBackgroundPath('auto'), '');
  assert.ok(sceneBackgroundPath('subway').endsWith('scenes' + path.sep + 'subway.png'));
});

test('publicProfile 带上场景字段', () => {
  const p = publicProfile({ displayName: '测试', scene: 'park' });
  assert.equal(p.scene, 'park');
  assert.equal(publicProfile({ displayName: '测试' }).scene, 'auto');
  assert.equal(publicProfile({ displayName: '测试', scene: 'bad' }).scene, 'auto');
});
