/**
 * 小鱼来了 — 我要入驻 · 立即咨询（独立页 #/inquiry）
 *
 * 从丽水专题页拆出来的原因：
 *   专题页是「看」的地方，入驻咨询是「办事」的地方。
 *   混在一起时，一个想落地的企业主得先滚过十几个板块才找到表单；
 *   而且专题页的锚点滚动在手机上很容易滚偏。
 *
 * 所以这里只做一件事：把需求问清楚，交给园区招商部门。
 * 不做注册门槛（强制注册会劝退只想问一句的老板），
 * 只做 IP 限流 + 内容送检 + 同企业同手机去重。
 */
import * as ui from './ui.js';
import { api } from './api.js';

const INDUSTRY_CHOICES = ['半导体', '健康医药', '成套装备', '新材料', '其他'];

const INQ_INTENTS = [
  { id: 'land', name: '要土地自建' },
  { id: 'plant', name: '要标准/定制厂房' },
  { id: 'both', name: '两者都在看' },
];

/* 为什么值得填：把「填了能得到什么」摆在表单前面，比放在末尾有用 */
const VALUES = [
  { icon: '🏭', t: '按产业对接', d: '四大产业方向各有专人，不是丢进一个公共邮箱排队' },
  { icon: '📐', t: '地块与厂房清单', d: '按你的面积、层高、用电需求给到具体地块和厂房' },
  { icon: '💰', t: '政策与基金口径', d: '30 亿母基金、产业飞地、人才与产教政策，按项目情况说明' },
  { icon: '🚄', t: '实地考察安排', d: '看地块、看厂房、看交通配套，园区接待' },
];

