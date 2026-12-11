/**
 * 小鱼来了 — 公众号内容排产接口
 *
 * 公开（只读限制说明）：
 *   GET  /api/wechat/publish-limits          微信发布次数/权限的真实限制
 *
 * 管理端：
 *   GET  /api/admin/wechat/issue             预览某一期（含正文 HTML）
 *   GET  /api/admin/wechat/issue/preview     选品列表（轻量，不含 HTML）
 *   GET  /api/admin/wechat/article/:id       单条图文
 *   POST /api/admin/wechat/issue/mark        标记某期已推送（用于 7 天去重）
 *   GET  /api/admin/wechat/issues            历史期数
 *   GET  /api/admin/wechat/categories        类型配置
 */

import { httpError } from '../http/app.js';
import { data, fail, num, mustAuth } from './_util.js';
import svc from '../services/wechat-issue.js';
import * as wechatStatus from '../services/wechat-status.js';

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

/**
 * 微信的发布限制（2026-11 核对官方文档）：
 *   服务号群发：每自然月 4 次，每次最多 8 篇
 *   订阅号群发：每天 1 次，每次最多 8 篇
 *   「发布」接口（不推送）：2025-07 起对企业未认证账号收回权限
 *
 * 把这个如实暴露给前端，避免运营以为「配好了就能每天发 8 条」。
 */
const LIMITS = {
  serviceAccount: {
    name: '服务号',
    massPerMonth: 4,
    articlesPerMass: 8,
    maxPerMonth: 32,
    massToAll: '每月 4 次推送，每次最多 8 篇',
    publish: '「发布」接口可发多条但不推送，只进历史消息；企业未认证账号自 2025-07 起被收回该权限',
  },
  subscriptionAccount: {
    name: '订阅号',
    massPerDay: 1,
    articlesPerMass: 8,
    maxPerDay: 8,
    massToAll: '每天 1 次推送，每次最多 8 篇',
    publish: '同上，需认证',
  },
};

/**
 * 按真实认证状态组装返回体。
 *
 * 原来 LIMITS.current 写死 verified:false —— 账号明明已通过微信认证，
 * 接口却一直告诉前端「未认证」，前端据此把发文功能藏了。改为每次动态取。
 */
async function buildLimits() {
  let v = null;
  try {
    v = await wechatStatus.getAccountVerify();
  } catch {
    v = null;
  }
  const verified = Boolean(v && v.verified);
  const isService = (v && v.accountType) === '服务号';
  return {
    ...LIMITS,
    current: {
      accountType: (v && v.accountType) || '',
      nickname: (v && v.nickname) || '',
      verified,
      // 群发接口需要认证，未认证连调都调不了
      canMassSend: verified,
      // 「发布」接口：2025-07 起企业未认证账号权限被收回，认证后恢复
      canPublish: verified,
      webAuthAvailable: Boolean(v && v.webAuthAvailable),
      massRule: isService
        ? '每月 4 次推送，每次最多 8 篇（服务号上限）'
        : verified
          ? '每天 1 次推送，每次最多 8 篇（订阅号上限）'
          : '',
      note: verified
        ? `公众号已认证（${(v && v.accountType) || '类型未知'}），群发与发布接口可用。`
        : (v && v.reason) || '公众号尚未完成微信认证，群发与发布接口不可用。',
    },
  };
}

export default function registerWeChatIssueRoutes(app) {
  /* ---------------- 公开：限制说明 ---------------- */
  app.get('/api/wechat/publish-limits', async (req, res) => data(res, await buildLimits()));

  /** 双号矩阵状态（服务号做功能 / 订阅号做内容） */
  app.get('/api/wechat/accounts', async (req, res) => {
    let v = null;
    try {
      v = await wechatStatus.getAccountVerify();
    } catch {
      v = null;
    }
    return data(res, wechatStatus.wechatAccounts(v));
  });

  /* ---------------- 管理端 ---------------- */
  app.get('/api/admin/wechat/categories', (req, res) => {
    mustAdmin(req);
    return data(res, { items: svc.CATEGORY_META });
  });

  /** 月度规划：4 期主题 + 每期选品概要 + 已发/待发/逾期状态 */
  app.get('/api/admin/wechat/plan', (req, res) => {
    mustAdmin(req);
    const now = new Date();
    const year = num(req.query.year, now.getUTCFullYear());
    const month = num(req.query.month, now.getUTCMonth() + 1);
    const y = Math.max(2020, Math.min(year, 2100));
    const m = Math.max(1, Math.min(month, 12));
    return data(res, svc.buildMonthlyPlan(y, m));
  });

  /** 订阅号每日排产：未来 N 天，每天 8 条 */
  app.get('/api/admin/wechat/daily-plan', (req, res) => {
    mustAdmin(req);
    const plan = svc.buildDailyPlan({
      startDate: String(req.query.startDate || '').slice(0, 10),
      days: num(req.query.days, 7),
    });
    return data(res, plan);
  });

  /** 主题清单 */
  app.get('/api/admin/wechat/themes', (req, res) => {
    mustAdmin(req);
    return data(res, { items: svc.ISSUE_THEMES });
  });

  /** 选品预览（轻量，不带 HTML） */
  app.get('/api/admin/wechat/issue/preview', (req, res) => {
    mustAdmin(req);
    const size = Math.max(1, Math.min(num(req.query.size, 8), 8));
    const sel = svc.selectIssue({
      size,
      date: String(req.query.date || '').slice(0, 10),
      dryRun: req.query.dryRun === '1',
      theme: String(req.query.theme || '').slice(0, 20),
    });
    return data(res, {
      date: sel.date,
      size: sel.size,
      stats: sel.stats,
      items: sel.items.map((x) => {
        const a = svc.buildArticle(x.item);
        return {
          id: a.id,
          category: a.category,
          categoryName: a.categoryName,
          title: a.title,
          digest: a.digest,
          facts: a.facts,
          url: a.url,
          coverUrl: a.coverUrl,
          score: x.score,
        };
      }),
    });
  });

  /** 完整一期（含正文 HTML，可直接复制） */
  app.get('/api/admin/wechat/issue', (req, res) => {
    mustAdmin(req);
    const size = Math.max(1, Math.min(num(req.query.size, 8), 8));
    const issue = svc.buildIssue({
      size,
      date: String(req.query.date || '').slice(0, 10),
      dryRun: req.query.dryRun === '1',
      theme: String(req.query.theme || '').slice(0, 20),
    });
    return data(res, issue);
  });

  /** 单条图文（含正文 HTML） */
  app.get('/api/admin/wechat/article/:id', (req, res) => {
    mustAdmin(req);
    const a = svc.getArticle(req.params.id);
    if (!a) return fail(res, '信息不存在', 404, 'not_found');
    return data(res, { article: a });
  });

  /** 标记已推送 */
  app.post('/api/admin/wechat/issue/mark', (req, res) => {
    mustAdmin(req);
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return fail(res, '没有要标记的内容', 400, 'empty');
    const doc = svc.markIssuePublished(
      { date: body.date || new Date().toISOString().slice(0, 10), items },
      { channel: body.channel || 'manual', themeKey: body.themeKey || '', themeName: body.themeName || '' },
    );
    return data(res, { issue: doc });
  });

  /** 历史期数 */
  app.get('/api/admin/wechat/issues', (req, res) => {
    mustAdmin(req);
    const items = svc.listIssues(num(req.query.limit, 30));
    return data(res, { items, total: items.length });
  });

  return app;
}
