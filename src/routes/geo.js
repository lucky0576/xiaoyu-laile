/**
 * 小鱼来了 — GEO 推广接口
 *
 * 公开：
 *   GET  /api/geo/meta          产品页面全部数据（趋势 / 版本 / 案例 / FAQ）
 *   POST /api/geo/lead          提交咨询（留资）
 *
 * 登录后（自建诊断，不依赖第三方 GEO 工具）：
 *   POST /api/geo/diagnose      跑一次诊断：固定问题集逐个问 AI，算提及率/名次/情感
 *   GET  /api/geo/diagnoses     诊断历史（摘要）
 *   GET  /api/geo/diagnose/:id  单份报告（逐题明细 + 回答摘要）
 *
 * 管理端：
 *   GET  /api/admin/geo/leads   咨询列表
 *   PUT  /api/admin/geo/leads/:id/status  更新跟进状态
 */

import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, list, mustAuth, rateLimit, queryOf } from './_util.js';
import geoProbe from '../services/geo-probe.js';
import { buildKbDraft } from '../services/geo-kb.js';
import { platformsPublic, resolvePlatforms } from '../data/geo-platforms.js';
import { CHANNEL_CATS, GEO_CHANNELS, LINK_LABEL, INDEX_LABEL, PUBLISH_LABEL, channelStats } from '../data/geo-channels.js';
import {
  GEO_META, GEO_TREND, SHELF_EVOLUTION, GEO_GAPS, GEO_CAPABILITY,
  GEO_PACKAGES, GEO_STEPS, GEO_CASES, GEO_PRINCIPLES, GEO_RISKS,
  GEO_METHOD_CREATE, GEO_METHOD_DART, GEO_FAQ,
  GEO_MEDIA, GEO_CORE, GEO_QUOTE,
  GEO_SHIFT, GEO_LOGIC, GEO_CHAOS, GEO_CHOOSE, GEO_ASSET, GEO_SELL,
} from '../data/geo.js';

const leadsCol = () => db.collection('geo_leads');

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

/**
 * GEO 诊断的准入：管理员直接可用；普通客户要管理员「开通」才行。
 *
 * 为什么要闸：一次诊断跑 20 次大模型调用，是按次烧钱的。
 * 默认全体关闭，由管理员在「会员管理」里逐个开通，避免被随意刷。
 * 错误码用 geo_not_enabled，前端据此提示「找管理员开通」，而不是当成登录过期。
 */
function mustGeo(req) {
  const user = mustAuth(req);
  if (user.isAdmin || user.geoEnabled) return user;
  throw httpError(403, 'GEO 推广尚未开通，请联系管理员开通后再使用', 'geo_not_enabled');
}

