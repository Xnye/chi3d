// chi3d (xnye.chi3d) - Cloth & Folds Workshop v3
// Substepped XPBD cloth engine with inextensible warp/weft stretch, Long-Range Attachments (LRA),
// soft bias shear, exact signed dihedral-angle bending (supports pressed knife-pleat rest angles),
// aerodynamic wind & normal-dependent drag, edge-midpoint anti-poke-through collision against
// spheres/capsules/rounded-SDF boxes, spatial-hash self-collision, kinematic collider sweeping,
// true Z-fold knife pleats, and physically-shaded sheen + Fold-AO + crisp valley creases.

import * as THREE from "./vendor/three.module.min.js";

const DEG2RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const SUBSTEPS = 4;

export const CLOTH_PRESETS = [
  {
    id: "pleat_skirt",
    name: "百褶裙",
    short: "百褶裙",
    desc: "真折刀褶 · 百褶/风琴褶",
    kind: "skirt",
    p1: { label: "裙长", unit: "%", min: 25, max: 100, step: 1, default: 54 },
    p2: { label: "折痕锐度", unit: "%", min: 15, max: 100, step: 1, default: 82 },
    defaultInner: "stride",
    defaultInnerParam: 38,
    defaultFloor: "ground",
    defaultFloorHeight: 0,
    defaultSlack: 48,
    defaultWind: 0,
    defaultWindAz: 40,
    defaultGravity: 100,
    camTheta: 0.44,
    camPhi: 1.38
  },
  {
    id: "flare_skirt",
    name: "伞裙摆",
    short: "伞裙摆",
    desc: "A字大摆 · 落地堆褶",
    kind: "skirt",
    p1: { label: "裙长", unit: "%", min: 28, max: 100, step: 1, default: 82 },
    p2: { label: "裙摆张度", unit: "%", min: 20, max: 100, step: 1, default: 74 },
    defaultInner: "legs",
    defaultInnerParam: 50,
    defaultFloor: "ground",
    defaultFloorHeight: 0,
    defaultSlack: 56,
    defaultWind: 0,
    defaultWindAz: 45,
    defaultGravity: 100,
    camTheta: 0.42,
    camPhi: 1.36
  },
  {
    id: "ruffle_edge",
    name: "荷叶曲边",
    short: "荷叶曲边",
    desc: "高密波浪曲边 · 伞状垂边",
    kind: "drape",
    p1: { label: "曲边褶密", unit: "%", min: 20, max: 100, step: 1, default: 74 },
    p2: { label: "垂边宽幅", unit: "%", min: 30, max: 100, step: 1, default: 68 },
    defaultInner: "sphere",
    defaultInnerParam: 45,
    defaultFloor: "none",
    defaultFloorHeight: 0,
    defaultSlack: 54,
    defaultWind: 0,
    defaultWindAz: 35,
    defaultGravity: 100,
    camTheta: 0.48,
    camPhi: 1.24
  },
  {
    id: "sleeve_bend",
    name: "弯管袖裤",
    short: "弯管袖裤",
    desc: "肘膝挤压 · 螺旋褶",
    kind: "limb",
    p1: { label: "弯曲角", unit: "°", min: 0, max: 125, step: 1, default: 68 },
    p2: { label: "袖管宽松", unit: "%", min: 15, max: 100, step: 1, default: 58 },
    defaultInner: "limb",
    defaultInnerParam: 50,
    defaultFloor: "none",
    defaultFloorHeight: 0,
    defaultSlack: 56,
    defaultWind: 0,
    defaultWindAz: 30,
    defaultGravity: 100,
    camTheta: 0.42,
    camPhi: 1.42
  },
  {
    id: "ruffle_strip",
    name: "抽褶花边",
    short: "抽褶花边",
    desc: "荷叶花边带 · 波浪蕾丝",
    kind: "drape",
    p1: { label: "抽褶倍率", unit: "%", min: 20, max: 100, step: 1, default: 74 },
    p2: { label: "花边宽幅", unit: "%", min: 30, max: 100, step: 1, default: 62 },
    defaultInner: "none",
    defaultInnerParam: 50,
    defaultFloor: "none",
    defaultFloorHeight: 0,
    defaultSlack: 52,
    defaultWind: 0,
    defaultWindAz: 20,
    defaultGravity: 100,
    camTheta: 0.28,
    camPhi: 1.38
  },
  {
    id: "cape_wind",
    name: "迎风披风",
    short: "迎风披风",
    desc: "飘动褶 · 大衣长摆",
    kind: "drape",
    p1: { label: "披风长度", unit: "%", min: 35, max: 100, step: 1, default: 78 },
    p2: { label: "下摆宽窄", unit: "%", min: 25, max: 100, step: 1, default: 64 },
    defaultInner: "pillar",
    defaultInnerParam: 50,
    defaultFloor: "ground",
    defaultFloorHeight: 0,
    defaultSlack: 52,
    defaultWind: 0,
    defaultWindAz: 55,
    defaultGravity: 100,
    camTheta: 0.62,
    camPhi: 1.38
  },
  {
    id: "drape_two",
    name: "双点兜布",
    short: "双点兜布",
    desc: "兜布褶 · 0%为单点吊挂",
    kind: "drape",
    p1: { label: "钉距收紧", unit: "%", min: 0, max: 94, step: 1, default: 56 },
    p2: { label: "垂坠长度", unit: "%", min: 35, max: 100, step: 1, default: 68 },
    defaultInner: "none",
    defaultInnerParam: 50,
    defaultFloor: "none",
    defaultFloorHeight: 0,
    defaultSlack: 55,
    defaultWind: 0,
    defaultWindAz: 25,
    defaultGravity: 100,
    camTheta: 0.30,
    camPhi: 1.46
  },
  {
    id: "sphere_wrap",
    name: "球面披覆",
    short: "球面披覆",
    desc: "顶起包裹 · 边缘波浪",
    kind: "drape",
    p1: { label: "悬垂余量", unit: "%", min: 30, max: 100, step: 1, default: 72 },
    p2: { label: "圆角收边", unit: "%", min: 0, max: 100, step: 1, default: 35 },
    defaultInner: "sphere",
    defaultInnerParam: 55,
    defaultFloor: "none",
    defaultFloorHeight: 0,
    defaultSlack: 50,
    defaultWind: 0,
    defaultWindAz: 40,
    defaultGravity: 100,
    camTheta: 0.46,
    camPhi: 1.24
  }
];

export const CLOTH_PRESET_MAP = Object.create(null);
for (const p of CLOTH_PRESETS) CLOTH_PRESET_MAP[p.id] = p;

export const CLOTH_INNER_OPTIONS = {
  skirt: [
    { id: "none", name: "无", paramLabel: "内衬微调", paramUnit: "%", paramMin: 0, paramMax: 100, disabled: true },
    { id: "legs", name: "双腿", paramLabel: "站姿腿距", paramUnit: "%", paramMin: 15, paramMax: 100 },
    { id: "stride", name: "迈步", paramLabel: "迈步角", paramUnit: "°", paramMin: 0, paramMax: 58 },
    { id: "crinoline", name: "裙撑", paramLabel: "蓬松撑度", paramUnit: "%", paramMin: 20, paramMax: 100 }
  ],
  drape: [
    { id: "none", name: "无", paramLabel: "遮蔽微调", paramUnit: "%", paramMin: 0, paramMax: 100, disabled: true },
    { id: "sphere", name: "球顶", paramLabel: "球体尺寸", paramUnit: "%", paramMin: 20, paramMax: 100 },
    { id: "pillar", name: "立柱", paramLabel: "立柱粗细", paramUnit: "%", paramMin: 20, paramMax: 100 },
    { id: "ramp", name: "斜台", paramLabel: "台面高度", paramUnit: "%", paramMin: 10, paramMax: 100 }
  ],
  limb: [
    { id: "limb", name: "标准", paramLabel: "肢体粗细", paramUnit: "%", paramMin: 20, paramMax: 100 },
    { id: "thick", name: "粗臂", paramLabel: "肢体粗细", paramUnit: "%", paramMin: 20, paramMax: 100 },
    { id: "slim", name: "细臂", paramLabel: "肢体粗细", paramUnit: "%", paramMin: 20, paramMax: 100 },
    { id: "none", name: "无", paramLabel: "肢体粗细", paramUnit: "%", paramMin: 20, paramMax: 100, disabled: true }
  ]
};

export const CLOTH_FLOOR_MODES = [
  { id: "none", name: "悬空" },
  { id: "ground", name: "地面" },
  { id: "step", name: "台阶" }
];

export const CLOTH_PROP_VIS = [
  { id: "solid", name: "实体" },
  { id: "ghost", name: "半透" },
  { id: "hidden", name: "隐身" }
];

// Physically calibrated XPBD material parameters:
// All woven fabrics are nearly inextensible along warp/weft (tiny stretchAlpha),
// differ strongly in bias shear (shearAlpha) & dihedral bending resistance (bendAlpha),
// and carry distinct optical roughness / fabric sheen.
export const CLOTH_FABRICS = [
  {
    id: "silk",
    name: "丝绸",
    stretchAlpha: 2.5e-7,
    shearAlpha: 4.8e-4,    // Fluid bias drape -> delicate fine ripples
    bendAlpha: 1.35,       // Very supple bending
    bendPasses: 1,
    airDrag: 2.6,
    normalDrag: 3.4,
    gravity: 6.4,
    windMul: 1.48,
    bodyFriction: 0.18,
    floorFriction: 0.56,
    roughness: 0.42,
    sheen: 0.56,
    sheenRoughness: 0.40,
    aoDepth: 0.26,
    creaseAngle: 0.54
  },
  {
    id: "cotton",
    name: "棉布",
    stretchAlpha: 1.0e-7,
    shearAlpha: 1.0e-4,    // Crisp everyday woven cotton (no longer mushy!)
    bendAlpha: 0.22,       // Lively medium-crisp folds
    bendPasses: 1,
    airDrag: 2.2,
    normalDrag: 2.7,
    gravity: 7.8,
    windMul: 1.0,
    bodyFriction: 0.28,
    floorFriction: 0.64,
    roughness: 0.84,
    sheen: 0.20,
    sheenRoughness: 0.82,
    aoDepth: 0.26,
    creaseAngle: 0.48
  },
  {
    id: "canvas",
    name: "厚布",
    stretchAlpha: 0.5e-7,
    shearAlpha: 3.0e-5,    // Structured heavy wool / denim bias
    bendAlpha: 0.062,      // Bold broad sculptural folds
    bendPasses: 2,
    airDrag: 2.0,
    normalDrag: 2.2,
    gravity: 9.0,
    windMul: 0.58,
    bodyFriction: 0.36,
    floorFriction: 0.72,
    roughness: 0.92,
    sheen: 0.10,
    sheenRoughness: 0.92,
    aoDepth: 0.26,
    creaseAngle: 0.42
  },
  {
    id: "stiff",
    name: "硬挺",
    stretchAlpha: 0.3e-7,
    shearAlpha: 1.5e-5,    // Starched uniform / leather / sculptural heavy cloak
    bendAlpha: 0.030,      // Strong bending resistance -> bold angular folds that still drape cleanly!
    bendPasses: 2,
    airDrag: 2.1,
    normalDrag: 2.0,
    gravity: 8.8,
    windMul: 0.42,
    bodyFriction: 0.38,
    floorFriction: 0.74,
    roughness: 0.88,
    sheen: 0.06,
    sheenRoughness: 0.90,
    aoDepth: 0.28,
    creaseAngle: 0.36
  }
];

export const CLOTH_FABRIC_MAP = Object.create(null);
for (const f of CLOTH_FABRICS) CLOTH_FABRIC_MAP[f.id] = f;

// Geometric form / fold-structure styles (purely geometry & normals; orthogonal to clay/toon/wireframe shading!):
// - natural (自然): full physical fine fold detail
// - simple  (简洁): denoised clean macro-folds ("去碎褶留大褶", minimalist anime/illustration silhouette)
// - planar  (块面): sculptural 26-plane Asaro block-out (angular, slightly abstract planes)
export const CLOTH_STYLES = [
  { id: "natural", name: "自然", desc: "完整物理细腻褶皱曲面", bendMul: 1.0, aoMul: 1.0, sheenMul: 1.0 },
  { id: "simple", name: "简洁", desc: "去碎褶留大褶，干净简洁的衣褶几何轮廓", bendMul: 0.68, aoMul: 1.18, sheenMul: 0.65 },
  { id: "planar", name: "块面", desc: "艺用雕塑块面切分，棱角分明略抽象", bendMul: 0.62, aoMul: 1.50, sheenMul: 0.0 }
];

export const CLOTH_STYLE_MAP = Object.create(null);
for (const s of CLOTH_STYLES) CLOTH_STYLE_MAP[s.id] = s;

// Precomputed 26 architectural sculptural plane normals (rhombicuboctahedron / Asaro block-out directions:
// 6 cardinal + 12 edge-diagonals + 8 corner-diagonals) for organic, non-grid-mosaic planar cloth shading!
const SCULPT_PLANES_26 = (() => {
  const dirs = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const len = Math.hypot(x, y, z);
        dirs.push(x / len, y / len, z / len);
      }
    }
  }
  return new Float32Array(dirs);
})();

// Snap a smooth unit normal cleanly toward sculptural architectural planes via sharp soft-argmax.
// Follows the true 3D diagonal flow of folds with ZERO UV-grid checkerboard artifacts!
function quantizeSculptNormal(nx, ny, nz, beta, blend, out, outIdx) {
  const planes = SCULPT_PLANES_26;
  const count = 26;
  let maxDot = -2;
  for (let k = 0; k < count; k++) {
    const k3 = k * 3;
    const d = nx * planes[k3] + ny * planes[k3 + 1] + nz * planes[k3 + 2];
    if (d > maxDot) maxDot = d;
  }
  let sx = 0, sy = 0, sz = 0;
  for (let k = 0; k < count; k++) {
    const k3 = k * 3;
    const d = nx * planes[k3] + ny * planes[k3 + 1] + nz * planes[k3 + 2];
    const diff = d - maxDot;
    if (diff < -0.55) continue; // exp(beta * -0.55) is negligible -> fast skip!
    const w = Math.exp(beta * diff);
    sx += planes[k3] * w;
    sy += planes[k3 + 1] * w;
    sz += planes[k3 + 2] * w;
  }
  const sLen = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
  sx /= sLen; sy /= sLen; sz /= sLen;

  const rx = nx + (sx - nx) * blend;
  const ry = ny + (sy - ny) * blend;
  const rz = nz + (sz - nz) * blend;
  const rLen = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
  out[outIdx] = rx / rLen;
  out[outIdx + 1] = ry / rLen;
  out[outIdx + 2] = rz / rLen;
}

export const CLOTH_PATTERNS = [
  { id: "plain", name: "素白" },
  { id: "stripe", name: "条纹" },
  { id: "plaid", name: "格纹" }
];

export const CLOTH_PATTERN_MAP = Object.create(null);
for (const p of CLOTH_PATTERNS) CLOTH_PATTERN_MAP[p.id] = p;

export function getClothPresetDef(presetId) {
  if (presetId === "skirt_sway") return CLOTH_PRESET_MAP.flare_skirt;
  if (presetId === "hang_one") return CLOTH_PRESET_MAP.drape_two;
  return CLOTH_PRESET_MAP[presetId] || CLOTH_PRESETS[0];
}

export function getClothInnerOptions(presetId) {
  const def = getClothPresetDef(presetId);
  return CLOTH_INNER_OPTIONS[def.kind] || CLOTH_INNER_OPTIONS.drape;
}

export function getClothInnerDef(presetId, innerId) {
  const list = getClothInnerOptions(presetId);
  return list.find((o) => o.id === innerId) || list[0];
}

export function getDefaultClothState(presetId = "pleat_skirt") {
  const def = getClothPresetDef(presetId);
  return {
    preset: def.id,
    fabric: "cotton",
    style: "simple",
    pattern: "plain",
    propVis: "solid",
    showCrease: true,
    frozen: false,
    p1: def.p1.default,
    p2: def.p2.default,
    innerObstacle: def.defaultInner,
    innerParam: def.defaultInnerParam,
    floorMode: def.defaultFloor,
    floorHeight: def.defaultFloorHeight,
    wind: def.defaultWind,
    windAz: def.defaultWindAz,
    slack: def.defaultSlack,
    gravity: def.defaultGravity
  };
}

export function normalizeClothState(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const def = getClothPresetDef(src.preset);
  const clamp = (v, lo, hi, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  };

  const innerList = getClothInnerOptions(def.id);
  const innerId = innerList.some((o) => o.id === src.innerObstacle)
    ? src.innerObstacle
    : def.defaultInner;
  const innerDef = innerList.find((o) => o.id === innerId) || innerList[0];

  let propVis = "solid";
  if (src.propVis === "solid" || src.propVis === "ghost" || src.propVis === "hidden") {
    propVis = src.propVis;
  } else if (src.showProp === false) {
    propVis = "hidden";
  }

  const rawP1 = src.p1 !== undefined ? src.p1 : src.shapeParam;
  const floorMode = CLOTH_FLOOR_MODES.some((f) => f.id === src.floorMode)
    ? src.floorMode
    : def.defaultFloor;

  // Backwards compatibility for legacy style ids
  let rawStyle = src.style;
  if (rawStyle === "anime" || rawStyle === "crisp") rawStyle = "simple";
  else if (rawStyle === "soft") rawStyle = "natural";

  return {
    preset: def.id,
    fabric: CLOTH_FABRIC_MAP[src.fabric] ? src.fabric : "cotton",
    style: CLOTH_STYLE_MAP[rawStyle] ? rawStyle : "simple",
    pattern: CLOTH_PATTERN_MAP[src.pattern] ? src.pattern : "plain",
    propVis,
    showCrease: typeof src.showCrease === "boolean" ? src.showCrease : true,
    frozen: typeof src.frozen === "boolean" ? src.frozen : false,
    p1: clamp(rawP1, def.p1.min, def.p1.max, def.p1.default),
    p2: clamp(src.p2, def.p2.min, def.p2.max, def.p2.default),
    innerObstacle: innerId,
    innerParam: clamp(src.innerParam, innerDef.paramMin, innerDef.paramMax, def.defaultInnerParam),
    floorMode,
    floorHeight: clamp(src.floorHeight, 0, 100, def.defaultFloorHeight),
    wind: clamp(src.wind, 0, 100, def.defaultWind),
    windAz: clamp(src.windAz, -180, 180, def.defaultWindAz),
    slack: clamp(src.slack, 0, 100, def.defaultSlack),
    gravity: clamp(src.gravity, 30, 150, def.defaultGravity)
  };
}

function hashNoise(i, j, seed = 1) {
  const s = Math.sin(i * 12.9898 + j * 78.233 + seed * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function moveToward(cur, target, maxDelta) {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + (d > 0 ? maxDelta : -maxDelta);
}

// ---- Procedural Weave Textures ----

function createPatternTextures(maxAniso = 4) {
  if (typeof document === "undefined") {
    return { plain: null, stripe: null, plaid: null };
  }
  const aniso = Math.max(1, Math.min(4, maxAniso || 1));

  const stripeCanvas = document.createElement("canvas");
  stripeCanvas.width = 256;
  stripeCanvas.height = 256;
  const sCtx = stripeCanvas.getContext("2d");
  sCtx.fillStyle = "#f6f2eb";
  sCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    sCtx.fillStyle = "#87a4be";
    sCtx.fillRect(x, 0, 8, 256);
    sCtx.fillStyle = "#b9cada";
    sCtx.fillRect(x + 12, 0, 2, 256);
  }
  const stripeTex = new THREE.CanvasTexture(stripeCanvas);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  stripeTex.wrapS = THREE.RepeatWrapping;
  stripeTex.wrapT = THREE.RepeatWrapping;
  stripeTex.repeat.set(3, 2.5);
  stripeTex.anisotropy = aniso;
  stripeTex.needsUpdate = true;

  const plaidCanvas = document.createElement("canvas");
  plaidCanvas.width = 256;
  plaidCanvas.height = 256;
  const pCtx = plaidCanvas.getContext("2d");
  pCtx.fillStyle = "#f5f1ea";
  pCtx.fillRect(0, 0, 256, 256);
  pCtx.fillStyle = "rgba(114, 153, 184, 0.34)";
  for (let i = 0; i < 256; i += 64) {
    pCtx.fillRect(i, 0, 26, 256);
    pCtx.fillRect(0, i, 256, 26);
  }
  pCtx.fillStyle = "rgba(74, 108, 138, 0.38)";
  for (let i = 0; i < 256; i += 64) {
    pCtx.fillRect(i + 44, 0, 3, 256);
    pCtx.fillRect(0, i + 44, 256, 3);
  }
  const plaidTex = new THREE.CanvasTexture(plaidCanvas);
  plaidTex.colorSpace = THREE.SRGBColorSpace;
  plaidTex.wrapS = THREE.RepeatWrapping;
  plaidTex.wrapT = THREE.RepeatWrapping;
  plaidTex.repeat.set(3, 2.5);
  plaidTex.anisotropy = aniso;
  plaidTex.needsUpdate = true;

  return { plain: null, stripe: stripeTex, plaid: plaidTex };
}

// ---- Analytic SDF Collision Helpers (returns penetration vector + outward normal in scratch `out`) ----

const _colOut = { hit: false, dx: 0, dy: 0, dz: 0, nx: 0, ny: 1, nz: 0 };

function evalSphereSDF(px, py, pz, cx, cy, cz, r, out) {
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= r * r) {
    out.hit = false;
    return false;
  }
  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const pen = r - dist;
    out.dx = nx * pen;
    out.dy = ny * pen;
    out.dz = nz * pen;
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
  } else {
    out.dx = 0;
    out.dy = r;
    out.dz = 0;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
  }
  out.hit = true;
  return true;
}

