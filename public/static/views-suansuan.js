/**
 * 算力服务器投资 · 代理项目专题（#/suansuan）
 *
 * 项目：中算控股（浙江）× 硅普科技「算力时代 · 本地 AI 产业共生」
 * 资料口径：
 *   ① 推介材料《算力时代_本地AI产业共生（硅普科技）(2).pdf》（2026/10）
 *   ② 《算力设备采购合同》样本（出卖人：海南中算域芯科技有限公司，合同编号 ZSGP-CG-____）
 *   ③ 《算力芯片托管运营协议》样本（受托方：硅普科技（贵阳）有限公司，协议编号 GPKJ-TG-____）
 *
 * 注意：页面只做项目信息介绍，不构成投资建议、要约或收益承诺；
 *      合同条款、价格与归属以双方正式签署的文件为准。
 */
import * as ui from './ui.js';
import { api } from './api.js';

const UNIT_PRICE = 150000; // 元 / 卡（合作投入）
const MONTHLY_RENT = 7500; // 元 / 卡 / 月（每月回报）
const fmtMoney = (n) => Number(n || 0).toLocaleString('zh-CN');

const CONTACT_ABOUT = encodeURIComponent('我想了解【算力服务器投资】（中算控股 × 硅普科技）');

/* 合同要点（摘自两份合同样本） */
const PURCHASE_POINTS = [
  '出卖人（甲方）：海南中算域芯科技有限公司；买受人（乙方）：投资人。标的为显卡（不含配套件），全新正品、来源合法。',
  '以单卡为最小销售单位，每张卡所有权完整、单独归乙方；不与他人共同出资购买同一张卡，不拆分单卡所有权。',
  '付款：合同签署后按约定期限一次性付清；甲方收款后 60 个工作日内开具 13% 增值税专用发票。',
  '交付：付款完成日起 60 个工作日内完成采购、到货、上架部署并出具《设备交付确认书》（载明型号、序列号、数量）。',
  '所有权自付清全部价款且验收合格之日起归乙方；质保期 36 个月（自验收合格之日起算）。',
  '甲方逾期交付：每日按设备总价 0.05% 支付违约金；逾期超 30 个工作日，乙方可解除合同，甲方 15 个工作日内全额退款并支付违约金。',
  '合同明确：本合同属于设备买卖合同，乙方取得的是硬件设备所有权，不是理财产品、基金、债权、收益权凭证，不构成理财、集合投资、资金募集。',
];

const HOSTING_POINTS = [
  '委托方（甲方）：投资人；受托方（乙方）：硅普科技（贵阳）有限公司（统一社会信用代码 91520115MAKK129F23）。',
  '托管期限 3 年：甲方将自有算力芯片委托乙方提供机房托管、算力调度运营服务。',
  '托管期内芯片所有权归甲方；乙方享有占有、运维及算力调度使用权，不得对设备设置抵押、质押等担保物权。',
  '乙方承担机房租金、电费、带宽、运维人力全部运营成本；建立独立台账，与自有及其他客户资产区分，不发生混同。',
  '费用：乙方每月向甲方支付 7,500 元/卡，其中设备租金 5,000 元/月 + 运营协作费 2,500 元/月，按月结算并依法开票（甲方为自然人时由乙方代扣代缴个税后支付净额）。',
  '乙方逾期付款：每逾期一日按应付未付金额 0.05% 计违约金；逾期超 30 日，甲方有权解除协议、要求返还芯片并主张损失赔偿。',
  '乙方擅自出售、抵押、处分托管芯片：按芯片采购原价 100% 支付违约金，并赔偿全部实际损失；保管/运维原因造成毁损灭失按采购原价赔偿。',
  '三年托管期届满之日起，芯片所有权归附件一列明的对应子公司所有，无需另付芯片转让价款；乙方于届满后 15 个工作日内配合办理资产移交并出具《资产移交确认书》。',
];

