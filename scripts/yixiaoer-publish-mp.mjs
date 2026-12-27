#!/usr/bin/env node
/**
 * 把某天的公众号组稿（data/mp-8/<date>/articles.json）通过蚁小二发布到已授权账号
 *
 * 默认只做 validate + dry-run 预览；加 --confirm 才正式发布。
 * 用法：
 *   node scripts/yixiaoer-publish-mp.mjs --date=2026-12-27
 *   node scripts/yixiaoer-publish-mp.mjs --date=2026-12-27 --platforms=百家号,头条号,知乎,新浪微博 --confirm
 */
import yixiaoer from '../src/services/yixiaoer.js';

function arg(name, def = '') {
  const hit = process.argv.find((x) => x === '--' + name || x.startsWith('--' + name + '='));
  if (!hit) return def;
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1);
  const i = process.argv.indexOf(hit);
  return process.argv[i + 1] || def;
}

const date = arg('date', '');
const platforms = arg('platforms', '').split(',').map((x) => x.trim()).filter(Boolean);
const accountIds = arg('accounts', '').split(',').map((x) => x.trim()).filter(Boolean);
const confirm = process.argv.includes('--confirm') || process.argv.includes('--publish');

const all = await yixiaoer.accountsList();
let accounts = all.filter((a) => Number(a.status) === 1 && yixiaoer.SUPPORTED_ARTICLE_PLATFORMS.includes(String(a.platformName || '')));
if (platforms.length) accounts = accounts.filter((a) => platforms.includes(String(a.platformName || '')));
if (accountIds.length) accounts = accounts.filter((a) => accountIds.includes(String(a.id)));
const targets = accounts.map((a) => ({ accountId: String(a.id), platform: String(a.platformName || ''), accountName: a.platformAccountName || '' }));
if (!targets.length) {
  console.error(JSON.stringify({ ok: false, error: '没有可发布的已授权账号（支持：' + yixiaoer.SUPPORTED_ARTICLE_PLATFORMS.join('、') + '）' }));
  process.exit(1);
}
console.log(JSON.stringify({ phase: confirm ? 'publish' : 'preview', date: date || '(today)', targets: targets.map((t) => t.platform + ':' + t.accountName) }));
const out = confirm
  ? await yixiaoer.publishMpIssue(date || undefined, targets)
  : await yixiaoer.previewMpIssue(date || undefined, targets);
console.log(JSON.stringify(out, null, 2));
process.exit(out.ok ? 0 : 2);
