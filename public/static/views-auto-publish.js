/**
 * 小鱼来了 — 自动发布（#/auto-publish）
 *
 * 「我的 → 自动发布」入口页（管理员）：
 *   📰 公众号·订阅号 / 📰 公众号·服务号：把某天的平台汇总文章推到对应公众号草稿箱
 *   🎬 视频号：查看白天号/夜间号登录与今日队列，一键触发浏览器自动发布一条
 *   📕 小红书 / 🎵 抖音：扫码登录后，把今天的竖版短视频发布到对应平台
 *
 * 依赖接口：/api/auto-publish/*（仅管理员）、/api/mp/daily、/api/mp/push-draft（仅管理员）
 */
import { service, isLoggedIn } from './api.js';
import * as ui from './ui.js';

const TABS = [
  { id: 'mp-sub', name: '公众号·订阅号', short: '订阅号', icon: '📰', platform: 'mp', account: 'sub' },
  { id: 'mp-service', name: '公众号·服务号', short: '服务号', icon: '📰', platform: 'mp', account: 'service' },
  { id: 'shipinhao', name: '视频号', short: '视频号', icon: '🎬', platform: 'channels' },
  { id: 'xiaohongshu', name: '小红书', short: '小红书', icon: '📕', platform: 'social' },
  { id: 'douyin', name: '抖音', short: '抖音', icon: '🎵', platform: 'social' },
  { id: 'toutiao', name: '今日头条', short: '今日头条', icon: '📰', platform: 'article' },
  { id: 'weibo', name: '微博', short: '微博', icon: '🌤️', platform: 'article' },
  { id: 'baidu', name: '百度', short: '百度', icon: '🐾', platform: 'article' },
];

const STATUS_TEXT = {
  success: '已登录',
  waiting: '等待扫码',
  starting: '启动中',
  scanned: '已扫码，请在手机上确认',
  timeout: '二维码已过期',
  error: '出错',
  code_requested: '等待短信验证码',
  refreshing: '二维码刷新中',
  unknown: '未登录',
  logged_in_www_only: '已登录网页版，但未进入创作者中心',
  login_required: '未登录',
};

function todayCN() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 19).replace('T', ' ');
  return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

