# -*- coding: utf-8 -*-
"""加扫码登录三个路由 + 回调里完成票据"""
import io, re

# ---------- ① auth-users.js：create / scan / poll ----------
p = 'src/routes/auth-users.js'
s = io.open(p, encoding='utf-8').read()

if '/api/auth/wechat/qr/create' in s:
    print('  路由已存在')
else:
    anchor = "  app.post('/api/auth/wechat/login', async (req, res) => {"
    assert anchor in s, 'login route anchor not found'

    routes = '''  /* ---------------------------------------------------------------- */
  /* 微信扫码登录（二维码中转，不需要开放平台）                          */
  /* ---------------------------------------------------------------- */

  /** PC 端：申请一张扫码票据，返回二维码内容 */
  app.post('/api/auth/wechat/qr/create', (req, res) => {
    if (!wechatConfigured()) {
      return fail(res, '还没配置公众号 AppID / AppSecret', 400, 'wechat_not_configured');
    }
    const { ticket, ttl } = wechat.issueLoginQrTicket();
    const scanUrl = `${baseUrl(req)}/api/auth/wechat/qr/scan?t=${ticket}`;
    return data(res, {
      ticket,
      ttl,
      scanUrl,
      qr: `${baseUrl(req)}/api/share/qrcode?text=${encodeURIComponent(scanUrl)}&size=360`,
    });
  });

  /** PC 端：轮询票据状态，拿到 token 即登录成功 */
  app.get('/api/auth/wechat/qr/poll', (req, res) => {
    const t = wechat.getLoginQrTicket(req.query.t);
    if (!t) return data(res, { state: 'invalid' });
    if (t.state === 'done' && t.token) {
      // 把 token 也写进 cookie，PC 刷新后仍是登录态
      setAuthCookie(res, t.token, rememberDays({ body: { remember: true } }));
    }
    return data(res, t);
  });

  /** 手机扫码后落到这里：转给公众号 OAuth，state 里带上票据 */
  app.get('/api/auth/wechat/qr/scan', (req, res) => {
    const ticket = String(req.query.t || '');
    if (!ticket) return res.redirect('/#/login?wechat=bad_qr');
    const t = wechat.getLoginQrTicket(ticket);
    if (!t || t.state === 'expired') {
      return res.redirect('/#/login?wechat=qr_expired');
    }
    const redirect = `${baseUrl(req)}/api/wechat/callback`;
    const url = wechat.mpOAuthUrl(redirect, `qr:${ticket}`);
    return res.redirect(url);
  });

'''
    s = s.replace(anchor, routes + anchor, 1)

    # 补 import：wechat / setAuthCookie 是否已引入
    if 'from \'../services/wechat.js\'' not in s and "from '../services/wechat.js'" not in s:
        pass  # 该文件已 import wechat（下面确认）
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('  已加 create / poll / scan 三个路由')

# ---------- ② core.js：回调里处理 qr: 前缀 ----------
p = 'src/routes/core.js'
s = io.open(p, encoding='utf-8').read()

old = """    const code = req.query.code;
    if (!code) return res.redirect('/#/login?wechat=missing_code');
    return res.redirect(`/#/login?wechat_code=${encodeURIComponent(code)}&state=${encodeURIComponent(req.query.state || '')}`);"""

new = """    const code = req.query.code;
    if (!code) return res.redirect('/#/login?wechat=missing_code');

    /*
     * 扫码登录：state 形如 qr:<ticket>
     * 手机扫码在微信里完成授权后回到这里，服务端直接完成登录并把 token 写进票据，
     * 手机端显示「登录成功，请回到电脑」，PC 端轮询到 token 就登录了。
     */
    const st = String(req.query.state || '');
    if (st.startsWith('qr:')) {
      const ticket = st.slice(3);
      return handleQrLoginCallback(req, res, code, ticket);
    }

    return res.redirect(`/#/login?wechat_code=${encodeURIComponent(code)}&state=${encodeURIComponent(st)}`);"""

assert old in s, 'callback block not found'
s = s.replace(old, new, 1)

# 在回调函数之前插入 handleQrLoginCallback
anchor2 = "  app.get('/api/wechat/callback', (req, res) => {"
assert anchor2 in s

helper = '''  /**
   * 扫码登录回跳处理：手机端在微信里授权完成后进来。
   * 找到/创建用户 → 发 token → 写进票据 → 给手机端一个结果页。
   */
  async function handleQrLoginCallback(req, res, code, ticket) {
    try {
      const info = await wechat.exchangeMpCode(code);
      const profile = await wechat.fetchWechatUser(info.accessToken, info.openid).catch(() => null);
      const openid = info.openid;
      const unionid = info.unionid || '';

      let user = findByWechat(openid, unionid);
      let created = false;
      if (!user) {
        user = createUser({
          nickname: (profile && profile.nickname) || '微信用户',
          avatar: (profile && profile.headimgurl) || '',
          wechatOpenId: openid,
          wechatUnionId: unionid,
        });
        created = true;
      }
      const token = signToken({ uid: user.id }, 30);
      const ok = wechat.completeLoginQrTicket(ticket, {
        token,
        userId: user.id,
        nickname: user.nickname || '',
      });
      if (!ok) {
        return res.type('html').send('<h3>二维码已过期</h3><p>请回到电脑刷新后重新扫码。</p>');
      }
      return res.type('html').send(`<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>登录成功</title></head>
<body style="font-family:-apple-system,sans-serif;text-align:center;padding:60px 20px;color:#1d1d1f">
<div style="font-size:52px">✅</div>
<h2 style="margin:16px 0 8px">登录成功</h2>
<p style="color:#64748b;font-size:15px">请回到电脑，页面会自动进入。</p>
<p style="color:#94a3b8;font-size:13px;margin-top:24px">${created ? '已为你创建账号' : '欢迎回来'}${user.nickname ? ' · ' + String(user.nickname).replace(/[<>&]/g, '') : ''}</p>
</body></html>`);
    } catch (e) {
      wechat.failLoginQrTicket(ticket, e.message);
      return res.type('html').send('<h3>登录失败</h3><p>' + String(e.message || '').replace(/[<>&]/g, '') + '</p>');
    }
  }

'''

s = s.replace(anchor2, helper + anchor2, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  回调已支持 qr: 前缀')
