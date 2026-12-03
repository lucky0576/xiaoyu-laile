# -*- coding: utf-8 -*-
"""给改用 COMPANY.domain / config.siteDomain 的文件补 import"""
import io
import re

FRONT = [
    'public/static/share.js',
    'public/static/views-card.js',
    'public/static/views-metaverse.js',
    'public/static/wechat-cover.js',
    'public/static/views-welcome.js',
    'public/static/views-api.js',
]

SERVER = [
    'src/services/bidding-zj.js',
    'src/services/cover.js',
    'src/services/geocode.js',
    'src/services/mp-article.js',
    'src/services/photo-cover.js',
    'src/services/wechat-issue.js',
    'src/routes/mp.js',
    'src/routes/news.js',
]


def has_import(s, pattern):
    return re.search(pattern, s) is not None


def insert_after_last_import(s, line):
    """插到最后一条 import 语句之后"""
    matches = list(re.finditer(r'^import\s+[^\n]*?;\s*$', s, re.M))
    if not matches:
        # 没有 import，插到文件首个非注释行前
        m = re.search(r'^(?![ \t]*(\*|/\*|//))', s, re.M)
        idx = m.start() if m else 0
        return s[:idx] + line + '\n' + s[idx:]
    last = matches[-1]
    return s[:last.end()] + '\n' + line + s[last.end():]


# 前端
for p in FRONT:
    try:
        s = io.open(p, encoding='utf-8').read()
    except FileNotFoundError:
        print(f'  跳过 {p}')
        continue
    if 'COMPANY.' not in s:
        continue
    if has_import(s, r"from\s+['\"]\./company\.js['\"]"):
        print(f'  OK   {p}')
        continue
    s2 = insert_after_last_import(s, "import { COMPANY } from './company.js';")
    io.open(p, 'w', encoding='utf-8', newline='').write(s2)
    print(f'  +    {p}')

print()
# 服务端
for p in SERVER:
    try:
        s = io.open(p, encoding='utf-8').read()
    except FileNotFoundError:
        print(f'  跳过 {p}')
        continue
    if 'config.siteDomain' not in s:
        continue
    if has_import(s, r"import\s+\w*\s*\{?[^}]*\bconfig\b[^}]*\}?\s*from\s+['\"].*config\.js['\"]") or \
       has_import(s, r"import\s+\{?\s*config\s*\}?\s+from\s+['\"].*config\.js['\"]"):
        print(f'  OK   {p}')
        continue
    depth = p.count('/') - 1  # src/services/x.js -> ../ ; src/routes/x.js -> ../
    rel = '../config.js'
    s2 = insert_after_last_import(s, f"import {{ config }} from '{rel}';")
    io.open(p, 'w', encoding='utf-8', newline='').write(s2)
    print(f'  +    {p}')
