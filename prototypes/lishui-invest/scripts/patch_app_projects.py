# -*- coding: utf-8 -*-
"""给 app.js 加招商项目页 / 荣誉墙 / 申请弹层"""
import io

p = 'public/app.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 新增页面函数（插在"意向登记"之前） ----------
anchor = "/* ---------- 意向登记 ---------- */"
assert anchor in s, 'anchor not found'

new_pages = r'''/* ---------- 招商项目 ---------- */
async function pageProjects() {
  const r = await api('/api/projects');
  const shows = (await api('/api/shows')).list;

  return `
  <div class="sec-h"><h2>招商项目</h2></div>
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

/* ---------- 意向登记 ---------- */'''

s = s.replace(anchor, new_pages, 1)

# ---------- ② 首页加「正在招募」+ 荣誉墙 ----------
old_hot = """  <div class="sec-h">
    <h2>热门政策</h2>
    <a class="sec-more" href="#/policy">查看全部 →</a>
  </div>"""
new_hot = """  <div class="sec-h">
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
  </div>"""
assert old_hot in s, 'hot section not found'
s = s.replace(old_hot, new_hot, 1)

# ---------- ③ 路由表 ----------
s = s.replace("""  apply: { fn: pageApply, nav: 'apply' },""",
"""  projects: { fn: pageProjects, nav: 'projects' },
  apply: { fn: pageApply, nav: 'apply' },""", 1)

# ---------- ④ 事件绑定 ----------
s = s.replace("""  /* 登记 */
  if (key === 'apply') {""",
"""  /* 招商项目申请 */
  if (key === 'projects' || key === '') {
    $$('[data-apply]').forEach((b) => {
      b.addEventListener('click', () => openAgentApply(b.dataset.apply));
    });
  }

  /* 登记 */
  if (key === 'apply') {""", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('app.js 已更新')
