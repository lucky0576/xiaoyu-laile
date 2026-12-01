# -*- coding: utf-8 -*-
"""
生成《小鱼来了 · 公安联网备案办理指引与材料清单》
"""
import os
import re as _re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

FONT = '微软雅黑'
NAVY = RGBColor(0x0D, 0x2B, 0x4E)
BLUE = RGBColor(0x1A, 0x6D, 0xFF)
TEAL = RGBColor(0x0F, 0x7B, 0x8A)
GREY = RGBColor(0x60, 0x70, 0x89)
BODY = RGBColor(0x33, 0x3D, 0x4D)
GOLD = RGBColor(0xB4, 0x53, 0x09)
RED = RGBColor(0xC0, 0x39, 0x2B)


def set_font(run, size=10.5, bold=False, color=None):
    run.font.name = FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.append(rFonts)
    for a in ('w:eastAsia', 'w:ascii', 'w:hAnsi'):
        rFonts.set(qn(a), FONT)


def para(doc, text='', size=10.5, bold=False, color=None, align=None,
         before=0, after=6, line=1.7, first=0):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if first:
        pf.first_line_indent = Cm(first)
    if text:
        set_font(p.add_run(text), size=size, bold=bold, color=color)
    return p


def h1(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=14, bold=True, color=NAVY)
    pPr = p._p.get_or_add_pPr()
    pbdr = OxmlElement('w:pBdr')
    b = OxmlElement('w:bottom')
    b.set(qn('w:val'), 'single')
    b.set(qn('w:sz'), '10')
    b.set(qn('w:space'), '2')
    b.set(qn('w:color'), '1A6DFF')
    pbdr.append(b)
    pPr.append(pbdr)


def h2(doc, t):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.3
    set_font(p.add_run(t), size=11.5, bold=True, color=BLUE)


def body(doc, t):
    return para(doc, t, size=10.5, color=BODY, first=0.74, after=6, line=1.72)


def bullet(doc, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.4)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.65
    set_font(p.add_run('· '), size=10.5, bold=True, color=TEAL)
    set_font(p.add_run(t), size=10.5, color=BODY)


