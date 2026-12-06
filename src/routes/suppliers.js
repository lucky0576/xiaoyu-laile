/**
 * 大厂供应商入库 —— 接口
 *
 * 公开：
 *   GET  /api/suppliers/meta            分类 / 通用流程 / 材料清单 / 门槛 / 易错点
 *   GET  /api/suppliers                 列表（搜索 / 分类筛选 / 分页）
 *   GET  /api/suppliers/:id             单条详情
 *
 * 管理端：
 *   GET    /api/admin/suppliers                全部（含未发布）
 *   POST   /api/admin/suppliers                新增
 *   PUT    /api/admin/suppliers/:id            修改
 *   DELETE /api/admin/suppliers/:id            删除
 *   POST   /api/admin/suppliers/import         批量导入（JSON 数组 / TSV）
 *   POST   /api/admin/suppliers/clear-imported 清空
 *
 * 存储：database 集合 suppliers（不进代码，运营随时可加）
 */
import { httpError } from '../http/app.js';
import db, { newId } from '../store/db.js';
import { data, fail, str, num, mustAuth } from './_util.js';
import {
  SUPPLIER_META,
  SUPPLIER_CATEGORIES,
  SUPPLIER_KINDS,
  SUPPLIER_DIFFICULTY,
  SUPPLIER_FLOW,
  SUPPLIER_MATERIALS,
  SUPPLIER_THRESHOLDS,
  SUPPLIER_PITFALLS,
  SUPPLIER_IMPORT_DOC,
} from '../data/suppliers.js';

const col = () => db.collection('suppliers');

const CAT_KEYS = new Set(SUPPLIER_CATEGORIES.map((c) => c.key));
const DIFF_KEYS = new Set(SUPPLIER_DIFFICULTY.map((d) => d.key));
const KIND_KEYS = new Set(SUPPLIER_KINDS.map((k) => k.key));
const KIND_NAME = Object.fromEntries(SUPPLIER_KINDS.map((k) => [k.key, k.name]));

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

/** 「a;b;c」或数组 → 干净的字符串数组 */
function toList(v, max = 30) {
  if (Array.isArray(v)) {
    return v.map((x) => String(x || '').trim()).filter(Boolean).slice(0, max);
  }
  return String(v || '')
    .split(/[;\n|]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, max);
}

/** 只允许 http/https 链接，其他一律丢掉（防 javascript: 注入） */
function safeUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s.slice(0, 300) : '';
}

/** 归一化一条大厂记录 */
function normalize(body, existing = {}) {
  const company = str(body.company, 120) || existing.company || '';
  if (!company) throw httpError(400, '企业名称不能为空');

  const catRaw = str(body.category, 30);
  const category = CAT_KEYS.has(catRaw) ? catRaw : existing.category || 'other';

  const diffRaw = str(body.difficulty, 10);
  const difficulty = DIFF_KEYS.has(diffRaw) ? diffRaw : existing.difficulty || 'mid';

  const kindRaw = str(body.kind, 20);
  const kind = KIND_KEYS.has(kindRaw) ? kindRaw : existing.kind || 'supplier';

  return {
    company,
    shortName: str(body.shortName, 40) || existing.shortName || company.slice(0, 12),
    category,
    kind,
    logo: str(body.logo, 300) || existing.logo || '',
    industry: str(body.industry, 60) || existing.industry || '',
    portal: safeUrl(body.portal) || existing.portal || '',
    portalNote: str(body.portalNote, 200) || existing.portalNote || '',
    requirements: body.requirements !== undefined ? toList(body.requirements) : existing.requirements || [],
    materials: body.materials !== undefined ? toList(body.materials) : existing.materials || [],
    scope: body.scope !== undefined ? toList(body.scope) : existing.scope || [],
    flow: body.flow !== undefined ? toList(body.flow) : existing.flow || [],
    cycle: str(body.cycle, 40) || existing.cycle || '',
    difficulty,
    source: str(body.source, 300) || existing.source || '',
    note: str(body.note, 500) || existing.note || '',
    status: str(body.status, 20) === 'draft' ? 'draft' : existing.status || 'published',
  };
}

