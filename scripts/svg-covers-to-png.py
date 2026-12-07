#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把待发包里的 SVG 封面渲染成 PNG（视频号封面只认 JPG/PNG）

服务器上装的是 Python 版 playwright（不是 Node 版），所以这一步用 Python 做。
渲染失败不算致命——视频号也能直接在视频里截一帧当封面。

用法：python3 svg-covers-to-png.py /tmp/wechat-channels-pack/视频号待发-首批
"""
import asyncio
import glob
import os
import sys


async def main():
    from playwright.async_api import async_playwright

    target = sys.argv[1] if len(sys.argv) > 1 else '.'
    svgs = sorted(glob.glob(os.path.join(target, '*-封面.svg')))
    if not svgs:
        print('  没有 SVG 封面需要转换')
        return

    done = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox'])
        page = await browser.new_page(viewport={'width': 1080, 'height': 1440})
        for svg_path in svgs:
            png_path = svg_path[:-4] + '.png'
            try:
                svg = open(svg_path, encoding='utf-8').read()
                # 强制撑满视口，避免 SVG 自带小尺寸导致留白
                svg = svg.replace('<svg ', '<svg width="1080" height="1440" ', 1)
                await page.set_content(
                    f'<html><body style="margin:0;overflow:hidden">{svg}</body></html>',
                    wait_until='load')
                await page.wait_for_timeout(300)
                await page.screenshot(path=png_path)
                os.remove(svg_path)
                print(f'  OK   {os.path.basename(png_path)}  '
                      f'{os.path.getsize(png_path)//1024}KB')
                done += 1
            except Exception as e:
                print(f'  FAIL {os.path.basename(svg_path)}  {str(e)[:70]}')
        await browser.close()

    print(f'  转换完成 {done}/{len(svgs)}')


if __name__ == '__main__':
    asyncio.run(main())