/* 每周/年租金测算（按合同：7,500 元/月） */
const TABLE = [
  ['设备型号', '英伟达 Pro6000 推理芯片（显卡）'],
  ['市场零售价', '约 18 万元 / 卡'],
  ['合作投入', '15 万元 / 卡（成本价供卡）'],
  ['每月回报', '7,500 元 / 卡 / 月（设备租金 5,000 + 运营协作费 2,500）'],
  ['租金发放', '次月 20 号发放租金'],
  ['年租金', '9 万元 / 卡（7,500 × 12）'],
  ['3 年合同期累计', '27 万元 / 卡（7,500 × 36）'],
  ['三年期满', '芯片所有权归附件一列明的对应子公司（无需另付转让价款）'],
  ['合同期限', '3 年合同结束（采购合同 + 托管运营协议，两份独立合同）'],
];

const TIERS = [
  { name: '一级分公司', cards: '192 张卡', note: '门槛最高' },
  { name: '二级分公司', cards: '96 张卡', note: '中等门槛' },
  { name: '三级分公司', cards: '48 张卡', note: '入门门槛' },
];

const BIZ = [
  { icon: '🖥️', name: '算力服务 API', desc: '标准化 API 调用，按 Token 计费，即用即取，支持 100+ 主流大模型。' },
  { icon: '⚡', name: '推理加速引擎', desc: '自研引擎使单卡吞吐量提升 2–3 倍，兼容主流开源框架，支持本地私有化部署。' },
  { icon: '🧠', name: '模型即服务 MaaS', desc: '面向企业的垂直 AGI 定制：行业知识库与大模型微调，覆盖政务、金融、制造场景。' },
];

const MILESTONES = [
  { y: '2024–2025', t: '起步阶段', d: '建立 Pro6000 采购渠道，自研推理模型与加速引擎。' },
  { y: '2026', t: '落地阶段', d: '贵阳贵安机房落地，首个算力中心与南京 OPC 产业园投运；已落地 5 家分公司（郑州、西安、重庆、贵阳、南京）。' },
  { y: '2027', t: '战略目标', d: '算力规模突破 5000 张卡；海外出口占比 30%（越南、马来西亚等）；15 家分公司网络；5 个 OPC 产业园投运、250+ 入驻企业。' },
];

/** 咨询 / 留资表单（底部弹层） */
function openSuansuanLeadForm() {
  const old = document.getElementById('ss-lead-mask');
  if (old) old.remove();
  const mask = document.createElement('div');
  mask.id = 'ss-lead-mask';
  mask.className = 'fz-mask';
  mask.innerHTML = `<div class="fz-sheet" role="dialog" aria-modal="true">
    <div class="fz-sheet-h">
      <span class="fz-sheet-t">📝 留言咨询 · 算力服务器投资</span>
      <button class="fz-sheet-x" type="button" aria-label="关闭">✕</button>
    </div>
    <div class="fz-field"><label>您的称呼 <i>*</i></label>
      <input class="input" id="ss-name" maxlength="20" placeholder="请填写姓名 / 称呼"></div>
    <div class="fz-field"><label>联系电话 <i>*</i></label>
      <input class="input" id="ss-phone" inputmode="tel" maxlength="20" placeholder="手机号 / 微信同号"></div>
    <div class="fz-field"><label>单位 / 公司（选填）</label>
      <input class="input" id="ss-company" maxlength="60" placeholder="如：杭州某某科技有限公司"></div>
    <div class="fz-field"><label>意向方向</label>
      <select class="input" id="ss-intent">
        <option value="single-card">单卡采购托管（合作投入 15 万元/卡）</option>
        <option value="branch">区域分公司合作（48 / 96 / 192 张卡）</option>
        <option value="other">其他 / 想先了解</option>
      </select></div>
    <div class="fz-field"><label>意向卡数（选填）</label>
      <input class="input" id="ss-cards" inputmode="numeric" maxlength="7" placeholder="如：1 张 / 48 张"></div>
    <div class="fz-field"><label>备注（选填）</label>
      <textarea class="input" id="ss-message" rows="3" maxlength="500" placeholder="想了解的问题，如：合同样本、付款节点、托管周期"></textarea></div>
    <div class="fz-sheet-err" id="ss-err"></div>
    <button class="btn btn-primary btn-block mt12" id="ss-submit" type="button">提交咨询</button>
    <div class="fz-tip center mt8">提交后我们会在 1 个工作日内与您联系；信息仅用于项目对接</div>
  </div>`;
  document.body.appendChild(mask);
  const close = () => mask.remove();
  const say = (msg, color) => {
    const e = mask.querySelector('#ss-err');
    if (!e) return;
    e.textContent = msg || '';
    e.style.color = color || '';
  };
  mask.querySelector('.fz-sheet-x')?.addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
  const btn = mask.querySelector('#ss-submit');
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    const name = String(mask.querySelector('#ss-name')?.value || '').trim();
    const phone = String(mask.querySelector('#ss-phone')?.value || '').trim();
    const digits = phone.replace(/[^\d]/g, '');
    if (!name) return say('请填写您的称呼', '#c0392b');
    if (digits.length < 7 || digits.length > 15) return say('请填写有效的联系电话', '#c0392b');
    const cardsRaw = String(mask.querySelector('#ss-cards')?.value || '').replace(/[^\d]/g, '');
    const body = {
      name,
      phone,
      company: String(mask.querySelector('#ss-company')?.value || '').trim(),
      intent: String(mask.querySelector('#ss-intent')?.value || 'single-card'),
      cards: cardsRaw ? Number(cardsRaw) : 0,
      message: String(mask.querySelector('#ss-message')?.value || '').trim(),
      source: 'suansuan-page',
    };
    btn.disabled = true;
    btn.textContent = '提交中…';
    say('正在提交…');
    try {
      const r = await api.post('/api/suansuan/lead', body);
      ui.toast(r.message || '已提交', 'ok');
      const sheet = mask.querySelector('.fz-sheet');
      if (sheet) {
        sheet.innerHTML = `<div class="fz-ok">
          <div class="fz-ok-ico">✅</div>
          <div class="fz-ok-t">咨询已提交</div>
          <div class="fz-ok-d">${ui.esc(r.message || '我们会在 1 个工作日内与您联系')}</div>
          <button class="btn btn-primary btn-block mt12" type="button" id="ss-ok-close">好的</button>
        </div>`;
        sheet.querySelector('#ss-ok-close')?.addEventListener('click', close);
      }
    } catch (err) {
      say(err.message || '提交失败，请稍后重试', '#c0392b');
      btn.disabled = false;
      btn.textContent = '提交咨询';
    }
  });
}


