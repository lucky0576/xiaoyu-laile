#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
招投标公告正文回填

背景（2026-12-04）：
  库里 2049 条招投标，其中 1825 条（89%）的 text 只有 400 字左右的元信息
  （「来源：…／公告标题：…／公告类型：…」），根本不是公告正文。
  根因：采集器从头到尾没抓过详情页，text 是从列表字段拼的。

  另外 2047 条的 type 全是 tender —— 采集器写死 type:'tender'，
  实际有大量「中标合同」「变更」「结果公示」被标成了「招标公告」。

本脚本做三件事：
  1. 抓详情页正文（带内容区提取，去掉导航/面包屑/页脚）
  2. 按正文和标题判断真实公告类型
  3. 写回 listings（只增不减：新正文明显更长才覆盖）

用法：
  python3 scripts/backfill-bidding-text.py --limit 20 --dry      # 先看效果
  python3 scripts/backfill-bidding-text.py --limit 200           # 真跑
  python3 scripts/backfill-bidding-text.py --all                 # 全量
  python3 scripts/backfill-bidding-text.py --tender-only         # 只处理招标公告

可重复执行：已经够长的条默认跳过（--force 强制重抓）。
"""
import argparse
import json
import os
import re
import ssl
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LISTINGS = ROOT / 'data' / 'collections' / 'listings.json'

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0 Safari/537.36')

CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE

# ---------- 公告类型判定 ----------

TYPE_RULES = [
    ('award',          ['中标结果', '中标候选人', '中标公告', '中标合同', '成交公告', '成交结果', '结果公示', '合同订立', '合同公告']),
    ('change',         ['变更公告', '更正公告', '澄清', '延期', '补遗', '终止公告']),
    ('prequalification', ['资格预审']),
    ('inquiry',        ['询价']),
    ('negotiation',    ['竞争性磋商', '竞争性谈判', '磋商公告', '谈判公告']),
    ('single-source',  ['单一来源']),
    ('other-bidding',  ['其他招采']),
    ('tender',         ['招标公告', '采购公告', '招标项目', '公开招标', '邀请招标', '交易公告']),
]


SURROGATE_RE = re.compile(r'[\ud800-\udfff]')
CTRL_RE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]')


def sanitize(text):
    """
    剔除孤立代理字符和不可见控制符。

    JSON 里可能混着 \ud83c 这种孤立代理（emoji 被抓坏时留下的），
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


def detect_type(title, body):
    """先看标题，再看正文前 500 字。标题优先，因为它最准。"""
    for scope in (title or '', (body or '')[:500]):
        for tid, kws in TYPE_RULES:
            if any(k in scope for k in kws):
                return tid
    return 'tender'


# ---------- 正文提取 ----------

NAV_WORDS = {
    '首页', '交易信息', '新闻动态', '通知公告', '政策法规', '资料下载', '下载专区',
    '主体资信', '曝光台', '当前位置', '网站首页', '返回', '打印', '关闭', '字号',
    '分享', '扫一扫', '更多', '上一页', '下一页', '登录', '注册',
}


def strip_tags(html):
    h = re.sub(r'<script[\s\S]*?</script>', '\n', html, flags=re.I)
    h = re.sub(r'<style[\s\S]*?</style>', '\n', h, flags=re.I)
    h = re.sub(r'<!--[\s\S]*?-->', '\n', h)
    h = re.sub(r'<br\s*/?>', '\n', h, flags=re.I)
    h = re.sub(r'</(p|div|tr|li|h[1-6]|table|section|article)>', '\n', h, flags=re.I)
    h = re.sub(r'</t[dh]>', ' | ', h, flags=re.I)
    t = re.sub(r'<[^>]+>', '', h)
    t = (t.replace('&nbsp;', ' ').replace('&amp;', '&')
          .replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"')
          .replace('\u3000', ' '))
    t = re.sub(r'[ \t]+', ' ', t)
    return t


