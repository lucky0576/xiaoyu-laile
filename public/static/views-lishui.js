/**
 * 丽水经济技术开发区 · 招商专题页（#/lishui）
 *
 * 内容来源：园区官方介绍材料（PPT 导出的 PDF，已提取文字）+ 官方公众号简介。
 * 所有数字（44 个项目、百亿产值、30 亿母基金、86.82 亿基金规模、15 条航线…）
 * 均取自该材料，不做润色放大。
 *
 * 页面结构：
 *   1. 头图区：定位 + 四大招引方向 + 关键数据
 *   2. 重点招引四大产业（半导体 / 健康医药 / 成套装备 / 新材料）
 *   3. 交通区位
 *   4. 资金与要素保障
 *   5. 配套与服务
 *   6. 全国招募招商大使 100 人（报名表单）
 *   7. 对接方式
 *
 * 关于「招商大使」的措辞原则：
 *   奖励标准不写具体数字。园区侧的政策由园区定，平台不能替它承诺；
 *   所以写成「按项目落地情况一事一议，以正式协议为准」。
 *   宁可少说，也不能让报名的人拿着页面来找平台兑现一句没依据的话。
 */
import * as ui from './ui.js';
import { api } from './api.js';

const INDUSTRIES = [
  {
    id: 'semi',
    icon: '🔬',
    name: '特色半导体',
    pos: '以关键材料为核心',
    badges: ['省"万亩千亿"新产业平台', '省级示范性数字经济产业园', '省级特色产业集群协同区'],
    facts: [
      '累计落地半导体产业项目 44 个',
      '2025 年规上工业产值突破百亿元',
      '已形成"芯片设计—硅片材料—晶圆制造—背道加工"功率半导体体系',
    ],
    target: '半导体材料 · 晶圆制造 · 芯片设计 · 封装测试 · 半导体设备',
  },
  {
    id: 'med',
    icon: '💊',
    name: '健康医药',
    pos: '中药为基础，化学药与器械为主导',
    badges: ['浙大丽水生命健康联合创新中心', '诺贝尔专家工作站', '省级小微企业园'],
    facts: [
      '已落地浙江大学丽水生命健康联合创新中心',
      '建有诺贝尔专家工作站、众益企业研究院',
      '与复旦大学宁波研究院共建健康医药产业园，入选省级小微企业园',
    ],
    target: '原料药与制剂 · 制药装备 · 医疗器械 · 大健康产品',
  },
  {
    id: 'equip',
    icon: '⚙️',
    name: '成套装备',
    pos: '高端装备三条产业链',
    badges: ['机器人与数控机床省级集群协同区', '省级"链长制"优秀示范', '国内唯一滚动部件 CMA 实验室'],
    facts: [
      '汽车空调及零部件、滚动功能部件、智控泵阀三条链',
      '滚动功能部件以"工业母机关键核心零部件"入选省级集群协同区',
      '嘉利工业、方正电机创成省级未来工厂，延锋安道拓进入试点',
    ],
    target: '汽车零部件 · 滚动功能部件 · 智能控制泵阀 · 成套装备制造',
  },
  {
    id: 'mat',
    icon: '🧪',
    name: '新材料',
    pos: '面向半导体与先进制造配套',
    badges: ['招引方向'],
    facts: [
      '面向半导体材料、金属新材料、复合材料、绿色合成革材料等方向',
      '与区内半导体、装备制造形成上下游配套',
    ],
    target: '半导体材料 · 合金与复合材料 · 功能薄膜 · 绿色合成革',
  },
];

const TRAFFIC = [
  { icon: '🚄', t: '高铁', d: '30 分钟到温州 · 1.5 小时到杭州 · 2.5 小时到上海' },
  { icon: '🛣️', t: '高速', d: '金丽温高速贯穿全区，丽龙高速连通域内' },
  { icon: '✈️', t: '机场', d: '丽水机场 2025 年 7 月在经开区通航，辖区企业 15 分钟车程；已开北京、上海、深圳、广州、贵阳、重庆、成都等 15+ 航线' },
  { icon: '🚢', t: '水运', d: '经水腊公路直达千吨级腊口港区，水路联通温州港' },
];

