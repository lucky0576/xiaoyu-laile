# -*- coding: utf-8 -*-
"""
改进正文提取：不再「只留最长连续块」

原来的策略是找行长度>=12 的最长连续块，结果把「项目名：xxx」这类
被短行隔开的内容行整段丢掉了。

新策略：
1. 只丢明确的导航词（首页/交易信息/当前位置…）
2. 丢纯分隔符行（>>>、---、|||）
3. 丢「菜单式」短行：<10 字且不含冒号/数字/标点
4. 其余全部保留 —— 宁可多留一行面包屑，也别丢内容
5. 尾巴的免责声明/版权/主办单位截掉
"""
import io

p = 'scripts/backfill-bidding-text.py'
s = io.open(p, encoding='utf-8').read()

old = '''def extract_content(html, title=''):
    """
    内容区提取：把 text 切成行，去掉导航短行，取最长连续块。
    政府站结构千奇百怪，用「密度」比用选择器稳。
    """
    raw = strip_tags(html)
    lines = []
    for ln in raw.split('\\n'):
        s = ln.strip(' \\t|')
        if not s:
            continue
        # 纯导航词丢掉
        if s in NAV_WORDS:
            continue
        # 太短且不含数字/标点的行，多为菜单
        if len(s) < 10 and not re.search(r'[0-9：:，。]', s):
            continue
        lines.append(s)

    if not lines:
        return ''

    # 找最长连续块：按「行长度 >= 12」聚合
    best, cur = [], []
    for s in lines:
        if len(s) >= 12:
            cur.append(s)
        else:
            if len(cur) > len(best):
                best = cur
            cur = []
    if len(cur) > len(best):
        best = cur

    body = '\\n'.join(best if len(best) >= 3 else lines)

    # 去掉尾巴的免责声明、版权行
    body = re.sub(r'(声明[：:][\\s\\S]*)$', '', body)
    body = re.sub(r'(版权所有[\\s\\S]*)$', '', body)
    body = re.sub(r'(主办单位[\\s\\S]*)$', '', body)
    body = re.sub(r'\\n{3,}', '\\n\\n', body).strip()

    return body'''

new = '''def extract_content(html, title=''):
    """
    内容区提取（2026-12-04 改进）

    旧策略找「行长度>=12 的最长连续块」，会把被短行隔开的内容行整段丢掉
    （比如「项目名：xxx」后面跟了个空行/短菜单，整块就被切了）。

    新策略反着来：**默认保留**，只丢明确的噪音行。
    宁可多留一行面包屑，也别把内容丢了。
    """
    raw = strip_tags(html)
    lines = []
    for ln in raw.split('\\n'):
        s = ln.strip(' \\t|')
        if not s:
            continue
        # 1) 明确导航词
        if s in NAV_WORDS:
            continue
        # 2) 纯分隔符（>>>、---、|||、···）
        if re.fullmatch(r'[\\s>›»/\\\\|\\-=_·.~*#]{2,}', s):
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

    body = '\\n'.join(lines)

    # 尾巴的免责声明、版权、主办单位截掉
    body = re.sub(r'([\\n]\\s*声明[：:][\\s\\S]*)$', '', body)
    body = re.sub(r'([\\n]\\s*免责声明[\\s\\S]*)$', '', body)
    body = re.sub(r'([\\n]\\s*版权所有[\\s\\S]*)$', '', body)
    body = re.sub(r'([\\n]\\s*主办单位[\\s\\S]*)$', '', body)
    body = re.sub(r'([\\n]\\s*网站标识码[\\s\\S]*)$', '', body)
    body = re.sub(r'\\n{3,}', '\\n\\n', body).strip()

    return body'''

assert old in s, 'extract_content not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  提取策略已改为「默认保留 + 只丢噪音」')
