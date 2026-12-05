/**
 * 实时生成 1~2 条短视频（验收用）
 *
 * 用法：node scripts/gen-test-shorts.mjs [数量，默认 2]
 *
 * 挑「已发布 + 没有视频 + 有不同类型」的信息，调 makeShortForListing 生成，
 * 逐条打印耗时/产出/是否有语音，并把结果写回 listing.shortVideoUrl。
 */
import db from '../src/store/db.js';
import * as makeShort from '../src/services/make-short.js';

const want = Number(process.argv[2] || 2);

const admin = db.collection('users').findOne((u) => u.isAdmin && u.status !== 'banned');
if (!admin) {
  console.error('没有可用的管理员账号');
  process.exit(1);
}

const rows = db
  .collection('listings')
  .all()
  .filter((r) => !r.get?.() && !r.deletedAt && r.status === 'published' && !r.shortVideoUrl);

// 不同类型各挑一条，避免全是招投标
const seen = new Set();
const picks = [];
for (const r of rows) {
  const c = r.category || 'other';
  if (seen.has(c)) continue;
  seen.add(c);
  picks.push(r);
  if (picks.length >= want) break;
}

if (!picks.length) {
  console.log('没有需要生成的信息');
  process.exit(0);
}

console.log(`准备生成 ${picks.length} 条\n`);

for (const l of picks) {
  console.log('─'.repeat(56));
  console.log(`  ${l.category} | ${String(l.title).slice(0, 40)}`);
  console.log(`  id: ${l.id}`);
  const t0 = Date.now();
  try {
    const r = await makeShort.makeShortForListing({
      listing: l,
      user: admin,
      baseUrl: 'https://xiaoyulaile.online',
      seconds: 12,
      voice: true,
      voiceGender: 'auto',
    });
    const ms = Date.now() - t0;
    console.log(`  ✅ ${ms}ms`);
    console.log(`     已有: ${r.existed}  语音: ${r.voiceApplied}(${r.voiceGender || 'none'})  时长: ${r.duration}s`);
    console.log(`     URL: ${r.feed?.url || '(无)'}`);
    if (r.feed?.id) console.log(`     feedId: ${r.feed.id}`);
  } catch (e) {
    console.log(`  ❌ ${Date.now() - t0}ms  ${e.message}`);
  }
  console.log();
}
