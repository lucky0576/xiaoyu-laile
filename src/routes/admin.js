/**
 * 管理后台路由
 */
import db from '../store/db.js';
import { data, fail, str, bool, num, queryOf, rateLimit, clientIp } from './_util.js';
import { publicUser, requireAdmin } from '../services/auth.js';
import listingsSvc from '../services/listings.js';
import notifySvc from '../services/notify.js';
import hub from '../services/hub.js';
import settingsSvc from '../services/settings.js';
import { httpError } from '../http/app.js';
import auditLogSvc from '../services/audit-log.js';
import contentGuardSvc from '../services/content-guard.js';
import anomalyMonitorSvc from '../services/anomaly-monitor.js';
import regulatorSvc from '../services/regulator.js';
import aigcLabel from '../services/aigc-label.js';

const users = () => db.collection('users');
const listings = () => db.collection('listings');

export default function registerAdminRoutes(app) {
  /* 首页板块顺序 */
  app.get('/api/admin/home-layout', (req, res) => {
    requireAdmin(req);
    return data(res, settingsSvc.homeLayoutPublic());
  });

  app.put('/api/admin/home-layout', (req, res) => {
    requireAdmin(req);
    const order = req.body?.order;
    if (!Array.isArray(order)) return fail(res, 'order 必须是数组');
    return data(res, settingsSvc.saveHomeLayout(order));
  });

  app.get('/api/admin/overview', (req, res) => {
    requireAdmin(req);
    const stats = listingsSvc.platformStats();
    const allUsers = users().all();
    return data(res, {
      stats: {
        ...stats,
        users: allUsers.length,
        verifiedUsers: allUsers.filter((u) => u.verified || u.qualification?.status === 'approved').length,
        pendingVerifications: allUsers.filter((u) => u.qualification?.status === 'pending').length,
        online: hub.onlineCount(),
      },
      recentUsers: allUsers
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 10)
        .map(publicUser),
      recentListings: listingsSvc.queryListings({ status: 'all', pageSize: 10 }).items,
      collections: db.stats(),
    });
  });

  /* 批量改标题用：单条更新项目标题（管理员） */
  app.post('/api/admin/listings/:id/title', (req, res) => {
    requireAdmin(req);
    const id = String(req.params.id || '');
    const title = String(req.body?.title || '').trim();
    if (!title || title.length > 80) return fail(res, '标题不合法', 400, 'bad_request');
    const row = listings().get(id);
    if (!row) return fail(res, '信息不存在', 404, 'not_found');
    const type = title.split(/[｜|]/)[0];
    const updated = listings().update(id, { title, titleType: type, titleUpdatedAt: new Date().toISOString() });
    return data(res, { listing: { id: updated.id, title: updated.title } });
  });

  app.get('/api/admin/qualifications', (req, res) => {
    requireAdmin(req);
    const status = String(req.query.status || 'pending');
    const items = users()
      .all()
      .filter((u) => (status === 'all' ? u.qualification?.status && u.qualification.status !== 'none' : u.qualification?.status === status))
      .map((u) => ({
        userId: u.id,
        nickname: u.nickname,
        company: u.company,
        phone: u.phone,
        email: u.email,
        qualification: u.qualification,
        verified: Boolean(u.verified),
      }));
    return data(res, { items, total: items.length });
  });

  app.post('/api/admin/qualifications/:userId', (req, res) => {
    const admin = requireAdmin(req);
    const user = users().get(req.params.userId);
    if (!user) throw httpError(404, '用户不存在');
    const approve = req.body?.approve === undefined ? true : bool(req.body.approve);
    const note = str(req.body?.note, 500);
    const qualification = {
      ...(user.qualification || {}),
      status: approve ? 'approved' : 'rejected',
      reviewedAt: new Date().toISOString(),
      reviewerId: admin.id,
      reviewerNote: note,
    };
    const updated = users().update(user.id, { qualification, verified: approve });
    notifySvc.notify({
      userId: user.id,
      type: 'qualification',
      title: approve ? '企业资质认证已通过' : '企业资质认证未通过',
      body: approve ? '您的主页已展示认证标识，对接成功率将显著提升。' : note || '请补充材料后重新提交。',
      link: '/#/profile',
    });
    return data(res, { user: publicUser(updated), qualification });
  });

  app.get('/api/admin/users', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const kw = String(q.q || '').toLowerCase();
    let items = users().all();
    if (kw) {
      items = items.filter((u) => [u.nickname, u.phone, u.email, u.company].filter(Boolean).join(' ').toLowerCase().includes(kw));
    }
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const total = items.length;
    const page = q.page;
    const pageSize = Math.min(100, q.pageSize);
    return data(res, {
      total,
      page,
      pages: Math.ceil(total / pageSize) || 1,
      items: items.slice((page - 1) * pageSize, page * pageSize).map((u) => ({ ...publicUser(u), phone: u.phone, email: u.email, status: u.status, isAdmin: Boolean(u.isAdmin), annualMember: Boolean(u.annualMember), annualMemberUntil: u.annualMemberUntil || '', annualPlan: u.annualPlan || '', geoEnabled: Boolean(u.geoEnabled) })),
    });
  });

  /**
   * 开通 / 关闭某个客户的 GEO 推广
   * POST /api/admin/users/:id/geo   { enabled: true|false }
   *
   * 为什么做成「按客户开通」：GEO 诊断要调大模型，是按次烧钱的；
   * 默认所有人关，由管理员在会员管理页逐个开通，避免被随便刷。
   */
  app.post('/api/admin/users/:id/geo', (req, res) => {
    requireAdmin(req);
    const user = users().get(req.params.id);
    if (!user) throw httpError(404, '用户不存在');
    const enabled = bool(req.body?.enabled);
    const updated = users().update(user.id, { geoEnabled: enabled });
    return data(res, { user: publicUser(updated), geoEnabled: Boolean(updated.geoEnabled) });
  });

  app.post('/api/admin/users/:id/status', (req, res) => {
    requireAdmin(req);
    const user = users().get(req.params.id);
    if (!user) throw httpError(404, '用户不存在');
    const status = ['active', 'banned'].includes(req.body?.status) ? req.body.status : 'active';
    const updated = users().update(user.id, { status });
    return data(res, { user: publicUser(updated), status });
  });

  app.post('/api/admin/users/:id/admin', (req, res) => {
    requireAdmin(req);
    const user = users().get(req.params.id);
    if (!user) throw httpError(404, '用户不存在');
    const updated = users().update(user.id, { isAdmin: bool(req.body?.isAdmin) });
    return data(res, { user: publicUser(updated), isAdmin: Boolean(updated.isAdmin) });
  });

  app.post('/api/admin/users/:id/annual-member', (req, res) => {
    requireAdmin(req);
    const user = users().get(req.params.id);
    if (!user) throw httpError(404, '用户不存在');
    const on = bool(req.body?.annualMember);
    const plan = String(req.body?.annualPlan || '').trim();
    const until = String(req.body?.annualMemberUntil || '').trim();
    const patch = {
      annualMember: on,
      annualPlan: on ? plan : '',
      annualMemberUntil: on ? until : '',
    };
    const updated = users().update(user.id, patch);
    return data(res, {
      user: publicUser(updated),
      annualMember: Boolean(updated.annualMember),
      annualMemberUntil: updated.annualMemberUntil || '',
      annualPlan: updated.annualPlan || '',
    });
  });

  app.get('/api/admin/listings', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const result = listingsSvc.queryListings({
      status: String(q.status || 'all'),
      category: String(q.category || ''),
      q: String(q.q || ''),
      page: q.page,
      pageSize: q.pageSize,
    });
    return data(res, result);
  });

  app.post('/api/admin/listings/:id/moderate', (req, res) => {
    requireAdmin(req);
    const l = listings().get(req.params.id);
    if (!l) throw httpError(404, '信息不存在');
    const action = String(req.body?.action || '');
    const patch = { moderatedAt: new Date().toISOString(), moderatorNote: str(req.body?.note, 500) };
    if (action === 'offline') patch.status = 'closed';
    else if (action === 'online') patch.status = 'published';
    else if (action === 'feature') patch.featured = bool(req.body?.featured ?? true);
    else return fail(res, '未知操作');
    const updated = listings().update(l.id, patch);
    if (l.ownerId) {
      notifySvc.notify({
        userId: l.ownerId,
        type: 'system',
        title: `您的信息「${l.title}」被平台处理`,
        body: `${action}${patch.moderatorNote ? ` · ${patch.moderatorNote}` : ''}`,
        link: `/#/detail/${l.id}`,
      });
    }
    return data(res, { listing: listingsSvc.listingBrief(updated) });
  });

  app.post('/api/admin/maintenance', (req, res) => {
    requireAdmin(req);
    const action = String(req.body?.action || '');
    let result = {};
    if (action === 'expire') result = { expired: notifySvc.expireListings() };
    else if (action === 'remind') result = { reminded: notifySvc.remindExpiring() };
    else if (action === 'flush') {
      db.flush();
      result = { flushed: true };
    } else return fail(res, '未知操作');
    return data(res, result);
  });

  /* ---------------------------------------------------------------- */
  /* AI 设置：管理端在线配置，不用改 .env 也不用重启                    */
  /* ---------------------------------------------------------------- */

  app.get('/api/admin/ai', (req, res) => {
    requireAdmin(req);
    return data(res, settingsSvc.aiSettingsPublic());
  });

  app.put('/api/admin/ai', (req, res) => {
    requireAdmin(req);
    const b = req.body || {};
    // apiKey 传空表示「不改动」，传 '-' 表示清除
    return data(res, settingsSvc.saveAiSettings({
      baseUrl: b.baseUrl,
      model: b.model,
      apiKey: b.apiKey,
      backupBaseUrl: b.backupBaseUrl,
      backupModel: b.backupModel,
      backupApiKey: b.backupApiKey,
    }));
  });

  app.del('/api/admin/ai', (req, res) => {
    requireAdmin(req);
    return data(res, settingsSvc.clearAiSettings());
  });

  /** 真实调一次验证 key（只发极小请求，几乎不产生费用） */
  app.post('/api/admin/ai/test', async (req, res) => {
    requireAdmin(req);
    const rl = rateLimit(`aitest:${clientIp(req)}`, 10, 60_000);
    if (!rl.ok) return fail(res, `测试过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    const b = req.body || {};
    return data(res, await settingsSvc.testAiConnection({
      baseUrl: b.baseUrl,
      model: b.model,
      apiKey: b.apiKey,
    }));
  });

  /* 视觉 / 语音：管理端在线配置 */
  app.get('/api/admin/vision', (req, res) => {
    requireAdmin(req);
    return data(res, settingsSvc.visionSettingsPublic());
  });

  app.put('/api/admin/vision', (req, res) => {
    requireAdmin(req);
    const b = req.body || {};
    return data(res, settingsSvc.saveVisionSettings({ baseUrl: b.baseUrl, model: b.model, apiKey: b.apiKey }));
  });

  app.post('/api/admin/vision/test', async (req, res) => {
    requireAdmin(req);
    const rl = rateLimit(`vtest:${clientIp(req)}`, 10, 60_000);
    if (!rl.ok) return fail(res, `测试过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    const b = req.body || {};
    return data(res, await settingsSvc.testVisionConnection({ baseUrl: b.baseUrl, model: b.model, apiKey: b.apiKey }));
  });

  app.get('/api/admin/asr', (req, res) => {
    requireAdmin(req);
    return data(res, settingsSvc.asrSettingsPublic());
  });

  app.put('/api/admin/asr', (req, res) => {
    requireAdmin(req);
    const b = req.body || {};
    return data(res, settingsSvc.saveAsrSettings({ baseUrl: b.baseUrl, model: b.model, apiKey: b.apiKey }));
  });

  app.post('/api/admin/asr/test', async (req, res) => {
    requireAdmin(req);
    const rl = rateLimit(`atest:${clientIp(req)}`, 10, 60_000);
    if (!rl.ok) return fail(res, `测试过于频繁，请 ${rl.retryAfter} 秒后再试`, 429, 'rate_limited');
    const b = req.body || {};
    return data(res, await settingsSvc.testAsrConnection({ baseUrl: b.baseUrl, model: b.model, apiKey: b.apiKey }));
  });

  /*
   * 违规内容台账（公安安全评估第 3 项「有关记录保存措施」）。
   * 记录「谁、何时、在哪、什么内容、怎么处理」，是处置留痕的唯一出口。
   */
  app.get('/api/admin/content-violations', async (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const r = await contentGuardSvc.listViolations({
      limit: Math.min(num(q.limit, 200), 1000),
      scene: str(q.scene, 40),
    });
    return data(res, { ...r, termStats: contentGuardSvc.termStats() });
  });

  /* 词库自检：拿一段文本试跑，确认过滤器对当前词库有效 */
  /*
   * 异常行为台账（公安安全评估第 4 项「社会动员功能失控风险」）。
   * 记录规模化行为的特征：谁、什么类型、窗口内多少次、阈值多少。
   */
  app.get('/api/admin/anomaly-alerts', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const r = anomalyMonitorSvc.listAlerts({
      limit: Math.min(num(q.limit, 200), 1000),
      kind: str(q.kind, 40),
    });
    return data(res, { ...r, thresholds: anomalyMonitorSvc.THRESHOLDS });
  });

  app.post('/api/admin/content-check', (req, res) => {
    requireAdmin(req);
    const text = String(req.body?.text || '');
    const r = contentGuardSvc.checkText(text);
    return data(res, {
      level: r.level,
      hits: r.hits,
      masked: r.masked,
      stats: contentGuardSvc.termStats(),
    });
  });

  /*
   * AIGC 生成合成内容台账（《人工智能生成合成内容标识办法》第 12 条日志留存）。
   * 只读；展示每条生成内容的编号、模态、文件、SHA-256、制作要素与显式标识说明。
   */
  app.get('/api/admin/aigc-logs', async (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const r = await aigcLabel.listAigcLedger({
      limit: Math.min(num(q.limit, 100), 300),
      modality: str(q.modality, 10),
    });
    return data(res, r);
  });

  /* ================================================================ */
  /* 监管部门协查支持（公安安全评估第 6 项）                            */
  /*                                                                  */
  /* 三个出口：                                                        */
  /*   · 按用户调取全部关联数据（监管最常要的）                          */
  /*   · 按时间范围批量导出 CSV                                        */
  /*   · 协查台账（谁在什么时候因为什么事调了什么）                      */
  /* 全部只读；下架 / 封禁走各自接口并留痕。                            */
  /* ================================================================ */

  /** 平台可提供的能力清单（申报材料直接引用） */
  app.get('/api/admin/regulator/capabilities', (req, res) => {
    requireAdmin(req);
    return data(res, regulatorSvc.capabilities());
  });

  /**
   * 按用户调取全部关联数据。
   * 必填 authority / caseNo / reason —— 协查是法定行为，必须写明来源与事由，
   * 这样台账才有意义（不能变成「谁都能随便查」的后门）。
   */
  app.get('/api/admin/regulator/user/:id', (req, res) => {
    const admin = requireAdmin(req);
    const q = queryOf(req);
    const authority = str(q.authority, 100);
    const caseNo = str(q.caseNo, 100);
    const reason = str(q.reason, 500);
    if (!authority || !reason) {
      return fail(res, '必须填写提出单位(authority)与事由(reason)', 400, 'authority_required');
    }
    const dossier = regulatorSvc.userDossier(req.params.id, {
      messageLimit: Math.min(num(q.messageLimit, 500), 3000),
    });
    if (!dossier) throw httpError(404, '用户不存在');
    regulatorSvc.logLedger({
      type: 'user-dossier',
      target: req.params.id,
      authority, caseNo, reason,
      operator: (admin && (admin.nickname || admin.id)) || '',
      result: `提供资料包：信息 ${dossier.stats.listings} 条 / 留言 ${dossier.stats.comments} 条 / 消息 ${dossier.stats.messages} 条`,
    });
    return data(res, dossier);
  });

  /** 按时间范围批量导出（CSV） */
  app.get('/api/admin/regulator/export', (req, res) => {
    const admin = requireAdmin(req);
    const q = queryOf(req);
    const authority = str(q.authority, 100);
    const reason = str(q.reason, 500);
    if (!authority || !reason) {
      return fail(res, '必须填写提出单位(authority)与事由(reason)', 400, 'authority_required');
    }
    const r = regulatorSvc.exportRange({
      from: str(q.from, 40),
      to: str(q.to, 40),
      kind: str(q.kind, 30) || 'listings',
      limit: Math.min(num(q.limit, 5000), 20000),
    });
    regulatorSvc.logLedger({
      type: 'export',
      target: `${r.kind} ${r.from || '(不限)'}~${r.to || '(不限)'}`,
      authority, caseNo: str(q.caseNo, 100), reason,
      operator: (admin && (admin.nickname || admin.id)) || '',
      result: `导出 ${r.count} 条`,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition',
      `attachment; filename="regulator-${r.kind}-${Date.now()}.csv"`);
    res.end(r.csv);
  });

  /** 协查台账查询 */
  app.get('/api/admin/regulator/ledger', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const r = regulatorSvc.listLedger({
      limit: Math.min(num(q.limit, 200), 1000),
      type: str(q.type, 40),
    });
    return data(res, r);
  });

  /** 手工补记一次协查（线下协查事后登记用） */
  app.post('/api/admin/regulator/ledger', (req, res) => {
    const admin = requireAdmin(req);
    const b = req.body || {};
    const rec = regulatorSvc.logLedger({
      type: str(b.type, 40) || 'other',
      target: str(b.target, 200),
      authority: str(b.authority, 100),
      caseNo: str(b.caseNo, 100),
      reason: str(b.reason, 500),
      operator: str(b.operator, 60) || (admin && (admin.nickname || admin.id)) || '',
      result: str(b.result, 500),
      status: str(b.status, 40) || '已提供',
    });
    return data(res, { item: rec }, 201);
  });

  /*
   * 访问审计日志查询 / 导出（公安安全评估第 2、6 项）
   * 按日期、用户、操作类型检索；format=csv 直接导出给监管部门。
   */
  /*
   * 发送测试邮件。
   *
   * 配好 SMTP 后怎么确认真的能发出去？靠发布信息等真实通知太慢，
   * 而且失败时看不出是 SMTP 配错还是通知逻辑没触发。
   * 这里给一个直接的发信接口：填个地址点一下，邮件到没到一目了然。
   *
   * 未配 SMTP 时 sendMail 会走演示模式（写 outbox.log 并返回 mode=demo），
   * 这里把 mode 一起回传，前端能明确告诉你是「真发了」还是「只是写了日志」。
   */
  app.post('/api/admin/mail/test', async (req, res) => {
    const user = requireAdmin(req);

    const to = String(req.body?.to || user.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
      return fail(res, '请输入正确的收件邮箱');
    }

    const mailMod = await import('../services/mail.js');
    const configured = mailMod.mailConfigured();
    try {
      const r = await mailMod.sendMail({
        to,
        subject: '【小鱼来了】邮件通道测试',
        text:
          `这是一封测试邮件，收到说明邮件通道已打通。\n\n` +
          `发送时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}\n` +
          `SMTP 状态：${configured ? '已配置' : '未配置（当前为演示模式，只写入本地日志）'}\n\n` +
          `如果你收到了这封信，说明平台的新项目、关注动态等通知也能正常发到这个地址。`,
      });
      return data(res, {
        to,
        mode: r.mode || 'smtp',
        configured,
        outbox: r.outbox || '',
        ok: true,
      });
    } catch (err) {
      return data(res, {
        to,
        mode: 'failed',
        configured,
        ok: false,
        error: String((err && err.message) || err),
      });
    }
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    requireAdmin(req);
    const q = queryOf(req);
    const r = auditLogSvc.readLogs({
      date: str(q.date, 20),
      userId: str(q.userId, 40),
      action: str(q.action, 40),
      limit: Math.min(num(q.limit, 500), 5000),
    });
    if (String(q.format || '') === 'csv') {
      const cols = ['ts', 'userId', 'userNickname', 'action', 'method',
        'clientIp', 'clientPort', 'host', 'path', 'query', 'userAgent', 'status', 'durationMs'];
      const escv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [cols.join(',')]
        .concat(r.items.map((it) => cols.map((c) => escv(it[c])).join(',')))
        .join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="audit-${r.date || 'logs'}.csv"`);
      res.end('\uFEFF' + csv);
      return;
    }
    return data(res, {
      date: r.date, total: r.total, days: r.days,
      keepDays: auditLogSvc.KEEP_DAYS, items: r.items,
    });
  });

  /** 日志覆盖的日期列表（用来确认留存是否满 6 个月） */
  app.get('/api/admin/audit-logs/days', (req, res) => {
    requireAdmin(req);
    const days = auditLogSvc.listLogDates();
    return data(res, {
      days, count: days.length, keepDays: auditLogSvc.KEEP_DAYS,
      oldest: days.length ? days[days.length - 1] : '',
      newest: days.length ? days[0] : '',
    });
  });
}
