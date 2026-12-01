/**
 * 丽水招商引资数字化平台 — 原型服务端
 *
 * 零依赖 Node（仅 http / fs / path / crypto），JSON 文件持久化。
 * 启动：node server.js  （默认 PORT=8901）
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { POLICIES, INDUSTRIES, CARRIERS, QA, FALLBACK_ANSWER, PLATFORM_STATS, DEFAULTS,
  PROJECTS, SHOWS, HONORS } from './data/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 8901);

/* ------------------------------------------------------------------ */
/* 存储                                                               */
/* ------------------------------------------------------------------ */

let db = null;
let flushTimer = null;

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (e) {
    console.warn('  db.json 读取失败，重新 seed：', e.message);
    db = null;
  }
  if (!db || !Array.isArray(db.policies)) {
    db = JSON.parse(JSON.stringify(DEFAULTS));
    persist(true);
    console.log('  已初始化数据（seed）');
  }
  if (!Array.isArray(db.leads)) db.leads = [];
}

function persist(now = false) {
  if (now) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    return;
  }
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    } catch (e) {
      console.warn('  写盘失败：', e.message);
    }
  }, 100);
}

const newId = (p) => p + '_' + crypto.randomBytes(6).toString('hex');

/* ------------------------------------------------------------------ */
/* HTTP 工具                                                          */
/* ------------------------------------------------------------------ */

function json(res, code, payload) {
  const s = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(s),
  });
  res.end(s);
}

const ok = (res, data) => json(res, 200, { ok: true, data });
const bad = (res, msg, code = 400) => json(res, code, { ok: false, error: msg });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1_000_000) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      raw += c;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  // 防目录穿越
  const full = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!full.startsWith(PUBLIC)) return json(res, 403, { ok: false, error: 'forbidden' });

  fs.readFile(full, (err, buf) => {
    if (err) {
      // SPA 兜底：未知路径回 index.html（但 /api 不兜底）
      if (!rel.startsWith('/api')) {
        return fs.readFile(path.join(PUBLIC, 'index.html'), (e2, idx) => {
          if (e2) return json(res, 404, { ok: false, error: 'not found' });
          res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
          res.end(idx);
        });
      }
      return json(res, 404, { ok: false, error: 'not found' });
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
      'Content-Length': buf.length,
    });
    res.end(buf);
  });
}

/* ------------------------------------------------------------------ */
/* 路由表                                                             */
/* ------------------------------------------------------------------ */

const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const re = new RegExp(
    '^' + pattern.replace(/:([A-Za-z0-9_]+)/g, (_, k) => {
      keys.push(k);
      return '([^/]+)';
    }) + '$',
  );
  routes.push({ method, re, keys, handler });
}

/* --- 基础 --- */
route('GET', '/api/health', (req, res) => ok(res, { status: 'ok', ts: Date.now() }));

route('GET', '/api/site', (req, res) =>
  ok(res, {
    name: '丽水招商引资数字化平台',
    subtitle: '让目标企业更快找到丽水',
    stats: PLATFORM_STATS,
    counts: {
      policies: db.policies.length,
      industries: INDUSTRIES.length,
      carriers: CARRIERS.length,
      projects: PROJECTS.length,
      shows: SHOWS.length,
      leads: db.leads.length,
    },
    disclaimer: '本平台为原型演示版本，数据来源于丽水市政府及部门公开信息，'
      + '正式版需与丽水官方数据核对。',
  }));

/* --- 政策 --- */
route('GET', '/api/policies', (req, res, params, url) => {
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const industry = url.searchParams.get('industry') || '';
  const level = url.searchParams.get('level') || '';
  const type = url.searchParams.get('type') || '';

  let list = db.policies.slice();
  if (industry) list = list.filter((p) => p.industries.some((i) => i.includes(industry)));
  if (level) list = list.filter((p) => p.level === level);
  if (type) list = list.filter((p) => p.types.some((t) => t.includes(type)));
  if (q) {
    list = list.filter((p) =>
      (p.title + p.summary + p.docNo + p.org + p.industries.join('')).toLowerCase().includes(q));
  }
  // 热门优先
  list.sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  ok(res, { total: list.length, list });
});

route('GET', '/api/policies/:id', (req, res, params) => {
  const p = db.policies.find((x) => x.id === params.id);
  if (!p) return bad(res, '政策不存在', 404);
  ok(res, p);
});

