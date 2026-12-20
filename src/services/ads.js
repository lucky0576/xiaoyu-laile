/**
 * 广告位设置（流量主 / 媒体变现）
 *
 * 小鱼来了不自己投放广告，而是在页面预留广告位，
 * 让站点管理员粘贴百度联盟 / 360 联盟 / Google AdSense 等媒体代码后展示，按平台规则获得广告分成。
 *
 * 配置存 settings 集合（id: ads），前端通过 /api/ads/config 只拿公开字段。
 */
import db from '../store/db.js';

const ID = 'ads';
const settings = () => db.collection('settings');

/** 可以在页面上放广告的位置（island 页面按 slot id 使用） */
export const AD_SLOT_DEFS = [
  { id: 'home_mid', name: '首页信息流中部', desc: '首页「需求广场」下方，手机/PC 自适应', defaultHeight: 120 },
  { id: 'home_bottom', name: '首页底部', desc: '首页页脚上方', defaultHeight: 120 },
  { id: 'detail_bottom', name: '详情页底部', desc: '信息详情页内容下方', defaultHeight: 120 },
];

const PROVIDERS = ['off', 'adsense', 'baidu', '360', 'custom'];
const PROVIDER_LABELS = {
  off: '不展示',
  adsense: 'Google AdSense',
  baidu: '百度联盟（粘贴代码）',
  '360': '360 联盟（粘贴代码）',
  custom: '其他联盟 / 自定义代码',
};

function cleanText(v, max = 30000) {
  return String(v ?? '').slice(0, max).trim();
}

function normalizeAdsenseClient(v) {
  const s = cleanText(v, 80).replace(/\s+/g, '');
  if (!s) return '';
  if (!/^ca-pub-\d{10,20}$/.test(s)) throw new Error('AdSense 客户端 ID 格式应为 ca-pub-数字，例如 ca-pub-1234567890123456');
  return s;
}

function normalizeSlot(input = {}, def = {}) {
  const provider = PROVIDERS.includes(String(input.provider || '')) ? String(input.provider) : 'off';
  const height = Math.max(40, Math.min(600, Math.trunc(Number(input.height) || def.defaultHeight || 120)));
  let adsenseSlot = cleanText(input.adsenseSlot, 40);
  if (adsenseSlot && !/^\d{6,20}$/.test(adsenseSlot)) throw new Error(`${def.name || '广告位'}的 AdSense 广告单元 ID 应为数字`);
  const code = cleanText(input.code, 30000);
  return {
    enabled: Boolean(input.enabled) && provider !== 'off',
    provider,
    height,
    adsenseSlot,
    code,
  };
}

function readStored() {
  const rec = settings().get(ID);
  if (!rec || typeof rec !== 'object') return null;
  const rawSlots = rec.slots && typeof rec.slots === 'object' ? rec.slots : {};
  const slots = {};
  for (const def of AD_SLOT_DEFS) {
    slots[def.id] = normalizeSlot(rawSlots[def.id] || {}, def);
  }
  let adsenseClient = '';
  try { adsenseClient = normalizeAdsenseClient(rec.adsenseClient); } catch { /* 旧配置格式不对时忽略，避免整站读配置崩掉 */ }
  return { enabled: Boolean(rec.enabled), adsenseClient, slots, updatedAt: String(rec.updatedAt || '') };
}

/** 前端公开配置：只返回已开启且配置完整的广告位 */
export function adsConfigPublic() {
  const stored = readStored();
  if (!stored || !stored.enabled) return { enabled: false, adsenseClient: '', slots: {} };
  const slots = {};
  for (const def of AD_SLOT_DEFS) {
    const s = stored.slots[def.id];
    if (!s || !s.enabled) continue;
    const ready = s.provider === 'adsense'
      ? Boolean(stored.adsenseClient && s.adsenseSlot)
      : Boolean(s.code);
    if (!ready) continue;
    slots[def.id] = {
      provider: s.provider,
      height: s.height,
      adsenseSlot: s.adsenseSlot,
      code: s.code,
    };
  }
  return { enabled: true, adsenseClient: stored.adsenseClient, slots };
}

/** 管理端：返回全部配置 + 广告位说明 */
export function adminAdsSettings() {
  const stored = readStored() || { enabled: false, adsenseClient: '', slots: {}, updatedAt: '' };
  return {
    enabled: stored.enabled,
    adsenseClient: stored.adsenseClient,
    updatedAt: stored.updatedAt,
    providers: PROVIDERS.map((id) => ({ id, label: PROVIDER_LABELS[id] })),
    slots: AD_SLOT_DEFS.map((def) => ({
      id: def.id,
      name: def.name,
      desc: def.desc,
      ...stored.slots[def.id],
    })),
  };
}

export function saveAdsSettings(input = {}) {
  const enabled = Boolean(input.enabled);
  const adsenseClient = normalizeAdsenseClient(input.adsenseClient);
  const rawSlots = input.slots && typeof input.slots === 'object' ? input.slots : {};
  const slots = {};
  for (const def of AD_SLOT_DEFS) {
    slots[def.id] = normalizeSlot(rawSlots[def.id] || {}, def);
  }
  const next = { enabled, adsenseClient, slots, updatedAt: new Date().toISOString() };
  const col = settings();
  const existing = col.get(ID);
  if (existing) col.update(ID, next);
  else col.insert({ id: ID, ...next });
  return adminAdsSettings();
}

export default { AD_SLOT_DEFS, adsConfigPublic, adminAdsSettings, saveAdsSettings };
