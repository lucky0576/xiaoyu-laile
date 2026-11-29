# -*- coding: utf-8 -*-
"""
合成《小鱼来了 · 融资路演视频》MP4（带配音）

流程：
  1. 每页画面 + 对应旁白音频 → 单独编码成一个片段
     片段时长 = 音频时长 + 0.7 秒留白（念完不至于立刻被切走）
  2. 片段用 concat 无损拼接（硬切，保证音画严格同步）
  3. 首片淡入、末片淡出；每段音频端点做 0.12 秒淡入淡出，消除爆音

为什么硬切不用交叉溶解：
  有配音时做画面溶解会让两段人声重叠，听起来像结巴。
  硬切是口播视频的标准做法，靠画面本身的缓推保持不呆板。

配音：Microsoft Edge TTS 神经网络语音 zh-CN-YunyangNeural（云扬，专业播报男声）
      在服务器上生成（本机没有外网），见 scripts/tts_edge.py

输出：docs/小鱼来了-路演视频.mp4
"""
import os
import re
import subprocess
import sys
import glob

ROOT = os.getcwd()
FRAMES = os.path.join(ROOT, 'data-video', 'frames')
AUDIO = os.path.join(ROOT, 'data-video', 'audio')
SEGS = os.path.join(ROOT, 'data-video', 'segs')
FFMPEG = os.path.join(ROOT, 'data-tools', 'ffmpeg', 'ffmpeg.exe')
OUT = os.path.join(ROOT, 'docs', '小鱼来了-路演视频.mp4')

FPS = 30
PAD = 0.7       # 每段音频后的留白
FADE = 0.9      # 首尾画面淡入淡出
AFADE = 0.12    # 音频端点淡入淡出


def run(cmd, quiet=True):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        print('  ffmpeg 失败:')
        print((r.stderr or '')[-3000:])
        sys.exit(1)
    return r.stderr or ''


def audio_duration(path):
    """用 ffmpeg -i 解析时长（没有 ffprobe 时最省事的办法）"""
    out = subprocess.run(
        [FFMPEG, '-hide_banner', '-i', path],
        capture_output=True, text=True, encoding='utf-8', errors='replace',
    ).stderr
    m = re.search(r'Duration:\s*(\d+):(\d+):(\d+\.\d+)', out)
    if not m:
        raise RuntimeError('无法解析时长: ' + path)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def main():
    assert os.path.exists(FFMPEG), 'ffmpeg 不存在: ' + FFMPEG
    frames = sorted(glob.glob(os.path.join(FRAMES, 'f*.png')))
    audios = sorted(glob.glob(os.path.join(AUDIO, '*.mp3')))
    assert len(frames) == 13, '帧数应为 13，实际 %d' % len(frames)
    assert len(audios) == 13, '音频数应为 13，实际 %d' % len(audios)

    os.makedirs(SEGS, exist_ok=True)
    for f in glob.glob(os.path.join(SEGS, '*.mp4')):
        os.remove(f)

    total = 0.0
    seg_files = []
    print('  逐段编码…')
    for i, (img, aud) in enumerate(zip(frames, audios)):
        ad = audio_duration(aud)
        dur = ad + PAD
        total += dur
        seg = os.path.join(SEGS, 's%02d.mp4' % (i + 1))

        vf = (
            'scale=2560:1440,'
            "zoompan=z='min(zoom+0.00035,1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            ':d=1:s=1920x1080:fps=%d,'
            'setsar=1,format=yuv420p' % FPS
        )
        if i == 0:
            vf += ',fade=t=in:st=0:d=%.2f' % FADE
        if i == len(frames) - 1:
            vf += ',fade=t=out:st=%.2f:d=%.2f' % (max(0.0, dur - FADE), FADE)

        # 音频：补静音到目标时长 + 端点微淡入淡出
        af = (
            'apad,atrim=0:%.3f,asetpts=N/SR/TB,'
            'afade=t=in:st=0:d=%.2f,afade=t=out:st=%.3f:d=%.2f'
            % (dur, AFADE, max(0.0, dur - AFADE - 0.05), AFADE)
        )

        run([
            FFMPEG, '-y', '-hide_banner', '-loglevel', 'error',
            '-loop', '1', '-t', '%.3f' % dur, '-i', img,
            '-i', aud,
            '-filter_complex', '[0:v]%s[v];[1:a]%s[a]' % (vf, af),
            '-map', '[v]', '-map', '[a]',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
            '-r', str(FPS), '-t', '%.3f' % dur,
            '-movflags', '+faststart',
            seg,
        ])
        seg_files.append(seg)
        print('    s%02d  %5.2fs (音频 %.2fs)' % (i + 1, dur, ad))

    # concat
    listfile = os.path.join(SEGS, 'list.txt')
    with open(listfile, 'w', encoding='utf-8', newline='\n') as fh:
        for s in seg_files:
            fh.write("file '%s'\n" % s.replace('\\', '/'))

    print('  拼接…')
    run([
        FFMPEG, '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'concat', '-safe', '0', '-i', listfile,
        '-c', 'copy', '-movflags', '+faststart',
        OUT,
    ])

    size = os.path.getsize(OUT)
    m, s = divmod(total, 60)
    print('  完成: %s  (%.1f MB, %d:%04.1f)' % (OUT, size / 1024 / 1024, int(m), s))


if __name__ == '__main__':
    main()
