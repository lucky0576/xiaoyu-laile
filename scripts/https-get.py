#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
curl 替代品 —— 专治「这台机器访问 xiaoyulaile.online 必失败」

背景：
Windows 自带 curl 用 schannel 做 TLS，访问本站稳定返回 000（exit 35），
但 Python 的 OpenSSL 走同一个网络是正常的。所以排查线上问题时用这个脚本。

用法：
  python scripts/https-get.py https://xiaoyulaile.online/api/health
  python scripts/https-get.py https://xiaoyulaile.online/static/company.js --contains domain
  python scripts/https-get.py https://xiaoyulaile.online/static/views-x.js --head 200

参数：
  --contains TEXT   只输出包含该关键字的行，并给出命中数
  --head N          只看开头 N 个字符（默认 400）
  --json PATH       按 JSON 取字段，如 --json data.wechat
  --full            输出完整正文
"""
import argparse
import json
import ssl
import sys
import urllib.error
import urllib.request

UA = 'xiaoyu-check/1.0 (python https-get)'


def fetch(url, timeout=25):
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
        return r.status, dict(r.headers), r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('url')
    ap.add_argument('--contains', default='')
    ap.add_argument('--head', type=int, default=400)
    ap.add_argument('--json', dest='json_path', default='')
    ap.add_argument('--full', action='store_true')
    args = ap.parse_args()

    try:
        status, headers, body = fetch(args.url)
    except urllib.error.HTTPError as e:
        status, headers, body = e.code, dict(e.headers), e.read()
    except Exception as e:
        print(f'FAIL {type(e).__name__}: {e}')
        return 1

    text = body.decode('utf-8', 'ignore')
    ct = headers.get('Content-Type', headers.get('content-type', ''))
    print(f'HTTP {status}  {len(body)} bytes  {ct}')

    if args.json_path:
        try:
            data = json.loads(text)
            cur = data
            for part in args.json_path.split('.'):
                cur = cur.get(part) if isinstance(cur, dict) else None
                if cur is None:
                    break
            print(json.dumps(cur, ensure_ascii=False, indent=2))
        except Exception as e:
            print(f'JSON 解析失败: {e}')
        return 0

    if args.contains:
        lines = [ln for ln in text.splitlines() if args.contains in ln]
        print(f'命中 {args.contains!r}: {len(lines)} 行')
        for ln in lines[:40]:
            print('  ' + ln.strip()[:200])
        return 0

    if args.full:
        print(text)
    else:
        print(text[:args.head])
    return 0


if __name__ == '__main__':
    sys.exit(main())