/** 咨询表单（原「立即购买」）：填写意向数量与联系方式 → 提交后自动生成合同并发送到邮箱 */
function openSuansuanBuyForm(cards = 1) {
  const old = document.getElementById('ss-lead-mask');
  if (old) old.remove();
  const qty = Math.max(1, Math.min(100000, Math.floor(Number(cards) || 1)));
  const mask = document.createElement('div');
  mask.id = 'ss-lead-mask';
  mask.className = 'fz-mask';
  mask.innerHTML = `<div class="fz-sheet" role="dialog" aria-modal="true">
    <div class="fz-sheet-h">
      <span class="fz-sheet-t">📞 咨询 · 算力服务器投资</span>
      <button class="fz-sheet-x" type="button" aria-label="关闭">✕</button>
    </div>
    <div class="fz-field"><label>意向数量（张卡）<i>*</i></label>
      <input class="input" id="ss-b-qty" type="number" inputmode="numeric" min="1" max="100000" value="${qty}"></div>
    <div class="ss-buy-calc" style="margin-top:8px">
      <div class="ss-buy-cell"><span>合作金额</span><b id="ss-b-amount">${fmtMoney(UNIT_PRICE * qty)} 元</b></div>
      <div class="ss-buy-cell"><span>每月回报</span><b id="ss-b-monthly" class="ss-monthly">${fmtMoney(MONTHLY_RENT * qty)} 元</b></div>
    </div>
    <div class="ss-buy-rules">
      <span class="ss-rule">📅 次月 20 号发放租金</span>
      <span class="ss-rule">📄 3 年合同结束</span>
    </div>
    <div class="fz-field"><label>您的称呼 <i>*</i></label>
      <input class="input" id="ss-name" maxlength="20" placeholder="请填写姓名 / 称呼（写入合同乙方）"></div>
    <div class="fz-field"><label>联系电话 <i>*</i></label>
      <input class="input" id="ss-phone" inputmode="tel" maxlength="20" placeholder="手机号 / 微信同号"></div>
    <div class="fz-field"><label>接收合同的邮箱 <i>*</i></label>
      <input class="input" id="ss-email" type="email" inputmode="email" maxlength="80" placeholder="如 name@example.com（合同将发到这里）"></div>
    <div class="fz-field"><label>身份证号 / 统一社会信用代码（选填，写入合同乙方）</label>
      <input class="input" id="ss-idno" maxlength="20" placeholder="18 位身份证号 / 统一社会信用代码"></div>
    <div class="fz-field"><label>联系地址（选填）</label>
      <input class="input" id="ss-address" maxlength="80" placeholder="住所 / 住址"></div>
    <div class="fz-field"><label>单位 / 公司（选填）</label>
      <input class="input" id="ss-company" maxlength="60" placeholder="如：杭州某某科技有限公司"></div>
    <div class="fz-field"><label>备注（选填）</label>
      <textarea class="input" id="ss-message" rows="2" maxlength="300" placeholder="如：什么时候方便联系、付款方式咨询"></textarea></div>
    <div class="fz-sheet-err" id="ss-err"></div>
    <button class="btn btn-primary btn-block mt12" id="ss-submit" type="button" style="font-weight:800">提交咨询 · 自动生成合同</button>
    <div class="fz-tip center mt8">提交后自动生成《算力设备采购合同》《算力芯片托管运营协议》并发送到您的邮箱；最终以双方正式签署的书面合同为准</div>
  </div>`;
  document.body.appendChild(mask);
  const close = () => mask.remove();
  const say = (msg, color) => {
    const e = mask.querySelector('#ss-err');
    if (!e) return;
    e.textContent = msg || '';
    e.style.color = color || '';
  };
  mask.querySelector('.fz-sheet-x')?.addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });

  const qEl = mask.querySelector('#ss-b-qty');
  const refresh = () => {
    const n = Math.max(1, Math.min(100000, Math.floor(Number(qEl?.value || 0)) || 1));
    const a = mask.querySelector('#ss-b-amount');
    const m = mask.querySelector('#ss-b-monthly');
    if (a) a.textContent = `${fmtMoney(UNIT_PRICE * n)} 元`;
    if (m) m.textContent = `${fmtMoney(MONTHLY_RENT * n)} 元`;
    return n;
  };
  qEl?.addEventListener('input', refresh);
  qEl?.addEventListener('change', () => { const n = refresh(); if (qEl) qEl.value = String(n); });

  const btn = mask.querySelector('#ss-submit');
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    const qtyV = refresh();
    const name = String(mask.querySelector('#ss-name')?.value || '').trim();
    const phone = String(mask.querySelector('#ss-phone')?.value || '').trim();
    const email = String(mask.querySelector('#ss-email')?.value || '').trim();
    const digits = phone.replace(/[^\d]/g, '');
    if (!name) return say('请填写您的称呼', '#c0392b');
    if (digits.length < 7 || digits.length > 15) return say('请填写有效的联系电话', '#c0392b');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('请填写正确的邮箱（用于接收合同）', '#c0392b');
    const body = {
      qty: qtyV,
      name,
      phone,
      email,
      idNo: String(mask.querySelector('#ss-idno')?.value || '').trim(),
      address: String(mask.querySelector('#ss-address')?.value || '').trim(),
      company: String(mask.querySelector('#ss-company')?.value || '').trim(),
      message: String(mask.querySelector('#ss-message')?.value || '').trim(),
      source: 'suansuan-page',
    };
    btn.disabled = true;
    btn.textContent = '合同生成中…';
    say('正在生成合同并发送邮件…');
    try {
      const r = await api.post('/api/suansuan/order', body);
      ui.toast(r.message || '咨询已提交，合同已生成', 'ok');
      const sheet = mask.querySelector('.fz-sheet');
      if (sheet) {
        const mailLine = r.emailSent
          ? `✅ 合同已发送至邮箱 <b>${ui.esc(r.email)}</b>`
          : `⚠️ ${ui.esc(r.emailNote || '邮件未发出，可稍后在合同页重新发送')}`;
        sheet.innerHTML = `<div class="fz-ok">
          <div class="fz-ok-ico">✅</div>
          <div class="fz-ok-t">咨询已提交 · 合同已生成</div>
          <div class="fz-ok-d" style="text-align:left">
            <div>订单号：<b>${ui.esc(r.orderNo || '')}</b></div>
            <div>意向数量：<b>${ui.esc(String(r.cards || ''))}</b> 张 · 合作金额：<b>${fmtMoney(r.amount)}</b> 元</div>
            <div>每月回报：<b>${fmtMoney(r.monthlyReturn)}</b> 元（次月 20 号发放租金 · 3 年合同结束）</div>
            <div style="margin-top:6px">${mailLine}</div>
          </div>
          <a class="btn btn-primary btn-block mt12" href="${ui.esc(r.contractUrl || '#/my-contracts')}" style="text-decoration:none;text-align:center" id="ss-ok-view">📄 查看合同</a>
          <button class="btn btn-block mt8" type="button" id="ss-ok-close">好的</button>
        </div>`;
        sheet.querySelector('#ss-ok-close')?.addEventListener('click', close);
        sheet.querySelector('#ss-ok-view')?.addEventListener('click', close);
      }
    } catch (err) {
      say(err.message || '提交失败，请稍后重试', '#c0392b');
      btn.disabled = false;
      btn.textContent = '提交咨询 · 自动生成合同';
    }
  });
}

