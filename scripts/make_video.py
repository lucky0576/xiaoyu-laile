# -*- coding: utf-8 -*-
"""
合成《小鱼来了 · 融资路演视频》MP4

做什么：
  13 张 1920x1080 画面 + 缓慢推镜（Ken Burns）+ 交叉溶解转场 → H.264 MP4

为什么没有配音：
  本机 SAPI 与 WinRT 两套语音栈都不可用（OneCore 引擎报 Internal Speech Error），
  所以输出「静音成片」。旁白脚本见 docs/小鱼来了-路演视频脚本.md，
  时长已按旁白字数对齐，导入剪映后加 AI 配音即可严丝合缝。

输出：docs/小鱼来了-路演视频.mp4
"""
import os
import subprocess
import sys

ROOT = os.getcwd()
FRAMES = os.path.join(ROOT, 'data-video', 'frames')
FFMPEG = os.path.join(ROOT, 'data-tools', 'ffmpeg', 'ffmpeg.exe')
OUT = os.path.join(ROOT, 'docs', '小鱼来了-路演视频.mp4')

FPS = 30
XFADE = 0.8  # 转场时长（秒）

# 每页时长（秒）：内容多的页给多一点
DUR = [5.0, 7.0, 7.5, 7.0, 7.5, 7.5, 6.5, 7.0, 6.0, 5.5, 7.0, 6.0, 4.0]

assert os.path.exists(FFMPEG), 'ffmpeg 不存在: ' + FFMPEG
frames = sorted(f for f in os.listdir(FRAMES) if f.endswith('.png'))
assert len(frames) == 13, '帧数应为 13，实际 %d' % len(frames)
assert len(DUR) == 13

total = sum(DUR) - XFADE * (len(DUR) - 1)
print('  片段 %d 个，总时长 %.1f 秒' % (len(DUR), total))

# ---------- 构造 ffmpeg 命令 ----------
cmd = [FFMPEG, '-y', '-hide_banner', '-loglevel', 'error']

for i, f in enumerate(frames):
    cmd += ['-loop', '1', '-t', str(DUR[i] + XFADE + 0.5), '-i', os.path.join(FRAMES, f)]

# 每路：放大后 zoompan 缓推，避免放大时糊
parts = []
for i in range(len(frames)):
    parts.append(
        '[%d:v]scale=2560:1440,'
        "zoompan=z='min(zoom+0.00035,1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        ':d=1:s=1920x1080:fps=%d,'
        'setsar=1,format=yuv420p[v%d]' % (i, FPS, i)
    )

# 链式 xfade
cur = 'v0'
offset = 0.0
for i in range(1, len(frames)):
    offset += DUR[i - 1] - XFADE
    nxt = 'x%d' % i
    parts.append(
        '[%s][v%d]xfade=transition=fade:duration=%s:offset=%s[%s]'
        % (cur, i, XFADE, round(offset, 3), nxt)
    )
    cur = nxt

# 首尾淡入淡出
parts.append(
    '[%s]fade=t=in:st=0:d=0.8,fade=t=out:st=%s:d=0.8[out]'
    % (cur, round(total - 0.8, 3))
)

cmd += [
    '-filter_complex', ';'.join(parts),
    '-map', '[out]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-r', str(FPS),
    '-t', str(round(total, 3)),
    OUT,
]

print('  开始合成…')
r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
if r.returncode != 0:
    print('  ffmpeg 失败:')
    print(r.stderr[-4000:] if r.stderr else '(no stderr)')
    sys.exit(1)

if r.stderr.strip():
    print('  ffmpeg 提示:', r.stderr.strip()[:800])

size = os.path.getsize(OUT)
print('  完成: %s  (%.1f MB)' % (OUT, size / 1024 / 1024))