function evalCapsuleSDF(px, py, pz, ax, ay, az, bx, by, bz, rA, rB, out) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-8) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  const r = rA + (rB - rA) * t;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= r * r) {
    out.hit = false;
    return false;
  }
  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const pen = r - dist;
    out.dx = nx * pen;
    out.dy = ny * pen;
    out.dz = nz * pen;
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
  } else {
    out.dx = 0;
    out.dy = 0;
    out.dz = r;
    out.nx = 0;
    out.ny = 0;
    out.nz = 1;
  }
  out.hit = true;
  return true;
}

// Smooth Rounded-Box SDF: continuous corner normals eliminate edge tearing & slicing!
function evalRoundedBoxSDF(px, py, pz, minX, maxX, minY, maxY, minZ, maxZ, bevel, out) {
  if (px <= minX || px >= maxX || py <= minY || py >= maxY || pz <= minZ || pz >= maxZ) {
    out.hit = false;
    return false;
  }
  const hx = (maxX - minX) * 0.5;
  const hy = (maxY - minY) * 0.5;
  const hz = (maxZ - minZ) * 0.5;
  const r = Math.min(bevel, hx * 0.45, hy * 0.45, hz * 0.45);

  const ix0 = minX + r, ix1 = maxX - r;
  const iy0 = minY + r, iy1 = maxY - r;
  const iz0 = minZ + r, iz1 = maxZ - r;

  const qx = px < ix0 ? ix0 : (px > ix1 ? ix1 : px);
  const qy = py < iy0 ? iy0 : (py > iy1 ? iy1 : py);
  const qz = pz < iz0 ? iz0 : (pz > iz1 ? iz1 : pz);

  const dx = px - qx;
  const dy = py - qy;
  const dz = pz - qz;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq > 1e-10) {
    if (distSq >= r * r) {
      out.hit = false;
      return false;
    }
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const pen = r - dist;
    out.dx = nx * pen;
    out.dy = ny * pen;
    out.dz = nz * pen;
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
    out.hit = true;
    return true;
  }

  // Deep inside inner core: push along shallowest exit face (gentle upward bias onto step top)
  const dTop = maxY - py;
  const dLeft = px - minX;
  const dRight = maxX - px;
  const dFront = maxZ - pz;
  const dBack = pz - minZ;

  let best = dTop * 0.82;
  let axis = 0;
  if (dLeft < best) { best = dLeft; axis = 1; }
  if (dRight < best) { best = dRight; axis = 2; }
  if (dFront < best) { best = dFront; axis = 3; }
  if (dBack < best) { best = dBack; axis = 4; }

  out.dx = 0; out.dy = 0; out.dz = 0;
  out.nx = 0; out.ny = 0; out.nz = 0;
  if (axis === 0) { out.dy = dTop; out.ny = 1; }
  else if (axis === 1) { out.dx = -dLeft; out.nx = -1; }
  else if (axis === 2) { out.dx = dRight; out.nx = 1; }
  else if (axis === 3) { out.dz = dFront; out.nz = 1; }
  else { out.dz = -dBack; out.nz = -1; }
  out.hit = true;
  return true;
}

function evalCollider(col, px, py, pz, out) {
  if (col.type === "sphere") {
    return evalSphereSDF(px, py, pz, col.x, col.y, col.z, col.r, out);
  }
  if (col.type === "capsule") {
    return evalCapsuleSDF(px, py, pz, col.ax, col.ay, col.az, col.bx, col.by, col.bz, col.rA, col.rB, out);
  }
  if (col.type === "box") {
    return evalRoundedBoxSDF(
      px, py, pz,
      col.minX, col.maxX, col.minY, col.maxY, col.minZ, col.maxZ,
      col.bevel || 0.022, out
    );
  }
  out.hit = false;
  return false;
}

function buildCapsuleVisual(ax, ay, az, bx, by, bz, rA, rB, mat) {
  const g = new THREE.Group();
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);

  if (len > 1e-4) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, len, 20, 2), mat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    cyl.userData.partRole = "prop";
    g.add(cyl);
  }
  const sA = new THREE.Mesh(new THREE.SphereGeometry(rA, 16, 12), mat);
  sA.position.copy(a);
  sA.userData.partRole = "prop";
  g.add(sA);

  const sB = new THREE.Mesh(new THREE.SphereGeometry(rB, 16, 12), mat);
  sB.position.copy(b);
  sB.userData.partRole = "prop";
  g.add(sB);

  return g;
}

