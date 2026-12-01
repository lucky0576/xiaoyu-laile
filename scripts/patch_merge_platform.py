# -*- coding: utf-8 -*-
"""
1. 「一、我们对丽水招商工作的理解」另起一页
2. 平台功能说明与截图并入申请书，作为附录 B（放在附录 A 之后）
"""
import io

p = 'scripts/make_lishui_application.py'
s = io.open(p, encoding='utf-8').read()

# ============ ① figure 支持目录覆盖 + 高度上限 ============
old_fig = """def figure(doc, name, caption, width_cm=16.0):
    path = os.path.join(FIG, name)
    if not os.path.exists(path):
        print('  WARN missing fig:', name)
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Cm(width_cm))"""
new_fig = """def figure(doc, name, caption, width_cm=16.0, max_h_cm=19.5, dir=None):
    base = dir or FIG
    path = os.path.join(base, name)
    if not os.path.exists(path):
        print('  WARN missing fig:', name)
        return
    # 按高度上限反算宽度，避免长截图撑爆页面
    from PIL import Image as _Im
    try:
        with _Im.open(path) as _im:
            _w, _h = _im.size
        use_w = min(width_cm, max_h_cm * _w / _h)
    except Exception:
        use_w = width_cm
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Cm(use_w))"""
assert old_fig in s, 'figure not found'
s = s.replace(old_fig, new_fig, 1)

# ============ ② 「一、」另起一页 ============
old_h1 = """h1(doc, '一、我们对丽水招商工作的理解')"""
new_h1 = """doc.add_page_break()
h1(doc, '一、我们对丽水招商工作的理解')"""
assert old_h1 in s
s = s.replace(old_h1, new_h1, 1)

# ============ ③ 追加附录 B ============
anchor = "out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')"
assert anchor in s

