# -*- coding: utf-8 -*-
"""
修两个致命问题

## 1. 非原子写入导致数据被清空（严重）
原来：
    LISTINGS.write_text(json.dumps(rows, ...), 'utf-8')
`write_text` 是「打开即截断」，一旦中途抛异常（比如编码错误），
文件就变成 0 字节。2026-12-04 实际发生了：
    UnicodeEncodeError: surrogates not allowed
    → data/collections/listings.json 变成 0 字节
    → 靠 /tmp 备份 + 内存数据才救回来

改为：先写 .tmp，成功后 os.replace 原子替换。

## 2. 数据里有破损的代理字符（\ud83c 这类）
JSON 里存在孤立代理字符（多半是某个 emoji 被抓坏后存进去的），
json.dumps(ensure_ascii=False) 会原样输出，写 UTF-8 时直接报错。

改为：抓下来的正文先过 sanitize()，剔除孤立代理和不可见控制符。
"""
import io

p = 'scripts/backfill-bidding-text.py'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 加 sanitize + 原子写入 ----------
anchor = "def detect_type(title, body):"
assert anchor in s, 'detect_type anchor not found'

helpers = '''SURROGATE_RE = re.compile(r'[\\ud800-\\udfff]')
CTRL_RE = re.compile(r'[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]')


def sanitize(text):
    """
    剔除孤立代理字符和不可见控制符。

    JSON 里可能混着 \\ud83c 这种孤立代理（emoji 被抓坏时留下的），
    写 UTF-8 会直接抛 UnicodeEncodeError。
    """
    if not isinstance(text, str):
        return text
    t = SURROGATE_RE.sub('', text)
    t = CTRL_RE.sub(' ', t)
    return t


def save_rows(rows, path):
    """
    原子写：先写 .tmp 再 os.replace。

    write_text 是「打开即截断」，中途异常会把文件清成 0 字节
    （2026-12-04 踩过，listings.json 被清空）。
    """
    tmp = str(path) + '.tmp'
    data = json.dumps(rows, ensure_ascii=False, indent=1)
    with open(tmp, 'w', encoding='utf-8', errors='replace') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


'''
s = s.replace(anchor, helpers + anchor, 1)

# ---------- ② 替换所有 write_text 调用 ----------
s = s.replace(
    "                LISTINGS.write_text(json.dumps(rows, ensure_ascii=False, indent=1), 'utf-8')",
    "                save_rows(rows, LISTINGS)",
)
s = s.replace(
    "        LISTINGS.write_text(json.dumps(rows, ensure_ascii=False, indent=1), 'utf-8')",
    "        save_rows(rows, LISTINGS)",
)

# ---------- ③ 抓下来的正文过 sanitize ----------
s = s.replace(
    "        body = extract_content(content)",
    "        body = sanitize(extract_content(content))",
)
s = s.replace(
    "            body = fetch_zj(url)",
    "            body = sanitize(fetch_zj(url))",
)
s = s.replace(
    "                body = extract_content(html, r.get('title', ''))",
    "                body = sanitize(extract_content(html, r.get('title', '')))",
)

# ---------- ④ 确保 import os ----------
if 'import os' not in s.split('def ')[0]:
    s = s.replace('import json\n', 'import json\nimport os\n', 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加 sanitize + 原子写入 save_rows')
print('  已替换 write_text 调用:', s.count('save_rows(rows, LISTINGS)'), '处')
