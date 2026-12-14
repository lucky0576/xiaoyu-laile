/**
 * 浙江招投标采集（专题页数据源）
 *
 * 由 scripts/zj-bidding-collect.py 用 Playwright 抓取浙江 7 个区县/平台的最新公告，
 * 本服务负责：跑脚本 → 去重 → 落库 → 发布。
 *
 * 采集频率：每周一 / 周三 / 周五 08:00 后，由 server.js 定时任务调用；同一天只跑一次。
 * 批量落库走本地规则（skipAi），单轮封顶 40 条 —— 详见 collect() 里的说明。
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import db from '../store/db.js';
import listingsSvc from './listings.js';

import { config } from '../config.js';
const ROOT = path.resolve(process.cwd());
const SCRIPT = path.join(ROOT, 'scripts', 'zj-bidding-collect.py');
const STATE_ID = 'bidding_zj_state';
const OUT = path.join('/tmp', 'zj-bidding-items.json');

function adminUser() {
  return db.collection('users').findOne((u) => u.isAdmin && u.status !== 'banned');
}

function runPython(limit) {
  return new Promise((resolve, reject) => {
    const p = spawn('python3', [SCRIPT, '--limit', String(limit), '--out', OUT], {
      cwd: ROOT,
      timeout: 900000,
    });
    let err = '';
    p.stderr.on('data', (d) => (err += String(d)));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.slice(-800) || `python exit ${code}`))));
  });
}

export function lastRun() {
  return db.collection('settings').get(STATE_ID) || null;
}

/**
 * 单次最多落库多少条。
 *
 * 采集脚本一次能带回上百条（浙江政府采购单次就 99 条），
 * 全落库会让任务跑上几十分钟，下一轮定时又已经触发 —— 越堆越多。
 * 每轮封顶 40 条，配合「每周一/三/五」三次，积压几天就追平了。
 */
const MAX_CREATE_PER_RUN = 80;

/**
 * 只采这一天（含）之后的公告，更早的历史不再倒灌。
 * 用户口径：过去的就不采了，从 2026-12-12 开始。
 * 需要临时改窗口时用环境变量 BIDDING_COLLECT_SINCE 覆盖。
 */
const COLLECT_SINCE = String(process.env.BIDDING_COLLECT_SINCE || '2026-12-12').trim();

/**
 * 把各来源五花八门的日期统一成 YYYY-MM-DD。
 *
 * 实测同一批数据里有四种写法：
 *   2026-12-14  /  2026-12-14 10:25:24  /  2026年12月9日  /  2026年12月14
 * 直接按字符串比较会出错 —— "2026年12月9日" >= "2026-12-12" 是 true
 * （'年' 的码位大于 '-'），老公告就被当成新的放进来。
 * 所以先归一化再比。
 */
function normalizeDay(v) {
  const m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!m) return '';
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

/** 防重入：同一时间只允许一个采集在跑，避免定时任务叠罗汉 */
let running = false;

export async function collect({ limit = 8, dryRun = false } = {}) {
  if (running) {
    console.log('[bidding-zj] 上一轮采集还没跑完，本轮跳过');
    return { skippedRunning: true, scanned: 0, created: 0, skipped: 0, failed: 0, items: [], errors: [] };
  }
  running = true;
  try {
    return await collectInner({ limit, dryRun });
  } finally {
    running = false;
  }
}