/* 政策智能匹配 */
route('POST', '/api/policies/match', async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return bad(res, e.message);
  }
  const { industry = '', scale = '', type = '', ai = false } = body;

  const scored = db.policies.map((p) => {
    let score = 0;
    const why = [];
    if (industry && p.industries.some((i) => i.includes(industry) || industry.includes(i))) {
      score += 50;
      why.push('产业方向匹配');
    }
    if (p.industries.includes('全产业')) {
      score += 20;
      why.push('面向全产业');
    }
    if (type && p.types.some((t) => t.includes(type))) {
      score += 30;
      why.push('支持方式匹配');
    }
    if (ai && p.aiRelevant) {
      score += 40;
      why.push('适用 AI / 数字内容企业');
    }
    if (scale === 'small' && /青年|创业|人才/.test(p.title + p.types.join(''))) {
      score += 25;
      why.push('适合中小企业与初创团队');
    }
    if (p.hot) score += 5;
    return { policy: p, score, why };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  ok(res, {
    total: scored.length,
    criteria: { industry, scale, type, ai },
    list: scored.map((x) => ({
      id: x.policy.id,
      title: x.policy.title,
      docNo: x.policy.docNo,
      org: x.policy.org,
      level: x.policy.level,
      amount: x.policy.amount,
      score: x.score,
      why: x.why,
    })),
  });
});

/* --- 产业地图 --- */
route('GET', '/api/industries', (req, res) => ok(res, { total: INDUSTRIES.length, list: INDUSTRIES }));

route('GET', '/api/industries/:key', (req, res, params) => {
  const it = INDUSTRIES.find((x) => x.key === params.key);
  if (!it) return bad(res, '产业不存在', 404);
  ok(res, it);
});

/* --- 载体 --- */
route('GET', '/api/carriers', (req, res, params, url) => {
  const focus = url.searchParams.get('focus') || '';
  let list = CARRIERS.slice();
  if (focus) list = list.filter((c) => c.focus.some((f) => f.includes(focus)));
  ok(res, { total: list.length, list });
});

/* --- AI 招商问答 --- */
route('POST', '/api/ask', async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return bad(res, e.message);
  }
  const q = String(body.q || '').trim();
  if (!q) return bad(res, '请输入问题');
  if (q.length > 300) return bad(res, '问题太长，请控制在 300 字以内');

  // 关键词打分
  const lower = q.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const item of QA) {
    let s = 0;
    for (const k of item.keywords) {
      if (lower.includes(k.toLowerCase())) s += k.length >= 3 ? 3 : 2;
    }
    if (s > bestScore) {
      bestScore = s;
      best = item;
    }
  }

  if (!best || bestScore < 2) {
    return ok(res, {
      matched: false,
      answer: FALLBACK_ANSWER,
      policies: [],
      carriers: [],
    });
  }

  const policies = (best.links || [])
    .map((id) => db.policies.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => ({ id: p.id, title: p.title, docNo: p.docNo, amount: p.amount }));
  const carriers = (best.carriers || [])
    .map((id) => CARRIERS.find((c) => c.id === id))
    .filter(Boolean)
    .map((c) => ({ id: c.id, name: c.name, area: c.area }));

  ok(res, { matched: true, answer: best.answer, policies, carriers });
});

/* --- 意向登记 --- */
route('POST', '/api/leads', async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return bad(res, e.message);
  }
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const company = String(body.company || '').trim();
  const industry = String(body.industry || '').trim();
  const message = String(body.message || '').trim();

  if (!name) return bad(res, '请填写称呼');
  if (!phone) return bad(res, '请填写联系电话');
  if (!/^[0-9+\-\s()]{6,20}$/.test(phone)) return bad(res, '请填写有效的联系电话');

  // 10 分钟内同号码去重
  const now = Date.now();
  const dup = db.leads.find(
    (l) => l.phone === phone && now - new Date(l.createdAt).getTime() < 10 * 60 * 1000,
  );
  if (dup) {
    return json(res, 200, {
      ok: true,
      data: { id: dup.id, duplicate: true, message: '我们已收到你的登记，会在 1 个工作日内联系你' },
    });
  }

  const lead = {
    id: newId('lead'),
    name,
    phone,
    company,
    industry,
    message,
    status: 'new',
    note: '',
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };
  db.leads.unshift(lead);
  persist();
  ok(res, { id: lead.id, duplicate: false, message: '登记成功，我们会在 1 个工作日内联系你' });
});

/* --- 招商项目 --- */
route('GET', '/api/projects', (req, res) => ok(res, { total: PROJECTS.length, list: PROJECTS }));

route('GET', '/api/projects/:key', (req, res, params) => {
  const p = PROJECTS.find((x) => x.key === params.key);
  if (!p) return bad(res, '项目不存在', 404);
  ok(res, p);
});