/** 查阅合同范本（从服务端取模板 HTML，弹层阅读） */
let _ssTplCache = null;
async function openContractTemplate(key) {
  try {
    if (!_ssTplCache) {
      const r = await api.get('/api/suansuan/contracts');
      _ssTplCache = (r && r.templates) || {};
    }
    const t = _ssTplCache[key];
    if (!t) {
      ui.toast('合同范本加载失败', 'err');
      return;
    }
    ui.openSheet({
      title: `📖 ${t.title} · 范本`,
      className: 'ss-doc-sheet',
      content: `<div class="ss-doc-read">${t.html}<div class="ss-note" style="margin-top:10px">以上为合同范本（空白模板）；咨询时系统会按您的信息自动填写并生成合同，最终以双方正式签署的书面合同为准。</div></div>`,
    });
  } catch (err) {
    ui.toast(err.message || '加载失败', 'err');
  }
}

export function renderSuansuan(ctx, query = {}) {
  const autoBuy = ['1', 'true'].includes(String((query && (query.consult || query.buy)) || ''));
  const html = `<div class="page ss-page">

    <!-- Hero -->
    <div class="ss-hero">
      <div class="ss-hero-badge">⚡ 代理项目 · 中算控股 × 硅普科技</div>
      <div class="ss-hero-t">算力服务器投资</div>
      <div class="ss-hero-s">
        算力时代 · 本地 AI 产业共生：买卡 + 托管，按月收租，3 年闭口合同。<br>
        以英伟达 Pro6000 推理芯片为核心引擎，从芯片采购、算力部署到 Token 级服务交付。
      </div>
      <div class="ss-hero-tags">
        <span>Pro6000 推理芯片</span><span>15 万元 / 卡</span><span>每月回报 7,500 元 / 卡</span><span>3 年合同结束</span>
      </div>
      <button class="ss-hero-share js-ss-share" type="button">📤 分享给客户（文字 + 小程序）</button>
    </div>

    <!-- 核心数字 -->
    <div class="ss-stats">
      <div class="ss-stat"><b>15<span>万元</span></b><i>合作投入 / 卡</i></div>
      <div class="ss-stat"><b>7,500<span>元</span></b><i>每月回报 / 卡</i></div>
      <div class="ss-stat"><b>9<span>万元</span></b><i>年租金 / 卡</i></div>
      <div class="ss-stat"><b>3<span>年</span></b><i>3 年合同结束</i></div>
    </div>
    <div class="ss-note">
      以上为项目方推介材料及合同样本口径：市场零售价约 18 万元/卡，合作投入 15 万元/卡（成本价供卡）；每月回报 7,500 元/卡，年租金 9 万元/卡；次月 20 号发放租金；3 年合同结束。
      具体价格、数量、租金及期满归属以正式签署的合同为准。
    </div>

    <!-- 咨询 -->
    <div class="ss-buy" id="ss-buy">
      <div class="ss-buy-h">
        <div class="ss-buy-t">📞 咨询算力服务器投资</div>
        <div class="ss-buy-unit">合作投入 15 万元 / 卡</div>
      </div>
      <div class="ss-buy-row">
        <div class="ss-buy-label">意向数量</div>
        <div class="ss-buy-qty">
          <button class="ss-qty-btn" id="ss-qty-minus" type="button" aria-label="减少">−</button>
          <input class="input ss-qty-input" id="ss-qty" type="number" inputmode="numeric" min="1" max="100000" value="1" />
          <button class="ss-qty-btn" id="ss-qty-plus" type="button" aria-label="增加">＋</button>
          <span class="ss-qty-unit">张卡</span>
        </div>
      </div>
      <div class="ss-buy-calc">
        <div class="ss-buy-cell"><span>合作金额</span><b id="ss-amount">150,000 元</b></div>
        <div class="ss-buy-cell"><span>每月回报</span><b id="ss-monthly" class="ss-monthly">7,500 元</b></div>
      </div>
      <div class="ss-buy-rules">
        <span class="ss-rule">📅 次月 20 号发放租金</span>
        <span class="ss-rule">📄 3 年合同结束</span>
      </div>
      <button class="btn btn-primary btn-block mt12" id="ss-buy-btn" type="button" style="font-weight:800">📞 立即咨询 · 自动生成合同</button>
      <div class="ss-buy-share">
        <button class="ss-copy-link" id="ss-copy-buy-link" type="button">🔗 复制咨询链接</button>
        <span class="ss-buy-share-tip">发给客户，打开直接进入咨询</span>
      </div>
    </div>

    <!-- 合作模式 -->
    <div class="ss-sec-t">🧩 合作模式：买卡 → 托管 → 按月收租</div>
    <div class="ss-sec-d">设备买卖与托管运营是两份相互独立的合同：一份买断硬件所有权，一份委托机房托管与算力运营。</div>
    <div class="ss-steps">
      <div class="ss-step">
        <div class="ss-step-no">01</div>
        <div>
          <div class="ss-step-t">签《算力设备采购合同》· 买断显卡所有权</div>
          <div class="ss-step-d">与海南中算域芯科技有限公司签署：全新正品 Pro6000 显卡，单卡独立所有权，质保 36 个月，开具 13% 增值税专用发票。</div>
        </div>
      </div>
      <div class="ss-step">
        <div class="ss-step-no">02</div>
        <div>
          <div class="ss-step-t">签《算力芯片托管运营协议》· 3 年托管</div>
          <div class="ss-step-d">与硅普科技（贵阳）有限公司签署：机房托管、设备日常运维、故障处理、算力调度；机房租金、电费、带宽、运维人力全部运营成本由受托方承担。</div>
        </div>
      </div>
      <div class="ss-step">
        <div class="ss-step-no">03</div>
        <div>
          <div class="ss-step-t">按月收租 · 三年期满资产移交</div>
          <div class="ss-step-d">每月 7,500 元/卡（设备租金 5,000 + 运营协作费 2,500），按月结算；三年托管期届满，芯片所有权归合同附件一列明的对应子公司，无需另付转让价款。</div>
        </div>
      </div>
    </div>

    <!-- 每卡测算 -->
    <div class="ss-sec-t">📊 每卡测算（按合同口径）</div>
    <div class="ss-table-wrap">
      <table class="ss-table">
        <thead><tr><th>项目</th><th>口径</th></tr></thead>
        <tbody>
          ${TABLE.map(([k, v]) => `<tr><td>${ui.esc(k)}</td><td>${ui.esc(v)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="ss-note">
      测算基于合同样本条款与推介材料，为税前口径、不含税费；收益来源于受托方按月支付的设备租金及运营协作费，不构成保本保收益承诺。
    </div>

    <!-- 区域分公司计划 -->
    <div class="ss-sec-t">🏙️ 区域分公司计划（面向想做区域运营的伙伴）</div>
    <div class="ss-sec-d">一市一家，算力收入 100% 归分公司，自主定价；1000 张卡成为固定资产，期满显卡归分公司。</div>
    <div class="ss-tiers">
      ${TIERS.map((t) => `<div class="ss-tier"><div class="ss-tier-name">${ui.esc(t.name)}</div><b>${ui.esc(t.cards)}</b><i>${ui.esc(t.note)}</i></div>`).join('')}
    </div>
    <div class="ss-note">三级投入门槛：一级 192 张卡 / 二级 96 张卡 / 三级 48 张卡（推介材料口径）。</div>

    <!-- 公司与业务 -->
    <div class="ss-sec-t">🏢 中算控股 × 硅普科技</div>
    <div class="ss-sec-d">
      中算控股（浙江）是一家专注于 AI 推理算力基础设施的科技型企业，以英伟达 Pro6000 推理芯片为核心引擎，
      从芯片采购、算力部署到 Token 级服务交付，打造完整的推理算力产业链闭环。
    </div>
    <div class="ss-biz">
      ${BIZ.map((b) => `<div class="ss-biz-item"><b>${b.icon} ${ui.esc(b.name)}</b><span>${ui.esc(b.desc)}</span></div>`).join('')}
    </div>
    <div class="ss-biz" style="margin-top:8px">
      ${MILESTONES.map((m) => `<div class="ss-biz-item"><b>${ui.esc(m.y)} · ${ui.esc(m.t)}</b><span>${ui.esc(m.d)}</span></div>`).join('')}
    </div>

    <!-- 行业背景 -->
    <div class="ss-sec-t">📈 行业背景（推介材料口径）</div>
    <div class="ss-chips">
      <span class="ss-chip">中国日均 Token 调用量 140 万亿 · 两年增超 1400 倍</span>
      <span class="ss-chip">推理算力占比 52% · 首超训练</span>
      <span class="ss-chip">2026 全球推理芯片市场 1450 亿美元</span>
      <span class="ss-chip">国家算力基建投入超 4 万亿</span>
      <span class="ss-chip">2030 年 AI 人才缺口 2000 万</span>
      <span class="ss-chip">服务成本 5 年下降 1000 倍</span>
    </div>
    <div class="ss-note">以上数据引自项目方推介材料，仅供参考，不代表平台观点。</div>

    <!-- 合同要点 -->
    <div class="ss-sec-t">📄 两份主合同要点</div>
    <div class="ss-sec-d">以下为合同样本要点摘录；正式签署版本以双方书面合同及附件为准。</div>
    <div class="ss-doc-btns">
      <button class="ss-doc-btn" type="button" data-ss-doc="purchase">📖 查阅《算力设备采购合同》范本</button>
      <button class="ss-doc-btn" type="button" data-ss-doc="hosting">📖 查阅《算力芯片托管运营协议》范本</button>
    </div>

    <div class="ss-contract">
      <div class="ss-contract-h">
        <div class="ss-contract-t">《算力设备采购合同》</div>
        <span class="ss-contract-tag">买卖合同</span>
      </div>
      <div class="ss-contract-sub">出卖人：海南中算域芯科技有限公司 · 合同编号 ZSGP-CG-____</div>
      <ul>${PURCHASE_POINTS.map((p) => `<li>${ui.esc(p)}</li>`).join('')}</ul>
    </div>

    <div class="ss-contract">
      <div class="ss-contract-h">
        <div class="ss-contract-t">《算力芯片托管运营协议》</div>
        <span class="ss-contract-tag">托管运营服务</span>
      </div>
      <div class="ss-contract-sub">受托方：硅普科技（贵阳）有限公司 · 协议编号 GPKJ-TG-____</div>
      <ul>${HOSTING_POINTS.map((p) => `<li>${ui.esc(p)}</li>`).join('')}</ul>
    </div>

    <!-- 风险提示 -->
    <div class="ss-warn">
      <div class="ss-warn-t">⚠️ 风险提示与说明</div>
      <ul>
        <li>本项目为算力设备买卖 + 托管运营服务，<b>不是理财产品、基金、债权、收益权凭证，不构成理财、集合投资、资金募集</b>，也不构成保本保收益承诺。</li>
        <li>租金（设备租金 + 运营协作费）按月支付，依赖受托方持续经营与算力运营情况；若受托方逾期支付，可按合同约定主张违约金（每日 0.05%）及解除权。</li>
        <li>参与者需自行评估风险；不可抗力按合同与保险处理。设备价格、数量、租金、期满归属以正式合同及附件一《设备交付确认书》为准。</li>
        <li>本页内容整理自项目方推介材料与合同样本，仅作项目介绍，不构成投资建议。</li>
      </ul>
    </div>

    <!-- CTA -->
    <div class="ss-cta">
      <div class="ss-cta-t">想了解算力服务器投资？</div>
      <div class="ss-cta-d">可以咨询单卡采购托管，也可以聊区域分公司合作；留下联系方式，我们会在 1 个工作日内联系你，并帮你对接项目方获取正式资料与合同样本。</div>
      <button class="btn btn-primary btn-block mt12" id="ss-open-lead" type="button" style="font-weight:800">📝 留言咨询 · 留下联系方式</button>
      <a class="ss-cta-link" href="#/contact-us?topic=agency&about=${CONTACT_ABOUT}">在线留言 / 咨询代理合作 ›</a>
      <a class="ss-cta-link" href="#/my-contracts">📄 我的合同（登录后查看）›</a>
      <a class="ss-cta-link" href="#/agency">← 返回代理项目</a>
      <button class="ss-cta-share js-ss-share" id="ss-share-btn" type="button">📤 分享这个项目（文字 + 小程序）</button>
      <a class="ss-cta-link" href="#/steward">了解主理人 / 渠道合作 ›</a>
    </div>

    <div class="ss-foot">本页为代理项目「算力服务器投资」项目介绍 · 由小鱼来了整理</div>
  </div>`;

  return {
    title: '算力服务器投资 · 中算控股 × 硅普科技',
    content: html,
    showBack: true,
    mount(root) {
      root.querySelector('#ss-open-lead')?.addEventListener('click', openSuansuanLeadForm);

      /* 咨询面板：意向数量 → 合作金额 / 每月回报 联动 */
      const qtyEl = root.querySelector('#ss-qty');
      const amtEl = root.querySelector('#ss-amount');
      const monEl = root.querySelector('#ss-monthly');
      const readQty = () => {
        const n = Math.floor(Number(qtyEl?.value || 0));
        return Number.isFinite(n) && n > 0 ? Math.min(100000, n) : 1;
      };
      const refresh = () => {
        const n = readQty();
        if (amtEl) amtEl.textContent = `${fmtMoney(UNIT_PRICE * n)} 元`;
        if (monEl) monEl.textContent = `${fmtMoney(MONTHLY_RENT * n)} 元`;
      };
      qtyEl?.addEventListener('input', refresh);
      qtyEl?.addEventListener('change', () => { if (qtyEl) qtyEl.value = String(readQty()); refresh(); });
      root.querySelector('#ss-qty-minus')?.addEventListener('click', () => { if (qtyEl) qtyEl.value = String(Math.max(1, readQty() - 1)); refresh(); });
      root.querySelector('#ss-qty-plus')?.addEventListener('click', () => { if (qtyEl) qtyEl.value = String(Math.min(100000, readQty() + 1)); refresh(); });
      refresh();
      root.querySelector('#ss-buy-btn')?.addEventListener('click', () => openSuansuanBuyForm(readQty()));
      root.querySelector('#ss-copy-buy-link')?.addEventListener('click', async () => {
        const link = `${location.origin}${location.pathname}#/suansuan?consult=1`;
        const shareText = `算力服务器投资 · 中算控股 × 硅普科技\n英伟达 Pro6000 推理芯片：合作投入 15 万元/卡，每月回报 7,500 元/卡，次月 20 号发放租金，3 年合同结束。\n${link}\n小程序：小鱼来了（卢云电子名片）\n#小程序://小鱼来了/wxc65e6b2bb77fefa9?u=${encodeURIComponent(link)}`;
        try {
          await ui.copyText(shareText);
          ui.toast('咨询文字 + 小程序已复制，去微信粘贴发送', 'ok');
        } catch {
          ui.toast('复制失败，请手动复制：' + link, 'err');
        }
      });
      root.querySelectorAll('[data-ss-doc]').forEach((b) => b.addEventListener('click', () => openContractTemplate(b.dataset.ssDoc)));
      if (autoBuy) setTimeout(() => openSuansuanBuyForm(readQty()), 500);

      /* 分享：文字 + 小程序 */
      root.querySelectorAll('.js-ss-share').forEach((b) => b.addEventListener('click', async () => {
        try {
          const m = await import('./share.js');
          await m.openQuickShare({
            title: '算力服务器投资 · 中算控股 × 硅普科技',
            desc: '英伟达 Pro6000 推理芯片：合作投入 15 万元/卡，每月回报 7,500 元/卡，次月 20 号发放租金，3 年合同结束；咨询即自动生成合同。',
            url: `${location.origin}/#/suansuan`,
            tag: '代理项目',
          });
        } catch (err) {
          ui.toast(err.message || '分享失败', 'err');
        }
      }));
    },
  };
}

export default { renderSuansuan };
