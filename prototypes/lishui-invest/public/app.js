/* ==================================================================
   丽水招商引资数字化平台 — 前端
   零依赖 SPA，hash 路由
   ================================================================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const app = $('#app');

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const j = await res.json().catch(() => ({ ok: false, error: '返回不是 JSON' }));
  if (!res.ok || !j.ok) throw new Error(j.error || '请求失败');
  return j.data;
}

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast on' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 2600);
}

/* ---------- sheet ---------- */
function openSheet(html) {
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet-body').innerHTML = '';
  document.body.style.overflow = '';
}
$('#sheet').addEventListener('click', (e) => {
  if (e.target.id === 'sheet') closeSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
});
window.__closeSheet = closeSheet;

/* ---------- 空态 ---------- */
const empty = (ico, txt) =>
  `<div class="empty"><div class="empty-ico">${ico}</div><div>${esc(txt)}</div></div>`;

/* ==================================================================
   页面
   ================================================================== */

/* ---------- 首页 ---------- */
async function pageHome() {
  const site = await api('/api/site');
  const inds = (await api('/api/industries')).list;
  const pols = (await api('/api/policies')).list;

  return `
  <section class="hero">
    <div class="hero-badge">🏔 浙江绿谷 · 瓯江之源</div>
    <h1>秀山丽水活力城<br><em>欢迎您</em></h1>
    <p><b>政策一查就懂</b> · <b>产业一眼看清</b> · <b>载体一站对接</b><br>
       1.73 万平方公里 · 9 个县（市、区）· 268.9 万人口</p>
    <div class="hero-actions">
      <a class="hero-btn" href="#/policy">查政策</a>
      <a class="hero-btn ghost" href="#/ai">问问 AI</a>
    </div>
    <span class="hero-src">图源：丽水市人民政府官网</span>
  </section>

  <div class="stats">
    ${site.stats.map(s => `
      <div class="stat">
        <div class="stat-v">${esc(s.v)}</div>
        <div class="stat-k">${esc(s.k)}</div>
        <div class="stat-n">${esc(s.note)}</div>
      </div>`).join('')}
  </div>

  <div class="grid-entry">
    <a class="entry" href="#/industry">
      <div class="entry-ico">🗺</div>
      <div class="entry-t">产业地图</div>
      <div class="entry-d">"2310" 五大主导产业集群，看清丽水有什么、缺什么</div>
    </a>
    <a class="entry" href="#/policy">
      <div class="entry-ico">📋</div>
      <div class="entry-t">政策库</div>
      <div class="entry-d">${site.counts.policies} 条政策结构化，按产业和条件自助匹配</div>
    </a>
    <a class="entry" href="#/carrier">
      <div class="entry-ico">🏭</div>
      <div class="entry-t">载体资源</div>
      <div class="entry-d">${site.counts.carriers} 个园区与基地，按产业方向筛选</div>
    </a>
    <a class="entry" href="#/ai">
      <div class="entry-ico">💬</div>
      <div class="entry-t">AI 招商问答</div>
      <div class="entry-d">用大白话问，直接给出政策、载体、对接方式</div>
    </a>
    <a class="entry" href="#/apply">
      <div class="entry-ico">📝</div>
      <div class="entry-t">意向登记</div>
      <div class="entry-d">在线登记投资意向，1 个工作日内专人联系</div>
    </a>
  </div>

  <div class="sec-h">
    <h2>五大主导产业</h2>
    <a class="sec-more" href="#/industry">查看全部 →</a>
  </div>
  <div class="ind-grid">
    ${inds.map(indCard).join('')}
  </div>

  <div class="city-band">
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
    <h2>正在招募</h2>
    <a class="sec-more" href="#/projects">查看全部 →</a>
  </div>
  <div class="grid-entry" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <a class="entry" href="#/projects" style="padding:20px 18px;align-items:flex-start;text-align:left">
      <div class="entry-ico" style="background:linear-gradient(135deg,#2b3a67,#42558f)">🤝</div>
      <div class="entry-t">成为招商引资服务商</div>
      <div class="entry-d">有企业资源、有产业人脉，都可以参与丽水招商</div>
    </a>
    <a class="entry" href="#/projects" style="padding:20px 18px;align-items:flex-start;text-align:left">
      <div class="entry-ico" style="background:linear-gradient(135deg,#4a8377,#6bb8a3)">🎬</div>
      <div class="entry-t">入驻 AI 短剧基地</div>
      <div class="entry-d">算力 + 创新券 + 低成本场地，适合规模化生产</div>
    </a>
    <a class="entry" href="#/projects" style="padding:20px 18px;align-items:flex-start;text-align:left">
      <div class="entry-ico" style="background:linear-gradient(135deg,#c9924a,#e0ad63)">🏆</div>
      <div class="entry-t">优秀短剧展示</div>
      <div class="entry-d">在丽水取景或丽水团队制作的短剧，长期展示</div>
    </a>
  </div>

  ${await honorsBlock()}

  <div class="sec-h">
    <h2>热门政策</h2>
    <a class="sec-more" href="#/policy">查看全部 →</a>
  </div>
  <div class="list">
    ${pols.filter(p => p.hot).slice(0, 4).map(polCard).join('')}
  </div>

  <div class="mt20 pad card small dim" style="text-align:center">
    ${esc(site.disclaimer)}
  </div>`;
}