/* --- 短剧展示墙 --- */
route('GET', '/api/shows', (req, res, params, url) => {
  const type = url.searchParams.get('type') || '';
  let list = SHOWS.slice();
  if (type) list = list.filter((x) => x.type.includes(type));
  ok(res, { total: list.length, list });
});

/* --- 丽水名片 --- */
route('GET', '/api/honors', (req, res) => {
  const total = HONORS.reduce((a, g) => a + g.items.length, 0);
  ok(res, { total, groups: HONORS });
});

/* --- 服务商申请 --- */
route('POST', '/api/agent-applications', async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return bad(res, e.message);
  }
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const org = String(body.org || '').trim();
  const kind = String(body.kind || '').trim();
  if (!name) return bad(res, '请填写联系人');
  if (!phone) return bad(res, '请填写联系电话');
  if (!/^[0-9+\-\s()]{6,20}$/.test(phone)) return bad(res, '请填写有效的联系电话');
  if (!org) return bad(res, '请填写机构名称');

  const now = Date.now();
  const dup = (db.agentApps || []).find(
    (a) => a.phone === phone && now - new Date(a.createdAt).getTime() < 10 * 60 * 1000,
  );
  if (dup) {
    return ok(res, { id: dup.id, duplicate: true, message: '我们已收到你的申请，会尽快联系你' });
  }
  const app = {
    id: newId('app'), name, phone, org, kind,
    resource: String(body.resource || '').trim(),
    status: 'pending',
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };
  if (!Array.isArray(db.agentApps)) db.agentApps = [];
  db.agentApps.unshift(app);
  persist();
  ok(res, { id: app.id, duplicate: false, message: '申请已提交，我们会在 2 个工作日内联系你' });
});

route('GET', '/api/admin/agent-applications', (req, res) =>
  ok(res, { total: (db.agentApps || []).length, list: db.agentApps || [] }));

/* --- 后台 --- */
route('GET', '/api/admin/leads', (req, res, params, url) => {
  const status = url.searchParams.get('status') || '';
  let list = db.leads.slice();
  if (status) list = list.filter((l) => l.status === status);
  const byStatus = {};
  for (const s of ['new', 'contacted', 'visiting', 'landed', 'closed']) {
    byStatus[s] = db.leads.filter((l) => l.status === s).length;
  }
  ok(res, { total: list.length, byStatus, list });
});

route('PATCH', '/api/admin/leads/:id', async (req, res, params) => {
  const lead = db.leads.find((l) => l.id === params.id);
  if (!lead) return bad(res, '线索不存在', 404);
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return bad(res, e.message);
  }
  const allowed = ['new', 'contacted', 'visiting', 'landed', 'closed'];
  if (body.status) {
    if (!allowed.includes(body.status)) return bad(res, '非法状态');
    lead.status = body.status;
  }
  if (typeof body.note === 'string') lead.note = body.note;
  lead.updatedAt = new Date().toISOString();
  persist();
  ok(res, lead);
});

/* --- 后台看板 --- */
route('GET', '/api/admin/stats', (req, res) => {
  const byIndustry = {};
  for (const l of db.leads) {
    const k = l.industry || '未填写';
    byIndustry[k] = (byIndustry[k] || 0) + 1;
  }
  ok(res, {
    leads: {
      total: db.leads.length,
      byStatus: ['new', 'contacted', 'visiting', 'landed', 'closed'].reduce((a, s) => {
        a[s] = db.leads.filter((l) => l.status === s).length;
        return a;
      }, {}),
      byIndustry,
    },
    content: {
      policies: db.policies.length,
      industries: INDUSTRIES.length,
      carriers: CARRIERS.length,
      qa: QA.length,
    },
  });
});

/* ------------------------------------------------------------------ */
/* 服务                                                                */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (!p.startsWith('/api')) return serveStatic(res, req.url);

  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = p.match(r.re);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    try {
      return await r.handler(req, res, params, url);
    } catch (e) {
      console.error('  handler error:', e);
      return bad(res, '服务端错误：' + e.message, 500);
    }
  }
  return json(res, 404, { ok: false, error: '接口不存在：' + p });
});

loadDb();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`丽水招商引资数字化平台原型  http://127.0.0.1:${PORT}`);
  console.log(`  政策 ${db.policies.length} 条 / 产业 ${INDUSTRIES.length} 个 / `
    + `载体 ${CARRIERS.length} 个 / 问答 ${QA.length} 组 / 线索 ${db.leads.length} 条`);
});

process.on('SIGINT', () => {
  if (db) fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  process.exit(0);
});