export async function renderAutoPublish(ctx, params = {}) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=' + encodeURIComponent('#/auto-publish'));
    return { title: '自动发布', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>', noTab: true };
  }
  const active = TABS.find((t) => t.id === params?.platform) || TABS[0];
  const isAdmin = Boolean(ctx.state.user?.isAdmin);

  const html = `<div class="page">
    <div class="card card-pad mb12">
      <div class="strong mb6">🚀 自动发布</div>
      <div class="tiny dim">把平台生成好的文章 / 短视频发到各平台官方账号（仅管理员）。</div>
      <div class="chips mt8" style="flex-wrap:wrap">
        ${TABS.map((t) => `<a class="chip ${t.id === active.id ? 'active' : ''}" href="#/auto-publish?platform=${t.id}">${t.icon} ${ui.esc(t.name)}</a>`).join('')}
      </div>
    </div>
    <div id="ap-body"><div class="card card-pad"><div class="small muted">加载中…</div></div></div>
  </div>`;

  return {
    title: '自动发布',
    showBack: true,
    activeTab: 'me',
    content: html,
    async mount(root) {
      const body = root.querySelector('#ap-body');
      if (!body) return;
      if (!isAdmin) {
        body.innerHTML = '<div class="card card-pad"><div class="small muted">仅管理员可以使用自动发布（发布到平台官方账号）。</div></div>';
        return;
      }
      let ov = null;
      let mpArt = null;
      let pollTimer = null;
      let busy = false;

      const stopPoll = () => {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      };
      const esc = (s) => ui.esc(String(s ?? ''));

      const loadOverview = async () => {
        try {
          ov = await service.autoPublishOverview();
          return true;
        } catch (e) {
          body.innerHTML = `<div class="card card-pad" style="color:#b91c1c">⚠️ ${esc(e?.message || '加载失败')}</div>`;
          return false;
        }
      };

      /* ------------------------------ 公众号 ------------------------------ */
      const renderMp = () => {
        const acc = active.account;
        const name = acc === 'sub' ? '订阅号' : '服务号';
        const info = (ov.mp || []).find((a) => a.account === acc) || {};
        mpArt = null;
        body.innerHTML = `
          <div class="card card-pad">
            <div class="row between mb6">
              <div class="strong">📰 公众号 · ${name}</div>
              <span class="badge ${info.configured ? 'ok' : 'warn'}">${info.configured ? '已配置' : '未配置'}</span>
            </div>
            <div class="tiny dim">把平台某天的汇总文章自动推到「${name}」草稿箱（自动封面）。进入公众号后台草稿箱后请检查排版并点「发表」。</div>
            ${info.nickname ? `<div class="tiny dim mt4">账号昵称：${esc(info.nickname)}</div>` : ''}
            ${info.needSecret ? '<div class="tiny mt6" style="color:#b45309">该号还缺 AppSecret，请到「公众号排产 → 双号配置」补全。</div>' : ''}
            <div class="row gap8 mt8" style="align-items:center;flex-wrap:wrap">
              <input type="date" id="ap-mp-date" class="input" style="width:auto" value="${esc(ov.today || todayCN())}">
              <button class="btn btn-sm btn-primary" id="ap-mp-load" type="button">查看这一天</button>
              <button class="btn btn-sm" id="ap-mp-push" type="button" disabled>推送到${name}草稿箱</button>
              <button class="btn btn-sm btn-primary" id="ap-mp-publish-now" type="button" disabled>🚀 自动发布（不用手动）</button>
            </div>
            <div id="ap-mp-info" class="mt8"><div class="tiny dim">选择日期后加载当天文章。</div></div>
          </div>`;

        const infoEl = body.querySelector('#ap-mp-info');
        const pushBtn = body.querySelector('#ap-mp-push');
        const publishNowBtn = body.querySelector('#ap-mp-publish-now');
        const loadBtn = body.querySelector('#ap-mp-load');
        const dateEl = body.querySelector('#ap-mp-date');

        loadBtn?.addEventListener('click', async () => {
          const d = dateEl?.value || todayCN();
          infoEl.innerHTML = '<div class="tiny dim">正在生成当天文章，通常 3—10 秒…</div>';
          loadBtn.disabled = true;
          try {
            const art = await service.mpDaily({ date: d });
            if (!art || art.empty) {
              mpArt = null;
              infoEl.innerHTML = `<div class="tiny" style="color:#b45309">${esc(d)} 没有可发的信息（当天平台没有新发布的内容）。</div>`;
              if (pushBtn) pushBtn.disabled = true;
              if (publishNowBtn) publishNowBtn.disabled = true;
              return;
            }
            mpArt = art;
            const s = art.stats || {};
            infoEl.innerHTML = `
              <div class="card card-pad" style="background:#f8fafc">
                <div class="row gap8" style="flex-wrap:wrap">
                  <span class="badge ok">${esc(art.date)}</span>
                  <span class="badge">${s.count || 0} 条信息</span>
                  <span class="badge">${s.cities || 0} 个城市</span>
                </div>
                <div class="small" style="font-weight:600;margin-top:8px">${esc(art.title || '')}</div>
                <div class="tiny dim mt4">${esc(art.digest || '')}</div>
              </div>`;
            if (pushBtn) pushBtn.disabled = !info.configured;
            if (publishNowBtn) publishNowBtn.disabled = !info.configured;
          } catch (e) {
            mpArt = null;
            infoEl.innerHTML = `<div class="tiny" style="color:#c0392b">⚠️ ${esc(e?.message || '加载失败')}</div>`;
            if (pushBtn) pushBtn.disabled = true;
            if (publishNowBtn) publishNowBtn.disabled = true;
          } finally {
            loadBtn.disabled = false;
          }
        });

        const doPush = async (publishNow) => {
          if (!mpArt) return;
          const okGo = await ui.confirmDialog({
            title: publishNow ? `自动发布到${name}` : `推送到${name}草稿箱`,
            message: publishNow
              ? `会把「${mpArt.title}」直接发布到${name}（调用微信发布接口，不需要再去后台点「发表」）。发布后公开可见。确认发布？`
              : `会把「${mpArt.title}」推到${name}草稿箱；不会直接群发，发表请到公众号后台点。继续？`,
            okText: publishNow ? '直接发布' : '推送',
          });
          if (!okGo) return;
          const btns = [pushBtn, publishNowBtn].filter(Boolean);
          btns.forEach((b) => {
            b.disabled = true;
          });
          const activeBtn = publishNow ? publishNowBtn : pushBtn;
          const old = activeBtn.textContent;
          activeBtn.textContent = publishNow ? '发布中，通常 10—30 秒…' : '推送中，通常 10—30 秒…';
          try {
            const payload = { date: mpArt.date, article: { ...mpArt }, account: acc };
            if (publishNow) payload.publishNow = true;
            const r = await service.mpPushDraft(payload);
            const results = r?.results || [];
            const ok = results.filter((x) => x.ok).length;
            const bad = results.filter((x) => !x.ok);
            if (publishNow) {
              const pr = r?.publishResults || [];
              const pubOk = pr.filter((x) => x.published);
              const pubBad = pr.filter((x) => !x.published);
              infoEl.innerHTML += `<div class="tiny mt8" style="color:${pubBad.length ? '#b45309' : '#0e8f5f'}">${pubOk.length ? `✅ 已提交发布（发布 ID ${esc(pubOk.map((x) => x.publishId).join('、'))}；公众号发布异步生效，通常 1 分钟内可见）` : '未提交发布'}${pubBad.length ? '；失败：' + esc(pubBad.map((x) => x.publishError || x.name).join('；')) : ''}</div>`;
              ui.toast(pubOk.length ? `已提交发布到${name}` : '发布失败', pubOk.length ? 'ok' : 'err');
              if (pubOk.length) activeBtn.textContent = '✅ 已提交发布';
              else activeBtn.disabled = false;
            } else {
              infoEl.innerHTML += `<div class="tiny mt8" style="color:${bad.length ? '#b45309' : '#0e8f5f'}">✅ 已推送到${name}草稿箱（成功 ${ok} 个）${bad.length ? '；失败：' + esc(bad.map((x) => x.error || x.name).join('；')) : ''}。请到公众号后台检查排版并发表。</div>`;
              ui.toast(`已进${name}草稿箱`, 'ok');
              activeBtn.textContent = '✅ 已在草稿箱';
            }
          } catch (e) {
            ui.toast(e?.message || (publishNow ? '发布失败' : '推送失败'), 'err');
            activeBtn.textContent = old;
            activeBtn.disabled = false;
            if (publishNow && pushBtn) pushBtn.disabled = false;
          }
        };
        pushBtn?.addEventListener('click', () => doPush(false));
        publishNowBtn?.addEventListener('click', () => doPush(true));
      };

      /* ------------------------------ 视频号 ------------------------------ */
      const renderChannels = () => {
        const ch = ov.channels || {};
        const accounts = ch.accounts || [];
        const items = ch.items || [];
        body.innerHTML = `
          <div class="card card-pad">
            <div class="strong mb6">🎬 视频号自动发布</div>
            <div class="tiny dim">复用每日自动生成好的竖版短视频，通过视频号助手自动上传发布（白天号 4 条 / 夜间号 4 条，每天 08:00 生成，按定时任务自动发）。</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:10px">
              ${accounts.map((a) => `<div class="card card-pad">
                <div class="row between"><div class="strong">${esc(a.name)}</div><span class="badge ${a.loggedIn ? 'ok' : 'warn'}">${a.loggedIn ? '已登录' : '未登录/失效'}</span></div>
                <div class="tiny dim mt4">${a.key === 'day' ? '白天号' : '夜间号'}${a.wechatChannelId ? ' · ' + esc(a.wechatChannelId) : ''}</div>
                <button class="btn btn-sm btn-primary mt8" data-ch-pub="${a.key}" type="button" ${ch.busy?.[a.key] ? 'disabled' : ''}>立即发布一条</button>
              </div>`).join('')}
            </div>
            <div class="row gap8 mt8" style="flex-wrap:wrap">
              <span class="badge">今日 ${items.length} 条</span>
              <span class="badge ok">已发 ${ch.published || 0}</span>
              <span class="badge">待发 ${ch.pending || 0}</span>
            </div>
            <div class="mt8">
              ${items.length ? items.map((it) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line);gap:8px">
                <div style="min-width:0"><div class="small" style="font-weight:600">${it.index}. ${esc(it.title)}</div>
                <div class="tiny dim">${it.account === 'night' ? '夜间号' : '白天号'} · ${esc(it.status || '—')}${it.publishedAt ? ' · ' + esc(fmtTime(it.publishedAt)) : ''}</div></div>
              </div>`).join('') : '<div class="tiny dim">今天还没有生成视频队列（每天 08:00 自动生成）。</div>'}
            </div>
            <div class="tiny dim mt6" id="ap-ch-tip"></div>
          </div>`;

        body.querySelectorAll('[data-ch-pub]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (busy) return;
            const account = btn.dataset.chPub;
            const accName = account === 'day' ? '白天号' : '夜间号';
            const okGo = await ui.confirmDialog({
              title: `发布到视频号 · ${accName}`,
              message: `将用${accName}立即发布今天下一条待发视频（浏览器自动上传，约 1—2 分钟）。确认？`,
              okText: '立即发布',
            });
            if (!okGo) return;
            busy = true;
            const old = btn.textContent;
            btn.disabled = true;
            btn.textContent = '发布中…（约 1—2 分钟）';
            const tip = body.querySelector('#ap-ch-tip');
            if (tip) tip.textContent = '正在打开视频号助手并上传发布，请稍候…';
            try {
              const r = await service.autoPublishChannelsPublish({ account });
              const res = r?.result || {};
              const last = res.lastResult || {};
              const ok = res.ok !== false;
              const msg = ok
                ? `完成：本次发布 ${res.publishedThisRun ?? 0} 条${last.title ? '（' + last.title + '）' : ''}${last.status ? ' · ' + last.status : ''}`
                : `未发布成功：${last.error || last.status || '请查看日志'}`;
              if (tip) {
                tip.textContent = msg;
                tip.style.color = ok ? '#0e8f5f' : '#b45309';
              }
              ui.toast(ok ? '视频号发布完成' : '视频号未发布成功', ok ? 'ok' : 'err');
              await loadOverview();
              if (active.platform === 'channels' && _still()) setTimeout(renderChannels, 400);
            } catch (e) {
              if (tip) {
                tip.textContent = e?.message || '发布失败';
                tip.style.color = '#c0392b';
              }
              ui.toast(e?.message || '发布失败', 'err');
            } finally {
              busy = false;
              btn.disabled = false;
              btn.textContent = old;
            }
          });
        });
      };

      /* ------------------------- 小红书 / 抖音 ------------------------- */
      const renderSocial = () => {
        const key = active.id; // xiaohongshu / douyin
        const st = ov[key] || {};
        const label = active.short;
        const items = (ov.channels?.items || []).filter((it) => it.hasVideo);
        const recs = (ov.records && ov.records[key]) || [];
        const statusMsg = STATUS_TEXT[st.status] || st.status || '未登录';
        body.innerHTML = `
          <div class="card card-pad">
            <div class="row between mb6">
              <div class="strong">${active.icon} ${label}自动发布</div>
              <span class="badge ${st.loggedIn ? 'ok' : 'warn'}">${st.loggedIn ? '已登录' : '未登录'}</span>
            </div>
            <div class="tiny dim">通过浏览器自动化把今天的竖版短视频发到${label}（标题自动压到平台上限）。首次使用需先扫码登录；登录态由浏览器配置保存。</div>
            ${
              st.loggedIn
                ? ''
                : `<div class="mt8">
                    ${
                      st.running
                        ? '<div class="tiny" style="color:#b45309">登录脚本运行中，请用手机扫描下面的二维码…</div>'
                        : `<button class="btn btn-sm btn-primary" id="ap-login-start" type="button">${st.qrDataUrl ? '刷新登录二维码' : '获取登录二维码'}</button>`
                    }
                    <div class="tiny dim mt4">当前状态：${esc(statusMsg)}${st.updatedAt ? ' · ' + esc(st.updatedAt) : ''}</div>
                    ${st.error ? `<div class="tiny" style="color:#c0392b">${esc(st.error)}</div>` : ''}
                    ${st.qrDataUrl ? `<div class="mt8"><img src="${st.qrDataUrl}" alt="${esc(label)}登录二维码" style="width:220px;max-width:70vw;border:1px solid #e2e8f0;border-radius:10px;display:block"></div><div class="tiny dim mt4">请用${esc(label)} App 扫码登录；二维码过期会自动刷新或请重新获取。</div>` : ''}
                  </div>`
            }
            ${!st.publishScriptReady ? '<div class="tiny mt6" style="color:#b45309">发布脚本尚未就绪。</div>' : ''}
          </div>
          <div class="card card-pad mt12">
            <div class="strong mb6">今天可发布的视频</div>
            ${
              items.length
                ? items
                    .map(
                      (it) => `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line);gap:8px">
                        <div style="min-width:0"><div class="small" style="font-weight:600">${it.index}. ${esc(it.title)}</div>
                        <div class="tiny dim">${it.account === 'night' ? '夜间号' : '白天号'} · 视频号状态：${esc(it.status || '—')}</div></div>
                        <button class="btn btn-sm btn-primary" data-social-pub="${it.index}" type="button" ${st.loggedIn ? '' : 'disabled'}>发布到${esc(label)}</button>
                      </div>`,
                    )
                    .join('')
                : '<div class="tiny dim">今天还没有生成视频（每天 08:00 自动生成）。</div>'
            }
            <div class="tiny dim mt6">每个平台一次发布一条，约 1—3 分钟；发布结果会记录在下方。</div>
          </div>
          <div class="card card-pad mt12">
            <div class="strong mb6">最近发布记录</div>
            ${
              recs.length
                ? recs
                    .map(
                      (r) =>
                        `<div class="tiny" style="padding:4px 0">${r.ok ? '✅' : '❌'} ${esc(r.at ? fmtTime(r.at) : '')} · #${esc(r.index)} ${esc(r.title || '')}${r.error ? ' · ' + esc(r.error) : ''}</div>`,
                    )
                    .join('')
                : '<div class="tiny dim">暂无记录</div>'
            }
          </div>`;

        const loginBtn = body.querySelector('#ap-login-start');
        loginBtn?.addEventListener('click', async () => {
          loginBtn.disabled = true;
          loginBtn.textContent = '正在启动登录脚本…';
          try {
            const r = await service.autoPublishSocialLogin(key);
            ui.toast(r?.started ? '登录二维码生成中，请稍候刷新' : '登录脚本已在运行，请查看二维码', 'ok');
            pollTimer = setInterval(pollTick, 3000);
            setTimeout(async () => {
              await loadOverview();
              if (active.platform === 'social' && _still()) renderSocial();
            }, 4000);
          } catch (e) {
            ui.toast(e?.message || '启动登录失败', 'err');
            loginBtn.disabled = false;
            loginBtn.textContent = '获取登录二维码';
          }
        });

        body.querySelectorAll('[data-social-pub]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            if (busy) return;
            const idx = Number(btn.dataset.socialPub);
            const it = items.find((x) => Number(x.index) === idx);
            const okGo = await ui.confirmDialog({
              title: `发布到${label}`,
              message: `将把「${it?.title || '#' + idx}」通过浏览器自动发布到${label}（约 1—3 分钟）。确认？`,
              okText: '发布',
            });
            if (!okGo) return;
            busy = true;
            const old = btn.textContent;
            btn.disabled = true;
            btn.textContent = '发布中…约 1—3 分钟';
            try {
              const r = await service.autoPublishSocialPublish({ platform: key, index: idx });
              ui.toast(`已发布到${label}`, 'ok');
              if (r?.result?.url) console.log('[auto-publish]', label, r.result.url);
            } catch (e) {
              ui.toast(e?.message || `发布到${label}失败`, 'err');
            } finally {
              busy = false;
              await loadOverview();
              if (active.platform === 'social' && _still()) renderSocial();
            }
          });
        });
      };

      /* --------------------- 今日头条 / 微博 / 百度 --------------------- */
      const renderArticle = () => {
        const key = active.id;
        const meta = (ov.articles || []).find((a) => a.id === key) || { name: active.name, ready: false, accountName: '', yxName: '' };
        const recs = ((ov.records && ov.records.articles) || []).filter((r) => r.platform === key);
        body.innerHTML = `
          <div class="card card-pad">
            <div class="row between mb6">
              <div class="strong">${active.icon} ${esc(active.name)}自动发布</div>
              <span class="badge ${meta.ready ? 'ok' : 'warn'}">${meta.ready ? '已授权' : '未授权'}</span>
            </div>
            <div class="tiny dim">把平台当天汇总文章（与公众号同一篇）通过蚁小二自动发布到「${esc(meta.yxName || active.name)}」${meta.accountName ? ' · 账号：' + esc(meta.accountName) : ''}。${meta.ready ? '' : ' 需要先在蚁小二绑定并授权该平台账号。'}</div>
            <div class="row gap8 mt8" style="align-items:center;flex-wrap:wrap">
              <input type="date" id="ap-art-date" class="input" style="width:auto" value="${esc(ov.today || todayCN())}">
              <button class="btn btn-sm btn-primary" id="ap-art-load" type="button">查看这一天</button>
              <button class="btn btn-sm btn-primary" id="ap-art-publish" type="button" disabled>🚀 自动发布到${esc(active.name)}</button>
            </div>
            <div id="ap-art-info" class="mt8"><div class="tiny dim">选择日期后加载当天文章。</div></div>
          </div>
          <div class="card card-pad mt12">
            <div class="strong mb6">最近发布记录</div>
            ${
              recs.length
                ? recs
                    .map(
                      (r) =>
                        `<div class="tiny" style="padding:4px 0">${r.ok ? '✅' : '❌'} ${esc(r.at ? fmtTime(r.at) : '')} · ${esc(r.name || '')} · ${esc(r.title || '')}${r.taskSetId ? ' · 任务 ' + esc(r.taskSetId) : ''}${r.error ? ' · ' + esc(r.error) : ''}</div>`,
                    )
                    .join('')
                : '<div class="tiny dim">暂无记录</div>'
            }
          </div>`;
        const infoEl = body.querySelector('#ap-art-info');
        const loadBtn = body.querySelector('#ap-art-load');
        const pubBtn = body.querySelector('#ap-art-publish');
        let art = null;
        loadBtn?.addEventListener('click', async () => {
          const d = body.querySelector('#ap-art-date')?.value || todayCN();
          infoEl.innerHTML = '<div class="tiny dim">正在生成当天文章，通常 3—10 秒…</div>';
          loadBtn.disabled = true;
          try {
            const a = await service.mpDaily({ date: d });
            if (!a || a.empty) {
              art = null;
              infoEl.innerHTML = `<div class="tiny" style="color:#b45309">${esc(d)} 没有可发布的文章（当天没有新发布内容）。</div>`;
              if (pubBtn) pubBtn.disabled = true;
              return;
            }
            art = a;
            const s = a.stats || {};
            infoEl.innerHTML = `<div class="card card-pad" style="background:#f8fafc"><div class="row gap8" style="flex-wrap:wrap"><span class="badge ok">${esc(a.date)}</span><span class="badge">${s.count || 0} 条信息</span><span class="badge">${s.cities || 0} 个城市</span></div><div class="small" style="font-weight:600;margin-top:8px">${esc(a.title || '')}</div><div class="tiny dim mt4">${esc(a.digest || '')}</div></div>`;
            if (pubBtn) pubBtn.disabled = !meta.ready;
          } catch (e) {
            art = null;
            infoEl.innerHTML = `<div class="tiny" style="color:#c0392b">⚠️ ${esc(e?.message || '加载失败')}</div>`;
            if (pubBtn) pubBtn.disabled = true;
          } finally {
            loadBtn.disabled = false;
          }
        });
        pubBtn?.addEventListener('click', async () => {
          if (!art || busy) return;
          const okGo = await ui.confirmDialog({
            title: `发布到${active.name}`,
            message: `将把「${art.title}」通过蚁小二发布到${active.name}（账号：${meta.accountName || meta.yxName}），发布后公开可见。确认发布？`,
            okText: '发布',
          });
          if (!okGo) return;
          busy = true;
          pubBtn.disabled = true;
          const old = pubBtn.textContent;
          pubBtn.textContent = '发布中…约 10—60 秒';
          try {
            const r = await service.autoPublishArticlePublish({ platform: key, date: art.date });
            const res = (r?.result?.results || [])[0] || {};
            infoEl.innerHTML += `<div class="tiny mt8" style="color:#0e8f5f">✅ 已提交发布到${esc(active.name)}（账号：${esc(res.accountName || meta.accountName || '')}${res.taskSetId ? ' · 任务 ' + esc(res.taskSetId) : ''}）。</div>`;
            ui.toast(`已提交发布到${active.name}`, 'ok');
            await loadOverview();
            if (active.platform === 'article' && _still()) renderArticle();
          } catch (e) {
            ui.toast(e?.message || '发布失败', 'err');
            pubBtn.textContent = old;
            pubBtn.disabled = false;
          } finally {
            busy = false;
          }
        });
      };

      const _still = () => document.body.contains(root);

      const pollTick = async () => {
        if (!_still()) {
          stopPoll();
          return;
        }
        if (active.platform !== 'social') {
          stopPoll();
          return;
        }
        const key = active.id;
        const st = ov?.[key] || {};
        if (st.loggedIn) {
          stopPoll();
          return;
        }
        await loadOverview();
        if (active.platform === 'social' && _still()) renderSocial();
      };

      const navByHash = () => {
        // 顶部 tab 是 <a href="#/...">，SPA 自己处理路由；这里只负责卸载轮询
        stopPoll();
      };
      root.querySelectorAll('.chip').forEach((a) => a.addEventListener('click', navByHash));

      await loadOverview();
      if (!ov) return;

      const render = () => {
        stopPoll();
        if (active.platform === 'mp') renderMp();
        else if (active.platform === 'channels') renderChannels();
        else if (active.platform === 'article') renderArticle();
        else {
          renderSocial();
          const key = active.id;
          const st = ov?.[key] || {};
          const waitingStatuses = ['waiting', 'starting', 'scanned', 'code_requested', 'refreshing'];
          if (!st.loggedIn && (st.running || waitingStatuses.includes(String(st.status || '')))) {
            pollTimer = setInterval(pollTick, 4000);
          }
        }
      };
      render();
      // 视频号：进入页面时自动刷新一次状态（例如正在跑 cron 时）
      if (active.platform === 'channels') {
        setTimeout(async () => {
          if (!_still()) return;
          await loadOverview();
          if (_still() && active.platform === 'channels') renderChannels();
        }, 15000);
      }
    },
  };
}

export default { renderAutoPublish };