def extract_content(html, title=''):
    """
    内容区提取（2026-12-04 改进）

    旧策略找「行长度>=12 的最长连续块」，会把被短行隔开的内容行整段丢掉
    （比如「项目名：xxx」后面跟了个空行/短菜单，整块就被切了）。

    新策略反着来：**默认保留**，只丢明确的噪音行。
    宁可多留一行面包屑，也别把内容丢了。
    """
    raw = strip_tags(html)
    lines = []
    for ln in raw.split('\n'):
        s = ln.strip(' \t|')
        if not s:
            continue
        # 1) 明确导航词
        if s in NAV_WORDS:
            continue
        # 2) 纯分隔符（>>>、---、|||、···）
        if re.fullmatch(r'[\s>›»/\\|\-=_·.~*#]{2,}', s):
            continue
        # 3) 面包屑：含两个以上 > 且很短
        if len(s) < 30 and s.count('>') + s.count('›') >= 2:
            continue
        # 4) 菜单式短行：<10 字且没有冒号/数字/标点
        if len(s) < 10 and not re.search(r'[0-9：:，。；;（(]', s):
            continue
        lines.append(s)

    if not lines:
        return ''

    body = '\n'.join(lines)

    # 尾巴的免责声明、版权、主办单位截掉
    body = re.sub(r'([\n]\s*声明[：:][\s\S]*)$', '', body)
    body = re.sub(r'([\n]\s*免责声明[\s\S]*)$', '', body)
    body = re.sub(r'([\n]\s*版权所有[\s\S]*)$', '', body)
    body = re.sub(r'([\n]\s*主办单位[\s\S]*)$', '', body)
    body = re.sub(r'([\n]\s*网站标识码[\s\S]*)$', '', body)
    body = re.sub(r'\n{3,}', '\n\n', body).strip()

    return body


# ---------- 站点适配器 ----------

ZJ_API = 'https://zfcg.czt.zj.gov.cn/portal/detail'


def zj_article_id(link):
    """从浙江政府采购网详情链接里抠 articleId"""
    m = re.search(r'articleId=([^&]+)', link or '')
    return m.group(1) if m else ''


def fetch_zj(link, timeout=25):
    """
    浙江政府采购网走后端 JSON 接口。

    详情页 /site/detail 是 SPA，直接抓 HTML 拿不到正文（实测提取 0 字）；
    但 /portal/detail 返回完整 JSON，content 字段就是正文 HTML。
    """
    aid = zj_article_id(link)
    if not aid:
        return ''
    m = re.search(r'parentId=(\d+)', link or '')
    pid = m.group(1) if m else '600007'
    url = f'{ZJ_API}?articleId={aid}&parentId={pid}'
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Referer': link,
        'Accept': 'application/json',
    })
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        j = json.loads(r.read().decode('utf-8', 'ignore'))
    d = (j.get('result') or {}).get('data') or {}
    content = str(d.get('content') or '')
    if not content:
        return ''
    # content 是 HTML，走同一套提取
    body = extract_content(content)
    # 顺手把结构化字段补在前面，比纯正文更有用
    head = []
    for label, key in [
        ('项目名称', 'projectName'), ('项目编号', 'projectCode'),
        ('公告类型', 'announcementType'), ('发布单位', 'author'),
        ('发布时间', 'publishDate'), ('文号', 'documentNo'),
    ]:
        v = str(d.get(key) or '').strip()
        if v:
            head.append(f'{label}：{v}')
    if head:
        body = '\n'.join(head) + '\n\n' + body
    return body


