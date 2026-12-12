# -*- coding: utf-8 -*-
"""
service@xiaoyulaile.icu → 5840932@qq.com 邮件同步

用途：把企业邮收到的邮件自动转发到个人 QQ 邮箱，
      不用天天登企业邮后台。

方式：IMAP 轮询（拉取未转发过的邮件）+ SMTP 转发。

为什么不直接保留原始 From：
  QQ 邮箱会做 SPF/DKIM 校验，用别人的域名裸转发极易被判垃圾邮件。
  所以统一以 service@xiaoyulaile.icu 发出（SPF 合法），
  原始发件人写进 Reply-To 和正文首行 —— 直接点回复就能回到对方。

已处理邮件用 UID 记录在 data/mail-sync-state.json，
进程重启不会重复转发。

环境变量：
  MAIL_IMAP_HOST   默认 imap.exmail.qq.com
  MAIL_IMAP_PORT   默认 993
  MAIL_USER        默认 service@xiaoyulaile.icu
  MAIL_PASS        客户端专用密码（与 SMTP 共用一个）
  MAIL_FORWARD_TO  默认 5840932@qq.com
  MAIL_SYNC_INTERVAL  轮询间隔秒，默认 120
  MAIL_SYNC_MAX_AGE_DAYS  只转发最近 N 天的，默认 7
"""
import email
import email.header
import email.utils
import imaplib
import json
import os
import re
import smtplib
import ssl
import sys
import time
from datetime import datetime, timedelta
from email.header import decode_header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid, parseaddr

IMAP_HOST = os.environ.get('MAIL_IMAP_HOST', 'imap.exmail.qq.com')
IMAP_PORT = int(os.environ.get('MAIL_IMAP_PORT', '993'))
SMTP_HOST = os.environ.get('SMTP_HOST', 'smtp.exmail.qq.com')
SMTP_PORT = int(os.environ.get('SMTP_PORT', '465'))
USER = os.environ.get('MAIL_USER', 'service@xiaoyulaile.icu')
PASS = os.environ.get('MAIL_PASS', '')
FORWARD_TO = os.environ.get('MAIL_FORWARD_TO', '5840932@qq.com')
FROM_NAME = os.environ.get('SMTP_FROM_NAME', '小鱼来了')
INTERVAL = int(os.environ.get('MAIL_SYNC_INTERVAL', '120'))
MAX_AGE_DAYS = int(os.environ.get('MAIL_SYNC_MAX_AGE_DAYS', '7'))
STATE = os.environ.get('MAIL_SYNC_STATE', '/opt/mail-sync/state.json')
LOG = os.environ.get('MAIL_SYNC_LOG', '/var/log/mail-sync.log')


def log(msg):
    line = f'[{datetime.now().strftime("%Y-%m-%d %H:%M:%S")}] {msg}'
    print(line, flush=True)
    try:
        with open(LOG, 'a', encoding='utf-8') as f:
            f.write(line + '\n')
    except Exception:
        pass


def dh(v):
    """解码邮件头（=?utf-8?B?...?= 之类）"""
    if not v:
        return ''
    out = []
    for part, enc in decode_header(v):
        if isinstance(part, bytes):
            for e in (enc, 'utf-8', 'gb18030', 'latin-1'):
                if not e:
                    continue
                try:
                    out.append(part.decode(e))
                    break
                except Exception:
                    continue
            else:
                out.append(part.decode('utf-8', 'replace'))
        else:
            out.append(part)
    return ''.join(out).strip()


