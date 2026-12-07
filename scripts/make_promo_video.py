# -*- coding: utf-8 -*-
"""
合成《小鱼来了 · 品牌宣传片》MP4（带配音）

与路演视频（scripts/make_video.py）的差别：
  · 目录：data-promo/{frames,audio,segs}，帧名 p01..p13
  · 输出：docs/小鱼来了-宣传片.mp4
  · Ken Burns 更慢（宣传片节奏更稳，缓推幅度 1.0 → 1.05）
  · 段间留白更长（0.9s，留出呼吸感）

流程与路演视频一致：逐段编码（画面 + 配音）→ 硬切拼接 → 响度标准化另做一步。
"""
import glob
import os
import re
import subprocess
import sys

ROOT = os.getcwd()
FRAMES = os.path.join(ROOT, 'data-promo', 'frames')
AUDIO = os.path.join(ROOT, 'data-promo', 'audio')
SEGS = os.path.join(ROOT, 'data-promo', 'segs')
FFMPEG = os.path.join(ROOT, 'data-tools', 'ffmpeg', 'ffmpeg.exe')
OUT = os.path.join(ROOT, 'docs', '小鱼来了-宣传片.mp4')

FPS = 30
PAD = 0.9        # 每段音频后的留白（宣传片比路演多 0.2s）
FADE = 1.0       # 首尾画面淡入淡出
AFADE = 0.12
ZOOM = 0.00025   # 比路演的 0.00035 更慢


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
    print('  逐段编码…')
    for i, (img, aud) in enumerate(zip(frames, audios)):
        ad = audio_duration(aud)
        dur = ad + PAD
        total += dur
        seg = os.path.join(SEGS, 's%02d.mp4' % (i + 1))

        vf = (
            'scale=2560:1440,'
            "zoompan=z='min(zoom+%.5f,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            ':d=1:s=1920x1080:fps=%d,' % (ZOOM, FPS) +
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
             '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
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
