/**
 * 河上镇大桥福泽园公墓 · 代理项目页（#/fuzeyuan）
 *
 * 资料来自：福泽园《河上镇大桥福泽园宣传手册（2026.9.20）》+ 园区提供的 5 段宣传视频。
 * 页面口径：只写手册上有的信息（位置、环境、墓型、服务、路线、地址），不编价格、不编承诺。
 * 合作条款不在公开页展示（2026-12-21 用户要求）。
 *
 * 页面结构：
 *   1. 头图：项目名 + 关键信息
 *   2. 项目简介（手册原文）
 *   3. 墓型规划（生态墓 / 精品墓 / 艺术设计墓）+ 价格表
 *   4. 园区环境（5 段宣传视频）
 *   5. 杭州及周边墓园报价对比（公开信息，2026-12 检索）
 *   5.5 宣传手册（2 页原图）
 *   6. 园区服务（办公服务中心 / 景观叠水 / 景观入口 / 杭州市内免费接送 / 祭扫班车）
 *   7. 自驾路线
 *   8. 代理合作
 *   9. 联系方式与说明
 */
import * as ui from './ui.js';
import { api } from './api.js';

const VIDEOS = [
  { src: '/static/fuzeyuan/video-1.mp4', poster: '/static/fuzeyuan/video-1.jpg', n: '01' },
  { src: '/static/fuzeyuan/video-2.mp4', poster: '/static/fuzeyuan/video-2.jpg', n: '02' },
  { src: '/static/fuzeyuan/video-3.mp4', poster: '/static/fuzeyuan/video-3.jpg', n: '03' },
  { src: '/static/fuzeyuan/video-4.mp4', poster: '/static/fuzeyuan/video-4.jpg', n: '04' },
  { src: '/static/fuzeyuan/video-5.mp4', poster: '/static/fuzeyuan/video-5.jpg', n: '05' },
];

const TOMBS = [
  { icon: '🌿', name: '园区生态墓', desc: '隐于山林，让生命在自然中延续' },
  { icon: '🏛', name: '园区精品墓', desc: '墓型、碑型与价格以园区正式方案为准' },
  { icon: '🎨', name: '艺术设计墓', desc: '墓型、碑型与价格以园区正式方案为准' },
];

const PRICES = [
  ['隆福苑 1–7 排', '45000'],
  ['隆福苑 8–29 排', '47000'],
  ['隆福苑 A 区 2 排、3 排', '47000'],
  ['隆福苑 A 区 1 排', '62800'],
  ['隆福苑 30–56 排', '62800'],
  ['永福苑（全部）', '62800'],
  ['三穴', '88800'],
  ['单穴', '29800'],
];

/* 周边墓园报价对比（公开信息 / 官方公示，2026-12 检索）——以各园区现场为准 */
const PEERS = [
  {
    name: '福泽园（本页）', area: '萧山区河上镇',
    start: '单穴 ¥29,800', double: '隆福苑 / 永福苑 ¥45,000–62,800；三穴 ¥88,800',
    eco: '园区生态墓 / 艺术设计墓', me: true,
  },
  {
    name: '钱江陵园', area: '西湖区双浦镇',
    start: '壁葬约 1.48 万起；双人位约 1.58 万', double: '立碑约 3.58 万起（另有 6.58 万起）；卧碑约 4.98 万；高端约 11.8 万',
    eco: '壁葬 1.48–8.8 万；生态葬 1.58–5 万',
  },
  {
    name: '安贤园', area: '余杭区',
    start: '1.88 万起；生态葬 0.98 万起', double: '草坪卧碑 / 双穴立碑 5.68–15.6 万；立碑 8.98 万起',
    eco: '生态葬 0.98–2.28 万；室内壁葬 3.18–4.28 万',
  },
  {
    name: '径山竹茶园', area: '余杭区径山镇',
    start: '壁葬 0.8 万起；竹秀 1.8 万起/套', double: '立碑 5 万起；竹径茶语 11 万起/双位；桂语艺术 / 山居诗语 13 万起',
    eco: '花坛葬 5.8 万起；艺术卧碑 4.38 万起',
  },
  {
    name: '杭州第二公墓', area: '西湖区（地铁石马站）',
    start: '6.28 万起', double: '卧碑 6.2 万起；立碑 8.1 万起',
    eco: '壁葬 4.3 万起',
  },
  {
    name: '半山公墓', area: '拱墅区半山路 298 号',
    start: '6.88 万起', double: '立碑双穴 6.88 万起，主流 8.39 万起；朝南 11.58–19 万；四穴 16.78 万起',
    eco: '壁葬 / 生态葬双穴 4.37–4.68 万起（立碑墓位紧张）',
  },
  {
    name: '龙居寺陵园', area: '上城区丁兰街道',
    start: '6.98 万起', double: '生态园林特色',
    eco: '树葬 / 草坪葬',
  },
  {
    name: '杭州华侨陵园', area: '上城区丁兰街道',
    start: '5.2 万起', double: '—', eco: '—',
  },
  {
    name: '安吉龙山源', area: '湖州安吉',
    start: '0.98 万起（生态葬 / 壁葬）；树葬 2.98 万起', double: '卧碑 1.98 万起；立碑 4.98 万起；双穴立碑 4.58–12.8 万',
    eco: '壁葬 0.98–1.68 万；公益生态葬低至 2980 元',
  },
  {
    name: '莫干山桃花源', area: '湖州德清（距杭州约 35 公里）',
    start: '室内格位 8,800 元起；小立碑双穴 43,800 元', double: '传统立碑 51,800（单穴）–139,800（双穴）；艺术墓 62,800–133,800',
    eco: '室外壁葬 17,800 元起；节地生态葬（忆园）免费',
  },
];

