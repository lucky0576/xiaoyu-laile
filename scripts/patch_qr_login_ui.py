# -*- coding: utf-8 -*-
"""前端：PC 上显示「微信扫码登录」，扫码 + 轮询"""
import io

p = 'public/static/views-account.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 微信面板加扫码区 ----------
old = """        ${wx.open ? `<button class="btn btn-block mt8" id="lg-wx-qr">PC 扫码登录</button>` : ''}
      </div>"""

new = """        ${wx.open ? `<button class="btn btn-block mt8" id="lg-wx-qr">PC 扫码登录</button>` : ''}
        ${
          wx.mp && !wx.open
            ? `<button class="btn btn-block mt8" id="lg-wx-scan">微信扫码登录（手机扫）</button>
               <div id="lg-wx-scan-box" class="hide mt12" style="text-align:center">
                 <img id="lg-wx-scan-img" alt="微信扫码登录" style="width:180px;height:180px;display:inline-block;border:1px solid #e5e9f0;border-radius:10px">
                 <div class="tiny dim mt8" id="lg-wx-scan-tip">请用手机微信扫一扫</div>
               </div>`
            : ''
        }
      </div>"""
assert old in s, 'wechat pane anchor not found'
s = s.replace(old, new, 1)

# ---------- ② 扫码 + 轮询逻辑 ----------
anchor = "      root.querySelector('#lg-wx-qr')?.addEventListener('click', async () => {"
assert anchor in s, 'qr button handler not found'

scan_logic = '''      /* 微信扫码登录（二维码中转，不需要开放平台） */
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

'''
s = s.replace(anchor, scan_logic + anchor, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加扫码登录 UI + 轮询')
