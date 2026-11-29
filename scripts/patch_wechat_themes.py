# -*- coding: utf-8 -*-
"""给 wechat-issue.js 加「月度主题排产」（方案 B）"""
import io

p = 'src/services/wechat-issue.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 加主题定义 ----------
anchor = "/** 编排顺序：头条优先从这些类型里挑 */"
themes = '''/* ------------------------------------------------------------------ */
/* 月度主题（方案 B：服务号每月只有 4 次群发，必须主题化）              */
/* ------------------------------------------------------------------ */

/**
 * 服务号一个月只有 4 次推送机会，这是稀缺资源。
 * 如果每次都是「随机 8 条」，读者看不出规律，也不会形成期待。
 * 所以固定成 4 个主题、固定在每月的几个时间窗发，让读者养成习惯。
 */
export const ISSUE_THEMES = [
  {
    key: 'policy',
    no: 1,
    name: '政策月报',
    subtitle: '本月可申报的补贴与扶持政策',
    dayHint: '每月 1—5 日',
    categories: ['subsidy', 'project'],
    why: '企业最关心「能拿多少钱」。月初发，正好对上申报窗口期。',
  },
  {
    key: 'business',
    no: 2,
    name: '商机速递',
    subtitle: '本月招投标精选与贸易供需',
    dayHint: '每月 8—12 日',
    categories: ['bidding', 'trade'],
    why: '招标金额、截止时间一目了然，帮企业找订单。',
  },
  {
    key: 'project',
    no: 3,
    name: '项目精选',
    subtitle: '优质项目与融资需求',
    dayHint: '每月 15—20 日',
    categories: ['project', 'tech'],
    why: '有融资需求的项目 + 找合作的项目，吸引投资人和服务商。',
  },
  {
    key: 'review',
    no: 4,
    name: '月末盘点',
    subtitle: '科技成果 · 活动 · 平台动态',
    dayHint: '每月 22—28 日',
    categories: ['tech', 'event', 'bounty', 'subsidy', 'project', 'trade', 'bidding'],
    why: '本月值得关注的成果与活动，展示平台生态与专业度。',
  },
];

export function themeByKey(key) {
  return ISSUE_THEMES.find((t) => t.key === key) || null;
}

/** 编排顺序：头条优先从这些类型里挑 */'''
assert anchor in s
s = s.replace(anchor, themes, 1)

# ---------- ② selectIssue 支持主题 ----------
old_sig = """export function selectIssue({ size = 8, date = '', dryRun = false } = {}) {
  const d = date || new Date().toISOString().slice(0, 10);
  const dayStart = Date.parse(d + 'T00:00:00Z') || nowMs();
  const pushed = dryRun ? new Set() : recentlyPushedIds(7);"""
new_sig = """export function selectIssue({ size = 8, date = '', dryRun = false, theme = '' } = {}) {
  const d = date || new Date().toISOString().slice(0, 10);
  const dayStart = Date.parse(d + 'T00:00:00Z') || nowMs();
  // 按月排产时同一主题的相邻期可能隔 7 天以上，去重窗口放宽到 20 天
  const pushed = dryRun ? new Set() : recentlyPushedIds(theme ? 20 : 7);
  const themeCfg = themeByKey(theme);
  const themeCats = themeCfg ? themeCfg.categories : null;"""
assert old_sig in s
s = s.replace(old_sig, new_sig, 1)

# 候选池按主题过滤（保留全部作为兜底，但排序时主题内优先）
old_filter = """    .filter((x) => CATEGORY_META[x.category])
    .map((x) => ({ item: x, score: scoreItem(x, dayStart) }))
    .sort((a, b) => b.score - a.score);"""
new_filter = """    .filter((x) => CATEGORY_META[x.category])
    .map((x) => {
      let sc = scoreItem(x, dayStart);
      // 主题优先：命中本期主题类型的加权，其余降权
      if (themeCats) sc += themeCats.includes(x.category) ? 120 : -80;
      return { item: x, score: sc };
    })
    .sort((a, b) => b.score - a.score);"""
assert old_filter in s
s = s.replace(old_filter, new_filter, 1)

# 头条优先级：主题内类型优先
old_head = """  // ① 头条：按优先级找分最高的
  let headline = null;
  for (const cat of HEADLINE_ORDER) {"""
new_head = """  // ① 头条：按优先级找分最高的（有主题时先走主题内的类型）
  let headline = null;
  const headOrder = themeCats ? [...themeCats, ...HEADLINE_ORDER] : HEADLINE_ORDER;
  for (const cat of headOrder) {"""
assert old_head in s
s = s.replace(old_head, new_head, 1)

# 返回体带主题信息
old_ret = """  const items = picked.slice(0, size);
  return {
    date: d,
    size: items.length,"""