const ROUTES = [
  ['杭州市区', '约 40 公里', '约 1 小时'],
  ['萧山市区', '约 30 公里', '约 30 分钟'],
  ['富阳市中心', '约 43 公里', '约 57 分钟'],
  ['诸暨市中心', '约 49 公里', '约 1 小时'],
];

const SERVICES = [
  ['🏢 办公服务中心', '园区设有办公服务中心，咨询、选位、办理手续可现场对接。'],
  ['💧 景观叠水', '园区入口及主轴设有景观叠水。'],
  ['🚪 景观入口', '园区设景观入口，车行、步行入园按园区指引通行。'],
  ['🚗 杭州市内免费接送', '预约看园，杭州市内免费车接车送。'],
  ['🚌 祭扫班车服务', '清明、冬至至杭州市区有祭扫班车接送服务。'],
];

const APPLY_ABOUT = encodeURIComponent('我想申请【福泽园公墓 · 代理项目】合作');
const ASK_ABOUT = encodeURIComponent('我想咨询 / 预约看【河上镇大桥福泽园公墓】');

/**
 * 福泽园：购买登记 / 预约看墓地 弹层表单
 *   buy   → 墓区（来自点击的价格行）+ 姓名 + 联系电话 + 身份证
 *   visit → 姓名 + 联系电话 + 预约日期（选填）+ 备注（选填）
 * 提交到 POST /api/fuzeyuan/lead（服务端校验 & 价格表反查金额）
 */