/* 产业卡（配图 + 数据直接叠在图上，节省纵向空间） */
function indCard(i) {
  const stats = (i.stats || []).slice(0, 4);
  const isNum = (v) => /[\d%]/.test(v);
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
}

/* 政策卡 */
function polCard(p) {
  return `
  <div class="item pol" data-pol="${esc(p.id)}">
    <div class="item-h">
      <div class="item-t">${esc(p.title)}</div>
      ${p.hot ? '<span class="tag tag-hot">热门</span>' : ''}
    </div>
    <div class="item-meta">
      <span class="tag ${p.level === '省级' ? 'tag-gold' : ''}">${esc(p.level)}</span>
      <span>${esc(p.docNo)}</span>
      <span>${esc(p.org)}</span>
    </div>
    <div class="item-d">${esc(p.summary)}</div>
    ${p.amount ? `<div class="pol-amount">💰 ${esc(p.amount)}</div>` : ''}
  </div>`;
}

/* ---------- 产业地图 ---------- */
async function pageIndustry() {
  const inds = (await api('/api/industries')).list;
  return `
  <div class="sec-h"><h2>产业地图</h2></div>
  <div class="card pad mb16">
    <div class="strong mb8">丽水"2310"先进制造业集群</div>
    <div class="small dim">
      点开任一产业，可查看当前的产业链环节、已有基础与招商方向（缺口）。
      这是判断「丽水要引进什么企业」的核心依据。
    </div>
  </div>
  <div class="ind-grid">
    ${inds.map(indCard).join('')}
  </div>`;
}

async function openIndustry(key) {
  const i = await api('/api/industries/' + encodeURIComponent(key));
  openSheet(`
    <div class="sheet-h">
      <div>
        <h3>${i.icon} ${esc(i.name)}</h3>
        <div class="small dim mt8">${esc(i.tagline)}</div>
      </div>
      <button class="sheet-x" onclick="__closeSheet()">✕</button>
    </div>
    <div class="sheet-body">
      <div class="ind-s" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">
        ${i.stats.map(s => `<div><b>${esc(s.v)}</b><span>${esc(s.k)}</span></div>`).join('')}
      </div>
      <div class="mt16 item-d">${esc(i.desc)}</div>

      <h4 class="mt20 mb8">产业链环节</h4>
      <div class="chain">
        ${i.链条.map(c => `
          <div class="chain-row">
            <span class="chain-dot ${c.present ? 'on' : 'off'}"></span>
            <span class="chain-stage">${esc(c.stage)}</span>
            <span class="tag ${c.present ? 'tag-green' : 'tag-grey'}">${c.present ? '已有基础' : '招商方向'}</span>
            <span class="chain-note">${esc(c.note)}</span>
          </div>`).join('')}
      </div>

      <h4 class="mt20 mb8">重点招商方向</h4>
      <div class="chips">
        ${i.opportunities.map(o => `<span class="chip" style="cursor:default">${esc(o)}</span>`).join('')}
      </div>

      <div class="mt20" style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/apply" onclick="__closeSheet()">登记投资意向</a>
        <a class="btn" href="#/policy" onclick="__closeSheet()">查看相关政策</a>
      </div>
    </div>`);
}

/* ---------- 政策库 ---------- */
let polState = { q: '', industry: '', level: '' };

