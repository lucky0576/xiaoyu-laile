/**
 * 小鱼来了 — 登录/注册、个人中心、资质、通讯录、通知、关注、管理后台
 */
import { api, service, store, isLoggedIn } from './api.js';
import * as viewsServices from './views-services.js';
import * as ui from './ui.js';
import { itemHtml, userCardHtml, fileCardHtml, categoryName } from './components.js';
import { isWechatBrowser } from './share.js';

/* ================================================================== */
/* 登录                                                                */
/* ================================================================== */
export async function renderLogin(ctx, query) {
  /*
   * OAuth state 校验失败（防登录 CSRF）。
   * 后端验签不过会带 wechat=bad_state 回来，必须明确告知用户，
   * 否则用户只看到「回到登录页」却不知道发生了什么。
   */
  if (query.wechat === 'bad_state') {
    ui.toast('登录校验未通过（state 不匹配），请重新点击微信登录', 'err');
  } else if (query.wechat === 'missing_code') {
    ui.toast('微信未返回授权码，请重试', 'err');
  } else if (query.wechat === 'qr_expired') {
    ui.toast('二维码已过期，请重新获取', 'err');
  }

  // 微信 OAuth 回跳
  if (query.wechat_code) {
    try {
      ui.showLoading('微信授权登录中…');
      const res = await service.wechatLogin({ code: query.wechat_code, mode: query.mode || 'mp' });
      store.token = res.token;
      store.user = res.user;
      try {
        localStorage.removeItem('xyl_pending_ref');
        localStorage.removeItem('xyl_pending_ref_skip');
        localStorage.removeItem('xyl_pending_ref_skip_code');
      } catch { /* ignore */ }
      await ctx.refreshMe();
      ui.hideLoading();
      ui.toast('微信登录成功', 'ok');
      /*
       * 微信登录后引导补邮箱。
       *
       * 为什么要问：平台的核心触达是「邮件通知」（新项目、招投标、政策补贴），
       * 而微信授权只给 openid，拿不到邮箱。
       * 不问的话这批用户永远收不到通知 —— 等于白注册。
       *
       * 已经填过邮箱的直接跳过，不重复打扰。
       */
      const wxTarget = query.redirect || '#/home';
      const wxHasEmail = Boolean((store.user || ctx.state.user || {}).email);
      ctx.nav(
        wxHasEmail
          ? wxTarget
          : `#/onboarding-email?redirect=${encodeURIComponent(wxTarget)}`,
      );
      return { title: '登录', content: '<div class="page"></div>', noTab: true };
    } catch (err) {
      ui.hideLoading();
      ui.toast(err.message, 'err');
    }
  }

  // 抖音 OAuth 回跳（/api/douyin/callback 把 code 带到 #/login）
  if (query.douyin_code) {
    try {
      ui.showLoading('抖音授权登录中…');
      const res = await service.douyinLogin({ code: query.douyin_code });
      store.token = res.token;
      store.user = res.user;
      try {
        localStorage.removeItem('xyl_pending_ref');
        localStorage.removeItem('xyl_pending_ref_skip');
        localStorage.removeItem('xyl_pending_ref_skip_code');
      } catch {
        /* ignore */
      }
      await ctx.refreshMe();
      ui.hideLoading();
      ui.toast(res.created ? '抖音账号已注册并登录' : '抖音登录成功', 'ok');
      // 同微信：没邮箱就去补，否则收不到任何通知
      const dyTarget = query.redirect || '#/home';
      const dyHasEmail = Boolean((store.user || ctx.state.user || {}).email);
      ctx.nav(
        dyHasEmail
          ? dyTarget
          : `#/onboarding-email?redirect=${encodeURIComponent(dyTarget)}`,
      );
      return { title: '登录', content: '<div class="page"></div>', noTab: true };
    } catch (err) {
      ui.hideLoading();
      ui.toast(err.message, 'err');
    }
  }
  if (query.douyin === 'denied') {
    ui.toast('你取消了抖音授权', 'err');
  } else if (query.douyin === 'missing_code') {
    ui.toast('抖音未返回授权码，请重试', 'err');
  }

  const wx = ctx.state.site?.wechat || {};
  /*
   * 在微信里打开时默认选中「微信登录」并隐藏手机号面板。
   * 微信内用户本来就有微信身份，让他先看手机号输入框、再自己去找第三个 tab，
   * 纯属多此一举 —— 这也是「微信登录入口不明显」的根因。
   */
  const inWx = isWechatBrowser();
  /*
   * 推荐码：优先用 URL 里的；没有就取 /r/CODE 存下来的那张。
   * 这样用户从邀请短链进主页、逛一会儿再自己点注册，也仍然算邀请。
   */
  const pendingRef = (() => {
    try {
      return String(localStorage.getItem('xyl_pending_ref') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  })();
  const refCode = String(query.ref || pendingRef || '').trim().toUpperCase();
  const refBanner = refCode
    ? `<div class="ref-banner">🎁 你正在通过推荐码 <b>${ui.esc(refCode)}</b> 注册，注册后会加入推荐人的通讯录</div>`
    : '';

  const html = `<div class="page">
    ${refBanner}
    <div class="center" style="padding:26px 0 10px">
      <img class="auth-logo" src="/static/logo.png" srcset="/static/logo.png 1x, /static/logo@2x.png 2x" alt="${ui.esc(ctx.state.site?.name || '小鱼来了')}">
      <div class="small muted mt8">${ui.esc(ctx.state.site?.slogan || '')}</div>
    </div>

    <div class="card card-pad mb12" id="last-login-box" style="display:none"></div>

    <div class="card card-pad">
      <div class="chips mb12" id="login-tabs">
        <a class="chip${inWx ? '' : ' active'}" data-tab="phone">手机登录</a>
        <a class="chip" data-tab="email">邮箱登录</a>
        <a class="chip${inWx ? ' active' : ''}" data-tab="wechat">微信登录</a>
        <a class="chip" data-tab="douyin">抖音登录</a>
      </div>

      <!-- 登录失败一次后才需要图形验证码（保护「账号是否注册」的探测接口） -->
      <div class="field hide" id="lg-cap-wrap">
        <label>图形验证码 <span style="color:var(--danger)">*</span></label>
        <div class="input-group">
          <input class="input" id="lg-cap-code" maxlength="6" placeholder="输入右侧图中字符" autocomplete="off">
          <img id="lg-cap-img" alt="图形验证码" title="点击刷新"
            style="height:44px;width:132px;border:1px solid var(--line);border-radius:10px;cursor:pointer;background:#f4f8fc;flex:0 0 auto" />
        </div>
        <div class="hint">输错一次后需要验证码，点图片可换一张</div>
      </div>

      <div id="pane-phone"${inWx ? ' class="hide"' : ''}>
        <div class="chips mb12" id="lg-mode">
          <a class="chip active" data-mode="code">验证码登录（免密）</a>
          <a class="chip" data-mode="pw">密码登录</a>
        </div>

        <div class="field">
          <label>手机号</label>
          <input class="input" id="lg-phone" type="tel" placeholder="请输入手机号" value=""
            autocomplete="tel" inputmode="numeric" maxlength="11">
          <div class="hint">手机上点这里，系统会提示选用本机号码</div>
        </div>

        <!-- 验证码模式 -->
        <div id="lg-code-block">
          <div class="field">
            <label>短信验证码</label>
            <div class="input-group">
              <input class="input" id="lg-code" placeholder="6 位验证码" maxlength="6"
                autocomplete="one-time-code" inputmode="numeric">
              <button class="btn btn-outline" type="button" id="lg-send-code"
                style="flex:0 0 auto;white-space:nowrap;padding:0 12px;font-size:13px;min-width:96px">获取验证码</button>
            </div>
            <div class="hint">没设过密码也能登录；验证码到了会自动填上</div>
          </div>
        </div>

        <!-- 密码模式 -->
        <div id="lg-pw-block" class="hide">
          <div class="field">
            <label>密码</label>
            <input class="input" id="lg-pw-phone" type="password" placeholder="请输入密码"
              autocomplete="current-password">
          </div>
        </div>

        <div class="field">
          <label class="row between" style="display:flex;align-items:baseline;gap:8px">
            <span>接收邮箱 <span class="dim">（选填）</span></span>
            <span class="tiny" style="color:var(--brand,#0b74ff);font-weight:400">
              您将接收到最新的商机资讯
            </span>
          </label>
          <input class="input" id="lg-notify-email" type="email" inputmode="email"
            autocomplete="email" placeholder="you@example.com">
          <div class="hint">不填也能正常登录</div>
        </div>

        <label class="remember-row">
          <input type="checkbox" id="lg-remember" checked>
          <span>记住登录状态，下次直接进入</span>
        </label>

        <button class="btn btn-primary btn-block" id="lg-submit">登录</button>
        <button class="btn btn-outline btn-block mt8 hide" id="lg-code-login">验证码登录</button>
        <div class="row between mt12">
          <a class="small" href="#/register">还没有账号？去注册</a>
        </div>
      </div>

      <div id="pane-email" class="hide">
        <div class="field">
          <label>邮箱</label>
          <input class="input" id="lg-email" type="email" placeholder="you@example.com">
        </div>
        <div class="field">
          <label>密码</label>
          <input class="input" id="lg-password" type="password" placeholder="请输入密码">
        </div>
        <label class="remember-row">
          <input type="checkbox" id="lg-remember-email" checked>
          <span>记住登录状态，下次直接进入</span>
        </label>
        <button class="btn btn-primary btn-block" id="lg-email-submit">登录</button>
        <div class="row between mt12">
          <a class="small" href="#/register">还没有账号？去注册</a>
          <a class="small" id="lg-forgot" href="javascript:;">忘记密码</a>
        </div>
      </div>

      <div id="pane-wechat"${inWx ? '' : ' class="hide"'}>
        ${(() => {
          /*
           * 微信面板的按钮顺序要分两种场景，不能一套排到底。
           *
           * 原来永远把「微信授权登录」放最上面。可 PC 浏览器不在微信环境里，
           * 点它必然失败（微信提示「请在微信客户端打开链接」）；
           * 真正能在电脑上用的「扫码登录」被压在第二个位置，
           * 用户点完上面那个就以为「PC 不能微信登录」。
           *
           * 所以：微信内 → 授权登录当主按钮；电脑上 → 扫码当主按钮。
           * 扫码中转只需公众号可用（wx.mp），不强依赖开放平台。
           */
          const qrHtml = wx.open
            ? `<button class="btn ${inWx ? 'btn-outline mt8' : 'btn-primary'} btn-block" id="lg-wx-qr">微信扫码登录</button>
               <div class="tiny dim mt8 center">用手机微信扫码，确认后电脑自动登录${
                 wx.mp ? '（已接开放平台）' : ''
               }</div>`
            : wx.mp
              ? `<button class="btn ${inWx ? 'btn-outline mt8' : 'btn-primary'} btn-block" id="lg-wx-scan">微信扫码登录</button>
                 <div id="lg-wx-scan-box" class="hide mt12" style="text-align:center">
                   <img id="lg-wx-scan-img" alt="微信扫码登录" style="width:200px;height:200px;display:inline-block;border:1px solid #e5e9f0;border-radius:10px;background:#fff">
                   <div class="tiny dim mt8" id="lg-wx-scan-tip">${inWx ? '请用另一台设备的微信扫一扫' : '请用手机微信扫一扫，确认后电脑自动登录（5 分钟内有效）'}</div>
                 </div>`
              : '';
          const authHtml = wx.mp
            ? `<button class="btn ${inWx ? 'btn-primary' : 'btn-outline mt8'} btn-block" id="lg-wx">微信授权登录</button>
               <div class="tiny dim mt8 center">${
                 inWx
                   ? '已在你手机微信里，点一下即可授权'
                   : '此按钮需在微信内打开才有效，电脑上请用上面的扫码登录'
               }</div>`
            : `<button class="btn btn-primary btn-block" id="lg-wx-demo">微信一键登录（演示）</button>
               <div class="tiny dim mt8 center">当前为演示模式：点一下直接用演示账号登录（功能都能体验）；<br>配置 WECHAT_APP_ID / WECHAT_APP_SECRET 后自动走真实微信授权。</div>`;
          // 微信内：授权优先；电脑上：扫码优先
          return inWx ? authHtml + qrHtml : qrHtml + authHtml;
        })()}
      </div>

      <div id="pane-douyin" class="hide">
        <button class="btn btn-primary btn-block" id="lg-dy">抖音授权登录</button>
        <div class="tiny dim mt8 center">
          已配置抖音开放平台应用时跳转授权页；未配置时点一下用演示账号登录（功能都能体验）。<br>
          抖音登录后自动建号，昵称和头像取自抖音授权信息。
        </div>
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">演示账号（可直接体验）</div>
      <div class="small muted">
        <div>管理员：18800000000 / 密码 admin123456</div>
        <div>普通用户：13800001234 / 密码 demo123456</div>
        <div>或任意手机号 + 密码登录（新用户请先注册）</div>
      </div>
    </div>
  </div>`;

  return {
    title: '登录',
    content: html,
    showBack: true,
    noTab: true,
    async mount(root) {
      /* 登录记忆：上次用的账号 + 还在有效期内的登录态 */
      const LAST_KEY = 'xyl_last_login';
      const readLast = () => {
        try {
          return JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
        } catch {
          return null;
        }
      };
      const writeLast = (obj) => {
        try {
          localStorage.setItem(LAST_KEY, JSON.stringify(obj));
        } catch {
          /* ignore */
        }
      };

      const last = readLast();
      if (last && last.account) {
        const phoneEl = root.querySelector('#lg-phone');
        const emailEl = root.querySelector('#lg-email');
        if (phoneEl && last.type !== 'email') phoneEl.value = last.account;
        if (emailEl && last.type === 'email') emailEl.value = last.account;
      }
      // 接收邮箱：这台设备上次填过就自动带出来
      const notifyEl = root.querySelector('#lg-notify-email');
      if (notifyEl && last && last.notifyEmail) notifyEl.value = last.notifyEmail;

      /*
       * 如果本地还留着没失效的登录态，就别让用户再输一遍密码 ——
       * 顶部直接给他一个「继续进入」。
       */
      const box = root.querySelector('#last-login-box');
      const maskPhone = (v) => (v && v.length >= 7 ? `${v.slice(0, 3)}****${v.slice(-4)}` : v || '');
      const renderLast = async () => {
        if (!box) return;
        let me = null;
        if (store.token) {
          try {
            const r = await service.me();
            me = r?.data?.user || r?.user || null;
          } catch {
            me = null;
          }
        }
        if (me) {
          box.style.display = '';
          box.innerHTML = `<div class="row between" style="align-items:center;gap:10px">
            <div style="min-width:0">
              <div class="strong">欢迎回来，${ui.esc(me.nickname || me.name || '老朋友')}</div>
              <div class="tiny dim">上次登录的账号还在有效期内，可以直接进入</div>
            </div>
            <div class="row gap8" style="flex:none">
              <button class="btn btn-primary btn-sm" id="last-go" type="button">直接进入</button>
              <button class="btn btn-sm" id="last-switch" type="button">换账号</button>
            </div>
          </div>`;
          box.querySelector('#last-go')?.addEventListener('click', () => ctx.nav('#/home'));
          box.querySelector('#last-switch')?.addEventListener('click', () => {
            store.clear();
            box.style.display = 'none';
            ui.toast('已退出，请重新登录', 'ok');
          });
        } else if (last && last.account) {
          box.style.display = '';
          box.innerHTML = `<div class="tiny dim">
            上次登录：<b>${ui.esc(last.type === 'email' ? last.account : maskPhone(last.account))}</b>
            ${last.nickname ? `（${ui.esc(last.nickname)}）` : ''} · 账号已帮你填好
          </div>`;
        } else {
          box.style.display = 'none';
        }
      };
      renderLast();

      /*
       * 登录失败分流。
       *
       * 第一次失败：先让用户过图形验证码（保护「账号是否注册」这个探测接口，
       * 否则知道手机号的人就能批量查谁注册过本站）。
       * 验证码填好后：查账号存不存在 —— 存在就提示密码错，不存在就带去注册。
       */
      let capShown = false;
      let capId = '';

      const capWrap = () => root.querySelector('#lg-cap-wrap');
      const capInput = () => root.querySelector('#lg-cap-code');

      const refreshLoginCaptcha = async () => {
        try {
          const r = await service.captcha();
          capId = r.id;
          const img = root.querySelector('#lg-cap-img');
          if (img) img.src = r.image || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg || '');
          const inp = capInput();
          if (inp) inp.value = '';
        } catch {
          /* 加载失败就让用户再点一次 */
        }
      };

      const showCaptcha = async () => {
        capShown = true;
        capWrap()?.classList.remove('hide');
        await refreshLoginCaptcha();
        capInput()?.focus();
      };

      root.querySelector('#lg-cap-img')?.addEventListener('click', refreshLoginCaptcha);

      /** 登录失败后的统一处理 */
      const handleBadCredentials = async (account, kind) => {
        if (!capShown) {
          await showCaptcha();
          ui.toast('请填写图形验证码后再试一次', 'err');
          return;
        }
        const code = String(capInput()?.value || '').trim();
        if (!code) {
          ui.toast('请填写图形验证码', 'err');
          return;
        }

        let exists = false;
        try {
          const r = await service.authExists(account, { id: capId, code });
          exists = Boolean(r && r.exists);
        } catch (err) {
          if (err.code === 'bad_captcha') {
            await refreshLoginCaptcha();
            ui.toast('验证码不对，换一张再来', 'err');
            return;
          }
          exists = false;
        }

        // 用完就换一张，防止被复用
        await refreshLoginCaptcha();

        if (exists) {
          ui.toast('密码不正确，再试一次', 'err');
        } else {
          ui.toast(kind === 'email' ? '这个邮箱还没注册，帮你切到注册' : '这个手机号还没注册，帮你切到注册', 'ok');
          const q =
            kind === 'email'
              ? `#/register?mode=email&email=${encodeURIComponent(account)}`
              : `#/register?mode=phone&phone=${encodeURIComponent(account)}`;
          ctx.nav(q);
        }
      };

      root.querySelector('#login-tabs').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-tab]');
        if (!chip) return;
        root.querySelectorAll('#login-tabs .chip').forEach((el) => el.classList.toggle('active', el === chip));
        // 原来只切 phone/email/wechat，漏了 douyin —— 点抖音 tab 会看到空白页
        ['phone', 'email', 'wechat', 'douyin'].forEach((t) => {
          const pane = root.querySelector(`#pane-${t}`);
          if (pane) pane.classList.toggle('hide', t !== chip.dataset.tab);
        });
      });

      const done = async (res, msg, account) => {
        store.token = res.token;
        store.user = res.user;
        // 记住这次用的账号，下次打开自动填好
        if (account) {
          writeLast({
            account: account.value,
            type: account.type,
            nickname: res.user?.nickname || res.user?.name || '',
            at: Date.now(),
          });
        }

        /*
         * 登录页填的「接收邮箱」（选填）。
         *   · 先在本机记住，下次自动带出来（这就是「已填自动显示」）
         *   · 只在账号还没有邮箱时写进账号；已绑过的不覆盖，
         *     避免把用户已验证的邮箱悄悄换掉
         *   · 全程不阻断登录 —— 邮箱只是通知渠道，填错不该导致登不进来
         */
        const notifyEmail = String(root.querySelector('#lg-notify-email')?.value || '')
          .trim()
          .toLowerCase();
        if (notifyEmail) {
          try {
            writeLast({ ...(readLast() || {}), notifyEmail });
          } catch {
            /* ignore */
          }
          const current = String(res.user?.email || '').trim().toLowerCase();
          if (!current) {
            try {
              const r = await service.updateProfile({ email: notifyEmail });
              if (r?.user) store.user = r.user;
            } catch {
              /* 格式错/被占用都不拦登录 */
            }
          } else if (current !== notifyEmail) {
            ui.toast('账号已绑定其他接收邮箱，可在「资料与设置」中更换', 'info');
          }
        }

        await ctx.refreshMe();
        ui.toast(msg, 'ok');
        const redirect = query.redirect || '#/home';
        ctx.nav(redirect.startsWith('#') ? redirect : `#${redirect}`);
      };

      /* ---- 手机号登录：验证码 / 密码 双模式 ---- */
      let phoneMode = 'code';
      const modeBar = root.querySelector('#lg-mode');
      const syncMode = () => {
        modeBar?.querySelectorAll('[data-mode]').forEach((el) => {
          el.classList.toggle('active', el.dataset.mode === phoneMode);
        });
        root.querySelector('#lg-code-block')?.classList.toggle('hide', phoneMode !== 'code');
        root.querySelector('#lg-pw-block')?.classList.toggle('hide', phoneMode !== 'pw');
        root.querySelector('#lg-submit')?.classList.toggle('hide', phoneMode === 'code');
        root.querySelector('#lg-code-login')?.classList.toggle('hide', phoneMode !== 'code');
      };
      modeBar?.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-mode]');
        if (!chip) return;
        phoneMode = chip.dataset.mode;
        syncMode();
      });
      syncMode();

      /* 发送验证码（60 秒倒计时） */
      let codeTimer = 0;
      const sendBtn = root.querySelector('#lg-send-code');
      sendBtn?.addEventListener('click', async () => {
        const phone = root.querySelector('#lg-phone').value.trim();
        if (!/^\d{11}$/.test(phone)) return ui.toast('请先填 11 位手机号', 'err');
        sendBtn.disabled = true;
        try {
          const res = await service.smsSend(phone, 'login');
          if (res.demoCode) {
            // 演示模式：验证码直接返回，顺手填进去
            root.querySelector('#lg-code').value = res.demoCode;
            ui.toast(`演示验证码：${res.demoCode}`, 'ok');
          } else {
            ui.toast('验证码已发送', 'ok');
          }
          startCodeTimer();
          /* Android Chrome：短信到了自动填充（WebOTP） */
          listenWebOtp(root);
        } catch (e) {
          sendBtn.disabled = false;
          ui.toast(e.message || '发送失败', 'err');
        }
      });

      const startCodeTimer = () => {
        let left = 60;
        clearInterval(codeTimer);
        sendBtn.textContent = `${left}s 后重发`;
        codeTimer = setInterval(() => {
          left -= 1;
          if (left <= 0) {
            clearInterval(codeTimer);
            sendBtn.disabled = false;
            sendBtn.textContent = '重新获取';
          } else {
            sendBtn.textContent = `${left}s 后重发`;
          }
        }, 1000);
      };

      /* WebOTP：浏览器直接读短信里的验证码（仅部分 Android 浏览器支持） */
      const listenWebOtp = (r) => {
        if (!('OTPCredential' in window)) return;
        try {
          navigator.credentials
            .get({ otp: { transport: ['sms'] }, signal: AbortSignal.timeout(60000) })
            .then((otp) => {
              const input = r.querySelector('#lg-code');
              if (otp?.code && input) {
                input.value = otp.code;
                ui.toast('验证码已自动填入', 'ok');
              }
            })
            .catch(() => {});
        } catch {
          /* 不支持就静默降级，用户手填 */
        }
      };

      const doCodeLogin = async () => {
        const phone = root.querySelector('#lg-phone').value.trim();
        const code = root.querySelector('#lg-code').value.trim();
        if (!/^\d{11}$/.test(phone)) return ui.toast('请填 11 位手机号', 'err');
        if (!/^\d{4,6}$/.test(code)) return ui.toast('请填短信验证码', 'err');
        const remember = root.querySelector('#lg-remember')?.checked !== false;
        try {
          const res = await service.smsLogin({ phone, code, purpose: 'login', remember });
          await done(res, res.created ? '注册并登录成功' : '登录成功', { value: phone, type: 'phone' });
        } catch (e) {
          ui.toast(e.message || '登录失败', 'err');
        }
      };
      root.querySelector('#lg-code-login')?.addEventListener('click', doCodeLogin);
      root.querySelector('#lg-code')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') doCodeLogin();
      });

      root.querySelector('#lg-submit')?.addEventListener('click', async () => {
        const phone = root.querySelector('#lg-phone').value.trim();
        const password = root.querySelector('#lg-pw-phone').value;
        if (!phone || !password) return ui.toast('请填写手机号和密码', 'err');
        const remember = root.querySelector('#lg-remember')?.checked !== false;
        try {
          const res = await service.phoneLogin({ phone, password, remember });
          await done(res, remember ? '登录成功，下次可直接进入' : '登录成功', { value: phone, type: 'phone' });
        } catch (err) {
          if (err.code === 'bad_credentials') {
            await handleBadCredentials(phone, 'phone');
          } else {
            ui.toast(err.message, 'err');
          }
        }
      });

      root.querySelector('#lg-email-submit')?.addEventListener('click', async () => {
        const email = root.querySelector('#lg-email').value.trim();
        const password = root.querySelector('#lg-password').value;
        if (!email || !password) return ui.toast('请填写邮箱和密码', 'err');
        const remember = root.querySelector('#lg-remember-email')?.checked !== false;
        try {
          const res = await service.mailLogin({ email, password, remember });
          await done(res, remember ? '登录成功，下次可直接进入' : '登录成功', { value: email, type: 'email' });
        } catch (err) {
          if (err.code === 'bad_credentials') {
            await handleBadCredentials(email, 'email');
          } else {
            ui.toast(err.message, 'err');
          }
        }
      });

      root.querySelector('#lg-forgot')?.addEventListener('click', async () => {
        const email = await ui.promptDialog({ title: '重置密码', label: '请输入注册邮箱', placeholder: 'you@example.com', okText: '发送验证码' });
        if (!email) return;
        try {
          const res = await service.mailSend(email, 'reset');
          ui.toast(res.demoCode ? `演示验证码：${res.demoCode}` : '验证码已发送', 'ok');
          const code = await ui.promptDialog({ title: '重置密码', label: `验证码${res.demoCode ? `（演示：${res.demoCode}）` : ''}`, okText: '下一步' });
          if (!code) return;
          const pw = await ui.promptDialog({ title: '设置新密码', label: '至少 6 位', okText: '重置' });
          if (!pw) return;
          await api.post('/api/auth/password/reset', { email, code, password: pw });
          ui.toast('密码已重置，请用新密码登录', 'ok');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 「去用手机号登录」：切回手机号 tab */
      root.querySelector('[data-goto-tab="phone"]')?.addEventListener('click', () => {
        root.querySelector('#login-tabs .chip[data-tab="phone"]')?.click();
      });

      root.querySelector('#lg-wx-demo')?.addEventListener('click', async (ev) => {
        // 点下去先把按钮文案换成「微信登录中」，避免用户以为没反应
        const wxBtn = ev.currentTarget;
        if (wxBtn && !wxBtn.disabled) {
          wxBtn.disabled = true;
          wxBtn.textContent = '微信登录中…';
        }
        try {
          const res = await service.wechatDemo({ invite: query.invite });
          await done(res, '微信登录成功（演示）');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      root.querySelector('#lg-wx')?.addEventListener('click', async () => {
        try {
          const res = await service.wechatUrl('mp');
          /*
           * 公众号未认证时微信不开放网页授权，跳过去只会报错或没反应。
           * 后端会返回 blocked=true + 具体原因，这里直接告诉用户改用什么方式登录。
           */
          if (res.blocked) {
            ui.toast(res.hint || '微信公众号未完成认证，暂不支持微信登录', 'err');
            setTimeout(() => {
              if (res.suggestion) ui.toast(res.suggestion, 'info');
            }, 1600);
            return;
          }
          if (res.url) location.href = res.url;
          else ui.toast(res.hint || '微信登录未配置', 'err');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 抖音登录：已配置就走真实授权，未配置就用演示账号（与微信同样口径） */
      root.querySelector('#lg-dy')?.addEventListener('click', async (ev) => {
        const dyBtn = ev.currentTarget;
        if (dyBtn && !dyBtn.disabled) {
          dyBtn.disabled = true;
          dyBtn.textContent = '抖音授权中…';
        }
        try {
          const info = await service.douyinUrl();
          if (info?.ready && info.url) {
            // 整页跳到抖音授权页；回来时 URL 带 ?douyin_code，由 renderLogin 开头接手
            location.href = info.url;
            return;
          }
          if (!info?.demoAvailable) {
            throw new Error(info?.hint || '抖音登录未配置');
          }
          const res = await service.douyinDemo({ invite: query.invite });
          await done(res, '抖音登录成功（演示）');
        } catch (err) {
          ui.toast(err.message || '抖音登录失败', 'err');
          if (dyBtn) {
            dyBtn.disabled = false;
            dyBtn.textContent = '抖音授权登录';
          }
        }
      });

      /* 微信扫码登录（二维码中转，不需要开放平台） */
      let qrTimer = 0;
      root.querySelector('#lg-wx-scan')?.addEventListener('click', async () => {
        const box = root.querySelector('#lg-wx-scan-box');
        const img = root.querySelector('#lg-wx-scan-img');
        const tip = root.querySelector('#lg-wx-scan-tip');
        try {
          const r = await api.post('/api/auth/wechat/qr/create', {});
          const d = r?.data || r;
          if (!d?.ticket) throw new Error('生成二维码失败');
          if (img) img.src = d.qr;
          box?.classList.remove('hide');
          if (tip) tip.textContent = '请用手机微信扫一扫（5 分钟内有效）';

          clearInterval(qrTimer);
          let left = d.ttl || 300;
          qrTimer = setInterval(async () => {
            left -= 2;
            if (left <= 0) {
              clearInterval(qrTimer);
              if (tip) tip.textContent = '二维码已过期，请重新点上面的按钮';
              return;
            }
            try {
              const p = await api.get('/api/auth/wechat/qr/poll', { t: d.ticket });
              const pd = p?.data || p;
              if (pd?.state === 'done' && pd.token) {
                clearInterval(qrTimer);
                store.token = pd.token;
                if (pd.user) store.user = pd.user;
                await ctx.refreshMe();
                ui.toast('登录成功', 'ok');
                const redirect = query.redirect || '#/home';
                ctx.nav(redirect.startsWith('#') ? redirect : `#${redirect}`);
              } else if (pd?.state === 'failed') {
                clearInterval(qrTimer);
                if (tip) tip.textContent = '扫码登录失败，请重试';
              }
            } catch {
              /* 轮询失败不打断，下一轮再试 */
            }
          }, 2000);
        } catch (e) {
          ui.toast(e?.message || '生成二维码失败', 'err');
        }
      });

      root.querySelector('#lg-wx-qr')?.addEventListener('click', async () => {
        try {
          const res = await service.wechatUrl('open');
          if (!res.url) return ui.toast(res.hint || '未配置开放平台', 'err');
          ui.openSheet({
            title: '微信扫码登录',
            content: `<div class="center"><iframe src="${ui.esc(res.url)}" style="width:100%;height:400px;border:0"></iframe></div>`,
          });
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 注册（邮箱）                                                        */
/* ================================================================== */
export async function renderRegister(ctx, query) {
  const industries = ctx.state.taxonomy?.industries || [];
  const provinces = ctx.state.taxonomy?.cities || [];

  /*
   * 推荐码。
   * 这里之前漏了这个变量 —— 但下面注册请求里又写了 ref: refCode，
   * 一提交就抛 ReferenceError，被 catch 包成「注册失败」，
   * 所以手机号和邮箱注册其实都发不出去。补上。
   */
  /*
   * 邀请码来源，按优先级：
   *   1. 链接里的 ?ref=XXX
   *   2. 扫码 / 点分享链进来的，app.js 会把码写进 localStorage 的 xyl_pending_ref
   * 注意是 localStorage 不是 sessionStorage —— 微信里二次转发经常换标签页。
   */
  let pendingRef = '';
  try {
    pendingRef = localStorage.getItem('xyl_pending_ref') || '';
  } catch {
    /* ignore */
  }
  const refCode = String(query.ref || pendingRef || '').trim().toUpperCase();

  const html = `<div class="page">
    <div class="center" style="padding:20px 0 8px">
      <img class="auth-logo" src="/static/logo.png" srcset="/static/logo.png 1x, /static/logo@2x.png 2x" alt="小鱼来了">
      <h1 style="font-size:18px;margin-top:10px">创建账号</h1>
      <div class="small muted">完善企业与行业信息，对接成功率更高</div>
    </div>

    <div class="card card-pad mb12">
      <div class="strong mb8">选择注册身份 <span style="color:var(--danger)">*</span></div>
      <div class="acct-type" id="rg-acct-type">
        <div class="acct-opt active" data-type="personal">
          <div class="ico">👤</div>
          <div class="strong">个人</div>
          <div class="tiny dim">投资人 · 项目经理 · 个人从业者</div>
        </div>
        <div class="acct-opt" data-type="company">
          <div class="ico">🏢</div>
          <div class="strong">企业</div>
          <div class="tiny dim">施工 · 总包 · 设备 · 服务商</div>
        </div>
      </div>
      <div class="tiny dim mt8" id="rg-type-hint"></div>
    </div>

    <div class="card card-pad">
      <div class="strong mb12">账号信息</div>
      <div class="chips mb12" id="rg-mode">
        <a class="chip active" data-mode="phone" href="javascript:;">手机号注册</a>
        <a class="chip" data-mode="email" href="javascript:;">邮箱注册</a>
      </div>

      <div id="rg-pane-phone">
        <div class="field">
          <label>手机号 <span style="color:var(--danger)">*</span></label>
          <input class="input" id="rg-phone" type="tel" maxlength="11" placeholder="11 位数字手机号，用于登录">
        </div>
        <div class="field">
          <label>图形验证码 <span style="color:var(--danger)">*</span></label>
          <div class="input-group">
            <input class="input" id="rg-captcha" maxlength="6" placeholder="输入右侧图中字符" autocomplete="off">
            <img id="rg-captcha-img" alt="图形验证码" title="点击刷新" style="height:44px;width:132px;border:1px solid var(--line);border-radius:10px;cursor:pointer;background:#f4f8fc;flex:0 0 auto" />
          </div>
          <div class="hint">看不清？点击图片换一张</div>
        </div>
      </div>

      <div id="rg-pane-email" class="hide">
        <div class="field">
          <label>邮箱 <span style="color:var(--danger)">*</span></label>
          <div class="input-group">
            <input class="input" id="rg-email" type="email" placeholder="you@example.com" autocomplete="email">
            <button class="btn btn-sm" id="rg-send-code" type="button" style="flex:none;white-space:nowrap">获取验证码</button>
          </div>
        </div>
        <div class="field">
          <label>邮箱验证码 <span style="color:var(--danger)">*</span></label>
          <input class="input" id="rg-code" maxlength="6" placeholder="6 位验证码" autocomplete="one-time-code">
          <div class="hint" id="rg-code-tip">点「获取验证码」后会发到你的邮箱</div>
        </div>
      </div>
      <div class="field">
        <label>设置密码 <span style="color:var(--danger)">*</span></label>
        <input class="input" id="rg-password" type="password" placeholder="至少 6 位">
      </div>
      <div class="field">
        <label>确认密码 <span style="color:var(--danger)">*</span></label>
        <input class="input" id="rg-password2" type="password" placeholder="再输入一次">
      </div>
      <div class="field">
        <label>昵称</label>
        <input class="input" id="rg-nickname" placeholder="用于展示的名称">
      </div>
      <div class="field">
        <label>邀请码 <span class="tiny dim">（选填）</span></label>
        <input class="input" id="rg-ref" maxlength="20" placeholder="填了会加入邀请人的通讯录"
          value="${ui.esc(refCode)}" style="text-transform:uppercase">
        <div class="hint" id="rg-ref-tip">${
          refCode
            ? `已从分享链接自动填入：<b>${ui.esc(refCode)}</b>，不用改`
            : '没有邀请码可以留空'
        }</div>
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">企业与职业信息（选填）</div>
      <div class="tiny dim mb12">填写后平台会按行业与城市为你精准推荐项目</div>
      <div class="field">
        <label>企业名称</label>
        <input class="input" id="rg-company" placeholder="如：山东鲁能新能源工程有限公司">
      </div>
      <div class="field">
        <label>职业 / 职务</label>
        <input class="input" id="rg-profession" placeholder="如：工程总监 / 投资经理 / 采购主管">
      </div>
      <div class="field">
        <label>所属行业</label>
        <select class="select" id="rg-industry">
          <option value="">请选择行业</option>
          ${industries.map((it) => `<option value="${ui.esc(it.name)}">${it.icon || ''} ${ui.esc(it.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>所在城市</label>
        <input class="input" id="rg-city" list="city-list" placeholder="如：东营">
        <datalist id="city-list">
          ${provinces.flatMap((p) => (p.cities || []).map((c) => `<option value="${ui.esc(c.name)}">`)).join('')}
        </datalist>
      </div>
      <div class="field">
        <label>微信号</label>
        <input class="input" id="rg-wechat" placeholder="微信号（选填）">
      </div>
    </div>

    <label class="checkbox mb12"><input type="checkbox" id="rg-agree" checked> <span class="small">我已阅读并同意平台服务条款与隐私政策</span></label>
    <button class="btn btn-primary btn-block" id="rg-submit">注册并登录</button>
    <div class="center mt12 small"><a href="#/login">已有账号？去登录</a></div>
  </div>`;

  return {
    title: '注册',
    content: html,
    showBack: true,
    noTab: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      let accountType = 'personal';
      let captchaId = '';
      let regMode = 'phone'; // phone | email

      const typeHint = {
        personal: '认证是选填的：填姓名与身份证号并上传照片即可完成。发布项目或成为服务商时需要认证。',
        company: '认证是选填的：上传营业执照或执业许可证（律所、会计师事务所等）并填写机构信息，由 AI 征信审核。发布项目或成为服务商时需要认证。',
      };
      const applyType = (t) => {
        accountType = t;
        root.querySelectorAll('#rg-acct-type .acct-opt').forEach((el) => el.classList.toggle('active', el.dataset.type === t));
        const hint = $('#rg-type-hint');
        if (hint) hint.textContent = typeHint[t];
      };
      root.querySelector('#rg-acct-type')?.addEventListener('click', (e) => {
        const opt = e.target.closest('.acct-opt');
        if (opt) applyType(opt.dataset.type);
      });
      applyType('personal');

      /** 拉一张新验证码 */
      const refreshCaptcha = async () => {
        try {
          const res = await service.captcha();
          captchaId = res.id;
          const img = $('#rg-captcha-img');
          if (img) {
            img.src = res.image || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(res.svg || '');
          }
          const input = $('#rg-captcha');
          if (input) input.value = '';
        } catch (err) {
          ui.toast(err.message || '验证码加载失败', 'err');
        }
      };
      await refreshCaptcha();
      $('#rg-captcha-img')?.addEventListener('click', refreshCaptcha);

      /** 以输入框为准，用户可能手改或粘贴别人的码 */
      const readRefInput = () => {
        const v = String($('#rg-ref')?.value || '')
          .trim()
          .toUpperCase();
        return v || refCode;
      };

      /* ---------------- 手机号 / 邮箱 切换 ---------------- */
      $('#rg-mode')?.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-mode]');
        if (!chip) return;
        regMode = chip.dataset.mode || 'phone';
        root.querySelectorAll('#rg-mode .chip').forEach((el) => el.classList.toggle('active', el === chip));
        $('#rg-pane-phone')?.classList.toggle('hide', regMode !== 'phone');
        $('#rg-pane-email')?.classList.toggle('hide', regMode !== 'email');
      });

      /*
       * 从登录页跳过来时会带 ?mode=phone|email 和 ?phone= / ?email=，
       * 说明这个账号还没注册 —— 直接把注册方式切好、号码填好，
       * 用户只需要补个密码就能注册。
       */
      const wantMode = String(query.mode || '').toLowerCase();
      const prePhone = String(query.phone || '').replace(/\D/g, '').slice(0, 11);
      const preEmail = String(query.email || '').trim().toLowerCase();
      if (wantMode === 'email' || (!wantMode && preEmail && !prePhone)) {
        regMode = 'email';
        root.querySelectorAll('#rg-mode .chip').forEach((el) => el.classList.toggle('active', el.dataset.mode === 'email'));
        $('#rg-pane-phone')?.classList.add('hide');
        $('#rg-pane-email')?.classList.remove('hide');
      }
      if (prePhone && $('#rg-phone')) $('#rg-phone').value = prePhone;
      if (preEmail && $('#rg-email')) $('#rg-email').value = preEmail;
      if (prePhone || preEmail) {
        ui.toast('填个密码就能注册', 'ok');
      }

      /* ---------------- 邮箱验证码 ---------------- */
      let codeTimer = null;
      $('#rg-send-code')?.addEventListener('click', async () => {
        const btn = $('#rg-send-code');
        const email = String($('#rg-email')?.value || '').trim().toLowerCase();
        const tip = $('#rg-code-tip');
        const setTip = (m, c) => {
          if (tip) {
            tip.textContent = m;
            tip.style.color = c || '';
          }
        };
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          setTip('请先填正确的邮箱', '#c0392b');
          return;
        }
        btn.disabled = true;
        btn.textContent = '发送中…';
        try {
          const r = await service.mailSend(email, 'register');
          /*
           * 没配 SMTP 时服务端会直接把验证码返回（demo 模式）。
           * 以前前端完全没接这个入口，用户根本不知道要填什么；
           * 现在直接显示出来并自动填入，先让人把账号注册上。
           */
          if (r && r.demoCode) {
            const codeEl = $('#rg-code');
            if (codeEl) codeEl.value = r.demoCode;
            setTip(`演示模式（未配置 SMTP）：验证码 ${r.demoCode} 已自动填入`, '#0e8f5f');
          } else {
            setTip('验证码已发送，请查收邮箱（5 分钟内有效）', '#0e8f5f');
          }
          // 60 秒倒计时
          let left = 60;
          btn.textContent = `${left}s 后可重发`;
          clearInterval(codeTimer);
          codeTimer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
              clearInterval(codeTimer);
              btn.disabled = false;
              btn.textContent = '重新获取';
            } else {
              btn.textContent = `${left}s 后可重发`;
            }
          }, 1000);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '获取验证码';
          setTip(err.message || '发送失败', '#c0392b');
          ui.toast(err.message || '验证码发送失败', 'err');
        }
      });

      await refreshCaptcha();
      $('#rg-captcha-img')?.addEventListener('click', refreshCaptcha);

      $('#rg-submit')?.addEventListener('click', async () => {
        const password = $('#rg-password').value || '';
        const password2 = $('#rg-password2').value || '';

        /* ---------------- 邮箱注册 ---------------- */
        if (regMode === 'email') {
          const email = String($('#rg-email')?.value || '').trim().toLowerCase();
          const code = String($('#rg-code')?.value || '').trim();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ui.toast('请输入正确的邮箱', 'err');
          if (!code) return ui.toast('请输入邮箱验证码', 'err');
          if (password.length < 6) return ui.toast('密码至少 6 位', 'err');
          if (password !== password2) return ui.toast('两次输入的密码不一致', 'err');
          if (!$('#rg-agree').checked) return ui.toast('请先同意服务条款', 'err');

          const btnE = $('#rg-submit');
          btnE.disabled = true;
          btnE.textContent = '注册中…';
          try {
            const res = await service.mailRegister({
              email,
              password,
              code,
              nickname: ($('#rg-nickname').value || '').trim(),
              company: ($('#rg-company').value || '').trim(),
              profession: ($('#rg-profession').value || '').trim(),
              industry: $('#rg-industry').value || '',
              city: ($('#rg-city').value || '').trim(),
              wechatId: ($('#rg-wechat').value || '').trim(),
              accountType,
              invite: query.invite,
              ref: readRefInput(),
            });
            store.token = res.token;
            store.user = res.user;
            await ctx.refreshMe();
            ui.toast('注册成功', 'ok');
            /*
             * 注册后先问「关注哪些行业/地区」—— 推送只发给设了兴趣的人，
             * 不问就等于这个人以后一条通知都收不到（实测 389 人里 0 人设过）。
             * 引导页本身可跳过，不会卡住流程。
             */
            const redirectE = query.redirect || '#/home';
            ctx.nav(`#/onboarding?redirect=${encodeURIComponent(redirectE)}`);
          } catch (err) {
            ui.toast(err.message || '注册失败', 'err');
            btnE.disabled = false;
            btnE.textContent = '注册并登录';
          }
          return;
        }

        /* ---------------- 手机号注册 ---------------- */
        const phone = ($('#rg-phone').value || '').trim();
        const captchaCode = ($('#rg-captcha').value || '').trim();

        // 11 位数字即为合法手机号
        if (!/^\d{11}$/.test(phone)) return ui.toast('请输入 11 位手机号', 'err');
        if (!captchaCode) return ui.toast('请输入图形验证码', 'err');
        if (password.length < 6) return ui.toast('密码至少 6 位', 'err');
        if (password !== password2) return ui.toast('两次输入的密码不一致', 'err');
        if (!$('#rg-agree').checked) return ui.toast('请先同意服务条款', 'err');

        const btn = $('#rg-submit');
        btn.disabled = true;
        btn.textContent = '注册中…';
        try {
          const res = await service.phoneRegister({
            phone,
            password,
            captchaId,
            captchaCode,
            nickname: ($('#rg-nickname').value || '').trim(),
            company: ($('#rg-company').value || '').trim(),
            profession: ($('#rg-profession').value || '').trim(),
            industry: $('#rg-industry').value || '',
            city: ($('#rg-city').value || '').trim(),
            wechatId: ($('#rg-wechat').value || '').trim(),
            accountType,
            invite: query.invite,
              ref: readRefInput(),
            });
          store.token = res.token;
          store.user = res.user;
          await ctx.refreshMe();
          ui.toast('注册成功', 'ok');
          // 注册后先问关注方向（可跳过），再进首页
          const redirect = query.redirect || '#/home';
          ctx.nav(`#/onboarding?redirect=${encodeURIComponent(redirect)}`);
        } catch (err) {
          ui.toast(err.message || '注册失败', 'err');
          btn.disabled = false;
          btn.textContent = '注册并登录';
          await refreshCaptcha();
        }
      });
    },
  };
}

/* ================================================================== */
/* 实名认证：个人身份证 / 企业营业执照 + AI 征信审核                      */
/* ================================================================== */
export async function renderVerify(ctx, query) {
  if (!ctx.requireLogin()) {
    return { title: '实名认证', content: ui.emptyState('🔒', '请先登录后再进行实名认证'), showBack: true };
  }

  const [metaRes, meRes] = await Promise.all([
    service.verificationMeta().catch(() => null),
    service.myVerification().catch(() => null),
  ]);
  const meta = metaRes || {};
  const v = meRes?.verification || { status: 'none' };
  const verified = Boolean(v.verified);
  const statusName = meta.statuses?.[v.status] || '未认证';

  /* 表单字段定义（来自 /api/verification/meta） */
  const pFields = meta.personal?.fields || [];
  const pFiles = meta.personal?.files || [];
  const cFields = meta.company?.fields || [];
  const cFiles = meta.company?.files || [];

  /* ---------------- 已有审核结果 ---------------- */
  const riskBadge = (lv) => {
    if (!lv) return '';
    const cls = lv === 'low' ? 'ok' : lv === 'medium' ? 'warn' : 'danger';
    const name = meta.riskLevels?.[lv] || lv;
    return `<span class="badge ${cls}">${ui.esc(name)}</span>`;
  };

  const resultCard = v.status === 'none' ? '' : `<div class="card card-pad mb12">
    <div class="row between mb8">
      <div class="strong">认证状态</div>
      <span class="badge ${verified ? 'ok' : v.status === 'rejected' ? 'danger' : 'warn'}">${ui.esc(statusName)}</span>
    </div>
    ${v.typeName ? `<div class="tiny dim mb8">认证类型：${ui.esc(v.typeName)}${v.reviewModeName ? ` · ${ui.esc(v.reviewModeName)}` : ''}</div>` : ''}

    ${v.score !== null && v.score !== undefined ? `<div class="row between mb8">
      <span class="small">AI 征信评分</span>
      <span class="row gap8"><b style="font-size:18px;color:${v.score >= 80 ? 'var(--ok,#17a673)' : v.score >= 45 ? '#c98a00' : 'var(--danger)'}">${v.score}</b>${riskBadge(v.riskLevel)}</span>
    </div>` : ''}

    ${v.summary ? `<div class="verify-summary">${ui.esc(v.summary)}</div>` : ''}

    ${(v.findings || []).length ? `<div class="field mt12"><label>审核发现</label>
      <ul class="verify-list">${v.findings.map((f) => `<li>${ui.esc(f)}</li>`).join('')}</ul></div>` : ''}

    ${(v.missing || []).length ? `<div class="warn-note mt8">⚠️ <b>缺少材料：</b>${v.missing.map(ui.esc).join('、')}</div>` : ''}
    ${v.advice ? `<div class="tiny dim mt8">处理建议：${ui.esc(v.advice)}</div>` : ''}
    ${v.reviewerNote ? `<div class="tiny dim mt8">审核意见：${ui.esc(v.reviewerNote)}</div>` : ''}
    ${v.note ? `<div class="tiny dim mt8">${ui.esc(v.note)}</div>` : ''}

    ${v.realName ? `<div class="kv-table mt12">
      <div class="kv"><span class="k">真实姓名</span><span class="v">${ui.esc(v.realName)}</span></div>
      <div class="kv"><span class="k">身份证号</span><span class="v">${ui.esc(v.idNumberMasked)}</span></div>
    </div>` : ''}
    ${v.companyName ? `<div class="kv-table mt12">
      <div class="kv"><span class="k">企业名称</span><span class="v">${ui.esc(v.companyName)}</span></div>
      <div class="kv"><span class="k">信用代码</span><span class="v">${ui.esc(v.creditCode)}</span></div>
      ${v.legalPerson ? `<div class="kv"><span class="k">法定代表人</span><span class="v">${ui.esc(v.legalPerson)}</span></div>` : ''}
      ${v.regCapital ? `<div class="kv"><span class="k">注册资本</span><span class="v">${ui.esc(v.regCapital)}</span></div>` : ''}
      ${v.foundedAt ? `<div class="kv"><span class="k">成立日期</span><span class="v">${ui.esc(v.foundedAt)}</span></div>` : ''}
    </div>` : ''}
  </div>`;

  /* ---------------- 表单 ---------------- */
  const fieldHtml = (f, prefix) => `<div class="field">
    <label>${ui.esc(f.label)}${f.required ? ' <span style="color:var(--danger)">*</span>' : ''}</label>
    ${f.multiline
      ? `<textarea class="input" rows="3" id="${prefix}-${f.key}" placeholder="${ui.esc(f.placeholder || '')}"></textarea>`
      : `<input class="input" id="${prefix}-${f.key}" placeholder="${ui.esc(f.placeholder || '')}">`}
  </div>`;

  const fileHtml = (f, prefix) => `<div class="field">
    <label>${ui.esc(f.label)}${f.required ? ' <span style="color:var(--danger)">*</span>' : ''}</label>
    <input type="file" class="input" id="${prefix}-file-${f.key}" accept="image/*,application/pdf">
    <div class="tiny dim mt4">支持 JPG / PNG / PDF，建议清晰可辨</div>
  </div>`;

  const formCard = `<div class="card card-pad mb12" id="vf-card">
    <div class="row between mb12">
      <div class="strong">提交认证材料</div>
      <span class="tiny dim">仅认证一次，通过后不可随意更改</span>
    </div>

    <div class="acct-type" id="vf-type">
      <div class="acct-opt" data-type="personal"><div class="ico">👤</div><div class="strong">个人认证</div>
        <div class="tiny dim">身份证实名认证</div></div>
      <div class="acct-opt" data-type="company"><div class="ico">🏢</div><div class="strong">企业认证</div>
        <div class="tiny dim">营业执照 / 执业许可证 + AI 征信审核</div></div>
    </div>

    <div class="step-hint mb12" id="vf-desc"></div>

    <div id="vf-personal">
      ${pFields.map((f) => fieldHtml(f, 'pf')).join('')}
      ${pFiles.map((f) => fileHtml(f, 'pf')).join('')}
    </div>

    <div id="vf-company" class="hide">
      ${cFields.map((f) => fieldHtml(f, 'cf')).join('')}
      ${cFiles.map((f) => fileHtml(f, 'cf')).join('')}
      <div class="field">
        <label>补充说明（选填）</label>
        <textarea class="input" rows="2" id="cf-extra" placeholder="如有历史资质、业绩或其他需要说明的情况"></textarea>
      </div>
      <div class="warn-note">🔍 <b>AI 征信审核</b>：系统会核对统一社会信用代码校验位、企业信息一致性、经营范围与风险关键词。${ui.esc(meta.creditNote || '')}</div>
    </div>

    <button class="btn btn-primary btn-block mt16" id="vf-submit">提交认证</button>
  </div>`;

  const html = `<div class="page">
    <div class="center" style="padding:16px 0 10px">
      <div style="font-size:40px">🛡️</div>
      <h1 style="font-size:19px;margin-top:6px">实名认证</h1>
      <div class="small muted">${
        verified
          ? '您已完成认证，可放心发布与对接'
          : '现在不认证也能先逛；发布项目、发起对接、成为服务商时需要认证'
      }</div>
    </div>
    ${resultCard}
    ${verified ? '' : formCard}
    ${verified ? `<div class="center"><button class="btn btn-outline" id="vf-again">重新提交认证</button></div>` : ''}
    ${
      verified
        ? ''
        : `<div class="verify-skip">
            <button class="btn btn-block" id="vf-skip" type="button">稍后再说，先去逛逛</button>
            <div class="tiny dim center mt8">
              不认证也能浏览、收藏、进群聊；<br>
              发布项目 / 发起对接 / 入驻成为服务商时才需要认证。
            </div>
          </div>`
    }
  </div>`;

  let type = v.type || ctx.state.user?.accountType || 'personal';

  return {
    title: '实名认证',
    content: html,
    showBack: true,
    noTab: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      let showForm = !verified;

      /* 稍后再说：不认证也能用，回首页并记一笔 */
      $('#vf-skip')?.addEventListener('click', () => {
        try {
          localStorage.setItem('xyl_verify_skipped_at', String(Date.now()));
        } catch {
          /* ignore */
        }
        ui.toast('随时可以在「我的 → 实名认证」里补上', 'ok');
        ctx.nav('#/home');
      });

      const applyType = (t) => {
        type = t;
        root.querySelectorAll('#vf-type .acct-opt').forEach((el) => el.classList.toggle('active', el.dataset.type === t));
        $('#vf-personal')?.classList.toggle('hide', t !== 'personal');
        $('#vf-company')?.classList.toggle('hide', t !== 'company');
        const desc = $('#vf-desc');
        if (desc) {
          desc.innerHTML =
            t === 'personal'
              ? `<b>个人认证</b> —— ${ui.esc(meta.personal?.desc || '填写姓名与身份证号，上传身份证正反面照片。')}`
              : `<b>企业 / 机构认证</b> —— ${ui.esc(meta.company?.desc || '填写机构信息并上传营业执照 / 执业许可证，由 AI 征信审核。')}`;
        }
      };
      root.querySelector('#vf-type')?.addEventListener('click', (e) => {
        const opt = e.target.closest('.acct-opt');
        if (opt) applyType(opt.dataset.type);
      });
      applyType(type);

      $('#vf-again')?.addEventListener('click', () => {
        showForm = true;
        void showForm;
        ctx.nav('#/verify?again=1');
      });

      $('#vf-submit')?.addEventListener('click', async () => {
        const btn = $('#vf-submit');
        const fd = new FormData();
        fd.append('type', type);
        const fileFields = [];

        if (type === 'personal') {
          for (const f of pFields) {
            const el = $(`#pf-${f.key}`);
            const val = (el?.value || '').trim();
            if (f.required && !val) return ui.toast(`请填写${f.label}`, 'err');
            fd.append(f.key, val);
          }
          for (const f of pFiles) {
            const input = $(`#pf-file-${f.key}`);
            const file = input?.files?.[0];
            if (f.required && !file) return ui.toast(`请上传${f.label}`, 'err');
            if (file) {
              fd.append('file', file, file.name);
              fileFields.push(f.key);
            }
          }
        } else {
          for (const f of cFields) {
            const el = $(`#cf-${f.key}`);
            const val = (el?.value || '').trim();
            if (f.required && !val) return ui.toast(`请填写${f.label}`, 'err');
            fd.append(f.key, val);
          }
          const extra = ($('#cf-extra')?.value || '').trim();
          if (extra) fd.append('extra', extra);
          for (const f of cFiles) {
            const input = $(`#cf-file-${f.key}`);
            const file = input?.files?.[0];
            if (f.required && !file) return ui.toast(`请上传${f.label}`, 'err');
            if (file) {
              fd.append('file', file, file.name);
              fileFields.push(f.key);
            }
          }
        }
        fd.append('fileFields', JSON.stringify(fileFields));

        btn.disabled = true;
        btn.textContent = type === 'company' ? 'AI 正在征信审核…' : '正在校验…';
        try {
          const res = await service.submitVerification(fd, {
            onProgress: (p) => { btn.textContent = `上传中 ${p}%`; },
          });
          const vv = res.verification || {};
          if (vv.status === 'approved') {
            ui.toast('认证通过！', 'ok');
          } else if (vv.status === 'rejected') {
            ui.toast(`认证未通过：${(vv.missing || []).join('、') || vv.summary || '请核对材料'}`, 'err');
          } else {
            ui.toast('已提交，等待人工复核', 'ok');
          }
          await ctx.refreshMe();
          ctx.nav('#/verify');
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '提交认证';
          ui.toast(err.message, 'err');
        }
      });

      void showForm;
      void query;
    },
  };
}

/* ================================================================== */
/* 绑定微信回跳（微信授权后会带 code / ok / err 回到这里）                 */
/* ================================================================== */
export async function renderBindWechat(ctx, query) {
  if (!ctx.requireLogin()) {
    return { title: '绑定微信', content: ui.emptyState('🔒', '请先登录后再绑定微信'), showBack: true };
  }

  let ok = false;
  let msg = '';

  if (query.err) {
    msg = String(query.err);
  } else if (query.code) {
    try {
      await service.wechatBind({ code: query.code, mode: query.mode || 'mp' });
      await ctx.refreshMe();
      ok = true;
    } catch (e) {
      msg = e.message || '绑定失败';
    }
  } else {
    ok = Boolean(query.ok);
  }

  if (ok) ui.toast('微信绑定成功', 'ok');
  else if (msg) ui.toast(msg, 'err');

  return {
    title: '微信绑定',
    content: `<div class="page"><div class="card card-pad center">
      <div style="font-size:38px">${ok ? '✅' : '⚠️'}</div>
      <div class="strong mt8" style="font-size:16px">${ok ? '微信绑定成功' : '绑定未完成'}</div>
      <div class="small muted mt8" style="line-height:1.8">${ui.esc(
        msg || (ok ? '现在分享项目时可以一键转发到微信好友和朋友圈。' : '可以回到「资料与设置」重新发起绑定。'),
      )}</div>
      <div class="row gap8 mt16">
        <a class="btn btn-primary grow" href="#/profile">回到资料与设置</a>
        <a class="btn grow" href="#/me">返回我的</a>
      </div>
    </div></div>`,
    showBack: true,
    noTab: true,
  };
}

/* ================================================================== */
/* 我的                                                                */
/* ================================================================== */
export async function renderMe(ctx, query) {
  void query;
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/me');
    return { title: '我的', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>', activeTab: 'me' };
  }
  const data = await service.myProfile();
  const u = data.user;
  const stats = data.stats || {};
  const verified = u.verified || u.qualification?.status === 'approved';

  const html = `<div class="page">
    <div class="card card-pad">
      <a class="row gap12" href="#/user/${ui.esc(u.id)}">
        ${ui.avatarHtml(u, 'lg')}
        <div class="grow">
          <div class="strong" style="font-size:17px">${ui.esc(u.nickname)} ${verified ? '<span class="badge ok">已认证</span>' : '<span class="badge warn">未认证</span>'}</div>
          <div class="tiny dim">${ui.esc([u.company, u.profession].filter(Boolean).join(' · ') || '点击完善企业与职业信息')}</div>
          <div class="row gap6 mt8" style="flex-wrap:wrap">
            ${u.industry ? `<span class="badge gray">${ui.esc(u.industry)}</span>` : ''}
            ${u.city ? `<span class="badge gray">📍${ui.esc(u.city)}</span>` : ''}
            ${u.phone ? `<span class="badge gray">📱${ui.esc(u.phone)}</span>` : ''}
          </div>
        </div>
        <span class="dim">›</span>
      </a>
    </div>

    ${viewsServices.serviceEntryHtml({ tip: '部署 3.8 万起 · 招商线索 20 万起 · 方案 100 万起' })}

    <div class="card card-pad mt12">
      <div class="stat-row">
        <a href="#/my-listings"><div class="n">${stats.total || 0}</div><div class="l">我的发布</div></a>
        <a href="#/my-listings?status=published"><div class="n">${stats.byStatus?.published || 0}</div><div class="l">在线中</div></a>
        <a href="#/follows"><div class="n">${data.following || 0}</div><div class="l">我的关注</div></a>
        <a href="#/notifications"><div class="n">${data.unread || 0}</div><div class="l">未读消息</div></a>
      </div>
    </div>

    <div class="card mt12" style="overflow:hidden">
      <a class="item" href="#/my-listings"><div class="avatar">📁</div><div class="item-body"><div class="item-title">我的发布</div><div class="item-sub">草稿、在线中、已过期与已下架的信息</div></div><span class="dim">›</span></a>
      <a class="item" href="#/my-videos"><div class="avatar">🎬</div><div class="item-body"><div class="item-title">我的视频</div><div class="item-sub">所有已发布的视频，可转发到视频号</div></div><span class="dim">›</span></a>
      <a class="item" href="#/short-video-settings"><div class="avatar">🎭</div><div class="item-body"><div class="item-title">短视频设置</div><div class="item-sub">上传形象照片和语音，生成你的 AI 人像（开头 + 内容 + 结尾）</div></div><span class="dim">›</span></a>
      <a class="item" href="#/my-registrations"><div class="avatar">🎪</div><div class="item-body"><div class="item-title">我的报名</div><div class="item-sub">已报名参加的活动与课程</div></div><span class="dim">›</span></a>
      <a class="item" href="#/chat"><div class="avatar">💬</div><div class="item-body"><div class="item-title">项目群聊与会议</div><div class="item-sub">${data.rooms || 0} 个群聊</div></div><span class="dim">›</span></a>
      <a class="item" href="#/contacts"><div class="avatar">📇</div><div class="item-body"><div class="item-title">通讯录</div><div class="item-sub">导入微信 / 手机通讯录，邀请好友注册</div></div><span class="dim">›</span></a>
      <a class="item" href="#/about"><div class="avatar">🐟</div><div class="item-body"><div class="item-title">平台简介</div><div class="item-sub">我们是谁 · 能为地方做什么</div></div><div class="chev">›</div></a>

        <a class="item" href="#/verify"><div class="avatar">🪪</div><div class="item-body"><div class="item-title">实名认证</div><div class="item-sub">${
        u.verification?.status === 'approved'
          ? (u.accountType === 'company' ? '企业已认证' : '个人已认证')
          : u.verification?.status === 'pending'
            ? 'AI 审核中，等待人工复核'
            : u.verification?.status === 'rejected'
              ? '未通过，请核对材料后重新提交'
              : '个人上传身份证 / 企业或机构上传营业执照或执业许可证 + AI 征信审核'
      }</div></div><span class="dim">›</span></a>
      <a class="item" href="#/qualification"><div class="avatar">🛡️</div><div class="item-body"><div class="item-title">企业资质认证</div><div class="item-sub">${verified ? '已通过认证' : u.qualification?.status === 'pending' ? '审核中' : '上传营业执照与资质证书'}</div></div><span class="dim">›</span></a>
      <a class="item" href="#/profile"><div class="avatar">⚙️</div><div class="item-body"><div class="item-title">资料与设置</div><div class="item-sub">头像、企业介绍、通知偏好</div></div><span class="dim">›</span></a>
      <a class="item" href="#/bindings"><div class="avatar">🔗</div><div class="item-body"><div class="item-title">账号绑定</div><div class="item-sub">邮箱、公众号、抖音、通讯地址</div></div><span class="dim">›</span></a>
      <a class="item" href="#/tags"><div class="avatar">🏷️</div><div class="item-body"><div class="item-title">我的标签</div><div class="item-sub">城市、行业、业务类型、性格、爱好</div></div><span class="dim">›</span></a>
      <a class="item" href="#/invest"><div class="avatar">💰</div><div class="item-body"><div class="item-title">小鱼来了融资</div><div class="item-sub">种子轮认购中 · 查看计划与申请</div></div><span class="dim">›</span></a>
      <a class="item" href="#/mp-article"><div class="avatar">📰</div><div class="item-body"><div class="item-title">公众号文章</div><div class="item-sub">当天全部已发布信息自动成稿，一键复制去公众号</div></div><span class="dim">›</span></a>
      <a class="item" href="#/favorites"><div class="avatar">⭐</div><div class="item-body"><div class="item-title">我的收藏</div><div class="item-sub">收藏的短视频</div></div><span class="dim">›</span></a>
      <a class="item" href="#/contact-us"><div class="avatar">📮</div><div class="item-body"><div class="item-title">联系我</div><div class="item-sub">向管理员提问，查看回复</div></div><span class="dim">›</span></a>
      <a class="item" href="#/referral"><div class="avatar">🎁</div><div class="item-body"><div class="item-title">推荐有礼</div><div class="item-sub">我的专属推荐码与二维码，推荐入驻自动进通讯录</div></div><span class="dim">›</span></a>
      <a class="item" href="#/membership"><div class="avatar">👑</div><div class="item-body"><div class="item-title">会员等级</div><div class="item-sub">免费 · 入门 · 专业 · 团队 · 定制服务</div></div><span class="dim">›</span></a>
      <a class="item" href="#/drama"><div class="avatar">🎬</div><div class="item-body"><div class="item-title">短剧频道</div><div class="item-sub">商战创业短剧 · 追剧 · 项目改编内容</div></div><span class="dim">›</span></a>
      <a class="item" href="#/notifications"><div class="avatar">🔔</div><div class="item-body"><div class="item-title">消息通知</div><div class="item-sub">${data.unread || 0} 条未读</div></div><span class="dim">›</span></a>
      <a class="item" href="https://exmail.qq.com" target="_blank" rel="noopener"><div class="avatar">📬</div><div class="item-body"><div class="item-title">企业邮箱</div><div class="item-sub">service@xiaoyulaile.icu · 腾讯企业邮 · 收融资 / 客户 / 合作邮件</div></div><span class="dim">↗</span></a>
      ${u.isAdmin ? '<a class="item" href="#/admin-drama"><div class="avatar">🎬</div><div class="item-body"><div class="item-title">短剧管理</div><div class="item-sub">上传短剧、审核上架、生成切片投放</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-shorts"><div class="avatar">🎬</div><div class="item-b"><div class="item-t">短视频管理</div><div class="item-d">下架不合适的内容</div></div></a>' : ''}
${u.isAdmin ? '<a class="item" href="#/admin-covers"><div class="avatar">🖼</div><div class="item-b"><div class="item-t">封面管理</div><div class="item-d">批量换照片封面、预热图片缓存</div></div></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-ai"><div class="avatar">🤖</div><div class="item-body"><div class="item-title">AI 设置</div><div class="item-sub">绑定 DeepSeek 等大模型，提升汇总与解析质量</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-zhejiang"><div class="avatar">📋</div><div class="item-body"><div class="item-title">政策管理</div><div class="item-sub">浙江省政策项目：新增 / 编辑 / 上下架 / 补申报链接</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-hangzhou"><div class="avatar">🎯</div><div class="item-body"><div class="item-title">场景管理</div><div class="item-sub">场景广场交易：需求 / 能力批量导入与编辑</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-hz-policy"><div class="avatar">🏛</div><div class="item-body"><div class="item-title">杭州政策管理</div><div class="item-sub">政策与通知的编辑、批量导入、抓取日志</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-wechat-issue"><div class="avatar">📱</div><div class="item-body"><div class="item-title">公众号内容排产</div><div class="item-sub">每天精选 8 条，一键复制到公众号发布</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-level-orders"><div class="avatar">💰</div><div class="item-body"><div class="item-title">会员订单</div><div class="item-sub">确认付款、开通会员</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-feedback"><div class="avatar">📮</div><div class="item-body"><div class="item-title">留言管理</div><div class="item-sub">回复用户提问</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin-stewards"><div class="avatar">🤝</div><div class="item-body"><div class="item-title">主理人审核</div><div class="item-sub">审核申请、确认年费到账</div></div><span class="dim">›</span></a>' : ''}
      ${u.isAdmin ? '<a class="item" href="#/admin"><div class="avatar">🛠️</div><div class="item-body"><div class="item-title">管理后台</div><div class="item-sub">资质审核、内容治理、平台数据</div></div><span class="dim">›</span></a>' : ''}
    </div>

    <div class="card card-pad mt12">
      <div class="row between">
        <span class="small muted">微信绑定</span>
        <span class="badge ${u.settings?.wechatBind ? 'ok' : 'gray'}">${u.settings?.wechatBind ? '已绑定，可接收消息推送' : '未绑定'}</span>
      </div>
      <div class="tiny dim mt8">绑定微信后可接收关注动态、留言回复与项目对接通知。</div>
    </div>

    <button class="btn btn-block mt16" id="btn-logout" style="color:var(--danger)">退出登录</button>

    <!--
      注销账号（公安安全评估第 4 项「个人信息保护」—— 用户的删除权）
      原来只能通过客服申请，这里补自助入口。
      刻意弱视觉（放最底部、无强调色），避免误触。
    -->
    <div class="mt24" style="border-top:1px solid var(--line);padding-top:16px">
      <div class="small muted">注销账号</div>
      <div class="tiny dim mt4">
        注销后手机号、邮箱、微信绑定、真实姓名、身份证号、简介、头像等个人信息将被清除，
        已发布内容将停止公开。此操作不可恢复；历史业务记录的关联会保留用于合规追溯。
      </div>
      <button class="btn btn-block mt12" id="btn-close-account" style="color:var(--danger)">注销账号</button>
    </div>
    <div class="center tiny dim mt12">${ui.esc(ctx.state.site?.name || '')} · ${ui.esc(ctx.state.site?.slogan || '')}</div>
  </div>`;

  return {
    title: '我的',
    content: html,
    activeTab: 'me',
    showBack: false,
    async mount(root) {
      /*
       * 注销账号：要求用户手动输入「注销」二字确认 —— 比弹窗确认更难误触，
       * 也正是后端接口要求的二次确认（confirm 字段）。
       */
      root.querySelector('#btn-close-account')?.addEventListener('click', async () => {
        const ok = await ui.confirmDialog({
          title: '注销账号',
          message: '将清除你的手机号、邮箱、微信绑定、真实姓名、身份证号、简介、头像等个人信息，已发布内容停止公开。此操作不可恢复。确定继续吗？',
        });
        if (!ok) return;
        const typed = window.prompt('请输入「注销」二字以最终确认：');
        if (String(typed || '').trim() !== '注销') {
          ui.toast('未输入「注销」，已取消', 'err');
          return;
        }
        try {
          const r = await service.closeAccount({ confirm: '注销' });
          ui.toast(`账号已注销${r && r.hiddenListings ? `，${r.hiddenListings} 条内容已停止公开` : ''}`, 'ok');
          await service.logout().catch(() => {});
          store.clear();
          ctx.state.user = null;
          ctx.state.unread = 0;
          location.hash = '#/home';
          location.reload();
        } catch (err) {
          ui.toast((err && err.message) || '注销失败，请稍后重试', 'err');
        }
      });

      root.querySelector('#btn-logout').addEventListener('click', async () => {
        const ok = await ui.confirmDialog({ title: '退出登录', message: '确定要退出当前账号吗？' });
        if (!ok) return;
        await service.logout().catch(() => {});
        store.clear();
        ctx.state.user = null;
        ctx.state.unread = 0;
        location.hash = '#/home';
        location.reload();
      });
    },
  };
}

/* ================================================================== */
/* 我的发布                                                            */
/* ================================================================== */
export async function renderMyListings(ctx, query) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/my-listings');
    return { title: '我的发布', content: '<div class="page"></div>' };
  }
  const status = query.status || 'all';
  const res = await service.myListings({ status, pageSize: 50 });
  const tabs = [
    { id: 'all', name: '全部' },
    { id: 'published', name: '在线中' },
    { id: 'draft', name: '草稿' },
    { id: 'expired', name: '已过期' },
    { id: 'closed', name: '已下架' },
  ];

  const html = `<div class="page">
    <div class="chips scroll mb12">
      ${tabs.map((t) => `<a class="chip ${status === t.id ? 'active' : ''}" href="#/my-listings?status=${t.id}">${t.name}</a>`).join('')}
    </div>
    <div class="card list-grid" style="overflow:hidden">
      ${(res.items || []).length
        ? res.items.map((l) => `<div style="position:relative">${itemHtml(l)}
            <div class="row gap8" style="padding:0 14px 12px">
              ${l.status === 'draft' ? `<button class="btn btn-sm btn-primary" data-publish="${ui.esc(l.id)}">发布</button>` : ''}
              ${l.status === 'expired' || l.status === 'closed' ? `<button class="btn btn-sm btn-primary" data-republish="${ui.esc(l.id)}">重新发布</button>` : ''}
              <a class="btn btn-sm" href="#/publish?edit=${ui.esc(l.id)}">编辑</a>
              ${l.status === 'published' ? `<button class="btn btn-sm" data-close="${ui.esc(l.id)}">下架</button>` : ''}
              <button class="btn btn-sm" style="color:var(--danger)" data-del="${ui.esc(l.id)}">删除</button>
            </div></div>`).join('')
        : ui.emptyState('📭', '还没有发布过信息', '<a class="btn btn-primary mt16" href="#/publish">去发布</a>')}
    </div>
  </div>`;

  return {
    title: '我的发布',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      root.addEventListener('click', async (e) => {
        const pub = e.target.closest('[data-publish]');
        const rep = e.target.closest('[data-republish]');
        const close = e.target.closest('[data-close]');
        const del = e.target.closest('[data-del]');
        try {
          if (pub) {
            await service.publishListing(pub.dataset.publish, 30);
            ui.toast('发布成功', 'ok');
            ctx.nav('#/my-listings');
          } else if (rep) {
            await service.renewListing(rep.dataset.republish, 30);
            ui.toast('已重新发布 30 天', 'ok');
            ctx.nav('#/my-listings');
          } else if (close) {
            const ok = await ui.confirmDialog({ title: '下架信息', message: '下架后不再出现在列表与搜索结果中。', danger: true, okText: '下架' });
            if (!ok) return;
            await service.closeListing(close.dataset.close, '发布方下架');
            ui.toast('已下架', 'ok');
            ctx.nav('#/my-listings');
          } else if (del) {
            const ok = await ui.confirmDialog({ title: '删除信息', message: '删除后无法恢复，包含的留言也会一并删除。', danger: true, okText: '删除' });
            if (!ok) return;
            await service.deleteListing(del.dataset.del);
            ui.toast('已删除', 'ok');
            ctx.nav('#/my-listings');
          }
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 我的报名                                                            */
/* ================================================================== */
export async function renderMyRegistrations(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/my-registrations');
    return { title: '我的报名', content: '<div class="page"></div>' };
  }
  const res = await service.myRegistrations();
  const html = `<div class="page">
    <div class="card list-grid" style="overflow:hidden">
      ${(res.items || []).length
        ? res.items.map((x) => `<div>${itemHtml(x.listing)}
            <div class="row between" style="padding:0 14px 12px">
              <span class="tiny dim">报名状态：${x.registration.payStatus === 'free' ? '免费参加' : x.registration.payStatus === 'paid' ? '已支付' : '待支付'}</span>
              ${x.registration.payStatus === 'pending' ? `<span class="badge warn">需支付 ${x.registration.fee} 元</span>` : ''}
            </div></div>`).join('')
        : ui.emptyState('🎪', '还没有报名任何活动', '<a class="btn btn-primary mt16" href="#/list/event">去看看活动</a>')}
    </div>
  </div>`;
  return { title: '我的报名', content: html, showBack: true, activeTab: 'me' };
}

/* ================================================================== */
/* 微信登录后引导：补接收邮箱（已填则跳过）                              */
/* ================================================================== */
/*
 * 为什么单独做一页：
 *
 * 微信授权只返回 openid / 昵称 / 头像，拿不到邮箱。
 * 而平台的核心触达是邮件通知（新项目、招投标、政策补贴），
 * 不问邮箱的话这批用户永远收不到任何通知 —— 注册了等于白注册。
 *
 * 所以微信/抖音登录成功后，若账号还没邮箱，先来这里填一次。
 * 邮箱本身是选填（可跳过），但把「能得到什么」说清楚，转化率会高很多。
 */
export async function renderOnboardingEmail(ctx, query) {
  if (!isLoggedIn()) {
    ctx.nav('#/login');
    return { title: '登录', content: '<div class="page"></div>', noTab: true };
  }

  const u = ctx.state.user || {};
  if (u.email) {
    // 已经有邮箱，直接放行（正常不会走到这里，双保险）
    const t = (query && query.redirect) || '#/home';
    ctx.nav(t.startsWith('#') ? t : `#${t}`);
    return { title: '继续', content: '<div class="page"></div>', noTab: true };
  }

  const html = `<div class="page">
    <div class="center" style="padding:28px 0 10px">
      <div style="font-size:34px;line-height:1.2">📬</div>
      <div class="strong" style="font-size:19px;margin-top:10px">留个邮箱，商机不错过</div>
      <div class="tiny dim" style="max-width:320px;margin:8px auto 0;line-height:1.7">
        微信没有给我们你的邮箱，所以暂时没法给你发通知。<br>
        填一次，以后有匹配的项目、招投标、政策补贴会直接发到你邮箱。
      </div>
    </div>

    <div class="card card-pad mt12">
      <label class="row between" style="display:flex;align-items:baseline;gap:8px">
        <span>接收邮箱 <span class="dim">（选填）</span></span>
        <span class="tiny" style="color:var(--brand,#0b74ff);font-weight:400">您将接收到最新的商机资讯</span>
      </label>
      <input class="input" id="oe-email" type="email" inputmode="email"
        autocomplete="email" placeholder="you@example.com">
      <div class="row gap8 mt8">
        <input class="input" id="oe-code" inputmode="numeric" maxlength="6" placeholder="6 位验证码" style="flex:1">
        <button class="btn btn-outline" id="oe-send" type="button">获取验证码</button>
      </div>
      <div class="hint" id="oe-hint">不填也能正常使用；填了之后新项目、招投标、政策补贴会第一时间发到邮箱</div>
    </div>

    <button class="btn btn-primary btn-block mt16" id="oe-bind">保存并开始使用</button>
    <button class="btn btn-ghost btn-block mt8" id="oe-skip">以后再说</button>
    <div class="tiny dim center mt12" style="line-height:1.6">
      随时可以在「资料与设置」里补填或更换
    </div>
  </div>`;

  return {
    title: '留个邮箱',
    content: html,
    showBack: false,
    noTab: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      const hint = $('#oe-hint');
      let cooldown = 0;
      let timer = 0;

      const say = (text, color) => {
        if (!hint) return;
        hint.textContent = text;
        hint.style.color = color || '';
      };

      const goHome = () => {
        clearInterval(timer);
        const redirect = (query && query.redirect) || '#/home';
        ctx.nav(redirect.startsWith('#') ? redirect : `#${redirect}`);
      };

      $('#oe-send')?.addEventListener('click', async () => {
        const btn = $('#oe-send');
        const email = String($('#oe-email')?.value || '').trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          return say('请输入正确的邮箱地址', '#c0392b');
        }
        if (cooldown > 0) return;
        if (btn) {
          btn.disabled = true;
          btn.textContent = '发送中…';
        }
        try {
          const r = await service.emailBindSendCode(email);
          const d = r?.data || r || {};
          say(
            d.mode === 'demo'
              ? `验证码已生成：${d.demoCode}（未配置 SMTP，直接显示）`
              : '验证码已发送，请查收邮件（含垃圾箱），5 分钟内有效',
            '#0e8f5f',
          );
          cooldown = 60;
          if (btn) btn.textContent = `${cooldown}s 后可重发`;
          timer = setInterval(() => {
            cooldown -= 1;
            if (btn) btn.textContent = cooldown > 0 ? `${cooldown}s 后可重发` : '获取验证码';
            if (cooldown <= 0) {
              clearInterval(timer);
              if (btn) btn.disabled = false;
            }
          }, 1000);
        } catch (err) {
          say(err.message || '发送失败', '#c0392b');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '获取验证码';
          }
        }
      });

      $('#oe-bind')?.addEventListener('click', async () => {
        const btn = $('#oe-bind');
        const email = String($('#oe-email')?.value || '').trim();
        const code = String($('#oe-code')?.value || '').trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          return say('请输入正确的邮箱地址', '#c0392b');
        }
        if (!code) return say('请输入收到的验证码', '#c0392b');
        if (btn) {
          btn.disabled = true;
          btn.textContent = '保存中…';
        }
        try {
          const r = await service.emailBind({ email, code });
          if (r?.user) store.user = r.user;
          await ctx.refreshMe();
          ui.toast('邮箱已保存，有商机就通知你', 'ok');
          goHome();
        } catch (err) {
          say(err.message || '保存失败', '#c0392b');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '保存并开始使用';
          }
        }
      });

      $('#oe-skip')?.addEventListener('click', () => {
        ui.toast('可随时在「资料与设置」里补填', 'info');
        goHome();
      });
    },
  };
}

/* ================================================================== */
/* 注册后引导：选关注行业 / 地区                                        */
/* ================================================================== */
/*
 * 为什么要有这一步：
 *
 * 发布信息时只推给「关注者 ∪ 兴趣匹配的会员」，而判断兴趣靠
 * industryIds / cityIds —— 没设的人一条都收不到。
 * 实测 389 个用户里 0 个设过兴趣，等于推送形同关闭。
 *
 * 所以注册成功后就问一次：关注哪些行业、哪些地区。
 * 可以跳过（不强迫），跳过会记在本机，下次不再打扰。
 */
export async function renderOnboarding(ctx, query) {
  if (!isLoggedIn()) {
    ctx.nav('#/login');
    return { title: '登录', content: '<div class="page"></div>', noTab: true };
  }

  const u = ctx.state.user || {};
  const tax = ctx.state.taxonomy || {};
  const industries = tax.industries || [];
  const provinces = tax.cities || [];

  const selectedInds = new Set(u.industryIds || []);
  const selectedCities = new Set(u.cityIds || []);

  const html = `<div class="page">
    <div class="center" style="padding:26px 0 8px">
      <div style="font-size:34px;line-height:1.2">🎯</div>
      <div class="strong" style="font-size:19px;margin-top:10px">只把相关的推给你</div>
      <div class="tiny dim" style="max-width:310px;margin:8px auto 0;line-height:1.6">
        选一下你关注的行业和地区。以后有匹配的项目、招投标、补贴，
        我们会第一时间通知你 —— 不相关的不会打扰。
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="row between mb8">
        <span class="strong">关注的行业</span>
        <span class="tiny dim" id="ob-ind-count"></span>
      </div>
      <div class="chips" id="ob-ind-chips"></div>
    </div>

    <div class="card card-pad mt12">
      <div class="row between mb8">
        <span class="strong">关注的地区</span>
        <span class="tiny dim" id="ob-city-count"></span>
      </div>
      <div class="chips" id="ob-city-chips"></div>
    </div>

    <button class="btn btn-primary btn-block mt16" id="ob-save">保存，开始使用</button>
    <button class="btn btn-ghost btn-block mt8" id="ob-skip">以后再说</button>
    <div class="tiny dim center mt12" style="line-height:1.6">
      随时可以在「资料与设置」里修改
    </div>
  </div>`;

  return {
    title: '选关注方向',
    content: html,
    showBack: false,
    noTab: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      const IND_KEY = 'xyl_onboard_skip_at';

      const renderInds = () => {
        const box = $('#ob-ind-chips');
        if (!box) return;
        box.innerHTML = industries
          .map(
            (i) =>
              `<button type="button" class="chip ${selectedInds.has(i.id) ? 'active' : ''}" data-ind="${ui.esc(i.id)}">${i.icon || ''}${ui.esc(i.name)}</button>`,
          )
          .join('');
        const c = $('#ob-ind-count');
        if (c) c.textContent = selectedInds.size ? `已选 ${selectedInds.size}` : '可多选';
      };

      const renderCities = () => {
        const box = $('#ob-city-chips');
        if (!box) return;
        box.innerHTML = provinces
          .map(
            (p) =>
              `<button type="button" class="chip ${selectedCities.has(p.id) ? 'active' : ''}" data-city="${ui.esc(p.id)}">${ui.esc(p.short || p.name)}</button>`,
          )
          .join('');
        const c = $('#ob-city-count');
        if (c) c.textContent = selectedCities.size ? `已选 ${selectedCities.size}` : '不选表示不限';
      };

      renderInds();
      renderCities();

      $('#ob-ind-chips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ind]');
        if (!btn) return;
        const id = btn.dataset.ind;
        if (selectedInds.has(id)) selectedInds.delete(id);
        else {
          if (selectedInds.size >= 10) return ui.toast('最多选 10 个行业', 'err');
          selectedInds.add(id);
        }
        renderInds();
      });

      $('#ob-city-chips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-city]');
        if (!btn) return;
        const id = btn.dataset.city;
        if (selectedCities.has(id)) selectedCities.delete(id);
        else {
          if (selectedCities.size >= 20) return ui.toast('最多选 20 个地区', 'err');
          selectedCities.add(id);
        }
        renderCities();
      });

      const goHome = () => {
        const redirect = (query && query.redirect) || '#/home';
        ctx.nav(redirect.startsWith('#') ? redirect : `#${redirect}`);
      };

      $('#ob-skip')?.addEventListener('click', () => {
        try {
          localStorage.setItem(IND_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        ui.toast('已跳过，可随时在「资料与设置」里设置', 'ok');
        goHome();
      });

      $('#ob-save')?.addEventListener('click', async () => {
        const btn = $('#ob-save');
        if (!selectedInds.size && !selectedCities.size) {
          ui.toast('至少选一个行业或地区，或点「以后再说」', 'err');
          return;
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = '保存中…';
        }
        try {
          const r = await service.updateProfile({
            industryIds: [...selectedInds],
            cityIds: [...selectedCities],
          });
          if (r && r.user) store.user = r.user;
          try {
            localStorage.removeItem(IND_KEY);
          } catch {
            /* ignore */
          }
          await ctx.refreshMe();
          ui.toast(
            `已关注 ${selectedInds.size} 个行业、${selectedCities.size} 个地区，有匹配的会通知你`,
            'ok',
          );
          goHome();
        } catch (err) {
          ui.toast(err.message || '保存失败', 'err');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '保存，开始使用';
          }
        }
      });
    },
  };
}

