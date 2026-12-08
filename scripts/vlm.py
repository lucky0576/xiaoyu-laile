#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
vlm.py — 让文本模型也能「看图」

背景
----
当前会话跑的是 DeepSeek-V4.1-Flash，纯文本模型，读不了图片。
但 aiping 网关下有可用的视觉模型：

    Qwen3-VL-30B-A3B-Instruct     ← 实测可用
    GLM-4.5V / GLM-4.6V           （网关列表里有，未逐个验证）

这个脚本把图片发给视觉模型，把识别结果打回 stdout，
于是文本模型也能通过 shell 间接「看到」图片。

用法
----
    python vlm.py <图片路径> [提问]
    python vlm.py a.jpg                      # 默认问：描述这张图
    python vlm.py a.jpg "图里的人是正面还是侧面？头顶有没有被切？"
    python vlm.py a.jpg "..." --model GLM-4.5V
    python vlm.py a.jpg "..." --max 800

依赖
----
    只用标准库（urllib），不装任何包。
    API key 从 ~/.dsh/.credentials.yaml 的 AIPING_API_KEY 读。

注意
----
    · 图片会以 base64 内联发送，单张建议控制在 1MB 以内
    · 支持的扩展名：jpg / jpeg / png / webp / gif
    · 失败时退出码 1，错误信息打到 stderr
"""

import argparse
import base64
import json
import mimetypes
import os
import re
import ssl
import sys
import urllib.error
import urllib.request

BASE = "https://aiping.cn/api/v1"
DEFAULT_MODEL = "Qwen3-VL-30B-A3B-Instruct"
CRED = os.path.expanduser("~/.dsh/.credentials.yaml")


def read_key():
    if not os.path.exists(CRED):
        sys.exit(f"找不到凭据文件：{CRED}")
    txt = open(CRED, encoding="utf-8").read()
    m = re.search(r"AIPING_API_KEY:\s*(\S+)", txt)
    if not m:
        sys.exit("凭据文件里没有 AIPING_API_KEY")
    return m.group(1).strip()


def data_url(path):
    ext = os.path.splitext(path)[1].lower()
    mime = mimetypes.guess_type(path)[0] or "image/jpeg"
    if ext == ".webp":
        mime = "image/webp"
    raw = open(path, "rb").read()
    if len(raw) > 8 * 1024 * 1024:
        sys.exit(f"图片太大（{len(raw)//1024//1024} MB），请先压缩到 8MB 以内")
    return f"data:{mime};base64,{base64.b64encode(raw).decode()}", len(raw)


def ask(key, model, img_url, prompt, max_tokens):
    body = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": img_url}},
                ],
            }
        ],
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }
    ctx = ssl.create_default_context()
    req = urllib.request.Request(
        BASE + "/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=180, context=ctx) as r:
        d = json.loads(r.read().decode())
    return d["choices"][0]["message"]["content"]


def main():
    ap = argparse.ArgumentParser(description="用视觉模型识别图片")
    ap.add_argument("image", help="图片路径")
    ap.add_argument("prompt", nargs="?", default="详细描述这张图的内容。如果有中文文字，请完整抄出来；如果画的是人或者界面，说明构图、颜色和主要元素。")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--max", type=int, default=700, dest="max_tokens")
    ap.add_argument("--list", action="store_true", help="列出网关里的视觉模型")
    a = ap.parse_args()

    key = read_key()

    if a.list:
        ctx = ssl.create_default_context()
        req = urllib.request.Request(BASE + "/models", headers={"Authorization": f"Bearer {key}"})
        with urllib.request.urlopen(req, timeout=30, context=ctx) as r:
            ids = [x.get("id") for x in (json.loads(r.read().decode()).get("data") or [])]
        for i in ids:
            if re.search(r"VL|Vision", str(i)):
                print(i)
        return

    if not os.path.exists(a.image):
        sys.exit(f"图片不存在：{a.image}")

    url, size = data_url(a.image)
    try:
        out = ask(key, a.model, url, a.prompt, a.max_tokens)
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code}：{e.read(300).decode('utf-8', 'ignore')}")
    except Exception as e:
        sys.exit(f"{type(e).__name__}：{e}")

    print(out)


if __name__ == "__main__":
    main()
