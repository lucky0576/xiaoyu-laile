/**
 * 小鱼来了 — 服务入口
 *
 * 启动：node server.js
 * 环境变量：PORT / HOST / PUBLIC_BASE_URL / AI_API_KEY / WECHAT_APP_ID …
 */
import os from 'node:os';
import path from 'node:path';
import dns from 'node:dns';
import { createApp } from './src/http/app.js';
import { config, PUBLIC_DIR } from './src/config.js';
import { registerStatic } from './src/http/static.js';
import db from './src/store/db.js';
import registerRoutes from './src/routes/index.js';
import registerSharePageRoutes from './src/routes/share-page.js';
import newsSvc from './src/services/news.js';
import notifySvc from './src/services/notify.js';
import { sweepOtps } from './src/services/auth.js';
import chunksSvc from './src/services/chunks.js';
import fileCleanupSvc from './src/services/file-cleanup.js';
import backupSvc from './src/services/backup.js';
import auditLogSvc from './src/services/audit-log.js';
import anomalyMonitorSvc from './src/services/anomaly-monitor.js';
import bidReminders from './src/services/bid-reminders.js';
import biddingZj from './src/services/bidding-zj.js';
import hzCrawl from './src/services/hz-crawl.js';
import zjtech from './src/services/zjtech.js';
import baiduScenesSvc from './src/services/baidu-scenes-store.js';
import wechatIssue from './src/services/wechat-issue.js';
import { seedIfEmpty } from './scripts/seed.js';

/* ------------------------------------------------------------------ */
/* 进程级兜底：别让一个漏 catch 的 Promise 把整站带走                   */
/* ------------------------------------------------------------------ */
/*
 * 2026-12-02 22:05 左右站点整段打不开，事后应用 uptime 显示 22:17:15 才起来。
 * 这台机器是 Node 20，未处理的 Promise rejection 默认直接终止进程：采集器/
 * 推送/AI 调用里任何一处漏了 catch，进程就静默退出，systemd 拉起后如果同一
 * 任务再抛一次，几秒内连续崩 5 次就会撞上默认的 StartLimitBurst，单元进入
 * failed 并**不再自动重启** —— 表现就是「网站突然打不开，登上去 start 一下又好了」。
 *
 * 这里把这两类错误记录下来但不退出：
 *   - unhandledRejection：绝大多数是后台任务/异步 IO 的漏 catch，服务本身还能继续跑；
 *   - uncaughtException：进程状态可能已不干净，但 Web 服务优先保可用性，
 *     记录完整堆栈留给运维排查，由看门狗/健康检查兜住真正不可用的情况。
 * 日志进 journald（StandardError=append:/var/log/xiaoyu-laile.log）。
 */
let processErrorCount = 0;
function logProcessError(kind, error) {
  processErrorCount += 1;
  const detail = error instanceof Error ? `${error.stack || error.message}` : String(error);
  console.error(`[fatal-guard] ${kind} #${processErrorCount} at ${new Date().toISOString()}\n${detail}`);
}

process.on('unhandledRejection', (reason) => {
  try { logProcessError('unhandledRejection', reason); } catch { /* 兜底里再抛就只能认了 */ }
});

process.on('uncaughtException', (error) => {
  try { logProcessError('uncaughtException', error); } catch { /* 同上 */ }
});


/*
 * 优先用 IPv4 解析。
 * 这台机器在境外，部分 .gov.cn 站点只有 IPv6 记录或 IPv6 回程不通，
 * Node 默认按 AAAA 优先会自动选到 IPv6，结果就是 fetch failed。
 * 实测 www.shanghai.gov.cn 就是这样偶发抓不到的。
 */
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  /* 老版本 Node 没有这个 API，忽略 */
}