/** 公开视图：去掉内部字段 */
function publicItem(x) {
  return {
    id: x.id,
    company: x.company,
    shortName: x.shortName,
    category: x.category,
    kind: x.kind || 'supplier',
    kindName: KIND_NAME[x.kind || 'supplier'] || '供应商入库',
    logo: x.logo || '',
    industry: x.industry,
    portal: x.portal,
    portalNote: x.portalNote,
    requirements: x.requirements || [],
    materials: x.materials || [],
    scope: x.scope || [],
    flow: x.flow || [],
    cycle: x.cycle,
    difficulty: x.difficulty,
    source: x.source,
    note: x.note,
    updatedAt: x.updatedAt,
  };
}

/* ---------------- 批量导入解析 ---------------- */

function parseImport(text) {
  const raw = String(text || '').trim();
  if (!raw) return [];

  // ① JSON 数组
  if (raw.startsWith('[') || raw.startsWith('{')) {
    const j = JSON.parse(raw);
    return Array.isArray(j) ? j : [j];
  }

  // ② TSV：首行表头
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const heads = lines[0].split('\t').map((h) => h.trim());
  const out = [];
  for (const line of lines.slice(1)) {
    const cells = line.split('\t');
    const row = {};
    heads.forEach((h, i) => {
      row[h] = (cells[i] ?? '').trim();
    });
    out.push(row);
  }
  return out;
}

