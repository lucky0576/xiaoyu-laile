/**
 * 小鱼来了 — 招募 100 位招商大使（独立页 #/ambassador）
 *
 * 从丽水专题页拆出来的。原因：报名要先过资格门槛（35 岁以上、行业 8 年以上、
 * 当地有人脉资源）再做题考核，一整套流程塞在专题页中间太长，
 * 而且专题页的锚点滚动对「来报名」的人不友好 —— 他只想填表。
 *
 * 链路：填资格信息 → 提交 → 做 10 道考核题 → 80 分及格 →
 *       状态进 qualified（待复核）→ 后台复核通过才 approved（授权）。
 *
 * 为什么把门槛校验放前端也做一遍：
 *   后端才是权威（前端可绕过），但前端先拦能省掉一次往返，
 *   也让人在填的时候就明白自己够不够条件，而不是提交完被拒。
 */
import * as ui from './ui.js';
import { api } from './api.js';

const GOAL = 100;
const MIN_AGE = 35;
const MIN_YEARS = 8;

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

/* 资格条件：直接写死在这里，与后端 MIN_AGE / MIN_YEARS 保持一致 */
const RULES = [
  { icon: '🎂', t: `年龄 ${MIN_AGE} 岁以上`, d: '需要有足够的社会阅历与判断力，能独立与企业主对话' },
  { icon: '📅', t: `行业经验 ${MIN_YEARS} 年以上`, d: '在某一产业或企业服务领域有长期积累，不是刚入行' },
  { icon: '🤝', t: '当地有一定人脉资源', d: '认识本地企业、商会、园区或政府部门，能真正把线索引到' },
  { icon: '📝', t: '通过考核才能授权', d: '报名后需完成 10 道园区常识与场景判断题，80 分及格；通过后由招商部门复核授权' },
];

