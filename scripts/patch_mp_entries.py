# -*- coding: utf-8 -*-
"""公众号文章：我的/管理员入口 + 样式"""
import io

p = 'public/static/views-account.js'
s = io.open(p, encoding='utf-8').read()

# ① 我的页：所有登录用户可见的入口（放在「我的收藏」之前）
old = """      <a class="item" href="#/favorites"><div class="avatar">⭐</div><div class="item-body"><div class="item-title">我的收藏</div><div class="item-sub">收藏的短视频</div></div><span class="dim">›</span></a>"""
new = """      <a class="item" href="#/mp-article"><div class="avatar">📰</div><div class="item-body"><div class="item-title">公众号文章</div><div class="item-sub">当天全部已发布信息自动成稿，一键复制去公众号</div></div><span class="dim">›</span></a>
      <a class="item" href="#/favorites"><div class="avatar">⭐</div><div class="item-body"><div class="item-title">我的收藏</div><div class="item-sub">收藏的短视频</div></div><span class="dim">›</span></a>"""
assert old in s, 'favorites entry not found'
s = s.replace(old, new, 1)

# ② 管理员后台：加入口卡片
old2 = """      <a class="card card-pad mb12" href="#/admin-members" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">"""
new2 = """      <a class="card card-pad mb12" href="#/mp-article" style="display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit">
        <div style="font-size:26px">📰</div>
        <div style="flex:1">
          <div class="strong">公众号文章</div>
          <div class="tiny dim">当天全部已发布信息自动成稿，复制即发</div>
        </div>
        <span class="dim">›</span>
      </a>
""" + old2
assert old2 in s, 'admin members card not found'
s = s.replace(old2, new2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 我的 + 管理员 入口已加')

# ③ 样式
p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()
if '.mp-preview' in s:
    print('② 样式已存在')
    raise SystemExit(0)

css = '''

/* ==================================================================
   公众号文章
   ================================================================== */
.mp-date {
  border: 1px solid #dbe2ea;
  border-radius: 9px;
  padding: 8px 10px;
  font-size: 13px;
  color: #1d1d1f;
  background: #fff;
}
.mp-block {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed #e8edf3;
}
.mp-label {
  font-size: 11px;
  font-weight: 700;
  color: #8a94a6;
  margin-bottom: 5px;
}
.mp-title {
  font-size: 16px;
  font-weight: 800;
  color: #1d1d1f;
  line-height: 1.55;
  margin-bottom: 8px;
}
.mp-digest {
  font-size: 12.5px;
  color: #475569;
  line-height: 1.75;
  margin-bottom: 8px;
}
.mp-preview {
  max-height: 620px;
  overflow: auto;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  padding: 14px;
  background: #fcfdff;
}
.mp-preview p { font-size: 13px; }
.btn-sm { padding: 5px 11px; font-size: 12px; }
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 样式已加')
