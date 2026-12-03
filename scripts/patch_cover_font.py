# -*- coding: utf-8 -*-
"""
修复封面中文乱码

根因：字体候选列表只有 Windows 路径 + DejaVu，
Linux 上落到 DejaVuSans-Bold，它没有中文字形 → 中文全渲染成 □。

修法：
1. 补 Linux 常见中文字体路径（文泉驿 / Noto CJK / 思源 / 文鼎）
2. 把中文字体排在 DejaVu 之前
3. 字体找不到时**明确报错**，不要静默降级成方框
4. 顺带把落款域名改成读 SITE_DOMAIN
"""
import io

p = 'scripts/mp-daily-cover.py'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 字体候选列表 ----------
old_block = None
for marker in ['FONT_CANDIDATES', 'FONT_PATHS', 'CANDIDATES']:
    if marker in s:
        old_block = marker
        break

if old_block:
    print(f'  发现字体列表变量: {old_block}（需手工确认）')

# 直接替换 load_font 的候选列表整段
import re

# 匹配 load_font 函数体里的 for p in [...]: 结构
m = re.search(r'def load_font\(size\):(.*?)(?=\n\ndef |\n\ndef [a-z]|\n\n# )', s, re.S)
if not m:
    raise SystemExit('未找到 load_font 函数')

new_func = '''def load_font(size):
    """
    按顺序找可用的中文字体。

    注意：Linux 上如果没有中文字体，PIL 会退回 DejaVu，
    而 DejaVu 没有 CJK 字形 —— 中文会全变成 □（2026-12-03 线上踩过）。
    所以这里把中文字体排在前面，并且在全部找不到时**直接报错**，
    不要静默产出一张乱码封面。
    """
    for p in FONT_CANDIDATES:
        try:
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
        except Exception:
            continue
    raise SystemExit(
        '没有找到可用的中文字体，生成的封面会全是方框。\\n'
        '  请安装：apt install -y fonts-wqy-zenhei\\n'
        '  已尝试：\\n    ' + '\\n    '.join(FONT_CANDIDATES)
    )
'''

s = s[:m.start()] + new_func + s[m.end():]

# ---------- ② 候选列表 ----------
font_list = '''# 中文字体候选：先 Windows（本地开发），再 Linux 各种发行版常见路径
FONT_CANDIDATES = [
    # Windows
    r"C:\\Windows\\Fonts\\msyhbd.ttc",
    r"C:\\Windows\\Fonts\\msyh.ttc",
    r"C:\\Windows\\Fonts\\simhei.ttf",
    # Linux · 文泉驿正黑（Ubuntu fonts-wqy-zenhei）
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
    # Linux · Noto CJK
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
    # Linux · 思源黑体
    "/usr/share/fonts/opentype/source-han-sans/SourceHanSans-Bold.otf",
    # Linux · 文鼎
    "/usr/share/fonts/truetype/arphic/uming.ttc",
    "/usr/share/fonts/truetype/arphic/ukai.ttc",
    # 最后才用 DejaVu（无中文，仅兜底西文）
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]

'''

# 插到 import 之后、函数之前
anchor = 'import os\n'
if anchor in s:
    idx = s.index(anchor) + len(anchor)
    s = s[:idx] + '\n' + font_list + s[idx:]
    print('  已插入 FONT_CANDIDATES')
else:
    # 没有 import os 就补上
    s = 'import os\n\n' + font_list + s
    print('  已补 import os 并插入 FONT_CANDIDATES')

# ---------- ③ 落款域名读 SITE_DOMAIN ----------
s = s.replace(
    'd.text((48, H - 62), "xiaoyulaile.online", font=f_brand, fill=(226, 236, 255))',
    'd.text((48, H - 62), os.environ.get("SITE_DOMAIN", "xiaoyulaile.online"), font=f_brand, fill=(226, 236, 255))',
)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已改为读 SITE_DOMAIN')
