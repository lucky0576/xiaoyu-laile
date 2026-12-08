/**
 * 小鱼来了 — AI 培训 · 浙江大学 OPC 创新创业专题研修班
 *
 * 路由：#/training-opc
 *
 * 2026-12 重设计：
 *   1. 加导师照片（从《授课师资介绍》PPTX 提取，600x800）
 *   2. 去掉郑老师/陈志强的联系方式，改成页面内直接报名
 *   3. 整体视觉重做：深色 Hero + 照片卡 + 细线分隔，摆脱廉价感
 *
 * 内容来源：主办方招生材料 + PPTX。费用/时间/师资以主办方正式通知为准。
 */

import { service } from './api.js';
import * as ui from './ui.js';

/** 两个项目的切换条（两页共用） */
export function projectSwitcher(projects, activeKey) {
  if (!Array.isArray(projects) || !projects.length) return '';
  return `
    <div class="pj-bar">
      <div class="pj-bar-l">AI 培训</div>
      <div class="pj-bar-tabs">
        ${projects
          .map(
            (p) => `<a class="pj-tab ${p.key === activeKey ? 'on' : ''}" href="${ui.esc(p.href)}">
              <span class="pj-tab-ico">${ui.esc(p.icon || '')}</span>
              <span class="pj-tab-txt"><b>${ui.esc(p.name)}</b><i>${ui.esc(p.sub || '')}</i></span>
            </a>`,
          )
          .join('')}
      </div>
    </div>`;
}

/** 照片文件名 → 路径（PPTX 提取后压缩的产物） */
const PHOTO = {
  郑刚: 'zhenggang',
  金小刚: 'jinxiaogang',
  张洁: 'zhangjie',
  邱懿武: 'qiuyiwu',
};

