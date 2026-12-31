// 百度场景快照更新节奏测试：周一/周三/周五更新，过更新日即过期
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xyl-baidu-cadence-'));
process.env.DATA_DIR = tmp;
const svc = await import('../src/services/baidu-scenes-store.js');
const { parseCapturedAt, formatCapturedAt, nextRefreshDue, computeRefreshState, getBaiduScenes } = svc;
const DAY = 86400_000;

const results = [];
const test = (name, fn) => {
  try { fn(); results.push(true); console.log(`✔ ${name}`); }
  catch (e) { results.push(false); console.log(`✖ ${name}\n   ${e.message}`); }
};

const mon = parseCapturedAt('2026-12-28 11:55');
test('抓取时间按北京时间解析/格式化', () => {
  assert.equal(mon, Date.UTC(2026, 11, 28, 3, 55, 0));
  assert.equal(formatCapturedAt(mon), '2026-12-28 11:55');
});
test('周一抓取 → 下次更新周三同一时刻', () => {
  assert.equal(formatCapturedAt(nextRefreshDue(mon)), '2026-12-30 11:55');
});
test('周三抓取 → 下次更新周五同一时刻', () => {
  const wed = parseCapturedAt('2026-12-30 09:00');
  assert.equal(formatCapturedAt(nextRefreshDue(wed)), '2027-01-01 09:00');
});
test('周五抓取 → 下次更新下周一同一时刻（跨 3 天）', () => {
  const fri = parseCapturedAt('2027-01-01 09:00');
  assert.equal(formatCapturedAt(nextRefreshDue(fri)), '2027-01-04 09:00');
});
test('周二抓取 → 下次更新周三（1 天后）', () => {
  const tue = parseCapturedAt('2026-12-29 09:00');
  assert.equal(formatCapturedAt(nextRefreshDue(tue)), '2026-12-30 09:00');
});
test('周六抓取 → 下次更新周一', () => {
  const sat = parseCapturedAt('2027-01-02 09:00');
  assert.equal(formatCapturedAt(nextRefreshDue(sat)), '2027-01-04 09:00');
});
test('未到更新日不算过期', () => {
  const r = computeRefreshState('2026-12-28 11:55', mon + 2 * DAY - 1);
  assert.equal(r.stale, false);
  assert.equal(r.refreshLabel, '每周一、周三、周五');
  assert.deepEqual(r.refreshWeekdays, [1, 3, 5]);
  assert.equal(r.dueAt, '2026-12-30 11:55');
});
test('到更新日同一时刻即过期', () => {
  const r = computeRefreshState('2026-12-28 11:55', mon + 2 * DAY);
  assert.equal(r.stale, true);
});
test('缺失抓取时间视为过期', () => {
  const r = computeRefreshState('', Date.now());
  assert.equal(r.stale, true);
  assert.equal(r.ageDays, null);
});
test('公开接口元数据带更新节奏与过期标记', () => {
  const m = getBaiduScenes();
  assert.equal(m.refreshLabel, '每周一、周三、周五');
  assert.deepEqual(m.refreshWeekdays, [1, 3, 5]);
  assert.ok(m.total > 0);
  assert.equal(typeof m.stale, 'boolean');
  assert.ok(m.dueAt);
});

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
const failed = results.filter((x) => !x).length;
console.log(`\n通过 ${results.length - failed} 项，失败 ${failed} 项`);
process.exit(failed ? 1 : 0);
