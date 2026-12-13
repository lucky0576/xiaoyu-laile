# -*- coding: utf-8 -*-
"""
Kokoro 中文神经语音（本地 ONNX 模型）— 给短视频配旁白

为什么自己写推理，不用 kokoro_onnx 的 Kokoro 类：
    实测模型 onnx-community/Kokoro-82M-v1.1-zh-ONNX(quantized) 的输入签名是
        input_ids [1, N] int64
        style     [1, 256] float32
        speed     [1] float32
    而 kokoro-onnx 0.6.1 的 _style_for() 返回的是 (256,) 一维向量、speed 也是标量，
    直接传进去报：
        Invalid rank for input: style Got: 1 Expected: 2
    所以这里不用它的会话层，只借用它两样东西：
        · config.json 里的 114 符号词表（misaki 的中文音素全部能被它覆盖，实测 0 缺失）
        · Tokenizer 的 espeak 音素化（仅在 misaki 缺失时兜底）
    G2P 优先用 misaki（Kokoro 中文训练用的就是它，输出带 ↗↘→ 声调），
    espeak 的普通话音素质量差一截，只作兜底。

为什么用子进程：
    onnxruntime + 55MB 音色 + 121MB 模型常驻 Node 进程太重，
    每次调用加载约 2 秒、合成几秒，用完立刻释放内存。

用法：
    python3 scripts/tts-kokoro.py --text-file /tmp/a.txt --gender female --out /tmp/a.wav
    python3 scripts/tts-kokoro.py --text "文本" --voice zm_009 --out /tmp/a.wav

输出（stdout 最后一行 JSON）：
    {"ok":true,"duration":3.5,"voice":"zf_001","sample_rate":24000}
"""

import argparse
import hashlib
import json
import os
import sys
import time

import numpy as np

MODEL_DIR = os.environ.get("KOKORO_DIR", "/opt/xiaoyu-laile/models/kokoro")
MODEL = os.path.join(MODEL_DIR, "kokoro-v1.1-zh.onnx")
VOICES = os.path.join(MODEL_DIR, "voices-v1.1-zh.bin")
SAMPLE_RATE = 24000

# 实测挑出来的音色：男声 110Hz 左右，女声 220~260Hz
MALE = ["zm_009", "zm_010", "zm_025", "zm_029"]
FEMALE = ["zf_001", "zf_002", "zf_003", "zf_017"]

# 单批音素上限（style 表只有 510 行，留点余量）
MAX_PHONEMES = 400


def pick(gender, seed=""):
    """按性别 + 内容种子轮换音色（同一内容固定，不同内容有变化）"""
    g = (gender or "female").lower()
    pool = MALE if g == "male" else FEMALE
    h = hashlib.md5(str(seed or "xyl").encode("utf-8")).digest()
    return pool[h[0] % len(pool)]


def load_vocab():
    import kokoro_onnx
    p = os.path.join(os.path.dirname(kokoro_onnx.__file__), "config.json")
    with open(p, encoding="utf-8") as f:
        return json.load(f)["vocab"]


def g2p(text):
    """优先 misaki（Kokoro 中文官方 G2P），失败退回 espeak"""
    try:
        from misaki import zh as misaki_zh
        g = misaki_zh.ZHG2P()
        phonemes, _ = g(text)
        if phonemes and phonemes.strip():
            return phonemes, "misaki"
    except Exception:
        pass
    try:
        from kokoro_onnx.tokenizer import Tokenizer
        t = Tokenizer()
        return t.phonemize(text, "cmn"), "espeak"
    except Exception:
        return "", "none"


