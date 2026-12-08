/**
 * 小鱼来了 — AI 培训 · 浙江大学 OPC 创新创业专题研修班
 *
 * 路由：#/training-opc
 *
 * 2026-12 新增：AI 培训原本只有中甲AI 一个合作方（#/training），
 * 现在并列第二个项目 —— 浙江大学 × 杭州市人工智能学会 的 OPC 研修班。
 *
 * 为什么单独一页：两者的读者和交付形态完全不同。
 *   中甲：面向学校/机构，讲三方分工与合作协议
 *   浙大：面向个人创业者，讲班期、师资、费用、报名流程
 * 硬塞进同一页会让两边都说不清，所以各自一页 + 顶部互相切换。
 *
 * 内容来源：主办方招生材料 + 《OPC创新创业专题研修班_授课师资介绍》PPTX。
 * 费用/时间/师资以主办方正式通知为准 —— 页尾保留 disclaimer。
 */

import { service } from './api.js';
import * as ui from './ui.js';

/** 两个项目的切换条（两页共用，保证视觉与文案一致） */
export function projectSwitcher(projects, activeKey) {
  if (!Array.isArray(projects) || !projects.length) return '';
  return `
    <div class="tr-proj-bar">
      <div class="tr-proj-bar-l">AI 培训 · 两个项目</div>
      <div class="tr-proj-bar-tabs">
        ${projects
          .map(
            (p) => `<a class="tr-proj-tab ${p.key === activeKey ? 'on' : ''}"
                      href="${ui.esc(p.href)}">
              <span class="tr-proj-ico">${ui.esc(p.icon || '')}</span>
              <span class="tr-proj-txt">
                <b>${ui.esc(p.name)}</b>
                <i>${ui.esc(p.sub || '')}</i>
              </span>
            </a>`,
          )
          .join('')}
      </div>
    </div>`;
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
  const apply = z.apply || {};
  const steps = apply.steps || [];
  const contacts = apply.contacts || [];

  const html = `
  <div class="page tr-page">
    ${projectSwitcher(projects, 'zju-opc')}

    <!-- ① Hero -->
    <section class="tr-hero">
      <div class="tr-hero-badge">🏛️ ${ui.esc(z.badge || '首期研修班')}</div>
      <div class="tr-hero-brand">${ui.esc(z.organizer || '浙江大学 · 杭州市人工智能学会')}</div>
      <h1 class="tr-hero-t">${ui.esc(z.headline || '一个人，也能拥有一支 AI 团队')}</h1>
      <div class="tr-hero-sub">${ui.esc(z.subtitle || '')}</div>
      <div class="tr-hero-d">${ui.esc(z.intro || '')}</div>

      <div class="tr-hero-stats">
        <div class="tr-stat">
          <div class="tr-stat-n">3.5 天</div>
          <div class="tr-stat-l">集中授课</div>
        </div>
        <div class="tr-stat">
          <div class="tr-stat-n">1 年</div>
          <div class="tr-stat-l">持续陪伴</div>
        </div>
        <div class="tr-stat">
          <div class="tr-stat-n">7 位</div>
          <div class="tr-stat-l">授课师资</div>
        </div>
        <div class="tr-stat">
          <div class="tr-stat-n">${ui.esc(z.price || '3980')}</div>
          <div class="tr-stat-l">元 / 人</div>
        </div>
      </div>

      <div class="tr-hero-alt" style="margin-top:14px">
        本期为首期研修班，培养模式为【${ui.esc(z.mode || '3.5 天集中授课 + 1 年持续陪伴')}】
        ${z.priceNote ? `<div class="tr-hero-alt2">${ui.esc(z.priceNote)}</div>` : ''}
      </div>

      <a class="tr-cta-btn" href="#opc-apply">查看报名方式与联系人 →</a>
    </section>

    <!-- ② 班期与地点 -->
    <section class="tr-sec" id="opc-schedule">
      <div class="tr-sec-tag">班期安排</div>
      <h2 class="tr-sec-t">什么时候、在哪里上课</h2>

      <div class="tr-roles" style="margin-top:14px">
        <div class="tr-role">
          <div class="tr-role-who">上课时间</div>
          <div class="tr-role-d">${ui.esc(sched.time || '')}</div>
        </div>
        <div class="tr-role">
          <div class="tr-role-who">上课地点</div>
          <div class="tr-role-d">${(sched.places || []).map((p) => ui.esc(p)).join('<br>')}</div>
        </div>
        <div class="tr-role">
          <div class="tr-role-who">费用</div>
          <div class="tr-role-d">
            <b style="font-size:20px">${ui.esc(z.price || '3980')}</b> ${ui.esc(z.priceUnit || '元')}<br>
            ${z.priceNote ? `<span class="tiny dim">${ui.esc(z.priceNote)}</span>` : ''}
          </div>
        </div>
      </div>
    </section>

    <!-- ③ 师资 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">授课师资</div>
      <h2 class="tr-sec-t">谁来讲</h2>
      ${z.facultyNote ? `<div class="tr-note" style="margin-top:4px;margin-bottom:12px">${ui.esc(z.facultyNote)}</div>` : ''}

      <div class="opc-teachers">
        ${teachers
          .map(
            (t, i) => `<div class="opc-teacher">
            <div class="opc-teacher-head">
              <div class="opc-teacher-idx">${String(i + 1).padStart(2, '0')}</div>
              <div>
                <div class="opc-teacher-name">${ui.esc(t.name)}${t.title ? ` <span class="opc-teacher-title">${ui.esc(t.title)}</span>` : ''}</div>
                <div class="opc-teacher-org">${ui.esc(t.org || '')}</div>
              </div>
            </div>
            ${t.topic ? `<div class="opc-teacher-topic">主讲 · ${ui.esc(t.topic)}</div>` : ''}
            ${
              (t.lines || []).length
                ? `<ul class="opc-teacher-lines">${t.lines.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>`
                : ''
            }
            ${t.bio ? `<div class="opc-teacher-bio">${ui.esc(t.bio)}</div>` : ''}
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ④ 结业后权益 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">结业之后</div>
      <h2 class="tr-sec-t">加入「${ui.esc(society.name || 'OPC · 数智同行会')}」</h2>
      ${society.note ? `<div class="tr-note" style="margin-top:4px;margin-bottom:12px">${ui.esc(society.note)}</div>` : ''}

      <div class="tr-benefits">
        ${benefits
          .map(
            (b) => `<div class="tr-benefit">
            <div class="tr-benefit-t">${ui.esc(b.t)}</div>
            <div class="tr-benefit-d">${ui.esc(b.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑤ 报名方式 -->
    <section class="tr-sec" id="opc-apply">
      <div class="tr-sec-tag">怎么报名</div>
      <h2 class="tr-sec-t">五步走完</h2>

      <div class="opc-steps">
        ${steps
          .map(
            (s, i) => `<div class="opc-step">
            <div class="opc-step-n">${i + 1}</div>
            <div class="opc-step-t">${ui.esc(s)}</div>
          </div>`,
          )
          .join('')}
      </div>

      <div class="opc-contacts">
        ${contacts
          .map(
            (c) => `<div class="opc-contact">
            <div class="opc-contact-role">${ui.esc(c.role || '咨询')}</div>
            <div class="opc-contact-name">${ui.esc(c.name)}</div>
            <div class="opc-contact-org">${ui.esc(c.org || '')}</div>
            <a class="opc-contact-tel" href="tel:${ui.esc(c.phone)}">${ui.esc(c.phone)}</a>
          </div>`,
          )
          .join('')}
      </div>

      <div class="tr-note" style="margin-top:14px">
        报名请通过上方官方联系方式，缴费后由主办方发放通知书并拉入班群。
      </div>
    </section>

    <div class="tr-disclaimer">${ui.esc(z.disclaimer || '')}</div>
  </div>`;

  return {
    title: '浙江大学 OPC 培训',
    content: html,
    showBack: true,
    async mount() {
      /* 纯展示页，暂无需绑定交互 */
    },
  };
}

export default { renderTrainingOpc, projectSwitcher };
