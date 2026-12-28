#!/usr/bin/env node
/**
 * 手动刷新浙江网上技术市场交易大厅快照
 *
 * 用法：node scripts/zjtech-refresh.mjs [--pages listing=3,auction=1,achievement=1,demand=1]
 * 说明：服务运行时不要直接用本脚本写 settings（多进程写 JSON 会互相覆盖）；
 *      线上刷新请调 POST /api/admin/zjtech/refresh，或直接重启由定时任务自动抓。
 *      本脚本只写 src/data/zjtech-scenes.js（快照文件），适合本地/部署前生成。
 */
import zjtech from '../src/services/zjtech.js';

const arg = process.argv.find((a) => a.startsWith('--pages'));
const pages = {};
if (arg) {
  const raw = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : (process.argv[process.argv.indexOf(arg) + 1] || '');
  for (const part of raw.split(',')) {
    const [k, v] = part.split('=');
    if (k && Number(v) > 0) pages[k.trim()] = Math.min(20, Math.floor(Number(v)));
  }
}
const t0 = Date.now();
const r = await zjtech.crawlAll({ pages });
console.log(JSON.stringify(r, null, 1));
console.log('用时', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(0);