def fetch_jiangsu(link, timeout=25):
    """江苏公共资源交易网：服务端渲染，直接抓 HTML。"""
    return extract_content(fetch(link, timeout))


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Referer': url,
        'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
    })
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        raw = r.read()
        ct = r.headers.get('Content-Type', '')
    if 'pdf' in ct.lower():
        return ''
    for enc in ('utf-8', 'gbk', 'gb18030', 'latin-1'):
        try:
            return raw.decode(enc)
        except Exception:
            continue
    return ''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=50)
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--tender-only', action='store_true')
    ap.add_argument('--sleep', type=float, default=1.2)
    ap.add_argument('--min-gain', type=int, default=800, help='新正文至少比旧的长这么多才覆盖')
    ap.add_argument('--file', default='', help='在指定文件上操作（默认 data/collections/listings.json）')
    args = ap.parse_args()

    target = Path(args.file) if args.file else LISTINGS
    rows = json.loads(target.read_text('utf-8'))
    bid = [r for r in rows if r.get('category') == 'bidding' and not r.get('deletedAt')]
    if args.tender_only:
        bid = [r for r in bid if r.get('type') == 'tender']

    todo = []
    for r in bid:
        old = str(r.get('text') or '')
        if not args.force and len(old) >= 1500:
            continue
        if not r.get('link'):
            continue
        todo.append(r)

    # 浙江 1275 条占比最大且最缺正文，排在前面先做
    todo.sort(key=lambda r: 0 if '浙江政府采购网' in str(r.get('sourceName') or '') else 1)

    if not args.all:
        todo = todo[:args.limit]

    print(f'共 {len(bid)} 条招投标，待处理 {len(todo)} 条{"（预演）" if args.dry else ""}')
    print()

    ok = fail = skip = 0
    type_fixed = 0
    for i, r in enumerate(todo, 1):
        url = r['link']
        old = str(r.get('text') or '')
        try:
            src = str(r.get('sourceName') or '')
            if 'zfcg.czt.zj.gov.cn' in url or '浙江政府采购网' in src:
                body = sanitize(fetch_zj(url))
            else:
                html = fetch(url)
                body = sanitize(extract_content(html, r.get('title', '')))
        except Exception as e:
            fail += 1
            print(f'  [{i}/{len(todo)}] ✗ {r.get("title","")[:24]}  {type(e).__name__}')
            time.sleep(args.sleep)
            continue

        real_type = detect_type(r.get('title', ''), body)
        gain = len(body) - len(old)

        if len(body) < 200:
            skip += 1
            print(f'  [{i}/{len(todo)}] - {r.get("title","")[:24]}  抓不到正文({len(body)}字)')
            time.sleep(args.sleep)
            continue

        """
         * 判定「值不值得覆盖」用两条任一：
         *   1. 绝对增益 >= min_gain（大文章）
         *   2. 相对提升 >= 1.8 倍（短文章，263→600 字也是质的提升）
         * 只看绝对增益会把浙江那批（旧 260 字 → 新 600 字）全跳过。
         """
        ratio_ok = len(old) > 0 and len(body) >= len(old) * 2 and len(body) >= 400
        if gain < args.min_gain and not ratio_ok and not args.force:
            skip += 1
            print(f'  [{i}/{len(todo)}] - {r.get("title","")[:24]}  增益不足({gain:+d})')
            time.sleep(args.sleep)
            continue

        if real_type != r.get('type'):
            type_fixed += 1

        print(f'  [{i}/{len(todo)}] ✓ {r.get("title","")[:24]}  {len(old)}→{len(body)}字  type {r.get("type")}→{real_type}')
        if not args.dry:
            r['text'] = body
            r['type'] = real_type
            r['typeName'] = next((n for t, n in [
                ('tender','招标公告'),('prequalification','资格预审'),('award','中标结果'),
                ('change','变更公告'),('inquiry','询价采购'),('negotiation','竞争性磋商'),
                ('single-source','单一来源'),('other-bidding','其他招采')] if t == real_type), '招标公告')
            r['textFetchedAt'] = time.strftime('%Y-%m-%dT%H:%M:%S+08:00')
            # 每 20 条落一次盘，防止中断丢进度
            if (ok + 1) % 20 == 0:
                save_rows(rows, target)
        ok += 1
        time.sleep(args.sleep)

    if not args.dry and ok:
        save_rows(rows, target)

    print()
    print(f'  成功 {ok} / 失败 {fail} / 跳过 {skip} / 修正类型 {type_fixed}')
    if args.dry:
        print('  （预演，未写盘）')


if __name__ == '__main__':
    main()
