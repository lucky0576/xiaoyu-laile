# -*- coding: utf-8 -*-
"""
暂时隐藏「产业元宇宙展厅」入口（页面本身保留，直接访问 #/metaverse 仍可用）

三处入口：
1. 首页主入口宫格「元宇宙展厅」
2. 首页横栏（metaverseBarHtml）
3. 欢迎页紧凑列表「产业元宇宙展厅」

做法：注释掉而不是删除，恢复时去掉注释即可。
首页顺序里即使还留着 metaverse，也会因为 SECTIONS 里没有它而被过滤掉。
"""
import io

# ============ ① views-home.js：宫格入口 + SECTIONS + DEFAULT_ORDER ============
p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

# 1) 宫格入口注释掉
old_grid = "    { t: '元宇宙展厅', d: '3D 看项目 · 强脑科技展位', art: '🌐', href: '#/metaverse', i: 7 },"
new_grid = "    /* 元宇宙展厅入口：2026-12-02 起暂时隐藏，需要恢复时取消下面这行注释即可\n    { t: '元宇宙展厅', d: '3D 看项目 · 强脑科技展位', art: '🌐', href: '#/metaverse', i: 7 },\n    */"
assert old_grid in s, 'grid entry not found'
s = s.replace(old_grid, new_grid, 1)

# 2) SECTIONS 里移除 metaverse（顺序表按 SECTIONS 过滤，移除即不渲染）
old_sec = "    metaverse: metaverseBarHtml,\n"
new_sec = "    /* metaverse: metaverseBarHtml, —— 2026-12-02 起暂时隐藏 */\n"
assert old_sec in s, 'SECTIONS metaverse not found'
s = s.replace(old_sec, new_sec, 1)

# 3) DEFAULT_ORDER 里去掉 metaverse
old_order = "'publish', 'grid', 'brainco', 'zhongjia', 'topic', 'tajian', 'events', 'metaverse', 'projects', 'bidding', 'ecom', 'opc',"
new_order = "'publish', 'grid', 'brainco', 'zhongjia', 'topic', 'tajian', 'events', 'projects', 'bidding', 'ecom', 'opc',"
assert old_order in s, 'DEFAULT_ORDER not found'
s = s.replace(old_order, new_order, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① views-home.js 三处已隐藏')

# ============ ② views-welcome.js：紧凑列表行 ============
p = 'public/static/views-welcome.js'
s = io.open(p, encoding='utf-8').read()

old_row = """    <!-- ③.6 产业元宇宙展厅 -->
    <a class="aw-row aw-rise aw-metaverse" style="--d:345ms" href="#/metaverse">
      <span class="aw-row-icon">🌐</span>
      <span class="aw-row-body">
        <span class="aw-row-title">产业元宇宙展厅</span>
        <span class="aw-row-sub">3D 看项目 · 数字人讲解 · 强脑科技展位</span>
      </span>
      <span class="aw-row-go">进入展厅 <span class="aw-chev">›</span></span>
    </a>
"""
new_row = """    <!-- ③.6 产业元宇宙展厅：2026-12-02 起暂时隐藏，恢复时把下面的注释去掉即可
    <a class="aw-row aw-rise aw-metaverse" style="--d:345ms" href="#/metaverse">
      <span class="aw-row-icon">🌐</span>
      <span class="aw-row-body">
        <span class="aw-row-title">产业元宇宙展厅</span>
        <span class="aw-row-sub">3D 看项目 · 数字人讲解 · 强脑科技展位</span>
      </span>
      <span class="aw-row-go">进入展厅 <span class="aw-chev">›</span></span>
    </a>
    -->
"""
assert old_row in s, 'welcome row not found'
s = s.replace(old_row, new_row, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② views-welcome.js 已隐藏')
