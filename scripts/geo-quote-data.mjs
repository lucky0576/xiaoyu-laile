#!/usr/bin/env node
/**
 * 把 GEO 页面里要画进图的字段导成 JSON，供 geo-quote-render.py 出图。
 *
 * 为什么要这一步：图上的价格和交付标准必须和页面同源（src/data/geo.js），
 * 否则改价之后图还是旧的，客户截个图就能拿来说事。
 *
 * 用法：node scripts/geo-quote-data.mjs > .tmp/geo-quote.json
 */
import { GEO_META, GEO_QUOTE, GEO_MEDIA, GEO_SELL, GEO_PACKAGES } from '../src/data/geo.js';

const out = {
  brand: GEO_META.operator || '小鱼来了',
  quote: {
    title: GEO_QUOTE.title,
    subtitle: GEO_QUOTE.subtitle,
    updatedAt: GEO_QUOTE.updatedAt,
    currency: GEO_QUOTE.currency,
    note: GEO_QUOTE.note,
    rows: (GEO_QUOTE.rows || []).map((r) => ({
      item: r.item,
      scope: r.scope,
      price: r.price + (r.unit && r.unit !== '每季' && r.unit !== '每年' && r.unit !== '一次' ? '' : ''),
      unit: r.unit,
      deliver: r.deliver,
      tag: r.tag || '',
      highlight: Boolean(r.highlight),
    })),
  },
  media: {
    title: GEO_MEDIA.title,
    desc: GEO_MEDIA.desc,
    note: GEO_MEDIA.note,
    prefs: (GEO_MEDIA.prefs || []).map((p) => ({ platform: p.platform, d: p.d })),
  },
  ecom: {
    title: GEO_SELL?.ecom?.title || 'GEO 电商版',
    sub: GEO_SELL?.ecom?.sub || '',
    rows: (GEO_SELL?.ecom?.rows || []).map((r) => ({ k: r.k, v: r.v })),
    note: GEO_SELL?.ecom?.note || '',
  },
  packages: (GEO_PACKAGES || []).map((p) => ({ name: p.name, price: p.price, unit: p.priceUnit })),
};

process.stdout.write(JSON.stringify(out, null, 2));
