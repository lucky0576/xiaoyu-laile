# -*- coding: utf-8 -*-
"""cities 为空时，用平台行政区表从标题里认城市"""
import io

p = 'src/services/mp-listing-article.js'
s = io.open(p, encoding='utf-8').read()

old = '''function cityOf(l) {
  const c = namesOf(l.cities);
  if (c.length) return c[0];
  const m = clean(`${l.title} ${l.subtitle || ''}`).match(/([\\u4e00-\\u9fa5]{2,6}?(?:市|县|区|镇))/);
  return m ? m[1] : '';
}'''

new = '''/* 一次性建「城市名 → 标准名」索引，19% 的招投标没有 cities 字段，靠标题兜底 */
let _cityIndex = null;
function cityIndex() {
  if (_cityIndex) return _cityIndex;
  const city = new Map();   // 杭州 → 杭州市
  const prov = new Map();   // 浙江 → 浙江省
  try {
    for (const p of CITIES) {
      if (p?.short) prov.set(p.short, p.name || p.short);
      if (p?.name) prov.set(p.name, p.name);
      for (const c of p?.cities || []) {
        const n = clean(c?.name);
        if (!n) continue;
        city.set(n, n);
        const shortName = n.replace(/[市区县旗盟]$/, '');
        if (shortName.length >= 2) city.set(shortName, n);
      }
    }
  } catch {
    /* 拿不到行政区表就退化成只用正则 */
  }
  _cityIndex = { city, prov };
  return _cityIndex;
}

function cityOf(l) {
  const c = namesOf(l.cities);
  if (c.length) return c[0];

  const hay = clean(`${l.title || ''} ${l.subtitle || ''}`);

  // ① 先用行政区表匹配（长的优先，避免「南京」被「京」这类短词抢先）
  const { city, prov } = cityIndex();
  const hits = [];
  for (const [k, v] of city) {
    if (k.length >= 2 && hay.includes(k)) hits.push([k.length, v]);
  }
  if (hits.length) {
    hits.sort((a, b) => b[0] - a[0]);
    return hits[0][1];
  }

  // ② 省名兜底
  for (const [k, v] of prov) {
    if (k.length >= 2 && hay.includes(k)) return v;
  }

  // ③ 最后用正则
  const m = hay.match(/([\\u4e00-\\u9fa5]{2,6}?(?:市|县|区|镇))/);
  return m ? m[1] : '';
}'''

assert old in s, 'cityOf not found'
s = s.replace(old, new, 1)

# 补 import CITIES
if 'CITIES' not in s.split('\n\n')[0] or 'from \'../data/taxonomy.js\'' not in s:
    anchor = "import { httpError } from '../http/app.js';"
    assert anchor in s
    s = s.replace(anchor, "import { CITIES } from '../data/taxonomy.js';\n" + anchor, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加行政区表兜底')
