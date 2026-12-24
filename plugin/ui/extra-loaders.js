// chi3d (xnye.chi3d) - Zero-dependency offline loaders for:
// 1. Secure lazy ZIP archive reader (Stored + bounded Deflate via DecompressionStream)
// 2. MMD PMX 2.0/2.1 binary models (.pmx or .zip with textures + bone inherit/append)
// 3. Unencrypted Minecraft Bedrock / Yes Steve Model (YSM) packs (.geo.json / .json / .zip)
//    with right-handed chirality fix, per-bone BufferGeometry merging, and uv_rotation
// 4. ZIP-bundled .gltf (+ .bin/textures) and .obj (+ .mtl/textures)

import * as THREE from "./vendor/three.module.min.js";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { clamp } from "./utils.js";

const DEG2RAD = Math.PI / 180;

// Hard security caps against ZIP bombs / hostile archives
export const MAX_ZIP_ENTRIES = 512;
export const MAX_ZIP_ENTRY_BYTES = 32 * 1024 * 1024;  // 32 MiB per entry
export const MAX_ZIP_TOTAL_BYTES = 64 * 1024 * 1024;  // 64 MiB cumulative inflated
export const MAX_ZIP_COMPRESS_RATIO = 100;

const UTF8_DECODER = new TextDecoder("utf-8");
const UTF8_FATAL_DECODER = new TextDecoder("utf-8", { fatal: true });
const UTF16LE_DECODER = new TextDecoder("utf-16le");

function makeSafeDecoder(enc) {
  try {
    return new TextDecoder(enc, { fatal: true });
  } catch (_) {
    return null;
  }
}
const SJIS_DECODER = makeSafeDecoder("shift-jis");
const GBK_DECODER = makeSafeDecoder("gbk");
const WIN1252_DECODER = makeSafeDecoder("windows-1252");

// ============================================================
// 1. SECURE LAZY ZIP ARCHIVE READER (Store + Bounded Deflate)
// ============================================================

function scoreDecodedFileName(str) {
  let score = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x20 || c === 0x7f || c === 0xfffd) {
      score -= 20;
    } else if (c < 0x80) {
      score += 1;
    } else if ((c >= 0x3040 && c <= 0x30ff) || (c >= 0x4e00 && c <= 0x9fff)) {
      // Hiragana, Katakana, Common CJK Unified Ideographs
      score += 4;
    } else if (c >= 0xff61 && c <= 0xff9f) {
      // Half-width katakana (frequent false positive when GBK bytes are decoded as Shift-JIS)
      score -= 1;
    } else {
      score -= 2;
    }
  }
  return score;
}

function decodeZipFileName(bytes, utf8Flag) {
  if (utf8Flag) {
    return UTF8_DECODER.decode(bytes);
  }
  try {
    return UTF8_FATAL_DECODER.decode(bytes);
  } catch (_) {
    // Compare Shift-JIS (Japanese MMD zips) vs GBK (Chinese zips) by character plausibility
    let bestStr = null;
    let bestScore = -Infinity;
    for (const dec of [SJIS_DECODER, GBK_DECODER, WIN1252_DECODER]) {
      if (!dec) continue;
      try {
        const s = dec.decode(bytes);
        const sc = scoreDecodedFileName(s);
        if (sc > bestScore) {
          bestScore = sc;
          bestStr = s;
        }
      } catch (_) {}
    }
    return bestStr !== null ? bestStr : UTF8_DECODER.decode(bytes);
  }
}

export function normalizeZipPath(rawPath) {
  const parts = String(rawPath || "").replace(/\\/g, "/").split("/");
  const stack = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join("/");
}

async function inflateRawBytes(compressed, maxBytes = MAX_ZIP_ENTRY_BYTES) {
  if (typeof DecompressionStream !== "function") {
    throw new Error("当前 WebView 不支持 deflate 解压，请解压后直接导入模型文件");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();

  let aborted = false;
  const writePromise = (async () => {
    try {
      await writer.write(compressed);
      await writer.close();
    } catch (err) {
      if (!aborted) throw err;
    }
  })();

  const readPromise = (async () => {
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          total += value.byteLength;
          if (total > maxBytes) {
            aborted = true;
            try { await reader.cancel(); } catch (_) {}
            try { await writer.abort(); } catch (_) {}
            throw new Error("ZIP 条目解压体积超出安全上限（疑似压缩炸弹）");
          }
          chunks.push(value);
        }
      }
    } finally {
      try { reader.releaseLock(); } catch (_) {}
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  })();

  const [, result] = await Promise.all([writePromise, readPromise]);
  return result;
}

/**
 * Parse only the ZIP Central Directory (instantaneous, zero upfront inflation).
 * Entries are inflated lazily on demand via `await archive.read(path)` with strict
 * anti-ZIP-bomb entry/ratio/total-size guards.
 */
