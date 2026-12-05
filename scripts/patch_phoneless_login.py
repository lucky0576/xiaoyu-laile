# -*- coding: utf-8 -*-
"""
手机号免密登录改造：
1. 手机登录 tab 默认「验证码登录」（免密），可切「密码登录」
2. 手机号输入框加 autocomplete=tel + inputmode=numeric（手机上弹「使用本机号码」）
3. 验证码输入框加 autocomplete=one-time-code + WebOTP API（短信到了自动填）
4. 记住登录沿用，验证码登录也支持
"""
import io

p = 'public/static/views-account.js'
s = io.open(p, encoding='utf-8').read()

# ============ ① 手机登录面板：验证码 / 密码 双模式 ============
old_pane = """      <div id="pane-phone">
        <div class="field">
          <label>手机号</label>
          <input class="input" id="lg-phone" type="tel" placeholder="请输入手机号" value="">
        </div>
        <div class="field">
          <label>密码</label>
          <input class="input" id="lg-pw-phone" type="password" placeholder="请输入密码">
        </div>
        <label class="remember-row">
          <input type="checkbox" id="lg-remember" checked>
          <span>记住登录状态，下次直接进入</span>
        </label>
        <button class="btn btn-primary btn-block" id="lg-submit">登录</button>
        <div class="row between mt12">
          <a class="small" href="#/register">还没有账号？去注册</a>
        </div>
      </div>"""

new_pane = """      <div id="pane-phone">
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
                style="flex:0 0 auto;white-space:nowrap">获取验证码</button>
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

        <label class="remember-row">
          <input type="checkbox" id="lg-remember" checked>
          <span>记住登录状态，下次直接进入</span>
        </label>

        <button class="btn btn-primary btn-block" id="lg-submit">登录</button>
        <button class="btn btn-outline btn-block mt8 hide" id="lg-code-login">验证码登录</button>
        <div class="row between mt12">
          <a class="small" href="#/register">还没有账号？去注册</a>
        </div>
      </div>"""

assert old_pane in s, 'phone pane not found'
s = s.replace(old_pane, new_pane, 1)

# ============ ② 事件绑定：模式切换 + 发送验证码 + 验证码登录 ============
old_bind = """      root.querySelector('#lg-submit')?.addEventListener('click', async () => {
        const phone = root.querySelector('#lg-phone').value.trim();
        const password = root.querySelector('#lg-pw-phone').value;
        if (!phone || !password) return ui.toast('请填写手机号和密码', 'err');"""

new_bind = """      /* ---- 手机号登录：验证码 / 密码 双模式 ---- */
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
        if (!/^\\d{11}$/.test(phone)) return ui.toast('请先填 11 位手机号', 'err');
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
        if (!/^\\d{11}$/.test(phone)) return ui.toast('请填 11 位手机号', 'err');
        if (!/^\\d{4,6}$/.test(code)) return ui.toast('请填短信验证码', 'err');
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
        if (!phone || !password) return ui.toast('请填写手机号和密码', 'err');"""

assert old_bind in s, 'phone submit handler not found'
s = s.replace(old_bind, new_bind, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('手机号免密登录已改造')
