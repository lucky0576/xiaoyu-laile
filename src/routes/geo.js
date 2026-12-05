/**
 * 小鱼来了 — GEO 推广接口
 *
 * 公开：
 *   GET  /api/geo/meta          产品页面全部数据（趋势 / 版本 / 案例 / FAQ）
 *   POST /api/geo/lead          提交咨询（留资）
 *
 * 管理端：
 *   GET  /api/admin/geo/leads   咨询列表
 *   PUT  /api/admin/geo/leads/:id/status  更新跟进状态
 */

import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth } from './_util.js';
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
