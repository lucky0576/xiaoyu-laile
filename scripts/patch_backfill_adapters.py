# -*- coding: utf-8 -*-
"""
给回填脚本加两个站点适配器

浙江政府采购网（1275 条，63%）：
  详情页是 SPA，HTML 抓不到内容。
  但后端有 JSON 接口：
    GET /portal/detail?articleId=<id>&parentId=<pid>
  返回 result.data.content（HTML 正文）+ announcementType（正确类型）。

江苏省公共资源交易网（492 条，24%）：
  详情页是服务端渲染，直接抓 HTML 就能拿到正文（实测 5020 字）。
"""
import io

p = 'scripts/backfill-bidding-text.py'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 加浙江适配器 ----------
anchor = "def fetch(url, timeout=25):"
assert anchor in s, 'fetch() anchor not found'

adapter = '''# ---------- 站点适配器 ----------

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
    m = re.search(r'parentId=(\\d+)', link or '')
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
        body = '\\n'.join(head) + '\\n\\n' + body
    return body


def fetch_jiangsu(link, timeout=25):
    """江苏公共资源交易网：服务端渲染，直接抓 HTML。"""
    return extract_content(fetch(link, timeout))


'''
s = s.replace(anchor, adapter + anchor, 1)

# ---------- ② 主循环按来源分流 ----------
old_loop = """        try:
            html = fetch(url)
            body = extract_content(html, r.get('title', ''))
        except Exception as e:"""

new_loop = """        try:
            src = str(r.get('sourceName') or '')
            if 'zfcg.czt.zj.gov.cn' in url or '浙江政府采购网' in src:
                body = fetch_zj(url)
            else:
                html = fetch(url)
                body = extract_content(html, r.get('title', ''))
        except Exception as e:"""

assert old_loop in s, 'main loop fetch not found'
s = s.replace(old_loop, new_loop, 1)

# ---------- ③ 浙江优先处理（条数最多、收益最大）----------
old_sort = """    if not args.all:
        todo = todo[:args.limit]"""

new_sort = """    # 浙江 1275 条占比最大且最缺正文，排在前面先做
    todo.sort(key=lambda r: 0 if '浙江政府采购网' in str(r.get('sourceName') or '') else 1)

    if not args.all:
        todo = todo[:args.limit]"""

assert old_sort in s, 'todo slice not found'
s = s.replace(old_sort, new_sort, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加浙江 API 适配器 + 江苏分流 + 浙江优先')
