/**
 * 小鱼来了 — AI 培训 · 产学融合（机构合作）
 *
 * 路由：#/training
 *
 * 定位（2026-12 调整）：
 *   主线是**跟机构合作做产学融合**，不是招散户学员。
 *   所以页面结构是「合作导向」，学员报名收在页面后半段作为次要入口。
 *
 * 读者决策顺序（面向机构决策者）：
 *   ① 你们是谁、三方各出什么（第一屏讲清分工，别让人以为我们卖课）
 *   ② 我们在做的是什么事（产学融合三句话）
 *   ③ 你属于哪类机构（4 类，对号入座）
 *   ④ 有哪几种合作方式（6 种，看清自己能选哪种）
 *   ⑤ 三方各得什么（学校/企业/学生）
 *   ⑥ 课程底座（中甲的两条赛道 4 个班型，作为可复用内容）
 *   ⑦ 合作怎么走（5 步）
 *   ⑧ 合作 FAQ
 *   ⑨ 提交合作意向（主表单）
 *   ⑩ 我是学生，想报名（次表单）
 */

import { service } from './api.js';
import * as ui from './ui.js';
import { projectSwitcher } from './views-training-opc.js';

export async function renderTraining(ctx, query) {
  const r = await service.trainingMeta().catch(() => null);
  const d = r?.data || r || {};

  const meta = d.meta || {};
  const stats = d.stats || [];
  const partnerTypes = d.partnerTypes || [];
  const groups = d.groups || [];
  const coopModels = d.coopModels || [];
  const benefits = d.benefits || [];
  const partnerFlow = d.partnerFlow || [];
  const partnerFaq = d.partnerFaq || [];
  const intentOptions = d.intentOptions || [];
  const tracks = d.tracks || [];
  const jobs = d.jobs || [];
  const teachers = d.teachers || [];
  const facts = d.facts || [];
  const flow = d.flow || [];
  const perks = d.perks || [];
  const faq = d.faq || [];
  const intents = d.intents || [];

  // #/training?intent=xxx 预选学员班型；#/training?v=student 直接滚到学员区
  const presetIntent = String(query?.intent || 'unsure');
  const goStudent = String(query?.v || '') === 'student';

  const html = `
  <div class="page tr-page">
    ${projectSwitcher(d.projects || [], 'zhongjia')}

    <!-- ① Hero -->
    <section class="tr-hero">
      <div class="tr-hero-badge">🤝 ${ui.esc(meta.badge || '产学融合 · 机构合作')}</div>
      <div class="tr-hero-brand">${ui.esc(meta.operator || '小鱼来了')} × ${ui.esc(meta.partner || '中甲AI')}</div>
      <h1 class="tr-hero-t">${meta.headline || '把 AI 课程搬进学校，<br>把产业项目带进课堂'}</h1>
      <div class="tr-hero-sub">${ui.esc(meta.subtitle || '')}</div>
      <div class="tr-hero-d">${ui.esc(meta.intro || '')}</div>

      <div class="tr-roles">
        ${(meta.roles || [])
          .map(
            (x) => `<div class="tr-role">
            <div class="tr-role-who">${ui.esc(x.who)}</div>
            <div class="tr-role-t">${ui.esc(x.t)}</div>
            <div class="tr-role-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>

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

      <a class="tr-cta-btn" href="#tr-partner-form">提交合作意向：先聊清双方各出什么 →</a>
      <div class="tr-hero-alt">
        我是个人想学？<a href="#tr-student">直接报名 →</a>
        ${
          groups.length
            ? `<div class="tr-hero-alt2">
          单位 / 园区 / 协会想组织成班？<a href="#tr-partner-form">谈定向培养 →</a>
          （含 ${groups.map((g) => ui.esc(g.name)).join('、')}）
        </div>`
            : ''
        }
      </div>
    </section>

    <!-- ② 合作对象 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">找谁合作</div>
      <h2 class="tr-sec-t">这四类机构，用法不一样</h2>
      <div class="tr-ptypes">
        ${partnerTypes
          .map(
            (x) => `<div class="tr-ptype">
            <div class="tr-ptype-head">
              <span class="tr-ptype-ico">${ui.esc(x.icon)}</span>
              <div class="tr-ptype-name">${ui.esc(x.name)}</div>
            </div>
            <div class="tr-ptype-d">${ui.esc(x.d)}</div>
            <div class="tr-ptype-fit">
              ${(x.fit || []).map((f) => `<span>${ui.esc(f)}</span>`).join('')}
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ③ 六种合作模式 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">怎么合作</div>
      <h2 class="tr-sec-t">六种模式，从轻到重自己选</h2>
      <div class="tr-models">
        ${coopModels
          .map(
            (x) => `<div class="tr-model">
            <div class="tr-model-top">
              <span class="tr-model-no">${ui.esc(x.no)}</span>
              <span class="tr-model-ico">${ui.esc(x.icon)}</span>
              <span class="tr-model-name">${ui.esc(x.name)}</span>
            </div>
            <div class="tr-model-d">${ui.esc(x.d)}</div>
            <div class="tr-model-split">
              <div><span>我们出</span><b>${ui.esc(x.ours)}</b></div>
              <div><span>你出</span><b>${ui.esc(x.theirs)}</b></div>
            </div>
            ${x.cycle ? `<div class="tr-model-cycle">⏱ ${ui.esc(x.cycle)}</div>` : ''}
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-note">轻的可以先做一次师资培训或一门课共建，跑通了再谈基地与订单班——不建议一上来签大额框架。</div>
    </section>

    <!-- ③.5 定向培养人群（含退役军人）-->
    ${
      groups.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">定向培养</div>
      <h2 class="tr-sec-t">这些群体，适合成班学</h2>
      <div class="tr-note" style="margin-top:4px;margin-bottom:12px">
        下面这些群体通常是<strong>有组织地成班</strong>，而不是零散报名——
        单位、园区、协会都可以来谈，成班的效率和政策匹配度都比个人报名高。
      </div>
      <div class="tr-groups">
        ${groups
          .map(
            (g) => `<div class="tr-group">
            <div class="tr-group-head">
              <span class="tr-group-ico">${ui.esc(g.icon)}</span>
              <div>
                <div class="tr-group-name">${ui.esc(g.name)}</div>
                <div class="tr-group-sub">${ui.esc(g.sub || '')}</div>
              </div>
            </div>
            <div class="tr-group-d">${ui.esc(g.d)}</div>

            ${
              (g.fit || []).length
                ? `<div class="tr-group-fit">
              ${(g.fit || []).map((f) => `<span>${ui.esc(f)}</span>`).join('')}
            </div>`
                : ''
            }

            ${
              g.trackNote
                ? `<div class="tr-group-track">📚 ${ui.esc(g.trackNote)}</div>`
                : ''
            }

            ${
              g.policy
                ? `<div class="tr-group-policy">
              <div class="tr-group-policy-t">📋 政策支持</div>
              <div class="tr-group-policy-d">${ui.esc(g.policy)}</div>
              ${g.policyNote ? `<div class="tr-group-policy-n">${ui.esc(g.policyNote)}</div>` : ''}
            </div>`
                : ''
            }

            <a class="tr-group-cta" href="#tr-partner-form">以单位身份谈成班 →</a>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ④ 三方各得什么 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">各得什么</div>
      <h2 class="tr-sec-t">合作不是请客吃饭，是三方都拿到东西</h2>
      <div class="tr-benefits">
        ${benefits
          .map(
            (b) => `<div class="tr-benefit">
            <div class="tr-benefit-head"><span>${ui.esc(b.icon)}</span>${ui.esc(b.who)}</div>
            <div class="tr-benefit-list">
              ${(b.items || []).map((x) => `<div class="tr-benefit-li">${ui.esc(x)}</div>`).join('')}
            </div>
          </div>`,
          )
          .join('')}
      </div>
    </section>

    <!-- ⑤ 课程底座 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">课程底座</div>
      <h2 class="tr-sec-t">可复用的两条课程线</h2>
      <div class="tr-note" style="margin-top:4px;margin-bottom:12px">
        下面的班型是中甲AI 的现成课程，合作时可以直接搬进你们的培养方案或培训产品里。
      </div>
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
                </div>`,
                )
                .join('')}
            </div>
            ${t.link ? `<a class="tr-track-link" href="${ui.esc(t.link)}" target="_blank" rel="noopener">查看完整课程大纲 ↗</a>` : ''}
          </div>`,
          )
          .join('')}
      </div>
      <div class="tr-note">课程与价格引自中甲AI 官方公开信息，合作价与班期按协议与当期政策确定。</div>
    </section>

    <!-- ⑥ 合作流程 -->
    <section class="tr-sec">
      <div class="tr-sec-tag">怎么推进</div>
      <h2 class="tr-sec-t">五步，从一次沟通开始</h2>
      <div class="tr-flow tr-flow-5">
        ${partnerFlow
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

    <!-- ⑦ 合作 FAQ -->
    ${
      partnerFaq.length
        ? `<section class="tr-sec">
      <div class="tr-sec-tag">机构常问</div>
      <h2 class="tr-sec-t">合作前你大概会问这些</h2>
      <div class="tr-faq">
        ${partnerFaq
          .map(
            (f, i) => `<div class="tr-faq-item" data-i="p${i}">
            <div class="tr-faq-q">${ui.esc(f.q)}<span class="tr-faq-ar">＋</span></div>
            <div class="tr-faq-a hide">${ui.esc(f.a)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ⑧ 机构合作表单（主） -->
    <section class="tr-sec tr-form-wrap" id="tr-partner-form">
      <h2 class="tr-sec-t" style="margin-top:0">提交合作意向</h2>
      <div class="tr-form-d">
        填完 1 个工作日内会有同事联系你。<b>第一次沟通不收费、不签协议</b>，先聊清楚双方能各出什么、适配哪种模式。
      </div>
      <div class="tr-form">
        <div class="tr-field full">
          <label>机构名称 <span class="req">*</span></label>
          <input class="input" id="p-org" placeholder="学校 / 企业 / 机构全称" maxlength="120">
        </div>
        <div class="tr-field">
          <label>机构类型 <span class="req">*</span></label>
          <select class="input" id="p-orgType">
            ${partnerTypes.map((x) => `<option value="${ui.esc(x.key)}">${ui.esc(x.icon)} ${ui.esc(x.name)}</option>`).join('')}
            <option value="other">其他</option>
          </select>
        </div>
        <div class="tr-field">
          <label>所在城市</label>
          <input class="input" id="p-city" placeholder="如 杭州（选填）" maxlength="40">
        </div>
        <div class="tr-field">
          <label>联系人 <span class="req">*</span></label>
          <input class="input" id="p-contact" placeholder="怎么称呼" maxlength="40">
        </div>
        <div class="tr-field">
          <label>职务</label>
          <input class="input" id="p-title" placeholder="如 教务处长 / 校企合作负责人（选填）" maxlength="40">
        </div>
        <div class="tr-field">
          <label>联系电话 <span class="req">*</span></label>
          <input class="input" id="p-phone" placeholder="手机或座机" maxlength="30" inputmode="tel">
        </div>
        <div class="tr-field">
          <label>想谈哪种合作</label>
          <select class="input" id="p-intent">
            ${intentOptions.map((x) => `<option value="${ui.esc(x.value)}">${ui.esc(x.label)}</option>`).join('')}
          </select>
        </div>
        <div class="tr-field full">
          <label>你们的情况 / 想解决的问题</label>
          <textarea class="textarea" id="p-message" rows="4"
            placeholder="例如：我们是职业院校，有数字媒体专业 120 人，想加 AI 方向课程，缺师资和实训项目；或者：我们是电商公司，想给 20 人市场团队做 AIGC 内容内训（选填）"
            maxlength="1500"></textarea>
        </div>
        <button class="tr-submit" id="p-submit">提交合作意向</button>
        <div class="tr-form-tip">${ui.esc(meta.contactNote || '')}</div>
      </div>
    </section>

    <!-- ⑨ 学员入口（次） -->
    <section class="tr-sec tr-student-wrap" id="tr-student">
      <div class="tr-sec-tag">个人学员</div>
      <h2 class="tr-sec-t">我是个人，想直接学</h2>
      <div class="tr-form-d">
        ${ui.esc(meta.studentNote || '')}
      </div>

      <div class="tr-student-facts">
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
        ⚠️ 以上为中甲AI 官方公开的历史就业区间，不是承诺的保底薪资。任何机构承诺「包就业、保底薪」都不现实。
      </div>

      <div class="tr-form tr-form-student">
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
          <textarea class="textarea" id="t-message" rows="3" placeholder="例如：做过电商设计，零基础想转 AIGC 短剧（选填）" maxlength="1000"></textarea>
        </div>
        <button class="tr-submit tr-submit-alt" id="t-submit">提交报名咨询</button>
      </div>

      ${
        teachers.length
          ? `<details class="tr-teachers-fold">
        <summary>授课老师（${teachers.length} 位）</summary>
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
      </details>`
          : ''
      }

      ${
        facts.length
          ? `<details class="tr-teachers-fold">
        <summary>办学信息</summary>
        <div class="tr-facts">
          ${facts.map((f) => `<div class="tr-fact"><span>${ui.esc(f.k)}</span><b>${ui.esc(f.v)}</b></div>`).join('')}
        </div>
      </details>`
          : ''
      }

      ${
        faq.length
          ? `<details class="tr-teachers-fold">
        <summary>学员常见问题（${faq.length} 条）</summary>
        <div class="tr-faq">
          ${faq
            .map(
              (f, i) => `<div class="tr-faq-item" data-i="s${i}">
              <div class="tr-faq-q">${ui.esc(f.q)}<span class="tr-faq-ar">＋</span></div>
              <div class="tr-faq-a hide">${ui.esc(f.a)}</div>
            </div>`,
            )
            .join('')}
        </div>
      </details>`
          : ''
      }
    </section>

    <div class="tr-disclaimer">${ui.esc(meta.disclaimer || '')}</div>
  </div>`;

  return {
    title: 'AI 培训 · 产学融合',
    content: html,
    showBack: true,
    async mount(root) {
      /* ---- FAQ 折叠（两个区都绑定）---- */
      root.querySelectorAll('.tr-faq').forEach((box) => {
        box.addEventListener('click', (e) => {
          const item = e.target.closest('.tr-faq-item');
          if (!item) return;
          const a = item.querySelector('.tr-faq-a');
          const ar = item.querySelector('.tr-faq-ar');
          const open = !a.classList.contains('hide');
          a.classList.toggle('hide', open);
          ar.textContent = open ? '＋' : '－';
          item.classList.toggle('open', !open);
        });
      });

      /* ---- 机构合作提交 ---- */
      const pBtn = root.querySelector('#p-submit');
      pBtn?.addEventListener('click', async () => {
        const pick = (s) => (root.querySelector(s)?.value || '').trim();
        const body = {
          org: pick('#p-org'),
          orgType: pick('#p-orgType'),
          city: pick('#p-city'),
          contact: pick('#p-contact'),
          title: pick('#p-title'),
          phone: pick('#p-phone'),
          intent: pick('#p-intent'),
          message: pick('#p-message'),
          source: 'training-partner',
        };
        if (!body.org) return ui.toast('请填写机构名称', 'err');
        if (!body.contact) return ui.toast('请填写联系人', 'err');
        if (!body.phone) return ui.toast('请填写联系电话', 'err');

        pBtn.disabled = true;
        pBtn.textContent = '提交中…';
        try {
          const res = await service.trainingPartner(body);
          const msg = res?.message || res?.data?.message || '已收到，同事会联系你';
          root.querySelector('#tr-partner-form .tr-form').innerHTML = `
            <div class="tr-form-done">
              <div class="tr-done-ico">✅</div>
              <div class="tr-done-t">合作意向已提交</div>
              <div class="tr-done-d">${ui.esc(msg)}</div>
              <div class="tr-done-s">第一次沟通先对齐需求：你们的生源/团队情况、想解决的问题、能投入的资源，然后我们再给方案。</div>
            </div>`;
        } catch (err) {
          pBtn.disabled = false;
          pBtn.textContent = '提交合作意向';
          ui.toast(err.message || '提交失败，请稍后重试', 'err');
        }
      });

      /* ---- 学员报名提交 ---- */
      const tBtn = root.querySelector('#t-submit');
      tBtn?.addEventListener('click', async () => {
        const pick = (s) => (root.querySelector(s)?.value || '').trim();
        const body = {
          name: pick('#t-name'),
          phone: pick('#t-phone'),
          city: pick('#t-city'),
          intent: pick('#t-intent') || 'unsure',
          message: pick('#t-message'),
          source: 'training-student',
        };
        if (!body.name) return ui.toast('请填写姓名', 'err');
        if (!body.phone) return ui.toast('请填写手机号', 'err');

        tBtn.disabled = true;
        tBtn.textContent = '提交中…';
        try {
          const res = await service.trainingEnroll(body);
          const msg = res?.message || res?.data?.message || '已收到，老师会联系你';
          root.querySelector('.tr-form-student').innerHTML = `
            <div class="tr-form-done">
              <div class="tr-done-ico">✅</div>
              <div class="tr-done-t">报名已提交</div>
              <div class="tr-done-d">${ui.esc(msg)}</div>
              <div class="tr-done-s">老师会先确认你的基础和目标，再建议班型——不合适会直说。</div>
            </div>`;
        } catch (err) {
          tBtn.disabled = false;
          tBtn.textContent = '提交报名咨询';
          ui.toast(err.message || '提交失败，请稍后重试', 'err');
        }
      });

      /* ---- 从链接带 ?v=student 进来，直接滚到学员区 ---- */
      if (goStudent) {
        setTimeout(() => {
          root.querySelector('#tr-student')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 300);
      }
    },
  };
}

export default { renderTraining };