new_ret = """  const items = picked.slice(0, size);
  return {
    date: d,
    theme: themeCfg ? { key: themeCfg.key, no: themeCfg.no, name: themeCfg.name, subtitle: themeCfg.subtitle, dayHint: themeCfg.dayHint } : null,
    size: items.length,"""
assert old_ret in s
s = s.replace(old_ret, new_ret, 1)

# ---------- ③ buildIssue 支持主题 ----------
old_build = """export function buildIssue(opts = {}) {
  const sel = selectIssue(opts);
  const headline = sel.headline ? buildArticle(sel.headline.item) : null;
  const others = sel.others.map((x) => buildArticle(x.item));
  const cta = buildCta();

  return {
    date: sel.date,
    size: sel.size,"""
new_build = """export function buildIssue(opts = {}) {
  const sel = selectIssue(opts);
  const headline = sel.headline ? buildArticle(sel.headline.item) : null;
  const others = sel.others.map((x) => buildArticle(x.item));
  const cta = buildCta();

  return {
    date: sel.date,
    theme: sel.theme,
    size: sel.size,"""
assert old_build in s
s = s.replace(old_build, new_build, 1)

# ---------- ④ markIssuePublished 记主题 ----------
old_mark = """    channel: meta.channel || 'manual',"""
new_mark = """    channel: meta.channel || 'manual',
    themeKey: meta.themeKey || '',
    themeName: meta.themeName || '',"""
assert old_mark in s
s = s.replace(old_mark, new_mark, 1)

# ---------- ⑤ 加月度规划 ----------
anchor2 = "export default {"
monthly = '''/* ------------------------------------------------------------------ */
/* 月度规划（方案 B 核心）                                             */
/* ------------------------------------------------------------------ */

function monthRange(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    days: end.getUTCDate(),
  };
}

/** 每期的建议发送日：取该主题时间窗的中间那天 */
function suggestedDate(year, month, theme) {
  const map = { 1: 3, 2: 10, 3: 18, 4: 25 };
  const day = map[theme.no] || 1;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toISOString().slice(0, 10);
}

/**
 * 生成某月的 4 期规划（不含正文 HTML，只有主题与选品概要）。
 * 同时对照 wechat_issues 里已发布的记录，标出每期是「待发布 / 已发布 / 已过期」。
 */
export function buildMonthlyPlan(year, month) {
  const { startDate, endDate } = monthRange(year, month);
  const published = issuesCol()
    .all()
    .filter((x) => String(x.date || '') >= startDate && String(x.date || '') <= endDate);

  const today = new Date().toISOString().slice(0, 10);

  const issues = ISSUE_THEMES.map((theme) => {
    const date = suggestedDate(year, month, theme);
    const done = published.filter((p) => p.themeKey === theme.key);
    let status = 'pending'; // pending | done | overdue
    if (done.length) status = 'done';
    else if (date < today) status = 'overdue';

    let preview = null;
    if (status !== 'done') {
      try {
        const sel = selectIssue({ size: 8, date, theme: theme.key, dryRun: true });
        preview = {
          size: sel.size,
          candidates: sel.stats.candidates,
          headline: sel.headline
            ? {
                id: sel.headline.item.id,
                title: displayTitle(sel.headline.item),
                category: sel.headline.item.category,
                score: sel.headline.score,
              }
            : null,
          others: sel.others.map((x) => ({
            id: x.item.id,
            title: displayTitle(x.item),
            category: x.item.category,
            categoryName: (CATEGORY_META[x.item.category] || {}).name || x.item.category,
          })),
        };
      } catch {
        preview = null;
      }
    }

    return {
      theme: {
        key: theme.key, no: theme.no, name: theme.name, subtitle: theme.subtitle,
        dayHint: theme.dayHint, why: theme.why, categories: theme.categories,
      },
      suggestedDate: date,
      status,
      publishedAt: done.length ? done[0].publishedAt : '',
      publishedItems: done.length ? (done[0].items || []).length : 0,
      preview,
    };
  });

  return {
    year,
    month,
    startDate,
    endDate,
    issues,
    summary: {
      total: issues.length,
      done: issues.filter((i) => i.status === 'done').length,
      pending: issues.filter((i) => i.status === 'pending').length,
      overdue: issues.filter((i) => i.status === 'overdue').length,
      articlesPerIssue: 8,
      monthlyCapacity: 32,
    },
  };
}

export default {'''
assert anchor2 in s
s = s.replace(anchor2, monthly, 1)

# ---------- ⑥ 导出 ----------
s = s.replace("""  CATEGORY_META,
  selectIssue,""", """  CATEGORY_META,
  ISSUE_THEMES,
  themeByKey,
  selectIssue,
  buildMonthlyPlan,""", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('wechat-issue.js 已加月度主题排产')