// Compute signed dihedral angle of two triangles sharing edge (p1, p2) with opposite verts (p3, p4).
// Triangle 1 outward normal = (p2 - p1) x (p3 - p1)
// Triangle 2 outward normal = (p4 - p1) x (p2 - p1)
// Positive theta = concave valley (p3, p4 folded toward +normal); negative = convex ridge.
// Fast branch-light atan2 approximation (max error < 0.004 rad, ~3-4x faster than Math.atan2 in XPBD inner loops)
const HALF_PI = Math.PI * 0.5;
function fastAtan2(y, x) {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  if (ax < 1e-12 && ay < 1e-12) return 0;
  let a;
  if (ax >= ay) {
    const r = ay / ax;
    a = r * (0.7853981634 + 0.273 * (1 - r));
  } else {
    const r = ax / ay;
    a = HALF_PI - r * (0.7853981634 + 0.273 * (1 - r));
  }
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

function writeColliderBounds(col, out6, off) {
  if (col.type === "sphere") {
    out6[off] = col.x - col.r; out6[off + 1] = col.x + col.r;
    out6[off + 2] = col.y - col.r; out6[off + 3] = col.y + col.r;
    out6[off + 4] = col.z - col.r; out6[off + 5] = col.z + col.r;
  } else if (col.type === "capsule") {
    const mr = col.rA > col.rB ? col.rA : col.rB;
    out6[off] = (col.ax < col.bx ? col.ax : col.bx) - mr;
    out6[off + 1] = (col.ax > col.bx ? col.ax : col.bx) + mr;
    out6[off + 2] = (col.ay < col.by ? col.ay : col.by) - mr;
    out6[off + 3] = (col.ay > col.by ? col.ay : col.by) + mr;
    out6[off + 4] = (col.az < col.bz ? col.az : col.bz) - mr;
    out6[off + 5] = (col.az > col.bz ? col.az : col.bz) + mr;
  } else {
    out6[off] = col.minX; out6[off + 1] = col.maxX;
    out6[off + 2] = col.minY; out6[off + 3] = col.maxY;
    out6[off + 4] = col.minZ; out6[off + 5] = col.maxZ;
  }
}

function computeSignedDihedral(pos, i1, i2, i3, i4) {
  const p1x = pos[i1], p1y = pos[i1 + 1], p1z = pos[i1 + 2];
  const ex = pos[i2] - p1x, ey = pos[i2 + 1] - p1y, ez = pos[i2 + 2] - p1z;
  const eLen = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (eLen < 1e-6) return 0;

  const u3x = pos[i3] - p1x, u3y = pos[i3 + 1] - p1y, u3z = pos[i3 + 2] - p1z;
  const u4x = pos[i4] - p1x, u4y = pos[i4 + 1] - p1y, u4z = pos[i4 + 2] - p1z;

  const n1x = ey * u3z - ez * u3y;
  const n1y = ez * u3x - ex * u3z;
  const n1z = ex * u3y - ey * u3x;
  const a1 = Math.sqrt(n1x * n1x + n1y * n1y + n1z * n1z);

  const n2x = u4y * ez - u4z * ey;
  const n2y = u4z * ex - u4x * ez;
  const n2z = u4x * ey - u4y * ex;
  const a2 = Math.sqrt(n2x * n2x + n2y * n2y + n2z * n2z);

  if (a1 < 1e-7 || a2 < 1e-7) return 0;

  const inv1 = 1 / a1, inv2 = 1 / a2, invE = 1 / eLen;
  const h1x = n1x * inv1, h1y = n1y * inv1, h1z = n1z * inv1;
  const h2x = n2x * inv2, h2y = n2y * inv2, h2z = n2z * inv2;

  let cosT = h1x * h2x + h1y * h2y + h1z * h2z;
  if (cosT > 1) cosT = 1;
  else if (cosT < -1) cosT = -1;

  const cx = h1y * h2z - h1z * h2y;
  const cy = h1z * h2x - h1x * h2z;
  const cz = h1x * h2y - h1y * h2x;
  const sinT = -(cx * ex + cy * ey + cz * ez) * invE;
  return Math.atan2(sinT, cosT);
}

// ---- Spatial Hash Self-Collision Table (Zero-GC) ----

const HASH_SIZE = 4096;
const HASH_MASK = HASH_SIZE - 1;

function spatialHash(ix, iy, iz) {
  return ((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)) & HASH_MASK;
}

// ---- ClothWorkshop v3 Controller ----

export class ClothWorkshop {
  constructor(toonTex, maxAniso = 4) {
    this.toonTex = toonTex;
    this.patterns = createPatternTextures(maxAniso);
    this.state = getDefaultClothState("pleat_skirt");
    this.renderStyle = "clay";
    this.toonOutline = true;
    this.celConfig = { preset: "anime", outline: 1.0, shadowShift: 0.0, rim: 0.65, deepShadow: 0.55 };
    this.isLightTheme = false;

    this.root = new THREE.Group();
    this.root.name = "ClothWorkshopRoot";

    this.propGroup = new THREE.Group();
    this.floorGroup = new THREE.Group();
    this.anchorGroup = new THREE.Group();
    this.root.add(this.propGroup);
    this.root.add(this.floorGroup);
    this.root.add(this.anchorGroup);

    this.materials = this._createMaterials();

    this._lastBendTheta = null;
    this._bendThetaValid = false;
    this._pendingWarmup = null;
    this._colBoundsBuf = new Float32Array(64 * 6);
    this._externalMatcapMat = null;

    // Topology & simulation buffers
    this.cols = 0;
    this.rows = 0;
    this.wrapped = false;
    this.pleatSubCols = 0; // 4 for pleat_skirt (split normals ONLY on crisp knife creases)
    this.vCols = 0;
    this.simCount = 0;
    this.visCount = 0;

    this.pos = null;
    this.prev = null;
    this.vel = null;
    this.invMass = null;
    this.contactFlag = null; // 0 = air, 1 = inner body, 2 = floor/step
    this.contactN = null;    // unit contact normal per particle
    this.pinIds = [];

    // Constraints
    this.structA = null;
    this.structB = null;
    this.structRest = null;
    this.shearA = null;
    this.shearB = null;
    this.shearRest = null;

    // Dihedral bending constraints: (p1, p2) shared edge, (p3, p4) opposite verts
    this.bendP1 = null;
    this.bendP2 = null;
    this.bendP3 = null;
    this.bendP4 = null;
    this.bendRestAngle = null;
    this.bendAlphaArr = null; // < 0 => use fabric default bendAlpha
    this.bendIsCrease = null; // 1 = horizontal/vertical structural crease candidate, 2 = pleat knife crease

    // Long-Range Attachments (LRA): prevents rubbery vertical elongation
    this.lraParticle = null;
    this.lraPin = null;
    this.lraMaxDist = null;

    // Spatial hash buffers for self-collision
    this._hashHead = new Int32Array(HASH_SIZE);
    this._hashNext = null;
    this._selfColCounter = 0;

    // Kinematic collider state (for smooth sweep without teleport poke-through!)
    this.innerColliders = [];
    this.floorColliders = [];
    this.floorY = -10;
    this._anim = {
      strideDeg: 0,
      targetStrideDeg: 0,
      crinolineR: 0.16,
      targetCrinolineR: 0.16,
      floorY: -10,
      targetFloorY: -10,
      stepTop: 0.02,
      targetStepTop: 0.02,
      sleeveDeg: 0,
      targetSleeveDeg: 0,
      drapeSpan: 0.95,
      targetDrapeSpan: 0.56
    };

    // Dynamic obstacle visual handles
    this._floorDiskMesh = null;
    this._stepBoxMesh = null;
    this._crinolineDomeMesh = null;
    this._crinolineStandMesh = null;
    this._strideGroup = null;
    this._sleeveLowerGroup = null;

    // Visual meshes & scratch
    this.clothGeo = null;
    this.clothMesh = null;
    this.clothWireMesh = null;
    this.creaseGeo = null;
    this.creaseLines = null;
    this.creasePosArr = null;
    this.borderGeo = null;
    this.borderLines = null;
    this.borderPosArr = null;
    this.borderEdges = null;
    this.aoAccum = null;
    this.aoCount = null;
    this.simNormals = null;
    this._animePosA = null;
    this._animePosB = null;
    this._animeNormA = null;
    this._animeNormB = null;
    this._edgeValley = null;
    this._vertCreaseHits = null;
    this._lightState = { keyAz: 42, keyEl: 46, keyInt: 1.75, rimAz: -135, rimInt: 0.85, ambInt: 0.42 };

    // Timing & sleep
    this.simTime = 0;
    this.gustEnergy = 0;
    this.gustDirX = 0;
    this.gustDirZ = 1;
    this.awakeFrames = 0;
    this.quietFrames = 0;
    this.active = false;

    this.rebuildTopology(true);
  }

  _createMaterials() {
    const ClayCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
    const clayOpts = {
      color: 0xf1ece5,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
      vertexColors: true
    };
    if (THREE.MeshPhysicalMaterial) {
      clayOpts.sheen = 0.24;
      clayOpts.sheenRoughness = 0.82;
      clayOpts.sheenColor = new THREE.Color(0xf8f4ee);
    }
    const clay = new ClayCtor(clayOpts);

    // Custom Japanese Anime Cel-Shaded Cloth Shader:
    // - Clean 2-tone cel lighting (pure luminous light + translucent cool blue-grey anime shadow)
    // - Crevice bias carves sharp anime shadow wedges cleanly into fold valleys (Genshin/Guilty Gear trick)
    // - Subtle crisp rim highlight + grazing silhouette ink edge (zero backface black artifacts on open sheets!)
    const animeCel = new THREE.ShaderMaterial({
      uniforms: {
        uKeyDir: { value: new THREE.Vector3(0.46, 0.72, 0.52).normalize() },
        uRimDir: { value: new THREE.Vector3(-0.64, 0.41, -0.64).normalize() },
        uBaseColor: { value: new THREE.Color(0xfaf8f5) },
        uShadowColor: { value: new THREE.Color(0xc1cde0) },
        uDeepShadowColor: { value: new THREE.Color(0x98a9c4) },
        uInkColor: { value: new THREE.Color(0x273244) },
        uRimColor: { value: new THREE.Color(0xffffff) },
        uShadowShift: { value: -0.34 },
        uDeepStrength: { value: 1.0 },
        uRimStrength: { value: 0.55 },
        uInkStrength: { value: 0.85 },
        uGraphicMode: { value: 0.0 }, // 1.0 when top-bar Toon mode is also active -> extra crisp 2-tone
        uHasMap: { value: 0.0 },
        uMap: { value: null }
      },
      vertexShader: `
        attribute vec3 color;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying vec3 vColor;
        void main() {
          vUv = uv;
          vColor = color;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uKeyDir;
        uniform vec3 uRimDir;
        uniform vec3 uBaseColor;
        uniform vec3 uShadowColor;
        uniform vec3 uDeepShadowColor;
        uniform vec3 uInkColor;
        uniform vec3 uRimColor;
        uniform float uShadowShift;
        uniform float uDeepStrength;
        uniform float uRimStrength;
        uniform float uInkStrength;
        uniform float uGraphicMode;
        uniform float uHasMap;
        uniform sampler2D uMap;

        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying vec3 vColor;

        void main() {
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uKeyDir);
          vec3 R = normalize(uRimDir);

          float ndl = dot(N, L);
          float ndv = abs(dot(N, V));

          // vColor.r encodes smooth fold crevice (1.0 = flat/ridge, ~0.6 = deep fold valley)
          float crevice = clamp(vColor.r, 0.50, 1.0);
          // Backface (underside of hem/skirt interior) falls cleanly into anime shadow
          float backBias = gl_FrontFacing ? 0.0 : -0.34;
          // Genshin/Guilty Gear trick: crevice biases cel terminator so folds carve clean shadow wedges!
          float shadeSignal = ndl + backBias - (1.0 - crevice) * 0.85 + uShadowShift;

          float aa = mix(0.026, 0.014, uGraphicMode);
          float litMask = smoothstep(-aa, aa, shadeSignal);

          // 2nd crisp deep-shadow step ("二影") on turned shadow side & tucked fold pockets
          float deepMask = smoothstep(-0.34 - aa, -0.34 + aa, shadeSignal) * smoothstep(0.66, 0.76, crevice);
          vec3 shadowTone = mix(uDeepShadowColor, uShadowColor, mix(1.0, deepMask, uDeepStrength));

          // Very slight luminous top-bounce gradient in lit & shadow zones (keeps anime clean, never flat plastic)
          float skyGrad = 0.975 + 0.025 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 litTone = uBaseColor * mix(skyGrad, 1.0, uGraphicMode * 0.65);

          vec3 col = mix(shadowTone, litTone, litMask);

          // Optional weave/stripe/plaid pattern multiplied cleanly into anime cel tones
          if (uHasMap > 0.5) {
            vec3 tex = texture2D(uMap, vUv).rgb;
            col *= tex;
          }

          // Crisp anime backlight rim highlight along rim-facing edges
          float rimDot = max(0.0, dot(N, R));
          float fresnel = 1.0 - ndv;
          float rimVal = fresnel * smoothstep(0.05, 0.55, rimDot) * (0.35 + 0.65 * litMask);
          float rimMask = smoothstep(0.54, 0.64, rimVal) * uRimStrength;
          col = mix(col, uRimColor, clamp(rimMask * 0.45, 0.0, 0.45));

          // Crisp grazing silhouette ink contour on curved turning edges (skirt sides, sleeves, rolling folds)
          float silInk = (1.0 - smoothstep(0.11, 0.21, ndv)) * uInkStrength * 0.72;
          col = mix(col, uInkColor, silInk);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide
    });

    const borderMat = new THREE.LineBasicMaterial({
      color: 0x263142,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    const wireOccluder = new THREE.MeshBasicMaterial({
      color: 0x1d252d,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const wireLine = new THREE.MeshBasicMaterial({
      color: 0xdce8f4,
      wireframe: true,
      transparent: true,
      opacity: 0.84
    });

    const propClay = new THREE.MeshStandardMaterial({
      color: 0xc4bab0,
      roughness: 0.74,
      metalness: 0.04
    });
    const propToon = new THREE.MeshToonMaterial({
      color: 0xc8bfb4,
      gradientMap: this.toonTex
    });
    const propGhost = new THREE.MeshStandardMaterial({
      color: 0x8bb2d1,
      roughness: 0.55,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    const propWire = new THREE.MeshBasicMaterial({
      color: 0x7a96b0,
      wireframe: true,
      transparent: true,
      opacity: 0.45
    });

    const floorClay = new THREE.MeshStandardMaterial({
      color: 0x7d8a96,
      roughness: 0.86,
      metalness: 0.02,
      transparent: true,
      opacity: 0.36
    });
    const floorGhost = new THREE.MeshStandardMaterial({
      color: 0x7299b8,
      roughness: 0.7,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    });

    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0x7da4c4,
      emissive: 0x1e3548,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.15
    });

    const creaseMat = new THREE.LineBasicMaterial({
      color: 0x22303e,
      transparent: true,
      opacity: 0.44,
      depthWrite: false
    });

    return {
      clay,
      animeCel,
      wireOccluder,
      wireLine,
      propClay,
      propToon,
      propGhost,
      propWire,
      floorClay,
      floorGhost,
      anchorMat,
      creaseMat,
      borderMat
    };
  }

  setState(partial, opts = {}) {
    const prev = this.state;
    const next = normalizeClothState({ ...prev, ...partial });
    const presetChanged = next.preset !== prev.preset;

    const obstacleOnlyChange =
      !presetChanged &&
      next.p1 === prev.p1 &&
      next.p2 === prev.p2 &&
      next.slack === prev.slack &&
      (next.innerObstacle !== prev.innerObstacle ||
        next.innerParam !== prev.innerParam ||
        next.floorMode !== prev.floorMode ||
        next.floorHeight !== prev.floorHeight);

    const liveDeformOnly =
      !presetChanged &&
      !obstacleOnlyChange &&
      next.slack === prev.slack &&
      ((next.preset === "sleeve_bend" && next.p2 === prev.p2 && next.p1 !== prev.p1) ||
        (next.preset === "drape_two" && next.p2 === prev.p2 && next.p1 !== prev.p1));

    const topologyChanged =
      presetChanged ||
      (!obstacleOnlyChange &&
        !liveDeformOnly &&
        (next.p1 !== prev.p1 || next.p2 !== prev.p2 || next.slack !== prev.slack));

    const styleChanged = !presetChanged && !topologyChanged && next.style !== prev.style;
    const visualChanged =
      next.pattern !== prev.pattern ||
      next.showCrease !== prev.showCrease ||
      next.propVis !== prev.propVis ||
      next.fabric !== prev.fabric ||
      next.style !== prev.style ||
      next.p2 !== prev.p2;

    const prevInner = prev.innerObstacle;
    const prevFloor = prev.floorMode;
    this.state = next;

    if (presetChanged || topologyChanged || opts.forceRebuild) {
      this.rebuildTopology(opts.warmUp !== false);
    } else if (styleChanged) {
      // Zero-rebuild instantaneous switch (preserves exact frozen/simulated pose!)
      this._applyVisualSettings();
      this._syncVisualGeometry();
      if (!this.state.frozen) this.wake(85);
    } else if (obstacleOnlyChange) {
      const innerSwitched = next.innerObstacle !== prevInner;
      const floorSwitched = next.floorMode !== prevFloor;
      this._updateObstaclesLive(innerSwitched, floorSwitched);
      this._applyVisualSettings();
      this.wake(120);
      if (this.state.frozen) {
        this._runSubsteps(28);
        this._syncVisualGeometry();
      }
    } else if (liveDeformOnly) {
      this._updateLiveDeformTarget();
      this.wake(100);
      if (this.state.frozen) {
        this._runSubsteps(20);
        this._syncVisualGeometry();
      }
    } else if (
      next.wind !== prev.wind ||
      next.windAz !== prev.windAz ||
      next.gravity !== prev.gravity ||
      next.fabric !== prev.fabric
    ) {
      this.wake(110);
    }

    if (next.frozen && !prev.frozen) {
      this.active = false;
    } else if (!next.frozen && prev.frozen) {
      this.wake(80);
    }

    if (visualChanged || presetChanged || topologyChanged) {
      this._applyVisualSettings();
      this._syncVisualGeometry();
    }
    return { presetChanged };
  }

  getState() {
    return { ...this.state };
  }

  triggerGust() {
    const angle = Math.random() * TWO_PI;
    this.gustDirX = Math.cos(angle);
    this.gustDirZ = Math.sin(angle);
    this.gustEnergy = 1.0;
    if (this.state.frozen) this.state.frozen = false;

    const f = CLOTH_FABRIC_MAP[this.state.fabric] || CLOTH_FABRICS[1];
    const kick = 0.78 * f.windMul;
    for (let i = 0; i < this.simCount; i++) {
      if (this.invMass[i] === 0) continue;
      const idx = i * 3;
      const wave = 0.5 + 0.5 * Math.sin(this.pos[idx + 1] * 5.5 + this.pos[idx] * 3.8);
      this.vel[idx] += this.gustDirX * kick * wave;
      this.vel[idx + 2] += this.gustDirZ * kick * wave;
      this.vel[idx + 1] += 0.14 * hashNoise(i, 3, this.simTime + 1);
    }
    this.wake(150);
  }

  resetSimulation() {
    this.gustEnergy = 0;
    this.rebuildTopology(true);
    this._applyVisualSettings();
  }

  wake(minFrames = 100) {
    if (this.state.frozen) return;
    this.active = true;
    this.awakeFrames = Math.max(this.awakeFrames, minFrames);
    this.quietFrames = 0;
  }

  isAnimating() {
    if (this._pendingWarmup && this._pendingWarmup.remaining > 0) return true;
    return !this.state.frozen && (
      this.active ||
      this.state.wind > 0 ||
      this.gustEnergy > 0.02 ||
      this._isColliderSweeping()
    );
  }

  setMatcapMaterial(mat) {
    this._externalMatcapMat = mat || null;
    if (this.renderStyle === "matcap") {
      this._applyVisualSettings();
    }
  }

  /** Finish any time-sliced warm-up synchronously (used before offscreen capture / freeze). */
  flushWarmup() {
    while (this._pendingWarmup && this._pendingWarmup.remaining > 0) {
      this._advanceWarmupStep();
    }
    this._syncVisualGeometry();
  }

  _isColliderSweeping() {
    const a = this._anim;
    return (
      Math.abs(a.strideDeg - a.targetStrideDeg) > 0.05 ||
      Math.abs(a.crinolineR - a.targetCrinolineR) > 0.001 ||
      Math.abs(a.floorY - a.targetFloorY) > 0.001 ||
      Math.abs(a.stepTop - a.targetStepTop) > 0.001 ||
      Math.abs(a.sleeveDeg - a.targetSleeveDeg) > 0.05 ||
      Math.abs(a.drapeSpan - a.targetDrapeSpan) > 0.001
    );
  }

  setRenderStyle(style) {
    this.renderStyle = (style === "toon" || style === "cel" || style === "wireframe" || style === "matcap") ? style : "clay";
    this._applyVisualSettings();
    this._syncVisualGeometry();
  }

  setCelConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return;
    this.celConfig = { ...this.celConfig, ...cfg };
    if (this.renderStyle === "cel") {
      this._applyVisualSettings();
      this._syncVisualGeometry();
    }
  }

  setToonOutline(enabled) {
    this.toonOutline = !!enabled;
    this._applyVisualSettings();
    this._syncVisualGeometry();
  }

  setLightTheme(isLight) {
    this.isLightTheme = !!isLight;
    this._applyVisualSettings();
  }

  setLightState(ls) {
    if (!ls) return;
    this._lightState = { ...this._lightState, ...ls };
    const u = this.materials.animeCel && this.materials.animeCel.uniforms;
    if (!u) return;
    const kAz = (this._lightState.keyAz || 42) * DEG2RAD;
    const kEl = (this._lightState.keyEl || 46) * DEG2RAD;
    u.uKeyDir.value.set(
      Math.cos(kEl) * Math.sin(kAz),
      Math.sin(kEl),
      Math.cos(kEl) * Math.cos(kAz)
    ).normalize();

    const rAz = (this._lightState.rimAz || -135) * DEG2RAD;
    const rEl = 24 * DEG2RAD;
    u.uRimDir.value.set(
      Math.cos(rEl) * Math.sin(rAz),
      Math.sin(rEl),
      Math.cos(rEl) * Math.cos(rAz)
    ).normalize();

    const amb = Math.max(0.15, Math.min(0.95, this._lightState.ambInt ?? 0.42));
    const key = Math.max(0.6, Math.min(2.6, this._lightState.keyInt ?? 1.75));
    const isCel = this.renderStyle === "cel";
    const celShift = isCel ? (Number(this.celConfig.shadowShift) || 0) : 0;
    // Classic Japanese anime 60/40 cel terminator (~ndl = 0.34 at default Rembrandt lighting);
    // higher ambient expands luminous lit zone, dramatic lighting deepens cel shadow shapes!
    u.uShadowShift.value = -0.34 + (amb - 0.42) * 0.42 + (key - 1.75) * 0.12 + celShift;
    const baseRim = Math.max(0, Math.min(1.0, (this._lightState.rimInt ?? 0.85) * 0.72));
    u.uRimStrength.value = isCel ? Math.max(0, Math.min(1.2, (Number(this.celConfig.rim) ?? 0.65) * 1.15)) : baseRim;
    if (u.uDeepStrength) {
      u.uDeepStrength.value = isCel ? Math.max(0, Math.min(1.0, Number(this.celConfig.deepShadow) ?? 0.55)) : 1.0;
    }

    if (isCel) {
      const pid = this.celConfig.preset || "anime";
      if (pid === "warm") {
        u.uBaseColor.value.setHex(0xfff8ee);
        u.uShadowColor.value.setHex(0xcab4c6);
        u.uDeepShadowColor.value.setHex(0x977c99);
        u.uInkColor.value.setHex(0x3b2a34);
        u.uRimColor.value.setHex(0xfff3d4);
      } else if (pid === "vivid") {
        u.uBaseColor.value.setHex(0xffffff);
        u.uShadowColor.value.setHex(0x9cb3da);
        u.uDeepShadowColor.value.setHex(0x677da8);
        u.uInkColor.value.setHex(0x182130);
        u.uRimColor.value.setHex(0xe6f5ff);
      } else if (pid === "mono") {
        u.uBaseColor.value.setHex(0xffffff);
        u.uShadowColor.value.setHex(0xb9c0ca);
        u.uDeepShadowColor.value.setHex(0x6e7784);
        u.uInkColor.value.setHex(0x14181e);
        u.uRimColor.value.setHex(0xffffff);
      } else {
        u.uBaseColor.value.setHex(0xfaf8f5);
        u.uShadowColor.value.setHex(0xb7c7e2);
        u.uDeepShadowColor.value.setHex(0x899ec2);
        u.uInkColor.value.setHex(0x243044);
        u.uRimColor.value.setHex(0xffffff);
      }
      return;
    }

    u.uBaseColor.value.setHex(0xfaf8f5);
    u.uInkColor.value.setHex(0x273244);
    u.uRimColor.value.setHex(0xffffff);

    // Clean airy cool-blue anime 1st shadow ("一影") & crisp 2nd shadow ("二影")
    const shadowLuma = Math.max(0.72, Math.min(0.88, 0.74 + amb * 0.16));
    u.uShadowColor.value.setRGB(
      shadowLuma * 0.93,
      shadowLuma * 0.98,
      Math.min(1.0, shadowLuma * 1.09),
      THREE.SRGBColorSpace
    );
    const deepLuma = shadowLuma * 0.79;
    u.uDeepShadowColor.value.setRGB(
      deepLuma * 0.89,
      deepLuma * 0.96,
      Math.min(1.0, deepLuma * 1.12),
      THREE.SRGBColorSpace
    );
  }

  setCaptureMode(isCapturing) {
    const hideProp = this.state.propVis === "hidden";
    this.anchorGroup.visible = !isCapturing && !hideProp;
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const c = group.children[0];
      c.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
      });
      group.remove(c);
    }
  }

  _disposeClothMeshes() {
    if (this.clothMesh) { this.root.remove(this.clothMesh); this.clothMesh = null; }
    if (this.clothWireMesh) { this.root.remove(this.clothWireMesh); this.clothWireMesh = null; }
    if (this.clothGeo) { this.clothGeo.dispose(); this.clothGeo = null; }
    if (this.creaseLines) { this.root.remove(this.creaseLines); this.creaseLines = null; }
    if (this.creaseGeo) { this.creaseGeo.dispose(); this.creaseGeo = null; }
    if (this.borderLines) { this.root.remove(this.borderLines); this.borderLines = null; }
    if (this.borderGeo) { this.borderGeo.dispose(); this.borderGeo = null; }
  }

  _normP(idx) {
    const def = getClothPresetDef(this.state.preset);
    const meta = idx === 1 ? def.p1 : def.p2;
    const val = idx === 1 ? this.state.p1 : this.state.p2;
    const span = Math.max(1, meta.max - meta.min);
    return Math.max(0, Math.min(1, (val - meta.min) / span));
  }

  _setPin(c, r) {
    const i = r * this.cols + c;
    if (this.invMass[i] !== 0) {
      this.invMass[i] = 0;
      this.pinIds.push(i);
    }
  }

  rebuildTopology(warmUp = true) {
    this._disposeClothMeshes();
    this._clearGroup(this.propGroup);
    this._clearGroup(this.floorGroup);
    this._clearGroup(this.anchorGroup);
    this.innerColliders = [];
    this.floorColliders = [];
    this.pinIds = [];
    this.simTime = 0;
    this._selfColCounter = 0;

    const preset = this.state.preset;
    const p1 = this._normP(1);
    const p2 = this._normP(2);
    const slackNorm = this.state.slack / 100;

    let cols = 32;
    let rows = 24;
    let wrapped = false;
    let pleatSubCols = 0;

    if (preset === "pleat_skirt") {
      // 16 authentic Z-fold knife pleats x 4 cols/pleat = 64 cols, 22 rows (~1,408 verts)
      // Classic JK pleat density + smooth curved outer panel + razor knife crease!
      cols = 64;
      rows = 22;
      wrapped = true;
      pleatSubCols = 4;
    } else if (preset === "flare_skirt") {
      cols = 48;
      rows = 24;
      wrapped = true;
    } else if (preset === "ruffle_edge") {
      cols = 64;
      rows = 16;
      wrapped = true;
    } else if (preset === "sleeve_bend") {
      cols = 32;
      rows = 34;
      wrapped = true;
    } else if (preset === "ruffle_strip") {
      cols = 64;
      rows = 15;
      wrapped = false;
    } else if (preset === "cape_wind") {
      cols = 32;
      rows = 26;
      wrapped = false;
    } else if (preset === "drape_two") {
      cols = 35;
      rows = 25;
      wrapped = false;
    } else if (preset === "sphere_wrap") {
      cols = 33;
      rows = 33;
      wrapped = false;
    }

    this.cols = cols;
    this.rows = rows;
    this.wrapped = wrapped;
    this.pleatSubCols = pleatSubCols;
    this.simCount = cols * rows;

    // For pleat_skirt: duplicate vertices ONLY along the two sharp knife-fold edges per pleat
    // (sub=2 outer ridge and sub=3 inner valley), keeping the outer panel (sub 0->1->2) smoothly shaded!
    // Each pleat of 4 sim columns becomes 6 visual columns: [0, 1, 2L, 2R, 3L, 3R] -> plus wrap closure.
    if (pleatSubCols === 4) {
      this.vCols = (cols / 4) * 6 + 1;
    } else {
      this.vCols = wrapped ? cols + 1 : cols;
    }
    this.visCount = this.vCols * rows;

    this.pos = new Float32Array(this.simCount * 3);
    this.prev = new Float32Array(this.simCount * 3);
    this.vel = new Float32Array(this.simCount * 3);
    this.invMass = new Float32Array(this.simCount);
    this.contactFlag = new Uint8Array(this.simCount);
    this.contactN = new Float32Array(this.simCount * 3);
    this.simNormals = new Float32Array(this.simCount * 3);
    this._animePosA = new Float32Array(this.simCount * 3);
    this._animePosB = new Float32Array(this.simCount * 3);
    this._animeNormA = new Float32Array(this.simCount * 3);
    this._animeNormB = new Float32Array(this.simCount * 3);
    this.aoAccum = new Float32Array(this.simCount);
    this.aoCount = new Uint16Array(this.simCount);
    this._vertCreaseHits = new Uint8Array(this.simCount);
    this._hashNext = new Int32Array(this.simCount);
    for (let i = 0; i < this.simCount; i++) this.invMass[i] = 1.0;

    this._rowHorizExcess = null;

    if (preset === "pleat_skirt") {
      this._initPleatSkirt(p1, p2, slackNorm);
    } else if (preset === "flare_skirt") {
      this._initFlareSkirt(p1, p2, slackNorm);
    } else if (preset === "ruffle_edge") {
      this._initRuffleEdge(p1, p2, slackNorm);
    } else if (preset === "sleeve_bend") {
      this._initSleeveBend(p2, slackNorm);
    } else if (preset === "ruffle_strip") {
      this._initRuffleStrip(p1, p2, slackNorm);
    } else if (preset === "cape_wind") {
      this._initCapeWind(p1, p2, slackNorm);
    } else if (preset === "drape_two") {
      this._initDrapeTwo(p1, p2, slackNorm);
    } else if (preset === "sphere_wrap") {
      this._initSphereWrap(p1, p2, slackNorm);
    }

    this.prev.set(this.pos);
    this.vel.fill(0);

    this._buildConstraints();
    this._initObstaclesForFreshCloth();
    this._buildVisualMeshes();
    this._rebuildAnchorDots();
    this._applyVisualSettings();

    // Non-blocking time-sliced warm-up: initial <=12ms burst for immediate drape, remaining frames drain smoothly in stepFrame().
    this._pendingWarmup = null;
    this._bendThetaValid = false;
    if (warmUp) {
      if (preset === "sleeve_bend") {
        this._anim.sleeveDeg = 0;
        this._anim.targetSleeveDeg = this.state.p1;
        this._pendingWarmup = { kind: "sleeve", step: 0, ramp: 24, settle: 14, remaining: 38, targetDeg: this.state.p1 };
      } else if (preset === "drape_two") {
        const targetSpan = this._getDrapeSpanFactor();
        this._anim.drapeSpan = 0.96;
        this._anim.targetDrapeSpan = targetSpan;
        this._pendingWarmup = { kind: "drape", step: 0, ramp: 18, settle: 22, remaining: 40, targetSpan };
      } else if (preset === "ruffle_strip") {
        const targetCompress = this._getRuffleStripSpan();
        this._pendingWarmup = { kind: "ruffle", step: 0, ramp: 16, settle: 20, remaining: 36, targetCompress };
      } else {
        const sweepSteps = 22;
        const settleSteps = (preset === "sphere_wrap" || preset === "flare_skirt" || preset === "pleat_skirt") ? 20 : 16;
        this._pendingWarmup = {
          kind: "sweep",
          step: 0,
          ramp: sweepSteps,
          settle: settleSteps,
          remaining: sweepSteps + settleSteps,
          startStride: this._anim.strideDeg,
          startCrin: this._anim.crinolineR,
          startFloor: this._anim.floorY,
          startStep: this._anim.stepTop
        };
      }

      if (this.state.frozen) {
        this.flushWarmup();
      } else {
        const t0 = typeof performance !== "undefined" ? performance.now() : 0;
        let ran = 0;
        while (this._pendingWarmup && this._pendingWarmup.remaining > 0 && ran < 6) {
          this._advanceWarmupStep();
          ran++;
          if (ran >= 2 && t0 > 0 && (performance.now() - t0) > 10) break;
        }
        this.active = true;
      }
    } else {
      this._snapCollidersToTarget();
      if (preset === "sleeve_bend") this._applySleeveAngle(this.state.p1);
      else if (preset === "drape_two") this._applyDrapeSpan(this._getDrapeSpanFactor());
      else if (preset === "ruffle_strip") this._applyRuffleStripGather(this._getRuffleStripSpan());
    }

    this._syncVisualGeometry();
    this.clothGeo.computeBoundingBox();
    this.clothGeo.computeBoundingSphere();
    this.wake(this.state.wind > 0 ? 110 : 45);
  }

  _advanceWarmupStep() {
    const wu = this._pendingWarmup;
    if (!wu || wu.remaining <= 0) {
      this._pendingWarmup = null;
      return;
    }
    wu.step++;
    wu.remaining--;

    if (wu.step <= wu.ramp) {
      const frac = wu.step / wu.ramp;
      if (wu.kind === "sleeve") {
        this._anim.sleeveDeg = wu.targetDeg * frac;
        this._applySleeveAngle(this._anim.sleeveDeg);
        this._stepFrameInternal(1 / 60, false);
      } else if (wu.kind === "drape") {
        this._anim.drapeSpan = 0.96 + (wu.targetSpan - 0.96) * frac;
        this._applyDrapeSpan(this._anim.drapeSpan);
        this._stepFrameInternal(1 / 60, false);
      } else if (wu.kind === "ruffle") {
        this._applyRuffleStripGather(0.98 + (wu.targetCompress - 0.98) * frac);
        this._stepFrameInternal(1 / 60, false);
      } else {
        const e = 1 - (1 - frac) * (1 - frac);
        this._anim.strideDeg = wu.startStride + (this._anim.targetStrideDeg - wu.startStride) * e;
        this._anim.crinolineR = wu.startCrin + (this._anim.targetCrinolineR - wu.startCrin) * e;
        this._anim.floorY = wu.startFloor + (this._anim.targetFloorY - wu.startFloor) * e;
        this._anim.stepTop = wu.startStep + (this._anim.targetStepTop - wu.startStep) * e;
        this._syncDynamicColliderTransforms();
        this._stepFrameInternal(1 / 60, false);
      }
    } else {
      this._stepFrameInternal(1 / 60, true);
    }

    if (wu.remaining <= 0) {
      for (let i = 0; i < this.vel.length; i++) this.vel[i] *= 0.25;
      this._pendingWarmup = null;
    }
  }

  // ---- 8 Prototype Initializers ----

  _initPleatSkirt(p1, p2, slackNorm) {
    // True tailored Z-fold knife-pleat skirt:
    // Each pleat has 4 columns:
    //   sub 0: emerging outer panel start
    //   sub 1: outer panel midpoint (gives smooth cloth curvature across each pleat!)
    //   sub 2: crisp outer knife edge (ridge)
    //   sub 3: tucked inner under-fold valley (folded back behind the panel!)
    // Because extra fabric is genuinely tucked inside the Z-fold, a striding knee naturally
    // opens the pleats across the thigh just like a real JK pleated skirt!
    const waistY = 1.18;
    const skirtLen = 0.36 + p1 * 0.84; // 0.36m mini -> 1.20m maxi
    const waistRx = 0.180;
    const waistRz = 0.154;
    const cols = this.cols; // 56 = 14 pleats x 4
    const rows = this.rows; // 22
    const pleatCount = cols / 4;
    const pitch = TWO_PI / pleatCount;

    // Realistic pressed fabric fold thickness (~1.1cm..2.0cm, NOT 9cm turbine spikes!)
    const depthOut = 0.008 + p2 * 0.009;
    const depthIn = 0.006 + p2 * 0.006;
    const flare = 1.20 + p1 * 0.34 + slackNorm * 0.18;
    // Slight angular tuck overlap increases with slack (stores real extra cloth inside pleats!)
    const tuckBack = 0.30 + slackNorm * 0.14;

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const y = waistY - v * skirtLen;
      const rGrow = 1.0 + (flare - 1.0) * Math.pow(v, 0.92);
      // Stitched flatter near waistband, full knife-pleat depth below yoke
      const depthEnv = 0.42 + 0.58 * Math.pow(v, 0.50);
      const dOut = depthOut * depthEnv;
      const dIn = depthIn * depthEnv;

      for (let c = 0; c < cols; c++) {
        const pleatIdx = (c / 4) | 0;
        const sub = c & 3;
        const baseAng = pleatIdx * pitch;

        let angOff = 0;
        let dr = 0;
        if (sub === 0) {
          angOff = 0.02 * pitch;
          dr = -dIn * 0.15;
        } else if (sub === 1) {
          angOff = 0.48 * pitch;
          dr = dOut * 0.52;
        } else if (sub === 2) {
          // Outer crisp knife ridge
          angOff = 0.94 * pitch;
          dr = dOut;
        } else {
          // Inner tucked valley folded backwards underneath the outer panel!
          angOff = (0.94 - tuckBack) * pitch;
          dr = -dIn;
        }

        const ang = baseAng + angOff;
        const rx = waistRx * rGrow + dr;
        const rz = waistRz * rGrow + dr;
        const idx = (r * cols + c) * 3;
        this.pos[idx] = Math.cos(ang) * rx + hashNoise(c, r, 1) * 0.0008 * v;
        this.pos[idx + 1] = y;
        this.pos[idx + 2] = -Math.sin(ang) * rz + hashNoise(c, r, 2) * 0.0008 * v;
      }
    }

    for (let c = 0; c < cols; c++) this._setPin(c, 0);
  }

  _initFlareSkirt(p1, p2, slackNorm) {
    const waistY = 1.18;
    const skirtLen = 0.40 + p1 * 0.84;
    const waistRx = 0.176;
    const waistRz = 0.150;
    const flare = 1.38 + p2 * 1.95 + slackNorm * 0.25;
    const cols = this.cols;
    const rows = this.rows;

    // Gentle organic radial fullness so gravity naturally forms graceful trumpet flutes
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const y = waistY - v * skirtLen;
      const rScale = 1.0 + (flare - 1.0) * Math.pow(v, 0.92);
      for (let c = 0; c < cols; c++) {
        const ang = (c / cols) * TWO_PI;
        const idx = (r * cols + c) * 3;
        const subtleSeed =
          (Math.sin(ang * 7.0 + 0.4) * 0.022 + Math.cos(ang * 11.0 - 0.8) * 0.014) *
          (0.4 + p2 * 0.6) * Math.pow(v, 1.1);
        const radMul = 1.0 + subtleSeed;
        this.pos[idx] = Math.cos(ang) * waistRx * rScale * radMul + hashNoise(c, r, 5) * 0.002 * v;
        this.pos[idx + 1] = y;
        this.pos[idx + 2] = -Math.sin(ang) * waistRz * rScale * radMul + hashNoise(c, r, 6) * 0.002 * v;
      }
    }
    for (let c = 0; c < cols; c++) this._setPin(c, 0);
  }

  _initRuffleEdge(p1, p2, slackNorm) {
    // True circular flounce (>360° circle pattern draped over a collar):
    // Excess circumferential rest length grows naturally toward the outer rim,
    // letting soft dihedral bending buckle into smooth organic Ω ripples.
    const topY = 1.14;
    const rInner = 0.145;
    const dropLen = 0.36 + p2 * 0.42;
    const cols = this.cols;
    const rows = this.rows;
    const waveCount = 7 + Math.round(p1 * 4);
    const excess = 0.16 + p1 * 0.48 + slackNorm * 0.14;

    this._rowHorizExcess = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      this._rowHorizExcess[r] = 1.0 + excess * Math.pow(v, 1.25);
    }

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const radialOut = rInner + dropLen * (0.05 + 0.42 * Math.pow(v, 0.82));
      const y = topY - dropLen * Math.pow(v, 1.04) * 0.95;
      const ampR = (0.018 + p1 * 0.044) * Math.pow(v, 1.25);
      const ampY = (0.007 + p1 * 0.016) * Math.pow(v, 1.35);

      for (let c = 0; c < cols; c++) {
        const ang = (c / cols) * TWO_PI;
        const lobe = Math.sin(ang * waveCount + 0.35 * Math.sin(ang * 3.0));
        const rad = radialOut + lobe * ampR;
        const idx = (r * cols + c) * 3;
        this.pos[idx] = Math.cos(ang) * rad + hashNoise(c, r, 11) * 0.0015 * v;
        this.pos[idx + 1] = y + Math.cos(ang * waveCount) * ampY;
        this.pos[idx + 2] = -Math.sin(ang) * rad + hashNoise(c, r, 12) * 0.0015 * v;
      }
    }
    for (let c = 0; c < cols; c++) this._setPin(c, 0);
  }

  _getRuffleStripSpan() {
    const p1 = this._normP(1);
    return 0.80 - p1 * 0.40; // 0.80 -> 0.40
  }

  _initRuffleStrip(p1, p2, slackNorm) {
    const topY = 1.14;
    this._stripRestW = 1.88;
    const stripH = 0.28 + p2 * 0.38;
    const cols = this.cols;
    const rows = this.rows;
    const waves = 6 + Math.round(p1 * 5);

    this._rowHorizExcess = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      this._rowHorizExcess[r] = 1.0 + (0.12 + p1 * 0.28 + slackNorm * 0.12) * Math.pow(v, 1.2);
    }

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) - 0.5;
        const idx = (r * cols + c) * 3;
        const waveZ = Math.sin(u * TWO_PI * waves) * 0.014 * (0.12 + 0.88 * v);
        this.pos[idx] = u * this._stripRestW;
        this.pos[idx + 1] = topY - v * stripH;
        this.pos[idx + 2] = waveZ + hashNoise(c, r, 14) * 0.0015;
      }
    }
    for (let c = 0; c < cols; c++) this._setPin(c, 0);
  }

  _applyRuffleStripGather(spanFactor) {
    if (this.state.preset !== "ruffle_strip") return;
    const w = (this._stripRestW || 1.88) * spanFactor;
    const cols = this.cols;
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1) - 0.5;
      const idx = c * 3;
      const x = u * w;
      const z = Math.cos(u * Math.PI * 0.9) * 0.08 - 0.04;
      this.pos[idx] = x;
      this.prev[idx] = x;
      this.vel[idx] = 0;
      this.pos[idx + 2] = z;
      this.prev[idx + 2] = z;
      this.vel[idx + 2] = 0;
    }
  }

  _initSleeveBend(p2, slackNorm) {
    this._sleeveElbowY = 0.78;
    this._sleeveUpperLen = 0.44;
    this._sleeveLowerLen = 0.44;
    const limbScale = this._getSleeveLimbScale();
    this._sleeveLimbRTop = 0.102 * limbScale;
    this._sleeveLimbRMid = 0.088 * limbScale;
    this._sleeveLimbRBot = 0.076 * limbScale;
    this._sleeveClothExtra = 0.016 + p2 * 0.068 + slackNorm * 0.016;

    const cols = this.cols;
    const rows = this.rows;
    const totalLen = this._sleeveUpperLen + this._sleeveLowerLen;
    const topY = this._sleeveElbowY + this._sleeveUpperLen;

    // Scale longitudinal gathering proportionally with sleeve looseness (p2):
    // tight sleeves (e.g. 19%) stay sleek & crease cleanly; loose sleeves gather deeply!
    this._sleeveVertSlack = 0.012 + p2 * 0.052 + slackNorm * 0.024;

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const y = topY - v * totalLen;
      const baseR = v < 0.5
        ? this._sleeveLimbRTop + (this._sleeveLimbRMid - this._sleeveLimbRTop) * (v * 2)
        : this._sleeveLimbRMid + (this._sleeveLimbRBot - this._sleeveLimbRMid) * ((v - 0.5) * 2);
      const easeBell = Math.sin(v * Math.PI);
      // Subtle radial wave seed near elbow encourages crisp multi-fold diamond buckling (no single balloon!)
      const ripple = Math.sin(v * Math.PI * 6.0) * (0.002 + p2 * 0.003) * easeBell;
      const clothR = baseR + this._sleeveClothExtra * (0.45 + 0.55 * easeBell) + ripple;
      for (let c = 0; c < cols; c++) {
        const ang = (c / cols) * TWO_PI;
        const idx = (r * cols + c) * 3;
        const jitter = hashNoise(c, r, 4) * (0.0015 + p2 * 0.002) * easeBell;
        this.pos[idx] = Math.cos(ang) * (clothR + jitter);
        this.pos[idx + 1] = y;
        this.pos[idx + 2] = -Math.sin(ang) * (clothR + jitter);
      }
    }
    for (let c = 0; c < cols; c++) {
      this._setPin(c, 0);
      this._setPin(c, rows - 1);
    }
  }

  _getSleeveLimbScale() {
    const base = this.state.innerObstacle === "thick" ? 1.16 : (this.state.innerObstacle === "slim" ? 0.80 : 1.0);
    const fine = 0.84 + (this.state.innerParam / 100) * 0.32;
    return base * fine;
  }

  _applySleeveAngle(angleDeg) {
    if (this.state.preset !== "sleeve_bend") return;
    const rad = Math.max(0, Math.min(125, angleDeg)) * DEG2RAD;
    const elbowY = this._sleeveElbowY;
    const lowerLen = this._sleeveLowerLen;
    const dirX = Math.sin(rad);
    const dirY = -Math.cos(rad);
    const endX = dirX * lowerLen;
    const endY = elbowY + dirY * lowerLen;

    if (this.innerColliders.length >= 2 && this.state.innerObstacle !== "none") {
      this.innerColliders[1].bx = endX;
      this.innerColliders[1].by = endY;
      this.innerColliders[1].bz = 0;
    }
    if (this._sleeveLowerGroup) {
      this._sleeveLowerGroup.rotation.z = rad;
    }

    // Realistic wrist cuff ride-up as elbow bends!
    // Prevents impossible +27% outer-elbow over-stretching that otherwise crushes the elbow
    // and squeezes inner cloth into a swollen sausage bulge.
    const outerR = this._sleeveLimbRMid + this._sleeveClothExtra * 0.7;
    const cuffRideUp = Math.min(0.115, outerR * rad * 0.50);
    const cuffLen = lowerLen - cuffRideUp;
    this._sleeveActiveCuffLen = cuffLen;
    const cuffCx = dirX * cuffLen;
    const cuffCy = elbowY + dirY * cuffLen;

    // Slight natural cuff tilt matching forearm tension
    const cuffTiltRad = rad - rad * 0.08;
    const perpX = Math.cos(cuffTiltRad);
    const perpY = Math.sin(cuffTiltRad);
    const cuffR = this._sleeveLimbRBot + this._sleeveClothExtra * 0.46;
    const lastRow = this.rows - 1;
    for (let c = 0; c < this.cols; c++) {
      const ang = (c / this.cols) * TWO_PI;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const idx = (lastRow * this.cols + c) * 3;
      const nx = cuffCx + perpX * (ca * cuffR);
      const ny = cuffCy + perpY * (ca * cuffR);
      const nz = -sa * cuffR;
      this.pos[idx] = nx; this.pos[idx + 1] = ny; this.pos[idx + 2] = nz;
      this.prev[idx] = nx; this.prev[idx + 1] = ny; this.prev[idx + 2] = nz;
      this.vel[idx] = 0; this.vel[idx + 1] = 0; this.vel[idx + 2] = 0;
    }
  }

  _initCapeWind(p1, p2, slackNorm) {
    const topY = 1.34;
    const len = 0.64 + p1 * 0.76;
    const topW = 0.46;
    const botW = 0.74 + p2 * 0.88 + slackNorm * 0.22;
    const cols = this.cols;
    const rows = this.rows;

    // Subtle cloak fullness along width so even at calm wind the cape forms natural vertical drapery folds
    this._rowHorizExcess = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      this._rowHorizExcess[r] = 1.0 + (0.08 + slackNorm * 0.08) * Math.pow(v, 0.8);
    }

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      const w = topW + (botW - topW) * v;
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) - 0.5;
        const idx = (r * cols + c) * 3;
        const shoulderArcZ = 0.14 - (1 - Math.cos(u * Math.PI * 0.9)) * 0.16 * (1 - v * 0.55);
        const waveZ = Math.sin(u * Math.PI * 5.0) * 0.018 * (0.15 + 0.85 * v);
        this.pos[idx] = u * w;
        this.pos[idx + 1] = topY - v * len;
        this.pos[idx + 2] = shoulderArcZ + waveZ + hashNoise(c, r, 7) * 0.003;
      }
    }
    for (let c = 0; c < cols; c++) {
      if (Math.abs(c / (cols - 1) - 0.5) <= 0.44) this._setPin(c, 0);
    }
  }

  _getDrapeSpanFactor() {
    return Math.max(0, Math.min(0.95, this.state.p1 / 100));
  }

  _initDrapeTwo(p1, p2, slackNorm) {
    this._drapeRestW = 1.24;
    const h = 0.68 + p2 * 0.62 + slackNorm * 0.12;
    const topY = 1.28;
    const cols = this.cols;
    const rows = this.rows;

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) - 0.5;
        const idx = (r * cols + c) * 3;
        const waveZ = Math.cos(u * Math.PI * 5.0) * 0.012 * (0.22 + v) + hashNoise(c, r, 2) * 0.003;
        this.pos[idx] = u * this._drapeRestW;
        this.pos[idx + 1] = topY - v * h;
        this.pos[idx + 2] = waveZ;
      }
    }
    this._setPin(0, 0);
    this._setPin(cols - 1, 0);
  }

  _applyDrapeSpan(spanFactor) {
    if (this.state.preset !== "drape_two") return;
    const half = (this._drapeRestW || 1.24) * 0.5 * spanFactor;
    const leftIdx = 0;
    const rightIdx = (this.cols - 1) * 3;
    this.pos[leftIdx] = -half;
    this.prev[leftIdx] = -half;
    this.vel[leftIdx] = 0;
    this.pos[rightIdx] = half;
    this.prev[rightIdx] = half;
    this.vel[rightIdx] = 0;
    this._updateAnchorDotPositions();
  }

  _initSphereWrap(p1, p2, slackNorm) {
    const sphereY = 0.88;
    const innerNorm = this.state.innerParam / 100;
    const sphereR = this.state.innerObstacle === "sphere" ? (0.16 + innerNorm * 0.16) : 0.25;
    const size = 0.86 + p1 * 0.56;
    const startY = sphereY + sphereR + 0.026;
    const cols = this.cols;
    const rows = this.rows;
    const midC = Math.floor(cols / 2);
    const midR = Math.floor(rows / 2);
    const roundness = p2;

    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1) - 0.5;
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) - 0.5;
        const su = u * 2;
        const sv = v * 2;
        const diskU = su * Math.sqrt(Math.max(0, 1 - 0.5 * sv * sv)) * 0.5;
        const diskV = sv * Math.sqrt(Math.max(0, 1 - 0.5 * su * su)) * 0.5;
        const mu = u + (diskU - u) * roundness;
        const mv = v + (diskV - v) * roundness;

        const dist = Math.hypot(mu, mv);
        const domeDrop = Math.min(0.18, dist * dist * 0.52) * (0.85 + slackNorm * 0.28);
        const idx = (r * cols + c) * 3;
        this.pos[idx] = mu * size;
        this.pos[idx + 1] = startY - domeDrop + hashNoise(c, r, 3) * 0.0025;
        this.pos[idx + 2] = mv * size;
      }
    }
    this._setPin(midC, midR);
  }

  // ---- Obstacles & Smooth Kinematic Sweeping ----

  _computeTargetColliderParams() {
    const fMode = this.state.floorMode;
    const fNorm = this.state.floorHeight / 100;
    const innerNorm = this.state.innerParam / 100;

    let targetFloorY = -10;
    let targetStepTop = 0.02;
    if (fMode === "ground") {
      targetFloorY = 0.02 + fNorm * 0.64;
    } else if (fMode === "step") {
      targetFloorY = 0.02;
      targetStepTop = 0.26 + fNorm * 0.56;
    }

    const targetStrideDeg = this.state.innerObstacle === "stride"
      ? Math.max(0, Math.min(58, this.state.innerParam))
      : 0;
    const targetCrinolineR = this.state.innerObstacle === "crinoline"
      ? 0.22 + innerNorm * 0.19
      : 0.16;

    return { targetFloorY, targetStepTop, targetStrideDeg, targetCrinolineR };
  }

  _getLowestClothY() {
    let minY = 2.0;
    for (let i = 0; i < this.simCount; i++) {
      const y = this.pos[i * 3 + 1];
      if (y < minY) minY = y;
    }
    return minY;
  }

  _initObstaclesForFreshCloth() {
    const t = this._computeTargetColliderParams();
    const minY = this._getLowestClothY();

    this._anim.targetStrideDeg = t.targetStrideDeg;
    this._anim.strideDeg = 0; // ALWAYS start straight inside skirt so knee pushes cloth outward!

    this._anim.targetCrinolineR = t.targetCrinolineR;
    this._anim.crinolineR = Math.min(0.15, t.targetCrinolineR);

    this._anim.targetFloorY = t.targetFloorY;
    this._anim.floorY = this.state.floorMode === "ground"
      ? Math.min(t.targetFloorY, Math.max(0.0, minY - 0.03))
      : t.targetFloorY;

    this._anim.targetStepTop = t.targetStepTop;
    this._anim.stepTop = this.state.floorMode === "step"
      ? Math.min(t.targetStepTop, Math.max(0.02, minY - 0.03))
      : 0.02;

    this._anim.targetSleeveDeg = this.state.preset === "sleeve_bend" ? this.state.p1 : 0;
    this._anim.sleeveDeg = 0;

    this._anim.targetDrapeSpan = this.state.preset === "drape_two" ? this._getDrapeSpanFactor() : 0.56;
    this._anim.drapeSpan = 0.96;

    this._rebuildObstacles();
    this._syncDynamicColliderTransforms();
  }

  _updateObstaclesLive(innerSwitched, floorSwitched) {
    const t = this._computeTargetColliderParams();
    const minY = this._getLowestClothY();

    this._anim.targetStrideDeg = t.targetStrideDeg;
    if (innerSwitched && this.state.innerObstacle === "stride") {
      this._anim.strideDeg = 0; // Swing smoothly forward from straight inside the skirt!
    }

    this._anim.targetCrinolineR = t.targetCrinolineR;
    if (innerSwitched && this.state.innerObstacle === "crinoline") {
      this._anim.crinolineR = 0.14;
    }

    this._anim.targetFloorY = t.targetFloorY;
    if (floorSwitched && this.state.floorMode === "ground") {
      this._anim.floorY = Math.min(t.targetFloorY, Math.max(0.0, minY - 0.025));
    } else if (this.state.floorMode !== "ground") {
      this._anim.floorY = t.targetFloorY;
    }

    this._anim.targetStepTop = t.targetStepTop;
    if (floorSwitched && this.state.floorMode === "step") {
      // Smoothly lift step from beneath the hanging hem instead of teleporting inside cloth!
      this._anim.stepTop = Math.min(t.targetStepTop, Math.max(0.04, minY - 0.025));
    }

    const canUpdateInPlace =
      !innerSwitched &&
      !floorSwitched &&
      (this.state.innerObstacle === "stride" ||
        this.state.innerObstacle === "crinoline" ||
        this.state.innerObstacle === "none");

    if (!canUpdateInPlace) {
      this._rebuildObstacles();
    }
    this._syncDynamicColliderTransforms();
  }

  _snapCollidersToTarget() {
    this._anim.strideDeg = this._anim.targetStrideDeg;
    this._anim.crinolineR = this._anim.targetCrinolineR;
    this._anim.floorY = this._anim.targetFloorY;
    this._anim.stepTop = this._anim.targetStepTop;
    this._anim.sleeveDeg = this._anim.targetSleeveDeg;
    this._anim.drapeSpan = this._anim.targetDrapeSpan;
    this._syncDynamicColliderTransforms();
  }

  _advanceKinematicColliders(h) {
    const a = this._anim;
    let moved = false;

    if (Math.abs(a.strideDeg - a.targetStrideDeg) > 1e-3) {
      // Max ~180 deg/s (~0.75 deg per 1/240s substep -> 0..58 deg in ~0.3s, 100% poke-free!)
      a.strideDeg = moveToward(a.strideDeg, a.targetStrideDeg, 220 * h);
      moved = true;
    }
    if (Math.abs(a.crinolineR - a.targetCrinolineR) > 1e-4) {
      a.crinolineR = moveToward(a.crinolineR, a.targetCrinolineR, 0.9 * h);
      moved = true;
    }
    if (Math.abs(a.floorY - a.targetFloorY) > 1e-4) {
      a.floorY = moveToward(a.floorY, a.targetFloorY, 2.2 * h);
      moved = true;
    }
    if (Math.abs(a.stepTop - a.targetStepTop) > 1e-4) {
      a.stepTop = moveToward(a.stepTop, a.targetStepTop, 2.2 * h);
      moved = true;
    }
    if (this.state.preset === "sleeve_bend" && Math.abs(a.sleeveDeg - a.targetSleeveDeg) > 1e-3) {
      a.sleeveDeg = moveToward(a.sleeveDeg, a.targetSleeveDeg, 320 * h);
      this._applySleeveAngle(a.sleeveDeg);
    }
    if (this.state.preset === "drape_two" && Math.abs(a.drapeSpan - a.targetDrapeSpan) > 1e-4) {
      a.drapeSpan = moveToward(a.drapeSpan, a.targetDrapeSpan, 2.6 * h);
      this._applyDrapeSpan(a.drapeSpan);
    }

    if (moved) {
      this._syncDynamicColliderTransforms();
    }
  }

  _rebuildObstacles() {
    this._clearGroup(this.propGroup);
    this._clearGroup(this.floorGroup);
    this.innerColliders = [];
    this.floorColliders = [];
    this._sleeveLowerGroup = null;
    this._floorDiskMesh = null;
    this._stepBoxMesh = null;
    this._crinolineDomeMesh = null;
    this._crinolineStandMesh = null;
    this._strideRefs = null;

    const preset = this.state.preset;
    const def = getClothPresetDef(preset);
    const inner = this.state.innerObstacle;
    const innerNorm = this.state.innerParam / 100;
    const propMat = this._getActivePropMat();

    // 1. Inner obstacles (collision radius = visual radius + cloth thickness margin ~0.014m)
    if (def.kind === "skirt") {
      const waistY = 1.18;
      // Tuck pelvis capsules neatly flush below waistband (no protruding spheres above waist!)
      const addTwinPelvis = (hipBotY) => {
        const pelvTop = waistY - 0.105;
        this.innerColliders.push(
          { type: "capsule", ax: -0.044, ay: pelvTop, az: 0, bx: -0.046, by: hipBotY, bz: 0, rA: 0.104, rB: 0.114 },
          { type: "capsule", ax: 0.044, ay: pelvTop, az: 0, bx: 0.046, by: hipBotY, bz: 0, rA: 0.104, rB: 0.114 }
        );
        this.propGroup.add(buildCapsuleVisual(-0.044, pelvTop, 0, -0.046, hipBotY, 0, 0.090, 0.100, propMat));
        this.propGroup.add(buildCapsuleVisual(0.044, pelvTop, 0, 0.046, hipBotY, 0, 0.090, 0.100, propMat));
      };

      if (inner === "legs") {
        const spread = 0.072 + innerNorm * 0.045;
        addTwinPelvis(waistY - 0.19);
        this.innerColliders.push(
          { type: "capsule", ax: -spread, ay: waistY - 0.20, az: 0, bx: -spread * 0.92, by: 0.08, bz: 0, rA: 0.086, rB: 0.060 },
          { type: "capsule", ax: spread, ay: waistY - 0.20, az: 0, bx: spread * 0.92, by: 0.08, bz: 0, rA: 0.086, rB: 0.060 }
        );
        this.propGroup.add(buildCapsuleVisual(-spread, waistY - 0.20, 0, -spread * 0.92, 0.08, 0, 0.070, 0.046, propMat));
        this.propGroup.add(buildCapsuleVisual(spread, waistY - 0.20, 0, spread * 0.92, 0.08, 0, 0.070, 0.046, propMat));
      } else if (inner === "stride") {
        const hipY = waistY - 0.20;
        const thighLen = 0.44;
        const shinLen = 0.44;
        addTwinPelvis(hipY);

        // Collision capsules updated dynamically by _syncDynamicColliderTransforms()
        const colThigh = { type: "capsule", ax: 0.080, ay: hipY, az: 0, bx: 0.082, by: hipY - thighLen, bz: 0, rA: 0.088, rB: 0.078 };
        const colShin = { type: "capsule", ax: 0.082, ay: hipY - thighLen, az: 0, bx: 0.080, by: 0.08, bz: 0, rA: 0.074, rB: 0.058 };
        const colBack = { type: "capsule", ax: -0.080, ay: hipY, az: 0, bx: -0.082, by: 0.08, bz: 0, rA: 0.084, rB: 0.058 };
        this.innerColliders.push(colThigh, colShin, colBack);

        // Articulated visual leg pivots so visuals follow smooth stride angle in real time!
        const rHipPivot = new THREE.Group();
        rHipPivot.position.set(0.080, hipY, 0);
        rHipPivot.add(buildCapsuleVisual(0, 0, 0, 0.002, -thighLen, 0, 0.072, 0.060, propMat));
        const rKneePivot = new THREE.Group();
        rKneePivot.position.set(0.002, -thighLen, 0);
        rKneePivot.add(buildCapsuleVisual(0, 0, 0, -0.002, -shinLen, 0, 0.058, 0.044, propMat));
        rHipPivot.add(rKneePivot);
        this.propGroup.add(rHipPivot);

        const lHipPivot = new THREE.Group();
        lHipPivot.position.set(-0.080, hipY, 0);
        lHipPivot.add(buildCapsuleVisual(0, 0, 0, -0.002, -(thighLen + shinLen), 0, 0.068, 0.044, propMat));
        this.propGroup.add(lHipPivot);

        this._strideRefs = {
          hipY, thighLen, shinLen,
          colThigh, colShin, colBack,
          rHipPivot, rKneePivot, lHipPivot
        };
      } else if (inner === "crinoline") {
        const bellY = waistY - 0.34;
        const r = this._anim.crinolineR;
        addTwinPelvis(waistY - 0.20);
        const colBell = { type: "sphere", x: 0, y: bellY, z: 0, r };
        this.innerColliders.push(colBell);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 26, 20), propMat);
        dome.position.set(0, bellY, 0);
        dome.scale.setScalar(Math.max(0.05, r - 0.014));
        dome.userData.partRole = "prop";
        this.propGroup.add(dome);

        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 1.0, 14), propMat);
        stand.userData.partRole = "prop";
        this.propGroup.add(stand);

        this._crinolineRef = { bellY, colBell, dome, stand };
      }
    } else if (def.kind === "limb") {
      const limbScale = this._getSleeveLimbScale();
      this._sleeveLimbRTop = 0.102 * limbScale;
      this._sleeveLimbRMid = 0.088 * limbScale;
      this._sleeveLimbRBot = 0.076 * limbScale;
      if (inner !== "none") {
        const topY = this._sleeveElbowY + this._sleeveUpperLen;
        const margin = 0.012;
        this.innerColliders.push(
          { type: "capsule", ax: 0, ay: topY, az: 0, bx: 0, by: this._sleeveElbowY, bz: 0, rA: this._sleeveLimbRTop + margin, rB: this._sleeveLimbRMid + margin * 0.85 },
          { type: "capsule", ax: 0, ay: this._sleeveElbowY, az: 0, bx: 0, by: this._sleeveElbowY - this._sleeveLowerLen, bz: 0, rA: this._sleeveLimbRMid + margin * 0.85, rB: this._sleeveLimbRBot + margin }
        );
        this.propGroup.add(buildCapsuleVisual(0, topY + 0.04, 0, 0, this._sleeveElbowY, 0, this._sleeveLimbRTop, this._sleeveLimbRMid, propMat));
        this._sleeveLowerGroup = new THREE.Group();
        this._sleeveLowerGroup.position.set(0, this._sleeveElbowY, 0);
        this._sleeveLowerGroup.add(buildCapsuleVisual(0, 0, 0, 0, -(this._sleeveLowerLen + 0.04), 0, this._sleeveLimbRMid, this._sleeveLimbRBot, propMat));
        this.propGroup.add(this._sleeveLowerGroup);
        // Resize pinned top shoulder cuff (row 0) so switching slim -> thick never pokes upper arm through cuff
        const topCuffR = this._sleeveLimbRTop + Math.max(0.018, (this._sleeveClothExtra || 0.032) * 0.56);
        for (let c = 0; c < this.cols; c++) {
          const ang = (c / this.cols) * TWO_PI;
          const idx = c * 3;
          const nx = Math.cos(ang) * topCuffR;
          const nz = -Math.sin(ang) * topCuffR;
          this.pos[idx] = nx; this.pos[idx + 2] = nz;
          this.prev[idx] = nx; this.prev[idx + 2] = nz;
        }
        this._applySleeveAngle(this._anim.sleeveDeg);
      }
    } else {
      if (inner === "sphere") {
        const r = 0.16 + innerNorm * 0.16;
        const cy = preset === "sphere_wrap" ? 0.88 : (preset === "ruffle_edge" ? 0.96 : 0.78);
        const cz = (preset === "drape_two" || preset === "ruffle_strip") ? -0.02 : (preset === "cape_wind" ? -0.08 : 0);
        this.innerColliders.push({ type: "sphere", x: 0, y: cy, z: cz, r: r + 0.016 });
        const sph = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), propMat);
        sph.position.set(0, cy, cz);
        sph.userData.partRole = "prop";
        this.propGroup.add(sph);
        if (cy - r > 0.06) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.028, cy - r, 14), propMat);
          pole.position.set(0, (cy - r) * 0.5, cz);
          pole.userData.partRole = "prop";
          this.propGroup.add(pole);
        }
      } else if (inner === "pillar") {
        const rad = 0.085 + innerNorm * 0.085;
        const cz = preset === "cape_wind" ? -0.065 : 0;
        const topY = preset === "cape_wind" ? 1.26 : 1.08;
        this.innerColliders.push({ type: "capsule", ax: 0, ay: topY, az: cz, bx: 0, by: 0.16, bz: cz, rA: rad + 0.015, rB: rad * 0.86 + 0.015 });
        this.propGroup.add(buildCapsuleVisual(0, topY, cz, 0, 0.16, cz, rad, rad * 0.86, propMat));
        if (preset === "cape_wind") {
          this.innerColliders.push({ type: "capsule", ax: -0.17, ay: 1.28, az: cz, bx: 0.17, by: 1.28, bz: cz, rA: 0.092, rB: 0.092 });
          this.propGroup.add(buildCapsuleVisual(-0.17, 1.28, cz, 0.17, 1.28, cz, 0.076, 0.076, propMat));
        }
      } else if (inner === "ramp") {
        const topY = 0.36 + innerNorm * 0.52;
        const minX = -0.34, maxX = 0.34, minY = 0.0, maxY = topY, minZ = -0.22, maxZ = 0.22;
        const m = 0.016;
        this.innerColliders.push({
          type: "box",
          minX: minX - m, maxX: maxX + m,
          minY, maxY: maxY + m,
          minZ: minZ - m, maxZ: maxZ + m,
          bevel: 0.026
        });
        const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), propMat);
        boxMesh.position.set(0, (minY + maxY) * 0.5, 0);
        boxMesh.userData.partRole = "prop";
        this.propGroup.add(boxMesh);
      }

      if (preset === "drape_two" || preset === "ruffle_strip") {
        const railY = preset === "drape_two" ? 1.28 : 1.14;
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.38, 12), propMat);
        rail.rotation.z = Math.PI * 0.5;
        rail.position.set(0, railY, -0.032);
        rail.userData.partRole = "prop";
        this.propGroup.add(rail);
      }
    }

    // 2. Floor / Beveled Step Obstruction (dynamic height swept smoothly)
    const fMode = this.state.floorMode;
    if (fMode === "ground") {
      const disk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.70, 0.72, 0.018, 40),
        this.materials.floorClay
      );
      disk.userData.partRole = "floor";
      this.floorGroup.add(disk);
      this._floorDiskMesh = disk;
    } else if (fMode === "step") {
      const minX = 0.02, maxX = 0.68, minZ = -0.46, maxZ = 0.46;
      const m = 0.016;
      const colStep = {
        type: "box",
        minX: minX - m, maxX: maxX + m,
        minY: 0.0, maxY: this._anim.stepTop + m,
        minZ: minZ - m, maxZ: maxZ + m,
        bevel: 0.028
      };
      this.floorColliders.push(colStep);

      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(maxX - minX, 1.0, maxZ - minZ),
        this.materials.floorClay
      );
      stepMesh.position.set((minX + maxX) * 0.5, 0.5, 0);
      stepMesh.userData.partRole = "floor";
      this.floorGroup.add(stepMesh);
      this._stepRef = { colStep, stepMesh, margin: m };
    } else {
      this.floorY = -10;
    }
  }

  _syncDynamicColliderTransforms() {
    // 1. Striding leg capsules + visual rig
    if (this._strideRefs && this.state.innerObstacle === "stride") {
      const s = this._strideRefs;
      const deg = Math.max(0, Math.min(58, this._anim.strideDeg));
      const rad = deg * DEG2RAD;
      const backRad = deg * 0.40 * DEG2RAD;

      // Forward right leg: thigh swings forward (+Z), knee bends slightly back so shin hangs naturally
      const rKneeY = s.hipY - Math.cos(rad) * s.thighLen;
      const rKneeZ = Math.sin(rad) * s.thighLen;
      const shinWorldRad = rad * 0.34; // positive = still slightly forward from vertical
      const rAnkleY = Math.max(0.08, rKneeY - Math.cos(shinWorldRad) * s.shinLen);
      const rAnkleZ = rKneeZ + Math.sin(shinWorldRad) * s.shinLen;

      // Back left leg: trails behind (-Z)
      const backTotal = s.thighLen + s.shinLen;
      const lAnkleY = Math.max(0.08, s.hipY - Math.cos(backRad) * backTotal);
      const lAnkleZ = -Math.sin(backRad) * backTotal;

      s.colThigh.bx = 0.082; s.colThigh.by = rKneeY; s.colThigh.bz = rKneeZ;
      s.colShin.ax = 0.082; s.colShin.ay = rKneeY; s.colShin.az = rKneeZ;
      s.colShin.bx = 0.080; s.colShin.by = rAnkleY; s.colShin.bz = rAnkleZ;
      s.colBack.bx = -0.082; s.colBack.by = lAnkleY; s.colBack.bz = lAnkleZ;

      // Three.js rotation around +X: rotating (0, -L, 0) by -rad gives (0, -L cos(rad), +L sin(rad))!
      s.rHipPivot.rotation.x = -rad;
      s.rKneePivot.rotation.x = rad - shinWorldRad;
      s.lHipPivot.rotation.x = backRad;
    }

    // 2. Crinoline bell
    if (this._crinolineRef && this.state.innerObstacle === "crinoline") {
      const c = this._crinolineRef;
      const r = this._anim.crinolineR;
      c.colBell.r = r;
      c.dome.scale.setScalar(Math.max(0.05, r - 0.014));
      const standH = Math.max(0.08, c.bellY - r);
      c.stand.scale.set(1, standH, 1);
      c.stand.position.set(0, standH * 0.5, 0);
    }

    // 3. Ground plane & disk
    if (this.state.floorMode === "ground") {
      this.floorY = this._anim.floorY;
      if (this._floorDiskMesh) {
        this._floorDiskMesh.position.set(0, this.floorY - 0.015, 0);
      }
    } else if (this.state.floorMode === "step") {
      this.floorY = 0.02;
      if (this._stepRef) {
        const h = Math.max(0.02, this._anim.stepTop);
        this._stepRef.colStep.maxY = h + this._stepRef.margin;
        this._stepRef.stepMesh.scale.y = h;
        this._stepRef.stepMesh.position.y = h * 0.5;
      }
    } else {
      this.floorY = -10;
    }
  }

  // ---- Constraints: Structural Stretch + Bias Shear + True Signed Dihedral Bending + LRA ----

  _buildConstraints() {
    const cols = this.cols;
    const rows = this.rows;
    const wrapped = this.wrapped;
    const preset = this.state.preset;
    const isPleat = preset === "pleat_skirt";
    const pleatSharp = this._normP(2);

    const sA = [], sB = [], sR = [];
    const shA = [], shB = [], shR = [];

    const dist = (i, j) => {
      const ix = i * 3, jx = j * 3;
      const dx = this.pos[ix] - this.pos[jx];
      const dy = this.pos[ix + 1] - this.pos[jx + 1];
      const dz = this.pos[ix + 2] - this.pos[jx + 2];
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    };

    const addDist = (arrA, arrB, arrR, i, j, scale = 1.0) => {
      const d = dist(i, j) * scale;
      if (d > 1e-5) {
        arrA.push(i);
        arrB.push(j);
        arrR.push(d);
      }
    };

    const slackVertScale = (preset === "drape_two" || preset === "sphere_wrap")
      ? 1.0 + ((this.state.slack - 50) / 50) * 0.05
      : 1.0;

    for (let r = 0; r < rows; r++) {
      const horizScale = this._rowHorizExcess ? this._rowHorizExcess[r] : 1.0;
      // For sleeve_bend, concentrate extra longitudinal slack around elbow (sin^2 bell), taut at cuffs!
      let rowVertScale = slackVertScale;
      if (preset === "sleeve_bend" && r + 1 < rows) {
        const vm = (r + 0.5) / (rows - 1);
        const s = Math.sin(vm * Math.PI);
        rowVertScale = 1.0 + (this._sleeveVertSlack || 0.06) * s * s;
      }
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;

        // Horizontal structural (weft)
        if (c + 1 < cols) {
          addDist(sA, sB, sR, i, i + 1, horizScale);
        } else if (wrapped) {
          addDist(sA, sB, sR, i, r * cols, horizScale);
        }

        // Vertical structural (warp)
        if (r + 1 < rows) {
          addDist(sA, sB, sR, i, i + cols, rowVertScale);
        }

        // Bias shear diagonals
        if (r + 1 < rows) {
          const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
          if (nextC >= 0) {
            const nextH = this._rowHorizExcess
              ? (this._rowHorizExcess[r] + this._rowHorizExcess[r + 1]) * 0.5
              : 1.0;
            const diagScale = Math.sqrt(0.5 + 0.5 * nextH * nextH);
            addDist(shA, shB, shR, i, (r + 1) * cols + nextC, diagScale);
            addDist(shA, shB, shR, r * cols + nextC, (r + 1) * cols + c, diagScale);
          }
        }
      }
    }

    this.structA = new Uint16Array(sA);
    this.structB = new Uint16Array(sB);
    this.structRest = new Float32Array(sR);
    this.shearA = new Uint16Array(shA);
    this.shearB = new Uint16Array(shB);
    this.shearRest = new Float32Array(shR);

    // True Signed Dihedral Bending constraints across all interior triangle pairs:
    // Vertical edges, Horizontal edges, and Quad-Diagonal edges (isotropic fabric bending!).
    // On pleat_skirt, ONLY the knife-fold edges (sub === 2 ridge & sub === 3 valley) get
    // ironed crease rest angles + crisp crease compliance; horizontal & panel edges remain soft cloth!
    const b1 = [], b2 = [], b3 = [], b4 = [], bAng = [], bAlpha = [], bKind = [];

    const addBend = (p1, p2, p3, p4, restAngle, alphaOverride, kind) => {
      b1.push(p1); b2.push(p2); b3.push(p3); b4.push(p4);
      bAng.push(restAngle);
      bAlpha.push(alphaOverride);
      bKind.push(kind);
    };

    for (let r = 0; r < rows; r++) {
      const v = r / Math.max(1, rows - 1);
      for (let c = 0; c < cols; c++) {
        // 1. Vertical shared edge: a=(r,c) -> d=(r+1,c)
        if (r + 1 < rows) {
          const prevC = c > 0 ? c - 1 : (wrapped ? cols - 1 : -1);
          const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
          if (prevC >= 0 && nextC >= 0) {
            const p1 = r * cols + c;
            const p2 = (r + 1) * cols + c;
            const p3 = r * cols + nextC;
            const p4 = (r + 1) * cols + prevC;
            if (isPleat) {
              const sub = c & 3;
              if (sub === 2 || sub === 3) {
                // Knife-pleat ironed crease: crisp from waist to mid-skirt,
                // softly relaxing in the bottom 25% so hem pools gracefully on steps/floor!
                const initAng = computeSignedDihedral(this.pos, p1 * 3, p2 * 3, p3 * 3, p4 * 3);
                const clampedRest = Math.max(-2.35, Math.min(2.35, initAng));
                const restScale = (0.72 + 0.28 * pleatSharp) * (1.0 - v * 0.18);
                const hemRelax = 0.60 + Math.pow(v, 1.45) * 2.45;
                const creaseAlpha = (0.045 + (1.0 - pleatSharp) * 0.28) * hemRelax;
                addBend(p1, p2, p3, p4, clampedRest * restScale, creaseAlpha, sub === 3 ? 2 : 0);
              } else {
                addBend(p1, p2, p3, p4, 0, -1, 0);
              }
            } else {
              addBend(p1, p2, p3, p4, 0, preset === "sleeve_bend" ? -1.8 : -1, 1);
            }
          }
        }

        // 2. Horizontal shared edge: a=(r,c) -> b=(r,nextC)
        if (r > 0 && r + 1 < rows) {
          const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
          if (nextC >= 0) {
            const p1 = r * cols + c;
            const p2 = r * cols + nextC;
            const p3 = (r - 1) * cols + nextC;
            const p4 = (r + 1) * cols + c;
            const hAlpha = isPleat ? -1.25 : (preset === "sleeve_bend" ? -2.2 : -1);
            // Suppress horizontal crease ticks on pleat_skirt (step pooling stays clean!)
            addBend(p1, p2, p3, p4, 0, hAlpha, isPleat ? 0 : 1);
          }
        }

        // 3. Quad diagonal shared edge: b=(r,nextC) -> d=(r+1,c)
        if (r + 1 < rows) {
          const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
          if (nextC >= 0) {
            const p1 = r * cols + nextC;
            const p2 = (r + 1) * cols + c;
            const p3 = (r + 1) * cols + nextC;
            const p4 = r * cols + c;
            const dAlpha = preset === "sleeve_bend" ? -2.2 : -1.25;
            const isDiagonalCreaseVis = (preset === "sleeve_bend" || preset === "drape_two") ? 1 : 0;
            addBend(p1, p2, p3, p4, 0, dAlpha, isDiagonalCreaseVis);
          }
        }
      }
    }

    this.bendP1 = new Uint16Array(b1);
    this.bendP2 = new Uint16Array(b2);
    this.bendP3 = new Uint16Array(b3);
    this.bendP4 = new Uint16Array(b4);
    this.bendRestAngle = new Float32Array(bAng);
    this.bendAlphaArr = new Float32Array(bAlpha);
    this.bendIsCrease = new Uint8Array(bKind);
    this._edgeValley = new Float32Array(b1.length);

    // Long-Range Attachments (LRA): exact geodesic tether to pin(s), eliminates rubbery stretch!
    const lraP = [], lraPin = [], lraD = [];
    if (preset === "pleat_skirt" || preset === "flare_skirt" || preset === "ruffle_edge" || preset === "ruffle_strip") {
      // Geodesic vertical length down each column from row 0 pin
      for (let c = 0; c < cols; c++) {
        let acc = 0;
        const pinIdx = c;
        for (let r = 1; r < rows; r++) {
          const cur = r * cols + c;
          acc += dist((r - 1) * cols + c, cur);
          lraP.push(cur);
          lraPin.push(pinIdx);
          lraD.push(acc * 1.015);
        }
      }
    } else if (preset === "cape_wind") {
      for (let c = 0; c < cols; c++) {
        // Nearest pinned shoulder particle in row 0
        let bestPin = this.pinIds[0] || 0;
        let bestD = Infinity;
        for (let k = 0; k < this.pinIds.length; k++) {
          const d0 = dist(c, this.pinIds[k]);
          if (d0 < bestD) { bestD = d0; bestPin = this.pinIds[k]; }
        }
        let acc = bestD;
        for (let r = 1; r < rows; r++) {
          const cur = r * cols + c;
          acc += dist((r - 1) * cols + c, cur);
          lraP.push(cur);
          lraPin.push(bestPin);
          lraD.push(acc * 1.02);
        }
      }
    } else if (preset === "drape_two") {
      // Tether every vertex to BOTH corner pins using exact flat-sheet Euclidean distance
      const leftPin = 0;
      const rightPin = cols - 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (this.invMass[i] === 0) continue;
          const dL = dist(i, leftPin) * slackVertScale;
          const dR = dist(i, rightPin) * slackVertScale;
          lraP.push(i); lraPin.push(leftPin); lraD.push(dL * 1.012);
          lraP.push(i); lraPin.push(rightPin); lraD.push(dR * 1.012);
        }
      }
    } else if (preset === "sphere_wrap" && this.pinIds.length > 0) {
      const centerPin = this.pinIds[0];
      for (let i = 0; i < this.simCount; i++) {
        if (this.invMass[i] === 0) continue;
        const dC = dist(i, centerPin) * slackVertScale;
        lraP.push(i); lraPin.push(centerPin); lraD.push(dC * 1.02);
      }
    }

    this.lraParticle = new Uint16Array(lraP);
    this.lraPin = new Uint16Array(lraPin);
    this.lraMaxDist = new Float32Array(lraD);
  }

  // ---- Visual Meshes (Selective Knife-Crease Splitting for Pleat Skirt!) ----

  _buildVisualMeshes() {
    const cols = this.cols;
    const rows = this.rows;
    const vCols = this.vCols;
    const visCount = this.visCount;

    const positions = new Float32Array(visCount * 3);
    const normals = new Float32Array(visCount * 3);
    const uvs = new Float32Array(visCount * 2);
    const colors = new Float32Array(visCount * 3);
    colors.fill(1.0);

    const indices = [];

    if (this.pleatSubCols === 4) {
      // Selective crease splitting:
      // Each 4-col pleat (sim sub 0, 1, 2, 3) emits 6 visual columns:
      //   vc+0 -> sim sub 0 (smooth panel start)
      //   vc+1 -> sim sub 1 (smooth panel mid)
      //   vc+2 -> sim sub 2 LEFT side (outer knife edge, panel-side normal!)
      //   vc+3 -> sim sub 2 RIGHT side (outer knife edge, under-fold-side normal!)
      //   vc+4 -> sim sub 3 LEFT side (inner valley, under-fold-side normal!)
      //   vc+5 -> sim sub 3 RIGHT side (inner valley, return-side normal!)
      // Final wrap column (vCols - 1) -> sim col 0.
      const pleatCount = cols / 4;
      this._pleatVisSimCol = new Uint16Array(vCols);
      this._pleatVisSplitMode = new Uint8Array(vCols);
      this._pleatVisCreaseCol = new Uint16Array(vCols);

      let vc = 0;
      for (let p = 0; p < pleatCount; p++) {
        const c0 = p * 4;
        const c1 = c0 + 1;
        const c2 = c0 + 2;
        const c3 = c0 + 3;
        const cNext = (c0 + 4) % cols;

        this._pleatVisSimCol[vc] = c0; this._pleatVisSplitMode[vc] = 0; this._pleatVisCreaseCol[vc] = c1; vc++;
        this._pleatVisSimCol[vc] = c1; this._pleatVisSplitMode[vc] = 0; this._pleatVisCreaseCol[vc] = c2; vc++;
        this._pleatVisSimCol[vc] = c2; this._pleatVisSplitMode[vc] = 1; this._pleatVisCreaseCol[vc] = c1; vc++;
        this._pleatVisSimCol[vc] = c2; this._pleatVisSplitMode[vc] = 2; this._pleatVisCreaseCol[vc] = c3; vc++;
        this._pleatVisSimCol[vc] = c3; this._pleatVisSplitMode[vc] = 1; this._pleatVisCreaseCol[vc] = c2; vc++;
        this._pleatVisSimCol[vc] = c3; this._pleatVisSplitMode[vc] = 2; this._pleatVisCreaseCol[vc] = cNext; vc++;
      }
      this._pleatVisSimCol[vc] = 0;
      this._pleatVisSplitMode[vc] = 0;
      this._pleatVisCreaseCol[vc] = 1;

      // Integrate true horizontal rest arc-length along middle row so stripes/plaid stay uniform across pleats
      const midRow = Math.min(rows - 1, (rows * 0.5) | 0);
      const colArcU = new Float32Array(vCols);
      let accArc = 0;
      for (let c = 1; c < vCols; c++) {
        const scA = this._pleatVisSimCol[c - 1];
        const scB = this._pleatVisSimCol[c];
        if (scA !== scB) {
          const ia = (midRow * cols + scA) * 3;
          const ib = (midRow * cols + scB) * 3;
          accArc += Math.hypot(
            this.pos[ib] - this.pos[ia],
            this.pos[ib + 1] - this.pos[ia + 1],
            this.pos[ib + 2] - this.pos[ia + 2]
          );
        }
        colArcU[c] = accArc;
      }
      const invTotalArc = accArc > 1e-5 ? 1.0 / accArc : 1.0 / Math.max(1, cols);

      for (let r = 0; r < rows; r++) {
        const v = 1 - r / (rows - 1);
        for (let c = 0; c < vCols; c++) {
          const u = c === vCols - 1 ? 1.0 : colArcU[c] * invTotalArc;
          const uvIdx = (r * vCols + c) * 2;
          uvs[uvIdx] = u;
          uvs[uvIdx + 1] = v;
        }
      }

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < vCols - 1; c++) {
          if (this._pleatVisSimCol[c] === this._pleatVisSimCol[c + 1]) continue;
          const a = r * vCols + c;
          const b = a + 1;
          const d = (r + 1) * vCols + c;
          const e = d + 1;
          indices.push(a, d, b);
          indices.push(b, d, e);
        }
      }
    } else {
      this._pleatVisSimCol = null;
      this._pleatVisSplitMode = null;
      this._pleatVisCreaseCol = null;

      for (let r = 0; r < rows; r++) {
        const v = 1 - r / (rows - 1);
        for (let c = 0; c < vCols; c++) {
          const u = c / (vCols - 1);
          const uvIdx = (r * vCols + c) * 2;
          uvs[uvIdx] = u;
          uvs[uvIdx + 1] = v;
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < vCols - 1; c++) {
          const a = r * vCols + c;
          const b = a + 1;
          const d = (r + 1) * vCols + c;
          const e = d + 1;
          indices.push(a, d, b);
          indices.push(b, d, e);
        }
      }
    }

    this.clothGeo = new THREE.BufferGeometry();
    this.clothGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.clothGeo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    this.clothGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    this.clothGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.clothGeo.setIndex(indices);

    this.clothMesh = new THREE.Mesh(this.clothGeo, this.materials.clay);
    this.clothMesh.userData.partRole = "cloth";
    this.clothMesh.castShadow = true;
    this.clothMesh.receiveShadow = true;
    this.clothMesh.frustumCulled = false;
    this.root.add(this.clothMesh);

    this.clothWireMesh = new THREE.Mesh(this.clothGeo, this.materials.wireLine);
    this.clothWireMesh.userData.isWireOverlay = true;
    this.clothWireMesh.frustumCulled = false;
    this.clothWireMesh.visible = false;
    this.root.add(this.clothWireMesh);

    const maxCreaseEdges = this.bendP1 ? this.bendP1.length : 1;
    this.creasePosArr = new Float32Array(Math.max(1, maxCreaseEdges) * 6);
    this.creaseGeo = new THREE.BufferGeometry();
    const creaseAttr = new THREE.BufferAttribute(this.creasePosArr, 3);
    creaseAttr.setUsage(THREE.DynamicDrawUsage);
    this.creaseGeo.setAttribute("position", creaseAttr);
    this.creaseGeo.setDrawRange(0, 0);

    this.creaseLines = new THREE.LineSegments(this.creaseGeo, this.materials.creaseMat);
    this.creaseLines.renderOrder = 2;
    this.creaseLines.frustumCulled = false;
    this.root.add(this.creaseLines);

    // Open cloth border outline segments (hem, waistband/collar, side borders on non-wrapped sheets):
    // Gives open double-sided anime cloth a clean, zero-glitch Japanese ink hem silhouette!
    const bEdges = [];
    // Top row (r = 0) and bottom hem (r = rows - 1)
    for (let c = 0; c < cols; c++) {
      const nextC = c + 1 < cols ? c + 1 : (this.wrapped ? 0 : -1);
      if (nextC >= 0) {
        bEdges.push(c, nextC);
        bEdges.push((rows - 1) * cols + c, (rows - 1) * cols + nextC);
      }
    }
    // Left & right free borders for open sheets (drape_two, cape_wind, ruffle_strip, sphere_wrap)
    if (!this.wrapped) {
      for (let r = 0; r < rows - 1; r++) {
        bEdges.push(r * cols, (r + 1) * cols);
        bEdges.push(r * cols + (cols - 1), (r + 1) * cols + (cols - 1));
      }
    }
    this.borderEdges = new Uint16Array(bEdges);
    this.borderPosArr = new Float32Array(Math.max(1, bEdges.length) * 3);
    this.borderGeo = new THREE.BufferGeometry();
    const borderAttr = new THREE.BufferAttribute(this.borderPosArr, 3);
    borderAttr.setUsage(THREE.DynamicDrawUsage);
    this.borderGeo.setAttribute("position", borderAttr);
    this.borderGeo.setDrawRange(0, bEdges.length);

    this.borderLines = new THREE.LineSegments(this.borderGeo, this.materials.borderMat);
    this.borderLines.renderOrder = 3;
    this.borderLines.frustumCulled = false;
    this.root.add(this.borderLines);
  }

  _rebuildAnchorDots() {
    this._clearGroup(this.anchorGroup);
    if (this.state.preset !== "drape_two" && this.state.preset !== "sphere_wrap") return;
    for (const pIdx of this.pinIds) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), this.materials.anchorMat);
      dot.userData.pinParticle = pIdx;
      dot.position.set(this.pos[pIdx * 3], this.pos[pIdx * 3 + 1], this.pos[pIdx * 3 + 2] + 0.008);
      this.anchorGroup.add(dot);
    }
  }

  _updateAnchorDotPositions() {
    for (const child of this.anchorGroup.children) {
      const pIdx = child.userData.pinParticle;
      if (typeof pIdx === "number") {
        child.position.set(this.pos[pIdx * 3], this.pos[pIdx * 3 + 1], this.pos[pIdx * 3 + 2] + 0.008);
      }
    }
  }

  _updateLiveDeformTarget() {
    if (this.state.preset === "sleeve_bend") {
      this._anim.targetSleeveDeg = this.state.p1;
    } else if (this.state.preset === "drape_two") {
      this._anim.targetDrapeSpan = this._getDrapeSpanFactor();
    }
  }

  _getActivePropMat() {
    if (this.renderStyle === "wireframe") return this.materials.propWire;
    if (this.state.propVis === "ghost") return this.materials.propGhost;
    if (this.renderStyle === "toon" || this.renderStyle === "cel") return this.materials.propToon;
    return this.materials.propClay;
  }

  _applyVisualSettings() {
    const f = CLOTH_FABRIC_MAP[this.state.fabric] || CLOTH_FABRICS[1];
    const sDef = CLOTH_STYLE_MAP[this.state.style] || CLOTH_STYLES[1];
    const style = this.renderStyle;
    const isCel = style === "cel";
    const isToon = style === "toon" || isCel;
    const outlineOn = isCel ? (Number(this.celConfig.outline) > 0.01) : !!this.toonOutline;
    const tex = this.patterns[this.state.pattern] || null;

    this.materials.clay.map = tex;
    this.materials.clay.roughness = sDef.id === "planar" ? Math.max(0.90, f.roughness) : f.roughness;
    if ("sheen" in this.materials.clay) {
      this.materials.clay.sheen = f.sheen * sDef.sheenMul;
      this.materials.clay.sheenRoughness = f.sheenRoughness;
    }
    this.materials.clay.needsUpdate = true;

    const u = this.materials.animeCel.uniforms;
    u.uMap.value = tex;
    u.uHasMap.value = tex ? 1.0 : 0.0;
    u.uGraphicMode.value = isCel ? 0.85 : (sDef.id === "natural" ? 0.0 : 0.45);
    u.uInkStrength.value = (isToon && outlineOn)
      ? (isCel ? Math.min(1.2, 0.45 + (Number(this.celConfig.outline) || 1.0) * 0.45) : 0.85)
      : 0.0;
    this.setLightState(this._lightState);

    if (this.clothMesh && this.clothWireMesh) {
      if (style === "wireframe") {
        this.clothMesh.material = this.materials.wireOccluder;
        this.clothWireMesh.visible = true;
      } else if (style === "matcap" && this._externalMatcapMat) {
        this.clothMesh.material = this._externalMatcapMat;
        this.clothWireMesh.visible = false;
      } else if (isToon) {
        this.clothMesh.material = this.materials.animeCel;
        this.clothWireMesh.visible = false;
      } else {
        this.clothMesh.material = this.materials.clay;
        this.clothWireMesh.visible = false;
      }
    }

    const showProps = this.state.propVis !== "hidden";
    const propMat = this._getActivePropMat();
    this.propGroup.visible = showProps;
    this.anchorGroup.visible = showProps;
    this.propGroup.traverse((n) => {
      if (n.isMesh) {
        n.material = propMat;
        n.castShadow = this.state.propVis === "solid";
        n.receiveShadow = this.state.propVis === "solid";
      }
    });

    this.floorGroup.visible = showProps && this.state.floorMode !== "none";
    const floorMat = style === "wireframe"
      ? this.materials.propWire
      : (this.state.propVis === "ghost" ? this.materials.floorGhost : this.materials.floorClay);
    this.floorGroup.traverse((n) => {
      if (n.isMesh) {
        n.material = floorMat;
        n.receiveShadow = true;
      }
    });

    const celInkHex = isCel
      ? (this.celConfig.preset === "warm" ? 0x4a3235 : this.celConfig.preset === "vivid" ? 0x1d243b : this.celConfig.preset === "mono" ? 0x1e2024 : 0x243042)
      : (this.isLightTheme ? 0x222d3e : 0x243042);

    if (this.borderLines) {
      this.borderLines.visible = isToon && outlineOn;
      this.materials.borderMat.color.setHex(celInkHex);
      this.materials.borderMat.opacity = 0.78;
    }

    if (this.creaseLines) {
      this.creaseLines.visible = !!this.state.showCrease;
      if (style === "wireframe") {
        this.materials.creaseMat.color.setHex(0xf2c679);
        this.materials.creaseMat.opacity = 0.84;
      } else if (isToon) {
        this.materials.creaseMat.color.setHex(celInkHex);
        this.materials.creaseMat.opacity = 0.72;
      } else if (this.isLightTheme) {
        this.materials.creaseMat.color.setHex(0x22303e);
        this.materials.creaseMat.opacity = 0.44;
      } else {
        this.materials.creaseMat.color.setHex(0x21303f);
        this.materials.creaseMat.opacity = 0.40;
      }
    }
  }

  _runSubsteps(frames) {
    for (let i = 0; i < frames; i++) {
      this._stepFrameInternal(1 / 60, true);
    }
  }

  stepFrame(dtSec) {
    if (this._pendingWarmup && this._pendingWarmup.remaining > 0) {
      const t0 = typeof performance !== "undefined" ? performance.now() : 0;
      let ran = 0;
      while (this._pendingWarmup && this._pendingWarmup.remaining > 0 && ran < 6) {
        this._advanceWarmupStep();
        ran++;
        if (ran >= 2 && t0 > 0 && (performance.now() - t0) > 10) break;
      }
      this._syncVisualGeometry();
      return true;
    }
    if (this.state.frozen) return false;
    const clampedDt = Math.max(0.008, Math.min(0.020, dtSec || 0.0167));
    const speed = this._stepFrameInternal(clampedDt, true);
    this._syncVisualGeometry();

    if (this.gustEnergy > 0) {
      this.gustEnergy *= 0.93;
      if (this.gustEnergy < 0.015) this.gustEnergy = 0;
    }

    if (this.awakeFrames > 0) this.awakeFrames--;

    if (this.state.wind > 0 || this.gustEnergy > 0.02 || this._isColliderSweeping()) {
      this.quietFrames = 0;
      this.active = true;
      return true;
    }

    if (speed < 0.018 && this.awakeFrames === 0) {
      this.quietFrames++;
      if (this.quietFrames >= 14) {
        this.active = false;
        return false;
      }
    } else if (speed < 0.008) {
      this.quietFrames++;
    } else {
      this.quietFrames = 0;
    }
    if (this.quietFrames >= 50) {
      this.active = false;
      return false;
    }
    return true;
  }

  // ---- Core Substepped XPBD Physics Solver ----

  _stepFrameInternal(dt, advanceColliders = true) {
    const f = CLOTH_FABRIC_MAP[this.state.fabric] || CLOTH_FABRICS[1];
    const sDef = CLOTH_STYLE_MAP[this.state.style] || CLOTH_STYLES[0];
    const h = dt / SUBSTEPS;
    const invH = 1 / h;
    const h2 = h * h;

    // Precompute smooth normals once per frame for aerodynamic wind & drag!
    this._computeSimNormals();

    const pos = this.pos;
    const prev = this.prev;
    const vel = this.vel;
    const invMass = this.invMass;
    const contactFlag = this.contactFlag;
    const contactN = this.contactN;
    const simNormals = this.simNormals;
    const n = this.simCount;

    const gravY = -f.gravity * (this.state.gravity / 100);
    const windStrength = (this.state.wind / 100) * 9.8 * f.windMul;
    const wRad = this.state.windAz * DEG2RAD;
    const windDirX = Math.sin(wRad);
    const windDirZ = Math.cos(wRad);
    const baseWx = windDirX * windStrength;
    const baseWz = windDirZ * windStrength;
    const gustMag = this.gustEnergy * 7.5 * f.windMul;
    const hasWind = windStrength > 0.01 || gustMag > 0.01;
    const isCalm = !hasWind && !this._isColliderSweeping();

    // Slightly stronger ambient air damping when calm so cloth settles cleanly like real fabric
    const linDragExp = Math.exp(-(isCalm ? f.airDrag * 1.45 : f.airDrag * 0.72) * h);
    const normalDragK = (isCalm ? f.normalDrag * 1.35 : f.normalDrag * 0.7) * h;

    const stretchAlphaTilde = f.stretchAlpha / h2;
    const shearMul = this.state.preset === "sleeve_bend" ? 2.2 : 1.0;
    const shearAlphaTilde = (f.shearAlpha * shearMul * (sDef.id === "planar" ? 0.82 : 1.0)) / h2;
    const effBendAlpha = f.bendAlpha * sDef.bendMul;
    const bendPasses = f.bendPasses || 1;
    const bendInvH2 = 1.0 / h2;

    let rmsSpeed = 0;

    for (let sub = 0; sub < SUBSTEPS; sub++) {
      this.simTime += h;
      const t = this.simTime;

      if (advanceColliders) {
        this._advanceKinematicColliders(h);
      }

      // 1. External forces (gravity + normal-dependent aerodynamics) & prediction
      for (let i = 0; i < n; i++) {
        if (invMass[i] === 0) continue;
        const idx = i * 3;
        const x = pos[idx], y = pos[idx + 1], z = pos[idx + 2];
        prev[idx] = x;
        prev[idx + 1] = y;
        prev[idx + 2] = z;

        let vx = vel[idx];
        let vy = vel[idx + 1] + gravY * h;
        let vz = vel[idx + 2];

        const nx = simNormals[idx], ny = simNormals[idx + 1], nz = simNormals[idx + 2];

        if (hasWind) {
          // Traveling wave + curl turbulence along actual wind vector for lush billowing S-waves!
          const along = x * windDirX + z * windDirZ;
          const across = -x * windDirZ + z * windDirX;
          const phase = t * 5.6 - along * 4.5 + y * 4.2 + Math.sin(across * 3.5 + t * 2.1) * 0.8;
          const flutter = 0.76 + 0.34 * Math.sin(phase) + 0.16 * Math.cos(t * 8.2 - along * 6.8 + across * 4.0);
          const wx = (baseWx + this.gustDirX * gustMag) * flutter;
          const wy = (Math.sin(phase * 1.15) * 0.24 + 0.10) * (windStrength + gustMag);
          const wz = (baseWz + this.gustDirZ * gustMag) * flutter;

          // Realistic quadratic-linear aerodynamic drag along surface normal + tangential shear
          const rvx = wx - vx;
          const rvy = wy - vy;
          const rvz = wz - vz;
          const vn = rvx * nx + rvy * ny + rvz * nz;
          const aeroN = vn * (1.85 + 0.24 * Math.abs(vn)) * h;
          const aeroT = 0.58 * h;
          vx += nx * aeroN + rvx * aeroT;
          vy += ny * aeroN + rvy * aeroT;
          vz += nz * aeroN + rvz * aeroT;
        } else {
          // Anisotropic air cushioning: resists slapping perpendicular to cloth plane
          const vn = vx * nx + vy * ny + vz * nz;
          const dampN = Math.min(0.45, normalDragK);
          vx -= nx * vn * dampN;
          vy -= ny * vn * dampN;
          vz -= nz * vn * dampN;
        }

        vx *= linDragExp;
        vy *= linDragExp;
        vz *= linDragExp;

        pos[idx] = x + vx * h;
        pos[idx + 1] = y + vy * h;
        pos[idx + 2] = z + vz * h;
      }

      // 2. XPBD Structural stretch (2 alternating-direction passes -> crisp inextensible warp/weft!)
      const rev0 = (sub & 1) === 1;
      this._solveDistanceXPBD(this.structA, this.structB, this.structRest, stretchAlphaTilde, rev0);
      this._solveDistanceXPBD(this.structA, this.structB, this.structRest, stretchAlphaTilde, !rev0);

      // 3. Long-Range Attachments (LRA): guarantees 0% rubbery elongation!
      if (this.lraParticle.length > 0) {
        this._solveLRA();
      }

      // 4. XPBD Soft Bias Shear (allows graceful diagonal draping!)
      this._solveDistanceXPBD(this.shearA, this.shearB, this.shearRest, shearAlphaTilde, rev0);

      // 5. True Signed Dihedral Angle Bending (cache final substep theta for _syncVisualGeometry!)
      const cacheTheta = sub === SUBSTEPS - 1;
      for (let bp = 0; bp < bendPasses; bp++) {
        this._solveDihedralBendingXPBD(effBendAlpha, bendInvH2, ((sub + bp) & 1) === 1, cacheTheta && bp === bendPasses - 1);
      }

      // 6. Analytic SDF Collisions (vertex + edge-midpoint anti-poke-through!)
      contactFlag.fill(0);
      this._solveObstacleCollisions();

      // 7. Spatial-Hash Self-Collision (every other substep = 2x/frame, prevents black flat crushing!)
      if ((this._selfColCounter++ & 1) === 0) {
        this._solveSelfCollision();
        // Re-project any self-collision push back outside hard obstacles
        this._solveObstacleCollisions();
      }

      // 8. XPBD Velocity update + Coulomb tangential friction on contacts
      let speedSqSum = 0;
      const muBody = f.bodyFriction;
      const muFloor = f.floorFriction;
      for (let i = 0; i < n; i++) {
        if (invMass[i] === 0) continue;
        const idx = i * 3;
        let vx = (pos[idx] - prev[idx]) * invH;
        let vy = (pos[idx + 1] - prev[idx + 1]) * invH;
        let vz = (pos[idx + 2] - prev[idx + 2]) * invH;

        // Guard against extreme impulse spikes
        const vSq = vx * vx + vy * vy + vz * vz;
        if (vSq > 64.0) {
          const s = 8.0 / Math.sqrt(vSq);
          vx *= s; vy *= s; vz *= s;
        }

        const cf = contactFlag[i];
        if (cf !== 0) {
          const cnx = contactN[idx], cny = contactN[idx + 1], cnz = contactN[idx + 2];
          const vn = vx * cnx + vy * cny + vz * cnz;
          const keepVn = vn > 0 ? vn * 0.25 : 0; // zero rubbery bounce!
          const tx = vx - vn * cnx;
          const ty = vy - vn * cny;
          const tz = vz - vn * cnz;
          const slip = 1.0 - (cf === 2 ? muFloor : muBody);
          vx = cnx * keepVn + tx * slip;
          vy = cny * keepVn + ty * slip;
          vz = cnz * keepVn + tz * slip;
        }

        vel[idx] = vx;
        vel[idx + 1] = vy;
        vel[idx + 2] = vz;
        if (sub === SUBSTEPS - 1) {
          speedSqSum += vx * vx + vy * vy + vz * vz;
        }
      }
      if (sub === SUBSTEPS - 1) {
        rmsSpeed = Math.sqrt(speedSqSum / Math.max(1, n));
      }
    }

    return rmsSpeed;
  }

  _solveDistanceXPBD(arrA, arrB, arrRest, alphaTilde, reverse = false) {
    const pos = this.pos;
    const invMass = this.invMass;
    const count = arrA.length;
    const start = reverse ? count - 1 : 0;
    const end = reverse ? -1 : count;
    const step = reverse ? -1 : 1;

    for (let i = start; i !== end; i += step) {
      const a = arrA[i], b = arrB[i];
      const wA = invMass[a], wB = invMass[b];
      const wSum = wA + wB;
      if (wSum === 0) continue;

      const ia = a * 3, ib = b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 1e-12) continue;

      const d = Math.sqrt(dSq);
      const corr = (d - arrRest[i]) / ((wSum + alphaTilde) * d);

      if (wA > 0) {
        const fA = corr * wA;
        pos[ia] += dx * fA;
        pos[ia + 1] += dy * fA;
        pos[ia + 2] += dz * fA;
      }
      if (wB > 0) {
        const fB = corr * wB;
        pos[ib] -= dx * fB;
        pos[ib + 1] -= dy * fB;
        pos[ib + 2] -= dz * fB;
      }
    }
  }

  _solveLRA() {
    const pos = this.pos;
    const lraP = this.lraParticle;
    const lraPin = this.lraPin;
    const lraD = this.lraMaxDist;
    const count = lraP.length;

    for (let i = 0; i < count; i++) {
      const ip = lraP[i] * 3;
      const ia = lraPin[i] * 3;
      const dx = pos[ip] - pos[ia];
      const dy = pos[ip + 1] - pos[ia + 1];
      const dz = pos[ip + 2] - pos[ia + 2];
      const maxD = lraD[i];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > maxD * maxD) {
        const scale = maxD / Math.sqrt(dSq);
        pos[ip] = pos[ia] + dx * scale;
        pos[ip + 1] = pos[ia + 1] + dy * scale;
        pos[ip + 2] = pos[ia + 2] + dz * scale;
      }
    }
  }

  _solveDihedralBendingXPBD(defaultAlpha, invH2, reverse = false, recordTheta = false) {
    const pos = this.pos;
    const invMass = this.invMass;
    const bP1 = this.bendP1;
    const bP2 = this.bendP2;
    const bP3 = this.bendP3;
    const bP4 = this.bendP4;
    const bRest = this.bendRestAngle;
    const bAlphaArr = this.bendAlphaArr;
    const count = bP1.length;

    if (recordTheta) {
      if (!this._lastBendTheta || this._lastBendTheta.length !== count) {
        this._lastBendTheta = new Float32Array(count);
      }
      this._bendThetaValid = true;
    }

    const start = reverse ? count - 1 : 0;
    const end = reverse ? -1 : count;
    const step = reverse ? -1 : 1;

    for (let i = start; i !== end; i += step) {
      const p1 = bP1[i], p2 = bP2[i], p3 = bP3[i], p4 = bP4[i];
      const w1 = invMass[p1], w2 = invMass[p2], w3 = invMass[p3], w4 = invMass[p4];
      if (w1 + w2 + w3 + w4 === 0) continue;

      const i1 = p1 * 3, i2 = p2 * 3, i3 = p3 * 3, i4 = p4 * 3;
      const p1x = pos[i1], p1y = pos[i1 + 1], p1z = pos[i1 + 2];

      const ex = pos[i2] - p1x;
      const ey = pos[i2 + 1] - p1y;
      const ez = pos[i2 + 2] - p1z;
      const e2 = ex * ex + ey * ey + ez * ez;
      if (e2 < 1e-10) continue;
      const eLen = Math.sqrt(e2);

      const u3x = pos[i3] - p1x, u3y = pos[i3 + 1] - p1y, u3z = pos[i3 + 2] - p1z;
      const u4x = pos[i4] - p1x, u4y = pos[i4 + 1] - p1y, u4z = pos[i4 + 2] - p1z;

      // Triangle normals (unnormalized): n1 = e x u3, n2 = u4 x e
      const n1x = ey * u3z - ez * u3y;
      const n1y = ez * u3x - ex * u3z;
      const n1z = ex * u3y - ey * u3x;
      const a1Sq = n1x * n1x + n1y * n1y + n1z * n1z;

      const n2x = u4y * ez - u4z * ey;
      const n2y = u4z * ex - u4x * ez;
      const n2z = u4x * ey - u4y * ex;
      const a2Sq = n2x * n2x + n2y * n2y + n2z * n2z;

      // Skip degenerate slivers so gradients never blow up
      if (a1Sq < 1e-10 || a2Sq < 1e-10) continue;
      const a1 = Math.sqrt(a1Sq);
      const a2 = Math.sqrt(a2Sq);

      const inv1 = 1 / a1, inv2 = 1 / a2, invE = 1 / eLen;
      const h1x = n1x * inv1, h1y = n1y * inv1, h1z = n1z * inv1;
      const h2x = n2x * inv2, h2y = n2y * inv2, h2z = n2z * inv2;

      let cosT = h1x * h2x + h1y * h2y + h1z * h2z;
      if (cosT > 1) cosT = 1;
      else if (cosT < -1) cosT = -1;

      const cx = h1y * h2z - h1z * h2y;
      const cy = h1z * h2x - h1x * h2z;
      const cz = h1x * h2y - h1y * h2x;
      const sinT = -(cx * ex + cy * ey + cz * ez) * invE;

      const theta = fastAtan2(sinT, cosT);
      if (recordTheta) this._lastBendTheta[i] = theta;
      let dTheta = theta - bRest[i];
      if (dTheta > Math.PI) dTheta -= TWO_PI;
      else if (dTheta < -Math.PI) dTheta += TWO_PI;
      if (Math.abs(dTheta) < 1e-5) continue;
      // Soft cap per substep for rock-solid stability
      if (dTheta > 0.50) dTheta = 0.50;
      else if (dTheta < -0.50) dTheta = -0.50;

      // Exact momentum-conserving dihedral gradients
      const s3 = eLen / a1Sq;
      const s4 = eLen / a2Sq;
      const g3x = n1x * s3, g3y = n1y * s3, g3z = n1z * s3;
      const g4x = n2x * s4, g4y = n2y * s4, g4z = n2z * s4;

      const invE2 = 1 / e2;
      const c13 = (u3x * ex + u3y * ey + u3z * ez) * invE2;
      const c23 = 1 - c13;
      const c14 = (u4x * ex + u4y * ey + u4z * ez) * invE2;
      const c24 = 1 - c14;

      const g1x = -(c23 * g3x + c24 * g4x);
      const g1y = -(c23 * g3y + c24 * g4y);
      const g1z = -(c23 * g3z + c24 * g4z);

      const g2x = -(c13 * g3x + c14 * g4x);
      const g2y = -(c13 * g3y + c14 * g4y);
      const g2z = -(c13 * g3z + c14 * g4z);

      const sumGrad =
        w1 * (g1x * g1x + g1y * g1y + g1z * g1z) +
        w2 * (g2x * g2x + g2y * g2y + g2z * g2z) +
        w3 * (g3x * g3x + g3y * g3y + g3z * g3z) +
        w4 * (g4x * g4x + g4y * g4y + g4z * g4z);

      const aRaw = bAlphaArr[i];
      let alpha = aRaw > 0 ? aRaw : defaultAlpha * (-aRaw);
      // When a pleated hem rests flat on a floor or step, let the pressed crease relax softly
      // instead of fighting the flat surface and flipping tucked facets!
      if (aRaw > 0 && (this.contactFlag[p1] === 2 || this.contactFlag[p2] === 2)) {
        alpha *= 5.5;
        dTheta *= 0.45;
      }
      const denom = sumGrad + alpha * invH2;
      if (denom < 1e-8) continue;

      const lambda = -dTheta / denom;

      if (w1 > 0) {
        const f1 = lambda * w1;
        pos[i1] += g1x * f1; pos[i1 + 1] += g1y * f1; pos[i1 + 2] += g1z * f1;
      }
      if (w2 > 0) {
        const f2 = lambda * w2;
        pos[i2] += g2x * f2; pos[i2 + 1] += g2y * f2; pos[i2 + 2] += g2z * f2;
      }
      if (w3 > 0) {
        const f3 = lambda * w3;
        pos[i3] += g3x * f3; pos[i3 + 1] += g3y * f3; pos[i3 + 2] += g3z * f3;
      }
      if (w4 > 0) {
        const f4 = lambda * w4;
        pos[i4] += g4x * f4; pos[i4 + 1] += g4y * f4; pos[i4 + 2] += g4z * f4;
      }
    }
  }

  _solveObstacleCollisions() {
    const pos = this.pos;
    const invMass = this.invMass;
    const contactFlag = this.contactFlag;
    const contactN = this.contactN;
    const n = this.simCount;
    const innerCols = this.innerColliders;
    const floorCols = this.floorColliders;
    const floorY = this.floorY;
    const isSkirt = this.state.preset === "pleat_skirt" || this.state.preset === "flare_skirt";
    const out = _colOut;

    // 1. Vertex-vs-Obstacle & Floor SDF collisions
    for (let i = 0; i < n; i++) {
      if (invMass[i] === 0) continue;
      const idx = i * 3;

      for (let c = 0; c < innerCols.length; c++) {
        if (evalCollider(innerCols[c], pos[idx], pos[idx + 1], pos[idx + 2], out)) {
          pos[idx] += out.dx;
          pos[idx + 1] += out.dy;
          pos[idx + 2] += out.dz;
          contactFlag[i] = 1;
          contactN[idx] = out.nx;
          contactN[idx + 1] = out.ny;
          contactN[idx + 2] = out.nz;
        }
      }

      for (let c = 0; c < floorCols.length; c++) {
        if (evalCollider(floorCols[c], pos[idx], pos[idx + 1], pos[idx + 2], out)) {
          pos[idx] += out.dx;
          pos[idx + 1] += out.dy;
          pos[idx + 2] += out.dz;
          // Smooth outward fan-out on step top so pleated & flared hems glide into soft draped pools;
          // keep pleat outer panels slightly ahead of inner tuck so pleats open flat instead of inverting!
          if (isSkirt && out.ny > 0.72) {
            const rLen = Math.hypot(pos[idx], pos[idx + 2]);
            if (rLen > 0.05) {
              const tuckMul = (this.pleatSubCols === 4 && ((i % this.cols) & 3) === 3) ? 0.65 : 1.0;
              const s = Math.min(0.0065, out.dy * 0.55 + 0.0009) * tuckMul;
              pos[idx] += (pos[idx] / rLen) * s;
              pos[idx + 2] += (pos[idx + 2] / rLen) * s;
            }
          }
          contactFlag[i] = 2;
          contactN[idx] = out.nx;
          contactN[idx + 1] = out.ny;
          contactN[idx + 2] = out.nz;
        }
      }

      if (pos[idx + 1] < floorY) {
        const pen = floorY - pos[idx + 1];
        pos[idx + 1] = floorY;
        if (isSkirt && pen > 0.0002) {
          const rLen = Math.hypot(pos[idx], pos[idx + 2]);
          if (rLen > 0.05) {
            const spread = Math.min(0.004, pen * 0.30);
            pos[idx] += (pos[idx] / rLen) * spread;
            pos[idx + 2] += (pos[idx + 2] / rLen) * spread;
          }
        }
        contactFlag[i] = 2;
        contactN[idx] = 0;
        contactN[idx + 1] = 1;
        contactN[idx + 2] = 0;
      }

      // Sleeve anatomical guards:
      // 1) Inner-elbow bisector plane prevents upper-arm cloth & forearm cloth from passing
      //    through each other and ballooning into a sausage bulge at acute bend angles (90..125 deg)!
      // 2) Cuff plane stop prevents lower sleeve cloth from telescoping past the wrist cuff.
      if (this.state.preset === "sleeve_bend") {
        const rad = Math.max(0, Math.min(125, this._anim.sleeveDeg)) * DEG2RAD;
        const dirX = Math.sin(rad);
        const dirY = -Math.cos(rad);
        const rIdx = (i / this.cols) | 0;

        if (rad > 0.35) {
          // Bisector ray pointing into the inner elbow V: normalize((0,1) + (dirX, dirY))
          const bx = dirX;
          const by = 1.0 + dirY;
          const bLen = Math.hypot(bx, by);
          if (bLen > 1e-4) {
            const bnx = bx / bLen;
            const bny = by / bLen;
            // Unit normal pointing from forearm side toward upper-arm side: normalize((0,1) - (dirX, dirY))
            const sx = -dirX;
            const sy = 1.0 - dirY;
            const sLen = Math.hypot(sx, sy) || 1;
            const snx = sx / sLen;
            const sny = sy / sLen;

            const rx = pos[idx];
            const ry = pos[idx + 1] - this._sleeveElbowY;
            const alongBisector = rx * bnx + ry * bny;
            // Smoothly ramp bisector separation only inside the inner elbow crease (zero hard step wall!)
            if (alongBisector > 0.025) {
              const ramp = Math.min(1.0, (alongBisector - 0.025) / 0.055);
              const sideDist = rx * snx + ry * sny;
              const midR = (this.rows - 1) * 0.5;
              const sepGap = 0.0045 * ramp;
              if (rIdx < midR - 1.5 && sideDist < sepGap) {
                const push = (sepGap - sideDist) * (0.45 * ramp);
                pos[idx] += snx * push;
                pos[idx + 1] += sny * push;
                contactFlag[i] = 1;
                contactN[idx] = snx; contactN[idx + 1] = sny; contactN[idx + 2] = 0;
              } else if (rIdx > midR + 1.5 && sideDist > -sepGap) {
                const push = (sideDist + sepGap) * (0.45 * ramp);
                pos[idx] -= snx * push;
                pos[idx + 1] -= sny * push;
                contactFlag[i] = 1;
                contactN[idx] = -snx; contactN[idx + 1] = -sny; contactN[idx + 2] = 0;
              }
            }
          }
        }

        if (rIdx >= ((this.rows * 0.55) | 0)) {
          const along = pos[idx] * dirX + (pos[idx + 1] - this._sleeveElbowY) * dirY;
          const maxAlong = (this._sleeveActiveCuffLen || this._sleeveLowerLen) - 0.006;
          if (along > maxAlong) {
            const over = along - maxAlong;
            pos[idx] -= dirX * over;
            pos[idx + 1] -= dirY * over;
          }
        }
      }
    }

    // 2. Edge-Midpoint Anti-Poke-Through Collision with Broadphase AABB Culling (~85% SDF queries skipped!)
    const nInner = innerCols.length;
    const nFloor = floorCols.length;
    const totalCols = nInner + nFloor;
    if (totalCols > 0) {
      const cb = this._colBoundsBuf;
      for (let c = 0; c < nInner; c++) writeColliderBounds(innerCols[c], cb, c * 6);
      for (let c = 0; c < nFloor; c++) writeColliderBounds(floorCols[c], cb, (nInner + c) * 6);

      const sA = this.structA;
      const sB = this.structB;
      const sCount = sA.length;
      for (let e = 0; e < sCount; e++) {
        const a = sA[e], b = sB[e];
        const wA = invMass[a], wB = invMass[b];
        const wSum = wA + wB;
        if (wSum === 0) continue;

        const ia = a * 3, ib = b * 3;
        const mx = (pos[ia] + pos[ib]) * 0.5;
        const my = (pos[ia + 1] + pos[ib + 1]) * 0.5;
        const mz = (pos[ia + 2] + pos[ib + 2]) * 0.5;

        for (let c = 0; c < nInner; c++) {
          const o = c * 6;
          if (mx < cb[o] || mx > cb[o + 1] || my < cb[o + 2] || my > cb[o + 3] || mz < cb[o + 4] || mz > cb[o + 5]) continue;
          if (evalCollider(innerCols[c], mx, my, mz, out)) {
            const fA = (wA / wSum) * 1.12;
            const fB = (wB / wSum) * 1.12;
            pos[ia] += out.dx * fA; pos[ia + 1] += out.dy * fA; pos[ia + 2] += out.dz * fA;
            pos[ib] += out.dx * fB; pos[ib + 1] += out.dy * fB; pos[ib + 2] += out.dz * fB;
          }
        }
        for (let c = 0; c < nFloor; c++) {
          const o = (nInner + c) * 6;
          if (mx < cb[o] || mx > cb[o + 1] || my < cb[o + 2] || my > cb[o + 3] || mz < cb[o + 4] || mz > cb[o + 5]) continue;
          if (evalCollider(floorCols[c], mx, my, mz, out)) {
            const fA = (wA / wSum) * 1.05;
            const fB = (wB / wSum) * 1.05;
            pos[ia] += out.dx * fA; pos[ia + 1] += out.dy * fA; pos[ia + 2] += out.dz * fA;
            pos[ib] += out.dx * fB; pos[ib + 1] += out.dy * fB; pos[ib + 2] += out.dz * fB;
          }
        }
      }
    }
  }

  _solveSelfCollision() {
    const pos = this.pos;
    const invMass = this.invMass;
    const n = this.simCount;
    const cols = this.cols;
    const wrapped = this.wrapped;
    const isPleat = this.pleatSubCols === 4;

    // Minimum fabric layer thickness; slightly tighter on folded knife pleats
    const thickness = isPleat ? 0.013 : 0.017;
    const thickSq = thickness * thickness;
    const invCell = 1.0 / (thickness * 1.45);

    const head = this._hashHead;
    const next = this._hashNext;
    head.fill(-1);

    // Insert all particles into uniform spatial hash
    for (let i = 0; i < n; i++) {
      const idx = i * 3;
      const ix = Math.floor(pos[idx] * invCell);
      const iy = Math.floor(pos[idx + 1] * invCell);
      const iz = Math.floor(pos[idx + 2] * invCell);
      const h = spatialHash(ix, iy, iz);
      next[i] = head[h];
      head[h] = i;
    }

    // Topological exclusion radius: prevents fighting immediate neighbors or folded pleat tuck
    const minRowSep = 2;
    const minColSep = isPleat ? 4 : 2;

    for (let i = 0; i < n; i++) {
      const wI = invMass[i];
      if (wI === 0) continue;

      const rI = (i / cols) | 0;
      const cI = i - rI * cols;
      const i3 = i * 3;
      let px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];

      const gx = Math.floor(px * invCell);
      const gy = Math.floor(py * invCell);
      const gz = Math.floor(pz * invCell);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let oz = -1; oz <= 1; oz++) {
            let j = head[spatialHash(gx + ox, gy + oy, gz + oz)];
            while (j !== -1) {
              if (j > i) {
                const wJ = invMass[j];
                if (wJ > 0) {
                  const rJ = (j / cols) | 0;
                  const dr = Math.abs(rJ - rI);
                  let dc = Math.abs((j - rJ * cols) - cI);
                  if (wrapped && dc > cols * 0.5) dc = cols - dc;

                  if (dr > minRowSep || dc > minColSep) {
                    const j3 = j * 3;
                    const dx = pos[j3] - px;
                    const dy = pos[j3 + 1] - py;
                    const dz = pos[j3 + 2] - pz;
                    const dSq = dx * dx + dy * dy + dz * dz;
                    if (dSq < thickSq && dSq > 1e-10) {
                      const d = Math.sqrt(dSq);
                      const push = ((thickness - d) / d) * 0.38 / (wI + wJ);
                      const fI = push * wI;
                      const fJ = push * wJ;
                      px -= dx * fI;
                      py -= dy * fI;
                      pz -= dz * fI;
                      pos[i3] = px;
                      pos[i3 + 1] = py;
                      pos[i3 + 2] = pz;
                      pos[j3] += dx * fJ;
                      pos[j3 + 1] += dy * fJ;
                      pos[j3 + 2] += dz * fJ;
                    }
                  }
                }
              }
              j = next[j];
            }
          }
        }
      }
    }
  }

  // ---- Normals, Anime Macro-Fold Denoising, Fold-AO & Valley Ink Lines ----

  _computeSimNormals(srcPos = this.pos, outNormals = this.simNormals) {
    const cols = this.cols;
    const rows = this.rows;
    outNormals.fill(0);

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const nextC = c + 1 < cols ? c + 1 : (this.wrapped ? 0 : -1);
        if (nextC < 0) continue;
        const a = r * cols + c;
        const b = r * cols + nextC;
        const d = (r + 1) * cols + c;
        const e = (r + 1) * cols + nextC;
        this._accumTriNormalFrom(srcPos, a, d, b, outNormals);
        this._accumTriNormalFrom(srcPos, b, d, e, outNormals);
      }
    }

    for (let i = 0; i < this.simCount; i++) {
      const idx = i * 3;
      const nx = outNormals[idx], ny = outNormals[idx + 1], nz = outNormals[idx + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 1e-6) {
        const inv = 1 / len;
        outNormals[idx] = nx * inv;
        outNormals[idx + 1] = ny * inv;
        outNormals[idx + 2] = nz * inv;
      } else {
        outNormals[idx] = 0; outNormals[idx + 1] = 0; outNormals[idx + 2] = 1;
      }
    }
  }

  // Anime visual filter ("去碎褶、留大褶"):
  // 1) Feature-preserving position denoising removes tiny soft ripples while keeping major folds & hems sharp.
  // 2) Edge-stopping normal diffusion turns bumpy 3D shading coastlines into clean sweeping Japanese cel shapes!
  _computeAnimeFilteredPose() {
    const cols = this.cols;
    const rows = this.rows;
    const wrapped = this.wrapped;
    const isPleat = this.pleatSubCols === 4;
    const invMass = this.invMass;
    const aoAccum = this.aoAccum;
    const aoCount = this.aoCount;

    let srcP = this._animePosA;
    let dstP = this._animePosB;
    srcP.set(this.pos);

    // Stage 1: 2 passes of fold-preserving micro-ripple smoothing (skip on pleat_skirt knife columns!)
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const i3 = i * 3;
          // Preserve pinned anchors, hem rim, and pressed knife-pleat ridges
          if (invMass[i] === 0 || r === 0 || r === rows - 1 || (isPleat && ((c & 3) >= 2))) {
            dstP[i3] = srcP[i3]; dstP[i3 + 1] = srcP[i3 + 1]; dstP[i3 + 2] = srcP[i3 + 2];
            continue;
          }
          let ax = 0, ay = 0, az = 0, cnt = 0;
          // Vertical neighbors
          const up = ((r - 1) * cols + c) * 3;
          const dn = ((r + 1) * cols + c) * 3;
          ax += srcP[up] + srcP[dn]; ay += srcP[up + 1] + srcP[dn + 1]; az += srcP[up + 2] + srcP[dn + 2];
          cnt += 2;
          // Horizontal neighbors (stop across knife creases on pleat_skirt!)
          const prevC = c > 0 ? c - 1 : (wrapped ? cols - 1 : -1);
          const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
          if (prevC >= 0 && (!isPleat || (c & 3) !== 0)) {
            const lf = (r * cols + prevC) * 3;
            ax += srcP[lf]; ay += srcP[lf + 1]; az += srcP[lf + 2]; cnt++;
          }
          if (nextC >= 0 && (!isPleat || (c & 3) !== 1)) {
            const rt = (r * cols + nextC) * 3;
            ax += srcP[rt]; ay += srcP[rt + 1]; az += srcP[rt + 2]; cnt++;
          }
          // Inverse-curvature weight: flat/noisy micro-ripples smooth strongly; deep major folds stay sharp!
          const crease = aoCount[i] > 0 ? aoAccum[i] / aoCount[i] : 0;
          const w = (isPleat ? 0.22 : 0.36) / (1.0 + crease * 5.0);
          const invC = 1 / cnt;
          dstP[i3] = srcP[i3] + (ax * invC - srcP[i3]) * w;
          dstP[i3 + 1] = srcP[i3 + 1] + (ay * invC - srcP[i3 + 1]) * w;
          dstP[i3 + 2] = srcP[i3 + 2] + (az * invC - srcP[i3 + 2]) * w;
        }
      }
      const tmp = srcP; srcP = dstP; dstP = tmp;
    }

    // Stage 2: Compute normals from denoised mesh, then run 3 passes of edge-stopping normal diffusion!
    let srcN = this._animeNormA;
    let dstN = this._animeNormB;
    this._computeSimNormals(srcP, srcN);

    const diffPasses = isPleat ? 2 : 3;
    const stopDot = 0.62; // Stop diffusing across sharp major fold ridges/valleys!
    for (let pass = 0; pass < diffPasses; pass++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const i3 = i * 3;
          const nx = srcN[i3], ny = srcN[i3 + 1], nz = srcN[i3 + 2];
          let sx = nx * 1.15, sy = ny * 1.15, sz = nz * 1.15;

          const tryAdd = (ni) => {
            const n3 = ni * 3;
            const d = nx * srcN[n3] + ny * srcN[n3 + 1] + nz * srcN[n3 + 2];
            if (d > stopDot) {
              const w = (d - stopDot) / (1.0 - stopDot);
              sx += srcN[n3] * w;
              sy += srcN[n3 + 1] * w;
              sz += srcN[n3 + 2] * w;
            }
          };

          if (r > 0) tryAdd((r - 1) * cols + c);
          if (r + 1 < rows) tryAdd((r + 1) * cols + c);
          if (!isPleat) {
            const prevC = c > 0 ? c - 1 : (wrapped ? cols - 1 : -1);
            const nextC = c + 1 < cols ? c + 1 : (wrapped ? 0 : -1);
            if (prevC >= 0) tryAdd(r * cols + prevC);
            if (nextC >= 0) tryAdd(r * cols + nextC);
          }

          const len = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
          dstN[i3] = sx / len;
          dstN[i3 + 1] = sy / len;
          dstN[i3 + 2] = sz / len;
        }
      }
      const tmp = srcN; srcN = dstN; dstN = tmp;
    }

    return { pos: srcP, normals: srcN };
  }

  _syncVisualGeometry() {
    if (!this.clothGeo) return;
    const cols = this.cols;
    const rows = this.rows;
    const rawPos = this.pos;

    this._computeSimNormals(rawPos, this.simNormals);

    // Compute exact dihedral valley angles -> Fold-AO + crisp drawing-reference crease lines
    const f = CLOTH_FABRIC_MAP[this.state.fabric] || CLOTH_FABRICS[1];
    const sDef = CLOTH_STYLE_MAP[this.state.style] || CLOTH_STYLES[1];
    const styleId = sDef.id;
    const isSimple = styleId === "simple";
    const isCel = this.renderStyle === "cel";
    const isToon = this.renderStyle === "toon" || isCel;
    const outlineOn = isCel ? (Number(this.celConfig.outline) > 0.01) : !!this.toonOutline;
    const aoAccum = this.aoAccum;
    const aoCount = this.aoCount;
    aoAccum.fill(0);
    aoCount.fill(0);

    const creaseArr = this.creasePosArr;
    let creaseFloats = 0;
    const showCrease = !!this.state.showCrease;
    const isPleat = this.pleatSubCols === 4;
    // Keep interior ink lines clean and sparse in "简洁" or "动漫二分"
    const creaseThresh = isPleat ? (isToon ? 0.52 : 0.62) : ((isSimple || isToon) ? f.creaseAngle * 1.12 : f.creaseAngle);

    const bP1 = this.bendP1;
    const bP2 = this.bendP2;
    const bP3 = this.bendP3;
    const bP4 = this.bendP4;
    const bKind = this.bendIsCrease;
    const bCount = bP1.length;
    const edgeValley = this._edgeValley;
    const vertHits = this._vertCreaseHits;
    vertHits.fill(0);

    // Pass 1: reuse final-substep cached dihedral angles when available (eliminates ~4,200 redundant atan2/frame!)
    const hitFloor = creaseThresh * 0.78;
    const useCachedTheta = this._bendThetaValid && this._lastBendTheta && this._lastBendTheta.length === bCount;
    const cachedTheta = this._lastBendTheta;
    for (let i = 0; i < bCount; i++) {
      const a = bP1[i], b = bP2[i];
      const theta = useCachedTheta
        ? cachedTheta[i]
        : computeSignedDihedral(rawPos, a * 3, b * 3, bP3[i] * 3, bP4[i] * 3);
      const valley = theta > 0 ? theta : 0;
      edgeValley[i] = valley;

      if (valley > 0.02) {
        aoAccum[a] += valley;
        aoAccum[b] += valley;
        aoCount[a]++;
        aoCount[b]++;
      }
      if (showCrease && bKind[i] > 0 && valley > hitFloor) {
        vertHits[a]++;
        vertHits[b]++;
      }
    }

    // Apply clean macro-fold denoising ("去碎褶留大褶") whenever geometric form is "简洁"!
    let pos = rawPos;
    let simNormals = this.simNormals;
    if (isSimple) {
      const filtered = this._computeAnimeFilteredPose();
      pos = filtered.pos;
      simNormals = filtered.normals;
    }

    // Pass 2: emit clean continuous valley crease lines (skip row 0 & noisy isolated 1-edge ticks!)
    if (showCrease) {
      for (let i = 0; i < bCount; i++) {
        if (bKind[i] === 0) continue;
        const valley = edgeValley[i];
        if (valley <= creaseThresh) continue;
        const a = bP1[i], b = bP2[i];
        if (a < cols || b < cols) continue;
        if (bKind[i] === 1 && vertHits[a] < 2 && vertHits[b] < 2 && valley < creaseThresh * 1.65) {
          continue;
        }
        const ia = a * 3, ib = b * 3;
        const off = 0.0032;
        creaseArr[creaseFloats++] = pos[ia] + simNormals[ia] * off;
        creaseArr[creaseFloats++] = pos[ia + 1] + simNormals[ia + 1] * off;
        creaseArr[creaseFloats++] = pos[ia + 2] + simNormals[ia + 2] * off;
        creaseArr[creaseFloats++] = pos[ib] + simNormals[ib] * off;
        creaseArr[creaseFloats++] = pos[ib + 1] + simNormals[ib + 1] * off;
        creaseArr[creaseFloats++] = pos[ib + 2] + simNormals[ib + 2] * off;
      }
    }

    // Update clean anime border outline segments whenever Toon/Anime shading + outline is active
    if (this.borderGeo && this.borderEdges && isToon && outlineOn) {
      const bEdges = this.borderEdges;
      const bArr = this.borderPosArr;
      for (let i = 0; i < bEdges.length; i++) {
        const s3 = bEdges[i] * 3;
        const o3 = i * 3;
        bArr[o3] = pos[s3] + simNormals[s3] * 0.0018;
        bArr[o3 + 1] = pos[s3 + 1] + simNormals[s3 + 1] * 0.0018;
        bArr[o3 + 2] = pos[s3 + 2] + simNormals[s3 + 2] * 0.0018;
      }
      this.borderGeo.getAttribute("position").needsUpdate = true;
    }

    const posAttr = this.clothGeo.getAttribute("position");
    const normAttr = this.clothGeo.getAttribute("normal");
    const colorAttr = this.clothGeo.getAttribute("color");
    const vPos = posAttr.array;
    const vNorm = normAttr.array;
    const vCol = colorAttr.array;
    const aoDepth = f.aoDepth * sDef.aoMul;
    const vCols = this.vCols;
    const minShade = styleId === "planar" ? 0.58 : (isToon ? 0.58 : 0.72);
    const quantBeta = 32.0;
    const quantBlend = styleId === "planar" ? 0.96 : 0.0;

    if (isPleat) {
      const sharpBoost = styleId === "planar" ? 0.14 : (isSimple ? 0.10 : 0.0);
      const sharpBlend = Math.min(0.98, 0.25 + this._normP(2) * 0.65 + sharpBoost);
      const visSimCol = this._pleatVisSimCol;
      const visSplitMode = this._pleatVisSplitMode;
      const visAdjCol = this._pleatVisCreaseCol;
      const contactFlag = this.contactFlag;

      for (let r = 0; r < rows; r++) {
        const rPrev = Math.max(0, r - 1);
        const rNext = Math.min(rows - 1, r + 1);
        const v = r / Math.max(1, rows - 1);
        const rowSharpBase = sharpBlend * (1.0 - v * 0.30);

        for (let vc = 0; vc < vCols; vc++) {
          const sc = visSimCol[vc];
          const si = r * cols + sc;
          const si3 = si * 3;
          const vi3 = (r * vCols + vc) * 3;
          const nearFloor = contactFlag[si] === 2 ||
            (r + 1 < rows && contactFlag[(r + 1) * cols + sc] === 2) ||
            (r > 0 && contactFlag[(r - 1) * cols + sc] === 2);
          const rowSharp = nearFloor ? rowSharpBase * 0.14 : rowSharpBase;

          vPos[vi3] = pos[si3];
          vPos[vi3 + 1] = pos[si3 + 1];
          vPos[vi3 + 2] = pos[si3 + 2];

          let nx, ny, nz;
          const mode = visSplitMode[vc];
          if (mode === 0) {
            nx = simNormals[si3];
            ny = simNormals[si3 + 1];
            nz = simNormals[si3 + 2];
          } else {
            const adjC = visAdjCol[vc];
            const iDown0 = (rPrev * cols + sc) * 3;
            const iDown1 = (rNext * cols + sc) * 3;
            const dxDown = pos[iDown1] - pos[iDown0];
            const dyDown = pos[iDown1 + 1] - pos[iDown0 + 1];
            const dzDown = pos[iDown1 + 2] - pos[iDown0 + 2];

            const iAdj = (r * cols + adjC) * 3;
            const sign = mode === 1 ? 1 : -1;
            const dxAc = (pos[si3] - pos[iAdj]) * sign;
            const dyAc = (pos[si3 + 1] - pos[iAdj + 1]) * sign;
            const dzAc = (pos[si3 + 2] - pos[iAdj + 2]) * sign;

            let fnx = dyDown * dzAc - dzDown * dyAc;
            let fny = dzDown * dxAc - dxDown * dzAc;
            let fnz = dxDown * dyAc - dyDown * dxAc;
            const fLen = Math.sqrt(fnx * fnx + fny * fny + fnz * fnz);
            if (fLen > 1e-6) {
              fnx /= fLen; fny /= fLen; fnz /= fLen;
              if (fnx * simNormals[si3] + fny * simNormals[si3 + 1] + fnz * simNormals[si3 + 2] < 0) {
                fnx = -fnx; fny = -fny; fnz = -fnz;
              }
            } else {
              fnx = simNormals[si3]; fny = simNormals[si3 + 1]; fnz = simNormals[si3 + 2];
            }

            nx = simNormals[si3] + (fnx - simNormals[si3]) * rowSharp;
            ny = simNormals[si3 + 1] + (fny - simNormals[si3 + 1]) * rowSharp;
            nz = simNormals[si3 + 2] + (fnz - simNormals[si3 + 2]) * rowSharp;
            const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            nx /= nLen; ny /= nLen; nz /= nLen;
          }

          if (quantBlend > 0) {
            quantizeSculptNormal(nx, ny, nz, quantBeta, quantBlend, vNorm, vi3);
          } else {
            vNorm[vi3] = nx; vNorm[vi3 + 1] = ny; vNorm[vi3 + 2] = nz;
          }

          const avgV = aoCount[si] > 0 ? aoAccum[si] / aoCount[si] : 0;
          const tuckScale = nearFloor ? 0.35 : 1.0;
          const isInnerTuck = ((sc & 3) === 3 ? (isToon ? 0.16 : 0.105) : ((sc & 3) === 0 ? 0.035 : 0)) * tuckScale;
          const shade = Math.max(minShade, 1.0 - Math.min(1.0, avgV * 0.78) * aoDepth - isInnerTuck);
          vCol[vi3] = shade * 0.990;
          vCol[vi3 + 1] = shade * 0.996;
          vCol[vi3 + 2] = Math.min(1.0, shade * 1.014);
        }
      }
    } else {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < vCols; c++) {
          const sc = c < cols ? c : 0;
          const si = r * cols + sc;
          const si3 = si * 3;
          const vi3 = (r * vCols + c) * 3;

          vPos[vi3] = pos[si3];
          vPos[vi3 + 1] = pos[si3 + 1];
          vPos[vi3 + 2] = pos[si3 + 2];

          if (quantBlend > 0) {
            quantizeSculptNormal(simNormals[si3], simNormals[si3 + 1], simNormals[si3 + 2], quantBeta, quantBlend, vNorm, vi3);
          } else {
            vNorm[vi3] = simNormals[si3];
            vNorm[vi3 + 1] = simNormals[si3 + 1];
            vNorm[vi3 + 2] = simNormals[si3 + 2];
          }

          const avgV = aoCount[si] > 0 ? aoAccum[si] / aoCount[si] : 0;
          const shade = Math.max(minShade, 1.0 - Math.min(1.0, avgV * 0.82) * aoDepth);
          vCol[vi3] = shade * 0.990;
          vCol[vi3 + 1] = shade * 0.996;
          vCol[vi3 + 2] = Math.min(1.0, shade * 1.014);
        }
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;

    if (this.creaseGeo && showCrease) {
      this.creaseGeo.getAttribute("position").needsUpdate = true;
      this.creaseGeo.setDrawRange(0, creaseFloats / 3);
    }
  }

  _accumTriNormalFrom(p, a, b, c, out) {
    const ia = a * 3, ib = b * 3, ic = c * 3;
    const abx = p[ib] - p[ia], aby = p[ib + 1] - p[ia + 1], abz = p[ib + 2] - p[ia + 2];
    const acx = p[ic] - p[ia], acy = p[ic + 1] - p[ia + 1], acz = p[ic + 2] - p[ia + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    out[ia] += nx; out[ia + 1] += ny; out[ia + 2] += nz;
    out[ib] += nx; out[ib + 1] += ny; out[ib + 2] += nz;
    out[ic] += nx; out[ic + 1] += ny; out[ic + 2] += nz;
  }

  dispose() {
    this._disposeClothMeshes();
    this._clearGroup(this.propGroup);
    this._clearGroup(this.floorGroup);
    this._clearGroup(this.anchorGroup);
    for (const k of Object.keys(this.patterns)) {
      if (this.patterns[k]) this.patterns[k].dispose();
    }
    for (const k of Object.keys(this.materials)) {
      if (this.materials[k]) this.materials[k].dispose();
    }
  }
}