def num_item(doc, n, t):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.55)
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.65
    set_font(p.add_run('%s. ' % n), size=10.5, bold=True, color=BLUE)
    set_font(p.add_run(t), size=10.5, color=BODY)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def table(doc, headers, rows, widths=None, fs=9, bold_last=False, center_cols=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = 'Table Grid'
    t.autofit = False
    tblLayout = OxmlElement('w:tblLayout')
    tblLayout.set(qn('w:type'), 'fixed')
    t._tbl.tblPr.append(tblLayout)
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ''
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        set_font(p.add_run(h), size=fs, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        shade(c, '0D2B4E')
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        last = bold_last and ri == len(rows) - 1
        for i, v in enumerate(row):
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            sv = str(v)
            numeric = bool(_re.fullmatch(r'[\d\.,%\-—/（）()日月年个天次]+', sv.strip())) if sv.strip() else False
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if (numeric or (center_cols and i in center_cols)) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.3
            set_font(p.add_run(sv), size=fs, bold=last, color=RGBColor(0x16, 0x20, 0x2E))
            if last:
                shade(cells[i], 'FDF6EC')
            elif ri % 2 == 1:
                shade(cells[i], 'F4F7FC')
    if widths:
        for i, w in enumerate(widths):
            t.columns[i].width = Cm(w)
            for row in t.rows:
                row.cells[i].width = Cm(w)
    for row in t.rows:
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def callout(doc, lines, fill='F0F7FF'):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.rows[0].cells[0]
    shade(c, fill)
    c.text = ''
    first = True
    for text, bold, color in lines:
        p = c.paragraphs[0] if first else c.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.6
        set_font(p.add_run(text), size=10.5, bold=bold, color=color)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


# ====================================================================== #
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.1)
sec.top_margin = sec.bottom_margin = Cm(2.0)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

# ---------------- 标题 ----------------
para(doc, '公安联网备案办理指引与材料清单', size=22, bold=True, color=NAVY,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para(doc, '杭州硕鱼科技有限公司 · xiaoyulaile.online', size=11, color=TEAL,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para(doc, '编制日期：2026-12-01', size=9.5, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, after=14)

# ---------------- ⚠️ 前置问题 ----------------
callout(doc, [
    ('⚠️ 办理前必须先解决的一件事：服务器在境外', True, RED),
    ('本机核查结果：域名 xiaoyulaile.online 解析到 154.221.23.7，'
     '该 IP 归属「香港 · 東區柴灣 · Yisu Cloud LTD」。', False, BODY),
    ('公安联网备案要求填写「服务器接入信息」（接入商、IP、机房所在地），'
     '并要求网站服务器在中华人民共和国境内。境外服务器无法完成公安备案，'
     '即使提交也会被属地公安机关驳回或要求整改。', False, BODY),
    ('更需要注意的是：ICP 备案本身也要求境内服务器。'
     '现在 ICP 已下证、但实际解析到香港，属于「备案与接入不一致」，'
     '被核查到可能被注销备案。', False, RED),
], fill='FFF3F3')

# ---------------- 一、先解决服务器问题 ----------------
h1(doc, '一、先解决服务器问题（三选一）')

h2(doc, '方案 A：迁回境内（推荐）')
body(doc, '买一台境内云服务器，把应用迁过去，然后做「接入商变更」或「新增接入」，再办公安备案。')
bullet(doc, '推荐：阿里云 / 腾讯云 / 华为云的杭州或上海节点，2 核 4G 约 100—300 元/月。')
bullet(doc, '现有备案号「浙ICP备2026106644号-1」可以继续用，在接入商系统里做「新增接入」即可，不用重新备案。')
bullet(doc, '本站是零依赖 Node 应用 + JSON 文件存储，迁移只需要拷贝代码目录和 data 目录，约 1 小时可完成。')
bullet(doc, '迁移后公安备案填境内服务器的接入商、IP、机房所在地，正常通过。')

h2(doc, '方案 B：境内 CDN 回源（可过渡，成本较高）')
body(doc, '用阿里云 CDN 或腾讯云 CDN 做境内节点，回源到香港。'
          '域名已有 ICP 备案，可以接入 CDN。但：')
bullet(doc, '公安备案仍要填真实的服务器接入信息，CDN 不等于服务器；')
bullet(doc, '境内 CDN 回源境外，带宽费用较高，且部分 CDN 商对境外回源有限制；')
bullet(doc, '本质上没解决「服务器在境外」这个合规问题，只解决了访问速度。')
para(doc, '结论：不推荐把它当最终方案，最多作为迁移前的过渡。', size=10.5, color=RED, bold=True, first=0.74, after=6)

h2(doc, '方案 C：不办（风险自负）')
body(doc, '依据《计算机信息网络国际联网安全保护管理办法》第十二条，'
          '网站应在网络正式联通之日起 30 日内办理公安备案。逾期未办，'
          '公安机关可依据该办法第二十三条责令限期改正、给予警告，'
          '情节严重的可处 5000 元以下罚款，并可能被要求关停。')
para(doc, '现实情况：很多小站没办也确实活着，但一旦被举报或抽查，就是必须处理的问题。'
          '而且未办公安备案的站点，在申请支付、小程序、部分平台合作时会被卡。',
     size=10.5, color=BODY, first=0.74, after=6)

# ---------------- 二、法律依据与时限 ----------------
doc.add_page_break()
h1(doc, '二、法律依据与办理时限')

table(doc, ['项目', '内容'], [
    ['法律依据', '《计算机信息网络国际联网安全保护管理办法》（公安部令第 33 号）第十二条'],
    ['办理主体', '互联单位、接入单位、使用计算机信息网络国际联网的法人和其他组织'],
    ['办理时限', '自网络正式联通之日起 30 日内'],
    ['受理机关', '所在地省、自治区、直辖市人民政府公安机关指定的受理机关（杭州为属地公安机关网安部门）'],
    ['办理方式', '线上自助办理为主，也可到属地县/区级公安局线下咨询'],
    ['办理平台', '全国互联网安全管理服务平台　https://beian.mps.gov.cn'],
    ['承诺时限', '各地不同，多数为 7 个工作日左右'],
    ['备案成功后', '需在 30 日内将公安联网备案号展示在网站底部'],
], widths=[3.4, 12.4], fs=9.5)

# ---------------- 三、材料清单 ----------------
h1(doc, '三、所需材料清单')

body(doc, '以下按平台填写顺序分组。所有材料需准备清晰的电子版（照片或扫描件），'
          '单个文件建议不超过 5MB，格式 JPG / PNG。')

h2(doc, '3.1 主体材料（企业）')
table(doc, ['序号', '材料', '要求', '状态'], [
    ['1', '营业执照', '彩色扫描件或清晰照片，需加盖公章', '已有'],
    ['2', '法定代表人身份证（人像面）', '彩色，四角完整，无反光', '已有'],
    ['3', '法定代表人身份证（国徽面）', '同上', '已有'],
    ['4', '法定代表人手机号', '需能接收验证码', '已有'],
], widths=[1.4, 5.4, 7.0, 2.0], fs=9)

para(doc, '', after=6)
h2(doc, '3.2 网站负责人材料（如非法人本人，需额外授权书）')
table(doc, ['序号', '材料', '要求', '状态'], [
    ['5', '网站负责人身份证（人像面 + 国徽面）', '若负责人即法人，可复用第 2、3 项', '视情况'],
    ['6', '手持身份证人像面照片', '半身照，面部与证件信息清晰可辨，不能遮挡', '需拍摄'],
    ['7', '网站负责人手机号', '需能接收验证码，且与实名信息一致', '已有'],
    ['8', '授权委托书', '负责人非法人时需提供，加盖公章 + 法人签字', '视情况'],
], widths=[1.4, 5.4, 7.0, 2.0], fs=9)

para(doc, '', after=6)
h2(doc, '3.3 网站与域名材料')
table(doc, ['序号', '材料', '内容 / 要求', '状态'], [
    ['9', '域名证书', '在域名注册商后台下载，证明域名归属本公司', '需下载'],
    ['10', 'ICP 备案号', '浙ICP备2026106644号-1', '已有'],
    ['11', '网站名称', '小鱼来了（需与 ICP 备案的网站名称一致）', '已有'],
    ['12', '域名列表', 'xiaoyulaile.online（含 www 子域名）', '已有'],
    ['13', '网站服务内容说明', '见下方 3.4 建议文案', '需整理'],
], widths=[1.4, 5.0, 7.4, 2.0], fs=9)

para(doc, '', after=6)
h2(doc, '3.4 网站服务内容说明（可直接用这段）')
callout(doc, [
    ('网站名称：小鱼来了', True, NAVY),
    ('服务内容：面向中小企业的产业信息发布与对接平台。'
     '用户可发布项目、贸易供需、活动赛事、科技成果等信息，'
     '平台提供 AI 辅助的标题生成、摘要整理、行业与城市标签匹配。'
     '另提供政策信息聚合（含政府公开政策与通知的整理展示）、'
     '招投标公告信息聚合（数据来源为各地公共资源交易平台公开信息）、'
     '以及场景供需对接信息展示。', False, BODY),
    ('不涉及：新闻采编发布、网络出版、网络视听、在线交易支付、'
     '网络游戏、直播、论坛社区（仅实名用户间的项目群聊）。', False, BODY),
], fill='F7F9FC')

para(doc, '', after=6)
h2(doc, '3.5 服务器与接入信息（当前卡在这里）')
table(doc, ['序号', '字段', '当前实际情况'], [
    ['14', '接入服务商', '香港 Yisu Cloud LTD（AS142403）— 境外，需更换'],
    ['15', '服务器 IP', '154.221.23.7 — 境外，需更换'],
    ['16', '机房所在地', '香港柴灣 — 境外，需更换'],
], widths=[1.4, 5.0, 9.4], fs=9)
para(doc, '这一组三项是公安备案的必填项，也是当前无法通过的根本原因。'
          '完成第一节的服务器迁移后，这三项会变成境内云服务商的信息，即可正常提交。',
     size=10.5, color=RED, first=0.74, after=6, bold=True)

para(doc, '', after=6)
h2(doc, '3.6 安全管理制度（部分属地公安机关要求）')
table(doc, ['序号', '材料', '说明'], [
    ['17', '网站安全管理制度', '可用模板改写，说明账号管理、权限分级、日志留存、数据备份'],
    ['18', '信息发布审核制度', '说明发布内容的审核流程（本站有 AI 审核 + 人工复核）'],
    ['19', '违法信息应急处置预案', '说明发现违法信息后的处置流程与时限'],
    ['20', '网络安全责任人', '姓名、职务、联系电话（一般填法定代表人）'],
], widths=[1.4, 5.4, 9.0], fs=9)

# ---------------- 四、办理流程 ----------------
doc.add_page_break()
h1(doc, '四、办理流程（六步）')

num_item(doc, 1, '准备材料：按第三节清单备齐，所有图片清晰、四角完整、无反光。')
num_item(doc, 2, '注册登录：打开 https://beian.mps.gov.cn，点「用户登录」，'
                  '通过公安部「互联网+政务服务」平台登录（需手机号 + 实名/人脸核验）。')
num_item(doc, 3, '下载指引：在平台「下载中心」下载《网站备案指引》和操作手册，'
                  '第一次办理建议先通读一遍，各地字段要求略有差异。')
num_item(doc, 4, '新增主体：填写主体信息（企业名称、统一社会信用代码、经营范围等），'
                  '上传营业执照，等待主体核验通过。')
num_item(doc, 5, '新办网站申请：【业务办理】→【网站业务】→【新办网站申请】，填写：')
bullet(doc, '网站基本信息：网站名称、域名、ICP 备案号、网站语种、服务类型')
bullet(doc, '网站负责人信息：姓名、身份证、手机号、邮箱')
bullet(doc, '服务器接入信息：接入服务商、IP、机房所在地')
bullet(doc, '网站服务内容说明（用 3.4 那段）')
bullet(doc, '上传手持身份证照片等附件')
num_item(doc, 6, '提交审核：提交后属地公安机关审核，多数地区 7 个工作日左右。'
                  '在【我的】→【我的服务商】可查看审核结果。')

para(doc, '', after=8)
callout(doc, [
    ('审核通过后还有一件事', True, NAVY),
    ('拿到公安联网备案号后，需在 30 日内把备案号展示在网站底部，'
     '链接指向 https://beian.mps.gov.cn 。', False, BODY),
    ('本站已经做好位置了——首页页脚现在显示 ICP 备案号，'
     '公安备案号下来后在同一位置加一行即可，我改一处就能全站生效。', False, BODY),
], fill='F0F9FA')

# ---------------- 五、常见驳回原因 ----------------
h1(doc, '五、常见驳回原因（提前避开）')

table(doc, ['驳回原因', '怎么避免'], [
    ['服务器在境外 / 接入商信息不实', '先把服务器迁回境内，填真实的接入商与 IP（本次主要风险点）'],
    ['网站名称与 ICP 备案不一致', '公安备案的网站名称必须与 ICP 备案的完全一致：「小鱼来了」'],
    ['手持身份证照片不合格', '必须半身照、面部与证件信息同时清晰，不能只拍证件或只拍脸'],
    ['网站服务内容写得含糊', '按 3.4 那段写清楚做什么、不做什么，避免出现「新闻」「支付」「游戏」等敏感词'],
    ['域名未实名或未备案', '确认域名已实名认证、ICP 备案有效，且备案主体与营业执照一致'],
    ['联系不上负责人', '填写的手机号必须能打通，审核人员可能会电话核实'],
], widths=[5.4, 10.4], fs=9)

# ---------------- 六、本站信息速查 ----------------
h1(doc, '六、本站信息速查（填写时直接对照）')

table(doc, ['字段', '内容'], [
    ['主办单位名称', '杭州硕鱼科技有限公司'],
    ['统一社会信用代码', '91330108MAKRA7183D'],
    ['企业类型', '有限责任公司（自然人独资）'],
    ['法定代表人', '卢云'],
    ['联系电话', '134 5669 3544'],
    ['注册地址', '浙江省杭州市滨江区西兴街道滨文路 7 号 1 幢 24 楼 2402-4 室'],
    ['登记机关', '杭州高新技术产业开发区（滨江）市场监督管理局'],
    ['网站名称', '小鱼来了'],
    ['网站域名', 'xiaoyulaile.online'],
    ['ICP 备案号', '浙ICP备2026106644号-1'],
    ['ICP 备案查询', 'https://beian.miit.gov.cn/'],
    ['公安备案平台', 'https://beian.mps.gov.cn'],
    ['当前服务器', '154.221.23.7（香港 · 需更换）'],
], widths=[5.0, 11.0], fs=9.5)

para(doc, '', after=16)
para(doc, '编制：小鱼来了技术团队', size=9.5, color=GREY, after=3)
para(doc, '说明：以上流程与材料基于公开信息整理，具体要求以属地公安机关及平台最新指引为准。',
     size=9, color=GREY)

out = os.path.join(os.getcwd(), 'docs', '小鱼来了-公安联网备案办理指引.docx')
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print('OK:', out)
print('paragraphs:', len(doc.paragraphs), 'tables:', len(doc.tables))