async function pagePolicy() {
  const inds = (await api('/api/industries')).list;
  return `
  <div class="sec-h"><h2>政策库</h2></div>

  <div class="card pad mb16">
    <div class="row between wrap mb12">
      <div class="strong">🎯 政策智能匹配</div>
      <span class="small dim">回答三个问题，直接告诉你适合哪些政策</span>
    </div>
    <div class="filters" style="margin:0">
      <select class="input" id="m-industry">
        <option value="">选择产业方向</option>
        ${inds.map(i => `<option value="${esc(i.name)}">${esc(i.name)}</option>`).join('')}
        <option value="人工智能">人工智能 / 数字内容</option>
      </select>
      <select class="input" id="m-scale">
        <option value="">企业规模</option>
        <option value="small">初创 / 中小企业</option>
        <option value="big">规模以上企业</option>
      </select>
      <select class="input" id="m-type">
        <option value="">关注的支持方式</option>
        <option value="投资补助">投资补助</option>
        <option value="算力">算力支持</option>
        <option value="人才">人才支持</option>
        <option value="奖励">奖励</option>
      </select>
      <label class="row small" style="gap:6px;flex:none">
        <input type="checkbox" id="m-ai"> 我是 AI / 数字内容企业
      </label>
      <button class="btn btn-primary" id="m-go">开始匹配</button>
    </div>
    <div id="m-result" class="mt16"></div>
  </div>

  <div class="filters">
    <input class="input" id="p-q" placeholder="搜索政策名称、文号、发布机构…" value="${esc(polState.q)}">
    <select class="input" id="p-industry">
      <option value="">全部产业</option>
      ${inds.map(i => `<option value="${esc(i.name)}">${esc(i.name)}</option>`).join('')}
    </select>
    <select class="input" id="p-level">
      <option value="">全部层级</option>
      <option value="市级">市级</option>
      <option value="区级">区级</option>
      <option value="省级">省级</option>
    </select>
    <button class="btn" id="p-clear">清空</button>
  </div>

  <div class="row between mb12">
    <div class="small dim" id="p-count"></div>
  </div>
  <div class="list" id="p-list"></div>`;
}

async function loadPolicies() {
  const qs = new URLSearchParams();
  if (polState.q) qs.set('q', polState.q);
  if (polState.industry) qs.set('industry', polState.industry);
  if (polState.level) qs.set('level', polState.level);
  const r = await api('/api/policies?' + qs.toString());
  $('#p-count').textContent = `共 ${r.total} 条政策`;
  $('#p-list').innerHTML = r.total
    ? r.list.map(polCard).join('')
    : empty('📭', '没有符合条件的政策，试试放宽筛选');
}

async function openPolicy(id) {
  const p = await api('/api/policies/' + encodeURIComponent(id));
  openSheet(`
    <div class="sheet-h">
      <div>
        <h3>${esc(p.title)}</h3>
        <div class="item-meta mt8">
          <span class="tag ${p.level === '省级' ? 'tag-gold' : ''}">${esc(p.level)}</span>
          <span>${esc(p.docNo)}</span>
          <span>${esc(p.org)}</span>
          <span>${esc(p.date)}</span>
        </div>
      </div>
      <button class="sheet-x" onclick="__closeSheet()">✕</button>
    </div>
    <div class="sheet-body">
      <div class="item-d">${esc(p.summary)}</div>

      ${p.highlights?.length ? `
        <h4 class="mt20 mb8">政策要点</h4>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${p.highlights.map(h => `
            <div class="row" style="align-items:flex-start;gap:8px">
              <span style="color:var(--green);font-weight:800;flex-shrink:0">✓</span>
              <span class="small">${esc(h)}</span>
            </div>`).join('')}
        </div>` : ''}

      ${p.conditions?.length ? `
        <h4 class="mt20 mb8">适用条件</h4>
        <div class="chips">
          ${p.conditions.map(c => `<span class="tag tag-grey">${esc(c)}</span>`).join('')}
        </div>` : ''}

      ${p.amount ? `
        <div class="pol-amount mt16">💰 支持力度：${esc(p.amount)}</div>` : ''}

      <h4 class="mt20 mb8">适用产业</h4>
      <div class="chips">
        ${p.industries.map(i => `<span class="tag">${esc(i)}</span>`).join('')}
      </div>

      <div class="mt20" style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/apply" onclick="__closeSheet()">登记投资意向</a>
        <a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">查看原文 →</a>
      </div>
    </div>`);
}

async function runMatch() {
  const box = $('#m-result');
  box.innerHTML = '<div class="small dim">匹配中…</div>';
  try {
    const r = await api('/api/policies/match', {
      method: 'POST',
      body: {
        industry: $('#m-industry').value,
        scale: $('#m-scale').value,
        type: $('#m-type').value,
        ai: $('#m-ai').checked,
      },
    });
    if (!r.total) {
      box.innerHTML = '<div class="small dim">没有匹配到政策，试试换一下条件</div>';
      return;
    }
    box.innerHTML = `
      <div class="small dim mb12">根据你的条件，匹配到 <b>${r.total}</b> 条政策：</div>
      <div class="list">
        ${r.list.map(x => `
          <div class="item pol" data-pol="${esc(x.id)}" style="padding:14px 16px">
            <div class="item-h" style="margin-bottom:6px">
              <div class="item-t" style="font-size:14px">${esc(x.title)}</div>
              <span class="tag tag-green">${x.score} 分</span>
            </div>
            <div class="item-meta">
              <span class="tag tag-grey">${esc(x.docNo)}</span>
              ${x.why.map(w => `<span class="tag">${esc(w)}</span>`).join('')}
            </div>
            ${x.amount ? `<div class="small" style="color:#12633a;margin-top:6px">💰 ${esc(x.amount)}</div>` : ''}
          </div>`).join('')}
      </div>`;
  } catch (e) {
    box.innerHTML = `<div class="small" style="color:#c0392b">${esc(e.message)}</div>`;
  }
}

