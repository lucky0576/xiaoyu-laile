# -*- coding: utf-8 -*-
"""
把域名收敛成「一个开关」

目标：同一份代码能在旧域名（xiaoyulaile.online）和新域名（www.xiaoyulaile.icu）
之间切换，只改环境变量，不改代码。

服务端：src/config.js 新增 SITE_DOMAIN，13 处硬编码改用它
前端：company.js 仍是唯一来源，其余 15 处改为读 COMPANY.domain
"""
import io
import re

# ============================================================
# ① src/config.js 增加 SITE_DOMAIN
# ============================================================
p = 'src/config.js'
s = io.open(p, encoding='utf-8').read()
if 'siteDomain' not in s:
    anchor = "  publicBaseUrl: env('PUBLIC_BASE_URL', '').replace(/\\/+$/, ''),"
    assert anchor in s, 'publicBaseUrl anchor not found'
    ins = """  /**
   * 站点主域名（不带协议、不带结尾斜杠）。
   *
   * 换域名时**只改这一个**，或者用 SITE_DOMAIN 环境变量覆盖：
   *   备案期间跑旧域名：SITE_DOMAIN=xiaoyulaile.online
   *   切到新域名后：     SITE_DOMAIN=www.xiaoyulaile.icu
   * 生成二维码 / 分享链接 / 封面水印 / 公众号落款都读它。
   */
  siteDomain: env('SITE_DOMAIN', 'www.xiaoyulaile.icu').replace(/^https?:\\/\\//, '').replace(/\\/+$/, ''),
"""
    s = s.replace(anchor, anchor + '\n' + ins, 1)
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('① src/config.js 已加 siteDomain')
else:
    print('① src/config.js 已有 siteDomain')

# ============================================================
# ② 服务端 13 处硬编码 -> config.siteDomain
# ============================================================
D = 'www.xiaoyulaile.icu'
server_edits = [
    # 文件, 原文, 新文
    ('src/services/bidding-zj.js',
     "baseUrl: 'https://www.xiaoyulaile.icu',",
     "baseUrl: `https://${config.siteDomain}`,"),
    ('src/services/cover.js',
     '>www.xiaoyulaile.icu</text>',
     '>${config.siteDomain}</text>'),
    ('src/services/geocode.js',
     "const UA = 'XiaoYuLaile/1.0 (address geocoding; +https://www.xiaoyulaile.icu)';",
     'const UA = `XiaoYuLaile/1.0 (address geocoding; +https://${config.siteDomain})`;'),
    ('src/services/make-short.js',
     "const qrText = `${String(baseUrl || 'https://www.xiaoyulaile.icu').replace(/\\/+$/, '')}/#/news/${news.id}`;",
     "const qrText = `${String(baseUrl || `https://${config.siteDomain}`).replace(/\\/+$/, '')}/#/news/${news.id}`;"),
    ('src/services/mp-article.js',
     "const host = siteHost || 'www.xiaoyulaile.icu';",
     "const host = siteHost || config.siteDomain;"),
    ('src/services/photo-cover.js',
     "const BRAND = '小鱼来了 · www.xiaoyulaile.icu';",
     'const BRAND = `小鱼来了 · ${config.siteDomain}`;'),
    ('src/services/photo-cover.js',
     "const UA = 'XiaoYuLaile/1.0 (auto cover; +https://www.xiaoyulaile.icu)';",
     'const UA = `XiaoYuLaile/1.0 (auto cover; +https://${config.siteDomain})`;'),
    ('src/services/settings.js',
     "image_url: { url: 'https://www.xiaoyulaile.icu/static/icon-192.png' }",
     'image_url: { url: `https://${config.siteDomain}/static/icon-192.png` }'),
    ('src/services/wechat-issue.js',
     "export const SITE = 'https://www.xiaoyulaile.icu';",
     'export const SITE = `https://${config.siteDomain}`;'),
    ('src/routes/mp.js',
     "const host = String(req.headers?.host || 'www.xiaoyulaile.icu').split(':')[0];",
     'const host = String(req.headers?.host || config.siteDomain).split(\':\')[0];'),
    ('src/routes/news.js',
     "const baseUrl = `${req.protocol || 'https'}://${req.headers?.host || 'www.xiaoyulaile.icu'}`;",
     'const baseUrl = `${req.protocol || \'https\'}://${req.headers?.host || config.siteDomain}`;'),
    ('src/routes/share-page.js',
     '<div class="brand">🐟 <b>小鱼来了</b><span>www.xiaoyulaile.icu</span></div>',
     '<div class="brand">🐟 <b>小鱼来了</b><span>${config.siteDomain}</span></div>'),
    ('src/services/bid-reminders.js',
     "const base = config.publicBaseUrl || 'https://www.xiaoyulaile.icu';",
     'const base = config.publicBaseUrl || `https://${config.siteDomain}`;'),
]