function openFzLeadModal({ kind = 'buy', item = '', price = '' } = {}) {
  const isBuy = kind === 'buy';
  const old = document.getElementById('fz-lead-mask');
  if (old) old.remove();

  const mask = document.createElement('div');
  mask.id = 'fz-lead-mask';
  mask.className = 'fz-mask';
  mask.innerHTML = `<div class="fz-sheet" role="dialog" aria-modal="true">
    <div class="fz-sheet-h">
      <span class="fz-sheet-t">${isBuy ? '🛒 购买登记 · 福泽园公墓' : '📅 预约看墓地 · 福泽园公墓'}</span>
      <button class="fz-sheet-x" type="button" aria-label="关闭">✕</button>
    </div>
    ${isBuy ? `<div class="fz-sheet-item">墓区 <b>${ui.esc(item)}</b> · <b>¥ ${ui.esc(price)}</b></div>` : ''}
    <div class="fz-field"><label>姓名 <i>*</i></label>
      <input class="input" id="fz-name" maxlength="20" placeholder="请填写姓名"></div>
    <div class="fz-field"><label>联系电话 <i>*</i></label>
      <input class="input" id="fz-phone" inputmode="tel" maxlength="20" placeholder="请填写手机号"></div>
    ${isBuy
      ? `<div class="fz-field"><label>身份证 <i>*</i></label>
          <input class="input" id="fz-idcard" maxlength="18" placeholder="请填写 18 位身份证号">
          <div class="fz-tip">用于购墓实名登记，仅工作人员可见。</div></div>`
      : `<div class="fz-field"><label>预约看墓日期（选填）</label>
          <input class="input" id="fz-date" type="date"></div>
         <div class="fz-field"><label>备注（选填）</label>
          <input class="input" id="fz-note" maxlength="120" placeholder="如：想看的墓区、同行人数"></div>
         <div class="fz-tip">杭州市内免费接送，预约后工作人员会与您联系确认。</div>`}
    <div class="fz-sheet-err" id="fz-err"></div>
    <button class="btn btn-primary btn-block mt12" id="fz-submit" type="button">${isBuy ? '提交购买登记' : '提交预约'}</button>
    <div class="fz-tip center mt8">提交后工作人员会尽快与您电话联系</div>
  </div>`;
  document.body.appendChild(mask);

  const close = () => mask.remove();
  const say = (msg, color) => {
    const e = mask.querySelector('#fz-err');
    if (!e) return;
    e.textContent = msg || '';
    e.style.color = color || '';
  };
  mask.querySelector('.fz-sheet-x')?.addEventListener('click', close);
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close();
  });

  const btn = mask.querySelector('#fz-submit');
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    const name = String(mask.querySelector('#fz-name')?.value || '').trim();
    const phone = String(mask.querySelector('#fz-phone')?.value || '').trim();
    const digits = phone.replace(/[^\d]/g, '');
    if (!name) return say('请填写姓名', '#c0392b');
    if (digits.length < 7 || digits.length > 15) return say('请填写有效的联系电话', '#c0392b');
    const body = { kind: isBuy ? 'buy' : 'visit', name, phone };
    if (isBuy) {
      const idCard = String(mask.querySelector('#fz-idcard')?.value || '').trim().toUpperCase();
      if (!/^\d{15}$/.test(idCard) && !/^\d{17}[\dX]$/.test(idCard)) {
        return say('请填写正确的 18 位身份证号', '#c0392b');
      }
      body.idCard = idCard;
      body.priceItem = item;
    } else {
      body.visitDate = String(mask.querySelector('#fz-date')?.value || '').trim();
      body.note = String(mask.querySelector('#fz-note')?.value || '').trim();
    }
    btn.disabled = true;
    btn.textContent = '提交中…';
    say('正在提交…');
    try {
      const r = await api.post('/api/fuzeyuan/lead', body);
      ui.toast(r.message || '已提交', 'ok');
      const sheet = mask.querySelector('.fz-sheet');
      if (sheet) {
        sheet.innerHTML = `<div class="fz-ok">
          <div class="fz-ok-ico">✅</div>
          <div class="fz-ok-t">${isBuy ? '购买登记已提交' : '预约已提交'}</div>
          <div class="fz-ok-d">${ui.esc(r.message || '工作人员会尽快与您联系确认')}</div>
          <button class="btn btn-primary btn-block mt12" type="button" id="fz-ok-close">好的</button>
        </div>`;
        sheet.querySelector('#fz-ok-close')?.addEventListener('click', close);
      }
    } catch (err) {
      say(err.message || '提交失败，请稍后重试', '#c0392b');
      btn.disabled = false;
      btn.textContent = isBuy ? '提交购买登记' : '提交预约';
    }
  });
}