appendix_b = '''# ================= 附录 B：平台功能说明与截图 =================
SHOTS = os.path.join('docs', 'shots')

doc.add_page_break()

para(doc, '附录 B', size=13, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '丽水招商引资数字化平台', size=20, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4, font=FONT_HEI)
para(doc, '功能说明与系统截图', size=15, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=12, font=FONT_KAI)
para(doc, '（原型系统 · 2026 年 12 月）', size=10, color=GREY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=14)

# ---- B.1 平台概述 ----
h2(doc, 'B.1 平台概述')
body(doc, '丽水招商引资数字化平台是面向丽水市招商引资工作构建的一站式数字服务平台。'
          '平台围绕「让目标企业更快找到丽水、更准确理解丽水」这一目标，'
          '把分散在各部门的产业方向、政策条款、载体资源、招商动作整合到同一个入口。')
body(doc, '平台已完成原型开发并通过内部测试（79 项接口与功能断言全部通过），'
          '可在线演示。当前为原型版本，正式上线需与丽水市官方数据源对接。')

para(doc, '', after=4)
table(doc, ['项目', '说明'], [
    ['平台名称', '丽水招商引资数字化平台'],
    ['访问方式', '浏览器直接访问，支持电脑与手机（微信内可直接打开分享）'],
    ['技术架构', '零依赖 Node.js 服务端 + 原生前端，无第三方框架依赖，部署轻量'],
    ['数据存储', 'JSON 文件持久化，可平滑迁移至关系型数据库'],
    ['当前状态', '原型已上线可演示，79 项接口测试全部通过'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.2 功能模块 ----
h2(doc, 'B.2 功能模块与系统截图')
body(doc, '平台共 7 个对外页面 + 1 个后台管理页。以下截图均为实际运行界面。')

para(doc, '（一）首页：一屏看清丽水有什么', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '首页承担「第一印象」与「导航入口」两个作用。顶部为丽水实景主视觉与招商数据，'
          '中部为五大主导产业卡片，下部为「正在招募」「丽水名片」「热门政策」等模块。')
bullet(doc, '4 项核心指标：5 个主导产业集群、121 个特色半导体项目、'
            '35 处摄影创作基地、2026 年 180 个招商目标')
bullet(doc, '5 个圆形入口：产业地图 / 政策库 / 载体资源 / AI 问答 / 意向登记')
bullet(doc, '五大主导产业卡片：产业数据直接叠在配图上，一屏可看全')
figure(doc, '01-home.png', '图 B-1　平台首页（完整长截图）', dir=SHOTS)

para(doc, '（二）产业地图：看清「有什么、缺什么」', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '产业地图展示丽水「2310」先进制造业集群。点开任一产业，可查看该产业的产业链环节——'
          '绿色表示已有基础，灰色表示招商方向（缺口）。这是判断「丽水要引进什么企业」的核心依据。')
figure(doc, '02-industry.png', '图 B-2　产业地图', dir=SHOTS)

para(doc, '（三）政策库：企业能自助查到「我能享受什么」', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '政策库把分散的政策文件结构化为可检索、可匹配的条目。'
          '企业不用通读几十页文件，回答三个问题就能得到适配的政策清单。')
figure(doc, '03-policy.png', '图 B-3　政策库与智能匹配', dir=SHOTS)

para(doc, '（四）载体资源：园区、厂房、土地一站看', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '载体资源页展示丽水各区县的产业承载平台，每个载体配官方实景图，'
          '标注适合产业、空间类型与政策要点。')
figure(doc, '04-carrier.png', '图 B-4　载体资源', dir=SHOTS)

para(doc, '（五）AI 招商问答：用大白话问，直接给答案', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '企业不需要懂政策文号，直接用日常语言提问即可。'
          '系统从已整理的政策库中检索匹配，给出答案、相关政策与推荐载体。')
callout(doc, [
    ('重要说明', True, NAVY),
    ('本功能不是接入大模型自由生成，而是基于政策库的检索匹配。'
     '好处是答案不会编造，每一句都能溯源到具体政策文件——'
     '这对政府场景非常重要，避免 AI「一本正经地胡说」。', False, INK),
], fill='F0F9FA')
para(doc, '', after=2)
figure(doc, '05-ai.png', '图 B-5　AI 招商问答（示例：企业询问芯片封装政策）', dir=SHOTS)

para(doc, '（六）招商项目：三个可在线申请的项目', size=11, bold=True, color=INK, first=0.78, after=3)
bullet(doc, '成为丽水招商引资服务商——面向招商机构、园区运营方、行业协会、投资机构')
bullet(doc, '入驻丽水 AI 短剧基地——面向 AI 短剧、漫剧、MCN、AI 视频团队')
bullet(doc, '优秀短剧展示——面向丽水取景或丽水团队制作的短剧作品征集')
figure(doc, '06-projects.png', '图 B-6　招商项目页', dir=SHOTS)

para(doc, '（七）意向登记：把访问变成可跟进的线索', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '企业在线登记投资意向，系统记录联系方式、意向产业与具体需求，并自动进入后台线索池。'
          '同一号码 10 分钟内重复提交会自动去重。')
figure(doc, '07-apply.png', '图 B-7　投资意向登记', dir=SHOTS)

para(doc, '（八）后台管理：线索状态可流转、可追溯', size=11, bold=True, color=INK, first=0.78, after=3)
body(doc, '招商人员登录后台可查看全部线索，按负责人分配，'
          '状态支持「新登记 → 已联系 → 已来访 → 已落地 → 已关闭」五级流转，每次变更留痕。')
table(doc, ['后台功能', '说明'], [
    ['线索看板', '按状态汇总线索数量，一屏掌握整体进展'],
    ['线索列表', '时间 / 称呼 / 联系方式 / 公司 / 意向产业 / 需求 / 状态'],
    ['状态流转', '下拉即改状态，自动保存，留操作记录'],
    ['数据导出', '可按条件筛选后导出，便于向上级汇报'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.3 技术说明 ----
h2(doc, 'B.3 技术说明')
table(doc, ['维度', '说明'], [
    ['服务端', 'Node.js（零第三方依赖，仅使用官方内置模块），部署轻量，无供应链风险'],
    ['前端', '原生 JavaScript（ES Module）+ 原生 CSS，无框架、无构建步骤'],
    ['响应式', '电脑 / 平板 / 手机三端自适应，微信内可直接打开并转发分享'],
    ['数据存储', 'JSON 文件持久化，支持平滑迁移至 MySQL / PostgreSQL'],
    ['部署要求', '任意 Linux / Windows 服务器，1 核 1G 即可运行原型；正式版建议 2 核 4G'],
    ['安全', '接口参数校验、请求体大小限制、路径穿越防护、线索去重'],
], widths=[3.2, 12.6], fs=9.5)

# ---- B.4 数据说明 ----
h2(doc, 'B.4 数据说明')
body(doc, '本原型所有数据均来自丽水市政府及各部门公开信息，'
          '包括「2310」先进制造业集群、特色半导体产业数据、'
          '丽政发〔2025〕13 号、莲经信〔2025〕6 号、人工智能创新券、人才政策等。')
para(doc, '', after=4)
table(doc, ['数据类别', '数量', '来源'], [
    ['政策', '12 条', '丽水市政府及部门公开文件'],
    ['产业', '5 个', '「2310」先进制造业集群'],
    ['载体', '10 个', '丽水市政府官网「秀山丽水」页'],
    ['AI 问答知识库', '8 组', '基于已整理政策库'],
    ['招商项目', '3 个', '本方案设计'],
    ['短剧展示', '6 部', '原型演示数据（正式版需替换为真实作品）'],
], widths=[3.6, 2.6, 9.6], fs=9.5)

para(doc, '', after=6)
para(doc, '说明：正式上线前，平台数据需与丽水市招商、经信、数据等部门核对，'
          '确保政策口径、载体信息、产业数据与官方一致。', size=10, color=RED, first=0.78)

para(doc, '', after=12)
para(doc, '（本附录结束）', size=10, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

out = os.path.join(os.getcwd(), 'docs', '丽水招商-数字化服务申请书（含报价）.docx')'''

s = s.replace(anchor, appendix_b, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 「一、」已另起一页  ② 附录 B 已并入')