/* ------------------------------------------------------------------ */
/* 参数                                                                */
/* ------------------------------------------------------------------ */
const argv = process.argv.slice(2);
const argOf = (name) => {
  const i = argv.findIndex((a) => a === `--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const PORT = Number(argOf('port') || process.env.PORT || config.port);
const HOST = argOf('host') || config.host;
const NO_SEED = argv.includes('--no-seed') || process.env.NO_SEED === '1';

/* ------------------------------------------------------------------ */
/* 应用                                                                */
/* ------------------------------------------------------------------ */
const app = createApp();

// 分享短链 /s/:id、/v/:id 必须在静态 SPA 回退之前注册，否则会被 index.html 兜住
registerSharePageRoutes(app);

// 静态资源：/static 放前端资源；其余路径走 SPA（前端 hash 路由）
// 缓存策略集中在 src/http/static.js，测试也调同一个函数，
// 避免生产和测试各写一份导致「测过了但线上配置不同」。
registerStatic(app, PUBLIC_DIR);

registerRoutes(app);

/* ------------------------------------------------------------------ */
/* 定时任务                                                            */
/* ------------------------------------------------------------------ */
let timers = [];
function startJobs() {
  const run = (name, fn, everyMs) => {
    const t = setInterval(() => {
      try {
        const r = fn();
        if (r && (r.expired || r.reminded || r.removed || r.digestSent)) console.log(`[job:${name}]`, r);
      } catch (err) {
        console.warn(`[job:${name}] 失败:`, err.message);
      }
    }, everyMs);
    if (t.unref) t.unref();
    timers.push(t);
  };
  run('expire', () => ({ expired: notifySvc.expireListings() }), 5 * 60_000);
  run('remind', () => ({ reminded: notifySvc.remindExpiring() }), 30 * 60_000);
  run('otp-sweep', () => ({ swept: sweepOtps() }), 60 * 60_000);

  // 通知清理：每 6 小时一次（首次在启动后 5 分钟跑，把历史积压先削掉）
  const pruneOnce = () => {
    try {
      const r = notifySvc.pruneNotifications({ keepDays: 30, perUser: 200 });
      if (r.removed) console.log('[job:prune-notify]', r);
      return r;
    } catch (err) {
      console.warn('[job:prune-notify] 失败:', err.message);
      return {};
    }
  };
  setTimeout(pruneOnce, 5 * 60_000).unref?.();
  run('prune-notify', pruneOnce, 6 * 60 * 60_000);

  // 新项目周报：给「没设兴趣」的用户，一周一条（函数内部自己节流）
  /*
   * 每日摘要（给「没设兴趣」的用户）。
   *
   * 之前是每周一次（days:7 + minGapHours:160）。实测 389 个用户里
   * 0 个设过兴趣 → 逐条精准推送等于关闭，只能靠这个兜底。
   * 改成每天：只看当天新增，没有新增就不发（pushListingDigest 内部判断）。
   * 任务每 2 小时醒一次，真正节流靠 minGapHours(20h) ——
   * 服务重启也不会漏发或重复发。
   */
  run('listing-digest', () => {
    try {
      const sent = notifySvc.pushListingDigest({ days: 1, topN: 8, minGapHours: 20 });
      return { digestSent: sent };
    } catch (err) {
      console.warn('[job:listing-digest] 失败:', err.message);
      return {};
    }
  }, 2 * 60 * 60_000);

  /*
   * 丽水经开区官网资讯：每 6 小时抓一次。
   *
   * 官网列表走 jpaas-publish-server 的接口，纯 HTTP 就能拿到现成的列表 HTML，
   * 不需要浏览器（详见 src/services/kfq-news.js 的注释）。
   * 启动 40 秒后先跑一次，避免和启动瞬间的其他任务抢资源。
   */
  setTimeout(() => {
    import('./src/services/kfq-news.js')
      .then((m) => m.default.crawlAll())
      .then((r) => console.log('[job:kfq-news] 新增', r.added, '更新', r.updated, '总数', r.total))
      .catch((err) => console.warn('[job:kfq-news] 首次抓取失败:', err.message));
  }, 40_000);
  run('kfq-news', () => {
    // run() 只处理同步返回值，这里自己兜住 Promise
    import('./src/services/kfq-news.js')
      .then((m) => m.default.crawlAll())
      .then((r) => {
        if (r.added || r.updated) {
          console.log('[job:kfq-news] 新增', r.added, '更新', r.updated, '总数', r.total);
        }
      })
      .catch((err) => console.warn('[job:kfq-news] 失败:', err.message));
    return {};
  }, 6 * 60 * 60_000);

  // 招投标邮箱提醒：每 10 分钟扫描一次到期提醒
  run('bid-reminder', () => {
    bidReminders
      .sendDueBidReminders()
      .then((r) => {
        if (r.sent || r.failed) console.log('[job:bid-reminder]', r);
      })
      .catch((err) => console.warn('[job:bid-reminder] 失败:', err.message));
    return {};
  }, 10 * 60_000);

  /*
   * 浙江招投标专题：每周一 / 周三 / 周五 08:00 后自动采集。
   *
   * run() 只挂 setInterval，启动后不会立刻跑第一轮 ——
   * 这个任务每 30 分钟才检查一次，一旦服务重启比 30 分钟更频繁，
   * 它就永远轮不到（实测从 12-07 一直没跑过，lastRun 停在那天）。
   * 所以启动 90 秒后先主动检查一次，之后仍按 30 分钟打点。
   */
  const biddingZjTick = () => {
    if (!biddingZj.isDue()) return {};
    biddingZj
      .collect({ limit: 8 })
      .then((r) => console.log('[job:bidding-zj]', { scanned: r.scanned, created: r.created, skipped: r.skipped, failed: r.failed }))
      .catch((err) => console.warn('[job:bidding-zj] 失败:', err.message));
    return {};
  };
  setTimeout(biddingZjTick, 90_000);
  run('bidding-zj', biddingZjTick, 30 * 60_000);

  // 新闻资讯：2026-12-23 起不再自动抓取外部新闻，只展示用户发布的资讯

  /* 杭州政策通：每天自动抓取 8 个政府官网的最新通知
   *   首页是服务端渲染，直接 GET 就能拿到通知列表（零依赖，不需要浏览器）。
   *   每 2 小时检查一次是否到点（默认间隔 20 小时），避免重启后立刻跑。
   */
  /* 公众号排产提醒：服务号每月 4 期是稀缺额度，错过一期整月节奏就断了。
   * 每 6 小时检查一次，有「该发未发」的期就通知管理员（同一天同一期只提醒一次）。
   */
  run('wechat-issue-remind', () => {
    let r;
    try {
      r = wechatIssue.remindDueIssues();
    } catch (err) {
      console.warn('[job:wechat-issue-remind] 检查失败:', err.message);
      return {};
    }
    const due = [...(r.service || []), ...(r.subscription || [])];
    if (!due.length) return {};
    // 找管理员（isAdmin 的用户）
    const admins = db.collection('users').all().filter((u) => u && u.isAdmin && !u.banned);
    for (const item of due) {
      for (const a of admins) {
        notifySvc.notify({
          userId: a.id,
          type: 'system',
          title: item.title,
          body: item.body,
          link: '#/admin-wechat-issue',
          meta: { channel: 'wechat-issue', key: item.key },
        });
      }
    }
    return { reminded: due.length, admins: admins.length };
  }, 6 * 60 * 60_000);

  run('hz-crawl', () => {
    if (!hzCrawl.isDue(20)) return {};
    hzCrawl
      .crawlAndSave({ keepDays: 180 })
      .then((r) => {
        try {
          hzCrawl.markRun({ okCount: r.okCount, failCount: r.failCount, added: r.added });
        } catch { /* ignore */ }
        console.log('[job:hz-crawl]', { ok: r.okCount, fail: r.failCount, added: r.added });
      })
      .catch((err) => console.warn('[job:hz-crawl] 失败:', err.message));
    return {};
  }, 2 * 60 * 60_000);

  /* 浙江网上技术市场（51jishu.org.cn）交易大厅快照：每 6 小时检查一次是否到点（默认间隔 12 小时），
   * 启动 70 秒后先跑一次判断。抓取只写 src/data/zjtech-scenes.js（公开接口，无需登录）。
   */
  const zjtechTick = () => {
    if (!zjtech.isDue(12)) return {};
    zjtech.crawlAll()
      .then((r) => console.log('[job:zjtech]', { counts: r.counts, added: r.added, changed: r.changed, errors: r.errors }))
      .catch((err) => console.warn('[job:zjtech] 失败:', err.message));
    return {};
  };
  setTimeout(zjtechTick, 70_000).unref?.();
  run('zjtech', zjtechTick, 2 * 60 * 60_000);

  /* 百度场景快照：百度众测场景每周一、三、五更新（一周 3 次）。每 6 小时检查：过了更新日仍未更新 → 给管理员发站内提醒（每天最多一次）。
   * 数据源需登录百度众测渠道账号，服务器无法匿名抓取；管理员在「场景管理 → 百度场景」粘贴新 JSON 即可更新（免重启）。
   */
  const baiduScenesTick = () => {
    try {
      const r = baiduScenesSvc.checkAndRemind();
      if (r && r.reminded) console.log('[job:baidu-scenes-remind]', r);
    } catch (err) {
      console.warn('[job:baidu-scenes-remind] 失败:', err.message);
    }
    return {};
  };
  setTimeout(baiduScenesTick, 100_000).unref?.();
  run('baidu-scenes-remind', baiduScenesTick, 6 * 60 * 60_000);

  // 新闻自动抓取已停用（2026-12-23）：新闻只展示用户发布的内容
  // 清理超过 2 小时没传完的分片会话，避免数据目录被残片占满。
  // run() 只处理同步返回值，所以这里自己把 Promise 的成败都兜住，
  // 否则会变成 unhandled rejection。
  run('chunk-sweep', () => {
    chunksSvc
      .sweepStale()
      .then((n) => {
        if (n) console.log('[job:chunk-sweep] swept', n);
      })
      .catch((err) => console.warn('[job:chunk-sweep] 失败:', err.message));
    return {};
  }, 60 * 60_000);
  // 首轮立即跑一次
  try {
    notifySvc.expireListings();
  } catch {
    /* ignore */
  }

  // 招投标邮箱提醒：启动 1 分钟后先扫一次（不阻塞启动）
  setTimeout(() => {
    bidReminders
      .sendDueBidReminders()
      .then((r) => {
        if (r.sent || r.failed) console.log('[job:bid-reminder] 首轮', r);
      })
      .catch((err) => console.warn('[job:bid-reminder] 首轮失败:', err.message));
  }, 60_000).unref?.();

  /*
   * 清理没人引用的上传文件。
   *
   * 发布页可以先传文件再放弃，名片识别、封面挑选也会产生临时文件；
   * 这些文件没有任何信息引用、也不会被任何人看到，但会一直占磁盘
   * （线上曾积到 1.9GB / 1500+ 个文件）。
   *
   * 启动 3 分钟后跑第一轮，之后每 6 小时一次；只删 24 小时前的，
   * 避免误删用户还开着的发布页里刚上传的文件。
   */
  setTimeout(() => {
    try {
      const r = fileCleanupSvc.cleanupOrphanFiles({ minAgeHours: 24 });
      if (r.removedFiles || r.removedRecords) {
        console.log(
          `[job:file-cleanup] 删除记录 ${r.removedRecords} 条、文件 ${r.removedFiles} 个，释放 ${r.mb} MB`,
        );
      }
    } catch (err) {
      console.warn('[job:file-cleanup] 首轮失败:', err.message);
    }
  }, 180_000).unref?.();

  /*
   * 数据快照：每 6 小时一次，保留最近 8 份。
   * 起因是一次脚本写坏 files.json 导致 1000+ 记录丢失 ——
   * JSON 数据目录必须有独立快照，不能只靠内存里那一份。
   */
  const snapOnce = () => {
    const r = backupSvc.snapshot();
    if (r.ok && r.copied) {
      console.log(`[job:backup] 快照 ${r.copied} 个集合，${r.mb} MB`);
    }
    return r;
  };
  setTimeout(snapOnce, 120_000).unref?.();
  run('backup', () => snapOnce(), 6 * 60 * 60_000);

  run('file-cleanup', () => {
    const r = fileCleanupSvc.cleanupOrphanFiles({ minAgeHours: 24 });
    return r.removedFiles ? { removed: r.removedFiles, mb: r.mb } : {};
  }, 6 * 60 * 60_000);

  /*
   * 访问审计日志清理：每 24 小时一次。
   * 《网络安全法》第 21 条要求日志留存不少于 6 个月，本模块按 180 天保留；
   * 一天一个文件，超期按天整文件删，不会误伤当天数据。
   */
  run('audit-prune', () => {
    const n = auditLogSvc.pruneLogs();
    return n ? { removed: n, keepDays: auditLogSvc.KEEP_DAYS } : {};
  }, 24 * 60 * 60_000);

  /*
   * 异常监测的内存桶清理：每 30 分钟一次。
   * 滑动窗口的计数存在内存里，不清会随用户数无限增长。
   */
  run('anomaly-sweep', () => {
    const n = anomalyMonitorSvc.sweep();
    return n ? { swept: n } : {};
  }, 30 * 60_000);
}

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

function banner(port, host) {
  const lan = lanAddresses();
  const base = config.publicBaseUrl || '';
  const lines = [
    '',
    '  ┌──────────────────────────────────────────────────────────────┐',
    `  │  ${config.appName}${' '.repeat(Math.max(0, 44 - config.appName.length * 2))}│`,
    `  │  ${config.appSlogan}${' '.repeat(Math.max(0, 40 - config.appSlogan.length * 2))}│`,
    '  └──────────────────────────────────────────────────────────────┘',
    '',
    `  本机访问     http://127.0.0.1:${port}`,
  ];
  for (const ip of lan) {
    lines.push(`  局域网/手机  http://${ip}:${port}`);
  }
  lines.push(
    `  对外访问     ${base || '（未设置 PUBLIC_BASE_URL，分享链接将按访问者浏览器地址生成）'}`,
    '',
    `  AI 引擎      ${config.ai.apiKey ? `${config.ai.model} @ ${config.ai.baseUrl}` : '内置本地规则引擎（未配置 AI_API_KEY）'}`,
    `  微信         ${config.wechat.appId ? '已配置公众号' : '演示模式（可一键微信演示登录）'}`,
    `  邮件         ${config.smtp.host ? `SMTP ${config.smtp.host}` : '演示模式（写入 data/outbox.log）'}`,
    `  存储         ${path.relative(process.cwd(), config.publicBaseUrl ? '' : '')}${''}data/ (JSON 集合)`,
    '',
    '  外网访问：把路由器 8787 端口映射到本机，或执行',
    '    cloudflared tunnel --url http://127.0.0.1:' + port,
    '    ngrok http ' + port,
    '  然后把生成的公网地址写入 .env 的 PUBLIC_BASE_URL，分享二维码即可被外网访问。',
    '',
    '  按 Ctrl+C 停止服务',
    '',
  );
  console.log(lines.join('\n'));
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */
async function main() {
  db.installShutdownHook();

  if (!NO_SEED) {
    try {
      const seeded = await seedIfEmpty();
      if (seeded.created) {
        console.log(`[seed] 已写入演示数据：${seeded.users} 位用户 / ${seeded.listings} 条信息 / ${seeded.cases} 个项目案例`);
      }
    } catch (err) {
      console.warn('[seed] 演示数据写入失败（不影响启动）:', err.message);
    }
  }

  const server = await app.listen(PORT, HOST);
  startJobs();
  banner(server.address().port, HOST);

  const shutdown = async () => {
    console.log('\n正在关闭…');
    for (const t of timers) clearInterval(t);
    db.flush();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('启动失败：', err);
  process.exit(1);
});
