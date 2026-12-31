#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
小鱼来了 · 自动发布到小红书 / 抖音（浏览器自动化，无官方发布 API）

用法（由 src/routes/auto-publish.js 调用）：
    python3 scripts/social-publish.py --platform xhs|douyin \
        --video /path/video.mp4 --title "标题" --desc "正文/描述" [--cover /path/cover.png]

登录态：
    小红书：优先 data/xiaohongshu/browser-profile-sms，其次 browser-profile
    抖音：  data/douyin/browser-profile
    未登录时输出 {"ok": false, "status": "login_required"}，由页面提示先扫码登录。

输出（stdout 最后一行）：
    SOCIAL_PUBLISH_RESULT {...json...}
"""
import argparse
import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path

try:
    from PIL import Image
except Exception:  # Pillow 缺失时退化为按宿主中心点击
    Image = None

ROOT = Path('/opt/xiaoyu-laile')
DATA = ROOT / 'data'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
SHOT_DIR = DATA / 'auto-publish'


def emit(obj):
    print('SOCIAL_PUBLISH_RESULT ' + json.dumps(obj, ensure_ascii=False), flush=True)


async def shot(page, platform):
    try:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
        p = SHOT_DIR / f'err-{platform}-{time.strftime("%Y%m%d-%H%M%S")}.png'
        await page.screenshot(path=str(p), full_page=True)
        return str(p)
    except Exception:
        return ''


async def body_text(page, n=3000):
    try:
        return (await page.inner_text('body'))[:n]
    except Exception:
        return ''


async def set_first_video_input(page, video):
    """把视频塞给页面上真正接收视频的 input[type=file]；返回是否成功"""
    inputs = page.locator('input[type=file]')
    n = await inputs.count()
    # 优先 accept 里带 video 的
    for i in range(n):
        el = inputs.nth(i)
        accept = (await el.get_attribute('accept')) or ''
        if 'video' in accept.lower() or 'mp4' in accept.lower():
            try:
                await el.set_input_files(video)
                return True
            except Exception:
                continue
    # 再退而求其次：逐个尝试（隐藏 input 也能 set）
    for i in range(n):
        try:
            await inputs.nth(i).set_input_files(video)
            return True
        except Exception:
            continue
    return False


async def click_publish_button(page):
    """点击「发布 / 发布笔记」主按钮（跳过定时发布等）"""
    # 小红书：真正的提交按钮在自定义元素 <xhs-publish-btn> 里（closed shadow root，
    # 普通 button 选择器点不到；侧栏还有一个同名的「发布笔记」导航，别点错）。
    # 这里直接点该元素（宽 680、高 90 的底部操作条）的中心，即红色「发布」按钮。
    try:
        host = page.locator('xhs-publish-btn').first
        if await host.count():
            if str(await host.get_attribute('submit-disabled') or '').lower() == 'true':
                await page.wait_for_timeout(2500)
            bb = await host.bounding_box()
            if bb and bb['width'] > 20 and bb['height'] > 20:
                # 该自定义元素是 closed shadow DOM，普通选择器看不到内部按钮；
                # 截图找红色「发布」按钮的实际像素区域再点击，找不到再退回中心点。
                if Image is not None:
                    shot_path = None
                    try:
                        SHOT_DIR.mkdir(parents=True, exist_ok=True)
                        shot_path = str(SHOT_DIR / f'_btn-{int(time.time())}.png')
                        await page.screenshot(path=shot_path, full_page=False)
                        im = Image.open(shot_path).convert('RGB')
                        px = im.load()
                        x0 = int(max(0, bb['x']))
                        y0 = int(max(0, bb['y']))
                        x1 = int(min(im.width, bb['x'] + bb['width']))
                        y1 = int(min(im.height, bb['y'] + bb['height']))
                        pts = [
                            (x, y)
                            for y in range(y0, y1)
                            for x in range(x0, x1)
                            if px[x, y][0] > 200 and px[x, y][1] < 90 and px[x, y][2] < 120
                        ]
                        if pts:
                            xs = [q[0] for q in pts]
                            ys = [q[1] for q in pts]
                            await page.mouse.click((min(xs) + max(xs)) // 2, (min(ys) + max(ys)) // 2)
                            return True
                    except Exception:
                        pass
                    finally:
                        if shot_path:
                            try:
                                os.remove(shot_path)
                            except Exception:
                                pass
                await page.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
                return True
    except Exception:
        pass
    for pat in (r'^发布笔记$', r'^发布$', r'^发布作品$'):
        loc = page.locator('button').filter(has_text=re.compile(pat))
        cnt = await loc.count()
        for i in range(cnt):
            el = loc.nth(i)
            try:
                if await el.is_visible() and await el.is_enabled():
                    await el.click()
                    return True
            except Exception:
                continue
    # 有些页面按钮不是 <button>，用文本兜底（排除左侧导航里的同名「发布笔记」）
    for txt in ('发布笔记', '发布'):
        loc = page.get_by_text(txt, exact=True)
        cnt = await loc.count()
        for i in range(cnt):
            try:
                el = loc.nth(i)
                in_nav = await el.evaluate('(e) => !!(e.closest(".publish-video, .btn-wrapper, .d-menu, .publish-video .btn-inner"))')
                if (not in_nav) and await el.is_visible():
                    await el.click()
                    return True
            except Exception:
                continue
    return False


async def confirm_dialog_if_any(page):
    """发布后若出现二次确认弹窗（确认发布 / 确认），点掉它"""
    await page.wait_for_timeout(1200)
    for txt in ('确认发布', '确认', '继续发布'):
        loc = page.locator('button').filter(has_text=re.compile('^' + re.escape(txt) + '$'))
        cnt = await loc.count()
        for i in range(cnt):
            try:
                el = loc.nth(i)
                if await el.is_visible() and await el.is_enabled():
                    await el.click()
                    return True
            except Exception:
                continue
    return False


async def publish_xhs(page, video, title, desc, dry_run=False):
    await page.goto('https://creator.xiaohongshu.com/publish/publish', wait_until='domcontentloaded', timeout=60000)
    await page.wait_for_timeout(8000)
    txt = await body_text(page, 2000)
    url = page.url.lower()
    if '/login' in url or (('短信登录' in txt or '扫码登录' in txt) and '上传视频' not in txt and '发布笔记' not in txt):
        return {'ok': False, 'status': 'login_required', 'error': '小红书未登录或登录已失效'}
    steps = []
    try:
        tab = page.get_by_text('上传视频', exact=False).first
        if await tab.count() and await tab.is_visible():
            await tab.click()
            await page.wait_for_timeout(1200)
            steps.append('tab_video')
    except Exception:
        pass
    if not await set_first_video_input(page, video):
        return {'ok': False, 'status': 'no_upload_input', 'error': '找不到视频上传控件', 'steps': steps, 'shot': await shot(page, 'xhs')}
    steps.append('file_set')
    ok_upload = False
    deadline = time.time() + 300
    while time.time() < deadline:
        await page.wait_for_timeout(3000)
        t = await body_text(page, 3000)
        if ('上传成功' in t) or ('上传完成' in t) or ('重新上传' in t) or ('视频上传成功' in t):
            ok_upload = True
            break
        if ('上传失败' in t) or ('格式不支持' in t) or ('文件过大' in t):
            return {'ok': False, 'status': 'upload_failed', 'error': '小红书视频上传失败', 'steps': steps, 'shot': await shot(page, 'xhs')}
    if not ok_upload:
        return {'ok': False, 'status': 'upload_timeout', 'error': '小红书视频上传超时（5 分钟）', 'steps': steps, 'shot': await shot(page, 'xhs')}
    steps.append('uploaded')
    await page.wait_for_timeout(2500)

    # 标题（≤20 字）
    title = str(title or '')[:20]
    try:
        tel = page.locator('input[placeholder*="标题"]').first
        if await tel.count():
            await tel.click()
            await tel.fill(title)
            steps.append('title')
    except Exception:
        pass
    # 正文（contenteditable 或 textarea）
    try:
        filled = False
        for sel in ('div[contenteditable="true"]', 'textarea[placeholder*="正文"]', 'textarea[placeholder*="描述"]', '[contenteditable="true"]'):
            loc = page.locator(sel).first
            if await loc.count() and await loc.is_visible():
                await loc.click()
                await loc.fill(str(desc or '')[:1000])
                filled = True
                break
        if filled:
            steps.append('desc')
    except Exception:
        pass
    await page.wait_for_timeout(1500)
    if dry_run:
        return {'ok': True, 'status': 'dry_run', 'platform': 'xiaohongshu', 'title': title, 'steps': steps, 'note': '已上传并填好标题/正文，未点击发布'}
    if not await click_publish_button(page):
        return {'ok': False, 'status': 'no_publish_button', 'error': '找不到小红书「发布」按钮', 'steps': steps, 'shot': await shot(page, 'xhs')}
    steps.append('clicked_publish')
    await confirm_dialog_if_any(page)
    steps.append('dialog_checked')
    deadline = time.time() + 45
    while time.time() < deadline:
        await page.wait_for_timeout(1500)
        t = await body_text(page, 5000)
        u = page.url.lower()
        if ('发布成功' in t) or ('笔记管理' in u) or ('/publish/success' in u) or ('note-manager' in u) or ('创作中心' in u and '/publish' not in u):
            return {'ok': True, 'status': 'published', 'platform': 'xiaohongshu', 'url': page.url, 'title': title, 'steps': steps}
        lines = [l.strip() for l in t.split('\n') if l.strip()]
        bad = next((l for l in lines if any(k in l for k in ('违反社区规范', '禁止发笔记', '发布失败', '内容不符合', '不能发布', '违规'))), '')
        if bad:
            return {'ok': False, 'status': 'rejected', 'error': '小红书拒绝发布：' + bad[:90], 'steps': steps, 'url': page.url}
    return {'ok': False, 'status': 'unconfirmed', 'error': '已点击发布但未确认成功，请到小红书创作中心核对', 'steps': steps, 'url': page.url, 'shot': await shot(page, 'xhs')}


async def publish_douyin(page, video, title, desc, dry_run=False):
    await page.goto('https://creator.douyin.com/creator-micro/content/upload', wait_until='domcontentloaded', timeout=60000)
    await page.wait_for_timeout(8000)
    txt = await body_text(page, 2500)
    url = page.url.lower()
    if '/login' in url or (('扫码登录' in txt or '验证码登录' in txt or '手机号登录' in txt) and '发布作品' not in txt and '内容管理' not in txt):
        return {'ok': False, 'status': 'login_required', 'error': '抖音未登录或登录已失效'}
    steps = []
    if not await set_first_video_input(page, video):
        return {'ok': False, 'status': 'no_upload_input', 'error': '找不到视频上传控件', 'steps': steps, 'shot': await shot(page, 'douyin')}
    steps.append('file_set')
    ok_upload = False
    deadline = time.time() + 300
    while time.time() < deadline:
        await page.wait_for_timeout(3000)
        t = await body_text(page, 3500)
        if ('上传成功' in t) or ('重新上传' in t) or ('上传完成' in t) or ('发布视频' in t and '上传中' not in t and '作品标题' in t):
            ok_upload = True
            break
        if ('上传失败' in t) or ('格式不支持' in t):
            return {'ok': False, 'status': 'upload_failed', 'error': '抖音视频上传失败', 'steps': steps, 'shot': await shot(page, 'douyin')}
    if not ok_upload:
        return {'ok': False, 'status': 'upload_timeout', 'error': '抖音视频上传超时（5 分钟）', 'steps': steps, 'shot': await shot(page, 'douyin')}
    steps.append('uploaded')
    await page.wait_for_timeout(3500)
    title = str(title or '')[:30]
    try:
        tel = page.locator('input[placeholder*="标题"]').first
        if await tel.count() and await tel.is_visible():
            await tel.click()
            await tel.fill(title)
            steps.append('title')
    except Exception:
        pass
    try:
        filled = False
        for sel in ('div[contenteditable="true"]', 'textarea[placeholder*="简介"]', '[contenteditable="true"]'):
            loc = page.locator(sel).first
            if await loc.count() and await loc.is_visible():
                await loc.click()
                await loc.fill(str(desc or '')[:1000])
                filled = True
                break
        if filled:
            steps.append('desc')
    except Exception:
        pass
    await page.wait_for_timeout(2000)
    if dry_run:
        return {'ok': True, 'status': 'dry_run', 'platform': 'douyin', 'title': title, 'steps': steps, 'note': '已上传并填好标题/正文，未点击发布'}
    if not await click_publish_button(page):
        return {'ok': False, 'status': 'no_publish_button', 'error': '找不到抖音「发布」按钮', 'steps': steps, 'shot': await shot(page, 'douyin')}
    steps.append('clicked_publish')
    await confirm_dialog_if_any(page)
    steps.append('dialog_checked')
    deadline = time.time() + 45
    while time.time() < deadline:
        await page.wait_for_timeout(1500)
        t = await body_text(page, 5000)
        u = page.url.lower()
        if ('发布成功' in t) or ('作品发布成功' in t) or ('content/manage' in u) or ('作品管理' in t and '上传视频' not in t):
            return {'ok': True, 'status': 'published', 'platform': 'douyin', 'url': page.url, 'title': title, 'steps': steps}
        lines = [l.strip() for l in t.split('\n') if l.strip()]
        bad = next((l for l in lines if any(k in l for k in ('违反社区规范', '发布失败', '内容不符合', '不能发布', '违规', '禁止发布'))), '')
        if bad:
            return {'ok': False, 'status': 'rejected', 'error': '抖音拒绝发布：' + bad[:90], 'steps': steps, 'url': page.url}
    return {'ok': False, 'status': 'unconfirmed', 'error': '已点击发布但未确认成功，请到抖音创作者中心核对', 'steps': steps, 'url': page.url, 'shot': await shot(page, 'douyin')}


async def run(args):
    from playwright.async_api import async_playwright

    video = Path(args.video)
    if not video.exists():
        emit({'ok': False, 'status': 'no_video', 'error': '视频文件不存在：' + str(video)})
        return
    if args.platform == 'xhs':
        base = DATA / 'xiaohongshu'
        profiles = [base / 'browser-profile-sms', base / 'browser-profile']
    else:
        base = DATA / 'douyin'
        profiles = [base / 'browser-profile']
    profiles = [p for p in profiles if p.exists()]
    if not profiles:
        emit({'ok': False, 'status': 'login_required', 'error': '尚未登录：请先在「自动发布」页获取登录二维码并扫码'})
        return

    last = None
    async with async_playwright() as p:
        for prof in profiles:
            ctx = None
            try:
                ctx = await p.chromium.launch_persistent_context(
                    str(prof), headless=True,
                    viewport={'width': 1440, 'height': 900}, locale='zh-CN', user_agent=UA,
                    args=['--no-sandbox', '--disable-blink-features=AutomationControlled'],
                )
                page = ctx.pages[0] if ctx.pages else await ctx.new_page()
                if args.platform == 'xhs':
                    res = await publish_xhs(page, str(video), args.title, args.desc, dry_run=args.dry_run)
                else:
                    res = await publish_douyin(page, str(video), args.title, args.desc, dry_run=args.dry_run)
                if res.get('status') == 'login_required':
                    last = res
                    continue
                res['profile'] = prof.name
                emit(res)
                return
            except Exception as e:
                last = {'ok': False, 'status': 'error', 'error': repr(e)[:240], 'profile': prof.name}
                try:
                    if ctx and ctx.pages:
                        s = await shot(ctx.pages[0], 'xhs' if args.platform == 'xhs' else 'douyin')
                        if s:
                            last['shot'] = s
                except Exception:
                    pass
            finally:
                try:
                    if ctx:
                        await ctx.close()
                except Exception:
                    pass
    emit(last or {'ok': False, 'status': 'login_required', 'error': '未找到已登录的浏览器配置，请先扫码登录'})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--platform', required=True, choices=['xhs', 'douyin'])
    ap.add_argument('--video', required=True)
    ap.add_argument('--title', default='')
    ap.add_argument('--desc', default='')
    ap.add_argument('--cover', default='')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()
    try:
        asyncio.run(run(args))
    except Exception as e:
        emit({'ok': False, 'status': 'error', 'error': repr(e)[:240]})
        sys.exit(1)


if __name__ == '__main__':
    main()
