#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
招投标正文回填（走线上 HTTP 接口，不用停服务）

背景（2026-12-20）：
  用户反馈「招投标发布的信息太简单了，要显示链接里面的内容」。
  浙江政府采购网那批条目的 text 只有 250 字元信息（来源/公告标题/采购人/…），
  公告原文在详情接口里（/portal/detail 的 content）。

做法：
  - 复用 backfill-bidding-text.py 里的 fetch_zj / fetch / extract_content / detect_type
  - 对「已发布、text 很短、有原文链接」的招投标条目逐条抓详情正文
  - 通过 PUT /api/listings/:id（管理员 token）写回 text / type
    —— 服务内存与磁盘一致，不用停服务
  - 默认按发布时间倒序（最近的先做）；已够长的自动跳过，可重复执行

用法（服务器上，token 用 node 现签）：
  TOKEN=$(cd /opt/xiaoyu-laile && node -e "import('/opt/xiaoyu-laile/src/services/auth.js').then(m=>console.log(m.signToken({uid:'use_mvjijwrp0sc518'},1)))")
  python3 scripts/backfill-bidding-http.py --base http://127.0.0.1:8787 --token "$TOKEN" \
      --file /opt/xiaoyu-laile/data/collections/listings.json --maxlen 600 --sleep 0.8
"""
import argparse
import importlib.util
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('bf', str(HERE / 'backfill-bidding-text.py'))
bf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bf)

TYPE_NAMES = {
    'tender': '招标公告', 'prequalification': '资格预审', 'award': '中标结果',
    'change': '变更公告', 'inquiry': '询价采购', 'negotiation': '竞争性磋商',
    'single-source': '单一来源', 'other-bidding': '其他招采',
}


def api_put(base, token, lid, body):
    req = urllib.request.Request(
        base.rstrip('/') + '/api/listings/' + urllib.parse.quote(lid, safe=''),
        data=json.dumps(body, ensure_ascii=False).encode('utf-8'),
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token},
        method='PUT',
    )
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.status, ''
    except Exception as e:
        return 0, f'{type(e).__name__}: {str(e)[:120]}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='http://127.0.0.1:8787')
    ap.add_argument('--token', default='')
    ap.add_argument('--file', default='/opt/xiaoyu-laile/data/collections/listings.json')
    ap.add_argument('--maxlen', type=int, default=600, help='只处理 text 短于这个长度的条目')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--sleep', type=float, default=0.8)
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--force', action='store_true')
    args = ap.parse_args()

    token = args.token or os.environ.get('XYL_ADMIN_TOKEN', '')
    if not args.dry and not token:
        raise SystemExit('缺少 --token（或 XYL_ADMIN_TOKEN）')

    rows = json.loads(Path(args.file).read_text('utf-8'))
    bid = [r for r in rows if r.get('category') == 'bidding' and not r.get('deletedAt') and r.get('status') == 'published']
    todo = [r for r in bid if r.get('link') and (args.force or len(str(r.get('text') or '')) < args.maxlen)]
    # 最近的先做（今天/本周的公众号文章要用的先补上）
    todo.sort(key=lambda r: str(r.get('publishedAt') or r.get('createdAt') or ''), reverse=True)
    if args.limit:
        todo = todo[:args.limit]

    print(f'共 {len(bid)} 条已发布招投标，待回填 {len(todo)} 条（text < {args.maxlen}）{"（预演）" if args.dry else ""}', flush=True)
    ok = fail = skip = 0
    for i, r in enumerate(todo, 1):
        url = r.get('link') or ''
        old = str(r.get('text') or '')
        try:
            src = str(r.get('sourceName') or '')
            if 'zfcg.czt.zj.gov.cn' in url or '浙江政府采购网' in src:
                body = bf.sanitize(bf.fetch_zj(url))
            else:
                html = bf.fetch(url)
                body = bf.sanitize(bf.extract_content(html, r.get('title', '')))
        except Exception as e:
            fail += 1
            print(f'  [{i}/{len(todo)}] ✗ {str(r.get("title",""))[:26]}  {type(e).__name__}', flush=True)
            time.sleep(args.sleep)
            continue

        if len(body) < 200:
            skip += 1
            print(f'  [{i}/{len(todo)}] - {str(r.get("title",""))[:26]}  抓不到正文({len(body)}字)', flush=True)
            time.sleep(args.sleep)
            continue
        if len(body) <= len(old) + 50:
            skip += 1
            print(f'  [{i}/{len(todo)}] - {str(r.get("title",""))[:26]}  无提升 ({len(old)}→{len(body)})', flush=True)
            time.sleep(args.sleep)
            continue

        real_type = bf.detect_type(r.get('title', ''), body)
        if args.dry:
            print(f'  [{i}/{len(todo)}] ✓ {str(r.get("title",""))[:26]}  {len(old)}→{len(body)}字  type {r.get("type")}→{real_type}', flush=True)
            ok += 1
        else:
            code, err = api_put(args.base, token, r['id'], {
                'text': body,
                'type': real_type,
                'typeName': TYPE_NAMES.get(real_type, '招标公告'),
            })
            if code and 200 <= code < 300:
                ok += 1
                print(f'  [{i}/{len(todo)}] ✓ {str(r.get("title",""))[:26]}  {len(old)}→{len(body)}字', flush=True)
            else:
                fail += 1
                print(f'  [{i}/{len(todo)}] ✗ PUT {r["id"]} 失败: {code} {err}', flush=True)
        time.sleep(args.sleep)

    print(f'  完成：成功 {ok} / 失败 {fail} / 跳过 {skip}', flush=True)


if __name__ == '__main__':
    main()
