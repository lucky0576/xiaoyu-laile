# -*- coding: utf-8 -*-
"""
让前端域名也能跟随 SITE_DOMAIN

问题：company.js 是静态文件，读不到服务端 env，
所以 SITE_DOMAIN=xiaoyulaile.online 时前端仍显示 www.xiaoyulaile.icu。

做法：
1. /api/site 多返回一个 siteDomain
2. company.js 加 setSiteDomain()，允许运行时覆盖 COMPANY.domain
3. app.js 拿到 site 后立刻调用
4. views-api.js / views-card.js 的模块级常量改成惰性取值
   （原来在 import 时就固定了，等不到 site 加载）
"""
import io

# ---------- ① /api/site 返回 siteDomain ----------
p = 'src/routes/core.js'
s = io.open(p, encoding='utf-8').read()
old = "      baseUrl: baseUrl(req),"
assert old in s, 'api/site baseUrl not found'
s = s.replace(old, "      baseUrl: baseUrl(req),\n      siteDomain: config.siteDomain,", 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① /api/site 已加 siteDomain')

# ---------- ② company.js 加 setter ----------
p = 'public/static/company.js'
s = io.open(p, encoding='utf-8').read()
anchor = "export function companyLine() {"
assert anchor in s, 'companyLine not found'
setter = """/**
 * 运行时覆盖站点域名。
 *
 * company.js 是静态文件，读不到服务端 env；但服务端会把生效的
 * SITE_DOMAIN 从 /api/site 下发，app 启动时调这个方法同步过来。
 * 这样换域名只改服务端一个环境变量，前端自动跟随。
 */
export function setSiteDomain(domain) {
  const d = String(domain || '').trim().replace(/^https?:\\/\\//, '').replace(/\\/+$/, '');
  if (d) COMPANY.domain = d;
}

"""
s = s.replace(anchor, setter + anchor, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② company.js 已加 setSiteDomain')

# ---------- ③ app.js 拿到 site 后同步 ----------
p = 'public/static/app.js'
s = io.open(p, encoding='utf-8').read()
old = "    state.site = site;"
assert old in s, 'state.site assignment not found'
s = s.replace(old, "    state.site = site;\n    if (site?.siteDomain) setSiteDomain(site.siteDomain);", 1)
# 补 import
if 'setSiteDomain' not in s.split('\n')[0:80].__str__() or "from './company.js'" not in s:
    import re
    if "from './company.js'" not in s:
        ms = list(re.finditer(r'^import\s+[^\n]*?;\s*$', s, re.M))
        line = "import { setSiteDomain } from './company.js';"
        if ms:
            s = s[:ms[-1].end()] + '\n' + line + s[ms[-1].end():]
        else:
            s = line + '\n' + s
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('③ app.js 已接入 setSiteDomain')

# ---------- ④ views-api.js 惰性取值 ----------
p = 'public/static/views-api.js'
s = io.open(p, encoding='utf-8').read()
old = "const BASE = `https://${COMPANY.domain}`;"
assert old in s, 'views-api BASE not found'
s = s.replace(old, "/* 惰性取值：模块加载时 site 还没到，直接算会固化成默认域名 */\nconst baseUrl = () => `https://${COMPANY.domain}`;", 1)
# 把所有用到 BASE 的地方改成 baseUrl()
import re
s = re.sub(r'\$\{BASE\}', '${baseUrl()}', s)
s = re.sub(r'(?<![\w.])BASE(?![\w])', 'baseUrl()', s)
# 修掉可能被二次替换的 baseUrl()Url 之类
s = s.replace('baseUrl()Url', 'baseUrl')
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('④ views-api.js 已改为惰性')

# ---------- ⑤ views-card.js 惰性取值 ----------
p = 'public/static/views-card.js'
s = io.open(p, encoding='utf-8').read()
old = "const CARD_URL = `https://${COMPANY.domain}/#/card`;"
assert old in s, 'views-card CARD_URL not found'
s = s.replace(old, "/* 惰性取值，避免模块加载时把域名固化 */\nconst cardUrl = () => `https://${COMPANY.domain}/#/card`;", 1)
s = re.sub(r'(?<![\w.])CARD_URL(?![\w])', 'cardUrl()', s)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('⑤ views-card.js 已改为惰性')
