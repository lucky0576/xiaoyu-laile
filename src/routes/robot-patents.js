/**
 * 小鱼来了 — 机器人专利转让清单（500 项 · 发明专利）
 *
 * 公开：
 *   GET  /api/robot-patents?q=&tag=&due=&page=&pageSize=
 *   POST /api/robot-patents/inquiry      意向咨询（姓名 + 电话 + 意向专利 + 留言）
 * 管理端：
 *   GET  /api/admin/robot-patents/inquiries   咨询列表 + 统计
 *
 * 数据来源：机器人专利转让清单-17792272774.xlsx（2026-12-30 导入）→ src/data/robot-patents.js
 */
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, mustAuth } from './_util.js';
import { ROBOT_PATENTS, ROBOT_PATENTS_META } from '../data/robot-patents.js';

const inquiriesCol = () => db.collection('robot_patent_inquiries');

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

export default function registerRobotPatentRoutes(app) {
  app.get('/api/robot-patents', (req, res) => {
    const q = str(req.query?.q, 60).trim().toLowerCase();
    const tag = str(req.query?.tag, 20).trim();
    const due = str(req.query?.due, 10).trim();
    const page = Math.max(1, Math.min(500, Math.floor(Number(req.query?.page) || 1)));
    const pageSize = Math.max(1, Math.min(50, Math.floor(Number(req.query?.pageSize) || 20)));
    let rows = ROBOT_PATENTS;
    if (tag) rows = rows.filter((it) => (it.tags || []).includes(tag));
    if (due === 'overdue') rows = rows.filter((it) => it.overdue);
    else if (due === 'valid') rows = rows.filter((it) => !it.overdue);
    if (q) {
      rows = rows.filter((it) => `${it.title} ${it.no} ${it.noText}`.toLowerCase().includes(q));
    }
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    return data(res, {
      total,
      page,
      pageSize,
      pages,
      items: rows.slice(start, start + pageSize),
      meta: {
        count: ROBOT_PATENTS_META.count,
        importedAt: ROBOT_PATENTS_META.importedAt,
        tags: ROBOT_PATENTS_META.tags || [],
        allGranted: true,
      },
    });
  });

  app.post('/api/robot-patents/inquiry', (req, res) => {
    const body = req.body || {};
    const name = str(body.name, 40).trim();
    const phone = str(body.phone, 30).trim();
    const patentNo = str(body.patentNo, 30).trim();
    const patentTitle = str(body.patentTitle, 200).trim();
    const message = str(body.message, 500).trim();
    if (!name) return fail(res, '请填写您的称呼');
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 7 || digits.length > 15) return fail(res, '请填写有效的联系电话');
    const recent = inquiriesCol().find(
      (x) => x.phoneDigits === digits && Date.now() - (Date.parse(x.createdAt) || 0) < 10 * 60_000,
    );
    if (recent.length) return fail(res, '您刚提交过，我们会尽快联系，请勿重复提交', 429, 'duplicate');
    const rec = inquiriesCol().insert({
      id: newId('rpi'),
      name,
      phone,
      phoneDigits: digits,
      patentNo,
      patentTitle,
      message,
      status: 'new', // new | contacted | done | lost
      source: 'robot-patents-page',
      userId: req.user?.id || '',
      createdAt: new Date().toISOString(),
    });
    db.flush();
    return data(res, { id: rec.id, message: '已收到，我们会在 1 个工作日内联系你' }, 201);
  });

  app.get('/api/admin/robot-patents/inquiries', (req, res) => {
    mustAdmin(req);
    const all = inquiriesCol().all().slice();
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const byStatus = {};
    for (const x of all) byStatus[x.status || 'new'] = (byStatus[x.status || 'new'] || 0) + 1;
    return data(res, { items: all.slice(0, 300), stats: { total: all.length, byStatus } });
  });
}
