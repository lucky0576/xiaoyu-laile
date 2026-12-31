#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""抖音创作者中心登录助手：打开 creator.douyin.com，取登录二维码，用户用抖音 App 扫码；
登录态保存在 data/douyin/browser-profile，状态写入 data/douyin/login-status.json。
用法：python3 scripts/douyin-login.py  （后台运行，二维码输出到 data/douyin/login-qr.png）
"""
import asyncio, base64, io, json, os, time
from pathlib import Path
from PIL import Image

ROOT = Path('/opt/xiaoyu-laile')
BASE = ROOT / 'data' / 'douyin'
PROFILE = BASE / 'browser-profile'
STATUS = BASE / 'login-status.json'
QR = BASE / 'login-qr.png'
LOGIN_URL = 'https://creator.douyin.com/'
HOME_URL = 'https://creator.douyin.com/creator-micro/home'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'


def write_status(**kw):
    kw['updatedAt'] = time.strftime('%Y-%m-%dT%H:%M:%S%z')
    tmp = str(STATUS) + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(kw, f, ensure_ascii=False, indent=2)
    os.replace(tmp, STATUS)


def save_qr_data_url(data_url):
    if not data_url or not data_url.startswith('data:image'):
        return False
    try:
        raw = base64.b64decode(data_url.split(',', 1)[1])
        img = Image.open(io.BytesIO(raw)).convert('RGB')
        scale = max(1, min(4, 480 // max(1, img.width)))
        img = img.resize((img.width * scale, img.height * scale), Image.NEAREST)
        border = 28
        canvas = Image.new('RGB', (img.width + border * 2, img.height + border * 2), 'white')
        canvas.paste(img, (border, border))
        tmp = str(QR) + '.tmp.png'
        canvas.save(tmp)
        os.replace(tmp, QR)
        return True
    except Exception as e:
        write_status(status='error', error='save_qr: ' + repr(e)[:200])
        return False


async def verify_creator(ctx):
    p2 = await ctx.new_page()
    try:
        await p2.goto(HOME_URL, wait_until='domcontentloaded', timeout=60000)
        await p2.wait_for_timeout(5000)
        url = p2.url
        txt = ''
        try:
            txt = (await p2.inner_text('body'))[:500]
        except Exception:
            pass
        logged = ('login' not in url) and ('创作者中心' in txt or '发布作品' in txt or '内容管理' in txt or '数据中心' in txt) and ('扫码登录' not in txt) and ('验证码登录' not in txt)
        return {'url': url, 'title': await p2.title(), 'text': txt[:300], 'loggedIn': logged}
    except Exception as e:
        return {'url': '', 'title': '', 'text': 'VERIFY_ERR ' + repr(e)[:200], 'loggedIn': False}
    finally:
        try:
            await p2.close()
        except Exception:
            pass


async def main():
    BASE.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(
            str(PROFILE), headless=True,
            viewport={'width': 1440, 'height': 900}, locale='zh-CN', user_agent=UA,
            args=['--no-sandbox', '--disable-blink-features=AutomationControlled'],
        )
        try:
            page = ctx.pages[0] if ctx.pages else await ctx.new_page()
            await page.goto(LOGIN_URL, wait_until='domcontentloaded', timeout=60000)
            await page.wait_for_timeout(6000)
            write_status(status='starting', qrUpdatedAt='')
            deadline = time.time() + 900
            last_qr = ''
            last_qr_at = 0.0
            while time.time() < deadline:
                await page.wait_for_timeout(1500)
                try:
                    st = await page.evaluate('''() => {
                      const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
                      const imgs = [...document.querySelectorAll('img')].filter(vis);
                      const qrImg = imgs.find(e => /qr|code/i.test((e.className || '') + ' ' + (e.alt || '') + ' ' + (e.src || '').slice(0, 100)));
                      let src = qrImg ? qrImg.src : '';
                      if (!src) {
                        const cvs = [...document.querySelectorAll('canvas')].filter(vis);
                        for (const c of cvs) { try { const d = c.toDataURL('image/png'); if (d && d.length > 800) { src = d; break; } } catch (e) {} }
                      }
                      const txt = (document.body.innerText || '').slice(0, 1500);
                      return {src: src || '', txt, url: location.href};
                    }''')
                except Exception as e:
                    write_status(status='waiting', error=repr(e)[:150])
                    continue
                url = st.get('url') or page.url
                txt = st.get('txt') or ''
                logged_hint = ('login' not in url) and ('扫码登录' not in txt) and ('验证码登录' not in txt) and ('创作者中心' in txt or '发布作品' in txt or '内容管理' in txt)
                if logged_hint:
                    await page.wait_for_timeout(2500)
                    v = await verify_creator(ctx)
                    write_status(status='success' if v['loggedIn'] else 'logged_in_www_only', finalUrl=v['url'] or url, creator=v,
                                 qrUpdatedAt=time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(last_qr_at)) if last_qr_at else '')
                    return
                src = st.get('src') or ''
                if src and src != last_qr:
                    if save_qr_data_url(src):
                        last_qr = src
                        last_qr_at = time.time()
                        write_status(status='waiting', url=url, qrUpdatedAt=time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(last_qr_at)))
                if ('失效' in txt or '过期' in txt) and ('刷新' in txt or '重新获取' in txt):
                    try:
                        await page.get_by_text('刷新', exact=False).first.click(timeout=3000)
                        await page.wait_for_timeout(2500)
                        last_qr = ''
                    except Exception:
                        try:
                            await page.reload(wait_until='domcontentloaded', timeout=60000)
                        except Exception:
                            pass
                else:
                    write_status(status='waiting', url=url, qrUpdatedAt=time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(last_qr_at)) if last_qr_at else '')
            write_status(status='timeout', qrUpdatedAt=time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(last_qr_at)) if last_qr_at else '')
        except Exception as e:
            write_status(status='error', error=repr(e)[:400])
        finally:
            try:
                await ctx.close()
            except Exception:
                pass


from playwright.async_api import async_playwright  # noqa: E402

if __name__ == '__main__':
    asyncio.run(main())