/* ---------- 载体资源 ---------- */
async function pageCarrier() {
  const inds = (await api('/api/industries')).list;
  const r = await api('/api/carriers');
  return `
  <div class="sec-h"><h2>载体资源</h2></div>
  <div class="card pad mb16 small dim">
    丽水各区县的产业承载平台。「适合产业」决定这个载体接不接受你所在行业，
    请注意查看备注里的政策信息。
  </div>

  <div class="chips mb16" id="c-chips">
    <span class="chip on" data-f="">全部</span>
    ${inds.map(i => `<span class="chip" data-f="${esc(i.name)}">${esc(i.name)}</span>`).join('')}
    <span class="chip" data-f="短剧">短剧</span>
  </div>

  <div class="list" id="c-list">
    ${r.list.map(carCard).join('')}
  </div>`;
}

function carCard(c) {
  return `
  <div class="item car-item">
    ${c.img ? `<div class="car-media"><img src="${esc(c.img)}" alt="${esc(c.name)}" loading="lazy"></div>` : ''}
    <div class="car-body">
    <div class="item-h">
      <div>
        <div class="item-t">${esc(c.name)}</div>
        <div class="item-meta">
          <span class="tag">${esc(c.type)}</span>
          <span>${esc(c.area)}</span>
          ${c.aiRelevant ? '<span class="tag tag-green">AI 相关</span>' : ''}
        </div>
      </div>
      ${c.hot ? '<span class="tag tag-hot">重点</span>' : ''}
    </div>
    <div class="chips mb8">
      ${c.focus.map(f => `<span class="tag tag-grey">${esc(f)}</span>`).join('')}
    </div>
    <div class="item-d">空间：${esc(c.space)}</div>
    <div class="small dim mt8">${esc(c.note)}</div>
    </div>
  </div>`;
}

async function filterCarriers(focus) {
  const r = await api('/api/carriers' + (focus ? '?focus=' + encodeURIComponent(focus) : ''));
  $('#c-list').innerHTML = r.total ? r.list.map(carCard).join('') : empty('🏭', '该产业方向暂无对应载体');
}

/* ---------- AI 问答 ---------- */
const SUGGEST = [
  '我是做芯片封装的，丽水有什么政策',
  '丽水对人才有什么补贴',
  '我想在丽水拍短剧，有什么支持',
  '丽水的算力和创新券怎么用',
  '我刚创业，丽水有什么扶持',
];

async function pageAi() {
  return `
  <div class="ai-wrap">
    <div class="sec-h"><h2>AI 招商问答</h2></div>
    <div class="card pad mb16 small dim">
      用大白话问就行，系统会从丽水的政策库里找依据，给出政策、载体和对接方式。
      <b>答案只来自已整理的政策数据，不会编造。</b>
    </div>

    <div class="ai-box">
      <div class="ai-input-row">
        <textarea class="textarea" id="ai-q" placeholder="例如：我是做芯片封装的，丽水有什么政策"></textarea>
        <button class="btn btn-primary" id="ai-go" style="flex-shrink:0;align-self:flex-end;height:56px;padding:0 26px">提问</button>
      </div>
      <div class="ai-suggest">
        ${SUGGEST.map(s => `<span class="chip" data-q="${esc(s)}">${esc(s)}</span>`).join('')}
      </div>
    </div>

    <div id="ai-result"></div>
  </div>`;
}