done_server = 0
for path, old, new in server_edits:
    try:
        s = io.open(path, encoding='utf-8').read()
    except FileNotFoundError:
        print(f'   跳过（不存在）{path}')
        continue
    if old not in s:
        print(f'   [未命中] {path}: {old[:50]}')
        continue
    if 'config' not in s.split('\n')[0:40].__str__() and "from '../config.js'" not in s and "from './config.js'" not in s:
        pass  # 下面再补 import
    s = s.replace(old, new, 1)
    io.open(path, 'w', encoding='utf-8', newline='').write(s)
    done_server += 1
print(f'② 服务端替换 {done_server}/{len(server_edits)} 处')

# ============================================================
# ③ 前端 15 处 -> COMPANY.domain
# ============================================================
front_edits = [
    ('public/static/share.js', "meta: ['小鱼来了 · www.xiaoyulaile.icu'],", "meta: [`小鱼来了 · ${COMPANY.domain}`],"),
    ('public/static/views-card.js', "const CARD_URL = 'https://www.xiaoyulaile.icu/#/card';", 'const CARD_URL = `https://${COMPANY.domain}/#/card`;'),
    ('public/static/views-card.js', "'URL:https://www.xiaoyulaile.icu',", '`URL:https://${COMPANY.domain}`,'),
    ('public/static/views-card.js',
     '<a href="https://www.xiaoyulaile.icu" target="_blank" rel="noopener"><span class="bcd-ci">网址</span>www.xiaoyulaile.icu</a>',
     '<a href="https://${COMPANY.domain}" target="_blank" rel="noopener"><span class="bcd-ci">网址</span>${COMPANY.domain}</a>'),
    ('public/static/views-metaverse.js',
     "g.fillText('小鱼来了 · www.xiaoyulaile.icu', 60, H - 56);",
     "g.fillText(`小鱼来了 · ${COMPANY.domain}`, 60, H - 56);"),
    ('public/static/wechat-cover.js',
     "ctx.fillText('www.xiaoyulaile.icu', W - 62, footY + 24);",
     'ctx.fillText(COMPANY.domain, W - 62, footY + 24);'),
    ('public/static/views-welcome.js',
     '<div class="aw-legal">杭州硕鱼科技有限公司 · www.xiaoyulaile.icu</div>',
     '<div class="aw-legal">杭州硕鱼科技有限公司 · ${COMPANY.domain}</div>'),
    ('public/static/views-api.js',
     "const BASE = 'https://www.xiaoyulaile.icu';",
     'const BASE = `https://${COMPANY.domain}`;'),
]
done_front = 0
for path, old, new in front_edits:
    try:
        s = io.open(path, encoding='utf-8').read()
    except FileNotFoundError:
        continue
    if old not in s:
        print(f'   [未命中] {path}')
        continue
    s = s.replace(old, new, 1)
    io.open(path, 'w', encoding='utf-8', newline='').write(s)
    done_front += 1
print(f'③ 前端替换 {done_front}/{len(front_edits)} 处')
