#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
从「字体子集化」的 PDF 里硬抠文字

背景：
  data-geo/tongan.pdf 是 macOS Keynote 导出的，文本层用的是自定义编码
  （'!"!#' 这种），直接取 (…) Tj 得到的是乱码。
  但 PDF 里通常带 /ToUnicode CMap，能把每个字形码映射回 Unicode。

做法：
  1. 解压所有 stream
  2. 找 /ToUnicode 引用的 CMap 流，建 code -> 字符 的映射
  3. 按内容流里的 Tj / TJ 逐个查表还原文字

局限：
  多个字体各有各的 CMap，这里按「当前字体」切换映射；切换指令
  识别不全时可能串码。够用来读懂内容，不适合当精确转录。

用法：
  python scripts/pdf-text.py data-geo/tongan.pdf
  python scripts/pdf-text.py data-geo/tongan.pdf --pages 1-10
"""
import argparse
import re
import sys
import zlib


def inflate_all(raw):
    """把所有可解压的 stream 捞出来"""
    out = []
    for m in re.finditer(rb'stream\r?\n', raw):
        start = m.end()
        end = raw.find(b'endstream', start)
        if end < 0:
            continue
        blob = raw[start:end]
        try:
            out.append(zlib.decompress(blob))
        except Exception:
            out.append(blob)
    return out


def parse_cmap(data):
    """
    解析 ToUnicode CMap。
    返回 {code_bytes: char}
    支持 bfchar（单码）和 bfrange（区间）
    """
    table = {}

    def hex2bytes(h):
        h = h.strip()
        if len(h) % 2:
            h += '0'
        return bytes.fromhex(h)

    # bfchar: <00> <0041>  → 一个码对一个字
    for block in re.findall(rb'beginbfchar(.*?)endbfchar', data, re.S):
        for src, dst in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', block):
            try:
                code = hex2bytes(src.decode())
                dstb = hex2bytes(dst.decode())
                char = dstb.decode('utf-16-be', 'ignore')
                if char:
                    table[code] = char
            except Exception:
                continue

    # bfrange: <00> <FF> <0041>  或  <00> <FF> [<0041> <0042> ...]
    for block in re.findall(rb'beginbfrange(.*?)endbfrange', data, re.S):
        for m in re.finditer(
            rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[(.*?)\])',
            block,
            re.S,
        ):
            lo, hi, dst, arr = m.groups()
            try:
                lo_b = hex2bytes(lo.decode())
                hi_b = hex2bytes(hi.decode())
                n = int.from_bytes(hi_b, 'big') - int.from_bytes(lo_b, 'big')
                if n < 0 or n > 65535:
                    continue
                width = len(lo_b)
                base = int.from_bytes(lo_b, 'big')

                if dst:
                    dst_bytes = hex2bytes(dst.decode())
                    # 目的串可能多位（连字），逐位递增简单处理
                    start_ch = dst_bytes.decode('utf-16-be', 'ignore')
                    for i in range(n + 1):
                        code = (base + i).to_bytes(width, 'big')
                        # 逐字节递增末位字符
                        if i == 0:
                            table[code] = start_ch
                        else:
                            try:
                                cp = ord(start_ch[-1]) + i
                                table[code] = start_ch[:-1] + chr(cp)
                            except Exception:
                                pass
                elif arr:
                    hexes = re.findall(rb'<([0-9A-Fa-f]+)>', arr)
                    for i, h in enumerate(hexes):
                        code = (base + i).to_bytes(width, 'big')
                        try:
                            table[code] = hex2bytes(h.decode()).decode('utf-16-be', 'ignore')
                        except Exception:
                            pass
            except Exception:
                continue

    return table


def decode_text(content, cmap):
    """把内容流里的 Tj/TJ 字符串按 cmap 还原"""
    pieces = []

    def conv(literal):
        # 处理 PDF 字符串转义
        s = re.sub(rb'\\([nrtbf()\\])', lambda m: {
            b'n': b'\n', b'r': b'\r', b't': b'\t', b'b': b'\b',
            b'f': b'\f', b'(': b'(', b')': b')', b'\\': b'\\',
        }.get(m.group(1), m.group(1)), literal)
        s = re.sub(rb'\\([0-7]{1,3})', lambda m: bytes([int(m.group(1), 8) & 0xFF]), s)

        # 按码长切：先试 2 字节，再 1 字节
        out = []
        i = 0
        while i < len(s):
            if i + 2 <= len(s) and s[i:i + 2] in cmap:
                out.append(cmap[s[i:i + 2]])
                i += 2
            elif s[i:i + 1] in cmap:
                out.append(cmap[s[i:i + 1]])
                i += 1
            else:
                i += 1
        return ''.join(out)

    # <hex> 形式的字符串
    for m in re.finditer(rb'<([0-9A-Fa-f\s]+)>', content):
        raw = re.sub(rb'\s+', b'', m.group(1))
        if len(raw) % 2:
            continue
        try:
            b = bytes.fromhex(raw.decode())
            out = []
            i = 0
            while i < len(b):
                if i + 2 <= len(b) and b[i:i + 2] in cmap:
                    out.append(cmap[b[i:i + 2]])
                    i += 2
                elif b[i:i + 1] in cmap:
                    out.append(cmap[b[i:i + 1]])
                    i += 1
                else:
                    i += 1
            if out:
                pieces.append(''.join(out))
        except Exception:
            continue

    # (…) 字面量
    for m in re.finditer(rb'\(((?:[^()\\]|\\.)*)\)\s*Tj', content):
        s = conv(m.group(1))
        if s:
            pieces.append(s)

    return ''.join(pieces)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--pages', default='', help='如 1-10')
    args = ap.parse_args()

    raw = open(args.pdf, 'rb').read()
    streams = inflate_all(raw)

    # 收集所有 CMap 并合并（多字体混用，简单起见合并成一张大表）
    merged = {}
    cmap_count = 0
    for s in streams:
        if b'beginbfchar' in s or b'beginbfrange' in s:
            t = parse_cmap(s)
            if t:
                merged.update(t)
                cmap_count += 1

    print(f'# CMap 表: {cmap_count} 份，合并 {len(merged)} 个字形映射', file=sys.stderr)
    if not merged:
        print('# 没有 ToUnicode，无法还原文字', file=sys.stderr)
        return 1

    # 内容流：含 BT/ET 的
    pages = []
    for s in streams:
        if b'BT' in s and (b'Tj' in s or b'TJ' in s):
            txt = decode_text(s, merged)
            txt = re.sub(r'[ \t]+', ' ', txt)
            txt = re.sub(r'\n{3,}', '\n\n', txt).strip()
            if len(txt) >= 8:
                pages.append(txt)

    print(f'# 识别到 {len(pages)} 个文本页', file=sys.stderr)

    lo, hi = 1, len(pages)
    if args.pages:
        a, _, b = args.pages.partition('-')
        lo = int(a or 1)
        hi = int(b or lo)

    for i, p in enumerate(pages, 1):
        if lo <= i <= hi:
            print(f'\n========== 第 {i} 页 ==========')
            print(p)

    return 0


if __name__ == '__main__':
    sys.exit(main())
