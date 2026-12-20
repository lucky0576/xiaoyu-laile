// 个人 AI 人像 / 短视频设置接口 —— 基础路由测试（不触发 ffmpeg）
// 跑法：node tests/short-video-settings-api.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const TEST_DATA = path.join(ROOT, 'data-test-svp');
fs.rmSync(TEST_DATA, { recursive: true, force: true });
process.env.DATA_DIR = 'data-test-svp';
process.env.NO_SEED = '1';
process.env.SESSION_SECRET = 'svp-test-'.padEnd(48, 'x');
process.env.PUBLIC_BASE_URL = '';

const { createApp } = await import('../src/http/app.js');
const registerRoutes = (await import('../src/routes/index.js')).default;
const { PUBLIC_DIR } = await import('../src/config.js');
const { registerStatic } = await import('../src/http/static.js');

const PORT = 8996;
const BASE = `http://127.0.0.1:${PORT}`;

async function call(method, url, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, data: json && json.data !== undefined ? json.data : json };
}

test('短视频设置接口：鉴权、初始状态与参数校验', async () => {
  const app = createApp();
  registerStatic(app, PUBLIC_DIR);
  registerRoutes(app);
  const server = await app.listen(PORT, '127.0.0.1');
  try {
    // 未登录不能读
    const noAuth = await call('GET', '/api/users/me/short-video-settings');
    assert.equal(noAuth.status, 401);

    // 演示短信登录（注册一个临时用户）
    const phone = '13900007777';
    const sms = await call('POST', '/api/auth/sms/send', { body: { phone, purpose: 'login' } });
    assert.equal(sms.status, 200);
    const code = sms.data?.demoCode;
    assert.ok(code, '演示模式应返回验证码');
    const login = await call('POST', '/api/auth/sms/login', { body: { phone, code, purpose: 'login', nickname: '测试人像用户' } });
    assert.equal(login.status, 200);
    const token = login.data?.token;
    assert.ok(token);

    const init = await call('GET', '/api/users/me/short-video-settings', { token });
    assert.equal(init.status, 200);
    assert.equal(init.data.profile, null);
    assert.equal(init.data.defaultName, '测试人像用户');
    assert.ok(init.data.maxVoiceSeconds > 0);
    assert.ok(Array.isArray(init.data.scenes), '应返回场景列表');
    const sceneIds = init.data.scenes.map((s) => s.id);
    for (const id of ['auto', 'subway', 'office', 'park', 'airport', 'street']) {
      assert.ok(sceneIds.includes(id), '缺少场景 ' + id);
    }
    const subway = init.data.scenes.find((s) => s.id === 'subway');
    assert.equal(subway.previewUrl, '/static/scenes/subway.png');
    assert.equal(subway.name, '地铁');

    // 未勾选授权
    const noConsent = await call('POST', '/api/users/me/short-video-settings', { token, body: { consent: '0' } });
    assert.equal(noConsent.status, 400);
    assert.equal(noConsent.json?.code, 'consent_required');

    // 勾选了授权但没有照片
    const noPhoto = await call('POST', '/api/users/me/short-video-settings', { token, body: { consent: '1', displayName: '测试' } });
    assert.equal(noPhoto.status, 400);
    assert.equal(noPhoto.json?.code, 'photo_required');

    // 删除不存在的设置也返回 ok
    const del = await call('DELETE', '/api/users/me/short-video-settings', { token });
    assert.equal(del.status, 200);
    assert.equal(del.data.deleted, false);
  } finally {
    try { await new Promise((resolve) => server.close(resolve)); } catch { /* ignore */ }
  }
});
