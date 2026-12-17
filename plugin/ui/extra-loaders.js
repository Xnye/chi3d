// chi3d (xnye.chi3d) - Zero-dependency offline loaders for:
// 1. ZIP archives (Stored + Deflate via native DecompressionStream)
// 2. MMD PMX 2.0/2.1 binary models (.pmx or .zip with textures)
// 3. Unencrypted Minecraft Bedrock / Yes Steve Model (YSM) packs (.geo.json / .json / .zip)

import * as THREE from "./vendor/three.module.min.js";

const DEG2RAD = Math.PI / 180;

// ============================================================
// 1. MINIMAL ZIP ARCHIVE READER (Store + Deflate-Raw)
// ============================================================

function decodeZipFileName(bytes, utf8Flag) {
  if (utf8Flag) {
    return new TextDecoder("utf-8").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (_) {
    // Japanese MMD zips commonly use Shift-JIS; Chinese zips commonly use GBK
    for (const enc of ["shift-jis", "gbk", "windows-1252"]) {
      try {
        return new TextDecoder(enc, { fatal: true }).decode(bytes);
      } catch (_) {}
    }
    return new TextDecoder("utf-8").decode(bytes);
  }
}

async function inflateRawBytes(compressed) {
  if (typeof DecompressionStream !== "function") {
    throw new Error("当前 WebView 不支持 deflate 解压，请解压后直接导入模型文件");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(compressed);
  writer.close();
  const res = new Response(ds.readable);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export async function parseZipArchive(arrayBuffer) {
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
  if (cdOffset + cdSize > len) {
    throw new Error("ZIP 目录损坏或为不支持的 ZIP64 格式");
  }

  const entries = [];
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

    const nameBytes = bytes.subarray(pos + 46, pos + 46 + nameLen);
    const rawName = decodeZipFileName(nameBytes, (flags & 0x0800) !== 0);
    const normName = rawName.replace(/\\/g, "/").replace(/^\.?\//, "");
    pos += 46 + nameLen + extraLen + commentLen;

    if (!normName || normName.endsWith("/") || normName.startsWith("__MACOSX/")) continue;
    entries.push({ name: normName, method, compSize, uncompSize, localOffset });
  }

  const files = new Map();
  for (const ent of entries) {
    const lh = ent.localOffset;
    if (lh + 30 > len || view.getUint32(lh, true) !== 0x04034b50) continue;
    const lhNameLen = view.getUint16(lh + 26, true);
    const lhExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + ent.compSize;
    if (dataEnd > len) continue;

    const slice = bytes.subarray(dataStart, dataEnd);
    let data = null;
    if (ent.method === 0) {
      data = slice.slice();
    } else if (ent.method === 8) {
      data = await inflateRawBytes(slice);
    } else {
      continue;
    }
    files.set(ent.name, data);
  }

  return files;
}

// ============================================================
// 2. OFFLINE TEXTURE DECODER (PNG / JPG / WEBP / BMP / TGA)
// ============================================================

function decodeTgaTexture(bytes, pixelArt) {
  if (bytes.length < 18) return null;
  const idLen = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const width = bytes[12] | (bytes[13] << 8);
  const height = bytes[14] | (bytes[15] << 8);
  const bpp = bytes[16];
  const desc = bytes[17];
  if (colorMapType !== 0 || (imageType !== 2 && imageType !== 10) || (bpp !== 24 && bpp !== 32)) {
    return null;
  }
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) return null;

  const bytesPerPixel = bpp >> 3;
  const totalPixels = width * height;
  const rgba = new Uint8Array(totalPixels * 4);
  let src = 18 + idLen;
  const topOrigin = (desc & 0x20) !== 0;

  const writePixel = (pixIdx, b, g, r, a) => {
    const x = pixIdx % width;
    const rawY = Math.floor(pixIdx / width);
    const y = topOrigin ? (height - 1 - rawY) : rawY;
    const dst = (y * width + x) * 4;
    rgba[dst] = r;
    rgba[dst + 1] = g;
    rgba[dst + 2] = b;
    rgba[dst + 3] = a;
  };

  let p = 0;
  if (imageType === 2) {
    while (p < totalPixels && src + bytesPerPixel <= bytes.length) {
      const b = bytes[src];
      const g = bytes[src + 1];
      const r = bytes[src + 2];
      const a = bytesPerPixel === 4 ? bytes[src + 3] : 255;
      src += bytesPerPixel;
      writePixel(p++, b, g, r, a);
    }
  } else {
    // RLE compressed TGA
    while (p < totalPixels && src < bytes.length) {
      const hdr = bytes[src++];
      const count = (hdr & 0x7f) + 1;
      if (hdr & 0x80) {
        if (src + bytesPerPixel > bytes.length) break;
        const b = bytes[src];
        const g = bytes[src + 1];
        const r = bytes[src + 2];
        const a = bytesPerPixel === 4 ? bytes[src + 3] : 255;
        src += bytesPerPixel;
        for (let k = 0; k < count && p < totalPixels; k++) {
          writePixel(p++, b, g, r, a);
        }
      } else {
        for (let k = 0; k < count && p < totalPixels && src + bytesPerPixel <= bytes.length; k++) {
          const b = bytes[src];
          const g = bytes[src + 1];
          const r = bytes[src + 2];
          const a = bytesPerPixel === 4 ? bytes[src + 3] : 255;
          src += bytesPerPixel;
          writePixel(p++, b, g, r, a);
        }
      }
    }
  }

  const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
    return decodeTgaTexture(bytes, pixelArt);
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

function buildZipLookup(zipFiles) {
  const lowerMap = new Map();
  const baseMap = new Map();
  for (const [path, data] of zipFiles.entries()) {
    const norm = path.replace(/\\/g, "/").replace(/^\.?\//, "");
    const low = norm.toLowerCase();
    lowerMap.set(low, { path: norm, data });
    const base = low.split("/").pop();
    if (base && !baseMap.has(base)) {
      baseMap.set(base, { path: norm, data });
    }
  }
  return {
    find(relPath, baseDir = "") {
      if (!relPath) return null;
      const clean = String(relPath).replace(/\\/g, "/").replace(/^\.?\//, "");
      const candidates = [];
      if (baseDir) {
        candidates.push((baseDir + "/" + clean).replace(/\/+/g, "/").toLowerCase());
      }
      candidates.push(clean.toLowerCase());
      for (const c of candidates) {
        if (lowerMap.has(c)) return lowerMap.get(c);
      }
      const base = clean.toLowerCase().split("/").pop();
      if (base && baseMap.has(base)) return baseMap.get(base);
      return null;
    }
  };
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
  u8() { const v = this.view.getUint8(this.pos); this.pos += 1; return v; }
  i8() { const v = this.view.getInt8(this.pos); this.pos += 1; return v; }
  u16() { const v = this.view.getUint16(this.pos, true); this.pos += 2; return v; }
  i16() { const v = this.view.getInt16(this.pos, true); this.pos += 2; return v; }
  u32() { const v = this.view.getUint32(this.pos, true); this.pos += 4; return v; }
  i32() { const v = this.view.getInt32(this.pos, true); this.pos += 4; return v; }
  f32() { const v = this.view.getFloat32(this.pos, true); this.pos += 4; return v; }
  skip(n) { this.pos += n; }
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
    const slice = this.bytes.subarray(this.pos, this.pos + byteLen);
    this.pos += byteLen;
    return new TextDecoder(encoding === 1 ? "utf-8" : "utf-16le").decode(slice);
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
  // globals[6] = morphIdxSize, globals[7] = rigidIdxSize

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
      b0 = Math.max(0, r.idxSigned(boneIdxSize));
    } else if (wType === 1) {
      // BDEF2
      b0 = Math.max(0, r.idxSigned(boneIdxSize));
      b1 = Math.max(0, r.idxSigned(boneIdxSize));
      w0 = r.f32();
      w1 = 1 - w0;
    } else if (wType === 2 || wType === 4) {
      // BDEF4 / QDEF
      b0 = Math.max(0, r.idxSigned(boneIdxSize));
      b1 = Math.max(0, r.idxSigned(boneIdxSize));
      b2 = Math.max(0, r.idxSigned(boneIdxSize));
      b3 = Math.max(0, r.idxSigned(boneIdxSize));
      w0 = r.f32();
      w1 = r.f32();
      w2 = r.f32();
      w3 = r.f32();
      const sum = w0 + w1 + w2 + w3;
      if (sum > 1e-5) {
        w0 /= sum; w1 /= sum; w2 /= sum; w3 /= sum;
      } else {
        w0 = 1; w1 = w2 = w3 = 0;
      }
    } else if (wType === 3) {
      // SDEF (degrades cleanly to BDEF2 weights)
      b0 = Math.max(0, r.idxSigned(boneIdxSize));
      b1 = Math.max(0, r.idxSigned(boneIdxSize));
      w0 = r.f32();
      w1 = 1 - w0;
      r.skip(36); // C, R0, R1 vec3s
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

  // Resolve textures when imported via ZIP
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
    const mat = new THREE.MeshStandardMaterial({
      name: matNameJP || `mat_${i}`,
      color: new THREE.Color(
        Math.min(1, Math.max(0, dr)),
        Math.min(1, Math.max(0, dg)),
        Math.min(1, Math.max(0, db))
      ),
      map: map || null,
      roughness: 0.72,
      metalness: 0.04,
      transparent: da < 0.99 || Boolean(map),
      opacity: Math.min(1, Math.max(0, da)),
      alphaTest: map ? 0.08 : 0,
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

    // Inherit rotation / translation
    if ((flags & 0x0100) || (flags & 0x0200)) {
      r.idxSigned(boneIdxSize);
      r.f32();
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

  const matArg = materials.length === 1 ? materials[0] : (materials.length > 1 ? materials : new THREE.MeshStandardMaterial({ color: 0xd8d3ca, roughness: 0.72 }));

  if (boneSpecs.length > 0) {
    // Clamp skin indices to valid bone range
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

    const rootBones = [];
    for (let i = 0; i < boneSpecs.length; i++) {
      const spec = boneSpecs[i];
      const bone = bones[i];
      if (spec.parentIdx >= 0 && spec.parentIdx < bones.length && spec.parentIdx !== i) {
        const parentSpec = boneSpecs[spec.parentIdx];
        bone.position.copy(spec.worldPos).sub(parentSpec.worldPos);
        bones[spec.parentIdx].add(bone);
      } else {
        bone.position.copy(spec.worldPos);
        rootBones.push(bone);
      }
    }

    const mesh = new THREE.SkinnedMesh(geo, matArg);
    mesh.name = "PMXMesh";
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

function setFaceUv(uvAttr, faceIndex, u0, v0, u1, v1, texW, texH) {
  // Three.js BoxGeometry face vertex order per face (4 vertices):
  // 0: top-left, 1: top-right, 2: bottom-left, 3: bottom-right
  const a = u0 / texW;
  const b = u1 / texW;
  const top = 1 - v0 / texH;
  const bot = 1 - v1 / texH;
  const base = faceIndex * 4;
  uvAttr.setXY(base + 0, a, top);
  uvAttr.setXY(base + 1, b, top);
  uvAttr.setXY(base + 2, a, bot);
  uvAttr.setXY(base + 3, b, bot);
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

  // Three.js BoxGeometry face indices:
  // 0: +X (east), 1: -X (west), 2: +Y (up), 3: -Y (down), 4: +Z (south), 5: -Z (north)
  if (Array.isArray(uv) && uv.length >= 2) {
    const u = Number(uv[0]) || 0;
    const v = Number(uv[1]) || 0;
    const w = Math.floor(Math.abs(Number(size[0]) || 0));
    const h = Math.floor(Math.abs(Number(size[1]) || 0));
    const d = Math.floor(Math.abs(Number(size[2]) || 0));

    if (mirror) {
      // Mirrored box UV swaps east/west and flips horizontal U
      setFaceUv(uvAttr, 0, u + d, v + d, u, v + d + h, texW, texH);
      setFaceUv(uvAttr, 1, u + d + w + d, v + d, u + d + w, v + d + h, texW, texH);
      setFaceUv(uvAttr, 2, u + d + w, v, u + d, v + d, texW, texH);
      setFaceUv(uvAttr, 3, u + d + w + w, v + d, u + d + w, v, texW, texH);
      setFaceUv(uvAttr, 5, u + d + w, v + d, u + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 4, u + d + w + d + w, v + d, u + d + w + d, v + d + h, texW, texH);
    } else {
      setFaceUv(uvAttr, 0, u + d + w, v + d, u + d + w + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 1, u, v + d, u + d, v + d + h, texW, texH);
      setFaceUv(uvAttr, 2, u + d, v, u + d + w, v + d, texW, texH);
      setFaceUv(uvAttr, 3, u + d + w, v + d, u + d + w + w, v, texW, texH);
      setFaceUv(uvAttr, 5, u + d, v + d, u + d + w, v + d + h, texW, texH);
      setFaceUv(uvAttr, 4, u + d + w + d, v + d, u + d + w + d + w, v + d + h, texW, texH);
    }
    uvAttr.needsUpdate = true;
  } else if (uv && typeof uv === "object") {
    // Per-face UV map: { north, south, east, west, up, down }
    const faceMap = [
      ["east", 0],
      ["west", 1],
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
      setFaceUv(uvAttr, faceIdx, fu, fv, fu + fw, fv + fh, texW, texH);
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
    transparent: Boolean(texture),
    side: THREE.DoubleSide
  });

  // Rotate whole model 180 deg around Y so Bedrock's front (-Z) faces chi3d camera (+Z)
  const root = new THREE.Group();
  root.name = "BedrockYsmModel";
  const orientGroup = new THREE.Group();
  orientGroup.rotation.y = Math.PI;
  root.add(orientGroup);

  const boneMap = new Map();
  const pivotMap = new Map();

  for (const bd of boneDefs) {
    const name = String(bd.name || "bone");
    const pivot = Array.isArray(bd.pivot) ? bd.pivot : [0, 0, 0];
    const pVec = new THREE.Vector3(
      (Number(pivot[0]) || 0) / 16,
      (Number(pivot[1]) || 0) / 16,
      (Number(pivot[2]) || 0) / 16
    );
    const bone = new THREE.Bone();
    bone.name = name;
    bone.rotation.order = "ZYX";
    if (Array.isArray(bd.rotation)) {
      bone.rotation.set(
        (Number(bd.rotation[0]) || 0) * DEG2RAD,
        -(Number(bd.rotation[1]) || 0) * DEG2RAD,
        -(Number(bd.rotation[2]) || 0) * DEG2RAD
      );
    }
    boneMap.set(name, { bone, def: bd, pivot: pVec });
    pivotMap.set(name, pVec);
  }

  // Link parent-child hierarchy & local positions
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
    for (const c of cubes) {
      if (!Array.isArray(c.origin) || !Array.isArray(c.size)) continue;
      const geo = buildBedrockCubeGeometry(c, texW, texH, bd.mirror);
      const mesh = new THREE.Mesh(geo, mat);

      const cx = (Number(c.origin[0]) + Number(c.size[0]) * 0.5) / 16;
      const cy = (Number(c.origin[1]) + Number(c.size[1]) * 0.5) / 16;
      const cz = (Number(c.origin[2]) + Number(c.size[2]) * 0.5) / 16;

      if (Array.isArray(c.rotation) && (c.rotation[0] || c.rotation[1] || c.rotation[2])) {
        const cPivot = Array.isArray(c.pivot)
          ? new THREE.Vector3(c.pivot[0] / 16, c.pivot[1] / 16, c.pivot[2] / 16)
          : pivot.clone();
        const holder = new THREE.Group();
        holder.position.copy(cPivot).sub(pivot);
        holder.rotation.order = "ZYX";
        holder.rotation.set(
          (Number(c.rotation[0]) || 0) * DEG2RAD,
          -(Number(c.rotation[1]) || 0) * DEG2RAD,
          -(Number(c.rotation[2]) || 0) * DEG2RAD
        );
        mesh.position.set(cx - cPivot.x, cy - cPivot.y, cz - cPivot.z);
        holder.add(mesh);
        bone.add(holder);
      } else {
        mesh.position.set(cx - pivot.x, cy - pivot.y, cz - pivot.z);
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
// 5. ZIP AUTO-DISPATCHER (MMD PMX / YSM PACK / GLB / OBJ)
// ============================================================

function pickBestYsmGeoAndTexture(zipFiles, lookup) {
  let ysmMeta = null;
  let ysmBaseDir = "";
  for (const [path, data] of zipFiles.entries()) {
    const low = path.toLowerCase();
    if (low === "ysm.json" || low.endsWith("/ysm.json")) {
      try {
        ysmMeta = JSON.parse(new TextDecoder("utf-8").decode(data));
        const idx = path.lastIndexOf("/");
        ysmBaseDir = idx >= 0 ? path.slice(0, idx) : "";
        break;
      } catch (_) {}
    }
  }

  let geoJson = null;
  let geoPath = "";
  let texEntry = null;

  // Try ysm.json pointers first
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
      const hit = lookup.find(cand, ysmBaseDir);
      if (hit) {
        try {
          const parsed = JSON.parse(new TextDecoder("utf-8").decode(hit.data));
          if (extractBedrockGeometryDef(parsed)) {
            geoJson = parsed;
            geoPath = hit.path;
            break;
          }
        } catch (_) {}
      }
    }

    // Try texture list from ysm.json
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
      const hit = lookup.find(tc, ysmBaseDir);
      if (hit) {
        texEntry = hit;
        break;
      }
    }
  }

  // Fallback: scan all .json files for Bedrock geometry (prefer main.json / *.geo.json)
  if (!geoJson) {
    const jsonPaths = Array.from(zipFiles.keys())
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
        const parsed = JSON.parse(new TextDecoder("utf-8").decode(zipFiles.get(p)));
        if (extractBedrockGeometryDef(parsed)) {
          geoJson = parsed;
          geoPath = p;
          break;
        }
      } catch (_) {}
    }
  }

  // Fallback texture: first .png in textures/ or root
  if (!texEntry) {
    const pngPaths = Array.from(zipFiles.keys())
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
    if (pngPaths.length > 0) {
      texEntry = { path: pngPaths[0], data: zipFiles.get(pngPaths[0]) };
    }
  }

  return { geoJson, geoPath, texEntry };
}

export async function parseZipModelBuffer(arrayBuffer, fallbackLoader) {
  const zipFiles = await parseZipArchive(arrayBuffer);
  if (zipFiles.size === 0) {
    throw new Error("ZIP 压缩包内为空");
  }
  const lookup = buildZipLookup(zipFiles);

  // 1. Check for MMD .pmx inside ZIP
  const pmxPaths = Array.from(zipFiles.keys())
    .filter((p) => p.toLowerCase().endsWith(".pmx"))
    .sort((a, b) => a.length - b.length);
  if (pmxPaths.length > 0) {
    const pmxPath = pmxPaths[0];
    const pmxBytes = zipFiles.get(pmxPath);
    const baseDir = pmxPath.includes("/") ? pmxPath.slice(0, pmxPath.lastIndexOf("/")) : "";
    const texCache = new Map();
    const resolveTex = async (relPath) => {
      const hit = lookup.find(relPath, baseDir);
      if (!hit) return null;
      if (texCache.has(hit.path)) return texCache.get(hit.path);
      const tex = await decodeTextureFromBytes(hit.data, hit.path, { pixelArt: false, flipY: true });
      texCache.set(hit.path, tex);
      return tex;
    };
    const exactBuf = pmxBytes.buffer.slice(pmxBytes.byteOffset, pmxBytes.byteOffset + pmxBytes.byteLength);
    return await parsePmxBuffer(exactBuf, resolveTex);
  }

  // 2. Check for unencrypted YSM / Bedrock geometry inside ZIP
  const ysmPick = pickBestYsmGeoAndTexture(zipFiles, lookup);
  if (ysmPick.geoJson) {
    const tex = ysmPick.texEntry
      ? await decodeTextureFromBytes(ysmPick.texEntry.data, ysmPick.texEntry.path, { pixelArt: true, flipY: true })
      : null;
    return parseBedrockGeoJson(ysmPick.geoJson, tex);
  }

  // 3. Check for .glb / .vrm / .obj inside ZIP
  for (const ext of [".glb", ".vrm", ".obj"]) {
    const hitPath = Array.from(zipFiles.keys()).find((p) => p.toLowerCase().endsWith(ext));
    if (hitPath && typeof fallbackLoader === "function") {
      const data = zipFiles.get(hitPath);
      const exactBuf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      return await fallbackLoader(hitPath, exactBuf);
    }
  }

  throw new Error("ZIP 内未找到 .pmx、YSM/Bedrock 几何体或 .glb/.vrm/.obj 模型");
}
