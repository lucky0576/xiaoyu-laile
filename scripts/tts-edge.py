#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
小鱼来了 · 电视台主持人级神经语音（Microsoft Edge TTS）

用途：短视频旁白。云扬（zh-CN-YunyangNeural）为新闻播音男声，
晓晓（zh-CN-XiaoxiaoNeural）为新闻/通用女声，比本地 Kokoro 小模型自然。

用法：
    python3 scripts/tts-edge.py --text-file /tmp/a.txt \
        --voice zh-CN-YunyangNeural --rate=-4% --out /tmp/a.mp3

输出（stdout 最后一行 JSON）：
    {"ok": true, "voice": "zh-CN-YunyangNeural", "bytes": 74016}

失败时输出 {"ok": false, "error": "..."} 并以非 0 退出，由 Node 侧回退到其它通道。
"""
import argparse
import asyncio
import json
import os
import sys


async def run(args):
    import edge_tts  # 延迟导入，缺包时给出清晰错误

    text = open(args.text_file, encoding="utf-8").read().strip()
    if not text:
        raise ValueError("empty text")
    comm = edge_tts.Communicate(text, args.voice, rate=args.rate, pitch=args.pitch)
    await comm.save(args.out)
    if not os.path.exists(args.out) or os.path.getsize(args.out) < 1000:
        raise RuntimeError("empty audio output")
    print(json.dumps({
        "ok": True,
        "voice": args.voice,
        "bytes": os.path.getsize(args.out),
        "rate": args.rate,
    }, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text-file", required=True)
    ap.add_argument("--voice", default="zh-CN-YunyangNeural")
    ap.add_argument("--rate", default="-4%")
    ap.add_argument("--pitch", default="+0Hz")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    try:
        asyncio.run(run(args))
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(e)[:200]}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
