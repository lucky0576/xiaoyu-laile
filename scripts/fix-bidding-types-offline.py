#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
纯本地修公告类型（不联网）

回填脚本只在「正文值得替换」时才动记录，被「增益不足」跳过的那 670 条
类型也就没修。但它们的 text 里往往已经写着「公告类型：中标合同」，
标题里也常带「中标」「变更」「磋商」。

本脚本只做一件事：按标题 → 正文的顺序重新判定 type，不动 text。

用法：
  python3 scripts/fix-bidding-types-offline.py --dry
  python3 scripts/fix-bidding-types-offline.py --file /tmp/work.json
"""
import argparse
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT = ROOT / 'data' / 'collections' / 'listings.json'

TYPE_RULES = [
    ('award',          ['中标结果', '中标候选人', '中标公告', '中标合同', '成交公告', '成交结果', '结果公示', '合同订立', '合同公告', '中标（成交）']),
    ('change',         ['变更公告', '更正公告', '澄清', '延期', '补遗', '终止公告']),
    ('prequalification', ['资格预审']),
    ('inquiry',        ['询价']),
    ('negotiation',    ['竞争性磋商', '竞争性谈判', '磋商公告', '谈判公告']),
    ('single-source',  ['单一来源']),
    ('tender',         ['招标公告', '采购公告', '招标项目', '公开招标', '邀请招标', '交易公告', '竞价公告', '竞价采购']),
]

NAME = {
    'tender': '招标公告', 'prequalification': '资格预审', 'award': '中标结果',
    'change': '变更公告', 'inquiry': '询价采购', 'negotiation': '竞争性磋商',
    'single-source': '单一来源', 'other-bidding': '其他招采',
}


def detect(title, text):
    """标题优先（最准），其次正文前 800 字"""
    for scope in (str(title or ''), str(text or '')[:800]):
        for tid, kws in TYPE_RULES:
            if any(k in scope for k in kws):
                return tid
    return 'tender'


def save(rows, path):
    tmp = str(path) + '.tmp'
    with open(tmp, 'w', encoding='utf-8', errors='replace') as f:
        json.dump(rows, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--file', default='')
    args = ap.parse_args()

    target = Path(args.file) if args.file else DEFAULT
    rows = json.loads(target.read_text('utf-8'))
    bid = [r for r in rows if r.get('category') == 'bidding' and not r.get('deletedAt')]
    print(f'  招投标 {len(bid)} 条，重判类型（只看标题+已有正文）')

    changed = 0
    moves = {}
    for r in bid:
        old = r.get('type') or ''
        new = detect(r.get('title'), r.get('text'))
        if new != old:
            moves[(old, new)] = moves.get((old, new), 0) + 1
            if not args.dry:
                r['type'] = new
                r['typeName'] = NAME.get(new, '招标公告')
            changed += 1

    print(f'  需要改的: {changed} 条')
    for (a, b), n in sorted(moves.items(), key=lambda kv: -kv[1]):
        print(f'    {a:16s} → {b:16s}  {n}')

    if not args.dry and changed:
        save(rows, target)
        print(f'  已写回 {target}')
    elif args.dry:
        print('  （预演，未写盘）')


if __name__ == '__main__':
    main()
