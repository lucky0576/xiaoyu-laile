# -*- coding: utf-8 -*-
"""首页加「中甲AI 产教合作」横栏入口"""
import io

p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

# ① 新增横栏 HTML（放在 braincoBarHtml 之前）
anchor = """  const braincoBarHtml = `<a class="brainco-bar" href="#/brainco">"""
assert anchor in s, 'brainco bar anchor not found'

bar = """  /* 产教合作伙伴横栏：中甲AI */
  const zhongjiaBarHtml = `<a class="brainco-bar zhongjia-bar" href="#/zhongjia">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🎓 产教合作伙伴 · 中甲AI</div>
      <div class="brainco-bar-t">AI 职业技能实训 · AIGC 影视创作 × AI 大模型开发</div>
      <div class="brainco-bar-d">20000㎡ 教学科研总部 · 1000+ 联动高校 · 1000+ 就业合作单位</div>
      <div class="brainco-bar-chips">
        <span>AIGC 短剧</span><span>大模型 / RAG</span><span>真实项目实训</span><span>人才输送</span>
      </div>
      <div class="brainco-bar-cta">进入专题 · 看课程与五大合作方向 ›</div>
    </div>
    <div class="zhongjia-bar-art" aria-hidden="true"><b>中甲AI</b><i>产教合作</i></div>
  </a>`;

"""
s = s.replace(anchor, bar + anchor, 1)

# ② 注册到 SECTIONS
anchor2 = "    brainco: braincoBarHtml,"
assert anchor2 in s
s = s.replace(anchor2, "    brainco: braincoBarHtml,\n    zhongjia: zhongjiaBarHtml,", 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 首页横栏已加')

# ③ 样式
p = 'public/static/styles.css'
s = io.open(p, encoding='utf-8').read()
if '.zhongjia-bar' in s:
    print('② 样式已存在')
    raise SystemExit(0)

css = '''

/* 首页 · 中甲AI 产教合作横栏 */
.zhongjia-bar { background: linear-gradient(120deg, #0b1f3a 0%, #123a5e 58%, #1d6f8c 100%); }
.zhongjia-bar-art {
  flex: none;
  width: 128px;
  text-align: center;
  color: #fff;
}
.zhongjia-bar-art b {
  display: block;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #ffd98a;
}
.zhongjia-bar-art i {
  display: block;
  margin-top: 4px;
  font-style: normal;
  font-size: 11px;
  letter-spacing: 3px;
  color: rgba(255, 255, 255, .7);
}
@media (max-width: 720px) {
  .zhongjia-bar-art { display: none; }
}
'''

s = s.rstrip() + css
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 样式已加')
