# -*- coding: utf-8 -*-
"""Generate Chinese voiceover MP3 via Microsoft Edge TTS (neural voices).

Runs on the production server (which has outbound internet; the local
Windows box does not).
"""
import asyncio
import os
import glob
import sys

import edge_tts

NARR_DIR = '/tmp/tts/narration'
OUT_DIR = '/tmp/tts/audio'

# 云扬：专业新闻播报男声，适合融资路演
VOICE = 'zh-CN-YunyangNeural'
RATE = '+0%'
VOLUME = '+0%'


async def gen_one(text, out_path):
    comm = edge_tts.Communicate(text, VOICE, rate=RATE, volume=VOLUME)
    await comm.save(out_path)


async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    files = sorted(glob.glob(os.path.join(NARR_DIR, '*.txt')))
    if not files:
        print('no narration files')
        sys.exit(1)

    print('voice:', VOICE)
    total = 0
    for f in files:
        base = os.path.splitext(os.path.basename(f))[0]
        with open(f, encoding='utf-8') as fh:
            text = fh.read().strip()
        if not text:
            print('  SKIP', base)
            continue
        out = os.path.join(OUT_DIR, base + '.mp3')
        try:
            await gen_one(text, out)
            size = os.path.getsize(out)
            total += size
            print('  OK   %s  %4d chars  %7d bytes' % (base, len(text), size))
        except Exception as e:
            print('  FAIL %s  %s' % (base, e))

    print('total %.1f KB' % (total / 1024.0))


if __name__ == '__main__':
    asyncio.run(main())