function photoSlug(name) {
  const n = String(name || '').trim();
  if (PHOTO[n]) return PHOTO[n];
  // 「张洁（花姐）」这类带括号的，取括号前
  const base = n.replace(/[（(].*$/, '').trim();
  return PHOTO[base] || '';
}

export async function renderTrainingOpc(ctx) {
  const r = await service.trainingMeta().catch(() => null);
  const d = r?.data || r || {};
  const projects = d.projects || [];
  const z = d.zjuOpc || {};

  const teachers = z.teachers || [];
  const society = z.society || {};
  const benefits = society.items || [];
  const sched = z.schedule || {};
  const steps = (z.apply || {}).steps || [];

  const html = `
  <div class="page zopc-page">
    ${projectSwitcher(projects, 'zju-opc')}

    <!-- ═══ Hero ═══ -->
    <section class="zopc-hero">
      <div class="zopc-hero-glow"></div>
      <div class="zopc-hero-inner">
        <div class="zopc-hero-top">
          <span class="zopc-hero-seal">首期</span>
          <span class="zopc-hero-org">${ui.esc(z.organizer || '浙江大学 · 杭州市人工智能学会')}</span>
        </div>

        <h1 class="zopc-hero-h1">${ui.esc(z.title || 'OPC 创新创业专题研修班')}</h1>

        <!-- 主标题下面这句是「为什么值得来」，比副标题更该被读到 -->
        ${z.headline ? `<div class="zopc-hero-pitch">${ui.esc(z.headline)}</div>` : ''}
        <div class="zopc-hero-sub">${ui.esc(z.subtitle || '人工智能 · 一人公司（OPC）方向')}</div>

        <p class="zopc-hero-lead">${ui.esc(z.intro || '')}</p>

        <div class="zopc-hero-facts">
          <div class="zopc-fact">
            <b>3.5<span>天</span></b>
            <i>集中授课</i>
          </div>
          <div class="zopc-fact">
            <b>1<span>年</span></b>
            <i>持续陪伴</i>
          </div>
          <div class="zopc-fact">
            <b>7<span>位</span></b>
            <i>授课师资</i>
          </div>
          <div class="zopc-fact">
            <b>${ui.esc(z.price || '3980')}<span>元</span></b>
            <i>首期费用</i>
          </div>
        </div>

        <div class="zopc-hero-cta">
          <a class="zopc-btn zopc-btn-main" href="#zopc-signup">立即报名 →</a>
          <a class="zopc-btn zopc-btn-ghost" href="#zopc-faculty">查看师资</a>
        </div>
      </div>
    </section>

    <!-- ═══ 班期安排 ═══ -->
    <section class="zopc-sec">
      <div class="zopc-sec-head">
        <span class="zopc-sec-no">01</span>
        <h2 class="zopc-sec-h2">班期与地点</h2>
      </div>
      <div class="zopc-grid2">
        <div class="zopc-card zopc-card-line">
          <div class="zopc-card-k">上课时间</div>
          <div class="zopc-card-v">${ui.esc(sched.time || '')}</div>
        </div>
        <div class="zopc-card zopc-card-line">
          <div class="zopc-card-k">上课地点</div>
          <div class="zopc-card-v">
            ${(sched.places || []).map((p) => `<span class="zopc-place">${ui.esc(p)}</span>`).join('')}
          </div>
        </div>
      </div>
      <div class="zopc-mode">
        <span class="zopc-mode-k">培养模式</span>
        <span class="zopc-mode-v">${ui.esc(z.mode || '3.5 天集中授课 + 1 年持续陪伴')}</span>
      </div>
    </section>

    <!-- ═══ 师资 ═══ -->
    <section class="zopc-sec" id="zopc-faculty">
      <div class="zopc-sec-head">
        <span class="zopc-sec-no">02</span>
        <h2 class="zopc-sec-h2">授课师资</h2>
      </div>
      ${z.facultyNote ? `<div class="zopc-sec-note">${ui.esc(z.facultyNote)}</div>` : ''}

      <div class="zopc-faculty">
        ${teachers
          .map((t, i) => {
            const slug = photoSlug(t.name);
            return `<article class="zopc-fac">
            <div class="zopc-fac-photo">
              ${
                slug
                  ? `<picture>
                      <source srcset="/static/faculty/${slug}.webp" type="image/webp">
                      <img src="/static/faculty/${slug}.jpg" alt="${ui.esc(t.name)}" loading="lazy" width="600" height="800">
                    </picture>`
                  : `<div class="zopc-fac-photo-ph">${ui.esc(t.name.slice(0, 1))}</div>`
              }
              <span class="zopc-fac-idx">${String(i + 1).padStart(2, '0')}</span>
            </div>
            <div class="zopc-fac-body">
              <div class="zopc-fac-name">${ui.esc(t.name)}${
                t.title ? `<span class="zopc-fac-rank">${ui.esc(t.title)}</span>` : ''
              }</div>
              <div class="zopc-fac-org">${ui.esc(t.org || '')}</div>
              ${t.topic ? `<div class="zopc-fac-topic">主讲 · ${ui.esc(t.topic)}</div>` : ''}
              ${t.bio ? `<p class="zopc-fac-bio">${ui.esc(t.bio)}</p>` : ''}
            </div>
          </article>`;
          })
          .join('')}
      </div>
    </section>

    <!-- ═══ 结业权益 ═══ -->
    <section class="zopc-sec">
      <div class="zopc-sec-head">
        <span class="zopc-sec-no">03</span>
        <h2 class="zopc-sec-h2">结业之后 · ${ui.esc(society.name || 'OPC · 数智同行会')}</h2>
      </div>
      ${society.note ? `<div class="zopc-sec-note">${ui.esc(society.note)}</div>` : ''}

      <div class="zopc-perks">
        ${benefits
          .map(
            (b, i) => `<div class="zopc-perk">
            <div class="zopc-perk-n">${String(i + 1).padStart(2, '0')}</div>
            <div class="zopc-perk-b">
              <div class="zopc-perk-t">${ui.esc(b.t)}</div>
              <div class="zopc-perk-d">${ui.esc(b.d)}</div>
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ═══ 报名 ═══ -->
    <section class="zopc-sec zopc-signup-sec" id="zopc-signup">
      <div class="zopc-sec-head">
        <span class="zopc-sec-no">04</span>
        <h2 class="zopc-sec-h2">报名</h2>
      </div>

      <div class="zopc-signup">
        <div class="zopc-signup-l">
          <div class="zopc-signup-price">
            <b>${ui.esc(z.price || '3980')}</b><span>${ui.esc(z.priceUnit || '元')}</span>
            <i>首期研修班</i>
          </div>
          ${z.priceNote ? `<div class="zopc-signup-note">${ui.esc(z.priceNote)}</div>` : ''}

          <div class="zopc-signup-steps">
            ${steps
              .map(
                (s, i) => `<div class="zopc-si">
                <span class="zopc-si-n">${i + 1}</span>
                <span class="zopc-si-t">${ui.esc(s)}</span>
              </div>`,
              )
              .join('')}
          </div>
        </div>

        <div class="zopc-signup-r">
          <form class="zopc-form" id="zopc-form" novalidate>
            <div class="zopc-form-t">留下联系方式，主办方与你确认名额</div>
            <label class="zopc-field">
              <span>姓名 <i>*</i></span>
              <input id="zopc-name" type="text" placeholder="怎么称呼你" maxlength="40" autocomplete="name">
            </label>
            <label class="zopc-field">
              <span>手机号 <i>*</i></span>
              <input id="zopc-phone" type="tel" placeholder="用于接收班期通知" maxlength="30" autocomplete="tel" inputmode="numeric">
            </label>
            <label class="zopc-field">
              <span>所在城市 <em>选填</em></span>
              <input id="zopc-city" type="text" placeholder="例如：杭州" maxlength="40" autocomplete="address-level2">
            </label>
            <label class="zopc-field">
              <span>想解决的问题 <em>选填</em></span>
              <textarea id="zopc-msg" rows="2" maxlength="500" placeholder="例如：一个人做产品，不知道怎么起步"></textarea>
            </label>
            <button class="zopc-btn zopc-btn-main zopc-btn-block" id="zopc-submit" type="submit">立即报名</button>
            <div class="zopc-form-tip">提交后由主办方联系确认，不会用于其他用途。</div>
          </form>
        </div>
      </div>
    </section>

    <div class="zopc-disclaimer">${ui.esc(z.disclaimer || '')}</div>
  </div>`;

  return {
    title: '浙江大学 OPC 培训',
    content: html,
    showBack: true,
    async mount(root) {
      const form = root.querySelector('#zopc-form');
      if (!form) return;

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = root.querySelector('#zopc-submit');
        const val = (id) => String(root.querySelector('#' + id)?.value || '').trim();

        const name = val('zopc-name');
        const phone = val('zopc-phone');
        if (!name) return ui.toast('请填写姓名', 'err');
        if (phone.replace(/\D/g, '').length < 7) return ui.toast('请填写有效的手机号', 'err');

        btn.disabled = true;
        btn.textContent = '提交中…';
        try {
          await service.trainingEnroll({
            name,
            phone,
            city: val('zopc-city'),
            intent: 'zju-opc',
            message: val('zopc-msg'),
            source: 'zju-zopc-page',
          });
          form.innerHTML = `
            <div class="zopc-done">
              <div class="zopc-done-ico">✓</div>
              <div class="zopc-done-t">报名已提交</div>
              <div class="zopc-done-d">主办方会在 1 个工作日内与你联系，确认名额与班期。</div>
            </div>`;
          ui.toast('报名已提交', 'ok');
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '立即报名';
          ui.toast(err.message || '提交失败，请稍后重试', 'err');
        }
      });
    },
  };
}

export default { renderTrainingOpc, projectSwitcher };
