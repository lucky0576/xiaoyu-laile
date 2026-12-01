# -*- coding: utf-8 -*-
"""产业卡数据叠图 + 官网实景横图 + AI+机器人板块"""
import io

# ================= ① CSS =================
p = 'public/style.css'
s = io.open(p, encoding='utf-8').read()

# 替换产业卡样式：数据叠到图片上
start = s.index('/* ---------- 产业卡（一横栏两块 + 配图） ---------- */')
end = s.index('/* 链条 */')
new_ind = """/* ---------- 产业卡（一横栏两块，数据叠在图上） ---------- */
.ind-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.ind {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  cursor: pointer;
  transition: all .18s;
  display: flex;
  flex-direction: column;
  position: relative;
}
.ind:hover { box-shadow: var(--shadow-h); transform: translateY(-2px); border-color: #cddefa; }

/* 图片区：容纳配图 + 叠加的数据 */
.ind-media {
  position: relative;
  height: 236px;
  overflow: hidden;
  background: #eef3f8;
}
.ind-media > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform .35s;
}
.ind:hover .ind-media > img { transform: scale(1.045); }

/* 顶部图标角标 */
.ind-media-tag {
  position: absolute;
  left: 14px;
  top: 14px;
  font-size: 24px;
  line-height: 1;
  filter: drop-shadow(0 2px 8px rgba(0, 0, 0, .45));
}

/* 标题直接压在图上 */
.ind-head {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 92px;
  padding: 0 16px;
  background: linear-gradient(to top, rgba(3, 16, 28, .0), rgba(3, 16, 28, .0));
}
.ind-n {
  font-size: 19px;
  font-weight: 800;
  color: #fff;
  letter-spacing: .4px;
  text-shadow: 0 2px 12px rgba(0, 0, 0, .6);
  line-height: 1.3;
}
.ind-t {
  font-size: 12px;
  color: #b9f0d8;
  font-weight: 600;
  margin-top: 3px;
  text-shadow: 0 1px 8px rgba(0, 0, 0, .6);
}

/* 数据条：压在图片底部，半透明玻璃效果 */
.ind-stat-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  background: rgba(255, 255, 255, .16);
  backdrop-filter: blur(10px);
  border-top: 1px solid rgba(255, 255, 255, .22);
}
.ind-stat {
  padding: 9px 12px;
  background: rgba(6, 22, 36, .52);
}
.ind-stat b {
  display: block;
  font-size: 14.5px;
  font-weight: 800;
  color: #fff;
  line-height: 1.25;
  letter-spacing: .2px;
}
.ind-stat span {
  display: block;
  font-size: 10.5px;
  color: rgba(255, 255, 255, .74);
  margin-top: 2px;
  line-height: 1.4;
}
/* 动态数据用暖色区分 */
.ind-stat.hot b { color: #ffd98a; }

"""
s = s[:start] + new_ind + s[end:]

# 追加：官网实景横图 + AI+机器人板块
extra = """

/* ==================================================================
   丽水官网实景横图（全宽）
   ================================================================== */
.city-band {
  position: relative;
  margin: 26px 0 30px;
  border-radius: 16px;
  overflow: hidden;
  height: 190px;
  background: #123;
  box-shadow: var(--shadow);
}
.city-band img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 62%;
  display: block;
}
.city-band-cap {
  position: absolute;
  left: 20px;
  bottom: 16px;
  padding: 6px 14px;
  border-radius: 100px;
  background: rgba(6, 22, 36, .58);
  backdrop-filter: blur(8px);
  color: #eaf7f0;
  font-size: 12px;
  letter-spacing: .5px;
}
.city-band-src {
  position: absolute;
  right: 14px;
  bottom: 14px;
  font-size: 10.5px;
  color: rgba(255, 255, 255, .6);
  text-shadow: 0 1px 6px rgba(0, 0, 0, .6);
}

/* ==================================================================
   AI + 机器人板块
   ================================================================== */
.airobot {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  padding: 34px 36px;
  margin: 30px 0;
  color: #fff;
  background:
    radial-gradient(900px 300px at 88% 8%, rgba(107, 184, 163, .34), transparent 62%),
    linear-gradient(135deg, #0a2334 0%, #14374a 46%, #1b5a52 100%);
  box-shadow: 0 8px 30px rgba(9, 40, 60, .2);
}
.airobot::after {
  content: '';
  position: absolute;
  right: -70px;
  top: -70px;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .14);
}
.airobot::before {
  content: '';
  position: absolute;
  right: 20px;
  top: 20px;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .1);
}
.airobot-tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 14px;
  border-radius: 100px;
  background: rgba(255, 255, 255, .13);
  border: 1px solid rgba(255, 255, 255, .2);
  font-size: 12.5px;
  color: #b9f0d8;
  margin-bottom: 16px;
}
.airobot h2 {
  color: #fff;
  font-size: 25px;
  line-height: 1.42;
  margin-bottom: 14px;
  position: relative;
  z-index: 1;
  letter-spacing: .4px;
}
.airobot h2 em {
  font-style: normal;
  color: #ffd98a;
}
.airobot-p {
  font-size: 14px;
  line-height: 1.9;
  color: rgba(255, 255, 255, .88);
  max-width: 660px;
  margin-bottom: 22px;
  position: relative;
  z-index: 1;
}
.airobot-p b { color: #9fe8cf; }

.airobot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
  position: relative;
  z-index: 1;
}
.airobot-item {
  padding: 14px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, .08);
  border: 1px solid rgba(255, 255, 255, .13);
}
.airobot-item b {
  display: block;
  font-size: 13.5px;
  color: #fff;
  margin-bottom: 5px;
  font-weight: 700;
}
.airobot-item span {
  font-size: 11.5px;
  color: rgba(255, 255, 255, .72);
  line-height: 1.6;
}

@media (max-width: 860px) {
  .ind-media { height: 210px; }
  .ind-head { bottom: 86px; }
  .city-band { height: 150px; }
  .airobot { padding: 26px 22px; border-radius: 16px; }
  .airobot h2 { font-size: 20px; }
}
@media (max-width: 520px) {
  .ind-media { height: 196px; }
  .ind-n { font-size: 17px; }
  .ind-stat { padding: 7px 10px; }
  .ind-stat b { font-size: 13px; }
  .city-band { height: 128px; }
  .airobot { padding: 22px 18px; }
  .airobot h2 { font-size: 18px; }
  .airobot-grid { grid-template-columns: 1fr 1fr; gap: 9px; }
}
"""
s = s.rstrip() + extra
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('style.css 已更新')