export async function renderInquiry(ctx) {
  return {
    title: '我要入驻 · 立即咨询 · 小鱼来了',
    content: '<div class="page inq-page"><div class="inq-wrap" id="inq-root"></div></div>',
    async mount(root) {
      const host = root.querySelector('#inq-root');
      if (!host) return;

      host.innerHTML = `
        <a class="inq-back" href="#/lishui">‹ 返回丽水经开区专题</a>

        <div class="inq-hero">
          <span class="inq-hero-tag">丽水经济技术开发区</span>
          <h1 class="inq-hero-t">我要入驻 · 立即咨询</h1>
          <p class="inq-hero-d">
            想来丽水建厂？先把需求留下。填完之后，园区招商部门会按你的产业方向
            和用地/厂房需求对接。不用注册也能提交，联系信息只给招商部门看。
          </p>
        </div>

        <div class="inq-values">
          ${VALUES.map(
            (v) => `<div class="inq-value">
              <span class="inq-value-ico">${v.icon}</span>
              <div>
                <b>${ui.esc(v.t)}</b>
                <span>${ui.esc(v.d)}</span>
              </div>
            </div>`,
          ).join('')}
        </div>

        <h2 class="inq-h2">填写入驻需求</h2>
        <div class="card card-pad">
          <div class="inq-form">
            <div class="inq-field">
              <label>企业名称 <i>*</i></label>
              <input class="input" id="inq-company" maxlength="60" placeholder="营业执照上的名称">
            </div>
            <div class="inq-field">
              <label>联系人 <i>*</i></label>
              <input class="input" id="inq-name" maxlength="20" placeholder="怎么称呼你">
            </div>
            <div class="inq-field">
              <label>手机 <i>*</i></label>
              <input class="input" id="inq-phone" inputmode="numeric" maxlength="20" placeholder="方便招商部门联系你">
            </div>
            <div class="inq-field">
              <label>意向产业</label>
              <select class="input" id="inq-industry">
                <option value="">请选择</option>
                ${INDUSTRY_CHOICES.map((x) => `<option value="${ui.esc(x)}">${ui.esc(x)}</option>`).join('')}
              </select>
            </div>
            <div class="inq-field">
              <label>落地方式</label>
              <select class="input" id="inq-intent">
                <option value="unsure">还没定，先了解</option>
                ${INQ_INTENTS.map(
                  (x) => `<option value="${ui.esc(x.id)}">${ui.esc(x.name)}</option>`,
                ).join('')}
              </select>
            </div>
            <div class="inq-field">
              <label>投资规模</label>
              <input class="input" id="inq-amount" maxlength="30" placeholder="如 5000 万元 / 暂未测算">
            </div>
            <div class="inq-field">
              <label>用地或厂房需求</label>
              <input class="input" id="inq-area" maxlength="50" placeholder="如 30 亩 / 8000 平方米厂房">
            </div>
          </div>
          <div class="inq-field mt8">
            <label>补充说明（选填）</label>
            <textarea class="input" id="inq-msg" rows="3" maxlength="800"
              placeholder="项目情况、工艺需求、用电用水、期望投产时间等"></textarea>
          </div>
          <div class="tiny dim mt8" id="inq-hint">提交后招商部门会尽快联系你，信息仅用于招商对接。</div>
          <button class="btn btn-primary btn-block mt12" id="inq-submit" type="button">提交入驻咨询</button>
        </div>

        <div class="inq-alt">
          不是企业主，而是手里有企业资源、想帮园区引荐？
          <a href="#/ambassador">了解招商大使（招募 100 位）›</a>
        </div>

        <h2 class="inq-h2">对接方式</h2>
        <div class="card card-pad">
          <div class="inq-contact">
            <div><b>丽水经济技术开发区管委会</b></div>
            <div>招商咨询与项目对接：请优先通过上方表单提交，便于留档与分配专人</div>
            <div class="tiny dim mt8">具体政策、价格、用地指标以园区正式文件为准；平台不代报价格。</div>
          </div>
        </div>
      `;

      const hint = host.querySelector('#inq-hint');
      const say = (msg, color) => {
        if (!hint) return;
        hint.textContent = msg || '';
        hint.style.color = color || '';
      };

      let submitted = false;

      host.querySelector('#inq-submit')?.addEventListener('click', async () => {
        const btn = host.querySelector('#inq-submit');
        if (!btn || btn.disabled) return;

        const payload = {
          company: (host.querySelector('#inq-company')?.value || '').trim(),
          name: (host.querySelector('#inq-name')?.value || '').trim(),
          phone: (host.querySelector('#inq-phone')?.value || '').trim(),
          industry: (host.querySelector('#inq-industry')?.value || '').trim(),
          intent: (host.querySelector('#inq-intent')?.value || '').trim(),
          investAmount: (host.querySelector('#inq-amount')?.value || '').trim(),
          areaNeed: (host.querySelector('#inq-area')?.value || '').trim(),
          message: (host.querySelector('#inq-msg')?.value || '').trim(),
          source: 'inquiry-page',
        };

        if (!payload.company) return say('请填写企业名称', '#c0392b');
        if (!payload.name) return say('请填写联系人', '#c0392b');
        if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
          return say('请填写 11 位手机号', '#c0392b');
        }

        btn.disabled = true;
        btn.textContent = '提交中…';
        try {
          const r = await api.post('/api/kfq/inquiry', payload);
          submitted = true;
          say(
            r && r.updated ? '信息已更新，招商部门会尽快联系你' : '提交成功，招商部门会尽快联系你',
            '#0e8f5f',
          );
          ui.toast('入驻咨询已提交', 'ok');
          btn.textContent = '已提交';
          /* 提交成功后收起表单，避免同一人反复点出重复线索 */
          host.querySelectorAll('.inq-form .input, #inq-msg').forEach((el) => {
            el.setAttribute('readonly', 'readonly');
          });
        } catch (err) {
          say(err.message || '提交失败，请稍后重试', '#c0392b');
          btn.disabled = false;
          btn.textContent = '提交入驻咨询';
        }
      });

      /* 已提交后离开页面不拦截，避免误弹窗 */
      void submitted;
    },
  };
}

export default { renderInquiry };
