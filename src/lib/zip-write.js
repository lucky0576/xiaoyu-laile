/**
 * 最小 ZIP 打包器（store 模式，不压缩）
 *
 * 为什么自己写：项目是零依赖路线，`src/lib/zip.js` 只有「解 zip」，没有「打 zip」。
 * 批量下载短视频需要把多个 mp4 打成一个压缩包，视频本身已是压缩格式，
 * 再 deflate 收益极低，所以用 store（直接存）就够，代码也简单、可验证。
 *
 * 支持：中文文件名（按 UTF-8 + 通用标志位 bit 11 标记）。
 * 不支持：zip64（单文件或总量 > 4GB）、加密、目录压缩（只按条目写文件）。
 */

import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();

/** CRC32（ZIP 每个条目都要） */
export function crc32(buf) {
  let c = 0 ^ -1;
  for (let i = 0; i < buf.length; i += 1) c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xff];
  return (c ^ -1) >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() / 2) & 0x1f);
  const day = (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}

function escapeName(name) {
  // 去掉路径分隔符，避免 ../ 之类的穿越；同名自动去重交给调用方
  return String(name || 'file').replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 180);
}

/**
 * @param {{name: string, data: Buffer, date?: Date}[]} entries
 * @returns {Buffer} 完整 zip
 */
export function createZip(entries = []) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const raw of entries) {
    const name = escapeName(raw.name);
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.isBuffer(raw.data) ? raw.data : Buffer.from(raw.data || '');
    const crc = crc32(data);
    const { time, day } = dosDateTime(raw.date || new Date());

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);   // signature
    local.writeUInt16LE(20, 4);           // version needed
    local.writeUInt16LE(0x0800, 6);       // flag: UTF-8 文件名
    local.writeUInt16LE(0, 8);            // method: store
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); // compressed size
    local.writeUInt32LE(data.length, 22); // uncompressed size
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);           // extra length
    nameBuf.copy(local, 30);

    locals.push(local, data);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);         // version made by
    central.writeUInt16LE(20, 6);         // version needed
    central.writeUInt16LE(0x0800, 8);     // flag
    central.writeUInt16LE(0, 10);         // method
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);         // extra
    central.writeUInt16LE(0, 32);         // comment
    central.writeUInt16LE(0, 34);         // disk
    central.writeUInt16LE(0, 36);         // internal attrs
    central.writeUInt32LE(0, 38);         // external attrs
    central.writeUInt32LE(offset, 42);    // local header offset
    nameBuf.copy(central, 46);

    centrals.push(central);
    offset += local.length + data.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, end]);
}

/** 给同名文件自动加序号：a.mp4 → a(1).mp4 */
export function uniqueNames(names = []) {
  const seen = new Map();
  return names.map((n) => {
    const key = String(n).toLowerCase();
    const count = seen.get(key) || 0;
    seen.set(key, count + 1);
    if (count === 0) return n;
    const dot = String(n).lastIndexOf('.');
    return dot > 0 ? `${n.slice(0, dot)}(${count})${n.slice(dot)}` : `${n}(${count})`;
  });
}

/** 估算 zip 体积（store 模式下 = 原始大小 + 每条约 100 字节头） */
export function estimateZipSize(sizes = []) {
  return sizes.reduce((n, s) => n + s + 120, 0) + 22;
}

/** 只用于测试/调试：把 deflate 也留个口子（默认不用） */
export function deflateStore(data) {
  return zlib.deflateRawSync(data);
}

export default { createZip, crc32, uniqueNames, estimateZipSize };
