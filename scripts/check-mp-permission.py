# -*- coding: utf-8 -*-
"""
测试微信公众号（认证后）的接口权限
- stable_token 换 token（验证 AppID/Secret 有效）
- draft/batchget   查草稿箱（认证号应有权限）
- freepublish/batchget 查已发布
- 之前未认证时返回 48001 api unauthorized
"""
import os
import sys
import json
import urllib.request

API = 'https://api.weixin.qq.com'


def load_env(path='.env'):
    env = {}
    if not os.path.exists(path):
        return env
    for line in open(path, encoding='utf-8', errors='ignore'):
        line = line.strip()
        # 允许读取被注释掉的 KEY=value（本地 .env 里微信密钥是注释状态）
        if line.startswith('#'):
            line = line.lstrip('#').strip()
        if not line or '=' not in line:
            continue
        k, v = line.split('=', 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def post(path, payload):
    data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    req = urllib.request.Request(
        API + path, data=data,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))


def get(path):
    req = urllib.request.Request(API + path, method='GET')
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))


env = load_env()
appid = env.get('WECHAT_APP_ID', '')
secret = env.get('WECHAT_APP_SECRET', '')
print(f'  AppID : {appid[:6]}***{appid[-4:] if len(appid) > 10 else ""}  (len={len(appid)})')
print(f'  Secret: {"已配置" if secret else "缺失"} (len={len(secret)})')
print()

if not appid or not secret:
    print('  缺少配置，退出')
    sys.exit(1)

# 1. 换 token
try:
    r = post('/cgi-bin/stable_token', {
        'grant_type': 'client_credential',
        'appid': appid,
        'secret': secret,
        'force_refresh': True,
    })
except Exception as e:
    print(f'  [token] 请求失败: {e}')
    sys.exit(1)

if r.get('access_token'):
    token = r['access_token']
    print(f'  [token] OK  (有效期 {r.get("expires_in")}s, 长度 {len(token)})')
else:
    print(f'  [token] 失败: {r}')
    sys.exit(1)

# 2. 各接口权限探测
probes = [
    ('草稿箱列表  draft/batchget', '/cgi-bin/draft/batchget?access_token=' + token, 'post', {'offset': 0, 'count': 1, 'no_content': 1}),
    ('已发布列表  freepublish/batchget', '/cgi-bin/freepublish/batchget?access_token=' + token, 'post', {'offset': 0, 'count': 1, 'no_content': 1}),
    ('素材总数    material/get_materialcount', '/cgi-bin/material/get_materialcount?access_token=' + token, 'get', None),
]

print()
for label, path, method, payload in probes:
    try:
        r = post(path, payload) if method == 'post' else get(path)
        err = r.get('errcode', 0)
        if err == 0:
            extra = ''
            if 'total_count' in r:
                extra = f'  total_count={r["total_count"]}'
            if 'item' in r:
                extra = f'  条数={len(r["item"])}'
            if 'news_count' in r:
                extra = f'  图文={r["news_count"]} 图片={r.get("image_count")}'
            print(f'  ✓ {label}{extra}')
        else:
            print(f'  ✗ {label}  errcode={err}  {r.get("errmsg")}')
    except Exception as e:
        print(f'  ! {label}  异常: {e}')
