// chi3d (xnye.chi3d) - Shared math, encoding, UTF-8 byte budget, and skeleton constants.

export function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

const _utf8Encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

/** Exact UTF-8 byte length (matches ReveriePaint host store.set 8 KiB / 64 KiB limits). */
export function utf8ByteLength(str) {
  const s = String(str ?? "");
  if (_utf8Encoder) return _utf8Encoder.encode(s).length;
  // Pure JS fallback
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function bytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunkSize = 0x4000;
  let binary = "";
  for (let i = 0; i < u8.length; i += chunkSize) {
    const slice = u8.subarray(i, Math.min(i + chunkSize, u8.length));
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

export function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function base64ToArrayBuffer(b64) {
  return base64ToUint8Array(b64).buffer;
}

/**
 * Canonical 6.5-head skeleton proportions shared by mannequin.js, scene.js, and pose-icons.js.
 */
export const H65_SKELETON = Object.freeze({
  pelvisY: 0.90,
  pelvisH: 0.145,
  torsoH: 0.37,
  chestBaseFrac: 0.38,
  shoulderYFrac: 0.50,
  neckH: 0.072,
  headH: 0.242,
  shoulderX: 0.175,
  hipX: 0.088,
  armUpper: 0.254,
  armLower: 0.226,
  handLen: 0.148,
  thighLen: 0.37,
  shinLen: 0.36,
  footH: 0.068,
  footLen: 0.195
});

/**
 * Compute clavicle elevation & inward protraction offset for shoulder shrug degrees (-20..35).
 */
export function computeShrugOffset(shrugDeg, sideSign, torsoScale = 1) {
  const s = clamp(Number(shrugDeg) || 0, -20, 35);
  const sc = Math.max(0.55, Number(torsoScale) || 1);
  const dy = s >= 0
    ? (s / 35) * 0.068 * sc
    : (s / 20) * 0.024 * sc;
  const dx = s >= 0 ? -sideSign * (s / 35) * 0.015 * sc : 0;
  const dz = s >= 0 ? (s / 35) * 0.022 * sc : (s / 20) * 0.008 * sc;
  return { dx, dy, dz };
}