const MONEY = [
  { k: '30 亿', v: '绿色产业母基金' },
  { k: '10 支', v: '下设子基金' },
  { k: '86.82 亿', v: '基金总规模' },
  { k: '32 个', v: '母基金已签约项目' },
  { k: '42.88 亿', v: '协议总投资' },
  { k: '近 300 亿', v: '撬动社会资本' },
];

const SUPPORT = [
  '土地储备充足，可满足各类产业项目用地需求',
  '在宁波、上海布局产业飞地，便于拓展市场、对接资源',
  '国际会展中心、北师大丽水实验学校、华师大附属丽水学校、第一人民医院、全民健身中心',
  '引进复旦大学、杭州电子科技大学等科研平台；丽水首家技师学院',
  '全国技工院校首家全产业半导体工匠学院；全省首批"产教融合示范基地"',
  '社区党群服务中心：党建、政务、人才、生活一体化服务',
];

const WHO = [
  '手里有想扩产、想搬迁、想新建基地的企业资源',
  '商会、协会、校友会、产业联盟的负责人或骨干',
  '投资机构、产业园运营商、企业服务机构的从业者',
  '熟悉本地产业、愿意做产业对接的退休干部与行业专家',
];

const DUTY = [
  '把符合四大产业方向的企业线索推荐给园区',
  '协助组织企业到丽水实地考察',
  '在双方之间传递信息，推动项目进入实质洽谈',
];

const GAIN = [
  '平台招商信息优先获取，项目线索优先对接',
  '进入招商大使专属对接群，与园区招商部门直接沟通',
  '平台个人主页与专题页展示（自愿公开时）',
  '项目落地后的激励：按落地情况一事一议，以正式协议为准',
];