def split_phonemes(ph, limit=MAX_PHONEMES):
    """按标点粗切，避免单批超过 style 表长度"""
    out, cur = [], ""
    for ch in ph:
        cur += ch
        if ch in "。，、；：！？,.!?;:" and len(cur) >= limit * 0.6:
            out.append(cur)
            cur = ""
        elif len(cur) >= limit:
            out.append(cur)
            cur = ""
    if cur.strip():
        out.append(cur)
    return out or [ph]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", default="")
    ap.add_argument("--text-file", default="")
    ap.add_argument("--voice", default="")
    ap.add_argument("--gender", default="female")
    ap.add_argument("--seed", default="")
    ap.add_argument("--speed", type=float, default=0.95)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    text = args.text
    if args.text_file:
        try:
            with open(args.text_file, encoding="utf-8") as f:
                text = f.read()
        except Exception as e:
            print(json.dumps({"ok": False, "error": f"read text: {e}"}, ensure_ascii=False))
            return 1
    text = " ".join(str(text or "").split())
    if not text:
        print(json.dumps({"ok": False, "error": "empty text"}, ensure_ascii=False))
        return 1
    if not (os.path.exists(MODEL) and os.path.exists(VOICES)):
        print(json.dumps({"ok": False, "error": "model missing"}, ensure_ascii=False))
        return 2

    t0 = time.time()
    try:
        import onnxruntime as ort
        import soundfile as sf

        vocab = load_vocab()
        voices = np.load(VOICES)
        voice = args.voice or pick(args.gender, args.seed)
        if voice not in voices.files:
            # 点名要的音色不存在就退回该性别第一个可用的
            pool = [v for v in voices.files if v.startswith("zm" if args.gender == "male" else "zf")]
            if not pool:
                print(json.dumps({"ok": False, "error": f"voice {voice} missing"}, ensure_ascii=False))
                return 3
            voice = sorted(pool)[0]

        phonemes, g2p_engine = g2p(text)
        if not phonemes.strip():
            print(json.dumps({"ok": False, "error": "g2p produced nothing"}, ensure_ascii=False))
            return 3

        style_table = voices[voice]  # (510, 256)

        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        opts.intra_op_num_threads = 1
        sess = ort.InferenceSession(MODEL, sess_options=opts, providers=["CPUExecutionProvider"])

        chunks = split_phonemes(phonemes)
        audio_parts = []
        for ch in chunks:
            tokens = [vocab[c] for c in ch if c in vocab]
            if not tokens:
                continue
            tokens = tokens[: min(len(tokens), len(style_table))]
            style = style_table[min(len(tokens), len(style_table)) - 1].reshape(1, 256)
            feeds = {
                "input_ids": np.array([tokens], dtype=np.int64),
                "style": style.astype(np.float32),
                "speed": np.array([float(args.speed)], dtype=np.float32),
            }
            out = sess.run(None, feeds)
            audio_parts.append(np.asarray(out[0]).ravel().astype(np.float32))
            # 批间补 120ms 静音，避免句子黏在一起
            audio_parts.append(np.zeros(int(SAMPLE_RATE * 0.12), dtype=np.float32))

        if not audio_parts:
            print(json.dumps({"ok": False, "error": "no audio produced"}, ensure_ascii=False))
            return 3

        audio = np.concatenate(audio_parts)
        #
        # 音量归一化到 -1dB 左右。
        # 模型原始输出最大只有 -9.6dB（实测），直接给短视频用会明显偏小；
        # 手机外放时听不清。这里统一拉到 0.89 峰值 —— 既能听见，
        # 又留 1dB 余量，避免后面 ffmpeg 混流时削波。
        peak = float(np.max(np.abs(audio))) or 1.0
        audio = audio * (0.89 / peak)
        sf.write(args.out, audio, SAMPLE_RATE)
        duration = round(len(audio) / float(SAMPLE_RATE), 2)
        print(json.dumps({
            "ok": True,
            "duration": duration,
            "voice": voice,
            "sample_rate": SAMPLE_RATE,
            "g2p": g2p_engine,
            "chunks": len(chunks),
            "elapsed": round(time.time() - t0, 2),
        }, ensure_ascii=False))
        return 0
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}, ensure_ascii=False))
        return 3


if __name__ == "__main__":
    sys.exit(main())