async function askAi(q) {
  const box = $('#ai-result');
  if (!q.trim()) return toast('请输入问题', true);
  box.innerHTML = '<div class="ai-answer"><div class="small dim">正在查询政策库…</div></div>';
  try {
    const r = await api('/api/ask', { method: 'POST', body: { q } });
    box.innerHTML = `
      <div class="ai-answer">
        <div class="ai-answer-h">
          <div class="ai-avatar">AI</div>
          <div>
            <div class="strong" style="font-size:14px">招商助手</div>
            <div class="tiny dim">${r.matched ? '已匹配到相关政策依据' : '未匹配到确切政策，建议直接联系招商部门'}</div>
          </div>
        </div>
        <div class="ai-text">${esc(r.answer)}</div>

        ${r.policies?.length ? `
          <div class="ai-links">
            <div class="ai-links-t">📋 相关政策（点击查看详情）</div>
            <div class="list">
              ${r.policies.map(p => `
                <div class="item pol" data-pol="${esc(p.id)}" style="padding:12px 14px">
                  <div class="item-t" style="font-size:13.5px">${esc(p.title)}</div>
                  <div class="item-meta" style="margin:4px 0 0">
                    <span class="tag tag-grey">${esc(p.docNo)}</span>
                    ${p.amount ? `<span class="small" style="color:#12633a">${esc(p.amount)}</span>` : ''}
                  </div>
                </div>`).join('')}
            </div>
          </div>` : ''}

        ${r.carriers?.length ? `
          <div class="ai-links">
            <div class="ai-links-t">🏭 推荐载体</div>
            <div class="chips">
              ${r.carriers.map(c => `<span class="tag">${esc(c.name)}（${esc(c.area)}）</span>`).join('')}
            </div>
          </div>` : ''}

        <div class="mt16" style="display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn btn-primary btn-sm" href="#/apply">登记投资意向</a>
          <a class="btn btn-sm" href="#/policy">浏览全部政策</a>
        </div>
      </div>`;
  } catch (e) {
    box.innerHTML = `<div class="ai-answer"><div class="small" style="color:#c0392b">${esc(e.message)}</div></div>`;
  }
}

/* ---------- 招商项目 ---------- */
async function pageProjects() {
  const r = await api('/api/projects');
  const shows = (await api('/api/shows')).list;

  return `
  <div class="proj-hero">
    <img src="/img/lishui-river.jpg" alt="瓯江" loading="lazy">
    <div class="proj-hero-mask">
      <div class="proj-hero-t">招商项目</div>
      <div class="proj-hero-d">有资源、有意向的机构和企业，现在就能对接</div>
    </div>
    <span class="city-band-src">图源：丽水市人民政府官网</span>
  </div>
  <div class="card pad mb16 small dim">
    这里是我们正在帮丽水推进的三件事。有资源、有意向的机构和企业，
    都可以直接参与——不用等政府发文件，现在就能对接。
  </div>

  <div class="proj-list">
    ${r.list.map(projCard).join('')}
  </div>

  <div class="sec-h"><h2>优秀短剧展示</h2>
    <span class="small dim">在丽水取景 / 丽水团队制作</span></div>
  <div class="show-grid">
    ${shows.map(showCard).join('')}
  </div>
  <div class="card pad mt16 small dim" style="text-align:center">
    作品征集长期开放。在丽水取景拍摄、或由丽水团队制作的短剧，都可以提交上架展示。
  </div>`;
}

function projCard(p) {
  return `
  <div class="proj" style="--pc:${esc(p.color)}">
    <div class="proj-media">
      <img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">
      <span class="proj-badge">${esc(p.badge)}</span>
    </div>
    <div class="proj-body">
      <div class="row between" style="align-items:flex-start;gap:10px">
        <div>
          <div class="proj-t">${p.icon || ''} ${esc(p.name)}</div>
          <div class="proj-s">${esc(p.tagline)}</div>
        </div>
        ${p.hot ? '<span class="tag tag-hot">正在招募</span>' : ''}
      </div>
      <div class="proj-d">${esc(p.desc)}</div>

      <div class="proj-cols">
        <div>
          <div class="proj-col-t">面向对象</div>
          <div class="chips">${(p.target || []).map(t => `<span class="tag tag-grey">${esc(t)}</span>`).join('')}</div>
        </div>
        <div>
          <div class="proj-col-t">支持政策</div>
          <div class="proj-support">
            ${(p.support || []).map(x => `<div class="proj-sup"><span>✓</span>${esc(x)}</div>`).join('')}
          </div>
        </div>
      </div>

      <div class="proj-steps">
        ${(p.steps || []).map((st, i) => `
          <div class="proj-step"><b>${i + 1}</b><span>${esc(st)}</span></div>`).join('')}
      </div>

      <div class="mt16" style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" data-apply="${esc(p.key)}">立即申请</button>
        <a class="btn" href="#/apply">留个联系方式</a>
      </div>
    </div>
  </div>`;
}

