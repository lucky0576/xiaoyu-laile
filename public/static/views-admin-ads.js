/**
 * 后台：广告位管理（流量主变现）
 *
 * 管理员在这里启用/关闭广告位，粘贴百度联盟、360 联盟或 Google AdSense 的代码。
 * 配置保存到后端 settings（id: ads），前端 ads.js 读取 /api/ads/config 渲染。
 */
import * as ui from './ui.js';
import { api } from './api.js';

export async function renderAdminAds(ctx) {
  if (!ctx.requireLogin || !ctx.requireLogin()) return { title: '广告位管理', content: '', showBack: true };
  if (!ctx.state.user?.isAdmin) {
    return { title: '广告位管理', content: ui.emptyState('🔒', '仅管理员可操作'), showBack: true };
  }

  let cfg;
  try {
    cfg = await api.get('/api/admin/ads');
  } catch (err) {
    return { title: '广告位管理', content: ui.emptyState('⚠️', err.message || '读取失败'), showBack: true };
  }

  const slots = cfg.slots || [];
  const providerOptions = (current) => (cfg.providers || []).map((p) =>
    `<option value="${ui.esc(p.id)}" ${p.id === current ? 'selected' : ''}>${ui.esc(p.label)}</option>`).join('');

  const slotHtml = (s) => `<div class="card card-pad mb12" data-slot-card="${ui.esc(s.id)}">
    <div class="row between mb8">
      <div><div class="strong">${ui.esc(s.name)}</div><div class="tiny dim">${ui.esc(s.desc || '')}</div></div>
      <label class="checkbox small"><input type="checkbox" data-field="enabled" ${s.enabled ? 'checked' : ''}> 启用</label>
    </div>
    <div class="row gap8 mb8" style="flex-wrap:wrap">
      <label class="tiny dim" style="flex:1;min-width:180px">广告来源
        <select class="input" data-field="provider">${providerOptions(s.provider || 'off')}</select>
      </label>
      <label class="tiny dim" style="width:110px">高度(px)
        <input class="input" type="number" min="40" max="600" data-field="height" value="${Number(s.height) || 120}">
      </label>
    </div>
    <label class="tiny dim" style="display:block">AdSense 广告单元 ID（仅 adsense 用）
      <input class="input" type="text" data-field="adsenseSlot" value="${ui.esc(s.adsenseSlot || '')}" placeholder="例如 1234567890">
    </label>
    <label class="tiny dim" style="display:block;margin-top:8px">广告代码（百度联盟 / 360 联盟 / 其他平台给的 HTML+JS 代码，整段粘贴）
      <textarea class="textarea" data-field="code" style="min-height:96px;font-family:ui-monospace,Consolas,monospace;font-size:12px" placeholder="粘贴联盟后台生成的广告位代码">${ui.esc(s.code || '')}</textarea>
    </label>
  </div>`;

  const html = `<div class="page">
    <div class="card card-pad mb12">
      <div class="strong mb6">广告位（流量主变现）</div>
      <div class="tiny dim" style="line-height:1.8">
        这里不是投放广告，而是在小鱼来了页面展示百度联盟 / 360 联盟 / Google AdSense 的广告，按平台结算获得分成。<br>
        需先在对应平台申请成为流量主并通过审核，再把平台提供的代码粘贴到下面。<br>
        Google AdSense 另需通过审核，填写 AdSense 客户端 ID + 各广告位的广告单元 ID。
      </div>
    </div>
    <div class="card card-pad mb12">
      <label class="checkbox"><input type="checkbox" id="ad-global-enabled" ${cfg.enabled ? 'checked' : ''}> <span class="strong">启用全站广告位</span></label>
      <label class="tiny dim" style="display:block;margin-top:10px">Google AdSense 客户端 ID（ca-pub- 开头，用 AdSense 时填）
        <input class="input" id="ad-adsense-client" value="${ui.esc(cfg.adsenseClient || '')}" placeholder="ca-pub-1234567890123456">
      </label>
      <div class="tiny dim mt6">当前状态：${cfg.enabled ? '已启用' : '未启用'}${cfg.updatedAt ? ' · 上次保存 ' + ui.esc(cfg.updatedAt) : ''}</div>
    </div>
    ${slots.map(slotHtml).join('')}
    <div class="card card-pad">
      <button class="btn btn-primary btn-block" id="ad-save" type="button">保存广告位配置</button>
      <div class="tiny dim center mt8" id="ad-save-status"></div>
    </div>
  </div>`;

  return {
    title: '广告位管理',
    content: html,
    showBack: true,
    mount(root) {
      const status = root.querySelector('#ad-save-status');
      const btn = root.querySelector('#ad-save');
      btn?.addEventListener('click', async () => {
        const payload = {
          enabled: Boolean(root.querySelector('#ad-global-enabled')?.checked),
          adsenseClient: String(root.querySelector('#ad-adsense-client')?.value || '').trim(),
          slots: {},
        };
        root.querySelectorAll('[data-slot-card]').forEach((card) => {
          const id = card.getAttribute('data-slot-card');
          const get = (name) => card.querySelector(`[data-field="${name}"]`);
          payload.slots[id] = {
            enabled: Boolean(get('enabled')?.checked),
            provider: String(get('provider')?.value || 'off'),
            height: Number(get('height')?.value) || 120,
            adsenseSlot: String(get('adsenseSlot')?.value || '').trim(),
            code: String(get('code')?.value || ''),
          };
        });
        btn.disabled = true;
        if (status) status.textContent = '正在保存…';
        try {
          await api.put('/api/admin/ads', payload);
          if (status) status.textContent = '已保存，刷新页面后生效';
          try { window.XYAds?.reload?.(); } catch { /* ignore */ }
        } catch (err) {
          if (status) status.textContent = '保存失败：' + (err.message || '请稍后重试');
        } finally {
          btn.disabled = false;
        }
      });
    },
  };
}

export default { renderAdminAds };
