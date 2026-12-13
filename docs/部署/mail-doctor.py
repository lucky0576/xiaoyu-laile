#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
邮件通道一键体检

用法：
    python3 /opt/mail-doctor.py            # 只检查配置与端口
    python3 /opt/mail-doctor.py --send     # 额外发一封测试信到自己
    python3 /opt/mail-doctor.py --imap     # 额外测试 IMAP 登录（能登就能代收）

密码从 /opt/xiaoyu-laile/.env 的 SMTP_PASS 读；也支持环境变量 MAIL_PASS。
"""
import os
import re
import smtplib
import socket
import ssl
import sys
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid

ENV = '/opt/xiaoyu-laile/.env'


def load_env():
    d = {}
    try:
        with open(ENV, encoding='utf-8') as f:
            for line in f:
                t = line.strip()
                if not t or t.startswith('#') or '=' not in t:
                    continue
                k, _, v = t.partition('=')
                d[k.strip()] = v.strip()
    except Exception:
        pass
    return d


env = load_env()
HOST = env.get('SMTP_HOST') or os.environ.get('SMTP_HOST', 'smtp.exmail.qq.com')
PORT = int(env.get('SMTP_PORT') or os.environ.get('SMTP_PORT', '465'))
SECURE = (env.get('SMTP_SECURE') or os.environ.get('SMTP_SECURE', 'true')).lower() != 'false'
USER = env.get('SMTP_USER') or os.environ.get('MAIL_USER', '')
PASS = env.get('SMTP_PASS') or os.environ.get('MAIL_PASS', '')
FROM = env.get('SMTP_FROM') or USER
NAME = env.get('SMTP_FROM_NAME', '小鱼来了')
# IMAP 主机跟着 SMTP 服务商走：QQ 邮箱配 imap.qq.com，企业邮配 imap.exmail.qq.com
_DEFAULT_IMAP = 'imap.qq.com' if 'qq.com' in (HOST or '') else 'imap.exmail.qq.com'
IMAP_HOST = env.get('MAIL_IMAP_HOST') or _DEFAULT_IMAP


def ok(m):
    print(f'  ✅ {m}')


def bad(m):
    print(f'  ❌ {m}')


def warn(m):
    print(f'  ⚠️  {m}')


def line():
    print('  ' + '-' * 58)


def tcp(host, port, timeout=8):
    try:
        s = socket.create_connection((host, port), timeout=timeout)
        s.close()
        return True
    except Exception:
        return False


print('=' * 62)
print('  邮件通道体检')
print('=' * 62)

print('\n[1] 配置')
print(f'  SMTP: {HOST}:{PORT}  secure={SECURE}')
print(f'  发件人: {NAME} <{FROM or "(未配)"}>')
if not USER:
    bad('SMTP_USER 为空，邮件发不出去')
elif not PASS:
    bad('SMTP_PASS 为空 —— 这是当前唯一缺的东西（客户端专用密码）')
else:
    ok(f'SMTP_USER 与 SMTP_PASS 都已配置（密码 {len(PASS)} 位）')

print('\n[2] 端口连通性')
for h, p, label in [(HOST, PORT, 'SMTP'), (IMAP_HOST, 993, 'IMAP')]:
    if tcp(h, p):
        ok(f'{label} {h}:{p} 可达')
    else:
        bad(f'{label} {h}:{p} 不可达')

if not (USER and PASS):
    print()
    warn('密码没配，跳过发信/收信测试')
    print('     配好后重跑本脚本即可。')
    sys.exit(0)

# —— 发信 ——
if '--send' in sys.argv:
    print('\n[3] 发信测试（发给自己）')
    msg = MIMEText(
        f'这是一封通道测试邮件。\n\n'
        f'发送时间：{formatdate(localtime=True)}\n'
        f'如果收到，说明 SMTP 发信已通。',
        'plain', 'utf-8')
    msg['Subject'] = '【小鱼来了】邮件通道测试'
    msg['From'] = formataddr((NAME, FROM))
    msg['To'] = FROM
    msg['Date'] = formatdate(localtime=True)
    msg['Message-ID'] = make_msgid(domain='xiaoyulaile.icu')
    try:
        ctx = ssl.create_default_context()
        with smtplib.SMTP_SSL(HOST, PORT, context=ctx, timeout=30) as s:
            s.login(USER, PASS)
            s.sendmail(FROM, [FROM], msg.as_string())
        ok(f'已投递到 {FROM}，去邮箱看看（含垃圾箱）')
    except smtplib.SMTPAuthenticationError as e:
        bad(f'认证失败：{e.smtp_code} {e.smtp_error.decode("utf-8", "replace") if isinstance(e.smtp_error, bytes) else e.smtp_error}')
        print('     多为密码不对 —— 要用「客户端专用密码」，不是网页登录密码')
    except Exception as e:
        bad(f'{type(e).__name__}: {e}')

# —— 收信（IMAP 登录）——
if '--imap' in sys.argv:
    print('\n[4] 收信测试（IMAP 登录）')
    import imaplib
    try:
        ctx = ssl.create_default_context()
        m = imaplib.IMAP4_SSL(IMAP_HOST, 993, ssl_context=ctx)
        m.login(USER, PASS)
        typ, data = m.select('INBOX')
        if typ == 'OK':
            total = data[0].decode() if data and data[0] else '?'
            ok(f'IMAP 登录成功，收件箱共 {total} 封')
        m.logout()
        print('     能登 IMAP 说明这个邮箱是活的，也能被 QQ 邮箱代收')
    except Exception as e:
        bad(f'{type(e).__name__}: {e}')

print()
line()
print('  说明：企业邮要用「客户端专用密码」，不是网页登录密码')
print('  生成路径：登录邮箱 → 设置 → 账号 → 客户端专用密码 → 生成')
print('=' * 62)