function showCard(s) {
  return `
  <div class="show" style="--sc:${esc(s.color)}">
    <div class="show-cover">
      <div class="show-play">▶</div>
      <span class="show-tag">${esc(s.tag)}</span>
    </div>
    <div class="show-body">
      <div class="show-t">${esc(s.title)}</div>
      <div class="show-meta">
        <span class="tag tag-grey">${esc(s.type)}</span>
        <span class="tiny dim">${esc(s.place)}</span>
      </div>
      <div class="show-note">${esc(s.note)}</div>
    </div>
  </div>`;
}

/* ---------- 丽水名片 ---------- */
async function honorsBlock() {
  const r = await api('/api/honors');
  return `
  <div class="sec-h"><h2>丽水名片</h2>
    <span class="small dim">${r.total} 项世界级 / 国家级荣誉与遗产</span></div>
  <div class="honor-wrap">
    ${r.groups.map(g => `
      <div class="honor-group">
        <div class="honor-gt" style="--hc:${esc(g.color)}">
          <span class="honor-dot"></span>${esc(g.group)}
        </div>
        <div class="honor-items">
          ${g.items.map(it => `
            <div class="honor-item">
              <b>${esc(it.t)}</b>
              <span>${esc(it.d)}</span>
            </div>`).join('')}
        </div>
      </div>`).join('')}
  </div>`;
}

/* 服务商 / 入驻申请弹层 */
async function openAgentApply(key) {
  const p = await api('/api/projects/' + encodeURIComponent(key));
  openSheet(`
    <div class="sheet-h">
      <div>
        <h3>${p.icon || ''} 申请：${esc(p.name)}</h3>
        <div class="small dim mt8">${esc(p.tagline)}</div>
      </div>
      <button class="sheet-x" onclick="__closeSheet()">✕</button>
    </div>
    <div class="sheet-body">
      <div class="field">
        <label>联系人 <span class="req">*</span></label>
        <input class="input" id="a-name" placeholder="怎么称呼你" maxlength="40">
      </div>
      <div class="field">
        <label>联系电话 <span class="req">*</span></label>
        <input class="input" id="a-phone" placeholder="手机或座机" maxlength="30" inputmode="tel">
      </div>
      <div class="field">
        <label>机构 / 公司名称 <span class="req">*</span></label>
        <input class="input" id="a-org" placeholder="你的机构或公司" maxlength="100">
      </div>
      <div class="field">
        <label>你的类型</label>
        <select class="input" id="a-kind">
          <option value="">请选择（选填）</option>
          <option value="招商服务机构">招商服务机构</option>
          <option value="产业园区运营方">产业园区运营方</option>
          <option value="行业协会/商会">行业协会 / 商会</option>
          <option value="投资机构">投资机构</option>
          <option value="AI短剧企业">AI 短剧企业</option>
          <option value="短剧制作团队">短剧制作团队</option>
          <option value="其他">其他</option>
        </select>
      </div>
      <div class="field">
        <label>你的资源 / 需求</label>
        <textarea class="textarea" id="a-resource" maxlength="1000"
          placeholder="例如：我们在长三角有 200 家制造业企业资源 / 我们是一个 6 人的 AI 短剧团队，月产 5 部"></textarea>
      </div>
      <button class="btn btn-primary btn-lg" id="a-go" style="width:100%">提交申请</button>
      <div class="tiny dim mt12" style="text-align:center">提交后我们会在 2 个工作日内联系你</div>
    </div>`);

  $('#a-go').addEventListener('click', async () => {
    const btn = $('#a-go');
    const body = {
      name: $('#a-name').value.trim(),
      phone: $('#a-phone').value.trim(),
      org: $('#a-org').value.trim(),
      kind: $('#a-kind').value,
      resource: $('#a-resource').value.trim(),
    };
    if (!body.name) return toast('请填写联系人', true);
    if (!body.phone) return toast('请填写联系电话', true);
    if (!body.org) return toast('请填写机构名称', true);
    btn.disabled = true;
    btn.textContent = '提交中…';
    try {
      const res = await api('/api/agent-applications', { method: 'POST', body });
      $('.sheet-body').innerHTML = `
        <div style="text-align:center;padding:30px 10px">
          <div style="font-size:46px;margin-bottom:14px">✅</div>
          <h3 style="margin-bottom:12px">申请已提交</h3>
          <div class="small dim" style="max-width:360px;margin:0 auto 22px">${esc(res.message)}</div>
          <button class="btn btn-primary" onclick="__closeSheet()">知道了</button>
        </div>`;
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '提交申请';
      toast(e.message, true);
    }
  });
}

