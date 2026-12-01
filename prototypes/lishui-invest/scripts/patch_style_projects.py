# -*- coding: utf-8 -*-
"""加导航项 + 招商项目/短剧/荣誉墙样式"""
import io

# ============ ① index.html 加导航 ============
p = 'public/index.html'
s = io.open(p, encoding='utf-8').read()
old_nav = """      <a href="#/policy" data-k="policy">政策库</a>
      <a href="#/carrier" data-k="carrier">载体资源</a>"""
new_nav = """      <a href="#/policy" data-k="policy">政策库</a>
      <a href="#/carrier" data-k="carrier">载体资源</a>
      <a href="#/projects" data-k="projects">招商项目</a>"""
assert old_nav in s
s = s.replace(old_nav, new_nav, 1)

s = s.replace("""<a href="#/policy">政策库</a> · <a href="#/industry">产业地图</a> · <a href="#/carrier">载体资源</a>""",
"""<a href="#/policy">政策库</a> · <a href="#/industry">产业地图</a> · <a href="#/projects">招商项目</a>""", 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('index.html 已加导航')

# ============ ② style.css 追加样式 ============
p = 'public/style.css'
s = io.open(p, encoding='utf-8').read()

add = """

/* ==================================================================
   招商项目
   ================================================================== */
.proj-list { display: flex; flex-direction: column; gap: 18px; }
.proj {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  box-shadow: var(--shadow);
}
.proj-media {
  position: relative;
  height: 160px;
  overflow: hidden;
  background: var(--pc, #2b3a67);
}
.proj-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.proj-badge {
  position: absolute;
  top: 14px;
  right: 14px;
  padding: 4px 12px;
  border-radius: 100px;
  background: rgba(255, 255, 255, .92);
  color: var(--pc, #2b3a67);
  font-size: 12px;
  font-weight: 700;
  backdrop-filter: blur(4px);
}
.proj-body { padding: 20px 22px 22px; }
.proj-t { font-size: 19px; font-weight: 800; color: var(--ink); letter-spacing: .3px; }
.proj-s { font-size: 13px; color: var(--pc, var(--green)); font-weight: 600; margin-top: 4px; }
.proj-d { font-size: 13.5px; color: var(--body); line-height: 1.8; margin: 14px 0 18px; }

.proj-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 18px;
  padding: 16px;
  background: var(--bg);
  border-radius: 12px;
}
.proj-col-t {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 9px;
  letter-spacing: .5px;
}
.proj-support { display: flex; flex-direction: column; gap: 6px; }
.proj-sup {
  display: flex;
  gap: 7px;
  align-items: flex-start;
  font-size: 12.5px;
  color: var(--body);
  line-height: 1.62;
}
.proj-sup span { color: var(--green); font-weight: 800; flex-shrink: 0; }

.proj-steps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}
.proj-step {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--body);
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 100px;
  padding: 5px 12px 5px 5px;
}
.proj-step b {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--pc, var(--blue));
  color: #fff;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

/* ==================================================================
   短剧展示墙
   ================================================================== */
.show-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
}
.show {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 13px;
  overflow: hidden;
  transition: all .18s;
  cursor: pointer;
}
.show:hover { transform: translateY(-2px); box-shadow: var(--shadow-h); }
.show-cover {
  position: relative;
  height: 118px;
  background: linear-gradient(135deg, var(--sc, #4a8377), color-mix(in srgb, var(--sc, #4a8377) 55%, #ffffff));
  display: flex;
  align-items: center;
  justify-content: center;
}
.show-play {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, .9);
  color: var(--sc, #4a8377);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  padding-left: 3px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, .16);
}
.show-tag {
  position: absolute;
  left: 10px;
  top: 10px;
  padding: 2px 9px;
  border-radius: 6px;
  background: rgba(255, 255, 255, .9);
  color: var(--sc, #4a8377);
  font-size: 10.5px;
  font-weight: 700;
}
.show-body { padding: 12px 14px 14px; }
.show-t { font-size: 14px; font-weight: 700; color: var(--ink); }
.show-meta { display: flex; align-items: center; gap: 8px; margin: 7px 0 6px; }
.show-note { font-size: 11.5px; color: var(--muted); line-height: 1.6; }

/* ==================================================================
   丽水名片（荣誉墙）
   ================================================================== */
.honor-wrap {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
}
.honor-group {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 18px 20px;
  position: relative;
  overflow: hidden;
}
.honor-group::after {
  content: '';
  position: absolute;
  right: -40px;
  top: -40px;
  width: 110px;
  height: 110px;
  border-radius: 50%;
  background: var(--hc, #6bb8a3);
  opacity: .07;
}
.honor-gt {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 800;
  color: var(--hc, var(--green));
  margin-bottom: 13px;
  letter-spacing: .5px;
}
.honor-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--hc, var(--green));
  flex-shrink: 0;
}
.honor-items { display: flex; flex-direction: column; gap: 10px; }
.honor-item b {
  display: block;
  font-size: 12.5px;
  color: var(--ink);
  line-height: 1.5;
}
.honor-item span { display: block; font-size: 11.5px; color: var(--muted); line-height: 1.6; margin-top: 2px; }

/* ==================================================================
   区块背景点缀（丽水元素）
   ================================================================== */
.sec-h {
  position: relative;
}
.hero + .stats { position: relative; }

/* 产业地图页背景 */
.page-bg-terrace {
  background-image: url('/img/bg-terrace.svg');
  background-repeat: no-repeat;
  background-position: top right;
  background-size: 620px auto;
}
.page-bg-celadon {
  background-image: url('/img/bg-celadon.svg');
  background-repeat: no-repeat;
  background-position: top right;
  background-size: 560px auto;
}

/* 响应式 */
@media (max-width: 860px) {
  .proj-cols { grid-template-columns: 1fr; gap: 14px; }
  .proj-media { height: 140px; }
  .show-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .honor-wrap { grid-template-columns: 1fr; }
}
@media (max-width: 520px) {
  .proj-body { padding: 16px; }
  .proj-t { font-size: 17px; }
  .show-grid { grid-template-columns: 1fr 1fr; gap: 10px; }
  .show-cover { height: 96px; }
  .page-bg-terrace, .page-bg-celadon { background-size: 340px auto; }
}
"""

if '招商项目\n   =====' not in s and '.proj-list' not in s:
    s = s.rstrip() + add
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('style.css 已追加样式')
else:
    print('style.css 已有样式，跳过')

print('done')