/* ================================================================== */
/* 资料与设置                                                          */
/* ================================================================== */
export async function renderProfile(ctx, query = {}) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/profile');
    return { title: '资料设置', content: '<div class="page"></div>' };
  }
  const data = await service.myProfile();
  const u = data.user;
  const industries = ctx.state.taxonomy?.industries || [];
  const cities = ctx.state.taxonomy?.cities || [];

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="strong mb12">头像与 LOGO</div>
      <div class="row gap12">
        <div id="avatar-preview">${ui.avatarHtml(u, 'lg')}</div>
        <div class="grow">
          <button class="btn btn-sm btn-outline" id="btn-avatar">上传头像</button>
          <button class="btn btn-sm mt8" id="btn-logo">上传企业 LOGO</button>
          <input type="file" id="file-avatar" accept="image/*" style="display:none">
          <input type="file" id="file-logo" accept="image/*" style="display:none">
        </div>
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb12">基本信息</div>
      <div class="field"><label>昵称</label><input class="input" id="pf-nickname" value="${ui.esc(u.nickname || '')}"></div>
      <div class="field"><label>真实姓名</label><input class="input" id="pf-realName" value="${ui.esc(u.realName || '')}"></div>
      <div class="field"><label>企业名称</label><input class="input" id="pf-company" value="${ui.esc(u.company || '')}"></div>
      <div class="field"><label>职业 / 职务</label><input class="input" id="pf-profession" value="${ui.esc(u.profession || '')}"></div>
      <div class="field"><label>所属行业</label>
        <select class="select" id="pf-industry">
          <option value="">请选择</option>
          ${industries.map((i) => `<option value="${ui.esc(i.name)}" ${u.industry === i.name ? 'selected' : ''}>${i.icon || ''} ${ui.esc(i.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>所在城市</label>
        <input class="input" id="pf-city" list="pf-city-list" value="${ui.esc(u.city || '')}">
        <datalist id="pf-city-list">${cities.flatMap((p) => (p.cities || []).map((c) => `<option value="${ui.esc(c.name)}">`)).join('')}</datalist>
      </div>
      <div class="field"><label>个人 / 企业简介</label><textarea class="textarea" id="pf-bio" style="min-height:100px">${ui.esc(u.bio || '')}</textarea></div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb12">联系方式</div>
      <div class="field"><label>手机号</label><input class="input" id="pf-phone" type="tel" value="${ui.esc(u.phone || '')}"></div>
      <div class="field"><label>微信号</label><input class="input" id="pf-wechatId" value="${ui.esc(u.wechatId || '')}"></div>
      <div class="field"><label>邮箱</label><input class="input" id="pf-email" type="email" value="${ui.esc(u.email || '')}"></div>
      <div class="field"><label>网站 / 主页</label><input class="input" id="pf-website" value="${ui.esc(u.website || '')}"></div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">名片与企业介绍</div>
      <div class="tiny dim mb12">支持上传名片图片、企业介绍 PPT / PDF / 视频，展示在你的主页上</div>
      <div class="row gap8 mb8">
        <button class="btn btn-sm btn-outline" id="btn-card">上传名片</button>
        <button class="btn btn-sm btn-outline" id="btn-deck">上传企业介绍（PPT/PDF/视频）</button>
      </div>
      <input type="file" id="file-card" accept="image/*,.pdf" style="display:none">
      <input type="file" id="file-deck" accept=".ppt,.pptx,.pdf,.doc,.docx,.mp4,.mov" style="display:none">
      <div id="assets-list" class="mt8">
        ${(u.cards || []).map((c) => `<div class="row between mb8"><span class="small">💼 ${ui.esc(c.name)}</span><button class="icon-btn" data-del-asset="${ui.esc(c.fileId)}">✕</button></div>`).join('')}
        ${(u.companyDeck || []).map((c) => `<div class="row between mb8"><span class="small">📊 ${ui.esc(c.name)}</span><button class="icon-btn" data-del-asset="${ui.esc(c.fileId)}">✕</button></div>`).join('')}
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">微信绑定</div>
      <div class="tiny dim mb12">绑定后可一键转发到微信好友与朋友圈，也能接收微信通知</div>
      <div id="wx-bind-box"><div class="tiny dim">加载中…</div></div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">🔔 我关注的行业与地区</div>
      <div class="tiny dim mb12">设置后，只有匹配你兴趣的新项目才会推送给你。不设置就收不到新项目通知（可以随时去「项目」页浏览全部）。</div>
      <div class="tiny dim mb6">行业（可多选）</div>
      <div class="chips" id="pf-ind-chips"></div>
      <div class="tiny dim mt12 mb6">地区（可多选，不选表示不限地区）</div>
      <div class="chips" id="pf-city-chips"></div>
      <div class="row gap8 mt8">
        <input class="input grow" id="pf-city-add" list="pf-city-options" placeholder="搜索城市或省份后添加，如 杭州">
        <button class="btn btn-sm btn-outline" id="pf-city-add-btn" type="button">添加</button>
      </div>
      <datalist id="pf-city-options"></datalist>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">📧 接收邮箱（选填）</div>
      <div class="tiny dim mb12">填了之后，新项目、关注动态和留言会同时发到这个邮箱。不填也能正常用，只是收不到邮件通知。</div>
      <div id="email-box">
        ${
          u.email && !query.change
            ? `<div class="row between">
                 <span class="row gap8"><b>${ui.esc(u.email)}</b>${u.emailVerified ? '<span class="badge ok">已验证</span>' : '<span class="badge warn">未验证</span>'}</span>
               </div>
               <div class="tiny dim mt8">已用于接收最新信息通知${u.emailVerifiedAt ? `，验证于 ${ui.esc(ui.fmtDate(u.emailVerifiedAt, true))}` : ''}。</div>
               <div class="row gap8 mt12">
                 <button class="btn btn-sm btn-outline" id="email-change" type="button">更换邮箱</button>
                 <button class="btn btn-sm btn-outline" id="email-test" type="button">发送测试邮件</button>
                 <button class="btn btn-sm btn-ghost" id="email-unbind" type="button">解除</button>
               </div>
               <div class="tiny dim mt8" id="email-test-result"></div>`
            : `<div class="field">
                 <label>邮箱地址</label>
                 <div class="row gap8">
                   <input class="input grow" id="email-input" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com">
                   <button class="btn btn-sm btn-outline" id="email-send-code" type="button">发送验证码</button>
                 </div>
               </div>
               <div class="field hide" id="email-code-wrap">
                 <label>验证码</label>
                 <div class="row gap8">
                   <input class="input grow" id="email-code" inputmode="numeric" maxlength="6" placeholder="6 位数字">
                   <button class="btn btn-sm btn-primary" id="email-bind" type="button">确认绑定</button>
                 </div>
                 <div class="hint" id="email-code-hint"></div>
               </div>`
        }
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb12">通知偏好</div>
      ${[
        ['notifyNewProjects', '平台有新项目上线时通知我'],
        ['notifyFollow', '我关注的项目 / 行业 / 发布者有新动态或信息变更时通知我'],
        ['notifyComment', '我的信息收到留言时通知我'],
        ['notifyChat', '群聊收到新消息时通知我'],
        ['emailNotify', '同时发送邮件通知'],
      ].map(([k, label]) => `<div class="row between mb12"><span class="small">${label}</span>
        <label class="switch"><input type="checkbox" data-setting="${k}" ${u.settings?.[k] !== false ? 'checked' : ''}><span class="slider"></span></label></div>`).join('')}
      ${u.email ? '' : '<div class="tiny dim mt8">💡 你还没有填接收邮箱 —— 「同时发送邮件通知」即使打开也收不到邮件，先在上面填一个吧。</div>'}
    </div>

    <button class="btn btn-primary btn-block mt16" id="pf-save">保存资料</button>
  </div>`;

  return {
    title: '资料与设置',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      /* ---------------- 接收邮箱（选填） ---------------- */
      /*
       * 邮箱是可选的通知渠道：填了就显示、并用于接收新项目/动态邮件；
       * 没填就只显示输入框。绑定要验证码，避免把别人的邮箱填进来。
       */
      const reloadProfile = () => ctx.nav('#/profile', { replace: true });

      const sendEmailCode = async () => {
        const input = $('#email-input');
        const email = (input?.value || '').trim().toLowerCase();
        if (!email) return ui.toast('请先填写邮箱地址', 'err');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ui.toast('邮箱格式不对', 'err');
        const btn = $('#email-send-code');
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = '发送中…';
        }
        try {
          const r = await service.emailBindSendCode(email);
          $('#email-code-wrap')?.classList.remove('hide');
          const hint = $('#email-code-hint');
          if (r.demoCode) {
            // 未配 SMTP 时后端直接把验证码带回来，方便自测
            if (hint) hint.textContent = `当前未配置邮件服务，验证码直接填好了`;
            const c = $('#email-code');
            if (c) c.value = r.demoCode;
          } else if (hint) {
            hint.textContent = `验证码已发送到 ${email}，5 分钟内有效`;
          }
          ui.toast(r.demoCode ? '验证码已填入' : '验证码已发送，请查收邮件', 'ok');
        } catch (err) {
          ui.toast(err.message || '发送失败', 'err');
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = '重新发送';
          }
        }
      };

      $('#email-send-code')?.addEventListener('click', sendEmailCode);

      $('#email-bind')?.addEventListener('click', async () => {
        const email = ($('#email-input')?.value || '').trim().toLowerCase();
        const code = ($('#email-code')?.value || '').trim();
        if (!email) return ui.toast('请先填写邮箱地址', 'err');
        if (!code) return ui.toast('请输入验证码', 'err');
        const btn = $('#email-bind');
        if (btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.textContent = '绑定中…';
        }
        try {
          await service.emailBind({ email, code });
          ui.toast('邮箱绑定成功，之后会收到最新信息', 'ok');
          reloadProfile();
        } catch (err) {
          ui.toast(err.message || '绑定失败', 'err');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '确认绑定';
          }
        }
      });

      /*
       * 发送测试邮件：配好 SMTP 后确认通道是否真的通。
       * 未配 SMTP 时后端会返回 mode=demo（只写本地日志），
       * 这里必须把这个区别说清楚，不能让用户以为已经发出去了。
       */
      $('#email-test')?.addEventListener('click', async () => {
        const btn = $('#email-test');
        const out = $('#email-test-result');
        if (btn && btn.disabled) return;
        if (btn) {
          btn.disabled = true;
          btn.textContent = '发送中…';
        }
        if (out) out.textContent = '';
        try {
          const r = await service.adminMailTest({ to: '' });
          const d = r?.data || r || {};
          if (!out) {
            ui.toast(d.ok ? '测试邮件已处理' : '发送失败', d.ok ? 'ok' : 'err');
            return;
          }
          if (!d.ok) {
            out.innerHTML = `❌ 发送失败：${ui.esc(d.error || '未知原因')}`;
            out.style.color = '#c0392b';
          } else if (d.mode === 'demo') {
            out.innerHTML =
              '⚠️ 当前未配置邮件服务（SMTP），这封信只写进了服务器本地日志，<b>不会真的发出</b>。'
              + '配好 SMTP 后再点一次即可。';
            out.style.color = '#b45309';
          } else {
            out.innerHTML = `✅ 已通过 SMTP 发出，请查收 ${ui.esc(d.to || '')}（含垃圾箱）`;
            out.style.color = '#0e8f5f';
          }
        } catch (err) {
          if (out) {
            out.innerHTML = `❌ ${ui.esc(err.message || '发送失败')}`;
            out.style.color = '#c0392b';
          }
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = '发送测试邮件';
          }
        }
      });

      $('#email-change')?.addEventListener('click', () => {
        ctx.nav('#/profile?change=1', { replace: true });
      });

      $('#email-unbind')?.addEventListener('click', async () => {
        const ok = await ui.confirmDialog({
          title: '解除邮箱绑定？',
          message: '解除后不再接收邮件通知，但仍可用手机号 / 微信登录。',
          okText: '确认解除',
          cancelText: '取消',
        });
        if (!ok) return;
        try {
          await service.emailUnbind();
          ui.toast('已解除邮箱绑定', 'ok');
          reloadProfile();
        } catch (err) {
          ui.toast(err.message || '解除失败', 'err');
        }
      });

      /* ---------------- 微信绑定 ---------------- */
      const renderWechatBind = async () => {
        const box = $('#wx-bind-box');
        if (!box) return;
        let st = null;
        try {
          st = await service.wechatBindStatus();
        } catch {
          box.innerHTML = '<div class="tiny dim">绑定状态获取失败</div>';
          return;
        }

        if (st.bound) {
          box.innerHTML = `
            <div class="wx-bound">
              <div class="row between">
                <span class="row gap8"><span style="font-size:20px">✅</span><b>已绑定微信</b></span>
                <span class="badge ok">已绑定</span>
              </div>
              <div class="tiny dim mt8">
                ${st.nickname ? `微信昵称：${ui.esc(st.nickname)}<br>` : ''}
                标识：${ui.esc(st.openidMasked)}${st.boundAt ? `<br>绑定时间：${ui.esc(ui.fmtDate(st.boundAt, true))}` : ''}
              </div>
            </div>
            <div class="tiny dim mt8">现在分享项目时可以一键转发到微信好友和朋友圈。</div>
            <button class="btn btn-outline btn-block mt12" id="wx-unbind">解除绑定</button>
            ${st.canUnbind ? '' : '<div class="warn-note mt8">你的账号还没有手机号或密码，解绑后将无法登录，所以暂不支持解绑。</div>'}`;
          $('#wx-unbind')?.addEventListener('click', async () => {
            const ok = await ui.confirmDialog({ title: '解除微信绑定？', message: '解绑后需要重新绑定才能用微信转发与登录。', okText: '确认解绑' });
            if (!ok) return;
            try {
              await service.wechatUnbind();
              ui.toast('已解除绑定', 'ok');
              await ctx.refreshMe();
              renderWechatBind();
            } catch (err) {
              ui.toast(err.message, 'err');
            }
          });
          return;
        }

        const demoHint = st.demoAvailable
          ? '<div class="tiny dim mt8">当前未配置微信公众号，可用「模拟绑定」体验完整流程；配置后会自动走真实的微信授权。</div>'
          : '';
        box.innerHTML = `
          <div class="wx-unbound">
            <div class="small muted">绑定微信后，分享项目可一键转发到<b>微信好友</b>和<b>朋友圈</b>，重要消息也能通过微信提醒你。</div>
          </div>
          <button class="btn btn-primary btn-block mt12" id="wx-bind">绑定微信</button>
          ${st.demoAvailable ? '<button class="btn btn-outline btn-block mt8" id="wx-bind-demo">模拟绑定（体验用）</button>' : ''}
          ${demoHint}`;

        $('#wx-bind')?.addEventListener('click', async () => {
          if (!isWechatBrowser()) {
            // 不在微信里：提示用手机微信扫码或直接在微信中打开
            const ok = await ui.confirmDialog({
              title: '请在微信中打开',
              message: '绑定微信需要微信授权。可以先「复制链接」，然后在微信里打开本站完成绑定；或直接用「模拟绑定」体验。',
              okText: '复制链接',
              cancelText: '取消',
            });
            if (ok) {
              const copied = await ui.copyText(location.href.split('#')[0] + '#/profile');
              ui.toast(copied ? '链接已复制，请在微信中打开' : '复制失败', copied ? 'ok' : 'err');
            }
            return;
          }
          ui.showLoading('正在跳转微信授权…');
          try {
            const res = await service.wechatBindUrl('mp');
            ui.hideLoading();
            if (res.url) location.href = res.url;
            else ui.toast(res.hint || '暂时无法发起微信授权', 'err');
          } catch (err) {
            ui.hideLoading();
            ui.toast(err.message, 'err');
          }
        });

        $('#wx-bind-demo')?.addEventListener('click', async () => {
          try {
            await service.wechatBindDemo({ nickname: ctx.state.user?.nickname || '微信用户' });
            ui.toast('已模拟绑定微信', 'ok');
            await ctx.refreshMe();
            renderWechatBind();
          } catch (err) {
            ui.toast(err.message, 'err');
          }
        });
      };
      await renderWechatBind();

      const uploadAsset = async (file, field) => {
        if (!file) return;
        const fd = new FormData();
        fd.append(field, file, file.name);
        ui.showLoading('上传中…');
        try {
          const res = await service.uploadAssets(fd);
          ui.hideLoading();
          ui.toast('上传成功', 'ok');
          ctx.state.user = res.user;
          store.user = res.user;
          ctx.nav('#/profile');
        } catch (err) {
          ui.hideLoading();
          ui.toast(err.message, 'err');
        }
      };

      $('#btn-avatar').addEventListener('click', () => $('#file-avatar').click());
      $('#btn-logo').addEventListener('click', () => $('#file-logo').click());
      $('#btn-card').addEventListener('click', () => $('#file-card').click());
      $('#btn-deck').addEventListener('click', () => $('#file-deck').click());
      $('#file-avatar').addEventListener('change', (e) => uploadAsset(e.target.files[0], 'avatar'));
      $('#file-logo').addEventListener('change', (e) => uploadAsset(e.target.files[0], 'logo'));
      $('#file-card').addEventListener('change', (e) => uploadAsset(e.target.files[0], 'card'));
      $('#file-deck').addEventListener('change', (e) => uploadAsset(e.target.files[0], 'deck'));

      root.querySelector('#assets-list').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-del-asset]');
        if (!btn) return;
        try {
          await api.del(`/api/users/me/assets/${btn.dataset.delAsset}`);
          ui.toast('已移除', 'ok');
          ctx.nav('#/profile');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* ---------------- 兴趣：行业 / 地区 ---------------- */
      const selectedInds = new Set(u.industryIds || []);
      const selectedCities = new Set(u.cityIds || []);

      // 城市下拉：省级 + 市/区，value 用名称方便搜索
      const cityIndex = new Map();
      for (const p of cities) {
        cityIndex.set(`${p.name}（全省）`, p.id);
        for (const c of (p.cities || [])) {
          if (!cityIndex.has(c.name)) cityIndex.set(c.name, c.id);
        }
      }
      const cityNameOf = (id) => {
        for (const [name, cid] of cityIndex) if (cid === id) return name.replace('（全省）', '');
        return id;
      };

      const renderIndChips = () => {
        const box = $('#pf-ind-chips');
        if (!box) return;
        box.innerHTML = industries
          .map((i) => `<button type="button" class="chip ${selectedInds.has(i.id) ? 'active' : ''}" data-ind="${ui.esc(i.id)}">${i.icon || ''}${ui.esc(i.name)}</button>`)
          .join('');
      };
      const renderCityChips = () => {
        const box = $('#pf-city-chips');
        if (!box) return;
        if (!selectedCities.size) {
          box.innerHTML = '<span class="tiny dim">未选择（不限地区）</span>';
          return;
        }
        box.innerHTML = [...selectedCities]
          .map((id) => `<button type="button" class="chip active" data-city="${ui.esc(id)}">${ui.esc(cityNameOf(id))} ✕</button>`)
          .join('');
      };

      renderIndChips();
      renderCityChips();

      // 下拉选项
      const dl = $('#pf-city-options');
      if (dl) {
        dl.innerHTML = [...cityIndex.keys()].map((n) => `<option value="${ui.esc(n)}">`).join('');
      }

      $('#pf-ind-chips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ind]');
        if (!btn) return;
        const id = btn.dataset.ind;
        if (selectedInds.has(id)) selectedInds.delete(id);
        else selectedInds.add(id);
        renderIndChips();
      });

      $('#pf-city-chips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-city]');
        if (!btn) return;
        selectedCities.delete(btn.dataset.city);
        renderCityChips();
      });

      const addCity = () => {
        const inp = $('#pf-city-add');
        if (!inp) return;
        const raw = (inp.value || '').trim();
        if (!raw) return;
        // 支持「杭州」和「浙江省（全省）」两种写法
        let id = cityIndex.get(raw);
        if (!id) {
          for (const [name, cid] of cityIndex) {
            if (name.includes(raw) || raw.includes(name.replace('（全省）', ''))) { id = cid; break; }
          }
        }
        if (!id) {
          ui.toast('没找到这个城市，试试输入「杭州」或「浙江省」', 'err');
          return;
        }
        selectedCities.add(id);
        inp.value = '';
        renderCityChips();
      };
      $('#pf-city-add-btn')?.addEventListener('click', addCity);
      $('#pf-city-add')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); addCity(); }
      });

      $('#pf-save').addEventListener('click', async () => {
        const settings = {};
        root.querySelectorAll('[data-setting]').forEach((el) => {
          settings[el.dataset.setting] = el.checked;
        });
        const payload = {
          nickname: $('#pf-nickname').value.trim(),
          realName: $('#pf-realName').value.trim(),
          company: $('#pf-company').value.trim(),
          profession: $('#pf-profession').value.trim(),
          industry: $('#pf-industry').value,
          city: $('#pf-city').value.trim(),
          bio: $('#pf-bio').value.trim(),
          phone: $('#pf-phone').value.trim(),
          wechatId: $('#pf-wechatId').value.trim(),
          email: $('#pf-email').value.trim(),
          website: $('#pf-website').value.trim(),
          industryIds: [...selectedInds],
          cityIds: [...selectedCities],
          settings,
        };
        try {
          const res = await service.updateProfile(payload);
          ctx.state.user = res.user;
          store.user = res.user;
          ui.toast('已保存', 'ok');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 企业资质认证                                                        */
/* ================================================================== */
export async function renderQualification(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/qualification');
    return { title: '企业资质认证', content: '<div class="page"></div>' };
  }
  const res = await service.myQualification();
  const q = res.qualification || {};
  const types = ctx.state.taxonomy?.qualificationTypes || [];

  const statusHtml = res.isVerified
    ? '<span class="badge ok">已认证</span>'
    : q.status === 'pending'
      ? '<span class="badge warn">审核中</span>'
      : q.status === 'rejected'
        ? '<span class="badge danger">未通过</span>'
        : '<span class="badge gray">未提交</span>';

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="row between mb8"><div class="strong">🛡️ 认证状态</div>${statusHtml}</div>
      ${q.reviewerNote ? `<div class="small" style="color:var(--danger)">审核意见：${ui.esc(q.reviewerNote)}</div>` : ''}
      <div class="small muted mt8">完成企业资质认证后，你的主页与企业信息会展示认证标识，项目对接成功率显著提升。</div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb12">企业与资质信息</div>
      <div class="field"><label>企业名称</label><input class="input" id="qf-company" value="${ui.esc(q.companyName || ctx.state.user?.company || '')}"></div>
      <div class="field"><label>统一社会信用代码</label><input class="input" id="qf-credit" value="${ui.esc(q.creditCode || '')}"></div>
      <div class="field"><label>法定代表人</label><input class="input" id="qf-legal" value="${ui.esc(q.legalPerson || '')}"></div>
      <div class="field"><label>联系人</label><input class="input" id="qf-contact" value="${ui.esc(q.contact || ctx.state.user?.nickname || '')}"></div>
      <div class="field"><label>联系电话</label><input class="input" id="qf-phone" value="${ui.esc(q.contactPhone || ctx.state.user?.phone || '')}"></div>
      <div class="field">
        <label>资质类型（可多选）</label>
        <div class="chips" id="qf-types">
          ${types.map((t) => `<a class="chip ${(q.types || []).includes(t.id) ? 'active' : ''}" data-type="${ui.esc(t.id)}">${ui.esc(t.name)}</a>`).join('')}
        </div>
      </div>
      <div class="field">
        <label>资质文件</label>
        <button class="btn btn-sm btn-outline" id="qf-pick">📎 上传营业执照 / 执业许可证 / 资质证书（可多选）</button>
        <input type="file" id="qf-files" multiple accept="image/*,.pdf,.doc,.docx" style="display:none">
        <div id="qf-file-list" class="row wrap gap8 mt8">
          ${(q.files || []).map((f) => fileCardHtml(f)).join('')}
        </div>
      </div>
      <div class="field"><label>补充说明</label><textarea class="textarea" id="qf-note" style="min-height:80px">${ui.esc(q.note || '')}</textarea></div>
      <button class="btn btn-primary btn-block" id="qf-submit">提交认证</button>
      <div class="tiny dim mt8">资质文件仅用于平台审核，不会公开展示。审核通常在 1 个工作日内完成。</div>
    </div>
  </div>`;

  return {
    title: '企业资质认证',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      const $ = (s) => root.querySelector(s);
      let picked = [];

      $('#qf-types').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-type]');
        if (chip) chip.classList.toggle('active');
      });

      $('#qf-pick').addEventListener('click', () => $('#qf-files').click());
      $('#qf-files').addEventListener('change', (e) => {
        picked = [...picked, ...e.target.files];
        $('#qf-file-list').insertAdjacentHTML('beforeend', picked.slice(-e.target.files.length).map((f) => `<span class="chip">${ui.esc(f.name)}</span>`).join(''));
      });

      $('#qf-submit').addEventListener('click', async () => {
        const types = [...root.querySelectorAll('#qf-types .chip.active')].map((el) => el.dataset.type);
        const fd = new FormData();
        fd.append('companyName', $('#qf-company').value.trim());
        fd.append('creditCode', $('#qf-credit').value.trim());
        fd.append('legalPerson', $('#qf-legal').value.trim());
        fd.append('contact', $('#qf-contact').value.trim());
        fd.append('contactPhone', $('#qf-phone').value.trim());
        fd.append('note', $('#qf-note').value.trim());
        fd.append('types', JSON.stringify(types));
        for (const f of picked) fd.append('qualification', f, f.name);
        ui.showLoading('提交中…');
        try {
          await service.submitMyQualification(fd);
          ui.hideLoading();
          ui.toast('已提交，等待审核', 'ok');
          ctx.nav('#/qualification');
        } catch (err) {
          ui.hideLoading();
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 通讯录                                                              */
/* ================================================================== */
export async function renderContacts(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/contacts');
    return { title: '通讯录', content: '<div class="page"></div>' };
  }
  const res = await service.contacts({});
  const supportPicker = Boolean(navigator.contacts && navigator.contacts.select);

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="strong mb8">📇 导入通讯录</div>
      <div class="tiny dim mb12">导入后可一键邀请好友注册，对方注册后会自动与你建立联系。</div>
      <div class="row gap8" style="flex-wrap:wrap">
        ${supportPicker ? '<button class="btn btn-primary btn-sm" id="ct-phone">📱 导入手机通讯录</button>' : ''}
        <button class="btn btn-sm ${supportPicker ? '' : 'btn-primary'}" id="ct-paste">📋 粘贴导入（微信/手机）</button>
        <button class="btn btn-sm" id="ct-vcf">📄 上传 vCard / CSV</button>
        <input type="file" id="ct-file" accept=".vcf,.csv,.txt" style="display:none">
      </div>
      <div class="tiny dim mt8">说明：微信不允许第三方直接读取你的通讯录。可用「微信 → 通讯录 → 复制联系人信息」后粘贴导入，或分享邀请链接让好友自行注册。</div>
    </div>

    <div class="card card-pad mt12">
      <div class="row between mb8">
        <div class="strong">联系人（${res.total}）</div>
        <span class="tiny dim">已注册 ${res.registered} 人</span>
      </div>
      <button class="btn btn-sm btn-block mb12" id="ct-new" type="button">➕ 新建联系人</button>
      <input class="input mb12" id="ct-search" placeholder="搜索姓名 / 电话 / 微信 / 公司">
      <div id="ct-list">
        ${(res.items || []).length
          ? res.items.map((c) => `<div class="item" data-contact="${ui.esc(c.id)}">
              <div class="avatar">${ui.esc(ui.initials(c.name || c.nickname))}</div>
              <div class="item-body">
                <div class="item-title">${ui.esc(c.name || c.nickname || '未命名')}${
                  c.nickname && c.nickname !== c.name ? ` <span class="tiny dim">（${ui.esc(c.nickname)}）</span>` : ''
                } ${c.isRegistered ? '<span class="badge ok">已注册</span>' : ''} ${c.invited ? '<span class="badge gray">已邀请</span>' : ''}</div>
                <div class="item-sub">${ui.esc([c.phone, c.wechat, c.company, c.city].filter(Boolean).join(' · '))}</div>
                <div class="item-meta">来源：${
                  { wechat: '微信', phone: '手机', manual: '手动新建', listing: '发布收录', contacts: '通讯录' }[c.source] || '其他'
                } · ${ui.esc(ui.fmtRelative(c.createdAt))}</div>
              </div>
              <div class="row gap6">
                <button class="btn btn-sm ${c.isRegistered ? '' : 'btn-primary'}" data-invite="${ui.esc(c.id)}">${c.isRegistered ? '发消息' : '邀请'}</button>
              </div>
            </div>`).join('')
          : ui.emptyState('📇', '通讯录还是空的，先导入一批联系人吧')}
      </div>
    </div>
  </div>`;

  return {
    title: '通讯录',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'contacts',
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      /* ---------------- 新建联系人（姓名必填） ---------------- */
      $('#ct-new')?.addEventListener('click', () => {
        const mask = document.createElement('div');
        mask.className = 'cbook-mask';
        mask.innerHTML = `<div class="cbook-sheet cbook-form">
          <div class="cbook-head">
            <div class="strong">➕ 新建联系人</div>
            <button class="cbook-x" type="button" aria-label="关闭">✕</button>
          </div>
          <div class="cbook-fields">
            <label class="cbook-label">姓名 / 网名 <span class="cbook-req">*必填</span></label>
            <input class="input" id="nc-name" maxlength="60" placeholder="如：张工 / Lucas / John Smith / 老张">
            <div class="tiny dim" style="margin:-2px 0 4px">中文、英文、网名、缩写都行，不要求真名</div>
            <label class="cbook-label">别名 <span class="tiny dim">（选填，公司内怎么称呼）</span></label>
            <input class="input" id="nc-nickname" maxlength="60" placeholder="如：老张 / Lucas">
            <label class="cbook-label">微信账号 <span class="tiny dim">（选填）</span></label>
            <input class="input" id="nc-wechat" maxlength="60" placeholder="如：zhanggong888">
            <label class="cbook-label">联系电话 <span class="tiny dim">（选填）</span></label>
            <input class="input" id="nc-phone" maxlength="30" inputmode="tel" placeholder="如：13800001234">
            <label class="cbook-label">公司名字 <span class="tiny dim">（选填）</span></label>
            <input class="input" id="nc-company" maxlength="100" placeholder="如：山东鲁能新能源工程有限公司">
            <label class="cbook-label">城市 <span class="tiny dim">（选填）</span></label>
            <input class="input" id="nc-city" maxlength="40" placeholder="如：东营">
            <label class="cbook-label">备注 <span class="tiny dim">（选填）</span></label>
            <input class="input" id="nc-note" maxlength="200" placeholder="如：光伏 EPC 方向">
          </div>
          <button class="btn btn-primary btn-block mt12" id="nc-save" type="button">保存联系人</button>
        </div>`;
        document.body.appendChild(mask);

        const close = () => mask.remove();
        mask.querySelector('.cbook-x').addEventListener('click', close);
        mask.addEventListener('click', (e) => {
          if (e.target === mask) close();
        });
        mask.querySelector('#nc-name').focus();

        const save = async () => {
          const name = (mask.querySelector('#nc-name').value || '').trim();
          if (!name) return ui.toast('请填写姓名或网名（中英文都可以）', 'err');
          const body = {
            name,
            nickname: (mask.querySelector('#nc-nickname').value || '').trim(),
            wechat: (mask.querySelector('#nc-wechat').value || '').trim(),
            phone: (mask.querySelector('#nc-phone').value || '').trim(),
            company: (mask.querySelector('#nc-company').value || '').trim(),
            city: (mask.querySelector('#nc-city').value || '').trim(),
            note: (mask.querySelector('#nc-note').value || '').trim(),
          };
          const btn = mask.querySelector('#nc-save');
          btn.disabled = true;
          btn.textContent = '保存中…';
          try {
            await service.createContact(body);
            ui.toast('联系人已保存', 'ok');
            close();
            ctx.nav(`#/contacts?t=${Date.now()}`);
          } catch (err) {
            ui.toast(err.message || '保存失败', 'err');
            btn.disabled = false;
            btn.textContent = '保存联系人';
          }
        };
        mask.querySelector('#nc-save').addEventListener('click', save);
        mask.querySelectorAll('input').forEach((el) => {
          el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') save();
          });
        });
      });

      const parsePasted = (text) => {
        const rows = [];
        for (const line of String(text).split(/\r?\n/)) {
          const s = line.trim();
          if (!s) continue;
          const parts = s.split(/[,，\t;；|]+/).map((x) => x.trim());
          const phoneMatch = s.match(/(?:\+?86[-\s]?)?1[3-9]\d{9}/);
          const name = parts.find((p) => p && !/^\d[\d\s-]{6,}$/.test(p) && !/@/.test(p)) || '';
          rows.push({
            name: name.slice(0, 40),
            phone: phoneMatch ? phoneMatch[0].replace(/[^\d]/g, '') : (parts.find((p) => /^\d{6,}$/.test(p)) || ''),
            wechat: parts.find((p) => /^[A-Za-z][A-Za-z0-9_-]{5,19}$/.test(p)) || '',
            company: parts.length >= 4 ? parts[3] : '',
          });
        }
        return rows.filter((r) => r.name || r.phone || r.wechat);
      };

      $('#ct-phone')?.addEventListener('click', async () => {
        try {
          const picked = await navigator.contacts.select(['name', 'tel'], { multiple: true });
          const contacts = (picked || []).map((c) => ({
            name: (c.name || [])[0] || '',
            phone: ((c.tel || [])[0] || '').replace(/[^\d]/g, ''),
          })).filter((c) => c.name || c.phone);
          if (!contacts.length) return ui.toast('没有选择联系人', 'err');
          const r = await service.importContacts('phone', contacts);
          ui.toast(`已导入 ${r.imported} 位联系人`, 'ok');
          ctx.nav('#/contacts');
        } catch (err) {
          ui.toast(err.message || '导入失败', 'err');
        }
      });

      $('#ct-paste')?.addEventListener('click', async () => {
        const text = await ui.promptDialog({
          title: '粘贴导入通讯录',
          label: '每行一位联系人，格式：姓名/网名,电话,微信号,公司（后三项可省略）\\n中英文名都支持，如 Lucas,13800001111 或 张三,13900002222',
          placeholder: '张三,13800001111,zhangsan,某某公司\n李四,13900002222',
          multiline: true,
          okText: '导入',
        });
        if (!text) return;
        const contacts = parsePasted(text);
        if (!contacts.length) return ui.toast('没有解析出有效联系人', 'err');
        try {
          const r = await service.importContacts('wechat', contacts);
          ui.toast(`已导入 ${r.imported} 位联系人${r.matched?.length ? `，其中 ${r.matched.length} 位已是平台用户` : ''}`, 'ok');
          ctx.nav('#/contacts');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      $('#ct-vcf')?.addEventListener('click', () => $('#ct-file').click());
      $('#ct-file')?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const text = await file.text();
        let contacts = [];
        if (/BEGIN:VCARD/i.test(text)) {
          contacts = text.split(/END:VCARD/i).map((card) => {
            const name = (/FN[^:]*:(.+)/i.exec(card) || [])[1] || '';
            const tel = (/TEL[^:]*:(.+)/i.exec(card) || [])[1] || '';
            const org = (/ORG[^:]*:(.+)/i.exec(card) || [])[1] || '';
            return { name: name.trim(), phone: tel.replace(/[^\d]/g, ''), company: org.trim(), wechat: '' };
          }).filter((c) => c.name || c.phone);
        } else {
          contacts = parsePasted(text);
        }
        if (!contacts.length) return ui.toast('没有解析出有效联系人', 'err');
        try {
          const r = await service.importContacts('phone', contacts);
          ui.toast(`已导入 ${r.imported} 位联系人`, 'ok');
          ctx.nav('#/contacts');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      $('#ct-search')?.addEventListener('input', ui.debounce(async (e) => {
        const q = e.target.value.trim();
        const r = await service.contacts({ q }).catch(() => ({ items: [] }));
        $('#ct-list').innerHTML = (r.items || []).length
          ? r.items.map((c) => `<div class="item"><div class="avatar">${ui.esc(ui.initials(c.name))}</div>
              <div class="item-body"><div class="item-title">${ui.esc(c.name)} ${c.isRegistered ? '<span class="badge ok">已注册</span>' : ''}</div>
              <div class="item-sub">${ui.esc([c.phone, c.wechat, c.company].filter(Boolean).join(' · '))}</div></div></div>`).join('')
          : ui.emptyState('🔍', '没有找到匹配的联系人');
      }, 300));

      $('#ct-list').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-invite]');
        if (!btn) return;
        try {
          const r = await service.inviteContact(btn.dataset.invite, '我在小鱼来了发现了不错的项目机会，邀请你也来看看');
          if (r.registered) ui.toast('已发送站内邀请', 'ok');
          const copied = await ui.copyText(`我在「小鱼来了」发现了不错的项目机会，邀请你注册看看：${r.link}`);
          ui.toast(copied ? '邀请链接已复制，可粘贴到微信发送' : '邀请已生成', 'ok');
          ctx.nav('#/contacts');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 通知                                                                */
/* ================================================================== */
export async function renderNotifications(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/notifications');
    return { title: '消息通知', content: '<div class="page"></div>' };
  }
  const res = await service.notifications({ limit: 80 });
  const iconOf = (t) => ({
    follow_new: '⭐', comment: '💬', comment_reply: '↩️', ai_reply: '🤖', chat: '👥',
    meeting_invite: '📹', meeting_minutes: '📝', pipeline: '🔄', qualification: '🛡️',
    listing_published: '✅', listing_expiring: '⏰', contact_invite: '📇', system: '🔔',
  }[t] || '🔔');

  const html = `<div class="page">
    <div class="row between mb12">
      <span class="small muted">共 ${res.items.length} 条，未读 ${res.unread}</span>
      <button class="btn btn-sm" id="nt-read">全部标记已读</button>
    </div>
    <div class="card" style="overflow:hidden">
      ${(res.items || []).length
        ? res.items.map((n) => `<a class="item" href="${ui.esc(n.link || '#/home')}" style="opacity:${n.read ? '.62' : '1'}">
            <div class="avatar">${iconOf(n.type)}</div>
            <div class="item-body">
              <div class="item-title">${ui.esc(n.title)} ${!n.read ? '<span class="badge danger">未读</span>' : ''}</div>
              <div class="item-sub clamp2">${ui.esc(n.body || '')}</div>
              <div class="item-meta">${ui.esc(ui.fmtRelative(n.createdAt))} · ${ui.esc(n.typeName || '')}</div>
            </div>
          </a>`).join('')
        : ui.emptyState('🔔', '还没有收到消息')}
    </div>
  </div>`;

  return {
    title: '消息通知',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      root.querySelector('#nt-read').addEventListener('click', async () => {
        try {
          await service.readNotifications([]);
          ctx.state.unread = 0;
          ui.toast('已全部标记为已读', 'ok');
          ctx.nav('#/notifications');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ================================================================== */
/* 我的关注                                                            */
/* ================================================================== */
export async function renderFollows(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/follows');
    return { title: '我的关注', content: '<div class="page"></div>' };
  }
  const res = await service.follows('');
  const groups = { listing: [], user: [], industry: [], city: [], company: [] };
  for (const f of res.items || []) (groups[f.targetType] = groups[f.targetType] || []).push(f);

  const section = (title, list, render) => (list.length
    ? `<div class="section-head mt16"><h2>${title}（${list.length}）</h2></div><div class="card" style="overflow:hidden">${list.map(render).join('')}</div>`
    : '');

  const html = `<div class="page">
    ${section('关注的信息', groups.listing, (f) => (f.target ? itemHtml(f.target) : ''))}
    ${section('关注的用户', groups.user, (f) => (f.target ? userCardHtml(f.target) : ''))}
    ${section('订阅的行业', groups.industry, (f) => `<div class="item"><div class="avatar">🏷️</div><div class="item-body"><div class="item-title">${ui.esc(f.meta?.name || f.targetId)}</div><div class="item-sub">该行业有新项目时会通知你</div></div></div>`)}
    ${section('订阅的城市', groups.city, (f) => `<div class="item"><div class="avatar">📍</div><div class="item-body"><div class="item-title">${ui.esc(f.meta?.name || f.targetId)}</div><div class="item-sub">该城市有新项目时会通知你</div></div></div>`)}
    ${!(res.items || []).length ? ui.emptyState('⭐', '还没有关注任何内容', '<a class="btn btn-primary mt16" href="#/home">去逛逛</a>') : ''}
  </div>`;

  return { title: '我的关注', content: html, showBack: true, noTab: false, activeTab: 'me' };
}

/* ================================================================== */
/* 管理后台                                                            */
/* ================================================================== */
export async function renderAdmin(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/admin');
    return { title: '管理后台', content: '<div class="page"></div>' };
  }
  if (!ctx.state.user?.isAdmin) {
    return { title: '管理后台', content: ui.emptyState('🔒', '需要管理员权限'), showBack: true };
  }
  const [overview, quals, listings] = await Promise.all([
    service.adminOverview(),
    service.adminQualifications('pending').catch(() => ({ items: [] })),
    service.adminListings({ status: 'all', pageSize: 20 }),
  ]);
  const s = overview.stats || {};

  const html = `<div class="page">
      <a class="card card-pad mb12" href="#/admin-providers" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">🤝</div>
        <div style="flex:1">
          <div class="strong">服务商审核</div>
          <div class="tiny dim">入驻申请审核与服务商名录管理</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/wechat-setup" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">💚</div>
        <div style="flex:1">
          <div class="strong">公众号接入</div>
          <div class="tiny dim">微信分享卡片、微信登录配置与自检</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-fuzeyuan" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">🕊️</div>
        <div style="flex:1">
          <div class="strong">福泽园购买 / 预约线索</div>
          <div class="tiny dim">购买登记（姓名 / 电话 / 身份证）与预约看墓地</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-tajian-partners" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">🤝</div>
        <div style="flex:1">
          <div class="strong">塔建合伙人申请</div>
          <div class="tiny dim">合伙人计划 / 专题页提交的合作与报价需求</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-home" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">🧩</div>
        <div style="flex:1">
          <div class="strong">首页板块排序</div>
          <div class="tiny dim">上下移动横栏与板块，调整首页顺序</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-ads" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">📺</div>
        <div style="flex:1">
          <div class="strong">广告位管理</div>
          <div class="tiny dim">接入百度联盟 / 360 联盟 / Google AdSense 流量主广告，赚取广告分成</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/mp-article" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">📰</div>
        <div style="flex:1">
          <div class="strong">公众号文章</div>
          <div class="tiny dim">当天全部已发布信息自动成稿，复制即发</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-members" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">🎫</div>
        <div style="flex:1">
          <div class="strong">年度会员管理</div>
          <div class="tiny dim">标记年付订阅客户，解锁服务商拿货价</div>
        </div>
        <span class="dim">›</span>
      </a>
      <a class="card card-pad mb12" href="#/admin-invest" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">💰</div>
        <div style="flex:1">
          <div class="strong">投资管理</div>
          <div class="tiny dim">查看投资意向、核验打款凭证、签发股权证</div>
        </div>
        <span class="dim">›</span>
      </a>
    <div class="card card-pad">
      <div class="strong mb12">平台数据</div>
      <div class="stat-row">
        <div><div class="n">${s.users || 0}</div><div class="l">用户</div></div>
        <div><div class="n">${s.published || 0}</div><div class="l">在线信息</div></div>
        <div><div class="n">${s.comments || 0}</div><div class="l">留言</div></div>
        <div><div class="n">${s.online || 0}</div><div class="l">在线人数</div></div>
      </div>
      <div class="row gap8 mt12">
        <span class="badge">项目 ${s.byCategory?.project || 0}</span>
        <span class="badge">活动 ${s.byCategory?.event || 0}</span>
        <span class="badge">贸易 ${s.byCategory?.trade || 0}</span>
        <span class="badge warn">待审资质 ${s.pendingVerifications || 0}</span>
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">待审核企业资质（${(quals.items || []).length}）</div>
      ${(quals.items || []).length ? quals.items.map((q) => `<div style="border-bottom:1px solid var(--line);padding:10px 0">
        <div class="row between">
          <div>
            <div class="strong small">${ui.esc(q.qualification?.companyName || q.nickname)}</div>
            <div class="tiny dim">${ui.esc(q.nickname)} · ${ui.esc(q.phone || q.email || '')}</div>
            <div class="chips mt8">${(q.qualification?.types || []).map((t) => `<span class="chip soft">${ui.esc(t)}</span>`).join('')}</div>
          </div>
          <div class="row gap6">
            <button class="btn btn-sm btn-primary" data-qf="${ui.esc(q.userId)}" data-approve="1">通过</button>
            <button class="btn btn-sm" data-qf="${ui.esc(q.userId)}" data-approve="0">驳回</button>
          </div>
        </div>
      </div>`).join('') : '<div class="small muted">暂无待审核资质</div>'}
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">内容管理（最近 ${(listings.items || []).length} 条）</div>
      <div style="overflow-x:auto">
        <table class="table">
          <thead><tr><th>标题</th><th>板块</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${(listings.items || []).map((l) => `<tr>
              <td style="max-width:260px"><a href="#/detail/${ui.esc(l.id)}">${ui.esc(String(l.title).slice(0, 30))}</a></td>
              <td>${ui.esc(categoryName(l.category))}</td>
              <td>${ui.esc(l.status)}</td>
              <td>
                <button class="btn btn-sm" data-moderate="${ui.esc(l.id)}" data-action="offline">下架</button>
                <button class="btn btn-sm" data-moderate="${ui.esc(l.id)}" data-action="online">上架</button>
              </td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card card-pad mt12">
      <div class="strong mb8">运维操作</div>
      <div class="row gap8" style="flex-wrap:wrap">
        <button class="btn btn-sm" data-maint="expire">清理过期信息</button>
        <button class="btn btn-sm" data-maint="remind">发送到期提醒</button>
        <button class="btn btn-sm" data-maint="flush">立即落盘</button>
      </div>
      <div class="tiny dim mt8">数据集合：${Object.entries(overview.collections || {}).map(([k, v]) => `${k}(${v})`).join(' ')}</div>
    </div>
  </div>`;

  return {
    title: '管理后台',
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      root.addEventListener('click', async (e) => {
        const qf = e.target.closest('[data-qf]');
        const mod = e.target.closest('[data-moderate]');
        const maint = e.target.closest('[data-maint]');
        try {
          if (qf) {
            const approve = qf.dataset.approve === '1';
            const note = approve ? '' : (await ui.promptDialog({ title: '驳回原因', multiline: true })) || '';
            await service.adminReviewQualification(qf.dataset.qf, { approve, note });
            ui.toast(approve ? '已通过认证' : '已驳回', 'ok');
            ctx.nav('#/admin');
          } else if (mod) {
            await service.adminModerate(mod.dataset.moderate, mod.dataset.action, '');
            ui.toast('操作成功', 'ok');
            ctx.nav('#/admin');
          } else if (maint) {
            const r = await api.post('/api/admin/maintenance', { action: maint.dataset.maint });
            ui.toast(`完成：${JSON.stringify(r)}`, 'ok');
          }
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* AI 设置（管理端）                                                    */
/* ------------------------------------------------------------------ */

/**
 * 在线配置 AI 接口 —— 不用改 .env，也不用重启服务。
 * 默认就是 DeepSeek（OpenAI 兼容协议），填个 Key 即可。
 */

/* 能力配置卡：视觉 / 语音通用 */
function capCard(prefix, title, info, priceNote, defUrl, defModel, hintHtml) {
  const on = Boolean(info?.hasApiKey);
  return `<div class="card card-pad mt12">
    <div class="row between mb8">
      <div class="strong">${title}</div>
      <span class="badge ${on ? 'accent' : 'gray'}">${on ? '已配置' : '未配置'}</span>
    </div>
    <div class="step-hint mb12">
      ${ui.esc(priceNote)}
      <div class="tiny dim mt4">${hintHtml}</div>
    </div>

    <div class="field">
      <label>接口地址</label>
      <input class="input" id="${prefix}-baseurl" value="${ui.esc(info?.baseUrl || defUrl)}">
    </div>
    <div class="field">
      <label>模型</label>
      <input class="input" id="${prefix}-model" value="${ui.esc(info?.model || defModel)}">
    </div>
    <div class="field">
      <label>API Key ${on ? '<span class="tiny dim">（留空表示不修改）</span>' : ''}</label>
      <input class="input" id="${prefix}-key" type="password" autocomplete="off"
        placeholder="${on ? ui.esc(info?.apiKeyHint || '已保存') : '粘贴完整 key'}">
    </div>

    <div class="row gap8 mt12" style="flex-wrap:wrap">
      <button class="btn btn-outline" id="${prefix}-test" type="button">🔌 测试</button>
      <button class="btn btn-primary grow" id="${prefix}-save" type="button">保存</button>
    </div>
    <div id="${prefix}-result" class="mt12"></div>
  </div>`;
}

export async function renderAdminAi(ctx) {
  if (!isLoggedIn()) {
    ctx.nav('#/login?redirect=%23/admin-ai');
    return { title: 'AI 设置', content: '<div class="page"></div>' };
  }
  if (!ctx.state.user?.isAdmin) {
    return { title: 'AI 设置', content: ui.emptyState('🔒', '需要管理员权限'), showBack: true };
  }

  let info = null;
  let visInfo = null;
  let asrInfo = null;
  try {
    info = await service.adminAi();
    visInfo = await service.adminVision().catch(() => null);
    asrInfo = await service.adminAsr().catch(() => null);
  } catch (err) {
    return {
      title: 'AI 设置',
      showBack: true,
      content: `<div class="page"><div class="card card-pad center">
        <div style="font-size:40px">⚠️</div>
        <div class="strong mt12">读取设置失败</div>
        <div class="small muted mt8">${ui.esc(err.message)}</div>
      </div></div>`,
    };
  }

  const presets = info.presets || [];
  const on = Boolean(info.hasApiKey);

  const content = `<div class="page">
    <div class="card card-pad">
      <div class="row between mb8">
        <div class="strong">🤖 AI 汇总资料</div>
        <span class="badge ${on ? 'accent' : 'gray'}">${on ? '已接大模型' : '内置规则引擎'}</span>
      </div>
      <div class="step-hint mb12">
        填上 API Key 后，「AI 汇总资料 / 生成标题 / 项目解析」会改用大模型。
        <b>不填也能用</b>，走内置规则引擎，只是摘要与字段提取会粗一些。
        <br>配置保存在服务器本机，不会随发布包分发出去。
      </div>

      <!-- 一键免费模型：自动填地址+模型，用户只粘 Key -->
      <div class="ai-free-pick">
        <div class="ai-free-head">
          <span class="strong">🆓 一键配置免费模型</span>
          <span class="tiny dim">点一下自动填好地址和模型，你只粘 Key</span>
        </div>
        <div class="ai-free-chips" id="ai-free-chips">
          <button class="ai-free-chip" type="button" data-free="zhipu">
            <b>智谱 GLM-4-Flash</b><span>永久免费 · 中文最好</span>
          </button>
          <button class="ai-free-chip" type="button" data-free="gemini">
            <b>Gemini 2.5 Flash</b><span>Google 免费层</span>
          </button>
          <button class="ai-free-chip" type="button" data-free="groq">
            <b>Groq Llama-3.3</b><span>免费 · 速度极快</span>
          </button>
          <button class="ai-free-chip" type="button" data-free="bailian">
            <b>阿里百炼 Qwen-Flash</b><span>新用户 7000 万额度</span>
          </button>
          <button class="ai-free-chip" type="button" data-free="silicon">
            <b>硅基流动 小模型</b><span>9B 以下永久免费</span>
          </button>
        </div>
        <div class="tiny dim mt6" id="ai-free-hint">
          填的是下方「备用接口」，不会动你现有的主接口
        </div>
      </div>

      <div class="field">
        <label>服务商</label>
        <select class="select" id="ai-preset">
          ${presets.map((p) => `<option value="${ui.esc(p.id)}" data-url="${ui.esc(p.baseUrl)}" data-models="${ui.esc((p.models || []).join(','))}">${ui.esc(p.name)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label>接口地址（Base URL）</label>
        <input class="input" id="ai-baseurl" value="${ui.esc(info.baseUrl || '')}" placeholder="https://api.deepseek.com/v1">
        <div class="tiny dim mt4">要带 /v1，末尾不加斜杠。自建或代理服务填自己的地址。</div>
      </div>

      <div class="field">
        <label>模型</label>
        <input class="input" id="ai-model" value="${ui.esc(info.model || '')}" placeholder="deepseek-chat">
        <div class="tiny dim mt4">DeepSeek 常用：deepseek-chat（通用）、deepseek-reasoner（推理更强）。</div>
      </div>

      <div class="field">
        <label>API Key ${on ? '<span class="tiny dim">（留空表示不修改）</span>' : ''}</label>
        <input class="input" id="ai-key" type="password" autocomplete="off"
          placeholder="${on ? ui.esc(info.apiKeyHint || '已保存') : 'sk-…'}" value="">
        <div class="tiny dim mt4">
          ${on ? '已保存一个 Key，出于安全不回显。要更换直接填新的。' : '在服务商后台创建，形如 sk-xxxx。'}
        </div>
      </div>

      <!-- 备用接口：主接口欠费/限流时自动切 -->
      <div class="field">
        <label>备用接口 <span class="tiny dim">（选填，主接口失败时自动切过去）</span></label>
        <input class="input" id="ai-backup-baseurl" value="${ui.esc(info.backupBaseUrl || '')}"
          placeholder="留空不启用；例：https://open.bigmodel.cn/api/paas/v4">
        <input class="input mt6" id="ai-backup-model" value="${ui.esc(info.backupModel || '')}"
          placeholder="备用模型，例：glm-4-flash（智谱免费）">
        <input class="input mt6" id="ai-backup-key" type="password" autocomplete="off"
          placeholder="${info.hasBackupKey ? ui.esc(info.backupApiKeyHint || '已保存备用 Key') : '备用 Key（留空表示不用 key）'}">
        <div class="tiny dim mt4">
          免费推荐：<b>智谱 glm-4-flash</b>（注册即有免费额度）接口填
          <code>https://open.bigmodel.cn/api/paas/v4</code>；也可用 OpenRouter 的免费模型。
          不填这个也不至于停摆 —— 系统内置了一条免 key 通道兜底。
        </div>
      </div>

      <div class="row gap8 mt12" style="flex-wrap:wrap">
        <button class="btn btn-outline" id="ai-test" type="button">🔌 测试连接</button>
        <button class="btn btn-primary grow" id="ai-save" type="button">保存</button>
      </div>

      <div id="ai-result" class="mt12"></div>
    </div>

    ${capCard('vis', '👁️ 视觉理解（看画面）', visInfo, '推荐：直接用硅基流动的视觉模型（和语音共用一个 key）', 'https://api.siliconflow.cn/v1', 'Qwen/Qwen3-VL-8B-Instruct', '方案 A（推荐）：接口填 <code>https://api.siliconflow.cn/v1</code>，模型填 <code>Qwen/Qwen3-VL-8B-Instruct</code>，key 用下面语音那个硅基流动 key 即可，<b>一个 key 两件事</b>。<br>方案 B：用智谱，接口 <code>https://open.bigmodel.cn/api/paas/v4</code>，模型 <code>glm-4v-flash</code>，key 形如 <code>xxxxxxxx.yyyyyyyy</code>（中间有个点，要注意复制完整）')}

    ${capCard('asr', '🎧 语音转写（听声音）', asrInfo, '硅基流动 SenseVoice —— 注册送额度', 'https://api.siliconflow.cn/v1', 'FunAudioLLM/SenseVoiceSmall', '在 siliconflow.cn 注册 → 控制台 → API 密钥 → 新建，形如 <code>sk-xxxx</code>')}

    <div class="card card-pad mt12">
      <div class="strong mb8">当前状态</div>
      <div class="kv-table">
        <div class="kv"><span class="k">运行模式</span><span class="v">${on ? '大模型' : '内置规则引擎'}</span></div>
        <div class="kv"><span class="k">服务商</span><span class="v">${ui.esc(info.provider || '')}</span></div>
        <div class="kv"><span class="k">模型</span><span class="v">${ui.esc(info.model || '')}</span></div>
        <div class="kv"><span class="k">Key 来源</span><span class="v">${
          info.source === 'online' ? '页面配置' : info.source === 'env' ? '环境变量' : '未配置'
        }</span></div>
      </div>
      ${on ? '<button class="btn btn-sm btn-outline mt12" id="ai-clear" type="button">清除配置，回退内置引擎</button>' : ''}
    </div>

    <div class="card card-pad mt12">
      <div class="small muted">
        <div>· Key 只保存在这台服务器的 <code>data/</code> 目录，不进发布包，也不上传到任何第三方网盘</div>
        <div>· 「测试连接」只发一个极小的请求，几乎不产生费用</div>
        <div>· DeepSeek 参考价：约 1 元 / 百万 token，一份 50 页文档汇总约 0.03 元</div>
      </div>
    </div>
  </div>`;

  return {
    title: 'AI 设置',
    content,
    showBack: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      // 按当前地址回选服务商
      const preset = $('#ai-preset');
      if (preset && info.baseUrl) {
        const hit = [...preset.options].find((o) => o.dataset.url === info.baseUrl);
        if (hit) preset.value = hit.value;
      }
      preset?.addEventListener('change', () => {
        const opt = preset.selectedOptions[0];
        if (!opt) return;
        const url = opt.dataset.url || '';
        const models = (opt.dataset.models || '').split(',').filter(Boolean);
        if (url) $('#ai-baseurl').value = url;
        if (models.length) $('#ai-model').value = models[0];
      });

      /* ---------------- 一键配置免费模型（只填备用接口） ---------------- */
      const FREE_PRESETS = {
        zhipu: {
          base: 'https://open.bigmodel.cn/api/paas/v4',
          model: 'glm-4-flash',
          name: '智谱 GLM-4-Flash',
          register: 'https://bigmodel.cn',
          tip: '手机号注册 → 实名 → API Keys 新建 → 复制（注意中间的「.」）',
        },
        gemini: {
          base: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: 'gemini-2.5-flash',
          name: 'Gemini 2.5 Flash',
          register: 'https://aistudio.google.com/apikey',
          tip: 'Google 账号登录 → Create API key → 复制',
        },
        groq: {
          base: 'https://api.groq.com/openai/v1',
          model: 'llama-3.3-70b-versatile',
          name: 'Groq Llama-3.3',
          register: 'https://console.groq.com/keys',
          tip: '邮箱注册 → API Keys → Create → 复制',
        },
        bailian: {
          base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'qwen-flash',
          name: '阿里百炼 Qwen-Flash',
          register: 'https://bailian.console.aliyun.com',
          tip: '阿里云账号 → 开通百炼 → API-KEY 管理 → 创建',
        },
        silicon: {
          base: 'https://api.siliconflow.cn/v1',
          model: 'Qwen/Qwen2.5-7B-Instruct',
          name: '硅基流动 小模型',
          register: 'https://cloud.siliconflow.cn/account/ak',
          tip: '你已有账号 → 密钥管理 → 复制（小模型不扣余额）',
        },
      };

      $('#ai-free-chips')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-free]');
        if (!btn) return;
        const key = btn.getAttribute('data-free');
        const p = FREE_PRESETS[key];
        if (!p) return;
        const bUrl = $('#ai-backup-baseurl');
        const bModel = $('#ai-backup-model');
        const bKey = $('#ai-backup-key');
        if (!bUrl || !bModel) return;
        bUrl.value = p.base;
        bModel.value = p.model;
        // 高亮一下，让用户看到确实填进去了
        [bUrl, bModel].forEach((el) => {
          el.classList.add('ai-field-flash');
          setTimeout(() => el.classList.remove('ai-field-flash'), 1200);
        });
        const hint = $('#ai-free-hint');
        if (hint) {
          hint.innerHTML = `已填入 <b>${ui.esc(p.name)}</b> 的地址和模型 →
            现在去 <a href="${ui.esc(p.register)}" target="_blank" rel="noopener" style="color:#0b74ff">${ui.esc(
              p.register,
            )}</a> 注册拿 Key，粘到下面的「备用 Key」框里，点保存。<br><span class="dim">${ui.esc(p.tip)}</span>`;
        }
        bKey?.focus();
        bKey?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        ui.toast(`已填入 ${p.name}，请粘贴 Key`, 'ok');
      });

      const collect = () => {
        const body = {
          baseUrl: $('#ai-baseurl').value.trim(),
          model: $('#ai-model').value.trim(),
          apiKey: $('#ai-key').value.trim(),
        };
        const bUrl = $('#ai-backup-baseurl');
        if (bUrl) {
          body.backupBaseUrl = bUrl.value.trim();
          body.backupModel = $('#ai-backup-model')?.value.trim() || '';
          const bKey = $('#ai-backup-key')?.value.trim() || '';
          // 空字符串 = 不修改（和主 key 一样的约定）
          if (bKey) body.backupApiKey = bKey;
        }
        return body;
      };
      const showResult = (html) => { $('#ai-result').innerHTML = html; };

      $('#ai-test')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '测试中…';
        showResult('<div class="tiny dim">正在连接…</div>');
        try {
          const r = await service.testAdminAi(collect());
          showResult(r.ok
            ? `<div class="file-unlocked-tip">✅ 连接正常 · ${ui.esc(String(r.ms))}ms · 模型 ${ui.esc(r.model)}${r.reply ? ` · 回复「${ui.esc(r.reply)}」` : ''}</div>`
            : `<div class="warn-note">❌ ${ui.esc(r.error || '连接失败')}${r.detail ? `<div class="tiny dim mt4">${ui.esc(String(r.detail).slice(0, 200))}</div>` : ''}</div>`);
        } catch (err) {
          showResult(`<div class="warn-note">❌ ${ui.esc(err.message)}</div>`);
        } finally {
          btn.disabled = false;
          btn.textContent = '🔌 测试连接';
        }
      });

      $('#ai-save')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '保存中…';
        try {
          await service.saveAdminAi(collect());
          ui.toast('已保存，立即生效', 'ok');
          ctx.refresh ? ctx.refresh() : window.location.reload();
        } catch (err) {
          ui.toast(err.message, 'err');
          btn.disabled = false;
          btn.textContent = '保存';
        }
      });

      /* ---- 视觉 / 语音 通用保存 + 测试 ---- */
      const bindCap = (prefix, saveFn, testFn) => {
        const $b = (s) => root.querySelector(s);
        const result = root.querySelector(`#${prefix}-result`);
        const show = (html) => { if (result) result.innerHTML = html; };
        const collect = () => ({
          baseUrl: ($b(`#${prefix}-baseurl`)?.value || '').trim(),
          model: ($b(`#${prefix}-model`)?.value || '').trim(),
          apiKey: ($b(`#${prefix}-key`)?.value || '').trim(),
        });

        $b(`#${prefix}-test`)?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = '测试中…';
          show('<div class="tiny dim">正在连接…</div>');
          try {
            const r = await testFn(collect());
            show(r.ok
              ? `<div class="file-unlocked-tip">✅ ${ui.esc(r.message || '连接正常')}</div>`
              : `<div class="warn-note">❌ ${ui.esc(r.message || '连接失败')}</div>`);
          } catch (err) {
            show(`<div class="warn-note">❌ ${ui.esc(err.message)}</div>`);
          } finally {
            btn.disabled = false;
            btn.textContent = '🔌 测试';
          }
        });

        $b(`#${prefix}-save`)?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = '保存中…';
          try {
            await saveFn(collect());
            ui.toast('已保存，立即生效', 'ok');
            ctx.refresh ? ctx.refresh() : window.location.reload();
          } catch (err) {
            ui.toast(err.message, 'err');
            btn.disabled = false;
            btn.textContent = '保存';
          }
        });
      };
      bindCap('vis', (b) => service.saveAdminVision(b), (b) => service.testAdminVision(b));
      bindCap('asr', (b) => service.saveAdminAsr(b), (b) => service.testAdminAsr(b));

      $('#ai-clear')?.addEventListener('click', async (e) => {
        const ok = await ui.confirmDialog({ title: '清除 AI 配置', message: '清除后回到内置规则引擎，确定吗？' });
        if (!ok) return;
        e.currentTarget.disabled = true;
        try {
          await service.clearAdminAi();
          ui.toast('已清除', 'ok');
          ctx.refresh ? ctx.refresh() : window.location.reload();
        } catch (err) {
          ui.toast(err.message, 'err');
          e.currentTarget.disabled = false;
        }
      });
    },
  };
}
