/**
 * 小鱼来了 — 招商大使报名 / 考核 / 授权
 *
 * 背景：丽水经济技术开发区招商专题页要「全国招募 100 位招商大使」。
 * 大使的职责是把身边的产业资源（想扩产、想搬迁、想新建基地的企业）对接到园区。
 *
 * 为什么单独建一个集合，而不复用 stewards（主理人）：
 *   主理人是「付费买身份」的城市/行业/渠道代理人，有年费与审核；
 *   招商大使是「免费报名 + 按结果激励」的举荐人，量大、门槛低。
 *
 * ── 2026-12 改版：加硬性门槛 + 考核 ──
 * 用户要求「报名需要审核条件：年龄 35 岁以上、行业 8 年以上、在当地有一定人脉资源；
 * 前期通过考核才能授权」。
 *
 * 所以现在的链路是：
 *   报名（填门槛信息）→ 系统先做资格预判 → 做考核题 → 及格（qualified）
 *   → 人工复核（approved，才真正授权）→ 开始对接线索
 *
 * 为什么资格预判在提交时就拦：
 *   不满足硬门槛的人不该占用名额，也不该白做一套题。
 *   但预判只拦「明确不达标」，资料真实与否仍由人工复核 ——
 *   年龄/年限是自述的，考核与复核才是真正的过滤手段。
 */
import db, { newId } from '../store/db.js';

const GOAL = 100;

/** 硬性门槛（用户口径） */
const MIN_AGE = 35;
const MIN_YEARS = 8;

/** 考核及格线（百分制） */
const QUIZ_PASS = 80;

const col = () => db.collection('invest_ambassadors');

/** 去掉尖括号、限长，避免把 HTML 塞进后台 */
function clean(v, n = 120) {
  return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
}

