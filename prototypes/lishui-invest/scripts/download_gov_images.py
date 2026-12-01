# -*- coding: utf-8 -*-
"""
从丽水市政府官网「秀山丽水」页下载官方图片
https://www.lishui.gov.cn/col/col1229216404/index.html

产物：
· lishui-banner.jpg    秀山丽水 banner
· county-<key>.jpg    9 个县市区风采图（莲都/龙泉/青田/云和/庆元/缙云/遂昌/松阳/景宁）
· daily-<n>.jpg       每日一图
"""
import os
import subprocess
from PIL import Image

BASE = 'https://www.lishui.gov.cn'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
OUT = 'public/img/gov'

os.makedirs(OUT, exist_ok=True)

# ---------- 下载清单 ----------
ITEMS = {
    # banner
    'lishui-banner': '/cms_files/weblishuishizhengfumenhuwangzhan/pubtplobject/defaultSet/654585/images/18_xsls.jpg',
    # 绿谷风采 9 县市区
    'county-liandou': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_ld.jpg',
    'county-longquan': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_lq.jpg',
    'county-jinyun': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_jy.jpg',
    'county-yunhe': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_yh.jpg',
    'county-jingning': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_jn.jpg',
    'county-qingyuan': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_qy.jpg',
    'county-suichang': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_sc.jpg',
    'county-songyang': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_sy.jpg',
    'county-qingtian': '/cms_files/jcms1/web3657/site/images/38622/18_xsls_qt.jpg',
    # 每日一图
    'daily-1': '/cms_files/filemanager/1572933/picture/202611/c04fcb2996f5462bac06395eed52fc2e.png',
    'daily-2': '/cms_files/filemanager/1572933/picture/202611/fd85cfb2076e47ad921cd8e8fe943378.png',
}

print('=== 下载 ===')
ok, fail = 0, 0
for name, path in ITEMS.items():
    tmp = os.path.join(OUT, '_tmp_' + name)
    r = subprocess.run(
        ['curl', '-sL', '--max-time', '40',
         '-H', 'User-Agent: ' + UA,
         '-H', 'Referer: ' + BASE + '/col/col1229216404/index.html',
         '-o', tmp, BASE + path, '-w', '%{http_code}'],
        capture_output=True, text=True,
    )
    code = (r.stdout or '').strip()
    if code != '200' or not os.path.exists(tmp) or os.path.getsize(tmp) < 1000:
        print(f'  FAIL {name}  HTTP {code}')
        fail += 1
        if os.path.exists(tmp):
            os.remove(tmp)
        continue

    try:
        im = Image.open(tmp)
        im.load()
        fmt = im.format
        im = im.convert('RGB')
        # 统一压到合理尺寸（宽最多 1400）
        if im.width > 1400:
            im = im.resize((1400, int(im.height * 1400 / im.width)), Image.LANCZOS)
        out = os.path.join(OUT, name + '.jpg')
        im.save(out, 'JPEG', quality=86, optimize=True)
        sz = os.path.getsize(out) // 1024
        print(f'  OK   {name + ".jpg":24s} {im.size[0]}x{im.size[1]}  {sz}K   (原 {fmt})')
        ok += 1
    except Exception as e:
        print(f'  FAIL {name}  解析失败: {e}')
        fail += 1
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)

print(f'\n成功 {ok} / 失败 {fail}')
