# -*- coding: utf-8 -*-
"""
域名迁移：xiaoyulaile.online -> www.xiaoyulaile.icu

规则（保守）：
1. https://xiaoyulaile.online  ->  https://www.xiaoyulaile.icu
2. http://xiaoyulaile.online   ->  http://www.xiaoyulaile.icu
3. 裸域名 xiaoyulaile.online   ->  www.xiaoyulaile.icu
   —— 但 **@ 开头的邮箱地址不动**（service@xiaoyulaile.online 等继续用旧域名，
      企业邮箱在 Zoho 上，贸然换会断联）

跳过：.git / node_modules / xiaoyu-uniapp/dist（构建产物，重新构建即可）/ data
"""
import os
import re
import sys

ROOT = '.'
OLD = 'xiaoyulaile.online'
NEW = 'www.xiaoyulaile.icu'

SKIP_DIRS = {'.git', 'node_modules', 'dist', 'data', 'data-svc', 'uploads', 'tmp', '.dsh'}
EXTS = {'.js', '.mjs', '.cjs', '.html', '.json', '.css', '.md', '.ps1', '.sh', '.yml', '.yaml', '.env', '.txt', '.vue'}

# 邮箱：@ 后面跟旧域名，整体保护
EMAIL_RE = re.compile(r'@' + re.escape(OLD))


def protect(text):
    """把邮箱里的域名临时换成占位符，避免被替换"""
    return EMAIL_RE.sub('@__EMAIL_DOMAIN__', text)


def restore(text):
    return text.replace('@__EMAIL_DOMAIN__', '@' + OLD)


def convert(text):
    text = protect(text)
    text = text.replace('https://' + OLD, 'https://' + NEW)
    text = text.replace('http://' + OLD, 'http://' + NEW)
    text = text.replace(OLD, NEW)
    return restore(text)


def main(dry_run=False):
    changed = []
    total_hits = 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in EXTS:
                continue
            p = os.path.join(dirpath, fn)
            try:
                raw = open(p, encoding='utf-8').read()
            except (UnicodeDecodeError, OSError):
                continue
            if OLD not in raw:
                continue
            new = convert(raw)
            if new == raw:
                continue
            hits = len(re.findall(re.escape(OLD), raw)) - len(re.findall(re.escape('@' + OLD), raw))
            if dry_run:
                print(f'  [预演] {p}  {hits} 处')
            else:
                open(p, 'w', encoding='utf-8', newline='').write(new)
                print(f'  ✓ {p}  {hits} 处')
            changed.append(p)
            total_hits += hits
    print()
    print(f'  {"预演" if dry_run else "已改"} {len(changed)} 个文件，共 {total_hits} 处')
    return changed


if __name__ == '__main__':
    main(dry_run='--dry' in sys.argv)