export async function renderAmbassador(ctx) {
  return {
    title: '招募 100 位招商大使 · 小鱼来了',
    content: '<div class="page amb-page"><div class="amb-wrap" id="amb-root"></div></div>',
    async mount(root) {
      const host = root.querySelector('#amb-root');
      if (!host) return;

      let stats = { goal: GOAL, approved: 0, pending: 0, qualified: 0, remaining: GOAL };
      try {
        stats = (await api.get('/api/ambassador/stats')) || stats;
      } catch {
        /* 统计拿不到不影响页面，用默认值显示 */
      }

      const pct = Math.min(100, Math.round(((stats.approved || 0) / (stats.goal || GOAL)) * 100));

      host.innerHTML = `
        <a class="amb-back" href="#/lishui">‹ 返回丽水经开区专题</a>

        <div class="amb-hero">
          <span class="amb-hero-tag">全国招募</span>
          <h1 class="amb-hero-t">招募 ${GOAL} 位招商大使</h1>
          <p class="amb-hero-d">
            把身边想扩产、想建基地的企业，对接到丽水经济技术开发区。
            你提供线索，园区负责洽谈落地。
          </p>
          <div class="amb-progress">
            <div class="amb-progress-bar"><i style="width:${pct}%"></i></div>
            <div class="amb-progress-txt">
              已确认 <b>${stats.approved || 0}</b> / ${stats.goal || GOAL} 人${
                stats.qualified ? ` · ${stats.qualified} 人已过考核待复核` : ''
              }${stats.pending ? ` · ${stats.pending} 人待考核` : ''}${
                stats.remaining > 0
                  ? ` · 还剩 <b>${stats.remaining}</b> 个名额`
                  : ' · 本期名额已满，可报名候补'
              }
            </div>
          </div>
        </div>

        <h2 class="amb-h2">担任招商大使需要什么条件</h2>
        <div class="amb-rules">
          ${RULES.map(
            (r) => `<div class="amb-rule">
              <span class="amb-rule-ico">${r.icon}</span>
              <div class="amb-rule-body">
                <b>${ui.esc(r.t)}</b>
                <span>${ui.esc(r.d)}</span>
              </div>
            </div>`,
          ).join('')}
        </div>
        <div class="amb-tip">
          不符合条件的也不用气馁：<b>企业主可以直接走「我要入驻」</b>，
          园区招商部门同样会对接你的落地需求。
          <a href="#/inquiry">去填写入驻需求 ›</a>
        </div>

        <div class="amb-three">
          <div class="amb-col">
            <div class="amb-col-t">👤 谁能做</div>
            <ul class="amb-ul">${WHO.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
          </div>
          <div class="amb-col">
            <div class="amb-col-t">🤝 做什么</div>
            <ul class="amb-ul">${DUTY.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
          </div>
          <div class="amb-col">
            <div class="amb-col-t">🎁 你能得到</div>
            <ul class="amb-ul">${GAIN.map((x) => `<li>${ui.esc(x)}</li>`).join('')}</ul>
          </div>
        </div>

        <h2 class="amb-h2" id="amb-form-anchor">第一步：填写报名信息</h2>
        <div class="card card-pad">
          <div class="amb-form">
            <div class="amb-field"><label>姓名 <i>*</i></label>
              <input class="input" id="amb-name" maxlength="20" placeholder="你的姓名"></div>
            <div class="amb-field"><label>手机 <i>*</i></label>
              <input class="input" id="amb-phone" inputmode="numeric" maxlength="20" placeholder="11 位手机号"></div>
            <div class="amb-field"><label>年龄 <i>*</i></label>
              <input class="input" id="amb-age" inputmode="numeric" maxlength="3" placeholder="需 ${MIN_AGE} 岁以上"></div>
            <div class="amb-field"><label>从业年限 <i>*</i></label>
              <input class="input" id="amb-years" inputmode="numeric" maxlength="2" placeholder="需 ${MIN_YEARS} 年以上"></div>
            <div class="amb-field"><label>所在城市</label>
              <input class="input" id="amb-city" maxlength="20" placeholder="如 杭州、上海"></div>
            <div class="amb-field"><label>单位 / 身份</label>
              <input class="input" id="amb-org" maxlength="40" placeholder="公司、商会、机构或职务"></div>
            <div class="amb-field"><label>主要行业</label>
              <input class="input" id="amb-ind" maxlength="20" placeholder="如 半导体、医药、装备"></div>
            <div class="amb-field"><label>微信（选填）</label>
              <input class="input" id="amb-wx" maxlength="30" placeholder="便于加群"></div>
          </div>
          <div class="amb-field mt8">
            <label>当地的人脉资源 <i>*</i></label>
            <textarea class="input" id="amb-net" rows="3" maxlength="500"
              placeholder="至少写 10 个字：例如认识哪些本地企业、商会、园区或政府部门，能帮你把线索引进去"></textarea>
          </div>
          <div class="amb-field mt8">
            <label>你手上的企业资源（选填）</label>
            <textarea class="input" id="amb-res" rows="3" maxlength="500"
              placeholder="例如：认识 5 家想扩产的汽车零部件厂，2 家在做半导体材料"></textarea>
          </div>
          <div class="tiny dim mt8" id="amb-hint">提交后进入考核，通过考核由招商部门复核授权。</div>
          <button class="btn btn-primary btn-block mt12" id="amb-submit" type="button">提交报名，进入考核</button>
          <div class="tiny dim center mt8">报名免费。项目落地后的激励按实际情况另行商定，以正式协议为准。</div>
        </div>

        <div id="amb-quiz-slot"></div>
      `;

      const hint = host.querySelector('#amb-hint');
      const say = (msg, color) => {
        if (!hint) return;
        hint.textContent = msg || '';
        hint.style.color = color || '';
      };

      /* ── 第一步：提交报名（含硬门槛校验） ── */
      let lastId = '';
      let lastPhone = '';

      host.querySelector('#amb-submit')?.addEventListener('click', async () => {
        const btn = host.querySelector('#amb-submit');
        if (!btn || btn.disabled) return;

        const payload = {
          name: (host.querySelector('#amb-name')?.value || '').trim(),
          phone: (host.querySelector('#amb-phone')?.value || '').trim(),
          age: (host.querySelector('#amb-age')?.value || '').trim(),
          years: (host.querySelector('#amb-years')?.value || '').trim(),
          city: (host.querySelector('#amb-city')?.value || '').trim(),
          org: (host.querySelector('#amb-org')?.value || '').trim(),
          industry: (host.querySelector('#amb-ind')?.value || '').trim(),
          wechat: (host.querySelector('#amb-wx')?.value || '').trim(),
          localNetwork: (host.querySelector('#amb-net')?.value || '').trim(),
          resources: (host.querySelector('#amb-res')?.value || '').trim(),
          source: 'ambassador-page',
        };

        /* 前端先拦一遍：省一次往返，也让人当场知道差在哪 */
        if (!payload.name) return say('请填写姓名', '#c0392b');
        if (!/^1[3-9]\d{9}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
          return say('请填写 11 位手机号', '#c0392b');
        }
        const age = Number(payload.age);
        if (!age) return say(`请填写年龄（需 ${MIN_AGE} 岁以上）`, '#c0392b');
        if (age < MIN_AGE) return say(`年龄需 ${MIN_AGE} 岁以上，暂不符合招商大使条件`, '#c0392b');
        const years = Number(payload.years);
        if (!years) return say(`请填写从业年限（需 ${MIN_YEARS} 年以上）`, '#c0392b');
        if (years < MIN_YEARS) return say(`从业年限需 ${MIN_YEARS} 年以上，暂不符合条件`, '#c0392b');
        if (payload.localNetwork.length < 10) {
          return say('请说明你在当地的人脉资源（至少 10 字）', '#c0392b');
        }

        btn.disabled = true;
        btn.textContent = '提交中…';
        say('正在提交…');
        try {
          const r = await api.post('/api/ambassador', payload);
          lastId = (r && r.item && r.item.id) || '';
          lastPhone = payload.phone.replace(/[\s-]/g, '');
          ui.toast('报名已提交，请完成考核', 'ok');
          say('报名已提交。请完成下面的考核题，80 分及格。', '#0e8f5f');
          btn.textContent = '已提交';
          /* 已经做过考核的（重复提交），直接提示去查看结果 */
          const done = r && r.item && r.item.quizPassed;
          if (done) {
            say('你已通过过考核，等待招商部门复核即可。', '#0e8f5f');
          }
          await mountQuiz(host, lastId, lastPhone);
        } catch (err) {
          say(err.message || '提交失败，请稍后重试', '#c0392b');
          btn.disabled = false;
          btn.textContent = '提交报名，进入考核';
        }
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* 第二步：考核                                                         */
/* ------------------------------------------------------------------ */

async function mountQuiz(host, id, phone) {
  const slot = host.querySelector('#amb-quiz-slot');
  if (!slot || !id) return;

  let quiz;
  try {
    quiz = await api.get('/api/ambassador/quiz');
  } catch {
    slot.innerHTML = '<div class="amb-quiz-note">考核题加载失败，请刷新页面重试。</div>';
    return;
  }
  const questions = (quiz && quiz.questions) || [];
  if (!questions.length) return;

  const answers = {};

  slot.innerHTML = `
    <h2 class="amb-h2" id="amb-quiz-anchor">第二步：完成考核（${quiz.total} 题，${quiz.passScore} 分及格）</h2>
    <div class="card card-pad">
      <div class="amb-quiz-hint">
        题目是园区基本情况与招商场景判断。及格后进入待复核，由招商部门人工确认后授权。
        不及格可以重做，没有次数限制。
      </div>
      <div class="amb-quiz-list">
        ${questions
          .map(
            (q) => `<div class="amb-q" data-qid="${ui.esc(q.id)}">
              <div class="amb-q-t"><span class="amb-q-no">${q.no}</span>${ui.esc(q.q)}</div>
              <div class="amb-q-opts">
                ${q.options
                  .map(
                    (o, i) => `<label class="amb-opt">
                      <input type="radio" name="ambq-${ui.esc(q.id)}" value="${i}">
                      <span>${ui.esc(o)}</span>
                    </label>`,
                  )
                  .join('')}
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <div class="tiny dim mt12" id="amb-quiz-hint">请全部作答后提交。</div>
      <button class="btn btn-primary btn-block mt8" id="amb-quiz-submit" type="button">提交考核</button>
    </div>
  `;

  slot.querySelectorAll('input[type="radio"]').forEach((el) => {
    el.addEventListener('change', () => {
      const box = el.closest('.amb-q');
      if (!box) return;
      answers[box.dataset.qid] = Number(el.value);
      box.classList.add('is-answered');
    });
  });

  slot.querySelector('#amb-quiz-submit')?.addEventListener('click', async () => {
    const btn = slot.querySelector('#amb-quiz-submit');
    const tip = slot.querySelector('#amb-quiz-hint');
    if (!btn || btn.disabled) return;
    const missing = questions.filter((q) => answers[q.id] === undefined).length;
    if (missing > 0) {
      if (tip) {
        tip.textContent = `还有 ${missing} 题没作答`;
        tip.style.color = '#c0392b';
      }
      return;
    }
    btn.disabled = true;
    btn.textContent = '判分中…';
    try {
      const r = await api.post('/api/ambassador/quiz', { id, phone, answers });
      const score = (r && r.score) || 0;
      const passed = Boolean(r && r.passed);
      if (tip) {
        tip.innerHTML = passed
          ? `✅ 得分 <b>${score}</b>，已通过考核。等待招商部门复核授权，3 个工作日内联系你。`
          : `❌ 得分 <b>${score}</b>，未达 ${quiz.passScore} 分及格线。可以点下面按钮重做。`;
        tip.style.color = passed ? '#0e8f5f' : '#c0392b';
      }
      ui.toast(passed ? `通过考核（${score} 分）` : `未通过（${score} 分）`, passed ? 'ok' : 'err');
      btn.textContent = passed ? '已通过考核' : '重新作答';
      btn.disabled = false;
      if (!passed) {
        /* 重做：清空选择，保留题目 */
        btn.addEventListener(
          'click',
          () => {
            slot.querySelectorAll('input[type="radio"]').forEach((el) => {
              el.checked = false;
            });
            Object.keys(answers).forEach((k) => delete answers[k]);
            slot.querySelectorAll('.amb-q').forEach((b) => b.classList.remove('is-answered'));
            if (tip) {
              tip.textContent = '请重新作答后提交。';
              tip.style.color = '';
            }
            btn.textContent = '提交考核';
          },
          { once: true },
        );
      }
    } catch (err) {
      if (tip) {
        tip.textContent = err.message || '提交失败';
        tip.style.color = '#c0392b';
      }
      btn.disabled = false;
      btn.textContent = '提交考核';
    }
  });
}

export default { renderAmbassador };