/* ---------- 意向登记 ---------- */
async function pageApply() {
  const inds = (await api('/api/industries')).list;
  return `
  <div class="ai-wrap">
    <div class="sec-h"><h2>投资意向登记</h2></div>
    <div class="card pad mb16 small dim">
      留下联系方式，丽水市招商引资部门会在 <b>1 个工作日内</b>与你联系。
      我们会对你的信息保密。
    </div>

    <div class="card pad">
      <div class="field">
        <label>称呼 <span class="req">*</span></label>
        <input class="input" id="f-name" placeholder="怎么称呼你" maxlength="40">
      </div>
      <div class="field">
        <label>联系电话 <span class="req">*</span></label>
        <input class="input" id="f-phone" placeholder="手机或座机" maxlength="30" inputmode="tel">
      </div>
      <div class="field">
        <label>公司名称</label>
        <input class="input" id="f-company" placeholder="选填" maxlength="100">
      </div>
      <div class="field">
        <label>意向产业方向</label>
        <select class="input" id="f-industry">
          <option value="">请选择（选填）</option>
          ${inds.map(i => `<option value="${esc(i.name)}">${esc(i.name)}</option>`).join('')}
          <option value="人工智能">人工智能 / 数字内容</option>
          <option value="短剧">短剧 / 影视</option>
          <option value="其他">其他</option>
        </select>
      </div>
      <div class="field">
        <label>想了解什么 / 具体需求</label>
        <textarea class="textarea" id="f-message" maxlength="1000"
          placeholder="例如：我们是做芯片封装测试的，想了解丽水的用地、政策、人才配套"></textarea>
      </div>
      <button class="btn btn-primary btn-lg" id="f-go" style="width:100%">提交登记</button>
      <div class="tiny dim mt12" style="text-align:center">
        提交即表示同意我们在招商服务范围内联系你
      </div>
    </div>
  </div>`;
}

async function submitLead() {
  const btn = $('#f-go');
  const body = {
    name: $('#f-name').value.trim(),
    phone: $('#f-phone').value.trim(),
    company: $('#f-company').value.trim(),
    industry: $('#f-industry').value,
    message: $('#f-message').value.trim(),
  };
  if (!body.name) return toast('请填写称呼', true);
  if (!body.phone) return toast('请填写联系电话', true);

  btn.disabled = true;
  btn.textContent = '提交中…';
  try {
    const r = await api('/api/leads', { method: 'POST', body });
    $('.card.pad').innerHTML = `
      <div style="text-align:center;padding:30px 10px">
        <div style="font-size:46px;margin-bottom:14px">✅</div>
        <h3 style="margin-bottom:12px">登记成功</h3>
        <div class="small dim" style="max-width:380px;margin:0 auto 22px">
          ${esc(r.message)}
        </div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <a class="btn btn-primary" href="#/policy">看看政策</a>
          <a class="btn" href="#/industry">看看产业地图</a>
        </div>
      </div>`;
  } catch (e) {
    btn.disabled = false;
    btn.textContent = '提交登记';
    toast(e.message, true);
  }
}

/* ---------- 后台 ---------- */
const ST_LABEL = {
  new: '新登记', contacted: '已联系', visiting: '已来访',
  landed: '已落地', closed: '已关闭',
};

