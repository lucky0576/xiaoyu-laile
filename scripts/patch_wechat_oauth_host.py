# -*- coding: utf-8 -*-
"""
加 WECHAT_OAUTH_HOST 开关

微信「网页授权域名」是精确匹配的：
后台填 xiaoyulaile.online，就不能用 www.xiaoyulaile.online 调（反之亦然），
否则报 10003 redirect_uri域名与后台配置不一致。

两个域名都能访问，所以这里给一个环境变量，改一个值就能切换 OAuth 回调主机，
不用改代码。
"""
import io

# ---------- ① auth-users.js 的 qr/scan 用 OAuth 主机 ----------
p = 'src/routes/auth-users.js'
s = io.open(p, encoding='utf-8').read()

old = """    const redirect = `${baseUrl(req)}/api/wechat/callback`;
    const url = wechat.mpOAuthUrl(redirect, `qr:${ticket}`);"""

new = """    const redirect = `${oauthBase(req)}/api/wechat/callback`;
    const url = wechat.mpOAuthUrl(redirect, `qr:${ticket}`);"""

if old in s:
    s = s.replace(old, new, 1)
    print('  qr/scan 已改用 oauthBase()')

# 原 /api/auth/wechat/url 里的 redirect 也换掉
s = s.replace(
    "const redirect = String(req.query.redirect || `${baseUrl(req)}/api/wechat/callback`);",
    "const redirect = String(req.query.redirect || `${oauthBase(req)}/api/wechat/callback`);",
)

# ---------- ② 插入 oauthBase 辅助函数 ----------
if 'function oauthBase' not in s:
    anchor = "export default function registerAuthUserRoutes(app) {"
    assert anchor in s, 'register anchor not found'
    helper = '''/**
 * 微信 OAuth 回调用哪个主机。
 *
 * 微信「网页授权域名」是精确匹配的，www 和非 www 算两个域。
 * 用 WECHAT_OAUTH_HOST 覆盖，避免为了换个主机去改代码再部署。
 *   例：WECHAT_OAUTH_HOST=www.xiaoyulaile.online
 */
function oauthBase(req) {
  const forced = String(process.env.WECHAT_OAUTH_HOST || config.siteDomain || '').trim();
  if (forced) {
    return forced.startsWith('http') ? forced.replace(/\\/+$/, '') : `https://${forced.replace(/\\/+$/, '')}`;
  }
  return baseUrl(req);
}

'''
    s = s.replace(anchor, helper + anchor, 1)
    print('  已插入 oauthBase()')

# 确保 config 已导入
if "from '../config.js'" not in s and 'oauthBase' in s:
    import re
    ms = list(re.finditer(r'^import\s+[^\n]*?;\s*$', s, re.M))
    line = "import { config } from '../config.js';"
    if ms:
        s = s[:ms[-1].end()] + '\n' + line + s[ms[-1].end():]
    print('  已补 config import')

io.open(p, 'w', encoding='utf-8', newline='').write(s)
