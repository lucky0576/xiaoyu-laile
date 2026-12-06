# -*- coding: utf-8 -*-
"""
全库统一公司主体名 → 杭州硕鱼科技有限公司

依据（按可靠性排序）：
  1. 微信公众号「小鱼来了AI」的主体名 —— 腾讯核验营业执照后的名称，2026-12-03 实测
     = 杭州硕鱼科技有限公司
  2. company/小鱼来了-公司介绍.docx        = 杭州硕鱼科技有限公司
  3. company/小鱼来了-营业执照经营范围建议.docx = 杭州硕鱼科技有限公司
  4. docs/ICP备案材料包.md                  = 杭州硕鱼科技有限公司
  5. docs/软著-申请材料/README.md（11-25）   = 杭州硕鱼科技有限公司
     并注明「关键变更：申请人从卢云（个人）改为杭州硕鱼科技有限公司（企业）」

要改的两个错误写法：
  杭州小鱼来了科技有限公司   （多写了「小鱼来了」）
  小鱼来了科技有限公司       （少了「杭州」，且「小鱼来了」不是商号）

⚠️ 替换顺序很重要：
  「杭州小鱼来了科技有限公司」包含「小鱼来了科技有限公司」，
  必须先替换长的，否则会变成「杭州杭州硕鱼科技有限公司」。
"""
import io
import os
import re

CORRECT = '杭州硕鱼科技有限公司'
WRONG_LONG = '杭州小鱼来了科技有限公司'
WRONG_SHORT = '小鱼来了科技有限公司'

# 只跳过「顶层的 data/」（运行时数据库），不能跳过 src/data/（源码）
SKIP_DIRS = {'node_modules', '.git', 'backups', '.tools'}
SKIP_TOP_DIRS = {'data'}
EXTS = {'.md', '.js', '.mjs', '.json', '.html', '.py', '.txt', '.ts', '.css', '.vue'}

# 这个文件是「讨论名称不一致」的，要手工改，不参与批量替换
MANUAL = 'trademark/商标注册指南.md'
SELF = 'fix-company-name.py'   # 本脚本自己含反例常量，不能改


def walk(root):
    for dirpath, dirnames, filenames in os.walk(root):
        # 顶层目录额外排除 data/
        if os.path.normpath(dirpath) == os.path.normpath(root):
            dirnames[:] = [d for d in dirnames if d not in SKIP_TOP_DIRS]
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            if os.path.splitext(fn)[1].lower() in EXTS:
                yield os.path.join(dirpath, fn)


def main():
    root = '.'
    changed = []
    for path in walk(root):
        norm = path.replace('\\', '/')
        if MANUAL in norm or SELF in norm:
            continue
        try:
            raw = io.open(path, encoding='utf-8').read()
        except Exception:
            continue

        if WRONG_LONG not in raw and WRONG_SHORT not in raw:
            continue

        n_long = raw.count(WRONG_LONG)
        n_short = raw.count(WRONG_SHORT)

        # 先长后短
        new = raw.replace(WRONG_LONG, CORRECT)
        # 此时剩下的短串再替换（注意别把已经正确的又改一遍）
        new = new.replace(WRONG_SHORT, CORRECT)

        if new != raw:
            io.open(path, 'w', encoding='utf-8', newline='').write(new)
            changed.append((path, n_long, n_short))

    print(f'  共修改 {len(changed)} 个文件：\n')
    for path, a, b in sorted(changed):
        parts = []
        if a:
            parts.append(f'杭州小鱼来了科技×{a}')
        if b:
            parts.append(f'小鱼来了科技×{b}')
        print(f'    {path}')
        print(f'        {", ".join(parts)} → {CORRECT}')


if __name__ == '__main__':
    main()