export function renderFuzeyuan(ctx) {
  const html = `<div class="page fz-page">
    <div class="fz-hero">
      <div class="fz-hero-badge">🤝 代理项目 · 河上镇大桥福泽园公墓</div>
      <div class="fz-hero-t">河上镇大桥福泽园公墓</div>
      <div class="fz-hero-s">让生命在自然中延续 · 萧山区河上镇大桥村</div>
      <div class="fz-hero-chips">
        <span class="fz-chip">萧诸富三地交界</span>
        <span class="fz-chip">距萧山城区 25 公里 · 30 分钟车程</span>
        <span class="fz-chip">西大山倚靠 · 永兴河环抱</span>
        <span class="fz-chip fz-chip-free">🚗 杭州市内免费接送</span>
      </div>
      <div class="fz-hero-cta">
        <button class="btn btn-primary" type="button" id="fz-buy-hero">🛒 购买登记</button>
        <button class="btn" type="button" id="fz-visit">📅 预约看墓地</button>
        <button class="btn" type="button" id="fz-share">↗ 分享</button>
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">🌄 项目简介</div>
      <div class="fz-card">
        <p class="fz-p">河上镇大桥福泽园公墓坐落于萧山区河上镇大桥村，地处萧诸富三地交界。距萧山城区 25 公里，30 分钟车程，连接时代大道末端 G325 辅路。进山为卜家坞入口，西行环山道路相通，交通便捷。</p>
        <p class="fz-p">后有西大山倚靠，前有永兴河环抱，视野开阔，环境幽静。墓园隐于山林之中，外揽山清水秀，内得藏风聚气，是安息的隐世佳所，更是福佑子嗣的风水宝地。</p>
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">🪦 墓型规划</div>
      <div class="fz-tombs">
        ${TOMBS.map(
          (t) => `<div class="fz-tomb">
            <div class="fz-tomb-circle">
              <span class="fz-tomb-ico">${t.icon}</span>
              <span class="fz-tomb-n">${ui.esc(t.name)}</span>
            </div>
            <div class="fz-tomb-d">${ui.esc(t.desc)}</div>
          </div>`,
        ).join('')}
      </div>
      <div class="fz-note">园区以「锦绣河上」「鱼跃龙门」为主题景观；墓型、碑型与价格以园区正式方案为准，欢迎预约现场看园。</div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">💰 价格表</div>
      <div class="fz-price">
        <div class="fz-price-head"><span>墓区</span><span>价格（元）</span></div>
        ${PRICES.map(
          ([name, price]) => `<div class="fz-price-row">
            <span class="fz-price-n">${ui.esc(name)}</span>
            <span class="fz-price-r">
              <span class="fz-price-v">¥ ${ui.esc(price)}</span>
              <button class="btn btn-sm btn-primary fz-buy" type="button" data-item="${ui.esc(name)}" data-price="${ui.esc(price)}">购买</button>
            </span>
          </div>`,
        ).join('')}
      </div>
      <div class="fz-price-cta">
        <button class="btn btn-primary" type="button" id="fz-visit2">📅 预约看墓地（杭州市内免费接送）</button>
      </div>
      <div class="fz-note">以上为园区公示价格（单位：元）；具体位置、墓型与最终价格以园区现场确认为准。点击「购买」填写姓名、联系电话、身份证，工作人员会联系确认。</div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">📊 杭州及周边墓园报价对比</div>
      <div class="fz-cmp-wrap">
        <table class="fz-cmp">
          <thead>
            <tr><th>墓园</th><th>位置</th><th>起价（参考）</th><th>双穴立碑 / 主流</th><th>生态葬 / 壁葬</th></tr>
          </thead>
          <tbody>
            ${PEERS.map(
              (x) => `<tr class="${x.me ? 'fz-cmp-me' : ''}">
                <td><b>${ui.esc(x.name)}</b></td>
                <td>${ui.esc(x.area)}</td>
                <td>${ui.esc(x.start)}</td>
                <td>${ui.esc(x.double)}</td>
                <td>${ui.esc(x.eco)}</td>
              </tr>`,
            ).join('')}
          </tbody>
        </table>
      </div>
      <div class="fz-note">以上为公开信息或官方公示的参考价（2026-12 检索），不同渠道数字可能不一致；不含位置差价、石材升级、刻字、管理费等延伸费用。具体以各园区现场公示为准。</div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">🎥 园区环境 · 宣传视频</div>
      <div class="fz-videos">
        ${VIDEOS.map(
          (v) => `<div class="fz-video">
            <video controls preload="metadata" playsinline poster="${ui.esc(v.poster)}" src="${ui.esc(v.src)}"></video>
            <div class="fz-video-cap"><span class="fz-video-tag">实拍 ${ui.esc(v.n)}</span>福泽园园区环境</div>
          </div>`,
        ).join('')}
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">📖 宣传手册</div>
      <div class="fz-brochure">
        ${[1, 2]
          .map(
            (i) => `<a class="fz-bro" href="/static/fuzeyuan/brochure-${i}.jpg" target="_blank" rel="noopener">
              <img src="/static/fuzeyuan/brochure-${i}.jpg" alt="福泽园宣传手册 第 ${i} 页" loading="lazy">
              <span>宣传手册 · 第 ${i} 页（点击看大图）</span>
            </a>`,
          )
          .join('')}
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">🛎 园区服务</div>
      <div class="fz-services">
        ${SERVICES.map(
          ([name, desc]) => `<div class="fz-svc">
            <div class="fz-svc-n">${ui.esc(name)}</div>
            <div class="fz-svc-d">${ui.esc(desc)}</div>
          </div>`,
        ).join('')}
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">🚗 自驾路线</div>
      <div class="fz-routes">
        ${ROUTES.map(
          ([from, dist, time]) => `<div class="fz-route">
            <span class="fz-route-from">${ui.esc(from)}</span>
            <span class="fz-route-dist">${ui.esc(dist)}</span>
            <span class="fz-route-time">${ui.esc(time)}</span>
          </div>`,
        ).join('')}
      </div>
      <div class="fz-note">导航搜索「河上镇大桥福泽园公墓」即可到达；进山为卜家坞入口，西行环山道路相通。</div>
    </div>

    <div class="fz-sec">
      <div class="fz-comm">
        <div class="fz-comm-badge">🤝 代理合作</div>
        <div class="fz-comm-t">代理项目合作</div>
        <div class="fz-comm-d">欢迎代理商 / 渠道伙伴 / 主理人推荐客户，一起把福泽园公墓的项目做好。</div>
        <ul class="fz-ul">
          <li>合作方式：推荐客户 → 园区对接看园 → 成交后结算</li>
          <li>合作对象：代理商 / 渠道伙伴 / 主理人 / 机构</li>
          <li>结算周期：成交后 <b>15 天内结算</b></li>
          <li>具体合作条款以双方正式协议为准</li>
        </ul>
        <div class="fz-comm-cta">
          <a class="btn btn-primary" href="#/contact-us?topic=agency&about=${APPLY_ABOUT}">咨询代理合作</a>
          <a class="btn" href="#/steward">了解主理人 / 渠道合作 ›</a>
        </div>
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">📍 联系我们</div>
      <div class="fz-card">
        <div class="fz-kv"><span class="k">联系地址</span><span class="v">萧山区河上镇大桥村大溪路 390 号</span></div>
        <div class="fz-kv"><span class="k">看墓接送</span><span class="v">杭州市内免费接送（预约看园）</span></div>
        <div class="fz-kv"><span class="k">祭扫班车</span><span class="v">清明、冬至至杭州市区有祭扫班车接送服务</span></div>
        <div class="row gap8 mt12">
          <a class="btn btn-primary" href="#/contact-us?topic=agency&about=${ASK_ABOUT}">留言咨询 / 预约看园</a>
          <a class="btn" href="#/contact-us?topic=agency&about=${APPLY_ABOUT}">申请代理合作</a>
        </div>
      </div>
    </div>

    <div class="fz-foot">
      <div>河上镇大桥福泽园公墓 · 代理项目</div>
      <div class="tiny dim mt6">
        本页资料整理自《河上镇大桥福泽园宣传手册（2026.9.20）》及园区提供的宣传视频；<br>
        墓型、价格与政策以园区正式口径为准；合作条款以双方正式协议为准。
      </div>
    </div>
  </div>`;

  return {
    title: '河上镇大桥福泽园公墓 · 代理项目',
    content: html,
    activeTab: 'home',
    showBack: true,
    mount(root) {
      /* 购买登记（价格表每行的「购买」按钮） */
      root.querySelectorAll('.fz-buy').forEach((btn) => {
        btn.addEventListener('click', () => {
          openFzLeadModal({ kind: 'buy', item: btn.dataset.item || '', price: btn.dataset.price || '' });
        });
      });
      root.querySelector('#fz-buy-hero')?.addEventListener('click', () => {
        openFzLeadModal({ kind: 'buy', item: PRICES[0][0], price: PRICES[0][1] });
      });
      root.querySelector('#fz-visit')?.addEventListener('click', () => openFzLeadModal({ kind: 'visit' }));
      root.querySelector('#fz-visit2')?.addEventListener('click', () => openFzLeadModal({ kind: 'visit' }));

      root.querySelector('#fz-share')?.addEventListener('click', async () => {
        try {
          const m = await import('./share.js');
          await m.openQuickShare({
            title: '河上镇大桥福泽园公墓 · 代理项目',
            desc: '萧山区河上镇大桥村 · 西大山倚靠 永兴河环抱 · 生态墓 / 精品墓 / 艺术设计墓',
            url: `${location.origin}/#/fuzeyuan`,
            image: '/static/fuzeyuan/brochure-1.jpg',
            tag: '福泽园',
          });
        } catch {
          /* 分享失败不阻塞 */
        }
      });
    },
  };
}

export default { renderFuzeyuan };
