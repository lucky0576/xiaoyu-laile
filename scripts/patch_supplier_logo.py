# -*- coding: utf-8 -*-
"""
1. 首页宫格取消「大厂入库」入口
2. 供应商卡片：分类 emoji → 大厂 logo（文字 logo 徽标）
3. 数据模型加 logo 字段（文字或图片 URL）
"""
import io

# ============ ① 首页取消大厂入库 ============
p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

old = """    { t: '大厂入库', d: '供应商准入条件 · 材料 · 入口', art: '🏢', href: '#/suppliers', i: 13 },"""
new = """    /* 大厂入库入口取消 —— 直接走 #/suppliers，不再占宫格位
    { t: '大厂入库', d: '供应商准入条件 · 材料 · 入口', art: '🏢', href: '#/suppliers', i: 13 },
    */"""
assert old in s, 'grid entry not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 首页宫格已取消「大厂入库」')

# ============ ② 数据模型加 logo ============
p2 = 'src/routes/suppliers.js'
t = io.open(p2, encoding='utf-8').read()

# normalize 加 logo
old_norm = "    kind,\n    industry: str(body.industry, 60) || existing.industry || '',"
new_norm = "    kind,\n    industry: str(body.industry, 60) || existing.industry || '',\n    logo: str(body.logo, 300) || existing.logo || '',"
assert old_norm in t, 'normalize anchor not found'
t = t.replace(old_norm, new_norm, 1)

# publicItem 加 logo
old_pub = "    kind: x.kind || 'supplier',\n    kindName: KIND_NAME[x.kind || 'supplier'] || '供应商入库',\n    industry: x.industry,"
new_pub = "    kind: x.kind || 'supplier',\n    kindName: KIND_NAME[x.kind || 'supplier'] || '供应商入库',\n    logo: x.logo || '',\n    industry: x.industry,"
assert old_pub in t, 'publicItem anchor not found'
t = t.replace(old_pub, new_pub, 1)

# 录入说明加 logo 字段
old_doc = "    { k: 'shortName', req: false, d: '简称，列表页显示用，如「华为」' },"
new_doc = "    { k: 'shortName', req: false, d: '简称，列表页显示用，如「华为」' },\n    { k: 'logo', req: false, d: 'Logo 文字（如「中移」）或图片 URL（https://…）' },"
assert old_doc in t, 'doc field not found'
t = t.replace(old_doc, new_doc, 1)

io.open(p2, 'w', encoding='utf-8', newline='').write(t)
print('② 路由已加 logo 字段')

# ============ ③ 卡片：emoji → logo ============
p3 = 'public/static/views-suppliers.js'
v = io.open(p3, encoding='utf-8').read()

# 卡片顶部：分类 emoji 改成 logo
old_card = """          <div class="sp-card-top">
            <span class="sp-card-ico">${catIcon(x.category)}</span>
            <span class="sp-card-diff ${ui.esc(x.difficulty)}">${ui.esc(diffName(x.difficulty))}</span>
          </div>"""

new_card = """          <div class="sp-card-top">
            ${
              x.logo && /^https?:\/\//i.test(x.logo)
                ? `<img class="sp-card-logo" src="${ui.esc(x.logo)}" alt="${ui.esc(x.shortName || x.company)}" loading="lazy">`
                : `<div class="sp-card-logo sp-card-logo-text">${ui.esc(x.logo || (x.shortName || x.company).slice(0, 4))}</div>`
            }
            <span class="sp-card-diff ${ui.esc(x.difficulty)}">${ui.esc(diffName(x.difficulty))}</span>
          </div>"""

assert old_card in v, 'card top not found'
v = v.replace(old_card, new_card, 1)

# 详情页也加 logo
old_detail_top = """    <section class="spd-hero">
      <div class="spd-hero-badge">${ui.esc(cat.icon || '🏢')} ${ui.esc(cat.name || '其他')}</div>
      <h1 class="spd-hero-t">${ui.esc(x.company)}</h1>"""

new_detail_top = """    <section class="spd-hero">
      ${
        x.logo && /^https?:\/\//i.test(x.logo)
          ? `<img class="spd-hero-logo" src="${ui.esc(x.logo)}" alt="${ui.esc(x.company)}">`
          : x.logo
            ? `<div class="spd-hero-logo spd-hero-logo-text">${ui.esc(x.logo)}</div>`
            : ''
      }
      <div class="spd-hero-badge">${ui.esc(cat.icon || '🏢')} ${ui.esc(cat.name || '其他')}</div>
      <h1 class="spd-hero-t">${ui.esc(x.company)}</h1>"""

assert old_detail_top in v, 'detail top not found'
v = v.replace(old_detail_top, new_detail_top, 1)

io.open(p3, 'w', encoding='utf-8', newline='').write(v)
print('③ 卡片已改：emoji → logo')

# ============ ④ 管理端表单加 logo 字段 ============
p4 = 'public/static/views-admin-suppliers.js'
a = io.open(p4, encoding='utf-8').read()

old_form = """        <div class="spa-field"><label>简称（列表显示）</label>
          <input class="input" id="f-shortName" maxlength="40" placeholder="如 华为"></div>"""
new_form = """        <div class="spa-field"><label>简称（列表显示）</label>
          <input class="input" id="f-shortName" maxlength="40" placeholder="如 华为"></div>
        <div class="spa-field"><label>Logo（文字或图片 URL）</label>
          <input class="input" id="f-logo" maxlength="300" placeholder="如 中移 或 https://…/logo.png"></div>"""
assert old_form in a, 'form shortName not found'
a = a.replace(old_form, new_form, 1)

# 保存带上 logo
a = a.replace(
  "          shortName: pick('#f-shortName'),",
  "          shortName: pick('#f-shortName'),\n          logo: pick('#f-logo'),",
  1)

# 编辑回填
a = a.replace(
  "          set('#f-shortName', x.shortName);",
  "          set('#f-shortName', x.shortName);\n          set('#f-logo', x.logo || '');",
  1)

io.open(p4, 'w', encoding='utf-8', newline='').write(a)
print('④ 管理端表单已加 logo 字段')
