/**
 * 浙江网上技术市场 · 交易大厅（51jishu.org.cn/transact）— 公开只读接口
 *
 * 数据由 src/services/zjtech.js 抓取并写成快照（src/data/zjtech-scenes.js），
 * 这里只负责读快照、按类型/关键词/状态分页返回。
 *
 * 公开接口：
 *   GET  /api/zjtech/transact?kind=listing|auction|achievement|demand&page=1&pageSize=12&q=&archived=0|1
 * 管理端：
 *   POST /api/admin/zjtech/refresh   立即重新抓取（可传 { pages: { listing: 3, ... } }）
 */
import { httpError } from '../http/app.js';
import { data, fail, str, num, mustAuth } from './_util.js';
import zjtech from '../services/zjtech.js';

const KINDS = ['listing', 'auction', 'achievement', 'demand'];

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

function bizFail(res, err, fallback) {
  return fail(res, err?.message || fallback, err?.status || 400, err?.code || 'bad_request');
}

export default function registerZjtechRoutes(app) {
  app.get('/api/zjtech/transact', (req, res) => {
    const q = req.query || {};
    const kindRaw = str(q.kind, 20) || 'listing';
    const kind = KINDS.includes(kindRaw) ? kindRaw : 'listing';
    const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
    const pageSize = Math.max(1, Math.min(50, Number(q.pageSize) || 12));
    const kw = str(q.q, 60).trim().toLowerCase();
    const showArchived = String(q.archived || '') === '1' || String(q.archived || '') === 'true';

    const snap = zjtech.getSnapshot();
    const all = (snap.items && snap.items[kind]) || [];

    let rows = all;
    if (kind === 'listing' || kind === 'auction') {
      // 拍卖目前官方全部为已结束（END）→ 默认展示全部；挂牌默认只看正在挂牌（archived=1 时含已结束）
      const includeArchived = showArchived || kind === 'auction';
      if (!includeArchived) rows = rows.filter((it) => !it.archived);
    }
    if (kw) {
      rows = rows.filter((it) => {
        const hay = [it.title, it.org, it.owner, it.projectNo, it.serial, it.kindName].join(' ').toLowerCase();
        return hay.includes(kw);
      });
    }
    // 进行中优先 + 新挂出的在前
    rows = [...rows].sort((a, b) => {
      if (!!a.archived !== !!b.archived) return a.archived ? 1 : -1;
      return String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''));
    });

    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const items = rows.slice(start, start + pageSize);

    return data(res, {
      kind,
      page,
      pageSize,
      pages,
      total,
      items,
      capturedAt: snap.capturedAt || '',
      sourceName: snap.sourceName || '浙江网上技术市场',
      sourceUrl: snap.sourceUrl || 'https://51jishu.org.cn/transact',
      counts: snap.counts || {},
      totals: snap.totals || {},
      active: snap.active || {},
      errors: snap.errors || [],
    });
  });

  /* 管理端：立即刷新（人工触发，避免等定时任务） */
  app.post('/api/admin/zjtech/refresh', async (req, res) => {
    try {
      mustAdmin(req);
      const pagesIn = req.body?.pages && typeof req.body.pages === 'object' ? req.body.pages : {};
      const pages = {};
      for (const k of KINDS) {
        const n = Number(pagesIn[k]);
        if (Number.isFinite(n) && n > 0) pages[k] = Math.min(20, Math.floor(n));
      }
      const r = await zjtech.crawlAll({ pages });
      return data(res, r);
    } catch (err) {
      return bizFail(res, err, '刷新失败');
    }
  });
}