# ================= ② app.js =================
p = 'public/app.js'
s = io.open(p, encoding='utf-8').read()

# 产业卡：数据叠到图上
old = """/* 产业卡（带配图，一横栏两块） */
function indCard(i) {
  return `
  <div class="ind" data-ind="${esc(i.key)}">
    <div class="ind-media" style="background:${esc(i.color || '#2b3a67')}">
      <img src="${esc(i.img || '')}" alt="${esc(i.name)}" loading="lazy">
      <span class="ind-media-tag">${i.icon || ''}</span>
    </div>
    <div class="ind-body">
      <div class="ind-n">${esc(i.name)}</div>
      <div class="ind-t">${esc(i.tagline)}</div>
      <div class="ind-s">
        ${i.stats.slice(0, 4).map(s => `
          <div><b>${esc(s.v)}</b><span>${esc(s.k)}</span></div>`).join('')}
      </div>
    </div>
  </div>`;
}"""
new = """/* 产业卡（配图 + 数据直接叠在图上，节省纵向空间） */
function indCard(i) {
  const stats = (i.stats || []).slice(0, 4);
  const isNum = (v) => /[\\d%]/.test(v);
  return `
  <div class="ind" data-ind="${esc(i.key)}">
    <div class="ind-media" style="background:${esc(i.color || '#2b3a67')}">
      <img src="${esc(i.img || '')}" alt="${esc(i.name)}" loading="lazy">
      <span class="ind-media-tag">${i.icon || ''}</span>
      <div class="ind-head">
        <div class="ind-n">${esc(i.name)}</div>
        <div class="ind-t">${esc(i.tagline)}</div>
      </div>
      <div class="ind-stat-bar">
        ${stats.map(s => `
          <div class="ind-stat ${isNum(s.v) ? 'hot' : ''}">
            <b>${esc(s.v)}</b><span>${esc(s.k)}</span>
          </div>`).join('')}
      </div>
    </div>
  </div>`;
}"""
assert old in s, 'indCard not found'
s = s.replace(old, new, 1)

# 首页插入：官网实景横图 + AI+机器人
old_sec = """  <div class="sec-h">
    <h2>正在招募</h2>"""
new_sec = """  <div class="city-band">
    <img src="/img/lishui-city.jpg" alt="丽水城市全景" loading="lazy">
    <span class="city-band-cap">瓯江穿城 · 群山环抱 · 浙江绿谷</span>
    <span class="city-band-src">图源：丽水市人民政府官网</span>
  </div>

  <section class="airobot">
    <div class="airobot-tag">🤖 未来百年的大方向</div>
    <h2>AI + 机器人，<em>未来会辅助所有产业和行业</em></h2>
    <div class="airobot-p">
      这不是某个行业的升级，而是<b>全产业的底层重构</b>——
      制造业、农业、医疗、文旅、物流、建筑，都会被 AI 与机器人重新做一遍。
      对丽水来说，这既是招商的最大机会，也是五大主导产业升级的共同底座。
    </div>
    <div class="airobot-grid">
      <div class="airobot-item">
        <b>AI + 精密制造</b>
        <span>具身智能机器人零部件、精密传动，丽水已有轴承与精密制造基础</span>
      </div>
      <div class="airobot-item">
        <b>AI + 短剧内容</b>
        <span>AI 生成把内容成本降到 1/20，丽水的算力与创新券正好对口</span>
      </div>
      <div class="airobot-item">
        <b>AI + 半导体</b>
        <span>AI 芯片、算力基础设施，与丽水「万亩千亿」特色半导体平台协同</span>
      </div>
      <div class="airobot-item">
        <b>AI + 中医药康养</b>
        <span>AI 辅助诊疗、智能康养设备，结合丽水「中国长寿之乡」</span>
      </div>
      <div class="airobot-item">
        <b>AI + 农业</b>
        <span>智慧农业、无人机植保，服务青田稻鱼共生等全球农遗</span>
      </div>
      <div class="airobot-item">
        <b>AI + 文旅</b>
        <span>数字人导览、AI 内容生产，放大丽水摄影之乡与梯田 IP</span>
      </div>
    </div>
  </section>

  <div class="sec-h">
    <h2>正在招募</h2>"""
assert old_sec in s, 'recruit section not found'
s = s.replace(old_sec, new_sec, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('app.js 已更新')