export default function registerSupplierRoutes(app) {
  /* ================================================================ */
  /* 公开                                                              */
  /* ================================================================ */

  app.get('/api/suppliers/meta', (req, res) =>
    data(res, {
      meta: SUPPLIER_META,
      categories: SUPPLIER_CATEGORIES,
      kinds: SUPPLIER_KINDS,
      difficulty: SUPPLIER_DIFFICULTY,
      flow: SUPPLIER_FLOW,
      materials: SUPPLIER_MATERIALS,
      thresholds: SUPPLIER_THRESHOLDS,
      pitfalls: SUPPLIER_PITFALLS,
      total: col().find((x) => x.status !== 'draft').length,
    }),
  );

  app.get('/api/suppliers', (req, res) => {
    const q = str(req.query.q, 60).toLowerCase();
    const category = str(req.query.category, 30);
    const kind = str(req.query.kind, 20);
    const difficulty = str(req.query.difficulty, 10);
    const page = Math.max(1, num(req.query.page, 1));
    const pageSize = Math.min(Math.max(1, num(req.query.pageSize, 20)), 100);

    let items = col().find((x) => x.status !== 'draft');

    if (category && CAT_KEYS.has(category)) {
      items = items.filter((x) => x.category === category);
    }
    if (kind && KIND_KEYS.has(kind)) {
      items = items.filter((x) => (x.kind || 'supplier') === kind);
    }
    if (difficulty && DIFF_KEYS.has(difficulty)) {
      items = items.filter((x) => x.difficulty === difficulty);
    }
    if (q) {
      items = items.filter((x) =>
        [x.company, x.shortName, x.industry, x.note, ...(x.scope || []), ...(x.requirements || [])]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      );
    }

    // 已录入且信息越全的排前面
    items.sort((a, b) => {
      const score = (x) => (x.portal ? 2 : 0) + (x.requirements || []).length;
      return score(b) - score(a) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });

    const total = items.length;
    const start = (page - 1) * pageSize;

    // 分类计数（基于筛选后的结果，方便显示「共 N 家」）
    const byCategory = {};
    const byKind = {};
    for (const x of items) {
      byCategory[x.category] = (byCategory[x.category] || 0) + 1;
      const k = x.kind || 'supplier';
      byKind[k] = (byKind[k] || 0) + 1;
    }

    return data(res, {
      items: items.slice(start, start + pageSize).map(publicItem),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      byCategory,
      byKind,
    });
  });

  app.get('/api/suppliers/:id', (req, res) => {
    const rec = col().get(req.params.id);
    if (!rec || rec.status === 'draft') throw httpError(404, '这条入库资料不存在或尚未发布');
    return data(res, publicItem(rec));
  });

  /* ================================================================ */
  /* 管理端                                                            */
  /* ================================================================ */

  app.get('/api/admin/suppliers', (req, res) => {
    mustAdmin(req);
    const items = col().all();
    items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return data(res, {
      items,
      total: items.length,
      /** 前端录入表单要用 */
      categories: SUPPLIER_CATEGORIES,
      kinds: SUPPLIER_KINDS,
      difficulty: SUPPLIER_DIFFICULTY,
      importDoc: SUPPLIER_IMPORT_DOC,
    });
  });

  app.post('/api/admin/suppliers', (req, res) => {
    const user = mustAdmin(req);
    let payload;
    try {
      payload = normalize(req.body || {});
    } catch (e) {
      return fail(res, e.message || '数据不合法');
    }

    // 同名去重（大小写/空格不敏感）
    const key = payload.company.replace(/\s/g, '').toLowerCase();
    const dup = col().findOne((x) => String(x.company || '').replace(/\s/g, '').toLowerCase() === key);
    if (dup) return fail(res, `已存在同名企业：${dup.company}`, 409, 'duplicate');

    const now = new Date().toISOString();
    const rec = col().insert({
      id: newId('sup'),
      ...payload,
      createdAt: now,
      updatedAt: now,
      createdBy: user.nickname || user.id,
    });
    db.flush();
    return data(res, rec, 201);
  });

  app.put('/api/admin/suppliers/:id', (req, res) => {
    const user = mustAdmin(req);
    const rec = col().get(req.params.id);
    if (!rec) throw httpError(404, '记录不存在');

    let payload;
    try {
      payload = normalize(req.body || {}, rec);
    } catch (e) {
      return fail(res, e.message || '数据不合法');
    }

    col().update(rec.id, {
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: user.nickname || user.id,
    });
    db.flush();
    return data(res, col().get(rec.id));
  });

  app.delete('/api/admin/suppliers/:id', (req, res) => {
    mustAdmin(req);
    const rec = col().get(req.params.id);
    if (!rec) throw httpError(404, '记录不存在');
    col().remove(rec.id);
    db.flush();
    return data(res, { removed: true });
  });

  /** 批量导入 */
  app.post('/api/admin/suppliers/import', (req, res) => {
    const user = mustAdmin(req);
    const text = String(req.body?.text || '');
    if (text.length > 400_000) return fail(res, '导入内容过大，请分批导入', 413, 'too_large');

    let rows;
    try {
      rows = parseImport(text);
    } catch (e) {
      return fail(res, '解析失败：' + (e.message || '格式不对'));
    }
    if (!rows.length) return fail(res, '没有解析出任何数据');

    const now = new Date().toISOString();
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const errors = [];

    for (const [i, row] of rows.entries()) {
      try {
        const payload = normalize(row);
        const key = payload.company.replace(/\s/g, '').toLowerCase();
        const exist = col().findOne((x) => String(x.company || '').replace(/\s/g, '').toLowerCase() === key);

        if (exist) {
          // 同名：用新数据覆盖非空字段（相当于更新），便于反复导入修订版
          const merged = {};
          for (const [k, v] of Object.entries(payload)) {
            const isEmpty =
              v === '' || v === null || v === undefined || (Array.isArray(v) && v.length === 0);
            merged[k] = isEmpty ? exist[k] : v;
          }
          col().update(exist.id, { ...merged, updatedAt: now, updatedBy: user.nickname || user.id });
          updated += 1;
        } else {
          col().insert({
            id: newId('sup'),
            ...payload,
            createdAt: now,
            updatedAt: now,
            createdBy: user.nickname || user.id,
          });
          added += 1;
        }
      } catch (e) {
        skipped += 1;
        if (errors.length < 10) errors.push(`第 ${i + 1} 条：${e.message || '数据不合法'}`);
      }
    }

    db.flush();
    return data(res, { added, updated, skipped, total: rows.length, errors });
  });

  app.post('/api/admin/suppliers/clear-imported', (req, res) => {
    mustAdmin(req);
    const all = col().all();
    let removed = 0;
    for (const x of all) {
      col().remove(x.id);
      removed += 1;
    }
    db.flush();
    return data(res, { removed });
  });

  return app;
}