async function pageAdmin() {
  const r = await api('/api/admin/leads');
  const s = await api('/api/admin/stats');
  const list = r.list;

  return `
  <div class="sec-h"><h2>招商人员后台</h2></div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-v">${s.leads.total}</div><div class="kpi-k">全部线索</div></div>
    ${Object.entries(s.leads.byStatus).map(([k, v]) => `
      <div class="kpi"><div class="kpi-v">${v}</div><div class="kpi-k">${ST_LABEL[k]}</div></div>`).join('')}
  </div>

  ${list.length ? `
    <div class="card table-wrap">
      <table class="tbl">
        <thead>
          <tr>
            <th>时间</th><th>称呼</th><th>联系方式</th><th>公司</th>
            <th>意向产业</th><th>需求</th><th>状态</th><th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(l => `
            <tr>
              <td class="tiny dim" style="white-space:nowrap">${fmtTime(l.createdAt)}</td>
              <td class="strong">${esc(l.name)}</td>
              <td>${esc(l.phone)}</td>
              <td>${esc(l.company) || '<span class="dim">—</span>'}</td>
              <td>${esc(l.industry) || '<span class="dim">—</span>'}</td>
              <td class="small" style="max-width:240px">${esc(l.message) || '<span class="dim">—</span>'}</td>
              <td><span class="st st-${esc(l.status)}">${ST_LABEL[l.status] || l.status}</span></td>
              <td>
                <select class="input" style="padding:5px 8px;font-size:12px;width:auto" data-lead="${esc(l.id)}">
                  ${Object.entries(ST_LABEL).map(([k, v]) =>
                    `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v}</option>`).join('')}
                </select>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="small dim mt12">
      修改状态会自动保存。共 ${list.length} 条线索。
    </div>` : empty('📭', '还没有线索。去「意向登记」页面提交一条试试。')}`;
}

function fmtTime(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function updateLeadStatus(id, status) {
  try {
    await api('/api/admin/leads/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: { status },
    });
    toast('状态已更新');
  } catch (e) {
    toast(e.message, true);
  }
}

/* ==================================================================
   路由
   ================================================================== */

const PAGES = {
  '': { fn: pageHome, nav: '' },
  industry: { fn: pageIndustry, nav: 'industry' },
  policy: { fn: pagePolicy, nav: 'policy' },
  carrier: { fn: pageCarrier, nav: 'carrier' },
  ai: { fn: pageAi, nav: 'ai' },
  projects: { fn: pageProjects, nav: 'projects' },
  apply: { fn: pageApply, nav: 'apply' },
  admin: { fn: pageAdmin, nav: 'admin' },
};

async function render() {
  const hash = location.hash.replace(/^#\/?/, '');
  const key = hash.split('/')[0] || '';
  const page = PAGES[key] || PAGES[''];

  $$('#nav a').forEach((a) => {
    a.classList.toggle('on', a.dataset.k === page.nav);
  });

  app.innerHTML = '<div class="loading">正在加载…</div>';
  try {
    app.innerHTML = await page.fn();
    bindPage(key);
  } catch (e) {
    app.innerHTML = `<div class="card pad" style="text-align:center">
      <div style="font-size:38px;margin-bottom:10px">⚠️</div>
      <div class="strong mb8">加载失败</div>
      <div class="small dim">${esc(e.message)}</div>
    </div>`;
  }
}

function bindPage(key) {
  /* 产业卡点击 */
  $$('.ind[data-ind]').forEach((el) => {
    el.addEventListener('click', () => openIndustry(el.dataset.ind));
  });

  /* 政策卡点击（事件委托） */
  app.addEventListener('click', (e) => {
    const pol = e.target.closest('[data-pol]');
    if (pol) openPolicy(pol.dataset.pol);
  });

  /* 首页/产业 */
  if (key === '' || key === 'industry') {
    /* 已由上面的委托处理 */
  }

  /* 政策库 */
  if (key === 'policy') {
    loadPolicies();
    $('#p-q').addEventListener('input', (e) => {
      polState.q = e.target.value;
      clearTimeout(window.__pt);
      window.__pt = setTimeout(loadPolicies, 260);
    });
    $('#p-industry').addEventListener('change', (e) => {
      polState.industry = e.target.value;
      loadPolicies();
    });
    $('#p-level').addEventListener('change', (e) => {
      polState.level = e.target.value;
      loadPolicies();
    });
    $('#p-clear').addEventListener('click', () => {
      polState = { q: '', industry: '', level: '' };
      $('#p-q').value = '';
      $('#p-industry').value = '';
      $('#p-level').value = '';
      loadPolicies();
    });
    $('#m-go').addEventListener('click', runMatch);
  }

  /* 载体 */
  if (key === 'carrier') {
    $$('#c-chips .chip').forEach((c) => {
      c.addEventListener('click', () => {
        $$('#c-chips .chip').forEach((x) => x.classList.remove('on'));
        c.classList.add('on');
        filterCarriers(c.dataset.f);
      });
    });
  }

  /* AI */
  if (key === 'ai') {
    $('#ai-go').addEventListener('click', () => askAi($('#ai-q').value));
    // 支持 ?ai=问题 自动提问（截图/演示用）
    const preset = new URLSearchParams(location.search).get('ai');
    if (preset) {
      $('#ai-q').value = preset;
      setTimeout(() => askAi(preset), 120);
    }
    $('#ai-q').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) askAi($('#ai-q').value);
    });
    $$('.ai-suggest .chip').forEach((c) => {
      c.addEventListener('click', () => {
        $('#ai-q').value = c.dataset.q;
        askAi(c.dataset.q);
      });
    });
  }

  /* 招商项目申请 */
  if (key === 'projects' || key === '') {
    $$('[data-apply]').forEach((b) => {
      b.addEventListener('click', () => openAgentApply(b.dataset.apply));
    });
  }

  /* 登记 */
  if (key === 'apply') {
    $('#f-go').addEventListener('click', submitLead);
  }

  /* 后台 */
  if (key === 'admin') {
    $$('select[data-lead]').forEach((s) => {
      s.addEventListener('change', () => updateLeadStatus(s.dataset.lead, s.value));
    });
  }
}

window.addEventListener('hashchange', render);
render();
