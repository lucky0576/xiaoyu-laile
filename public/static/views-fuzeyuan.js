/**
 * 河上镇大桥福泽园公墓 · 代理项目页（#/fuzeyuan）
 *
 * 资料来自：福泽园《河上镇大桥福泽园宣传手册（2026.9.20）》+ 园区提供的 5 段宣传视频。
 * 页面口径：只写手册上有的信息（位置、环境、墓型、服务、路线、地址），不编价格、不编承诺。
 * 代理佣金：10%（2026-12-21 用户确认），具体以双方正式协议为准。
 *
 * 页面结构：
 *   1. 头图：项目名 + 佣金 10% + 关键信息
 *   2. 项目简介（手册原文）
 *   3. 墓型规划（生态墓 / 精品墓 / 艺术设计墓）
 *   4. 园区环境（5 段宣传视频）
 *   5. 宣传手册（2 页原图）
 *   6. 园区服务（办公服务中心 / 景观叠水 / 景观入口 / 祭扫班车）
 *   7. 自驾路线
 *   8. 代理合作（佣金 10%）
 *   9. 联系方式与说明
 */
import * as ui from './ui.js';

const VIDEOS = [
  { src: '/static/fuzeyuan/video-1.mp4', poster: '/static/fuzeyuan/video-1.jpg', n: '01' },
  { src: '/static/fuzeyuan/video-2.mp4', poster: '/static/fuzeyuan/video-2.jpg', n: '02' },
  { src: '/static/fuzeyuan/video-3.mp4', poster: '/static/fuzeyuan/video-3.jpg', n: '03' },
  { src: '/static/fuzeyuan/video-4.mp4', poster: '/static/fuzeyuan/video-4.jpg', n: '04' },
  { src: '/static/fuzeyuan/video-5.mp4', poster: '/static/fuzeyuan/video-5.jpg', n: '05' },
];

const TOMBS = [
  { icon: '🌿', name: '园区生态墓', desc: '园区生态墓区，隐于山林，让生命在自然中延续。' },
  { icon: '🏛', name: '园区精品墓', desc: '园区精品墓区，墓型、碑型与价格以园区正式方案为准。' },
  { icon: '🎨', name: '艺术设计墓', desc: '园区艺术设计墓区，墓型、碑型与价格以园区正式方案为准。' },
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
  ['🚌 祭扫班车服务', '清明、冬至至杭州市区有祭扫班车接送服务。'],
];

const APPLY_ABOUT = encodeURIComponent('我想申请【福泽园公墓 · 代理项目】合作（佣金 10%）');
const ASK_ABOUT = encodeURIComponent('我想咨询 / 预约看【河上镇大桥福泽园公墓】');

export function renderFuzeyuan(ctx) {
  const html = `<div class="page fz-page">
    <div class="fz-hero">
      <div class="fz-hero-badge">🤝 代理项目 · 河上镇大桥福泽园公墓</div>
      <div class="fz-hero-t">河上镇大桥福泽园公墓</div>
      <div class="fz-hero-s">让生命在自然中延续 · 萧山区河上镇大桥村</div>
      <div class="fz-hero-chips">
        <span class="fz-chip fz-chip-comm">代理佣金 10%</span>
        <span class="fz-chip">萧诸富三地交界</span>
        <span class="fz-chip">距萧山城区 25 公里 · 30 分钟车程</span>
        <span class="fz-chip">西大山倚靠 · 永兴河环抱</span>
      </div>
      <div class="fz-hero-cta">
        <a class="btn btn-primary" href="#/contact-us?topic=agency&about=${APPLY_ABOUT}">🤝 申请代理合作</a>
        <a class="btn" href="#/contact-us?topic=agency&about=${ASK_ABOUT}">💬 咨询 / 预约看园</a>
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
      <div class="fz-grid3">
        ${TOMBS.map(
          (t) => `<div class="fz-tomb">
            <div class="fz-tomb-ico">${t.icon}</div>
            <div class="fz-tomb-n">${ui.esc(t.name)}</div>
            <div class="fz-tomb-d">${ui.esc(t.desc)}</div>
          </div>`,
        ).join('')}
      </div>
      <div class="fz-note">园区以「锦绣河上」「鱼跃龙门」为主题景观；墓型、碑型与价格以园区正式方案为准，欢迎预约现场看园。</div>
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
        <div class="fz-comm-t">代理佣金 <b>10%</b></div>
        <div class="fz-comm-d">成为小鱼来了的项目代理，推荐客户咨询 / 成交福泽园公墓，按成交金额的 10% 结算佣金。</div>
        <ul class="fz-ul">
          <li>代理佣金：成交金额的 <b>10%</b></li>
          <li>合作方式：推荐客户 → 园区对接看园 → 成交后结算</li>
          <li>佣金结算口径与时间以双方正式协议为准</li>
        </ul>
        <div class="fz-comm-cta">
          <a class="btn btn-primary" href="#/contact-us?topic=agency&about=${APPLY_ABOUT}">申请成为代理</a>
          <a class="btn" href="#/steward">了解主理人 / 渠道合作 ›</a>
        </div>
      </div>
    </div>

    <div class="fz-sec">
      <div class="fz-sec-t">📍 联系我们</div>
      <div class="fz-card">
        <div class="fz-kv"><span class="k">联系地址</span><span class="v">萧山区河上镇大桥村大溪路 390 号</span></div>
        <div class="fz-kv"><span class="k">代理佣金</span><span class="v"><b>10%</b></span></div>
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
        墓型、价格与政策以园区正式口径为准，代理佣金以双方正式协议为准。
      </div>
    </div>
  </div>`;

  return {
    title: '河上镇大桥福泽园公墓 · 代理项目',
    content: html,
    activeTab: 'home',
    showBack: true,
    mount(root) {
      root.querySelector('#fz-share')?.addEventListener('click', async () => {
        try {
          const m = await import('./share.js');
          await m.openQuickShare({
            title: '河上镇大桥福泽园公墓 · 代理项目（佣金 10%）',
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
