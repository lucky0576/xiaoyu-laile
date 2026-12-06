#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
从微信公众号文章里提取图片（用作企业 logo）

思路：
  企业的官方公众号头像，通常就是它的 logo。
  文章 HTML 里有几处图片可以取：
    var round_head_img = "..."        公众号头像（正方形，最适合当 logo）
    var msg_cdn_url = "..."           文章封面图
    <meta property="og:image" ...>    分享缩略图（一般等于封面）

注意：
  · 微信图片有 referer 校验，下载时要带 Referer
  · 头像多为 132x132 或 300x300 的正方形，直接能用

用法：
  python scripts/fetch-wx-logo.py <url> <输出名>
  python scripts/fetch-wx-logo.py <url> <输出名> --pick head|cover
"""
import argparse
import re
import ssl
import sys
import urllib.request

UA = (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
)
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE


def fetch(url, referer='https://mp.weixin.qq.com/'):
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Referer': referer,
        'Accept': 'text/html,image/*,*/*;q=0.8',
    })
    with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
        return r.read(), r.headers.get('Content-Type', '')


def find_images(html):
    """从文章 HTML 里抠出各种候选图片 URL"""
    out = {}

    def pick(key, patterns):
        for pat in patterns:
            m = re.search(pat, html, re.I | re.S)
            if m:
                v = m.group(1).strip()
                # 微信有时会转义斜杠
                v = v.replace('\\/', '/').replace('&amp;', '&')
                if v.startswith('http'):
                    out[key] = v
                    return

    pick('head', [
        r'var\s+round_head_img\s*=\s*"([^"]+)"',
        r'round_head_img\s*=\s*"([^"]+)"',
    ])
    pick('cover', [
        r'var\s+msg_cdn_url\s*=\s*"([^"]+)"',
        r'<meta\s+property="og:image"\s+content="([^"]+)"',
    ])
    pick('logo', [
        r'var\s+msg_logo_url\s*=\s*"([^"]+)"',
    ])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('url')
    ap.add_argument('out')
    ap.add_argument('--pick', default='head', choices=['head', 'cover', 'logo'])
    args = ap.parse_args()

    html_bytes, _ = fetch(args.url)
    html = html_bytes.decode('utf-8', 'ignore')

    if len(html) < 5000:
        print(f'  ✗ 页面过短（{len(html)} 字节），可能被风控或 URL 失效', file=sys.stderr)
        return 1

    found = find_images(html)
    print(f'  从文章里找到：')
    for k, v in found.items():
        print(f'    {k:6s} {v[:100]}')

    target = found.get(args.pick)
    if not target:
        print(f'  ✗ 没有 {args.pick} 类型的图片', file=sys.stderr)
        return 1

    data, ctype = fetch(target)
    with open(args.out, 'wb') as f:
        f.write(data)
    print(f'  已保存 {args.out}  {len(data)} 字节  {ctype}')

    # 如果是图片，报一下尺寸
    if 'image' in ctype:
        try:
            from io import BytesIO
            from PIL import Image
            im = Image.open(BytesIO(data))
            print(f'  尺寸 {im.size[0]}x{im.size[1]}  {im.mode}')
        except Exception:
            pass
    return 0


if __name__ == '__main__':
    sys.exit(main())
