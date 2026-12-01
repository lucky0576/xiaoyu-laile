# -*- coding: utf-8 -*-
"""
1. Hero 标题改为「秀山丽水活力城 欢迎您」
2. Hero 背景换成官网图 hero-gov.jpg
3. 载体卡片加 9 县市区官方图
4. 加丽水影像位（应星楼）
"""
import io

# ================= ① seed.js：载体加配图 =================
p = 'data/seed.js'
s = io.open(p, encoding='utf-8').read()

COUNTY_IMG = {
    "id: 'c1'":  "/img/gov/county-liandou.jpg",
    "id: 'c2'":  "/img/gov/county-liandou.jpg",
    "id: 'c3'":  "/img/gov/county-jinyun.jpg",
    "id: 'c4'":  "/img/gov/county-qingtian.jpg",
    "id: 'c5'":  "/img/gov/county-longquan.jpg",
    "id: 'c6'":  "/img/gov/county-suichang.jpg",
    "id: 'c7'":  "/img/gov/county-songyang.jpg",
    "id: 'c8'":  "/img/gov/county-yunhe.jpg",
    "id: 'c9'":  "/img/gov/county-jingning.jpg",
    "id: 'c10'": "/img/gov/county-liandou.jpg",
}
for marker, img in COUNTY_IMG.items():
    old = "    " + marker + ","
    assert old in s, marker
    s = s.replace(old, old + f"\n    img: '{img}',", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('seed.js 载体已加配图')

# ================= ② index.html 副标题 =================
p = 'public/index.html'
s = io.open(p, encoding='utf-8').read()
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('index.html 无需改动')

# ================= ③ app.js：Hero 文案 + 载体卡配图 + 影像位 =================
p = 'public/app.js'
s = io.open(p, encoding='utf-8').read()

# --- Hero ---
old_hero = """  <section class="hero">
    <div class="hero-badge">🏔 浙江绿谷 · 瓯江之源 · 丽水</div>
    <h1>让目标企业<br><em>更快找到丽水</em></h1>
    <p><b>政策一查就懂</b> · <b>产业一眼看清</b> · <b>载体一站对接</b><br>
       ${esc(site.subtitle)}</p>
    <div class="hero-actions">
      <a class="hero-btn" href="#/policy">查政策</a>
      <a class="hero-btn ghost" href="#/ai">问问 AI</a>
    </div>
  </section>"""
new_hero = """  <section class="hero">
    <div class="hero-badge">🏔 浙江绿谷 · 瓯江之源</div>
    <h1>秀山丽水活力城<br><em>欢迎您</em></h1>
    <p><b>政策一查就懂</b> · <b>产业一眼看清</b> · <b>载体一站对接</b><br>
       1.73 万平方公里 · 9 个县（市、区）· 268.9 万人口</p>
    <div class="hero-actions">
      <a class="hero-btn" href="#/policy">查政策</a>
      <a class="hero-btn ghost" href="#/ai">问问 AI</a>
    </div>
    <span class="hero-src">图源：丽水市人民政府官网</span>
  </section>"""
assert old_hero in s, 'hero not found'
s = s.replace(old_hero, new_hero, 1)

# --- 载体卡加配图 ---
old_car = """function carCard(c) {
  return `
  <div class="item">
    <div class="item-h">
      <div>
        <div class="item-t">${esc(c.name)}</div>"""
new_car = """function carCard(c) {
  return `
  <div class="item car-item">
    ${c.img ? `<div class="car-media"><img src="${esc(c.img)}" alt="${esc(c.name)}" loading="lazy"></div>` : ''}
    <div class="car-body">
    <div class="item-h">
      <div>
        <div class="item-t">${esc(c.name)}</div>"""
assert old_car in s, 'carCard not found'
s = s.replace(old_car, new_car, 1)

old_car_end = """    <div class="item-d">空间：${esc(c.space)}</div>
    <div class="small dim mt8">${esc(c.note)}</div>
  </div>`;
}"""
new_car_end = """    <div class="item-d">空间：${esc(c.space)}</div>
    <div class="small dim mt8">${esc(c.note)}</div>
    </div>
  </div>`;
}"""
assert old_car_end in s, 'carCard end not found'
s = s.replace(old_car_end, new_car_end, 1)

# --- 首页：丽水影像位（应星楼） ---
old_band = """  <div class="city-band">
    <img src="/img/lishui-city.jpg" alt="丽水城市全景" loading="lazy">
    <span class="city-band-cap">瓯江穿城 · 群山环抱 · 浙江绿谷</span>
    <span class="city-band-src">图源：丽水市人民政府官网</span>
  </div>"""
new_band = """  <div class="city-band">
    <img src="/img/lishui-city.jpg" alt="丽水城市全景" loading="lazy">
    <span class="city-band-cap">瓯江穿城 · 群山环抱 · 浙江绿谷</span>
    <span class="city-band-src">图源：丽水市人民政府官网</span>
  </div>

  <div class="photo-duo">
    <figure class="photo-card">
      <img src="/img/photo-yingxinglou.jpg" alt="应星楼" loading="lazy">
      <figcaption>应星楼 · 处州地标</figcaption>
    </figure>
    <figure class="photo-card">
      <img src="/img/lishui-river.jpg" alt="瓯江" loading="lazy">
      <figcaption>瓯江 · 一江碧水穿城过</figcaption>
    </figure>
  </div>"""
assert old_band in s, 'city band not found'
s = s.replace(old_band, new_band, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('app.js 已更新')

# ================= ④ style.css =================
p = 'public/style.css'
s = io.open(p, encoding='utf-8').read()

# Hero 背景换图
s = s.replace("background-image: url('/img/hero-lishui.svg');",
              "background-image: url('/img/hero-gov.jpg');", 1)
s = s.replace("background-position: center right;",
              "background-position: center 62%;", 1)

extra = """

/* 图片出处标注 */
.hero-src {
  position: absolute;
  right: 16px;
  bottom: 14px;
  font-size: 10.5px;
  color: rgba(255, 255, 255, .55);
  text-shadow: 0 1px 6px rgba(0, 0, 0, .6);
  z-index: 1;
}

/* ==================================================================
   载体卡片配图
   ================================================================== */
.car-item {
  display: flex;
  gap: 0;
  padding: 0;
  overflow: hidden;
  align-items: stretch;
}
.car-media {
  width: 190px;
  flex-shrink: 0;
  overflow: hidden;
  background: #eef3f8;
}
.car-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform .35s;
}
.car-item:hover .car-media img { transform: scale(1.05); }
.car-body { padding: 18px 20px; flex: 1; min-width: 0; }

/* ==================================================================
   丽水影像（两图并排）
   ================================================================== */
.photo-duo {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin: 26px 0 30px;
}
.photo-card {
  position: relative;
  margin: 0;
  border-radius: 14px;
  overflow: hidden;
  height: 260px;
  background: #123;
  box-shadow: var(--shadow);
}
.photo-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform .4s;
}
.photo-card:hover img { transform: scale(1.04); }
.photo-card figcaption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 26px 18px 14px;
  background: linear-gradient(transparent, rgba(6, 22, 36, .78));
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: .5px;
}

@media (max-width: 860px) {
  .car-item { flex-direction: column; }
  .car-media { width: 100%; height: 130px; }
  .photo-duo { grid-template-columns: 1fr; gap: 10px; }
  .photo-card { height: 200px; }
}
@media (max-width: 520px) {
  .car-media { height: 110px; }
  .photo-card { height: 160px; }
  .hero-src { display: none; }
}
"""
s = s.rstrip() + extra
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('style.css 已更新')
