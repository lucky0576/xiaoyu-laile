/**
 * 小鱼来了 — 算力服务器投资（代理项目）· 咨询留资接口
 *
 * 公开：
 *   POST /api/suansuan/lead             提交咨询登记（姓名 + 电话 + 意向）
 * 管理端：
 *   GET    /api/admin/suansuan/leads             线索列表 + 统计
 *   PUT    /api/admin/suansuan/leads/:id/status  更新跟进状态 new | contacted | done | lost
 *   DELETE /api/admin/suansuan/leads/:id        删除线索
 *
 * 存储：db.collection('suansuan_leads') → data/collections/suansuan_leads.json
 */
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth } from './_util.js';

const leadsCol = () => db.collection('suansuan_leads');
const STATUSES = new Set(['new', 'contacted', 'done', 'lost']);
const INTENTS = {
  'single-card': '单卡采购托管',
  branch: '区域分公司合作',
  other: '其他 / 想先了解',
};

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

export default function registerSuansuanRoutes(app) {
  /* ---------------- 公开：提交咨询登记 ---------------- */
  app.post('/api/suansuan/lead', (req, res) => {
    const body = req.body || {};
    const name = str(body.name, 40).trim();
    const phone = str(body.phone, 30).trim();
    const company = str(body.company, 120).trim();
    const intentRaw = str(body.intent, 30).trim();
    const intent = INTENTS[intentRaw] ? intentRaw : 'single-card';
    const cards = Math.max(0, Math.min(100000, Math.floor(Number(body.cards) || 0)));
    const message = str(body.message, 1000).trim();

    if (!name) return fail(res, '请填写您的称呼');
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');

    /* 简单防刷：同号码 10 分钟内只能提交一次 */
    const recent = leadsCol().find(
      (x) => x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) return fail(res, '您刚提交过，我们会尽快联系，请勿重复提交', 429, 'duplicate');

    const lead = leadsCol().insert({
      id: newId('ss'),
      name,
      phone,
      phoneDigits: digits,
      company,
      intent,
      intentLabel: INTENTS[intent],
      cards,
      message,
      status: 'new', // new | contacted | done | lost
      source: str(body.source, 40) || 'suansuan-page',
      userId: req.user?.id || '',
      createdAt: new Date().toISOString(),
    });
    db.flush();

    return data(res, { id: lead.id, message: '已收到，我们会在 1 个工作日内联系你' }, 201);
  });

  /* ---------------- 管理端 ---------------- */
  app.get('/api/admin/suansuan/leads', (req, res) => {
    mustAdmin(req);
    const all = leadsCol().all().slice();
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const byStatus = {};
    const byIntent = {};
    for (const x of all) {
      byStatus[x.status || 'new'] = (byStatus[x.status || 'new'] || 0) + 1;
      byIntent[x.intent || 'single-card'] = (byIntent[x.intent || 'single-card'] || 0) + 1;
    }
    return data(res, {
      items: all.slice(0, 300),
      stats: { total: all.length, byStatus, byIntent },
    });
  });

  app.put('/api/admin/suansuan/leads/:id/status', (req, res) => {
    mustAdmin(req);
    const cur = leadsCol().all().find((x) => x.id === String(req.params.id));
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    const status = str(req.body?.status, 20);
    if (!STATUSES.has(status)) return fail(res, '状态不合法');
    const saved = leadsCol().update(cur.id, { status, updatedAt: new Date().toISOString() });
    db.flush();
    return data(res, { item: saved });
  });

  app.delete('/api/admin/suansuan/leads/:id', (req, res) => {
    mustAdmin(req);
    const cur = leadsCol().all().find((x) => x.id === String(req.params.id));
    if (!cur) return fail(res, '记录不存在', 404, 'not_found');
    leadsCol().remove(cur.id);
    db.flush();
    return data(res, { removed: true });
  });
}
