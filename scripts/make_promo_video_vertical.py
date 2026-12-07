# -*- coding: utf-8 -*-
"""
合成《小鱼来了 · 品牌宣传片》竖版 MP4（1080×1920）

与横版（scripts/make_promo_video.py）共用同一套旁白，
只是画面换成 data-promo/frames-v 里按 9:16 重排的 13 帧。

输出：docs/小鱼来了-宣传片-竖版.mp4
"""
import glob
import os
import re
import subprocess
import sys

ROOT = os.getcwd()
FRAMES = os.path.join(ROOT, 'data-promo', 'frames-v')
AUDIO = os.path.join(ROOT, 'data-promo', 'audio')
SEGS = os.path.join(ROOT, 'data-promo', 'segs-v')
FFMPEG = os.path.join(ROOT, 'data-tools', 'ffmpeg', 'ffmpeg.exe')
OUT = os.path.join(ROOT, 'docs', '小鱼来了-宣传片-竖版.mp4')

FPS = 30
PAD = 0.9
FADE = 1.0
AFADE = 0.12
ZOOM = 0.00025
VW, VH = 1080, 1920


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        print('  ffmpeg 失败:')
        print((r.stderr or '')[-3000:])
        sys.exit(1)


def audio_duration(path):
    out = subprocess.run([FFMPEG, '-hide_banner', '-i', path],
                         capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
    m = re.search(r'Duration:\s*(\d+):(\d+):(\d+\.\d+)', out)
    if not m:
        raise RuntimeError('无法解析时长: ' + path)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def main():
    assert os.path.exists(FFMPEG), 'ffmpeg 不存在: ' + FFMPEG
    frames = sorted(glob.glob(os.path.join(FRAMES, 'p*.png')))
    audios = sorted(glob.glob(os.path.join(AUDIO, '*.mp3')))
    assert len(frames) == 13, f'帧数应为 13，实际 {len(frames)}'
    assert len(audios) == 13, f'音频数应为 13，实际 {len(audios)}'

    os.makedirs(SEGS, exist_ok=True)
    for f in glob.glob(os.path.join(SEGS, '*.mp4')):
        os.remove(f)

    total = 0.0
    segs = []
    print('  逐段编码（竖版 1080x1920）…')
    for i, (img, aud) in enumerate(zip(frames, audios)):
        ad = audio_duration(aud)
        dur = ad + PAD
        total += dur
        seg = os.path.join(SEGS, 's%02d.mp4' % (i + 1))

        # 先放大到 1.5 倍再让 zoompan 缩回目标尺寸，避免放大时发虚
        vf = (
            'scale=%d:%d,' % (VW * 3 // 2, VH * 3 // 2) +
            "zoompan=z='min(zoom+%.5f,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            ':d=1:s=%dx%d:fps=%d,' % (ZOOM, VW, VH, FPS) +
            'setsar=1,format=yuv420p'
        )
        if i == 0:
            vf += ',fade=t=in:st=0:d=%.2f' % FADE
        if i == len(frames) - 1:
            vf += ',fade=t=out:st=%.2f:d=%.2f' % (max(0.0, dur - FADE), FADE)

        af = ('apad,atrim=0:%.3f,asetpts=N/SR/TB,'
              'afade=t=in:st=0:d=%.2f,afade=t=out:st=%.3f:d=%.2f'
              % (dur, AFADE, max(0.0, dur - AFADE - 0.05), AFADE))

        run([FFMPEG, '-y', '-hide_banner', '-loglevel', 'error',
             '-loop', '1', '-t', '%.3f' % dur, '-i', img, '-i', aud,
             '-filter_complex', '[0:v]%s[v];[1:a]%s[a]' % (vf, af),
             '-map', '[v]', '-map', '[a]',
             '-c:v', 'libx264', '-preset', 'medium', '-crf', '21',
             '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
             '-r', str(FPS), '-t', '%.3f' % dur,
             '-movflags', '+faststart', seg])
        segs.append(seg)
        print('    s%02d  %5.2fs (音频 %.2fs)' % (i + 1, dur, ad))

    listfile = os.path.join(SEGS, 'list.txt')
    with open(listfile, 'w', encoding='utf-8', newline='\n') as fh:
        for s in segs:
            fh.write("file '%s'\n" % s.replace('\\', '/'))

    print('  拼接…')
    run([FFMPEG, '-y', '-hide_banner', '-loglevel', 'error',
         '-f', 'concat', '-safe', '0', '-i', listfile,
         '-c', 'copy', '-movflags', '+faststart', OUT])

    size = os.path.getsize(OUT)
    m, s = divmod(total, 60)
    print('  完成: %s  (%.1f MB, %d:%04.1f)' % (OUT, size / 1024 / 1024, int(m), s))


if __name__ == '__main__':
    main()
