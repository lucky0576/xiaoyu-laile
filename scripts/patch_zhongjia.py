# -*- coding: utf-8 -*-
"""中甲AI 产教合作专题页：路由 + 样式"""
import io

# ============ ① 路由 ============
p = 'public/static/app.js'
s = io.open(p, encoding='utf-8').read()

anchor = "const viewsMpArticle = lazyView(() => import('./views-mp-article.js'));"
assert anchor in s
s = s.replace(anchor, anchor + "\nconst viewsZhongjia = lazyView(() => import('./views-zhongjia.js'));", 1)

anchor2 = "    case 'mp-article':"
assert anchor2 in s
s = s.replace(anchor2, "    case 'zhongjia':\n      return viewsZhongjia.renderZhongjia(ctx, query);\n" + anchor2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 路由已注册 #/zhongjia')

# ============ ② 样式 ============
p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()
if '.zj-page' in s:
    print('② 样式已存在')
    raise SystemExit(0)

css = '''

/* ==================================================================
   中甲AI 产教合作专题页（#/zhongjia）
   ================================================================== */
.zj-page { padding-bottom: 32px; }

.zj-hero {
  border-radius: 18px;
  padding: 32px 24px 28px;
  background: linear-gradient(135deg, #0b1f3a 0%, #123a5e 55%, #1d6f8c 100%);
  color: #fff;
  margin-bottom: 14px;
}
.zj-hero-badge {
  display: inline-block;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: .5px;
  padding: 4px 12px;
  border-radius: 100px;
  background: rgba(255, 255, 255, .14);
  border: 1px solid rgba(255, 255, 255, .22);
  margin-bottom: 14px;
}
.zj-hero-t {
  margin: 0 0 12px;
  font-size: 30px;
  line-height: 1.32;
  font-weight: 800;
  letter-spacing: .5px;
}
.zj-hero-d {
  font-size: 13.5px;
  line-height: 1.85;
  color: rgba(255, 255, 255, .82);
}
.zj-hero-d b { color: #ffd98a; }
.zj-hero-tags { margin-top: 16px; display: flex; gap: 8px; flex-wrap: wrap; }
.zj-hero-tags span {
  font-size: 11.5px;
  padding: 4px 11px;
  border-radius: 100px;
  background: rgba(255, 255, 255, .1);
  color: #cfe9f5;
}

.zj-stats {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
@media (min-width: 640px) { .zj-stats { grid-template-columns: repeat(4, 1fr); } }
.zj-stat {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 13px;
  padding: 15px 12px;
  text-align: center;
}
.zj-stat-n { font-size: 21px; font-weight: 800; color: #0b74ff; letter-spacing: -.5px; }
.zj-stat-l { margin-top: 4px; font-size: 11.5px; color: #8a94a6; }

.zj-sec-t { font-size: 16.5px; font-weight: 800; color: #1d1d1f; margin-bottom: 6px; }
.zj-sec-d { font-size: 12.5px; line-height: 1.8; color: #64748b; margin-bottom: 14px; }

.zj-facts { margin-top: 12px; }
.zj-facts > div {
  display: flex;
  gap: 10px;
  font-size: 12.5px;
  line-height: 1.85;
  padding: 5px 0;
  border-bottom: 1px dashed #eef2f7;
}
.zj-facts > div:last-child { border-bottom: 0; }
.zj-facts span { flex: none; width: 44px; color: #8a94a6; }
.zj-facts b { color: #334155; font-weight: 600; word-break: break-all; }

.zj-tracks { display: grid; grid-template-columns: 1fr; gap: 12px; }
@media (min-width: 760px) { .zj-tracks { grid-template-columns: repeat(2, 1fr); } }
.zj-track {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 15px;
  padding: 16px;
}
.zj-track-head { display: flex; gap: 10px; align-items: flex-start; }
.zj-track-ico { font-size: 22px; line-height: 1.2; flex: none; }
.zj-track-name { font-size: 15.5px; font-weight: 800; color: #1d1d1f; }
.zj-track-sub { margin-top: 3px; font-size: 11.5px; color: #8a94a6; }
.zj-track-tools {
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.7;
  color: #0b6bb5;
  background: #f0f9ff;
  border-radius: 9px;
  padding: 7px 10px;
}
.zj-plan {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  background: #fbfcfe;
}
.zj-plan-name { font-size: 13px; font-weight: 700; color: #1d1d1f; }
.zj-plan-meta { margin-top: 4px; font-size: 11px; color: #8a94a6; line-height: 1.6; }
.zj-plan-price { margin-top: 6px; font-size: 15px; font-weight: 800; color: #c2410c; }
.zj-track-link {
  display: inline-block;
  margin-top: 12px;
  font-size: 12.5px;
  font-weight: 700;
  color: #0b74ff;
}

.zj-coops { display: grid; grid-template-columns: 1fr; gap: 12px; }
@media (min-width: 760px) { .zj-coops { grid-template-columns: repeat(2, 1fr); } }
.zj-coop {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 15px;
  padding: 16px;
  display: flex;
  flex-direction: column;
}
.zj-coop-top { display: flex; align-items: center; gap: 8px; }
.zj-coop-no {
  font-size: 11px;
  font-weight: 800;
  color: #0b74ff;
  background: #eff6ff;
  border-radius: 7px;
  padding: 2px 7px;
  letter-spacing: .5px;
}
.zj-coop-ico { font-size: 18px; }
.zj-coop-title { font-size: 15px; font-weight: 800; color: #1d1d1f; }
.zj-coop-desc { margin-top: 8px; font-size: 12.5px; line-height: 1.7; color: #475569; }
.zj-coop-list { margin-top: 9px; flex: 1; }
.zj-coop-li { font-size: 12px; line-height: 1.85; color: #64748b; }
.zj-coop-flow {
  margin-top: 11px;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  font-size: 11.5px;
  font-weight: 700;
  color: #15803d;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 9px;
  padding: 7px 10px;
}
.zj-coop-flow i { font-style: normal; color: #34d399; }

.zj-videos { display: grid; grid-template-columns: 1fr; gap: 12px; }
@media (min-width: 760px) { .zj-videos { grid-template-columns: repeat(2, 1fr); } }
.zj-video {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 15px;
  overflow: hidden;
}
.zj-video video {
  display: block;
  width: 100%;
  max-height: 340px;
  background: #0b1f3a;
}
.zj-video-cap { padding: 10px 13px; font-size: 12.5px; color: #475569; }
.zj-video-tag {
  display: inline-block;
  font-size: 10.5px;
  font-weight: 700;
  color: #0b74ff;
  background: #eff6ff;
  border-radius: 100px;
  padding: 1px 8px;
  margin-right: 7px;
}

.zj-teachers { display: grid; grid-template-columns: 1fr; gap: 10px; }
@media (min-width: 760px) { .zj-teachers { grid-template-columns: repeat(2, 1fr); } }
.zj-teacher {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 13px;
  padding: 14px;
}
.zj-teacher-name { font-size: 14.5px; font-weight: 800; color: #1d1d1f; }
.zj-teacher-role { margin-top: 3px; font-size: 11.5px; font-weight: 700; color: #0b6bb5; }
.zj-teacher-desc { margin-top: 7px; font-size: 12px; line-height: 1.75; color: #64748b; }

.zj-jobs { display: grid; grid-template-columns: 1fr; gap: 10px; }
@media (min-width: 760px) { .zj-jobs { grid-template-columns: repeat(2, 1fr); } }
.zj-job {
  background: #fff;
  border: 1px solid #e5e9f0;
  border-radius: 13px;
  padding: 15px;
}
.zj-job-track { font-size: 14px; font-weight: 800; color: #1d1d1f; }
.zj-job-roles { margin-top: 6px; font-size: 12px; line-height: 1.7; color: #64748b; }
.zj-job-range { margin-top: 9px; font-size: 16px; font-weight: 800; color: #c2410c; }

.zj-partners { margin-top: 10px; }
.zj-partner-line {
  display: flex;
  gap: 10px;
  font-size: 12px;
  line-height: 1.85;
  padding: 6px 0;
  border-bottom: 1px dashed #eef2f7;
}
.zj-partner-line:last-child { border-bottom: 0; }
.zj-partner-line b {
  flex: none;
  width: 52px;
  color: #0b6bb5;
  font-size: 11.5px;
}
.zj-partner-line span { color: #64748b; }

.zj-note {
  margin-top: 18px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  font-size: 11.5px;
  line-height: 1.8;
  color: #9a3412;
}

.zj-cta {
  margin-top: 18px;
  padding: 22px 20px;
  border-radius: 16px;
  background: linear-gradient(135deg, #0b74ff 0%, #0b6bb5 100%);
  color: #fff;
}
.zj-cta-t { font-size: 18px; font-weight: 800; }
.zj-cta-d { margin-top: 7px; font-size: 12.5px; line-height: 1.8; color: rgba(255, 255, 255, .85); }
.zj-cta .btn { background: #fff; color: #0b74ff; border: 0; }
.zj-cta-sub { margin-top: 12px; font-size: 11.5px; color: rgba(255, 255, 255, .8); text-align: center; }
.zj-cta-sub a { color: #ffd98a; font-weight: 700; }
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 样式已加')
