# -*- coding: utf-8 -*-
"""
在服务器上用 playwright 批量截取小鱼来了平台页面

为什么在服务器上做：
  本机 Edge headless 截图被 DSH 沙箱挡住（network sandbox grant 拒绝访问），
  服务器是 Linux、没有这层沙箱，playwright + chromium 可直接用。

用途：
  · 补 BP 里丢失的 4 张截图（home / bidding / tajian / brainco / metaverse）
  · 给新宣传片提供真实界面素材（"落地实现"要有实证）

用法（在服务器上）：
  python3 shots.py            # 全部页面
  python3 shots.py home geo   # 只拍指定页面
输出：/tmp/shots/<key>.png
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

BASE = 'https://xiaoyulaile.online'
OUT = '/tmp/shots'

# key -> (hash 路由, 说明)
PAGES = {
    'home':       ('#/',              '首页'),
    'bidding':    ('#/bidding',       '招投标专题'),
    'tajian':     ('#/tajian',        '塔建集团光伏储能专题'),
    'brainco':    ('#/brainco',       '强脑科技专题'),
    'metaverse':  ('#/metaverse',     '3D 元宇宙展厅'),
    'services':   ('#/services',      '企业服务'),
    'geo':        ('#/geo',           'GEO 推广'),
    'training':   ('#/training',      'AI 培训'),
    'suppliers':  ('#/suppliers',     '大厂供应商入库'),
    'project':    ('#/list/project',  '项目信息'),
    'trade':      ('#/list/trade',    '电商贸易'),
    'hzpolicy':   ('#/hz-policy',     '杭州政策通'),
    'zhejiang':   ('#/zhejiang',      '浙江省政策'),
    'opc':        ('#/opc',           'OPC 服务专区'),
    'hangzhou':   ('#/hangzhou',      '场景广场交易'),
    'latest':     ('#/latest',        '最新信息'),
    'news':       ('#/news',          '资讯'),
    'about':      ('#/about',         '关于我们'),
}

W, H = 1680, 1050   # 16:10，与 BP 图位比例接近


async def main():
    keys = sys.argv[1:] or list(PAGES.keys())
    os.makedirs(OUT, exist_ok=True)

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = await browser.new_context(
            viewport={'width': W, 'height': H},
            device_scale_factor=1,
            locale='zh-CN',
        )
        page = await ctx.new_page()

        # 先访问首页，让 SPA 引导完成（后续 hash 切换更快更稳）
        await page.goto(BASE + '/', wait_until='domcontentloaded', timeout=45000)
        await page.wait_for_timeout(3000)

        for key in keys:
            if key not in PAGES:
                print(f'  跳过未知页面 {key}')
                continue
            route, desc = PAGES[key]
            try:
                await page.goto(BASE + '/' + route, wait_until='domcontentloaded', timeout=45000)
                # 等 App 渲染 + 图片加载 + 过渡动画结束
                await page.wait_for_timeout(4000)
                # 收起可能弹出的浮层（点空白处）——不强制，失败就算了
                try:
                    await page.mouse.click(W - 10, H - 10)
                    await page.wait_for_timeout(600)
                except Exception:
                    pass
                path = os.path.join(OUT, f'{key}.png')
                await page.screenshot(path=path)
                size = os.path.getsize(path)
                print(f'  OK   {key:11s} {desc:20s} {size/1024:6.0f} KB  {route}')
            except Exception as e:
                print(f'  FAIL {key:11s} {desc:20s} {str(e)[:70]}')

        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