async function collectInner({ limit = 8, dryRun = false } = {}) {
  if (!fs.existsSync(SCRIPT)) throw new Error('采集脚本不存在');
  await runPython(limit);
  const raw = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const items = Array.isArray(raw.items) ? raw.items : [];
  const report = {
    generatedAt: raw.generatedAt,
    sources: raw.sources || [],
    scanned: items.length,
    created: 0,
    skipped: 0,
    skippedOld: 0,
    failed: 0,
    items: [],
    errors: [],
  };
  if (dryRun) return { ...report, dryRun: true, preview: items.slice(0, 20) };

  const admin = adminUser();
  if (!admin) throw new Error('没有可用管理员账号，无法落库');
  const col = db.collection('listings');

  for (const it of items) {
    // 早于起采日的直接丢掉，不再倒灌历史
    const day = normalizeDay(it.publishAt);
    if (day && day < COLLECT_SINCE) {
      report.skippedOld += 1;
      continue;
    }
    if (report.created >= MAX_CREATE_PER_RUN) {
      report.skipped += items.length - report.created - report.skipped - report.failed;
      break;
    }
    try {
      const dup = col.findOne(
        (l) =>
          !l.deletedAt &&
          l.category === 'bidding' &&
          (l.link === it.link || String(l.title || '').trim() === String(it.title || '').trim()),
      );
      if (dup) {
        report.skipped += 1;
        continue;
      }
      const created = await listingsSvc.createListing({
        user: admin,
        body: {
          category: 'bidding',
          type: 'tender',
          title: String(it.title || '').slice(0, 118),
          subtitle: `来源：${it.sourceName || ''} · ${it.region || '浙江'}`,
          text: String(it.text || it.summary || '').slice(0, 60000),
          link: it.link || '',
          sourceName: it.sourceName || '',
          cities: it.region ? [it.region] : [],
          tenderNo: it.tenderNo || '',
          tenderer: it.tenderer || '',
          budget: it.budget || '',
          bidDeadline: it.bidDeadline || '',
          projectType: it.projectType || '其他',
          region: it.region || '浙江省',
          sourceSite: it.sourceName || '',
          // 归一化后的日期，保证列表排序与「按时间」筛选正确
          publishAt: day || it.publishAt || '',
          industryTags: it.tags || [],
          origin: 'collect',
          durationDays: 30,
          publish: '1',
          // 批量采集跳过 AI，走本地规则（见 createListing 里的说明）
          skipAi: true,
        },
      });
      const newId = created?.id || created?.listing?.id;
      if (newId && typeof listingsSvc.publishListing === 'function') {
        await listingsSvc.publishListing(newId, admin, { days: 30 });
      }
      report.created += 1;
      report.items.push({ id: newId, title: it.title, link: it.link });
    } catch (err) {
      report.failed += 1;
      report.errors.push(`${String(it.title || '').slice(0, 20)}：${err.message}`);
    }
  }

  // 新入库的公告 → 后台逐条生成新闻播报短视频（8 秒、男声），不阻塞采集响应
  const newIds = report.items.map((x) => x.id).filter(Boolean);
  // 每天公告量可能很大（浙江政府采购单次可到 100 条），
  // 只给最新 20 条生成新闻播报视频，避免 TTS/ffmpeg 长时间占满服务器。
  const videoIds = newIds.slice(0, 20);
  if (videoIds.length) {
    generateNewsVideos(videoIds, admin).catch((err) => console.warn('[bidding-zj] 短视频批量生成失败:', err.message));
  }

  const state = {
    id: STATE_ID,
    at: new Date().toISOString(),
    report: {
      generatedAt: report.generatedAt,
      scanned: report.scanned,
      created: report.created,
      skipped: report.skipped,
      skippedOld: report.skippedOld,
      since: COLLECT_SINCE,
      failed: report.failed,
      sources: report.sources,
    },
  };
  const settings = db.collection('settings');
  if (settings.get(STATE_ID)) settings.update(STATE_ID, state);
  else settings.insert(state);
  return report;
}

/**
 * 为采集入库的招投标公告自动生成「新闻播报」短视频。
 * 逐条串行，避免同时跑多个 ffmpeg/TTS 把服务器压满。
 */
async function generateNewsVideos(ids, admin) {
  let ms;
  try {
    ms = await import('./make-short.js');
  } catch (err) {
    console.warn('[bidding-zj] 短视频模块不可用:', err.message);
    return;
  }
  let ok = 0;
  for (const id of ids) {
    try {
      const listing = listingsSvc.getListing(id);
      if (!listing || listing.category !== 'bidding') continue;
      const r = await ms.makeShortForListing({
        listing,
        user: admin,
        baseUrl: `https://${config.siteDomain}`,
        seconds: 8,
        voice: true,
        voiceGender: 'male',
      });
      if (r && r.feed) ok += 1;
      console.log(`[bidding-zj] 新闻短视频 ${id} -> ${r && r.duration ? r.duration + 's' : 'ok'}`);
    } catch (err) {
      console.warn(`[bidding-zj] 短视频失败 ${id}:`, err.message);
    }
  }
  console.log(`[bidding-zj] 短视频完成 ${ok}/${ids.length}`);
}

/**
 * 采集日：每周一、周三、周五（0=周日 … 6=周六）。
 *
 * 原来是每天采一次。改成一周三次是因为浙江招投标平台的更新节奏本来就不是每天有量，
 * 天天跑大部分时候是空转（还把当天的额度提前耗掉），
 * 而不采集的那几天通过「招投标邮箱提醒」仍会照常推送。
 */
const COLLECT_WEEKDAYS = [1, 3, 5];

/** 每周一、周三、周五 08:00（北京时间）之后跑；同一天只跑一次 */
export function isDue(now = new Date()) {
  const bj = new Date(now.getTime() + 8 * 3600_000);
  const day = bj.getUTCDay(); // 0 Sun ... 6 Sat
  const hour = bj.getUTCHours();
  const dateKey = bj.toISOString().slice(0, 10);
  if (hour < 8) return false;
  if (!COLLECT_WEEKDAYS.includes(day)) return false;
  const st = lastRun();
  const lastKey = st && st.at ? new Date(new Date(st.at).getTime() + 8 * 3600_000).toISOString().slice(0, 10) : '';
  return lastKey !== dateKey;
}

export default { collect, isDue, lastRun };
