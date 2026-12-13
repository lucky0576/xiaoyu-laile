/**
 * 小鱼来了 — 丽水经开区官网资讯抓取
 *
 * 数据源：https://kfq.lishui.gov.cn（丽水经济技术开发区官网）
 *
 * 为什么不用浏览器抓：
 * 栏目页本身是骨架，列表由 JS 调 /api-gateway/jpaas-publish-server/front/page/build/unit 填充。
 * 一开始用服务端直接 GET 栏目页只拿到 1 条，因为列表还没加载；
 * 后来把浏览器里抓到的真实请求参数（tplSetId / pageType / tagId / pageId）摸清，
 * 发现这个接口**纯 HTTP 就能调**，返回的是一段现成的列表 HTML。
 * 于是不需要 Playwright，零依赖、几秒跑完，服务器上也能定时跑。
 *
 * 站点是「大汉版通（WebGray）」CMS，换站点时这几个参数要重新摸：
 *   webId     站点号（丽水经开区是 3676）
 *   tplSetId  模板集 id
 *   pageId    栏目 id（各栏目不同）
 *   tagId     固定传「列表」
 */
import db, { newId } from '../store/db.js';

const API = 'https://kfq.lishui.gov.cn/api-gateway/jpaas-publish-server/front/page/build/unit';
const WEB_ID = '3676';
const TPL_SET_ID = 'J0JsqzJS0IcESixliy096';

/** 官网栏目：id 即 pageId */
export const COLUMNS = [
  { id: '1229215646', key: 'park', name: '园区动态' },
  { id: '1229215647', key: 'notice', name: '公示公告' },
  { id: '1229215636', key: 'invest', name: '双招双引' },
  { id: '1229693448', key: 'industry', name: '产业发展' },
  { id: '1229215713', key: 'broadcast', name: '开发区播报' },
];

const col = () => db.collection('kfq_news');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** 从列表片段里解析出 {title, url, date} */
export function parseList(html) {
  const out = [];
  const re = /<div[^>]*>\s*(?:<em[^>]*>\s*<\/em>\s*)?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<span[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/span>/gi;
  let m;
  while ((m = re.exec(html))) {
    const url = m[1].trim();
    const title = decodeEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    const date = m[3];
    if (!title || title.length < 6) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    out.push({ title, url, date });
  }
  // 兜底：没匹配到结构化列表时，退化成「a + 附近日期」
  if (!out.length) {
    const re2 = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    while ((m = re2.exec(html))) {
      const title = decodeEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      if (!title || title.length < 6) continue;
      const tail = html.slice(m.index, m.index + 600);
      const d = /(\d{4}-\d{2}-\d{2})/.exec(tail);
      out.push({ title, url: m[1].trim(), date: d ? d[1] : '' });
    }
  }
  return out;
}

async function fetchColumn(c) {
  const q = new URLSearchParams({
    parseType: 'bulidstatic',
    webId: WEB_ID,
    tplSetId: TPL_SET_ID,
    pageType: 'column',
    tagId: '列表',
    editType: 'null',
    pageId: c.id,
  });
  const res = await fetch(`${API}?${q.toString()}`, {
    headers: {
      'User-Agent': UA,
      Referer: `https://kfq.lishui.gov.cn/col/col${c.id}/index.html`,
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`官网接口返回 ${res.status}`);
  const j = await res.json();
  const html = (j && j.data && (j.data.html || j.data.content)) || '';
  return parseList(html);
}

/**
 * 抓全部栏目并入库。
 * 以 url 去重：同一条资讯只存一次，日期或标题变了就更新，保留 firstSeenAt。
 */
export async function crawlAll() {
  const now = new Date().toISOString();
  const existing = new Map(col().all().map((x) => [x.url, x]));
  let added = 0;
  let updated = 0;
  const errors = [];

  for (const c of COLUMNS) {
    let items = [];
    try {
      items = await fetchColumn(c);
    } catch (err) {
      errors.push({ col: c.name, error: String(err.message || err) });
      continue;
    }
    for (const it of items) {
      const old = existing.get(it.url);
      if (!old) {
        col().insert({
          id: newId('kfq'),
          col: c.key,
          colName: c.name,
          title: it.title,
          url: it.url,
          date: it.date,
          firstSeenAt: now,
          updatedAt: now,
        });
        added += 1;
      } else if (old.title !== it.title || old.date !== it.date) {
        col().update(old.id, { title: it.title, date: it.date, updatedAt: now });
        updated += 1;
      }
    }
  }
  return { added, updated, total: col().all().length, errors };
}

/** 对外列表：按日期倒序，可按栏目过滤 */
export function latest({ col: colKey = '', limit = 20 } = {}) {
  let rows = col().all();
  if (colKey) rows = rows.filter((x) => x.col === colKey);
  rows.sort((a, b) => {
    const d = String(b.date || '').localeCompare(String(a.date || ''));
    if (d !== 0) return d;
    return String(b.firstSeenAt || '').localeCompare(String(a.firstSeenAt || ''));
  });
  return {
    total: rows.length,
    items: rows.slice(0, Math.min(100, limit)).map((x) => ({
      id: x.id,
      col: x.col,
      colName: x.colName,
      title: x.title,
      url: x.url,
      date: x.date,
    })),
  };
}

/** 上次抓取时间，给前端显示「数据更新于…」 */
export function lastCrawlAt() {
  const rows = col().all();
  if (!rows.length) return '';
  return rows.map((x) => x.updatedAt || x.firstSeenAt || '').sort().pop() || '';
}

export default { crawlAll, latest, lastCrawlAt, parseList, COLUMNS };