export async function renderLishui(ctx) {
  let stats = { goal: 100, total: 0, approved: 0, pending: 0, waitlist: 0, remaining: 100 };
  try {
    const r = await api.get('/api/ambassador/stats');
    if (r && r.goal) stats = r;
  } catch {
    /* 拿不到就用默认值，不阻塞页面 */
  }

  const pct = Math.min(100, Math.round(((stats.approved || 0) / (stats.goal || 100)) * 100));

  const indHtml = INDUSTRIES.map(
    (i) => `<div class="ls-card">
      <div class="ls-card-h">
        <span class="ls-card-ico">${i.icon}</span>
        <span class="ls-card-n">${ui.esc(i.name)}</span>
      </div>
      <div class="ls-card-pos">${ui.esc(i.pos)}</div>
      <div class="ls-badges">${i.badges.map((b) => `<span class="ls-badge">${ui.esc(b)}</span>`).join('')}</div>
      <ul class="ls-ul">${i.facts.map((f) => `<li>${ui.esc(f)}</li>`).join('')}</ul>
      <div class="ls-target"><b>招引方向</b>${ui.esc(i.target)}</div>
    </div>`,
  ).join('');

  const html = `<div class="page ls-page">
    <div class="ls-hero">
      <div class="ls-hero-badge">🏭 国家级经济技术开发区</div>
      <h1 class="ls-hero-t">丽水经济技术开发区</h1>
      <div class="ls-hero-sub">浙西南中心城市 ·「一脉三城」战略中的智创南城</div>
      <div class="ls-hero-keys">
        <span>半导体</span><span>健康医药</span><span>成套装备</span><span>新材料</span>
      </div>
      <div class="ls-hero-d">
        1993 年设立为省级经济开发区，2014 年升级为国家级经济技术开发区。
        面向全国招引四大产业方向的企业到丽水投资建厂。
      </div>
      <div class="ls-hero-stats">
        <div><b>44</b><span>半导体项目</span></div>
        <div><b>百亿</b><span>2025 年规上产值</span></div>
        <div><b>30 亿</b><span>产业母基金</span></div>
        <div><b>1.5h</b><span>高铁到杭州</span></div>
      </div>
      <div class="ls-hero-cta">
        <button class="btn btn-primary" id="ls-go-amb" type="button">报名招商大使</button>
        <a class="btn" href="#/list/invest">看全部招商信息</a>
      </div>
    </div>

    <h2 class="ls-h2">重点招引四大产业</h2>
    <div class="ls-grid">${indHtml}</div>

    <h2 class="ls-h2">交通区位</h2>
    <div class="ls-list">
      ${TRAFFIC.map(
        (x) => `<div class="ls-row">
          <span class="ls-row-ico">${x.icon}</span>
          <span class="ls-row-body"><b>${ui.esc(x.t)}</b>${ui.esc(x.d)}</span>
        </div>`,
      ).join('')}
    </div>

    <h2 class="ls-h2">资金与要素保障</h2>
    <div class="ls-money">
      ${MONEY.map((m) => `<div class="ls-money-item"><b>${ui.esc(m.k)}</b><span>${ui.esc(m.v)}</span></div>`).join('')}
    </div>
    <div class="card card-pad mt12">
      <ul class="ls-ul">${SUPPORT.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
    </div>

    <div class="ls-amb" id="ls-amb">
      <div class="ls-amb-h">
        <span class="ls-amb-tag">全国招募</span>
        <h2 class="ls-amb-t">招商大使 100 人</h2>
        <div class="ls-amb-d">
          把身边想扩产、想建基地的企业，对接到丽水。你提供线索，园区负责洽谈落地。
        </div>
        <div class="ls-progress">
          <div class="ls-progress-bar"><i style="width:${pct}%"></i></div>
          <div class="ls-progress-txt">
            已确认 <b>${stats.approved || 0}</b> / ${stats.goal || 100} 人${
              stats.pending ? ` ·  ${stats.pending} 人待确认` : ''
            }${
              stats.remaining > 0
                ? ` ·  还剩 <b>${stats.remaining}</b> 个名额`
                : ' ·  本期名额已满，可报名候补'
            }
          </div>
        </div>
      </div>

      <div class="ls-three">
        <div class="ls-col">
          <div class="ls-col-t">👤 谁能做</div>
          <ul class="ls-ul">${WHO.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="ls-col">
          <div class="ls-col-t">🤝 做什么</div>
          <ul class="ls-ul">${DUTY.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="ls-col">
          <div class="ls-col-t">🎁 你能得到</div>
          <ul class="ls-ul">${GAIN.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="card card-pad mt16">
        <div class="strong mb8">填写报名信息</div>
        <div class="ls-form">
          <div class="ls-field"><label>姓名 <i>*</i></label><input class="input" id="amb-name" maxlength="20" placeholder="怎么称呼你"></div>
          <div class="ls-field"><label>手机 <i>*</i></label><input class="input" id="amb-phone" inputmode="numeric" maxlength="20" placeholder="方便招商部门联系你"></div>
          <div class="ls-field"><label>所在城市</label><input class="input" id="amb-city" maxlength="20" placeholder="如 杭州"></div>
          <div class="ls-field"><label>单位 / 身份</label><input class="input" id="amb-org" maxlength="40" placeholder="公司、商会、机构或职务"></div>
          <div class="ls-field"><label>主要行业</label><input class="input" id="amb-ind" maxlength="20" placeholder="如 半导体、医药、装备"></div>
          <div class="ls-field"><label>微信（选填）</label><input class="input" id="amb-wx" maxlength="30" placeholder="便于加群"></div>
        </div>
        <div class="ls-field mt8">
          <label>你手上的资源（选填）</label>
          <textarea class="input" id="amb-res" rows="3" maxlength="500"
            placeholder="例如：认识 5 家想扩产的汽车零部件厂，2 家在做半导体材料"></textarea>
        </div>
        <div class="tiny dim mt8" id="amb-hint">提交后我们会在 3 个工作日内联系你，确认合作方式。</div>
        <button class="btn btn-primary btn-block mt12" id="amb-submit" type="button">提交报名</button>
        <div class="tiny dim center mt8">报名免费。项目落地后的激励按实际情况另行商定，以正式协议为准。</div>
      </div>
    </div>

    <h2 class="ls-h2">对接方式</h2>
    <div class="card card-pad">
      <div class="small">有意向到丽水投资建厂的企业，或想推荐企业的招商大使，可通过以下方式联系：</div>
      <ul class="ls-ul mt8">
        <li>在本页下方报名招商大使，由平台转接园区招商部门</li>
        <li>在「政府招商」分类页对应信息下留言</li>
        <li>建议提供：拟投项目与产品、投资规模、用地或厂房需求、预计投产时间</li>
      </ul>
      <div class="row gap8 mt12">
        <a class="btn btn-primary" href="#/list/invest">看招商信息</a>
        <a class="btn" href="#/contact">联系我们</a>
      </div>
    </div>

    <div class="tiny dim center mt24" style="line-height:1.7">
      本页信息整理自丽水经济技术开发区公开介绍材料，<br>
      具体产业政策、用地指标与配套条件以园区管委会正式口径为准。
    </div>
  </div>`;

  return {
    title: '丽水经开区招商',
    content: html,
    showBack: true,
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      // 头图 CTA → 滚到报名区（不能改 hash，否则会跳路由）
      $('#ls-go-amb')?.addEventListener('click', () => {
        $('#ls-amb')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      const hint = $('#amb-hint');
      const say = (text, color) => {
        if (!hint) return;
        hint.textContent = text;
        hint.style.color = color || '';
      };

      $('#amb-submit')?.addEventListener('click', async () => {
        const btn = $('#amb-submit');
        if (btn && btn.disabled) return;
        const payload = {
          name: ($('#amb-name')?.value || '').trim(),
          phone: ($('#amb-phone')?.value || '').trim(),
          city: ($('#amb-city')?.value || '').trim(),
          org: ($('#amb-org')?.value || '').trim(),
          industry: ($('#amb-ind')?.value || '').trim(),
          wechat: ($('#amb-wx')?.value || '').trim(),
          resources: ($('#amb-res')?.value || '').trim(),
          source: 'lishui-topic',
        };
        if (!payload.name) return say('请填写姓名', '#c0392b');
        if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
          return say('请填写 11 位手机号', '#c0392b');
        }
        if (btn) {
          btn.disabled = true;
          btn.textContent = '提交中…';
        }
        try {
          const r = await api.post('/api/ambassador', payload);
          const st = r?.stats || {};
          if (r?.updated) {
            say('信息已更新，我们会尽快联系你', '#0e8f5f');
          } else if (r?.status === 'waitlist') {
            say('本期名额已满，你已进入候补名单，有名额释放会优先联系你', '#b45309');
          } else {
            say('报名成功，我们会在 3 个工作日内联系你', '#0e8f5f');
          }
          if (st.goal) {
            const p2 = Math.min(100, Math.round(((st.approved || 0) / st.goal) * 100));
            const bar = root.querySelector('.ls-progress-bar > i');
            if (bar) bar.style.width = p2 + '%';
            const txt = root.querySelector('.ls-progress-txt');
            if (txt) {
              txt.innerHTML =
                `已确认 <b>${st.approved || 0}</b> / ${st.goal} 人` +
                (st.pending ? ` ·  ${st.pending} 人待确认` : '') +
                (st.remaining > 0
                  ? ` ·  还剩 <b>${st.remaining}</b> 个名额`
                  : ' ·  本期名额已满，可报名候补');
            }
          }
          ui.toast('报名已提交', 'ok');
          if (btn) btn.textContent = '已提交';
        } catch (err) {
          say(err.message || '提交失败，请稍后重试', '#c0392b');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '提交报名';
          }
        }
      });
    },
  };
}
