#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
抓微信公众号文章正文

背景：mp.weixin.qq.com 的正文在 <div id="js_content"> 里，
外层还裹着大量脚本和样式。这里抽出正文纯文本，供录入大厂入库资料用。

用法：
  python scripts/fetch-wx-article.py <url> [<url> ...]
  python scripts/fetch-wx-article.py <url> --raw      # 同时打印原始 HTML 片段

注意：
  · 微信会校验 UA 与 Referer，缺了会返回「环境异常」页
  · 文章可能已删除或需要登录，失败要如实报出来，不要假装成功
"""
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


def fetch(url):
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': UA,
            'Referer': 'https://mp.weixin.qq.com/',
            'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9',
        },
    )
    with urllib.request.urlopen(req, timeout=30, context=CTX) as r:
        raw = r.read()
    return raw.decode('utf-8', 'ignore')


def pick(html, patterns, default=''):
    for p in patterns:
        m = re.search(p, html, re.S | re.I)
        if m:
            v = re.sub(r'<[^>]+>', '', m.group(1))
            v = (v.replace('&nbsp;', ' ').replace('&amp;', '&')
                  .replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"'))
            v = re.sub(r'\s+', ' ', v).strip()
            if v:
                return v
    return default


def extract_body(html):
    """正文在 js_content 里；抽不到就退回全文去标签"""
    m = re.search(r'<div[^>]+id="js_content"[^>]*>(.*?)</div>\s*(?:<script|<div[^>]+id="js_pc_qr_code")',
                  html, re.S | re.I)
    if not m:
        m = re.search(r'<div[^>]+id="js_content"[^>]*>(.*)', html, re.S | re.I)

    body = m.group(1) if m else html

    body = re.sub(r'<script[\s\S]*?</script>', ' ', body, flags=re.I)
    body = re.sub(r'<style[\s\S]*?</style>', ' ', body, flags=re.I)
    body = re.sub(r'<br\s*/?>', '\n', body, flags=re.I)
    body = re.sub(r'</(p|div|li|h[1-6]|tr|section|td)>', '\n', body, flags=re.I)
    body = re.sub(r'</t[dh]>', ' | ', body, flags=re.I)
    text = re.sub(r'<[^>]+>', '', body)
    text = (text.replace('&nbsp;', ' ').replace('&amp;', '&')
                .replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"')
                .replace('\u3000', ' ').replace('\xa0', ' '))
    text = re.sub(r'[ \t]+', ' ', text)
    lines = [ln.strip() for ln in text.split('\n')]
    lines = [ln for ln in lines if ln]
    return '\n'.join(lines)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print('用法：python scripts/fetch-wx-article.py <url> [<url> ...]', file=sys.stderr)
        return 2

    for i, url in enumerate(args, 1):
        print(f'\n{"=" * 66}')
        print(f'[{i}] {url}')
        print('=' * 66)
        try:
            html = fetch(url)
        except Exception as e:
            print(f'  ✗ 抓取失败：{type(e).__name__}: {e}')
            continue

        print(f'  HTML {len(html)} 字节')

        if '环境异常' in html or '完成验证' in html:
            print('  ✗ 触发微信风控（环境异常），需要换方式获取')
            continue
        if '该内容已被发布者删除' in html or '此内容因违规无法查看' in html:
            print('  ✗ 文章已被删除或违规')
            continue

        title = pick(html, [
            r'<h1[^>]*class="rich_media_title"[^>]*>(.*?)</h1>',
            r'<meta property="og:title" content="([^"]*)"',
            r'var msg_title = ["\']([^"\']*)',
        ])
        account = pick(html, [
            r'var nickname = ["\']([^"\']*)',
            r'<a[^>]+id="js_name"[^>]*>(.*?)</a>',
        ])
        pub = pick(html, [
            r'var ct = "(\d+)"',
            r'<em[^>]+id="publish_time"[^>]*>(.*?)</em>',
        ])

        print(f'  标题：{title}')
        if account:
            print(f'  公众号：{account}')
        if pub and pub.isdigit():
            import datetime
            print(f'  发布：{datetime.datetime.fromtimestamp(int(pub)).strftime("%Y-%m-%d %H:%M")}')
        elif pub:
            print(f'  发布：{pub}')

        body = extract_body(html)
        print(f'  正文 {len(body)} 字')
        print('-' * 66)
        print(body[:6000])
        if len(body) > 6000:
            print(f'\n…（还有 {len(body) - 6000} 字未显示）')

    return 0


if __name__ == '__main__':
    sys.exit(main())