export function openZipArchive(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const len = bytes.length;

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const minPos = Math.max(0, len - 65558);
  let eocdOffset = -1;
  for (let i = len - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("无效的 ZIP 压缩包");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (totalEntries === 0xffff || cdOffset === 0xffffffff || cdOffset + cdSize > len) {
    throw new Error("ZIP 目录损坏或为不支持的 ZIP64 格式");
  }
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP 条目数过多（${totalEntries} > ${MAX_ZIP_ENTRIES}），已拒绝读取`);
  }

  const entryMap = new Map();
  let pos = cdOffset;
  for (let i = 0; i < totalEntries && pos + 46 <= len; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);

    if (pos + 46 + nameLen > len) break;
    const nameBytes = bytes.subarray(pos + 46, pos + 46 + nameLen);
    const rawName = decodeZipFileName(nameBytes, (flags & 0x0800) !== 0);
    pos += 46 + nameLen + extraLen + commentLen;

    if (!rawName || rawName.endsWith("/") || rawName.endsWith("\\")) continue;
    const normName = normalizeZipPath(rawName);
    if (!normName || normName.startsWith("__MACOSX/")) continue;

    if (flags & 0x0001) {
      throw new Error("暂不支持加密 ZIP 压缩包，请先解压后再导入");
    }
    if (uncompSize > MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`ZIP 条目 "${normName}" 超过单文件 32 MB 安全上限`);
    }
    if (method === 8 && compSize > 0 && uncompSize > 1024 * 1024 && (uncompSize / compSize) > MAX_ZIP_COMPRESS_RATIO) {
      throw new Error(`ZIP 条目 "${normName}" 压缩比异常（疑似压缩炸弹），已拒绝读取`);
    }

    entryMap.set(normName, {
      name: normName,
      method,
      compSize,
      uncompSize,
      localOffset
    });
  }

  const cache = new Map();
  let totalInflated = 0;

  async function read(normPath) {
    if (cache.has(normPath)) return cache.get(normPath);
    const ent = entryMap.get(normPath);
    if (!ent) return null;

    const lh = ent.localOffset;
    if (lh + 30 > len || view.getUint32(lh, true) !== 0x04034b50) {
      throw new Error(`ZIP 条目 "${normPath}" 头部损坏`);
    }
    const lhNameLen = view.getUint16(lh + 26, true);
    const lhExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + ent.compSize;
    if (dataEnd > len) {
      throw new Error(`ZIP 条目 "${normPath}" 数据越界`);
    }

    const remainingBudget = MAX_ZIP_TOTAL_BYTES - totalInflated;
    if (remainingBudget <= 0) {
      throw new Error("ZIP 累计解压体积超过 64 MB 安全上限");
    }
    const maxForEntry = Math.min(MAX_ZIP_ENTRY_BYTES, remainingBudget);

    const slice = bytes.subarray(dataStart, dataEnd);
    let data = null;
    if (ent.method === 0) {
      if (slice.byteLength > maxForEntry) {
        throw new Error(`ZIP 条目 "${normPath}" 超出安全体积上限`);
      }
      data = slice.slice();
    } else if (ent.method === 8) {
      data = await inflateRawBytes(slice, maxForEntry);
    } else {
      throw new Error(`ZIP 条目 "${normPath}" 使用了不支持的压缩算法 (${ent.method})`);
    }

    totalInflated += data.byteLength;
    cache.set(normPath, data);
    return data;
  }

  // Case-insensitive + normalized path lookup (resolves `..` segments cleanly)
  const lowerMap = new Map();
  const baseMap = new Map();
  for (const path of entryMap.keys()) {
    const low = path.toLowerCase();
    lowerMap.set(low, path);
    const base = low.split("/").pop();
    if (base && !baseMap.has(base)) {
      baseMap.set(base, path);
    }
  }

  function resolvePath(relPath, baseDir = "") {
    if (!relPath) return null;
    const rawRel = String(relPath).replace(/\\/g, "/");
    const candidates = [];
    if (baseDir) {
      candidates.push(normalizeZipPath(baseDir + "/" + rawRel).toLowerCase());
    }
    candidates.push(normalizeZipPath(rawRel).toLowerCase());
    for (const c of candidates) {
      if (lowerMap.has(c)) return lowerMap.get(c);
    }
    const base = normalizeZipPath(rawRel).toLowerCase().split("/").pop();
    if (base && baseMap.has(base)) return baseMap.get(base);
    return null;
  }

  return {
    paths: Array.from(entryMap.keys()),
    size: entryMap.size,
    has: (p) => entryMap.has(p),
    meta: (p) => entryMap.get(p) || null,
    resolvePath,
    read,
    async readResolved(relPath, baseDir = "") {
      const path = resolvePath(relPath, baseDir);
      if (!path) return null;
      const data = await read(path);
      return data ? { path, data } : null;
    }
  };
}

// Backwards-compatible eager wrapper (still enforces all security caps)
export async function parseZipArchive(arrayBuffer) {
  const archive = openZipArchive(arrayBuffer);
  const files = new Map();
  for (const p of archive.paths) {
    const meta = archive.meta(p);
    if (!meta || (meta.method !== 0 && meta.method !== 8)) continue;
    const data = await archive.read(p);
    if (data) files.set(p, data);
  }
  return files;
}

// ============================================================
// 2. OFFLINE TEXTURE DECODER (PNG / JPG / WEBP / BMP / TGA)
// ============================================================

function decodeTgaTexture(bytes, pixelArt, flipY = true) {
  if (bytes.length < 18) return null;
  const idLen = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const width = bytes[12] | (bytes[13] << 8);
  const height = bytes[14] | (bytes[15] << 8);
  const bpp = bytes[16];
  const desc = bytes[17];

  const isTrueColor = imageType === 2 || imageType === 10;
  const isGrayscale = imageType === 3 || imageType === 11;
  const isRle = imageType === 10 || imageType === 11;

  if (colorMapType !== 0 || (!isTrueColor && !isGrayscale)) return null;
  if (isTrueColor && bpp !== 24 && bpp !== 32) return null;
  if (isGrayscale && bpp !== 8 && bpp !== 16) return null;
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) return null;

  const bytesPerPixel = bpp >> 3;
  const totalPixels = width * height;
  const rgba = new Uint8Array(totalPixels * 4);
  let src = 18 + idLen;
  const topOrigin = (desc & 0x20) !== 0;
  const rightOrigin = (desc & 0x10) !== 0;
  // DataTexture uses flipY = false internally (row 0 = bottom in GL).
  // Flip rows when (topOrigin === flipY) so texture orientation matches `flipY`.
  const invertY = topOrigin === Boolean(flipY);

  const writePixel = (pixIdx, b, g, r, a) => {
    const rawX = pixIdx % width;
    const rawY = (pixIdx / width) | 0;
    const x = rightOrigin ? (width - 1 - rawX) : rawX;
    const y = invertY ? (height - 1 - rawY) : rawY;
    const dst = (y * width + x) * 4;
    rgba[dst] = r;
    rgba[dst + 1] = g;
    rgba[dst + 2] = b;
    rgba[dst + 3] = a;
  };

  const readOne = () => {
    if (isGrayscale) {
      const g = bytes[src];
      const a = bytesPerPixel === 2 ? bytes[src + 1] : 255;
      src += bytesPerPixel;
      return [g, g, g, a];
    }
    const b = bytes[src];
    const g = bytes[src + 1];
    const r = bytes[src + 2];
    const a = bytesPerPixel === 4 ? bytes[src + 3] : 255;
    src += bytesPerPixel;
    return [b, g, r, a];
  };

  let p = 0;
  if (!isRle) {
    while (p < totalPixels && src + bytesPerPixel <= bytes.length) {
      const [b, g, r, a] = readOne();
      writePixel(p++, b, g, r, a);
    }
  } else {
    while (p < totalPixels && src < bytes.length) {
      const hdr = bytes[src++];
      const count = (hdr & 0x7f) + 1;
      if (hdr & 0x80) {
        if (src + bytesPerPixel > bytes.length) break;
        const [b, g, r, a] = readOne();
        for (let k = 0; k < count && p < totalPixels; k++) {
          writePixel(p++, b, g, r, a);
        }
      } else {
        for (let k = 0; k < count && p < totalPixels && src + bytesPerPixel <= bytes.length; k++) {
          const [b, g, r, a] = readOne();
          writePixel(p++, b, g, r, a);
        }
      }
    }
  }

  const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = pixelArt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = pixelArt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (pixelArt) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
  }
  tex.needsUpdate = true;
  return tex;
}

async function decodeTextureFromBytes(bytes, fileName, { pixelArt = false, flipY = true } = {}) {
  if (!bytes || bytes.length === 0) return null;
  const lower = String(fileName || "").toLowerCase();
  if (lower.endsWith(".tga")) {
    return decodeTgaTexture(bytes, pixelArt, flipY);
  }

  let mime = "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mime = "image/jpeg";
  else if (lower.endsWith(".webp")) mime = "image/webp";
  else if (lower.endsWith(".bmp")) mime = "image/bmp";
  else if (lower.endsWith(".gif")) mime = "image/gif";

  if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof Image === "undefined") {
    return null;
  }

  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("texture decode failed"));
      el.src = url;
    });
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = flipY;
    tex.wrapS = pixelArt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = pixelArt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (pixelArt) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
    }
    tex.needsUpdate = true;
    return tex;
  } catch (_) {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ============================================================
// 3. MMD PMX 2.0 / 2.1 BINARY LOADER
// ============================================================

class BinaryReader {
  constructor(arrayBuffer) {
    this.bytes = new Uint8Array(arrayBuffer);
    this.view = new DataView(arrayBuffer);
    this.pos = 0;
  }
  ensure(n) {
    if (n < 0 || this.pos + n > this.bytes.length) {
      throw new Error("PMX 文件数据意外截断或损坏");
    }
  }
  u8() { this.ensure(1); const v = this.view.getUint8(this.pos); this.pos += 1; return v; }
  i8() { this.ensure(1); const v = this.view.getInt8(this.pos); this.pos += 1; return v; }
  u16() { this.ensure(2); const v = this.view.getUint16(this.pos, true); this.pos += 2; return v; }
  i16() { this.ensure(2); const v = this.view.getInt16(this.pos, true); this.pos += 2; return v; }
  u32() { this.ensure(4); const v = this.view.getUint32(this.pos, true); this.pos += 4; return v; }
  i32() { this.ensure(4); const v = this.view.getInt32(this.pos, true); this.pos += 4; return v; }
  f32() { this.ensure(4); const v = this.view.getFloat32(this.pos, true); this.pos += 4; return v; }
  skip(n) { this.ensure(n); this.pos += n; }
  idxSigned(size) {
    if (size === 1) return this.i8();
    if (size === 2) return this.i16();
    return this.i32();
  }
  idxUnsigned(size) {
    if (size === 1) return this.u8();
    if (size === 2) return this.u16();
    return this.u32();
  }
  text(encoding) {
    const byteLen = this.i32();
    if (byteLen <= 0) return "";
    this.ensure(byteLen);
    const slice = this.bytes.subarray(this.pos, this.pos + byteLen);
    this.pos += byteLen;
    return (encoding === 1 ? UTF8_DECODER : UTF16LE_DECODER).decode(slice);
  }
}

export async function parsePmxBuffer(arrayBuffer, textureResolver = null) {
  const r = new BinaryReader(arrayBuffer);
  if (r.bytes.length < 20) {
    throw new Error("PMX 文件过小或已损坏");
  }
  const magic = String.fromCharCode(r.u8(), r.u8(), r.u8(), r.u8());
  if (magic !== "PMX ") {
    throw new Error("不是有效的 MMD PMX 模型文件");
  }
  const version = r.f32();
  if (version < 1.99 || version > 2.2) {
    throw new Error(`不支持的 PMX 版本 (${version.toFixed(1)})`);
  }

  const globalsCount = r.u8();
  const globals = new Uint8Array(Math.max(8, globalsCount));
  for (let i = 0; i < globalsCount; i++) globals[i] = r.u8();

  const encoding = globals[0]; // 0 = UTF-16LE, 1 = UTF-8
  const addVec4 = globals[1];
  const vertIdxSize = globals[2];
  const texIdxSize = globals[3];
  const matIdxSize = globals[4];
  const boneIdxSize = globals[5];

  const nameJP = r.text(encoding);
  const nameEN = r.text(encoding);
  r.text(encoding); // commentJP
  r.text(encoding); // commentEN

  // ---- Vertices ----
  const vertCount = r.i32();
  if (vertCount <= 0 || vertCount > 2_000_000) {
    throw new Error(`PMX 顶点数异常 (${vertCount})`);
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const px = r.f32(), py = r.f32(), pz = r.f32();
    const nx = r.f32(), ny = r.f32(), nz = r.f32();
    const u = r.f32(), v = r.f32();

    // Flip Z from MMD left-handed (+Z back) to Three.js right-handed (+Z front)
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = -pz;

    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = -nz;

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = 1 - v;

    if (addVec4 > 0) r.skip(addVec4 * 16);

    const wType = r.u8();
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    let w0 = 1, w1 = 0, w2 = 0, w3 = 0;
    if (wType === 0) {
      // BDEF1
      const rb0 = r.idxSigned(boneIdxSize);
      b0 = rb0 >= 0 ? rb0 : 0;
    } else if (wType === 1 || wType === 3) {
      // BDEF2 or SDEF (SDEF degrades cleanly to BDEF2 weights)
      const rb0 = r.idxSigned(boneIdxSize);
      const rb1 = r.idxSigned(boneIdxSize);
      let rw0 = clamp(r.f32(), 0, 1);
      let rw1 = 1 - rw0;
      if (wType === 3) r.skip(36); // C, R0, R1 vec3s
      if (rb0 < 0) rw0 = 0;
      if (rb1 < 0) rw1 = 0;
      b0 = rb0 >= 0 ? rb0 : 0;
      b1 = rb1 >= 0 ? rb1 : 0;
      const sum = rw0 + rw1;
      if (sum > 1e-5) {
        w0 = rw0 / sum;
        w1 = rw1 / sum;
      } else {
        w0 = 1;
        w1 = 0;
      }
    } else if (wType === 2 || wType === 4) {
      // BDEF4 / QDEF: zero out weight for invalid (-1) bone indices so they don't snap to bone 0
      const rb0 = r.idxSigned(boneIdxSize);
      const rb1 = r.idxSigned(boneIdxSize);
      const rb2 = r.idxSigned(boneIdxSize);
      const rb3 = r.idxSigned(boneIdxSize);
      let rw0 = Math.max(0, r.f32());
      let rw1 = Math.max(0, r.f32());
      let rw2 = Math.max(0, r.f32());
      let rw3 = Math.max(0, r.f32());
      if (rb0 < 0) rw0 = 0;
      if (rb1 < 0) rw1 = 0;
      if (rb2 < 0) rw2 = 0;
      if (rb3 < 0) rw3 = 0;
      b0 = rb0 >= 0 ? rb0 : 0;
      b1 = rb1 >= 0 ? rb1 : 0;
      b2 = rb2 >= 0 ? rb2 : 0;
      b3 = rb3 >= 0 ? rb3 : 0;
      const sum = rw0 + rw1 + rw2 + rw3;
      if (sum > 1e-5) {
        w0 = rw0 / sum;
        w1 = rw1 / sum;
        w2 = rw2 / sum;
        w3 = rw3 / sum;
      } else {
        w0 = 1; w1 = w2 = w3 = 0;
      }
    }

    skinIndices[i * 4] = b0;
    skinIndices[i * 4 + 1] = b1;
    skinIndices[i * 4 + 2] = b2;
    skinIndices[i * 4 + 3] = b3;
    skinWeights[i * 4] = w0;
    skinWeights[i * 4 + 1] = w1;
    skinWeights[i * 4 + 2] = w2;
    skinWeights[i * 4 + 3] = w3;

    r.f32(); // edgeScale
  }

  // ---- Surfaces (Triangle Indices) ----
  const indexCount = r.i32();
  if (indexCount < 0 || indexCount > 12_000_000) {
    throw new Error(`PMX 面索引数异常 (${indexCount})`);
  }
  const indices = vertCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  for (let i = 0; i < indexCount; i += 3) {
    const i0 = r.idxUnsigned(vertIdxSize);
    const i1 = r.idxUnsigned(vertIdxSize);
    const i2 = r.idxUnsigned(vertIdxSize);
    // Reverse winding due to Z-flip
    indices[i] = i0;
    indices[i + 1] = i2;
    indices[i + 2] = i1;
  }

  // ---- Texture Paths ----
  const texCount = r.i32();
  const texPaths = [];
  for (let i = 0; i < texCount; i++) {
    texPaths.push(r.text(encoding));
  }

  const loadedTextures = new Array(texCount).fill(null);
  if (typeof textureResolver === "function") {
    for (let i = 0; i < texCount; i++) {
      if (!texPaths[i]) continue;
      try {
        loadedTextures[i] = await textureResolver(texPaths[i]);
      } catch (_) {
        loadedTextures[i] = null;
      }
    }
  }

  // ---- Materials ----
  const matCount = r.i32();
  const materials = [];
  const groups = [];
  let indexCursor = 0;

  for (let i = 0; i < matCount; i++) {
    const matNameJP = r.text(encoding);
    r.text(encoding); // matNameEN
    const dr = r.f32(), dg = r.f32(), db = r.f32(), da = r.f32();
    r.skip(16); // specular rgb + power
    r.skip(12); // ambient rgb
    const drawFlag = r.u8();
    r.skip(20); // edgeColor rgba + edgeSize
    const texIdx = r.idxSigned(texIdxSize);
    r.idxSigned(texIdxSize); // envTexIdx
    r.u8(); // envMode
    const toonFlag = r.u8();
    if (toonFlag === 0) r.idxSigned(texIdxSize);
    else r.u8();
    r.text(encoding); // memo
    const faceVertCount = r.i32();

    const map = texIdx >= 0 && texIdx < loadedTextures.length ? loadedTextures[texIdx] : null;
    const opacity = clamp(da, 0, 1);
    const isTranslucent = opacity < 0.99;
    const diffuseColor = new THREE.Color().setRGB(
      clamp(dr, 0, 1),
      clamp(dg, 0, 1),
      clamp(db, 0, 1),
      THREE.SRGBColorSpace
    );
    const mat = new THREE.MeshStandardMaterial({
      name: matNameJP || `mat_${i}`,
      color: diffuseColor,
      map: map || null,
      roughness: 0.72,
      metalness: 0.04,
      transparent: isTranslucent,
      opacity,
      // Use alpha cutout for opaque textured parts so skin/hair/clothes never suffer Z-sort see-through
      alphaTest: !isTranslucent && map ? 0.35 : (isTranslucent && map ? 0.02 : 0),
      depthWrite: !isTranslucent,
      visible: opacity > 0.001,
      side: (drawFlag & 0x01) ? THREE.DoubleSide : THREE.FrontSide
    });
    materials.push(mat);

    if (faceVertCount > 0) {
      groups.push({ start: indexCursor, count: faceVertCount, materialIndex: i });
      indexCursor += faceVertCount;
    }
  }

  // ---- Bones ----
  const boneCount = r.pos + 4 <= r.bytes.length ? r.i32() : 0;
  const boneSpecs = [];
  for (let i = 0; i < boneCount && r.pos < r.bytes.length; i++) {
    const bNameJP = r.text(encoding);
    const bNameEN = r.text(encoding);
    const bx = r.f32(), by = r.f32(), bz = r.f32();
    const parentIdx = r.idxSigned(boneIdxSize);
    r.i32(); // layer
    const flags = r.u16();

    // Tail position or bone index
    if (flags & 0x0001) r.idxSigned(boneIdxSize);
    else r.skip(12);

    // Inherit rotation (0x0100) / translation (0x0200)
    let appendParentIdx = -1;
    let appendRatio = 0;
    const inheritRot = (flags & 0x0100) !== 0;
    const inheritTrans = (flags & 0x0200) !== 0;
    if (inheritRot || inheritTrans) {
      appendParentIdx = r.idxSigned(boneIdxSize);
      appendRatio = r.f32();
    }
    // Fixed axis
    if (flags & 0x0400) r.skip(12);
    // Local axis
    if (flags & 0x0800) r.skip(24);
    // External parent
    if (flags & 0x2000) r.i32();
    // IK
    if (flags & 0x0020) {
      r.idxSigned(boneIdxSize); // target
      r.i32(); // loopCount
      r.f32(); // limitRad
      const linkCount = r.i32();
      for (let k = 0; k < linkCount; k++) {
        r.idxSigned(boneIdxSize);
        const hasLimit = r.u8();
        if (hasLimit) r.skip(24);
      }
    }

    boneSpecs.push({
      nameJP: bNameJP,
      nameEN: bNameEN,
      parentIdx,
      appendParentIdx,
      appendRatio,
      inheritRot,
      inheritTrans,
      worldPos: new THREE.Vector3(bx, by, -bz)
    });
  }

  // ---- Assemble Three.js Geometry & SkinnedMesh ----
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  for (const g of groups) {
    geo.addGroup(g.start, g.count, g.materialIndex);
  }

  const root = new THREE.Group();
  root.name = nameJP || nameEN || "PMXModel";

  const matArg = materials.length === 1
    ? materials[0]
    : (materials.length > 1 ? materials : new THREE.MeshStandardMaterial({ color: 0xd8d3ca, roughness: 0.72 }));

  if (boneSpecs.length > 0) {
    const maxBoneIdx = boneSpecs.length - 1;
    for (let i = 0; i < skinIndices.length; i++) {
      if (skinIndices[i] > maxBoneIdx) skinIndices[i] = 0;
    }
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

    const bones = boneSpecs.map((spec) => {
      const b = new THREE.Bone();
      b.name = spec.nameJP || spec.nameEN || "";
      b.userData.nameEn = spec.nameEN || "";
      return b;
    });

    // Cycle-safe parent hierarchy link
    const isDescendant = (potentialParentIdx, childIdx) => {
      let cur = potentialParentIdx;
      let guard = 0;
      while (cur >= 0 && cur < boneSpecs.length && guard++ < boneSpecs.length) {
        if (cur === childIdx) return true;
        cur = boneSpecs[cur].parentIdx;
      }
      return false;
    };

    const rootBones = [];
    for (let i = 0; i < boneSpecs.length; i++) {
      const spec = boneSpecs[i];
      const bone = bones[i];
      const validParent =
        spec.parentIdx >= 0 &&
        spec.parentIdx < bones.length &&
        spec.parentIdx !== i &&
        !isDescendant(spec.parentIdx, i);
      if (validParent) {
        const parentSpec = boneSpecs[spec.parentIdx];
        bone.position.copy(spec.worldPos).sub(parentSpec.worldPos);
        bones[spec.parentIdx].add(bone);
      } else {
        bone.position.copy(spec.worldPos);
        rootBones.push(bone);
      }
      bone.userData.restPos = bone.position.clone();
      bone.userData.restQuat = bone.quaternion.clone();
    }

    // Build PMX bone inherit / append evaluator (e.g. twist bones, shoulders, skirt followers)
    const appendEntries = [];
    for (let i = 0; i < boneSpecs.length; i++) {
      const spec = boneSpecs[i];
      if (
        (spec.inheritRot || spec.inheritTrans) &&
        spec.appendParentIdx >= 0 &&
        spec.appendParentIdx < bones.length &&
        spec.appendParentIdx !== i &&
        Math.abs(spec.appendRatio) > 1e-4
      ) {
        appendEntries.push({
          bone: bones[i],
          srcBone: bones[spec.appendParentIdx],
          ratio: spec.appendRatio,
          inheritRot: spec.inheritRot,
          inheritTrans: spec.inheritTrans
        });
      }
    }

    if (appendEntries.length > 0) {
      const _idQuat = new THREE.Quaternion();
      const _deltaQuat = new THREE.Quaternion();
      const _invRest = new THREE.Quaternion();
      const _deltaPos = new THREE.Vector3();
      root.userData.applyBoneAppend = () => {
        for (const ae of appendEntries) {
          if (ae.inheritRot) {
            // delta = inv(srcRest) * srcCur
            _invRest.copy(ae.srcBone.userData.restQuat).invert();
            _deltaQuat.copy(_invRest).multiply(ae.srcBone.quaternion);
            const r = clamp(ae.ratio, -1, 1);
            if (r < 0) {
              _deltaQuat.invert();
              _deltaQuat.slerp(_idQuat, 1 + r);
            } else {
              _deltaQuat.slerp(_idQuat, 1 - r);
            }
            ae.bone.quaternion.copy(ae.bone.userData.restQuat).multiply(_deltaQuat);
          }
          if (ae.inheritTrans) {
            _deltaPos.copy(ae.srcBone.position).sub(ae.srcBone.userData.restPos);
            ae.bone.position.copy(ae.bone.userData.restPos).addScaledVector(_deltaPos, ae.ratio);
          }
        }
      };
    }

    const mesh = new THREE.SkinnedMesh(geo, matArg);
    mesh.name = "PMXMesh";
    mesh.frustumCulled = false;
    for (const rb of rootBones) mesh.add(rb);
    mesh.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    root.add(mesh);
  } else {
    const mesh = new THREE.Mesh(geo, matArg);
    mesh.name = "PMXMesh";
    root.add(mesh);
  }

  return {
    scene: root,
    format: "PMX",
    title: nameJP || nameEN || ""
  };
}

// ============================================================
// 4. UNENCRYPTED YSM / MINECRAFT BEDROCK GEOMETRY LOADER
// ============================================================

function extractBedrockGeometryDef(json) {
  if (!json || typeof json !== "object") return null;

  // Modern format 1.12.0+: { "minecraft:geometry": [ { description, bones } ] }
  if (Array.isArray(json["minecraft:geometry"]) && json["minecraft:geometry"].length > 0) {
    const def = json["minecraft:geometry"][0];
    if (def && Array.isArray(def.bones)) {
      const desc = def.description || {};
      return {
        texW: Number(desc.texture_width) || 64,
        texH: Number(desc.texture_height) || 64,
        bones: def.bones
      };
    }
  }

  // Legacy format 1.8.0 / 1.10.0: { "geometry.xxx": { texturewidth, textureheight, bones } }
  for (const key of Object.keys(json)) {
    if (key.startsWith("geometry.") && json[key] && Array.isArray(json[key].bones)) {
      const def = json[key];
      return {
        texW: Number(def.texturewidth) || Number(def.texture_width) || 64,
        texH: Number(def.textureheight) || Number(def.texture_height) || 64,
        bones: def.bones
      };
    }
  }

  return null;
}

function setFaceUv(uvAttr, faceIndex, u0, v0, u1, v1, texW, texH, rotDeg = 0) {
  // Three.js BoxGeometry face vertex order per face (4 vertices):
  // 0: top-left, 1: top-right, 2: bottom-left, 3: bottom-right
  const a = u0 / texW;
  const b = u1 / texW;
  const top = 1 - v0 / texH;
  const bot = 1 - v1 / texH;
  // Clockwise corner order: TL, TR, BR, BL
  const corners = [
    [a, top],
    [b, top],
    [b, bot],
    [a, bot]
  ];
  const steps = ((((Math.round(Number(rotDeg) || 0) / 90) | 0) % 4) + 4) % 4;
  const rotated = [
    corners[(0 + 4 - steps) % 4],
    corners[(1 + 4 - steps) % 4],
    corners[(2 + 4 - steps) % 4],
    corners[(3 + 4 - steps) % 4]
  ];
  const base = faceIndex * 4;
  uvAttr.setXY(base + 0, rotated[0][0], rotated[0][1]); // TL
  uvAttr.setXY(base + 1, rotated[1][0], rotated[1][1]); // TR
  uvAttr.setXY(base + 2, rotated[3][0], rotated[3][1]); // BL
  uvAttr.setXY(base + 3, rotated[2][0], rotated[2][1]); // BR
}

function uvDim(val) {
  const a = Math.abs(Number(val) || 0);
  return a >= 1 ? Math.floor(a) : a;
}

function buildBedrockCubeGeometry(cube, texW, texH, boneMirror) {
  const size = cube.size || [1, 1, 1];
  const inflate = Number(cube.inflate) || 0;
  const sx = Math.max(0.001, Number(size[0]) + inflate * 2);
  const sy = Math.max(0.001, Number(size[1]) + inflate * 2);
  const sz = Math.max(0.001, Number(size[2]) + inflate * 2);

  const geo = new THREE.BoxGeometry(sx / 16, sy / 16, sz / 16);
  const uvAttr = geo.attributes.uv;
  const uv = cube.uv;
  const mirror = cube.mirror !== undefined ? Boolean(cube.mirror) : Boolean(boneMirror);

  // Under right-handed X negation (matching Blockbench / Minecraft right-handed geometry):
  // Face 0 (+X Three.js) = Bedrock origin[0] (west), Face 1 (-X Three.js) = Bedrock origin[0]+size[0] (east)
  // Face 2 (+Y) = up, Face 3 (-Y) = down, Face 4 (+Z) = south (back), Face 5 (-Z) = north (front)
  if (Array.isArray(uv) && uv.length >= 2) {
    const u = Number(uv[0]) || 0;
    const v = Number(uv[1]) || 0;
    const w = uvDim(size[0]);
    const h = uvDim(size[1]);
    const d = uvDim(size[2]);

    if (mirror) {
      setFaceUv(uvAttr, 0, u + d + w + d, v + d, u + d + w, v + d + h, texW, texH);
      setFaceUv(uvAttr, 1, u + d, v + d, u, v + d + h, texW, texH);
      setFaceUv(uvAttr, 2, u + d + w, v, u + d, v + d, texW, texH);
      setFaceUv(uvAttr, 3, u + d + w + w, v + d, u + d + w, v, texW, texH);
      setFaceUv(uvAttr, 5, u + d + w, v + d, u + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 4, u + d + w + d + w, v + d, u + d + w + d, v + d + h, texW, texH);
    } else {
      setFaceUv(uvAttr, 0, u, v + d, u + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 1, u + d + w, v + d, u + d + w + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 2, u + d, v, u + d + w, v + d, texW, texH);
      setFaceUv(uvAttr, 3, u + d + w, v + d, u + d + w + w, v, texW, texH);
      setFaceUv(uvAttr, 5, u + d, v + d, u + d + w, v + d + h, texW, texH);
      setFaceUv(uvAttr, 4, u + d + w + d, v + d, u + d + w + d + w, v + d + h, texW, texH);
    }
    uvAttr.needsUpdate = true;
  } else if (uv && typeof uv === "object") {
    // Per-face UV map: { north, south, east, west, up, down } (with optional uv_rotation)
    const faceMap = [
      ["west", 0],
      ["east", 1],
      ["up", 2],
      ["down", 3],
      ["south", 4],
      ["north", 5]
    ];
    for (const [dir, faceIdx] of faceMap) {
      const f = uv[dir];
      if (!f || !Array.isArray(f.uv)) {
        setFaceUv(uvAttr, faceIdx, 0, 0, 0, 0, texW, texH);
        continue;
      }
      const fu = Number(f.uv[0]) || 0;
      const fv = Number(f.uv[1]) || 0;
      const fw = Array.isArray(f.uv_size) ? Number(f.uv_size[0]) : 1;
      const fh = Array.isArray(f.uv_size) ? Number(f.uv_size[1]) : 1;
      setFaceUv(uvAttr, faceIdx, fu, fv, fu + fw, fv + fh, texW, texH, f.uv_rotation || 0);
    }
    uvAttr.needsUpdate = true;
  }

  return geo;
}

export function parseBedrockGeoJson(json, texture = null) {
  const def = extractBedrockGeometryDef(json);
  if (!def) {
    throw new Error("未检测到有效的 Bedrock / YSM 几何体定义");
  }

  const { texW, texH, bones: boneDefs } = def;
  const mat = new THREE.MeshStandardMaterial({
    color: texture ? 0xffffff : 0xd9d4cb,
    map: texture || null,
    roughness: 0.78,
    metalness: 0.02,
    alphaTest: texture ? 0.1 : 0,
    // Pixel-art cutout textures should use alphaTest without alpha blending to avoid Z-sort artifacts
    transparent: false,
    side: THREE.DoubleSide
  });

  // Rotate whole model 180 deg around Y so Bedrock's front (-Z) faces chi3d camera (+Z)
  const root = new THREE.Group();
  root.name = "BedrockYsmModel";
  const orientGroup = new THREE.Group();
  orientGroup.rotation.y = Math.PI;
  root.add(orientGroup);

  const boneMap = new Map();

  for (const bd of boneDefs) {
    const name = String(bd.name || "bone");
    const pivot = Array.isArray(bd.pivot) ? bd.pivot : [0, 0, 0];
    // Negate X to convert Bedrock left-handed X to Three.js right-handed X (fixes left/right mirroring)
    const pVec = new THREE.Vector3(
      -(Number(pivot[0]) || 0) / 16,
      (Number(pivot[1]) || 0) / 16,
      (Number(pivot[2]) || 0) / 16
    );
    const bone = new THREE.Bone();
    bone.name = name;
    bone.rotation.order = "ZYX";
    if (Array.isArray(bd.rotation)) {
      bone.rotation.set(
        -(Number(bd.rotation[0]) || 0) * DEG2RAD,
        -(Number(bd.rotation[1]) || 0) * DEG2RAD,
        (Number(bd.rotation[2]) || 0) * DEG2RAD
      );
    }
    boneMap.set(name, { bone, def: bd, pivot: pVec });
  }

  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, "ZYX");
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpPivotMat = new THREE.Matrix4();
  const tmpLocalMat = new THREE.Matrix4();

  // Link parent-child hierarchy & merge all cubes per bone into 1 BufferGeometry (cuts 500-2000 draw calls -> ~15-40)
  for (const { bone, def: bd, pivot } of boneMap.values()) {
    const parentEntry = bd.parent ? boneMap.get(bd.parent) : null;
    if (parentEntry && parentEntry.bone !== bone) {
      bone.position.copy(pivot).sub(parentEntry.pivot);
      parentEntry.bone.add(bone);
    } else {
      bone.position.copy(pivot);
      orientGroup.add(bone);
    }

    const cubes = Array.isArray(bd.cubes) ? bd.cubes : [];
    const boneGeos = [];
    for (const c of cubes) {
      if (!Array.isArray(c.origin) || !Array.isArray(c.size)) continue;
      const geo = buildBedrockCubeGeometry(c, texW, texH, bd.mirror);

      const cx = -(Number(c.origin[0]) + Number(c.size[0]) * 0.5) / 16;
      const cy = (Number(c.origin[1]) + Number(c.size[1]) * 0.5) / 16;
      const cz = (Number(c.origin[2]) + Number(c.size[2]) * 0.5) / 16;

      if (Array.isArray(c.rotation) && (c.rotation[0] || c.rotation[1] || c.rotation[2])) {
        const cpx = Array.isArray(c.pivot) ? -(Number(c.pivot[0]) || 0) / 16 : pivot.x;
        const cpy = Array.isArray(c.pivot) ? (Number(c.pivot[1]) || 0) / 16 : pivot.y;
        const cpz = Array.isArray(c.pivot) ? (Number(c.pivot[2]) || 0) / 16 : pivot.z;

        tmpPos.set(cpx - pivot.x, cpy - pivot.y, cpz - pivot.z);
        tmpEuler.set(
          -(Number(c.rotation[0]) || 0) * DEG2RAD,
          -(Number(c.rotation[1]) || 0) * DEG2RAD,
          (Number(c.rotation[2]) || 0) * DEG2RAD,
          "ZYX"
        );
        tmpQuat.setFromEuler(tmpEuler);
        tmpPivotMat.compose(tmpPos, tmpQuat, tmpScale);

        tmpLocalMat.makeTranslation(cx - cpx, cy - cpy, cz - cpz);
        tmpMat.multiplyMatrices(tmpPivotMat, tmpLocalMat);
        geo.applyMatrix4(tmpMat);
      } else {
        geo.translate(cx - pivot.x, cy - pivot.y, cz - pivot.z);
      }
      boneGeos.push(geo);
    }

    if (boneGeos.length === 1) {
      const mesh = new THREE.Mesh(boneGeos[0], mat);
      mesh.name = `${bone.name}_mesh`;
      bone.add(mesh);
    } else if (boneGeos.length > 1) {
      const merged = mergeGeometries(boneGeos, false);
      for (const g of boneGeos) g.dispose();
      if (merged) {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.name = `${bone.name}_mesh`;
        bone.add(mesh);
      }
    }
  }

  return {
    scene: root,
    format: "YSM",
    title: ""
  };
}

// ============================================================
// 5. ZIP AUTO-DISPATCHER (MMD PMX / YSM PACK / GLB / GLTF / OBJ+MTL)
// ============================================================

async function pickBestYsmGeoAndTexture(archive) {
  let ysmMeta = null;
  let ysmBaseDir = "";
  for (const path of archive.paths) {
    const low = path.toLowerCase();
    if (low === "ysm.json" || low.endsWith("/ysm.json")) {
      try {
        const data = await archive.read(path);
        if (data) {
          ysmMeta = JSON.parse(UTF8_DECODER.decode(data));
          const idx = path.lastIndexOf("/");
          ysmBaseDir = idx >= 0 ? path.slice(0, idx) : "";
          break;
        }
      } catch (_) {}
    }
  }

  let geoJson = null;
  let geoPath = "";
  let texPath = null;

  if (ysmMeta && typeof ysmMeta === "object") {
    const filesObj = ysmMeta.files && typeof ysmMeta.files === "object" ? ysmMeta.files : ysmMeta;
    const playerObj = filesObj.player && typeof filesObj.player === "object" ? filesObj.player : filesObj;
    const modelCandidates = [];
    if (playerObj.model && typeof playerObj.model === "object") {
      if (typeof playerObj.model.main === "string") modelCandidates.push(playerObj.model.main);
    }
    if (typeof playerObj.main === "string") modelCandidates.push(playerObj.main);
    modelCandidates.push("models/main.json", "main.json");

    for (const cand of modelCandidates) {
      const hit = await archive.readResolved(cand, ysmBaseDir);
      if (hit) {
        try {
          const parsed = JSON.parse(UTF8_DECODER.decode(hit.data));
          if (extractBedrockGeometryDef(parsed)) {
            geoJson = parsed;
            geoPath = hit.path;
            break;
          }
        } catch (_) {}
      }
    }

    const texCandidates = [];
    const rawTex = playerObj.texture || filesObj.texture || ysmMeta.textures;
    if (Array.isArray(rawTex)) {
      for (const item of rawTex) {
        if (typeof item === "string") texCandidates.push(item);
        else if (item && typeof item.uv === "string") texCandidates.push(item.uv);
        else if (item && typeof item.path === "string") texCandidates.push(item.path);
      }
    } else if (typeof rawTex === "string") {
      texCandidates.push(rawTex);
    }
    for (const tc of texCandidates) {
      const resolved = archive.resolvePath(tc, ysmBaseDir);
      if (resolved) {
        texPath = resolved;
        break;
      }
    }
  }

  // Fallback: lazily scan only .json files (never inflating unrelated textures/animations)
  if (!geoJson) {
    const jsonPaths = archive.paths
      .filter((p) => p.toLowerCase().endsWith(".json") && !p.toLowerCase().includes("animation"))
      .sort((a, b) => {
        const score = (s) => {
          const l = s.toLowerCase();
          if (l.endsWith("models/main.json") || l.endsWith("/main.json") || l === "main.json") return 0;
          if (l.endsWith(".geo.json")) return 1;
          if (l.includes("arm")) return 3;
          return 2;
        };
        return score(a) - score(b);
      });

    for (const p of jsonPaths) {
      try {
        const data = await archive.read(p);
        if (!data) continue;
        const parsed = JSON.parse(UTF8_DECODER.decode(data));
        if (extractBedrockGeometryDef(parsed)) {
          geoJson = parsed;
          geoPath = p;
          break;
        }
      } catch (_) {}
    }
  }

  if (!texPath) {
    const pngPaths = archive.paths
      .filter((p) => p.toLowerCase().endsWith(".png"))
      .sort((a, b) => {
        const score = (s) => {
          const l = s.toLowerCase();
          if (l.includes("default") || l.includes("main")) return 0;
          if (l.includes("texture")) return 1;
          if (l.includes("icon") || l.includes("preview")) return 3;
          return 2;
        };
        return score(a) - score(b);
      });
    if (pngPaths.length > 0) texPath = pngPaths[0];
  }

  let texEntry = null;
  if (geoJson && texPath) {
    const data = await archive.read(texPath);
    if (data) texEntry = { path: texPath, data };
  }
  return { geoJson, geoPath, texEntry };
}

async function applySimpleMtlToObj(objScene, mtlText, mtlBaseDir, archive) {
  const matDefs = new Map();
  let cur = null;
  const lines = mtlText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const sp = line.indexOf(" ");
    if (sp < 0) continue;
    const key = line.slice(0, sp).toLowerCase();
    const val = line.slice(sp + 1).trim();
    if (key === "newmtl") {
      cur = { name: val, kd: null, d: 1, mapKd: null };
      matDefs.set(val, cur);
    } else if (cur) {
      if (key === "kd") {
        const p = val.split(/\s+/).map(Number);
        if (p.length >= 3 && p.every(Number.isFinite)) cur.kd = p;
      } else if (key === "d" || key === "tr") {
        const n = Number(val);
        if (Number.isFinite(n)) cur.d = key === "tr" ? 1 - n : n;
      } else if (key === "map_kd") {
        // Strip optional MTL texture options like -s / -o before filename
        const tokens = val.split(/\s+/);
        cur.mapKd = tokens[tokens.length - 1];
      }
    }
  }
  if (matDefs.size === 0) return;

  const builtMats = new Map();
  for (const [name, def] of matDefs.entries()) {
    let map = null;
    if (def.mapKd) {
      const hit = await archive.readResolved(def.mapKd, mtlBaseDir);
      if (hit) {
        map = await decodeTextureFromBytes(hit.data, hit.path, { pixelArt: false, flipY: true });
      }
    }
    const color = new THREE.Color(0xd8d3ca);
    if (def.kd) color.setRGB(clamp(def.kd[0], 0, 1), clamp(def.kd[1], 0, 1), clamp(def.kd[2], 0, 1), THREE.SRGBColorSpace);
    const opacity = clamp(def.d, 0, 1);
    const mat = new THREE.MeshStandardMaterial({
      name,
      color,
      map,
      roughness: 0.72,
      metalness: 0.04,
      transparent: opacity < 0.99,
      opacity,
      alphaTest: opacity >= 0.99 && map ? 0.35 : 0
    });
    builtMats.set(name, mat);
  }

  objScene.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    if (Array.isArray(node.material)) {
      node.material = node.material.map((m) => (m && builtMats.get(m.name)) || m);
    } else if (builtMats.has(node.material.name)) {
      node.material = builtMats.get(node.material.name);
    }
  });
}

export async function parseZipModelBuffer(arrayBuffer, fallbackLoader) {
  const archive = openZipArchive(arrayBuffer);
  if (archive.size === 0) {
    throw new Error("ZIP 压缩包内为空");
  }

  // 1. MMD .pmx inside ZIP (only inflates the .pmx + referenced textures!)
  const pmxPaths = archive.paths
    .filter((p) => p.toLowerCase().endsWith(".pmx"))
    .sort((a, b) => a.length - b.length);
  if (pmxPaths.length > 0) {
    const pmxPath = pmxPaths[0];
    const pmxBytes = await archive.read(pmxPath);
    const baseDir = pmxPath.includes("/") ? pmxPath.slice(0, pmxPath.lastIndexOf("/")) : "";
    const texCache = new Map();
    const resolveTex = async (relPath) => {
      const resolvedPath = archive.resolvePath(relPath, baseDir);
      if (!resolvedPath) return null;
      if (texCache.has(resolvedPath)) return texCache.get(resolvedPath);
      const data = await archive.read(resolvedPath);
      const tex = data ? await decodeTextureFromBytes(data, resolvedPath, { pixelArt: false, flipY: true }) : null;
      texCache.set(resolvedPath, tex);
      return tex;
    };
    const exactBuf = pmxBytes.buffer.slice(pmxBytes.byteOffset, pmxBytes.byteOffset + pmxBytes.byteLength);
    return await parsePmxBuffer(exactBuf, resolveTex);
  }

  // 2. Unencrypted YSM / Bedrock geometry inside ZIP
  const ysmPick = await pickBestYsmGeoAndTexture(archive);
  if (ysmPick.geoJson) {
    const tex = ysmPick.texEntry
      ? await decodeTextureFromBytes(ysmPick.texEntry.data, ysmPick.texEntry.path, { pixelArt: true, flipY: true })
      : null;
    return parseBedrockGeoJson(ysmPick.geoJson, tex);
  }

  // 3. .glb / .vrm inside ZIP
  for (const ext of [".glb", ".vrm"]) {
    const hitPath = archive.paths.find((p) => p.toLowerCase().endsWith(ext));
    if (hitPath && typeof fallbackLoader === "function") {
      const data = await archive.read(hitPath);
      const exactBuf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      return await fallbackLoader(hitPath, exactBuf);
    }
  }

  // 4. .gltf (+ companion .bin & texture buffers resolved from ZIP)
  const gltfPath = archive.paths.find((p) => p.toLowerCase().endsWith(".gltf"));
  if (gltfPath && typeof fallbackLoader === "function") {
    const rawBytes = await archive.read(gltfPath);
    const baseDir = gltfPath.includes("/") ? gltfPath.slice(0, gltfPath.lastIndexOf("/")) : "";
    const json = JSON.parse(UTF8_DECODER.decode(rawBytes));
    const inlineUri = async (item) => {
      if (!item || typeof item.uri !== "string" || item.uri.startsWith("data:")) return;
      const hit = await archive.readResolved(decodeURIComponent(item.uri), baseDir);
      if (!hit) return;
      const low = hit.path.toLowerCase();
      let mime = "application/octet-stream";
      if (low.endsWith(".png")) mime = "image/png";
      else if (low.endsWith(".jpg") || low.endsWith(".jpeg")) mime = "image/jpeg";
      else if (low.endsWith(".webp")) mime = "image/webp";
      // Embed as data URI so GLTFLoader.parseAsync loads 100% offline with zero network/blob leaks
      const CHUNK = 0x4000;
      let bin = "";
      for (let i = 0; i < hit.data.length; i += CHUNK) {
        bin += String.fromCharCode.apply(null, hit.data.subarray(i, Math.min(i + CHUNK, hit.data.length)));
      }
      item.uri = `data:${mime};base64,${btoa(bin)}`;
    };
    if (Array.isArray(json.buffers)) {
      for (const b of json.buffers) await inlineUri(b);
    }
    if (Array.isArray(json.images)) {
      for (const img of json.images) await inlineUri(img);
    }
    const patchedBytes = new TextEncoder().encode(JSON.stringify(json));
    return await fallbackLoader(gltfPath, patchedBytes.buffer);
  }

  // 5. .obj (+ companion .mtl & diffuse textures) inside ZIP
  const objPath = archive.paths.find((p) => p.toLowerCase().endsWith(".obj"));
  if (objPath && typeof fallbackLoader === "function") {
    const objBytes = await archive.read(objPath);
    const baseDir = objPath.includes("/") ? objPath.slice(0, objPath.lastIndexOf("/")) : "";
    const exactBuf = objBytes.buffer.slice(objBytes.byteOffset, objBytes.byteOffset + objBytes.byteLength);
    const res = await fallbackLoader(objPath, exactBuf);
    // Find mtllib referenced in OBJ or first .mtl in archive
    const objText = UTF8_DECODER.decode(objBytes);
    const mtlMatch = objText.match(/^\s*mtllib\s+(.+)$/im);
    let mtlHit = null;
    if (mtlMatch && mtlMatch[1]) {
      mtlHit = await archive.readResolved(mtlMatch[1].trim(), baseDir);
    }
    if (!mtlHit) {
      const anyMtl = archive.paths.find((p) => p.toLowerCase().endsWith(".mtl"));
      if (anyMtl) {
        const d = await archive.read(anyMtl);
        if (d) mtlHit = { path: anyMtl, data: d };
      }
    }
    if (mtlHit && res && res.scene) {
      const mtlDir = mtlHit.path.includes("/") ? mtlHit.path.slice(0, mtlHit.path.lastIndexOf("/")) : "";
      await applySimpleMtlToObj(res.scene, UTF8_DECODER.decode(mtlHit.data), mtlDir, archive);
    }
    return res;
  }

  throw new Error("ZIP 内未找到 .pmx、YSM/Bedrock 几何体或 .glb/.gltf/.vrm/.obj 模型");
}