export default function registerGeoRoutes(app) {
  /* ---------------- 公开 ---------------- */
  app.get('/api/geo/meta', (req, res) => {
    return data(res, {
      meta: GEO_META,
      trend: GEO_TREND,
      evolution: SHELF_EVOLUTION,
      gaps: GEO_GAPS,
      capability: GEO_CAPABILITY,
      packages: GEO_PACKAGES,
      steps: GEO_STEPS,
      cases: GEO_CASES,
      principles: GEO_PRINCIPLES,
      risks: GEO_RISKS,
      methodCreate: GEO_METHOD_CREATE,
      methodDart: GEO_METHOD_DART,
      /* 通案口径：媒体矩阵 / 四大核心能力 / 报价单 */
      media: GEO_MEDIA,
      core: GEO_CORE,
      quote: GEO_QUOTE,
      /* 通案 p2~p9 / p30 / p31 原文结构 */
      shift: GEO_SHIFT,
      logic: GEO_LOGIC,
      chaos: GEO_CHAOS,
      choose: GEO_CHOOSE,
      asset: GEO_ASSET,
      sell: GEO_SELL,
      faq: GEO_FAQ,
    });
  });

  /**
   * 分发渠道清单（公开只读）
   * GEO 的效果取决于「内容被 AI 引用」，所以要先把可发布平台摸清。
   * 这份数据是**按常识整理 + 逐条待核验**的，页面要如实显示 verified 状态。
   */
  app.get('/api/geo/channels', (req, res) => {
    return data(res, {
      channels: GEO_CHANNELS,
      cats: CHANNEL_CATS,
      labels: { link: LINK_LABEL, index: INDEX_LABEL, publish: PUBLISH_LABEL },
      stats: channelStats(),
    });
  });

  /**
   * 可诊断的 AI 平台（公开只读）
   * 如实返回 available 标记：供应商没提供的模型（文心 / 元宝）标成不可用，
   * 页面上要显示"待接入"，不能假装能测。
   */
  app.get('/api/geo/platforms', (req, res) => {
    return data(res, platformsPublic());
  });

  /**
   * 企业知识库 · 一键自动草稿（2026-12-26）
   * 用户点了「AI 自动完成（按小鱼来了）」就调这里：
   *   · 有 AI → 按平台真实事实扩写（禁止编造客户案例）
   *   · 没 AI / 调不通 → 退回确定性模板，按钮不会点了没反应
   */
  app.post('/api/geo/kb/draft', async (req, res) => {
    const user = mustGeo(req);
    const rl = rateLimit(`geokb:${user.id}`, 10, 60_000);
    if (!rl.ok) return fail(res, `太频繁了，${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    const r = await buildKbDraft(user);
    return data(res, r);
  });

  /** 咨询留资 */
  app.post('/api/geo/lead', (req, res) => {
    const body = req.body || {};
    const name = str(body.name, 40);
    const phone = str(body.phone, 30);
    const company = str(body.company, 100);
    const product = str(body.product, 30);
    const message = str(body.message, 1000);

    if (!name) return fail(res, '请填写您的称呼');
    // 手机号允许带空格和短横线，去掉后再判断
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');

    // 简单防刷：同号码 10 分钟内只能提交一次
    const recent = leadsCol().find(
      (x) => x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) return fail(res, '您刚提交过，我们会尽快联系，请勿重复提交', 429, 'duplicate');

    const lead = leadsCol().insert({
      id: newId('geo'),
      name,
      phone,
      phoneDigits: digits,
      company,
      product: product || '未指定',
      message,
      status: 'new', // new | contacted | quoted | won | lost
      source: str(body.source, 40) || 'geo-page',
      userId: req.user?.id || '',
      createdAt: new Date().toISOString(),
    });
    db.flush();

    return data(res, { id: lead.id, message: '已收到，我们会在 1 个工作日内联系你' }, 201);
  });

  /* ---------------- 自建诊断（不依赖任何第三方 GEO 工具） ---------------- */

  /**
   * 跑一次诊断：把 20 个决策类问题逐个问 AI，量品牌在答案里的位置。
   *
   * POST /api/geo/diagnose  { brand, industry, city?, aliases?[], competitors?[], limit? }
   *
   * 为什么限流这么紧：一次诊断 = 8~20 次真实模型调用，成本和时间都不小。
   * 普通用户每人每天 1 次；管理员可以跑满 20 题（用来给客户出报告）。
   */
  app.post('/api/geo/diagnose', async (req, res) => {
    const user = mustGeo(req);
    const body = req.body || {};

    const rl = rateLimit(`geodiag:${user.id}`, user.isAdmin ? 30 : 3, 60_000);
    if (!rl.ok) return fail(res, `太频繁了，${rl.retryAfter} 秒后再试`, 429, 'rate_limited');

    const brand = str(body.brand, 60);
    const industry = str(body.industry, 40);
    if (!brand) return fail(res, '请填写品牌 / 公司名');
    if (!industry) return fail(res, '请填写行业词，例如「污水处理设备」');

    /*
     * 多平台诊断（2026-12-26）：每平台跑同样的题，方便横向对比。
     * 成本控制：单平台题数默认 5（上限 8/12），平台数由 resolvePlatforms 收敛到可用集合，
     * 所以最坏情况约 5 平台 × 5 题 = 25 次调用，仍在单次预算内。
     */
    const platforms = resolvePlatforms(body.platforms);
    if (!platforms.length) {
      return fail(res, '所选平台暂不可用（文心/元宝需先接入对应模型），请至少选一个可用平台', 400, 'no_platform');
    }
    const limit = Math.max(2, Math.min(user.isAdmin ? 12 : 8, Number(body.limit) || 5));

    try {
    const report = await geoProbe.runDiagnose({
      brand,
      industry,
      city: str(body.city, 20),
      aliases: list(body.aliases).map((x) => str(x, 40)).filter(Boolean),
      competitors: list(body.competitors).map((x) => str(x, 40)).filter(Boolean),
      limit,
      platforms,
      createdBy: user.id,
    });
      return data(res, report, 201);
    } catch (e) {
      if (e.code === 'ai_not_configured') {
        return fail(res, 'AI 未配置，暂时跑不了真实提问（诊断必须固定模型，不能用免费通道）', 503, 'ai_not_configured');
      }
      if (e.code === 'bad_brand' || e.code === 'bad_industry') return fail(res, e.message, 400, e.code);
      return fail(res, e.message || '诊断失败', 500, e.code || 'geo_diagnose_failed');
    }
  });

  /** 我的诊断历史（摘要）；管理员加 ?all=1 看全部 */
  app.get('/api/geo/diagnoses', async (req, res) => {
    const user = mustGeo(req);
    const all = await geoProbe.listDiagnoses(50);
    const wantAll = user.isAdmin && queryOf(req).all === '1';
    const items = wantAll ? all : all.filter((x) => !x.createdBy || x.createdBy === user.id);
    return data(res, { items, model: geoProbe.probeModelName() });
  });

  /** 单份诊断报告（逐题明细 + 原始回答摘要） */
  app.get('/api/geo/diagnose/:id', async (req, res) => {
    mustGeo(req);
    const report = await geoProbe.getDiagnosis(req.params.id);
    if (!report) return fail(res, '报告不存在', 404, 'not_found');
    return data(res, report);
  });

  /* ---------------- 管理端 ---------------- */
  app.get('/api/admin/geo/leads', (req, res) => {
    mustAdmin(req);
    const all = leadsCol().all();
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const stats = {
      total: all.length,
      byStatus: all.reduce((acc, x) => {
        acc[x.status || 'new'] = (acc[x.status || 'new'] || 0) + 1;
        return acc;
      }, {}),
    };
    return data(res, { items: all.slice(0, 200), stats });
  });

  app.put('/api/admin/geo/leads/:id/status', (req, res) => {
    mustAdmin(req);
    const cur = leadsCol().all().find((x) => x.id === String(req.params.id));
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    const status = str(req.body?.status, 20);
    const allowed = ['new', 'contacted', 'quoted', 'won', 'lost'];
    if (!allowed.includes(status)) return fail(res, '状态不合法', 400, 'bad_status');
    leadsCol().update(cur.id, { status, updatedAt: new Date().toISOString() });
    db.flush();
    return data(res, { ok: true });
  });

  return app;
}
