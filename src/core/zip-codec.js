"use strict";

const zlib = require("node:zlib");

// Standard IEEE 802.3 CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function sanitizeZipEntryName(rawName) {
  const name = String(rawName || "").replace(/\\/g, "/");
  if (!name || name.includes("\0") || name.startsWith("/") || /^[a-zA-Z]:/.test(name)) {
    throw new Error(`Tên entry ZIP không an toàn: ${rawName}`);
  }
  const segments = name.split("/");
  for (const seg of segments) {
    if (seg === "..") {
      throw new Error(`Phát hiện path traversal trong ZIP: ${rawName}`);
    }
  }
  return segments.filter((s) => s !== "" && s !== ".").join("/");
}

function toDosTimeDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const year = Math.max(1980, d.getFullYear()) - 1980;
  const dosDate = ((year & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Create a standard PKZIP 2.0 archive buffer (pure Node.js + zlib).
 * @param {Array<{name: string, data: Buffer|string, compress?: boolean, mtime?: Date}>} entries
 * @returns {Buffer}
 */
function createZipBuffer(entries = []) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const item of entries) {
    const safeName = sanitizeZipEntryName(item.name);
    if (!safeName) continue;
    const nameBuf = Buffer.from(safeName, "utf8");
    const rawData = Buffer.isBuffer(item.data) ? item.data : Buffer.from(String(item.data ?? ""), "utf8");
    const crc = crc32(rawData);
    const shouldCompress = item.compress !== false && rawData.length > 64;
    let method = 0;
    let body = rawData;
    if (shouldCompress) {
      const deflated = zlib.deflateRawSync(rawData, { level: 6 });
      if (deflated.length < rawData.length) {
        method = 8;
        body = deflated;
      }
    }
    const { dosTime, dosDate } = toDosTimeDate(item.mtime || new Date());
    const flags = 0x0800; // UTF-8 filename

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(body.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, body);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(flags, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(body.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + body.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(centralParts.length / 2, 8);
  eocd.writeUInt16LE(centralParts.length / 2, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

/**
 * Extract entries from a PKZIP buffer with path-traversal and zip-bomb checks.
 * @param {Buffer} buffer
 * @param {{maxEntries?: number, maxTotalSize?: number}} [options]
 * @returns {Array<{name: string, data: Buffer}>}
 */
function extractZipBuffer(buffer, { maxEntries = 5000, maxTotalSize = 250 * 1024 * 1024 } = {}) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 22) throw new Error("File ZIP không hợp lệ (quá ngắn)");

  // Locate End of Central Directory (search backwards up to 65KB + 22)
  const minPos = Math.max(0, buf.length - 65557);
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= minPos; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error("File ZIP không hợp lệ (thiếu EOCD)");

  const totalEntries = buf.readUInt16LE(eocdPos + 10);
  const centralSize = buf.readUInt32LE(eocdPos + 12);
  const centralOffset = buf.readUInt32LE(eocdPos + 16);

  if (totalEntries > maxEntries) {
    throw new Error(`File ZIP vượt quá số file cho phép (${maxEntries})`);
  }
  if (centralOffset + centralSize > eocdPos) {
    throw new Error("Cấu trúc Central Directory của ZIP bị hỏng");
  }

  const results = [];
  let cursor = centralOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Header Central Directory của ZIP không hợp lệ");
    }
    const method = buf.readUInt16LE(cursor + 10);
    const expectedCrc = buf.readUInt32LE(cursor + 16);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);

    const rawName = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;

    // Skip directory entries
    if (rawName.endsWith("/")) {
      sanitizeZipEntryName(rawName.slice(0, -1));
      continue;
    }

    const safeName = sanitizeZipEntryName(rawName);
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > maxTotalSize) {
      throw new Error("File ZIP vượt quá kích thước giải nén an toàn");
    }

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Local header không hợp lệ cho "${safeName}"`);
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) {
      throw new Error(`Dữ liệu bị cắt cụt cho "${safeName}"`);
    }
    const compressed = buf.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) {
      data = Buffer.from(compressed);
    } else if (method === 8) {
      data = zlib.inflateRawSync(compressed, { maxOutputLength: Math.min(maxTotalSize, Math.max(uncompressedSize * 2, 1024 * 1024)) });
    } else {
      throw new Error(`Phương thức nén ZIP không hỗ trợ (${method}) cho "${safeName}"`);
    }

    if (crc32(data) !== expectedCrc) {
      throw new Error(`CRC32 không khớp cho "${safeName}"`);
    }
    results.push({ name: safeName, data });
  }

  return results;
}

module.exports = {
  crc32,
  sanitizeZipEntryName,
  createZipBuffer,
  extractZipBuffer
};
