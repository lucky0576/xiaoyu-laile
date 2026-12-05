/**
 * 小鱼来了 — AI 培训（中甲AI 授权招生）
 *
 * 路由：#/training
 *
 * 读者决策顺序：
 *   ① 你们是谁、凭什么招这个生（代理商身份说清楚，别装成自己办学）
 *   ② 学什么、多少钱、学多久
 *   ③ 学完能干什么、拿多少（官方公开区间，不承诺包就业）
 *   ④ 谁教
 *   ⑤ 怎么报名、要走几步
 *   ⑥ 小鱼来了额外给什么（真实项目 + 人才库）
 *   ⑦ 常见问题
 *   ⑧ 报名表单
 */

import { service } from './api.js';
import * as ui from './ui.js';

export async function renderTraining(ctx, query) {
  const r = await service.trainingMeta().catch(() => null);
  const d = r?.data || r || {};
  const meta = d.meta || {};
  const stats = d.stats || [];
  const tracks = d.tracks || [];
  const jobs = d.jobs || [];
  const teachers = d.teachers || [];
  const facts = d.facts || [];
  const flow = d.flow || [];
  const faq = d.faq || [];
  const perks = d.perks || [];
  const intents = d.intents || [];

  // 从别处跳过来时预选班型：#/training?intent=aigc-pro
  const presetIntent = String(query?.intent || 'unsure');

  const html = `
  <div class="page tr-page">

    <!-- ① Hero -->
    <section class="tr-hero">
      <div class="tr-hero-badge">🎓 ${ui.esc(meta.operator || '小鱼来了')} · ${ui.esc(meta.badge || '授权招生点')}</div>
      <h1 class="tr-hero-t">学 AI，<br>然后在产业里用上它</h1>
      <div class="tr-hero-d">${ui.esc(meta.intro || '')}</div>
      <div class="tr-hero-stats">
        ${stats
          .map(
            (s) => `<div class="tr-stat">
            <div class="tr-stat-n">${ui.esc(s.n)}</div>
            <div class="tr-stat-l">${ui.esc(s.l)}</div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-hero-roles">
        ${(meta.roles || [])
          .map(
            (x) => `<div class="tr-role">
            <span class="tr-role-k">${ui.esc(x.t)}</span>
            <span class="tr-role-d">${ui.esc(x.d)}</span>
          </div>`,
          )
          .join('')}
      </div>
      <a class="tr-cta-btn" href="#tr-form">先咨询一下：选方向 → 看班型 → 报名</a>
    </section>

    <!-- ② 两大方向 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">学什么</div>
      <h2 class="tr-sec-t">两条主线，选一条走到底</h2>
      <div class="tr-tracks">
        ${tracks
          .map(
            (t) => `<div class="tr-track">
            <div class="tr-track-head">
              <span class="tr-track-ico">${ui.esc(t.icon)}</span>
              <div class="tr-track-name-wrap">
                <div class="tr-track-name">${ui.esc(t.name)}</div>
                <div class="tr-track-sub">${ui.esc(t.sub)}</div>
              </div>
            </div>
            <div class="tr-track-tools">${ui.esc(t.tools)}</div>
            <div class="tr-track-for"><b>适合谁</b>${ui.esc(t.forWho || '')}</div>
            <div class="tr-plans">
              ${(t.plans || [])
                .map(
                  (p) => `<div class="tr-plan ${p.highlight ? 'hl' : ''}">
                  <div class="tr-plan-top">
                    <div class="tr-plan-name">${ui.esc(p.name)}</div>
                    ${p.tag ? `<span class="tr-plan-tag">${ui.esc(p.tag)}</span>` : ''}
                  </div>
                  <div class="tr-plan-meta">${ui.esc(p.meta)}</div>
                  <div class="tr-plan-price">
                    ${p.price === '咨询' ? '<b>价格咨询</b>' : `<b>${ui.esc(p.price)}</b><span>${ui.esc(p.priceUnit || '元')}</span>`}
                  </div>
                  <button class="tr-plan-btn" type="button" data-intent="${ui.esc(p.key)}">咨询这个班</button>
                </div>`,
                )
                .join('')}
            </div>
            ${t.link ? `<a class="tr-track-link" href="${ui.esc(t.link)}" target="_blank" rel="noopener">查看完整课程大纲 ↗</a>` : ''}
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-note">课程与价格引自中甲AI 官方公开信息，当期班型与优惠以中甲官方发布为准。</div>
    </section>

    <!-- ③ 就业方向 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">学完能干什么</div>
      <h2 class="tr-sec-t">就业方向与薪资区间</h2>
      <div class="tr-jobs">
        ${jobs
          .map(
            (j) => `<div class="tr-job">
            <div class="tr-job-track">${ui.esc(j.track)}</div>
            <div class="tr-job-roles">${ui.esc(j.roles)}</div>
            <div class="tr-job-range">${ui.esc(j.range)}<span>${ui.esc(j.unit)}</span></div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-note">
        ⚠️ 以上为中甲AI 官方公开的历史就业区间，不是我们承诺的保底薪资。
        实际薪资取决于个人能力、城市与岗位匹配，任何机构承诺「包就业、保底薪」都不现实。
      </div>
    </section>

    <!-- ④ 师资 -->
    ${
      teachers.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">谁教</div>
      <h2 class="tr-sec-t">授课老师</h2>
      <div class="tr-teachers">
        ${teachers
          .map(
            (t) => `<div class="tr-teacher">
            <div class="tr-teacher-name">${ui.esc(t.name)}</div>
            <div class="tr-teacher-role">${ui.esc(t.role)}</div>
            <div class="tr-teacher-desc">${ui.esc(t.desc)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ⑤ 办学信息 -->
    ${
      facts.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">办学信息</div>
      <h2 class="tr-sec-t">课在哪上、谁发的证</h2>
      <div class="tr-facts">
        ${facts
          .map(
            (f) => `<div class="tr-fact">
            <span>${ui.esc(f.k)}</span><b>${ui.esc(f.v)}</b>
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-note">
        课程由中甲AI 研发并授课、发证；小鱼来了 只负责招生咨询与报名对接，不参与教学。
      </div>
    </section>`
        : ''
    }

    <!-- ⑥ 报名流程 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">怎么报名</div>
      <h2 class="tr-sec-t">四步，不用先交钱</h2>
      <div class="tr-flow">
        ${flow
          .map(
            (f) => `<div class="tr-flow-step">
            <div class="tr-flow-no">${ui.esc(f.no)}</div>
            <div class="tr-flow-t">${ui.esc(f.t)}</div>
            <div class="tr-flow-d">${ui.esc(f.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑦ 小鱼来了额外给什么 -->
    ${
      perks.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">我们的额外价值</div>
      <h2 class="tr-sec-t">学完不只拿一张证</h2>
      <div class="tr-perks">
        ${perks
          .map(
            (p) => `<div class="tr-perk">
            <div class="tr-perk-ico">${ui.esc(p.icon)}</div>
            <div class="tr-perk-t">${ui.esc(p.t)}</div>
            <div class="tr-perk-d">${ui.esc(p.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ⑧ FAQ -->
    ${
      faq.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">常见问题</div>
      <h2 class="tr-sec-t">你可能想问</h2>
      <div class="tr-faq">
        ${faq
          .map(
            (f, i) => `<div class="tr-faq-item" data-i="${i}">
            <div class="tr-faq-q">${ui.esc(f.q)}<span class="tr-faq-ar">＋</span></div>
            <div class="tr-faq-a hide">${ui.esc(f.a)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ⑨ 报名表单 -->
    <section class="tr-sec tr-form-wrap" id="tr-form">
      <h2 class="tr-sec-t" style="margin-top:0">留下联系方式，老师联系你</h2>
      <div class="tr-form-d">
        填完 1 个工作日内会有老师加你，聊清基础和目标再决定要不要报。
        <b>不收费、不强制签约。</b>
      </div>
      <div class="tr-form">
        <div class="tr-field">
          <label>姓名 <span class="req">*</span></label>
          <input class="input" id="t-name" placeholder="怎么称呼你" maxlength="40">
        </div>
        <div class="tr-field">
          <label>手机号 <span class="req">*</span></label>
          <input class="input" id="t-phone" placeholder="方便联系你的手机号" maxlength="30" inputmode="tel">
        </div>
        <div class="tr-field">
          <label>所在城市</label>
          <input class="input" id="t-city" placeholder="如 杭州（选填）" maxlength="40">
        </div>
        <div class="tr-field">
          <label>想咨询的班型</label>
          <select class="input" id="t-intent">
            ${intents
              .map(
                (x) =>
                  `<option value="${ui.esc(x.value)}" ${x.value === presetIntent ? 'selected' : ''}>${ui.esc(x.label)}</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="tr-field full">
          <label>你的情况 / 想问的问题</label>
          <textarea class="textarea" id="t-message" rows="3" placeholder="例如：做过电商设计，零基础想转 AIGC 短剧；或者想问能不能周末上课（选填）" maxlength="1000"></textarea>
        </div>
        <button class="tr-submit" id="t-submit">提交报名咨询</button>
        <div class="tr-form-tip">${ui.esc(meta.contactNote || '')}</div>
      </div>
    </section>

    <div class="tr-disclaimer">${ui.esc(meta.disclaimer || '')}</div>
  </div>`;

  return {
    title: 'AI 培训 · 中甲AI 授权招生',
    content: html,
    showBack: true,
    async mount(root) {
      /* FAQ 折叠 */
      root.querySelector('.tr-faq')?.addEventListener('click', (e) => {
        const item = e.target.closest('.tr-faq-item');
        if (!item) return;
        const a = item.querySelector('.tr-faq-a');
        const ar = item.querySelector('.tr-faq-ar');
        const open = !a.classList.contains('hide');
        a.classList.toggle('hide', open);
        ar.textContent = open ? '＋' : '－';
        item.classList.toggle('open', !open);
      });

      /* 点「咨询这个班」→ 预选班型并滚到表单 */
      root.querySelector('.tr-tracks')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-intent]');
        if (!btn) return;
        const sel = root.querySelector('#t-intent');
        if (sel) sel.value = btn.dataset.intent;
        root.querySelector('#tr-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => root.querySelector('#t-name')?.focus(), 400);
      });

      /* 提交 */
      const btn = root.querySelector('#t-submit');
      btn?.addEventListener('click', async () => {
        const pick = (s) => (root.querySelector(s)?.value || '').trim();
        const body = {
          name: pick('#t-name'),
          phone: pick('#t-phone'),
          city: pick('#t-city'),
          intent: pick('#t-intent') || 'unsure',
          message: pick('#t-message'),
          source: 'training-page',
        };
        if (!body.name) return ui.toast('请填写姓名', 'err');
        if (!body.phone) return ui.toast('请填写手机号', 'err');

        btn.disabled = true;
        btn.textContent = '提交中…';
        try {
          const res = await service.trainingEnroll(body);
          const msg = (res && (res.message || res?.data?.message)) || '已收到，老师会联系你';
          root.querySelector('.tr-form').innerHTML = `
            <div class="tr-form-done">
              <div class="tr-done-ico">✅</div>
              <div class="tr-done-t">报名已提交</div>
              <div class="tr-done-d">${ui.esc(msg)}</div>
              <div class="tr-done-s">老师会先确认你的基础和目标，再建议班型——不合适会直说，不会硬推。</div>
            </div>`;
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '提交报名咨询';
          ui.toast(err.message || '提交失败，请稍后重试', 'err');
        }
      });
    },
  };
}

export default { renderTraining };