def load_state():
    try:
        with open(STATE, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {'seen': []}


def save_state(st):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    tmp = STATE + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(st, f)
    os.replace(tmp, STATE)


def body_text(msg):
    """取纯文本正文；只有 HTML 时做个粗转换"""
    plain = None
    html = None
    if msg.is_multipart():
        for part in msg.walk():
            ct = part.get_content_type()
            if part.get('Content-Disposition', '').startswith('attachment'):
                continue
            try:
                payload = part.get_payload(decode=True) or b''
            except Exception:
                continue
            for enc in (part.get_content_charset(), 'utf-8', 'gb18030'):
                if not enc:
                    continue
                try:
                    text = payload.decode(enc)
                    break
                except Exception:
                    text = None
            if text is None:
                continue
            if ct == 'text/plain' and plain is None:
                plain = text
            elif ct == 'text/html' and html is None:
                html = text
    else:
        try:
            payload = msg.get_payload(decode=True) or b''
        except Exception:
            payload = b''
        for enc in (msg.get_content_charset(), 'utf-8', 'gb18030'):
            if not enc:
                continue
            try:
                text = payload.decode(enc)
                break
            except Exception:
                text = None
        if msg.get_content_type() == 'text/html':
            html = text
        else:
            plain = text

    if plain:
        return plain.strip()
    if html:
        t = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', html, flags=re.S | re.I)
        t = re.sub(r'<br\s*/?>|</p>|</div>|</tr>', '\n', t, flags=re.I)
        t = re.sub(r'<[^>]+>', ' ', t)
        t = t.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
        return re.sub(r'\n{3,}', '\n\n', re.sub(r'[ \t]+', ' ', t)).strip()
    return ''


def forward_one(uid, raw):
    """把一封邮件转发到 FORWARD_TO"""
    msg = email.message_from_bytes(raw)
    orig_from = dh(msg.get('From'))
    orig_to = dh(msg.get('To'))
    subject = dh(msg.get('Subject')) or '(无主题)'
    date = msg.get('Date') or ''
    _, from_addr = parseaddr(msg.get('From') or '')
    text = body_text(msg)

    head = (
        f'—— 以下为转发内容 ——\n'
        f'发件人：{orig_from}\n'
        f'收件人：{orig_to}\n'
        f'时间：{date}\n'
        f'原主题：{subject}\n'
        f'{("-" * 40)}\n\n'
    )

    out = MIMEText(head + (text or '(正文为空，可能只有附件)'), 'plain', 'utf-8')
    out['Subject'] = f'[转发] {subject}'
    # 用本域发信（SPF 合法）；回复时回到原始发件人
    out['From'] = formataddr((FROM_NAME, USER))
    out['To'] = FORWARD_TO
    if from_addr:
        out['Reply-To'] = orig_from
    out['Date'] = formatdate(localtime=True)
    out['Message-ID'] = make_msgid(domain='xiaoyulaile.icu')
    out['X-Mail-Sync'] = f'imap-uid:{uid}'

    ctx = ssl.create_default_context()
    with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, context=ctx, timeout=30) as s:
        s.login(USER, PASS)
        s.sendmail(USER, [FORWARD_TO], out.as_string())
    return subject


def poll_once(st):
    seen = set(st.get('seen', []))
    sent = 0
    ctx = ssl.create_default_context()
    imap = imaplib.IMAP4_SSL(IMAP_HOST, IMAP_PORT, ssl_context=ctx)
    try:
        imap.login(USER, PASS)
        imap.select('INBOX')

        since = (datetime.now() - timedelta(days=MAX_AGE_DAYS)).strftime('%d-%b-%Y')
        typ, data = imap.uid('SEARCH', None, f'(SINCE {since})')
        if typ != 'OK':
            log(f'  SEARCH 失败: {typ}')
            return 0

        uids = (data[0] or b'').split()
        if not uids:
            return 0

        # 只处理没转发过的
        todo = [u.decode() for u in uids if u.decode() not in seen]
        if not todo:
            return 0
        log(f'  发现 {len(todo)} 封新邮件待转发')

        for uid in todo[:30]:  # 单轮上限，避免一次塞爆
            typ, d = imap.uid('FETCH', uid, '(RFC822)')
            if typ != 'OK' or not d or not d[0]:
                continue
            raw = d[0][1]
            try:
                subj = forward_one(uid, raw)
                seen.add(uid)
                sent += 1
                log(f'  ✅ 已转发 uid={uid}  {subj[:50]}')
            except Exception as e:
                log(f'  ❌ 转发失败 uid={uid}: {type(e).__name__}: {e}')

        # 只保留最近 5000 个 UID，防状态文件无限增长
        st['seen'] = list(seen)[-5000:]
    finally:
        try:
            imap.logout()
        except Exception:
            pass
    return sent


def main():
    if not PASS:
        log('❌ 没有 MAIL_PASS（客户端专用密码），无法同步。退出。')
        sys.exit(1)

    log(f'  邮件同步启动：{USER} → {FORWARD_TO}')
    log(f'  IMAP {IMAP_HOST}:{IMAP_PORT}  SMTP {SMTP_HOST}:{SMTP_PORT}  间隔 {INTERVAL}s')

    once = '--once' in sys.argv
    while True:
        st = load_state()
        try:
            n = poll_once(st)
            save_state(st)
            if n:
                log(f'  本轮转发 {n} 封')
        except Exception as e:
            log(f'  ❌ 本轮异常: {type(e).__name__}: {e}')
        if once:
            break
        time.sleep(INTERVAL)


if __name__ == '__main__':
    main()