function num(v, fallback = 0) {
  const n = Number(String(v == null ? '' : v).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

/** 手机号宽松校验：11 位大陆手机，或 7-20 位带国际前缀 */
export function normalizePhone(v) {
  const s = String(v || '').replace(/[\s-]/g, '');
  if (/^1[3-9]\d{9}$/.test(s)) return s;
  if (/^\+?\d{7,20}$/.test(s)) return s;
  return '';
}

/*
 * ── 考核题库 ──
 * 题目围绕「丽水经开区基本情况 + 招商常识 + 场景判断」，
 * 目的不是考倒人，而是确认报名者真的了解这个园区、能讲清楚。
 * 答案不下发到前端：GET 只给题干和选项，判分在服务端。
 */
const QUIZ = [
  {
    id: 'q1',
    q: '丽水经济技术开发区是哪一年升级为国家级经济技术开发区的？',
    options: ['2003 年', '2010 年', '2014 年', '2019 年'],
    answer: 2,
  },
  {
    id: 'q2',
    q: '园区重点招引的四大产业方向是？',
    options: [
      '纺织服装、食品加工、家具制造、造纸',
      '特色半导体、健康医药、成套装备、新材料',
      '钢铁冶炼、煤炭化工、水泥建材、玻璃',
      '电子商务、直播带货、跨境电商、物流',
    ],
    answer: 1,
  },
  {
    id: 'q3',
    q: '园区设立的绿色产业母基金规模是？',
    options: ['3 亿元', '10 亿元', '30 亿元', '100 亿元'],
    answer: 2,
  },
  {
    id: 'q4',
    q: '丽水机场是哪一年在经开区通航的？',
    options: ['2021 年', '2023 年', '2025 年', '2027 年'],
    answer: 2,
  },
  {
    id: 'q5',
    q: '从丽水坐高铁到杭州大约需要多久？',
    options: ['40 分钟', '1.5 小时', '3 小时', '5 小时'],
    answer: 1,
  },
  {
    id: 'q6',
    q: '一位企业主说「我们想扩产，但担心山里招不到工程师」。最合适的回应是？',
    options: [
      '直接说「来了就知道」，先把人请过来再说',
      '先了解他需要什么岗位、多少人，再介绍园区技师学院、产教融合基地与半导体工匠学院的培养能力',
      '告诉他招不到人可以去周边城市招',
      '承诺园区可以帮他解决所有用人问题',
    ],
    answer: 1,
  },
  {
    id: 'q7',
    q: '关于项目落地激励，正确的说法是？',
    options: [
      '可以先向企业承诺一个具体金额，推动签约',
      '激励按落地情况一事一议，以正式协议为准，个人不擅自承诺',
      '激励由大使自己出，平台不参与',
      '签完约立刻现金发放，不用等落地',
    ],
    answer: 1,
  },
  {
    id: 'q8',
    q: '拿到一条企业线索后，第一步最该做的是？',
    options: [
      '立刻把企业老板手机号发到群里',
      '先确认企业基本情况（行业、投资规模、用地/厂房需求）与对方意愿，再报给园区招商部门',
      '直接约园区领导见面',
      '先谈自己能得到多少奖励',
    ],
    answer: 1,
  },
  {
    id: 'q9',
    q: '以下哪种做法会损害大使身份？',
    options: [
      '如实告知园区现有条件与不足',
      '把平台内部线索转卖给第三方中介',
      '带企业实地考察后如实反馈顾虑',
      '帮企业对接园区招商部门',
    ],
    answer: 1,
  },
  {
    id: 'q10',
    q: '招商大使与平台的关系，正确的理解是？',
    options: [
      '雇佣关系，按月领工资',
      '合作伙伴：免费报名、通过考核与复核后授权，按落地结果获得激励',
      '只要报名就自动获得授权',
      '需要先交一笔加盟费',
    ],
    answer: 1,
  },
];

/** 给前端的题库：只有题干与选项，不含答案 */
export function quizPublic() {
  return {
    passScore: QUIZ_PASS,
    total: QUIZ.length,
    questions: QUIZ.map((x, i) => ({ no: i + 1, id: x.id, q: x.q, options: x.options })),
  };
}

/** 已报名数量（含候补），用于页面显示「已确认 N/100」 */
export function stats() {
  const all = col().all();
  const approved = all.filter((x) => x.status === 'approved').length;
  const waitlist = all.filter((x) => x.status === 'waitlist').length;
  return {
    goal: GOAL,
    total: all.length,
    approved,
    pending: all.filter((x) => x.status === 'pending').length,
    qualified: all.filter((x) => x.status === 'qualified').length,
    waitlist,
    remaining: Math.max(0, GOAL - approved),
    minAge: MIN_AGE,
    minYears: MIN_YEARS,
    quizPass: QUIZ_PASS,
  };
}

/**
 * 提交报名。
 * 同一个手机号重复提交不新增，而是更新已有记录（保留原 id 与创建时间与考核成绩），
 * 避免同一个大使刷出十几条把名额顶满。
 */
export function submit(user, body = {}) {
  const name = clean(body.name, 40);
  const phone = normalizePhone(body.phone);
  if (!name) {
    const e = new Error('请填写姓名');
    e.statusCode = 400;
    e.code = 'name_required';
    throw e;
  }
  if (!phone) {
    const e = new Error('请填写正确的手机号');
    e.statusCode = 400;
    e.code = 'phone_invalid';
    throw e;
  }

  /* ── 硬门槛：明确不达标就直接拒，别让人白做题 ── */
  const age = Math.round(num(body.age, 0));
  if (!age) {
    const e = new Error(`请填写年龄（需 ${MIN_AGE} 岁以上）`);
    e.statusCode = 400;
    e.code = 'age_required';
    throw e;
  }
  if (age < MIN_AGE) {
    const e = new Error(`年龄需 ${MIN_AGE} 岁以上，暂不符合招商大使条件`);
    e.statusCode = 400;
    e.code = 'age_below_min';
    throw e;
  }
  const years = Math.round(num(body.years, 0));
  if (!years) {
    const e = new Error(`请填写从业年限（需 ${MIN_YEARS} 年以上）`);
    e.statusCode = 400;
    e.code = 'years_required';
    throw e;
  }
  if (years < MIN_YEARS) {
    const e = new Error(`从业年限需 ${MIN_YEARS} 年以上，暂不符合招商大使条件`);
    e.statusCode = 400;
    e.code = 'years_below_min';
    throw e;
  }
  const localNetwork = clean(body.localNetwork, 500);
  if (localNetwork.length < 10) {
    const e = new Error('请说明你在当地的人脉资源（至少 10 字），例如认识的商会、企业、政府部门');
    e.statusCode = 400;
    e.code = 'local_network_required';
    throw e;
  }

  const rows = col().all();
  const dup = rows.find((x) => x.phone === phone);
  const s = stats();
  /*
   * 候补判定按「已被受理的人数」算，不按总条数 ——
   * 否则重复提交与未审记录会把名额提前占满。
   */
  const status = s.approved + s.pending + s.qualified >= GOAL ? 'waitlist' : 'pending';

  const patch = {
    name,
    phone,
    age,
    years,
    city: clean(body.city, 40),
    province: clean(body.province, 40),
    org: clean(body.org, 80),
    role: clean(body.role, 40),
    industry: clean(body.industry, 40),
    localNetwork,
    resources: clean(body.resources, 500),
    wechat: clean(body.wechat, 60),
    source: clean(body.source, 40) || 'lishui-topic',
    userId: user ? user.id : '',
    updatedAt: new Date().toISOString(),
  };

  if (dup) {
    /* 已通过考核的，重新提交资料不清空考核成绩 */
    const keep = {
      quizScore: dup.quizScore,
      quizPassed: dup.quizPassed,
      quizAt: dup.quizAt,
      quizAnswers: dup.quizAnswers,
    };
    const updated = col().update(dup.id, { ...patch, ...keep });
    return { item: updated, updated: true, status: updated.status };
  }

  const item = col().insert({
    id: newId('amb'),
    ...patch,
    status,
    createdAt: new Date().toISOString(),
  });
  return { item, updated: false, status: item.status };
}

/**
 * 提交考核答案。
 *
 * 判分只在服务端做（前端拿不到答案）。及格后状态进入 qualified（待人工复核），
 * 不及格保持 pending，允许重做 —— 题目是园区常识，重做几次能过不是坏事。
 */
export function submitQuiz(id, answers = {}) {
  const row = col().get(id);
  if (!row) {
    const e = new Error('报名记录不存在');
    e.statusCode = 404;
    e.code = 'not_found';
    throw e;
  }
  if (row.status === 'approved') {
    const e = new Error('你已通过审核并获得授权，无需再考核');
    e.statusCode = 400;
    e.code = 'already_approved';
    throw e;
  }

  let correct = 0;
  const detail = [];
  for (const [i, q] of QUIZ.entries()) {
    const picked = Number(answers[q.id] != null ? answers[q.id] : answers[i]);
    const ok = Number.isInteger(picked) && picked === q.answer;
    if (ok) correct += 1;
    detail.push({ id: q.id, picked: Number.isInteger(picked) ? picked : -1, correct: ok });
  }
  const score = Math.round((correct / QUIZ.length) * 100);
  const passed = score >= QUIZ_PASS;

  const next = passed && row.status === 'pending' ? 'qualified' : row.status;
  const updated = col().update(id, {
    quizScore: score,
    quizPassed: passed,
    quizAt: new Date().toISOString(),
    quizAnswers: detail,
    status: next,
    updatedAt: new Date().toISOString(),
  });

  return {
    score,
    passed,
    passScore: QUIZ_PASS,
    correct,
    total: QUIZ.length,
    status: updated ? updated.status : row.status,
    /* 及格了才把选择题对错给出来，方便本人复盘；不及格只说分数 */
    detail: passed ? detail : undefined,
  };
}

/** 后台列表：按状态筛，默认全部 */
export function adminList({ status = '', keyword = '' } = {}) {
  let rows = col().all();
  if (status && status !== 'all') rows = rows.filter((x) => x.status === status);
  const kw = String(keyword || '').trim().toLowerCase();
  if (kw) {
    rows = rows.filter((x) =>
      [x.name, x.phone, x.city, x.org, x.industry, x.resources, x.localNetwork]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kw)),
    );
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, 300);
}

/**
 * 授权：只有「考核通过（qualified）」的才能批复成 approved。
 * 用户要求「前期通过考核才能授权」——这条卡在这里，不靠后台自觉。
 */
export function review(id, status) {
  const ok = ['approved', 'waitlist', 'rejected', 'pending', 'qualified'];
  if (!ok.includes(status)) return null;
  const row = col().get(id);
  if (!row) return null;
  if (status === 'approved' && !row.quizPassed) {
    const e = new Error('该报名者尚未通过考核，不能授权');
    e.statusCode = 400;
    e.code = 'quiz_not_passed';
    throw e;
  }
  return col().update(id, { status, reviewedAt: new Date().toISOString() });
}

export default {
  submit,
  submitQuiz,
  quizPublic,
  stats,
  adminList,
  review,
  normalizePhone,
  GOAL,
  MIN_AGE,
  MIN_YEARS,
  QUIZ_PASS,
};
