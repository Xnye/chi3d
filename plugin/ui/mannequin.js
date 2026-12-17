// chi3d (xnye.chi3d) - Calibrated parametric articulated artist mannequin builder.
// Supports 8 quick head-to-body presets (2.8 to 8.0 heads) + continuous ratio interpolation (2.8..8.2),
// 3 body types (neutral, male, female), and 2 surface modes (smooth Body-kun vs planar Asaro).

import * as THREE from "./vendor/three.module.min.js";
import { resolveHandPreset, resolveFootPreset } from "./extremities.js";
import {
  addPelvisAnatomy,
  addSpineAnatomy,
  addChestAnatomy,
  addNeckAnatomy,
  addUpperArmAnatomy,
  addForearmAnatomy,
  addThighAnatomy,
  addShinAnatomy,
  createDynamicMuscleRig
} from "./anatomy.js";
import { buildSeamlessHumanRig, computeHumanRigLayout } from "./human.js";

const DEG2RAD = Math.PI / 180;

const PROPORTION_ANCHORS = [
  {
    ratio: 2.8, id: "h28", name: "2.8头", desc: "Q版萌系",
    torsoH: 0.240, neckH: 0.036, neckR: 0.044,
    chestW: 0.118, chestD: 0.098, waistW: 0.110, waistD: 0.092,
    pelvisW: 0.124, pelvisD: 0.102, pelvisH: 0.100,
    hipX: 0.072, hipDrop: 0.032, shoulderHalf: 0.142,
    armUpper: 0.130, armLower: 0.114, handLen: 0.092,
    thighLen: 0.158, shinLen: 0.152, footLen: 0.145, footH: 0.056,
    headAspectW: 0.87, headAspectD: 0.85, limbScale: 1.04, chibiFace: 1.0
  },
  {
    ratio: 4.5, id: "h45", name: "4.5头", desc: "萌系幼体",
    torsoH: 0.340, neckH: 0.052, neckR: 0.044,
    chestW: 0.124, chestD: 0.095, waistW: 0.106, waistD: 0.085,
    pelvisW: 0.126, pelvisD: 0.096, pelvisH: 0.122,
    hipX: 0.076, hipDrop: 0.040, shoulderHalf: 0.150,
    armUpper: 0.194, armLower: 0.172, handLen: 0.122,
    thighLen: 0.260, shinLen: 0.252, footLen: 0.170, footH: 0.064,
    headAspectW: 0.81, headAspectD: 0.84, limbScale: 0.92, chibiFace: 0.68
  },
  {
    ratio: 5.2, id: "h52", name: "5.2头", desc: "少年少女",
    torsoH: 0.368, neckH: 0.058, neckR: 0.045,
    chestW: 0.130, chestD: 0.096, waistW: 0.105, waistD: 0.084,
    pelvisW: 0.130, pelvisD: 0.098, pelvisH: 0.132,
    hipX: 0.080, hipDrop: 0.044, shoulderHalf: 0.158,
    armUpper: 0.214, armLower: 0.190, handLen: 0.134,
    thighLen: 0.300, shinLen: 0.292, footLen: 0.184, footH: 0.068,
    headAspectW: 0.79, headAspectD: 0.84, limbScale: 0.92, chibiFace: 0.45
  },
  {
    ratio: 5.8, id: "h58", name: "5.8头", desc: "轻日系",
    torsoH: 0.390, neckH: 0.064, neckR: 0.046,
    chestW: 0.136, chestD: 0.100, waistW: 0.107, waistD: 0.084,
    pelvisW: 0.134, pelvisD: 0.100, pelvisH: 0.140,
    hipX: 0.084, hipDrop: 0.048, shoulderHalf: 0.165,
    armUpper: 0.232, armLower: 0.206, handLen: 0.144,
    thighLen: 0.332, shinLen: 0.324, footLen: 0.196, footH: 0.072,
    headAspectW: 0.77, headAspectD: 0.84, limbScale: 0.94, chibiFace: 0.30
  },
  {
    ratio: 6.5, id: "h65", name: "6.5头", desc: "日系标准",
    torsoH: 0.412, neckH: 0.068, neckR: 0.047,
    chestW: 0.142, chestD: 0.103, waistW: 0.109, waistD: 0.085,
    pelvisW: 0.138, pelvisD: 0.102, pelvisH: 0.146,
    hipX: 0.087, hipDrop: 0.050, shoulderHalf: 0.172,
    armUpper: 0.254, armLower: 0.226, handLen: 0.154,
    thighLen: 0.370, shinLen: 0.360, footLen: 0.208, footH: 0.075,
    headAspectW: 0.76, headAspectD: 0.85, limbScale: 0.96, chibiFace: 0.18
  },
  {
    ratio: 7.0, id: "h70", name: "7.0头", desc: "写实青年",
    torsoH: 0.428, neckH: 0.072, neckR: 0.047,
    chestW: 0.146, chestD: 0.106, waistW: 0.111, waistD: 0.087,
    pelvisW: 0.142, pelvisD: 0.104, pelvisH: 0.152,
    hipX: 0.090, hipDrop: 0.052, shoulderHalf: 0.177,
    armUpper: 0.270, armLower: 0.240, handLen: 0.162,
    thighLen: 0.396, shinLen: 0.386, footLen: 0.216, footH: 0.078,
    headAspectW: 0.75, headAspectD: 0.85, limbScale: 0.98, chibiFace: 0.08
  },
  {
    ratio: 7.5, id: "h75", name: "7.5头", desc: "标准写实",
    torsoH: 0.440, neckH: 0.074, neckR: 0.048,
    chestW: 0.150, chestD: 0.108, waistW: 0.113, waistD: 0.088,
    pelvisW: 0.144, pelvisD: 0.106, pelvisH: 0.156,
    hipX: 0.092, hipDrop: 0.054, shoulderHalf: 0.181,
    armUpper: 0.282, armLower: 0.252, handLen: 0.168,
    thighLen: 0.418, shinLen: 0.408, footLen: 0.224, footH: 0.081,
    headAspectW: 0.75, headAspectD: 0.86, limbScale: 1.0, chibiFace: 0.0
  },
  {
    ratio: 8.0, id: "h80", name: "8.0头", desc: "修长写实",
    torsoH: 0.448, neckH: 0.076, neckR: 0.048,
    chestW: 0.152, chestD: 0.110, waistW: 0.114, waistD: 0.088,
    pelvisW: 0.146, pelvisD: 0.107, pelvisH: 0.160,
    hipX: 0.093, hipDrop: 0.055, shoulderHalf: 0.184,
    armUpper: 0.292, armLower: 0.260, handLen: 0.174,
    thighLen: 0.442, shinLen: 0.432, footLen: 0.230, footH: 0.083,
    headAspectW: 0.74, headAspectD: 0.86, limbScale: 1.0, chibiFace: 0.0
  }
];

const INTERP_FIELDS = [
  "torsoH", "neckH", "neckR", "chestW", "chestD", "waistW", "waistD",
  "pelvisW", "pelvisD", "pelvisH", "hipX", "hipDrop", "shoulderHalf",
  "armUpper", "armLower", "handLen", "thighLen", "shinLen", "footLen", "footH",
  "headAspectW", "headAspectD", "limbScale", "chibiFace"
];

function finalizeProportion(raw, targetRatio, meta = {}) {
  const pelvisY = raw.hipDrop + raw.thighLen + raw.shinLen + raw.footH;
  const chestH = raw.torsoH * 0.64;
  const waistH = raw.torsoH * 0.36;
  // Match joint placement offsets exactly so totalHeight / headH === targetRatio
  const bodyNoHeadH = pelvisY + raw.pelvisH * 0.34 + waistH * 0.94 + chestH * 1.02 + raw.neckH * 0.88;
  const headH = bodyNoHeadH / (targetRatio - 1.0);
  const headW = headH * raw.headAspectW;
  const headD = headH * raw.headAspectD;
  return {
    ...raw,
    ratio: Math.round(targetRatio * 10) / 10,
    id: meta.id || `r_${Math.round(targetRatio * 10)}`,
    name: meta.name || `${targetRatio.toFixed(1)}头`,
    desc: meta.desc || describeHeadRatio(targetRatio),
    headH,
    headW,
    headD,
    totalHeight: bodyNoHeadH + headH
  };
}

function describeHeadRatio(r) {
  if (r < 3.4) return "Q版萌系";
  if (r < 4.9) return "萌系幼体";
  if (r < 5.6) return "少年少女";
  if (r < 6.2) return "轻日系";
  if (r < 6.8) return "日系标准";
  if (r < 7.3) return "写实青年";
  if (r < 7.8) return "标准写实";
  return "修长写实";
}

export const PROPORTION_PRESETS = PROPORTION_ANCHORS.map((a) =>
  finalizeProportion(a, a.ratio, { id: a.id, name: a.name, desc: a.desc })
);

export const PROPORTION_MAP = Object.create(null);
for (const p of PROPORTION_PRESETS) PROPORTION_MAP[p.id] = p;

export function resolveProportion(ratioOrId) {
  if (typeof ratioOrId === "string" && PROPORTION_MAP[ratioOrId]) {
    return PROPORTION_MAP[ratioOrId];
  }
  const r = Math.max(2.6, Math.min(8.4, Number(ratioOrId) || 6.5));
  const exact = PROPORTION_PRESETS.find((p) => Math.abs(p.ratio - r) < 0.03);
  if (exact) return exact;

  let lo = PROPORTION_ANCHORS[0];
  let hi = PROPORTION_ANCHORS[PROPORTION_ANCHORS.length - 1];
  for (let i = 0; i < PROPORTION_ANCHORS.length - 1; i++) {
    if (r >= PROPORTION_ANCHORS[i].ratio && r <= PROPORTION_ANCHORS[i + 1].ratio) {
      lo = PROPORTION_ANCHORS[i];
      hi = PROPORTION_ANCHORS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, hi.ratio - lo.ratio);
  const t = Math.max(0, Math.min(1, (r - lo.ratio) / span));
  const mixed = {};
  for (const k of INTERP_FIELDS) {
    mixed[k] = lo[k] + (hi[k] - lo[k]) * t;
  }
  return finalizeProportion(mixed, r);
}

export const BODY_TYPE_PRESETS = [
  {
    id: "neutral",
    name: "中性",
    shoulderMul: 1.0,
    chestWMul: 1.0,
    chestDMul: 1.0,
    bustAmount: 0.0,
    waistMul: 1.0,
    hipMul: 1.0,
    limbMul: 1.0,
    jawWidth: 0.44
  },
  {
    id: "male",
    name: "男性",
    shoulderMul: 1.09,
    chestWMul: 1.09,
    chestDMul: 1.06,
    bustAmount: 0.0,
    waistMul: 1.02,
    hipMul: 0.93,
    limbMul: 1.07,
    jawWidth: 0.50
  },
  {
    id: "female",
    name: "女性",
    shoulderMul: 0.87,
    chestWMul: 0.91,
    chestDMul: 0.95,
    bustAmount: 1.0,
    waistMul: 0.81,
    hipMul: 1.09,
    limbMul: 0.89,
    jawWidth: 0.37
  }
];

export const BODY_TYPE_MAP = Object.create(null);
for (const b of BODY_TYPE_PRESETS) BODY_TYPE_MAP[b.id] = b;

/**
 * Model styles. `flat` = faceted (non-indexed, flat-shaded) surfaces.
 * powMin  : minimum super-ellipse exponent for every cross-section (>2 = boxier).
 * jointMul: visible joint-sphere radius multiplier.
 * limbR   : arm/leg radius multiplier.  capsule: 0..1 flattens limb taper into a uniform capsule.
 * minRatio/maxRatio: head-to-body range in which the style stays natural-looking.
 */
export const MODEL_STYLES = [
  { id: "human", name: "仿真人体", short: "人体", desc: "无缝连续蒙皮人体，自然关节过渡与可调骨骼起伏",
    flat: false, human: true, powMin: 0, jointMul: 0.92, limbR: 1.0, capsule: 0, jointSegs: [16, 12], minRatio: 0, maxRatio: 99 },
  { id: "planar", name: "解剖块面", short: "块面", desc: "平面切割，利于看三大面明暗结构",
    flat: true, powMin: 0, jointMul: 1.0, limbR: 1.0, capsule: 0, jointSegs: [10, 7], minRatio: 0, maxRatio: 99 },
  { id: "smooth", name: "关节人偶", short: "人偶", desc: "球关节人偶素体，摆动作直观清晰",
    flat: false, powMin: 0, jointMul: 1.06, limbR: 1.0, capsule: 0, jointSegs: [16, 12], minRatio: 0, maxRatio: 99 },
  { id: "muscle", name: "动态肌肉", short: "肌肉", desc: "艺用解剖肌肉与骨点，随姿态实时拉伸与收缩鼓起",
    flat: false, powMin: 0, jointMul: 0.94, limbR: 1.0, capsule: 0, jointSegs: [16, 12], muscle: true, minRatio: 5.2, maxRatio: 99 }
];

const LEGACY_STYLE_ALIAS = {
  puppet: "smooth",
  skeleton: "smooth",
  blocky: "planar"
};

export const MODEL_STYLE_MAP = Object.create(null);
for (const s of MODEL_STYLES) MODEL_STYLE_MAP[s.id] = s;
// Backward-compatible alias (legacy imports).
export const SURFACE_STYLES = MODEL_STYLES;

export function normalizeStyleId(id) {
  if (typeof id !== "string") return "human";
  if (MODEL_STYLE_MAP[id]) return id;
  if (LEGACY_STYLE_ALIAS[id]) return LEGACY_STYLE_ALIAS[id];
  return "human";
}

export function resolveStyle(id) {
  return MODEL_STYLE_MAP[normalizeStyleId(id)] || MODEL_STYLE_MAP.human;
}

/** True when `styleId` looks natural at head-to-body `ratio`. */
export function isStyleAllowedForRatio(styleId, ratio) {
  const s = resolveStyle(styleId);
  return ratio >= s.minRatio - 1e-6 && ratio <= s.maxRatio + 1e-6;
}

let ACTIVE_STYLE = MODEL_STYLE_MAP.smooth;
/** Select the style used by subsequent synchronous builder calls. */
export function setActiveModelStyle(id) {
  ACTIVE_STYLE = resolveStyle(id);
  return ACTIVE_STYLE;
}

/**
 * Loft a closed anatomical mesh from ordered vertical slices.
 * Angle 0 = +X, PI/2 = +Z (front), PI = -X, 3PI/2 = -Z (back).
 */
function buildLoftedGeometry(rawSlices, radialSegs, planar = false) {
  const slices = rawSlices[rawSlices.length - 1].y < rawSlices[0].y
    ? [...rawSlices].reverse()
    : rawSlices;
  const nRings = slices.length;
  const cols = radialSegs;
  const positions = [];
  const indices = [];

  for (let r = 0; r < nRings; r++) {
    const s = slices[r];
    const cx = s.cx || 0;
    const cz = s.cz || 0;
    const pow = Math.max(s.pow || 2.0, ACTIVE_STYLE.powMin);
    const frontAdd = s.frontAdd || 0;
    const backAdd = s.backAdd || 0;
    const sideFlat = s.sideFlat || 0;
    const ridge = s.ridge || 0;

    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2.0 / pow);
      const sz = Math.sign(sa) * Math.pow(Math.abs(sa), 2.0 / pow);

      let x = cx + sx * s.rx;
      let z = cz + sz * s.rz;

      if (sideFlat > 0) {
        const lat = Math.pow(Math.abs(ca), 3);
        x *= 1 - sideFlat * lat;
      }
      if (frontAdd !== 0 && sa > 0) {
        z += frontAdd * Math.pow(sa, 1.6);
      }
      if (backAdd !== 0 && sa < 0) {
        z -= backAdd * Math.pow(-sa, 1.6);
      }
      if (ridge !== 0 && sa > 0.72) {
        const t = (sa - 0.72) / 0.28;
        z += ridge * t * t;
      }

      positions.push(x, s.y, z);
    }
  }

  for (let r = 0; r < nRings - 1; r++) {
    const rowA = r * cols;
    const rowB = (r + 1) * cols;
    for (let c = 0; c < cols; c++) {
      const nextC = (c + 1) % cols;
      const a = rowA + c;
      const b = rowA + nextC;
      const d = rowB + c;
      const e = rowB + nextC;
      indices.push(a, e, b);
      indices.push(a, d, e);
    }
  }

  const botCenterIdx = positions.length / 3;
  const s0 = slices[0];
  positions.push(s0.cx || 0, s0.y, s0.cz || 0);
  for (let c = 0; c < cols; c++) {
    const nextC = (c + 1) % cols;
    indices.push(botCenterIdx, c, nextC);
  }

  const topCenterIdx = positions.length / 3;
  const sLast = slices[nRings - 1];
  const topStart = (nRings - 1) * cols;
  positions.push(sLast.cx || 0, sLast.y, sLast.cz || 0);
  for (let c = 0; c < cols; c++) {
    const nextC = (c + 1) % cols;
    indices.push(topCenterIdx, topStart + nextC, topStart + c);
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);

  if (planar) {
    geo = geo.toNonIndexed();
  }
  geo.computeVertexNormals();
  return geo;
}

function addPart(parent, geo, mat, opts = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  mesh.userData.partRole = opts.role || "body";
  if (opts.jointId) mesh.userData.jointId = opts.jointId;
  parent.add(mesh);
  return mesh;
}

function createJointSphere(r, planar) {
  const [w, h] = ACTIVE_STYLE.jointSegs;
  return new THREE.SphereGeometry(r * ACTIVE_STYLE.jointMul, planar ? Math.min(w, 10) : w, planar ? Math.min(h, 7) : h);
}

/** Scale slice radii to form a recessed anatomical inner core under sculpted écorché muscles. */
function scaleCoreSlices(rawSlices, rxMul, rzMul, stripExtras = false) {
  return rawSlices.map((s) => ({
    ...s,
    rx: s.rx * rxMul,
    rz: s.rz * rzMul,
    frontAdd: stripExtras ? 0 : (s.frontAdd || 0) * rzMul,
    backAdd: stripExtras ? 0 : (s.backAdd || 0) * rzMul
  }));
}

/** Limb loft with per-style thickness and capsule-like (uniform) taper. */
function buildLimbGeometry(rawSlices, radialSegs, planar) {
  const st = ACTIVE_STYLE;
  if (st.limbR === 1 && st.capsule === 0) return buildLoftedGeometry(rawSlices, radialSegs, planar);
  const body = rawSlices.slice(1, -1);
  const ref = body.length ? body : rawSlices;
  const mx = ref.reduce((a, s) => a + s.rx, 0) / ref.length;
  const mz = ref.reduce((a, s) => a + s.rz, 0) / ref.length;
  const k = st.capsule;
  const slices = rawSlices.map((s, i) => {
    const end = i === 0 || i === rawSlices.length - 1;
    const tx = end ? s.rx * (1 - 0.25 * k) + mx * 0.25 * k : mx;
    const tz = end ? s.rz * (1 - 0.25 * k) + mz * 0.25 * k : mz;
    return { ...s, rx: (s.rx + (tx - s.rx) * k) * st.limbR, rz: (s.rz + (tz - s.rz) * k) * st.limbR };
  });
  return buildLoftedGeometry(slices, radialSegs, planar);
}

/**
 * Sculpted Loomis / Asaro head group anchored at chin level (y = 0..H).
 * Includes centerline, brow/eye line, nose-base tick, and Loomis temporal circles.
 */
export function buildSculptedHeadGroup(mats, jointId, prop, bodyType, planar) {
  const g = new THREE.Group();
  const H = prop.headH;
  const W = prop.headW * 0.5;
  const D = prop.headD * 0.5;
  const chibi = prop.chibiFace || 0;
  const jawW = bodyType.jawWidth * (1 - 0.14 * chibi) + 0.52 * chibi;
  const segs = planar ? 10 : 24;

  const headSlices = [
    { y: 0.000 * H, rx: (0.18 + 0.14 * chibi) * W, rz: (0.18 + 0.12 * chibi) * D, cx: 0, cz: (0.28 - 0.14 * chibi) * D, pow: planar ? 2.2 : 2.0 },
    { y: 0.080 * H, rx: (0.38 + 0.22 * chibi) * W, rz: (0.34 + 0.18 * chibi) * D, cx: 0, cz: (0.22 - 0.10 * chibi) * D, pow: planar ? 2.2 : 2.0 },
    { y: 0.195 * H, rx: (jawW * 1.12 + 0.22 * chibi) * W, rz: (0.48 + 0.16 * chibi) * D, cx: 0, cz: (0.14 - 0.06 * chibi) * D, pow: planar ? 2.15 : 2.0, frontAdd: 0.05 * D },
    { y: 0.320 * H, rx: (0.74 + 0.14 * chibi) * W, rz: (0.62 + 0.12 * chibi) * D, cx: 0, cz: 0.08 * D, pow: 2.05, frontAdd: 0.07 * D, ridge: (1 - chibi * 0.55) * 0.08 * D },
    { y: 0.440 * H, rx: (0.88 + 0.08 * chibi) * W, rz: (0.76 + 0.08 * chibi) * D, cx: 0, cz: 0.02 * D, pow: 2.0, sideFlat: 0.07 * (1 - 0.5 * chibi), frontAdd: 0.03 * D, ridge: (1 - chibi * 0.5) * 0.10 * D },
    { y: 0.555 * H, rx: 0.95 * W, rz: 0.86 * D, cx: 0, cz: -0.02 * D, pow: 2.0, sideFlat: 0.09 * (1 - 0.4 * chibi), ridge: (1 - chibi * 0.5) * 0.05 * D },
    { y: 0.650 * H, rx: 0.99 * W, rz: 0.93 * D, cx: 0, cz: -0.05 * D, pow: planar ? 2.15 : 2.0, sideFlat: 0.10 * (1 - 0.4 * chibi), frontAdd: 0.04 * D },
    { y: 0.780 * H, rx: 0.96 * W, rz: 0.95 * D, cx: 0, cz: -0.07 * D, pow: 2.0, sideFlat: 0.06 },
    { y: 0.895 * H, rx: 0.80 * W, rz: 0.82 * D, cx: 0, cz: -0.07 * D, pow: 2.0 },
    { y: 0.968 * H, rx: 0.52 * W, rz: 0.54 * D, cx: 0, cz: -0.06 * D, pow: 2.0 },
    { y: 1.000 * H, rx: 0.14 * W, rz: 0.15 * D, cx: 0, cz: -0.05 * D, pow: 2.0 }
  ];

  addPart(g, buildLoftedGeometry(headSlices, segs, planar), mats.body, { jointId });

  const earGeo = planar
    ? new THREE.BoxGeometry(0.11 * W, 0.20 * H, 0.14 * D)
    : new THREE.SphereGeometry(0.095 * W, 10, 8);
  const earMat = ACTIVE_STYLE.human ? mats.body : mats.joint;
  const earRole = ACTIVE_STYLE.human ? "body" : "joint";
  for (const sign of [1, -1]) {
    addPart(g, earGeo, earMat, {
      pos: [sign * (0.92 * W), 0.46 * H, -0.04 * D],
      rot: [0.08, 0, sign * -0.08],
      scale: planar ? [1, 1, 1] : [0.52, 1.55, 0.92],
      role: earRole,
      jointId
    });
  }

  // Facial cross guide lines (vertical center, eye/brow line, nose-base tick, Loomis side ovals)
  const browY = (0.58 - 0.05 * chibi) * H;
  const noseY = (0.36 - 0.04 * chibi) * H;

  const centerPts = [
    new THREE.Vector3(0, 0.01 * H, 0.48 * D),
    new THREE.Vector3(0, 0.19 * H, 0.68 * D),
    new THREE.Vector3(0, 0.44 * H, 0.88 * D),
    new THREE.Vector3(0, 0.65 * H, 0.95 * D),
    new THREE.Vector3(0, 0.84 * H, 0.76 * D),
    new THREE.Vector3(0, 0.99 * H, 0.14 * D)
  ];
  const centerLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(centerPts), mats.guideLine);
  centerLine.userData.partRole = "guide";
  g.add(centerLine);

  const eyePts = [
    new THREE.Vector3(-0.88 * W, browY, 0.10 * D),
    new THREE.Vector3(-0.62 * W, browY, 0.66 * D),
    new THREE.Vector3(0, browY, 0.90 * D),
    new THREE.Vector3(0.62 * W, browY, 0.66 * D),
    new THREE.Vector3(0.88 * W, browY, 0.10 * D)
  ];
  const eyeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(eyePts), mats.guideLine);
  eyeLine.userData.partRole = "guide";
  g.add(eyeLine);

  const noseTick = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.24 * W, noseY, 0.78 * D),
      new THREE.Vector3(0, noseY, 0.85 * D),
      new THREE.Vector3(0.24 * W, noseY, 0.78 * D)
    ]),
    mats.guideLine
  );
  noseTick.userData.partRole = "guide";
  g.add(noseTick);

  // Loomis temporal cut circle on each side (omitted on muscle & seamless human modes)
  if (!ACTIVE_STYLE.muscle && !ACTIVE_STYLE.human) {
    for (const sign of [1, -1]) {
      const circlePts = [];
      const cy = 0.56 * H;
      const cz = -0.05 * D;
      const rx = 0.50 * D;
      const ry = 0.25 * H;
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        circlePts.push(new THREE.Vector3(sign * (0.90 * W), cy + Math.sin(a) * ry, cz + Math.cos(a) * rx));
      }
      const sideCircle = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts), mats.guideLine);
      sideCircle.userData.partRole = "guide";
      g.add(sideCircle);
    }
  }

  return g;
}

/**
 * Asymmetric loft along +Z (ordered from rear to front) for sculpted anatomical feet & toes.
 * sign = +1 (left foot: medial = -X, lateral = +X), sign = -1 (right foot: medial = +X, lateral = -X).
 */
function buildAsymmetricZLoft(rawSlices, radialSegs, planar, sign) {
  const slices = rawSlices[rawSlices.length - 1].z < rawSlices[0].z
    ? [...rawSlices].reverse()
    : rawSlices;
  const nRings = slices.length;
  const cols = radialSegs;
  const positions = [];
  const indices = [];

  for (let r = 0; r < nRings; r++) {
    const s = slices[r];
    const pow = s.pow || 2.2;
    const archLift = s.archLift || 0;
    const instepPeak = s.instepPeak || 0;
    const xOff = (s.xLatOff || 0) * sign;

    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      const u = Math.sign(ca) * Math.pow(Math.abs(ca), 2.0 / pow);
      const v = Math.sign(sa) * Math.pow(Math.abs(sa), 2.0 / pow);

      const isLateral = u * sign >= 0;
      const x = xOff + u * (isLateral ? s.xLat : s.xMed);

      // 0 = full medial (-sign*X), 1 = full lateral (+sign*X)
      const latT = Math.max(0, Math.min(1, 0.5 + 0.5 * (u * sign)));
      let yBot = s.yBotMed * (1 - latT) + s.yBotLat * latT;
      let yTop = s.yTopMed * (1 - latT) + s.yTopLat * latT;

      // Subtle dorsal instep ridge slightly toward medial side
      if (instepPeak > 0 && sa > 0) {
        const medBias = Math.max(0, 1 - Math.abs(latT - 0.34) * 2.2);
        yTop += instepPeak * Math.pow(sa, 1.4) * medBias;
      }

      // Carve authentic concave medial arch underneath midfoot
      if (archLift > 0 && sa < 0) {
        const medWeight = Math.pow(Math.max(0, 1 - latT * 1.35), 1.4);
        yBot += archLift * Math.pow(-sa, 1.1) * medWeight;
      }

      const yMid = 0.5 * (yBot + yTop);
      const yHalf = Math.max(0.001, 0.5 * (yTop - yBot));
      const y = yMid + v * yHalf;

      positions.push(x, y, s.z);
    }
  }

  for (let r = 0; r < nRings - 1; r++) {
    const rowA = r * cols;
    const rowB = (r + 1) * cols;
    for (let c = 0; c < cols; c++) {
      const nextC = (c + 1) % cols;
      const a = rowA + c;
      const b = rowA + nextC;
      const d = rowB + c;
      const e = rowB + nextC;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const rearCenterIdx = positions.length / 3;
  const s0 = slices[0];
  const x0 = ((s0.xLatOff || 0) + (s0.xLat - s0.xMed) * 0.25) * sign;
  const y0 = 0.25 * (s0.yBotMed + s0.yBotLat + s0.yTopMed + s0.yTopLat);
  positions.push(x0, y0, s0.z);
  for (let c = 0; c < cols; c++) {
    const nextC = (c + 1) % cols;
    indices.push(rearCenterIdx, nextC, c);
  }

  const frontCenterIdx = positions.length / 3;
  const sLast = slices[nRings - 1];
  const topStart = (nRings - 1) * cols;
  const x1 = ((sLast.xLatOff || 0) + (sLast.xLat - sLast.xMed) * 0.25) * sign;
  const y1 = 0.25 * (sLast.yBotMed + sLast.yBotLat + sLast.yTopMed + sLast.yTopLat);
  positions.push(x1, y1, sLast.z);
  for (let c = 0; c < cols; c++) {
    const nextC = (c + 1) % cols;
    indices.push(frontCenterIdx, topStart + c, topStart + nextC);
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  if (planar) geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

function buildPhalanxGeometry(len, rxBase, rzBase, rxTip, rzTip, planar, isTip = false) {
  const segs = planar ? 6 : 12;
  const slices = isTip
    ? [
        { y: 0, rx: rxBase, rz: rzBase, pow: planar ? 2.3 : 2.1 },
        { y: -len * 0.56, rx: (rxBase + rxTip) * 0.50, rz: (rzBase + rzTip) * 0.51, pow: planar ? 2.3 : 2.1 },
        { y: -len * 0.88, rx: rxTip * 0.88, rz: rzTip * 0.92, pow: planar ? 2.2 : 2.05 },
        { y: -len, rx: rxTip * 0.58, rz: rzTip * 0.66, pow: 2.0 }
      ]
    : [
        { y: 0, rx: rxBase, rz: rzBase, pow: planar ? 2.3 : 2.1 },
        { y: -len * 0.50, rx: (rxBase + rxTip) * 0.47, rz: (rzBase + rzTip) * 0.48, pow: planar ? 2.3 : 2.1 },
        { y: -len, rx: rxTip, rz: rzTip, pow: planar ? 2.3 : 2.1 }
      ];
  return buildLoftedGeometry(slices, segs, planar);
}

/**
 * Build anatomically sculpted 5-finger articulated hand.
 * Local frame: fingers hang along -Y, palm faces -sign*X, thumb on +Z, pinky on -Z.
 * Returns { group, rig }.
 */
export function buildSculptedHand(mats, side, handLen, limbScale, planar, jointId, chibi = 0, showGuides = false) {
  const sign = side === "l" ? 1 : -1;
  const g = new THREE.Group();

  const scaleRef = handLen / 0.165;
  const chibiPlump = 1 + 0.22 * chibi;
  const palmLen = handLen * (0.50 + 0.04 * chibi);
  const fingerSpan = handLen * (0.50 - 0.04 * chibi);
  const w = 0.041 * limbScale * scaleRef * (1 + 0.08 * chibi);
  const t = 0.0165 * limbScale * scaleRef * chibiPlump;
  const segsPalm = planar ? 8 : 16;

  // 1. Sculpted pentagonal wedge palm (narrower at wrist, wider at knuckles, subtle dorsal arch)
  const palmSlices = [
    { y: 0.004 * scaleRef, rx: t * 0.82, rz: w * 0.64, pow: planar ? 2.4 : 2.15 },
    { y: -palmLen * 0.22, rx: t * 0.98, rz: w * 0.84, cx: -sign * t * 0.04, pow: planar ? 2.5 : 2.25 },
    { y: -palmLen * 0.62, rx: t * 1.02, rz: w * 0.99, cx: -sign * t * 0.06, pow: planar ? 2.6 : 2.35 },
    { y: -palmLen * 0.94, rx: t * 0.86, rz: w * 1.03, cx: -sign * t * 0.08, pow: planar ? 2.6 : 2.35 },
    { y: -palmLen * 1.02, rx: t * 0.62, rz: w * 0.86, cx: -sign * t * 0.06, pow: 2.2 }
  ];
  addPart(g, buildLoftedGeometry(palmSlices, segsPalm, planar), mats.body, { jointId });

  // 2. Thenar eminence (thumb muscle pad smoothly blended into palmar-radial side)
  const thenarSlices = [
    { y: -palmLen * 0.04, rx: t * 0.56, rz: w * 0.28, pow: 2.0 },
    { y: -palmLen * 0.34, rx: t * 0.86, rz: w * 0.44, cx: -sign * t * 0.14, pow: planar ? 2.2 : 2.05 },
    { y: -palmLen * 0.64, rx: t * 0.64, rz: w * 0.36, cx: -sign * t * 0.08, pow: 2.05 },
    { y: -palmLen * 0.80, rx: t * 0.36, rz: w * 0.22, pow: 2.0 }
  ];
  addPart(g, buildLoftedGeometry(thenarSlices, planar ? 8 : 14, planar), mats.body, {
    pos: [-sign * t * 0.28, 0, w * 0.42],
    rot: [0.10, 0, -sign * 0.04],
    jointId
  });

  // 3. Hypothenar pad (ulnar pinky-side palm cushion) & ulnar styloid wrist bump
  const hypoSlices = [
    { y: 0, rx: t * 0.34, rz: w * 0.22, pow: 2.0 },
    { y: -palmLen * 0.42, rx: t * 0.64, rz: w * 0.30, cx: -sign * t * 0.12, pow: 2.1 },
    { y: -palmLen * 0.82, rx: t * 0.30, rz: w * 0.18, pow: 2.0 }
  ];
  addPart(g, buildLoftedGeometry(hypoSlices, planar ? 6 : 10, planar), mats.body, {
    pos: [-sign * t * 0.24, -palmLen * 0.08, -w * 0.68],
    jointId
  });

  // Subtle dorsal ulnar styloid bone landmark
  addPart(g, new THREE.SphereGeometry(t * 0.42, planar ? 6 : 10, planar ? 5 : 8), mats.body, {
    pos: [sign * t * 0.56, 0.002 * scaleRef, -w * 0.52],
    scale: [0.85, 0.95, 0.95],
    jointId
  });

  // 4. Four articulated fingers with authentic knuckle arc & snug anatomical spacing
  const fingerSpecs = [
    { key: "index",  z:  0.68 * w, y: -palmLen * 0.98, x:  sign * t * 0.02, len: fingerSpan * 0.93, rMul: 0.96 },
    { key: "middle", z:  0.23 * w, y: -palmLen * 1.03, x:  sign * t * 0.08, len: fingerSpan * 1.04, rMul: 1.00 },
    { key: "ring",   z: -0.22 * w, y: -palmLen * 0.97, x:  sign * t * 0.04, len: fingerSpan * 0.94, rMul: 0.93 },
    { key: "pinky",  z: -0.66 * w, y: -palmLen * 0.87, x: -sign * t * 0.04, len: fingerSpan * 0.75, rMul: 0.81 }
  ];

  const baseFingerR = 0.0101 * limbScale * scaleRef * chibiPlump;
  const fingersRig = Object.create(null);

  for (const spec of fingerSpecs) {
    const fR = baseFingerR * spec.rMul;
    const l1 = spec.len * 0.46;
    const l2 = spec.len * 0.30;
    const l3 = spec.len * 0.24;

    const mcp = new THREE.Group();
    mcp.position.set(spec.x, spec.y, spec.z);
    mcp.rotation.order = "XZY";
    g.add(mcp);

    addPart(mcp, new THREE.SphereGeometry(fR * 1.02, planar ? 6 : 10, planar ? 5 : 8), mats.body, {
      pos: [sign * fR * 0.08, 0, 0],
      jointId
    });
    addPart(mcp, buildPhalanxGeometry(l1, fR * 1.00, fR * 0.98, fR * 0.88, fR * 0.88, planar, false), mats.body, { jointId });

    const pip = new THREE.Group();
    pip.position.set(0, -l1, 0);
    mcp.add(pip);
    addPart(pip, new THREE.SphereGeometry(fR * 0.88, planar ? 6 : 10, planar ? 5 : 8), mats.body, { jointId });
    addPart(pip, buildPhalanxGeometry(l2, fR * 0.88, fR * 0.87, fR * 0.78, fR * 0.78, planar, false), mats.body, { jointId });

    const dip = new THREE.Group();
    dip.position.set(0, -l2, 0);
    pip.add(dip);
    addPart(dip, new THREE.SphereGeometry(fR * 0.77, planar ? 6 : 10, planar ? 5 : 8), mats.body, { jointId });
    addPart(dip, buildPhalanxGeometry(l3, fR * 0.77, fR * 0.78, fR * 0.68, fR * 0.74, planar, true), mats.body, { jointId });

    fingersRig[spec.key] = { mcp, pip, dip };
  }

  // 5. Articulated Thumb (CMC -> MCP -> IP)
  // Euler order "XZY" applies local Y pronation (roll) FIRST around the thumb shaft,
  // then Z palmar opposition, then X radial abduction — never swinging the metacarpal across the palm.
  const thR = baseFingerR * 1.14;
  const thL1 = handLen * 0.20;
  const thL2 = handLen * 0.145;
  const thL3 = handLen * 0.125;

  const cmc = new THREE.Group();
  cmc.position.set(-sign * t * 0.28, -palmLen * 0.26, w * 0.72);
  cmc.rotation.order = "XZY";
  g.add(cmc);

  addPart(cmc, new THREE.SphereGeometry(thR * 1.08, planar ? 6 : 10, planar ? 5 : 8), mats.body, { jointId });
  addPart(cmc, buildPhalanxGeometry(thL1, thR * 1.10, thR * 1.06, thR * 0.94, thR * 0.92, planar, false), mats.body, { jointId });

  const thMcp = new THREE.Group();
  thMcp.position.set(0, -thL1, 0);
  cmc.add(thMcp);
  addPart(thMcp, new THREE.SphereGeometry(thR * 0.94, planar ? 6 : 10, planar ? 5 : 8), mats.body, { jointId });
  addPart(thMcp, buildPhalanxGeometry(thL2, thR * 0.94, thR * 0.92, thR * 0.84, thR * 0.86, planar, false), mats.body, { jointId });

  const thIp = new THREE.Group();
  thIp.position.set(0, -thL2, 0);
  thMcp.add(thIp);
  addPart(thIp, new THREE.SphereGeometry(thR * 0.84, planar ? 6 : 10, planar ? 5 : 8), mats.body, { jointId });
  addPart(thIp, buildPhalanxGeometry(thL3, thR * 0.84, thR * 0.86, thR * 0.72, thR * 0.80, planar, true), mats.body, { jointId });

  // Optional anatomical drawing guide lines (used on standalone close-up hand model)
  if (showGuides && mats.guideLine) {
    const knucklePts = [
      new THREE.Vector3(sign * t * 0.95, -palmLen * 0.97,  0.84 * w),
      new THREE.Vector3(sign * t * 1.05, -palmLen * 1.03,  0.23 * w),
      new THREE.Vector3(sign * t * 0.98, -palmLen * 0.97, -0.25 * w),
      new THREE.Vector3(sign * t * 0.86, -palmLen * 0.87, -0.82 * w)
    ];
    const kLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(knucklePts), mats.guideLine);
    kLine.userData.partRole = "guide";
    g.add(kLine);

    const palmAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-sign * t * 1.08, -palmLen * 0.08, 0.04 * w),
        new THREE.Vector3(-sign * t * 1.12, -palmLen * 0.55, 0.10 * w),
        new THREE.Vector3(-sign * t * 0.96, -palmLen * 1.00, 0.20 * w)
      ]),
      mats.guideLine
    );
    palmAxis.userData.partRole = "guide";
    g.add(palmAxis);

    const thenarArc = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-sign * t * 1.08, -palmLen * 0.16, 0.36 * w),
        new THREE.Vector3(-sign * t * 1.18, -palmLen * 0.45, 0.16 * w),
        new THREE.Vector3(-sign * t * 1.10, -palmLen * 0.76, 0.52 * w)
      ]),
      mats.guideLine
    );
    thenarArc.userData.partRole = "guide";
    g.add(thenarArc);
  }

  const rig = {
    side,
    sign,
    thumb: { cmc, mcp: thMcp, ip: thIp },
    fingers: fingersRig
  };
  applyHandPoseToRig(rig, "relax");
  return { group: g, rig };
}

export function applyHandPoseToRig(rig, presetId) {
  if (!rig) return;
  const preset = resolveHandPreset(presetId);
  const sign = rig.sign;

  const th = preset.thumb;
  if (rig.thumb && th) {
    rig.thumb.cmc.rotation.set(
      -(th.ab || 0) * DEG2RAD,
      -sign * (th.roll || 0) * DEG2RAD,
      -sign * (th.opp || 0) * DEG2RAD
    );
    rig.thumb.mcp.rotation.set(0, 0, -sign * (th.mcp || 0) * DEG2RAD);
    rig.thumb.ip.rotation.set(0, 0, -sign * (th.ip || 0) * DEG2RAD);
  }

  for (const key of ["index", "middle", "ring", "pinky"]) {
    const fRig = rig.fingers && rig.fingers[key];
    const fDef = preset[key];
    if (!fRig || !fDef) continue;
    fRig.mcp.rotation.set(
      -(fDef.splay || 0) * DEG2RAD,
      0,
      -sign * (fDef.mcp || 0) * DEG2RAD
    );
    fRig.pip.rotation.set(0, 0, -sign * (fDef.pip || 0) * DEG2RAD);
    fRig.dip.rotation.set(0, 0, -sign * (fDef.dip || 0) * DEG2RAD);
  }
}

function buildToeLoft(len, halfW, halfH, planar, sign, isBigToe = false) {
  const segs = planar ? 6 : 12;
  const slices = [
    {
      z: -len * 0.16,
      xMed: halfW * 0.96, xLat: halfW * 0.96,
      yBotMed: -halfH * 0.88, yBotLat: -halfH * 0.88,
      yTopMed: halfH * 1.04, yTopLat: halfH * 1.00,
      pow: planar ? 2.4 : 2.15
    },
    {
      z: len * 0.36,
      xMed: halfW * 0.94, xLat: halfW * 0.92,
      yBotMed: -halfH * 0.98, yBotLat: -halfH * 0.96,
      yTopMed: halfH * 0.92, yTopLat: halfH * 0.88,
      pow: planar ? 2.45 : 2.15
    },
    {
      z: len * 0.78,
      xMed: halfW * (isBigToe ? 0.96 : 0.92), xLat: halfW * (isBigToe ? 0.92 : 0.88),
      yBotMed: -halfH * 0.96, yBotLat: -halfH * 0.94,
      yTopMed: halfH * (isBigToe ? 0.78 : 0.76), yTopLat: halfH * (isBigToe ? 0.72 : 0.72),
      pow: planar ? 2.4 : 2.1
    },
    {
      z: len,
      xMed: halfW * 0.56, xLat: halfW * 0.52,
      yBotMed: -halfH * 0.62, yBotLat: -halfH * 0.60,
      yTopMed: halfH * 0.36, yTopLat: halfH * 0.32,
      pow: 2.0
    }
  ];
  return buildAsymmetricZLoft(slices, segs, planar, sign);
}

/**
 * Build anatomically sculpted, full-volume asymmetric left/right foot with medial arch,
 * offset malleoli, Achilles contour, hinged forefoot/ball joint, and 5 snug sculpted toes.
 * Sole rests flush at local y = -footH.
 * Returns { group, rig }.
 */
export function buildSculptedFoot(mats, side, footLen, footH, limbScale, planar, jointId, chibi = 0, showGuides = false) {
  const sign = side === "l" ? 1 : -1;
  const g = new THREE.Group();

  const w = 0.046 * limbScale * (footLen / 0.22) * (1 + 0.10 * chibi);
  const segs = planar ? 8 : 16;
  const heelZ = -footLen * 0.24;
  const ballZ = heelZ + footLen * 0.69;
  const toeLen = footLen * 0.31;
  const archDepth = footH * (0.21 - 0.10 * chibi);

  // 1. Rearfoot & Midfoot full-volume asymmetric wedge (substantial instep & fleshy heel/ball)
  const mainSlices = [
    {
      z: heelZ,
      xMed: w * 0.58, xLat: w * 0.60,
      yBotMed: -footH * 0.88, yBotLat: -footH * 0.88,
      yTopMed: -footH * 0.14, yTopLat: -footH * 0.18,
      pow: planar ? 2.3 : 2.05
    },
    {
      z: heelZ + footLen * 0.12,
      xMed: w * 0.76, xLat: w * 0.78,
      yBotMed: -footH, yBotLat: -footH,
      yTopMed: footH * 0.18, yTopLat: footH * 0.06,
      instepPeak: footH * 0.14,
      pow: planar ? 2.45 : 2.15
    },
    {
      z: heelZ + footLen * 0.29,
      xMed: w * 0.78, xLat: w * 0.84,
      yBotMed: -footH + archDepth * 0.72, yBotLat: -footH,
      yTopMed: footH * 0.08, yTopLat: -footH * 0.14,
      archLift: archDepth * 0.82,
      instepPeak: footH * 0.16,
      pow: planar ? 2.55 : 2.25
    },
    {
      z: heelZ + footLen * 0.49,
      xMed: w * 0.84, xLat: w * 0.90,
      yBotMed: -footH + archDepth * 0.86, yBotLat: -footH * 0.99,
      yTopMed: -footH * 0.14, yTopLat: -footH * 0.34,
      archLift: archDepth * 0.88,
      instepPeak: footH * 0.11,
      pow: planar ? 2.6 : 2.3
    },
    {
      z: ballZ,
      xMed: w * 0.98, xLat: w * 1.03,
      yBotMed: -footH, yBotLat: -footH,
      yTopMed: -footH * 0.36, yTopLat: -footH * 0.50,
      pow: planar ? 2.6 : 2.35
    },
    {
      z: ballZ + footLen * 0.05,
      xMed: w * 0.92, xLat: w * 0.94,
      yBotMed: -footH * 0.97, yBotLat: -footH * 0.97,
      yTopMed: -footH * 0.46, yTopLat: -footH * 0.58,
      pow: 2.25
    }
  ];
  addPart(g, buildAsymmetricZLoft(mainSlices, segs, planar, sign), mats.body, { jointId });

  // 2. Offset Ankle Malleoli (medial = higher & slightly forward; lateral = lower & slightly back)
  const malGeo = new THREE.SphereGeometry(w * 0.32, planar ? 6 : 10, planar ? 5 : 8);
  addPart(g, malGeo, mats.body, {
    pos: [-sign * w * 0.56, footH * 0.02, footLen * 0.02],
    scale: [0.74, 1.06, 0.94],
    jointId
  });
  addPart(g, malGeo, mats.body, {
    pos: [sign * w * 0.58, -footH * 0.14, -footLen * 0.04],
    scale: [0.74, 1.02, 0.92],
    jointId
  });

  // 3. Achilles tendon ridge behind ankle down to calcaneus
  const achSlices = [
    { y: -footH * 0.72, rx: w * 0.48, rz: footLen * 0.092, pow: planar ? 2.3 : 2.0 },
    { y: -footH * 0.16, rx: w * 0.32, rz: footLen * 0.068, cz: footLen * 0.015, pow: 2.1 },
    { y: footH * 0.34, rx: w * 0.25, rz: footLen * 0.056, cz: footLen * 0.022, pow: 2.0 }
  ];
  addPart(g, buildLoftedGeometry(achSlices, planar ? 6 : 10, planar), mats.body, {
    pos: [0, 0, heelZ + footLen * 0.11],
    jointId
  });

  // 4. Forefoot / Metatarsal Hinge (pivots around ball of foot near sole)
  const pivotY = -footH * 0.72;
  const toePivot = new THREE.Group();
  toePivot.position.set(0, pivotY, ballZ);
  g.add(toePivot);

  const soleRelY = -footH - pivotY; // -0.28 * footH

  // Full fleshy metatarsal ball cushion bridging smoothly into toe bases
  const ballR = footH * 0.29;
  addPart(toePivot, new THREE.SphereGeometry(ballR, planar ? 8 : 14, planar ? 6 : 10), mats.body, {
    pos: [sign * w * 0.02, soleRelY + ballR * 0.96, footLen * 0.005],
    scale: [(w * 0.96) / ballR, 0.96, 0.92],
    jointId
  });

  // 4a. Independent Plump Big Toe (Hallux) on medial (-sign*X) side
  const bigH = footH * 0.21;
  const bigToePivot = new THREE.Group();
  bigToePivot.position.set(-sign * w * 0.59, soleRelY + bigH * 0.98, footLen * 0.015);
  toePivot.add(bigToePivot);
  addPart(
    bigToePivot,
    buildToeLoft(toeLen * 0.96, w * 0.36, bigH, planar, sign, true),
    mats.body,
    { jointId }
  );

  // 4b. Four Snug Sculpted Lesser Toes (authentic diagonal cascade from 2nd toe to pinky toe)
  const minorToesPivot = new THREE.Group();
  minorToesPivot.position.set(0, soleRelY, 0);
  toePivot.add(minorToesPivot);

  const lesserSpecs = [
    { x: -sign * w * 0.09, z:  footLen * 0.020, len: toeLen * 0.95, hw: w * 0.205, hh: footH * 0.180, yaw: 0 },
    { x:  sign * w * 0.26, z:  footLen * 0.006, len: toeLen * 0.85, hw: w * 0.190, hh: footH * 0.170, yaw: 0 },
    { x:  sign * w * 0.57, z: -footLen * 0.014, len: toeLen * 0.72, hw: w * 0.178, hh: footH * 0.158, yaw: -sign * 0.05 },
    { x:  sign * w * 0.83, z: -footLen * 0.038, len: toeLen * 0.56, hw: w * 0.165, hh: footH * 0.142, yaw: -sign * 0.11 }
  ];

  for (const ts of lesserSpecs) {
    addPart(
      minorToesPivot,
      buildToeLoft(ts.len, ts.hw, ts.hh, planar, sign, false),
      mats.body,
      {
        pos: [ts.x, ts.hh * 0.98, ts.z],
        rot: [0, ts.yaw, 0],
        jointId
      }
    );
  }

  // Optional anatomical guide lines (standalone close-up foot model)
  if (showGuides && mats.guideLine) {
    const instepPts = [
      new THREE.Vector3(-sign * w * 0.08, footH * 0.20, heelZ + footLen * 0.14),
      new THREE.Vector3(-sign * w * 0.12, footH * 0.10, heelZ + footLen * 0.30),
      new THREE.Vector3(-sign * w * 0.15, -footH * 0.10, heelZ + footLen * 0.49),
      new THREE.Vector3(-sign * w * 0.18, -footH * 0.34, ballZ)
    ];
    const instepLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(instepPts), mats.guideLine);
    instepLine.userData.partRole = "guide";
    g.add(instepLine);

    const archPts = [
      new THREE.Vector3(-sign * w * 0.78, -footH * 0.94, heelZ + footLen * 0.16),
      new THREE.Vector3(-sign * w * 0.84, -footH + archDepth * 1.08, heelZ + footLen * 0.42),
      new THREE.Vector3(-sign * w * 0.96, -footH * 0.94, ballZ)
    ];
    const archLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(archPts), mats.guideLine);
    archLine.userData.partRole = "guide";
    g.add(archLine);

    const malLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-sign * w * 0.80, footH * 0.02, footLen * 0.02),
        new THREE.Vector3(0, footH * 0.06, footLen * 0.08),
        new THREE.Vector3(sign * w * 0.82, -footH * 0.14, -footLen * 0.04)
      ]),
      mats.guideLine
    );
    malLine.userData.partRole = "guide";
    g.add(malLine);
  }

  const rig = {
    side,
    sign,
    toePivot,
    bigToePivot,
    minorToesPivot
  };
  applyFootPoseToRig(rig, "flat");
  return { group: g, rig };
}

export function applyFootPoseToRig(rig, presetId) {
  if (!rig) return;
  const preset = resolveFootPreset(presetId);
  if (rig.toePivot) {
    rig.toePivot.rotation.set((preset.toeFlex || 0) * DEG2RAD, 0, 0);
  }
  if (rig.bigToePivot) {
    rig.bigToePivot.rotation.set((preset.bigToe || 0) * DEG2RAD, 0, 0);
  }
  if (rig.minorToesPivot) {
    rig.minorToesPivot.rotation.set((preset.toeCurl || 0) * DEG2RAD, 0, 0);
  }
}

/**
 * Build complete articulated mannequin for a given proportion (ratio or ID), body type, and surface style.
 * Rooted at y = 0 (feet resting flush on ground).
 */
export function buildArticulatedMannequin(mats, opts = {}) {
  const baseProp = resolveProportion(opts.headRatio ?? opts.proportionId ?? "h65");
  const headScale = Math.max(0.90, Math.min(1.10, Number(opts.headScale) || 1.0));
  const bodyRelief = opts.bodyRelief !== undefined ? Math.max(0, Math.min(1, Number(opts.bodyRelief))) : 0.65;
  const prop = Math.abs(headScale - 1.0) > 1e-4
    ? {
        ...baseProp,
        headH: baseProp.headH * headScale,
        headW: baseProp.headW * headScale,
        headD: baseProp.headD * headScale,
        totalHeight: baseProp.totalHeight + baseProp.headH * (headScale - 1.0)
      }
    : baseProp;
  const body = BODY_TYPE_MAP[opts.bodyType] || BODY_TYPE_MAP.neutral;
  const styleDef = setActiveModelStyle(opts.surfaceStyle);
  const planar = styleDef.flat;
  const isHuman = Boolean(styleDef.human);
  const isMuscle = Boolean(styleDef.muscle);
  const dynamicMuscles = isMuscle ? [] : null;

  const root = new THREE.Group();
  const joints = Object.create(null);
  const handRigs = Object.create(null);
  const footRigs = Object.create(null);

  // ---- Seamless MakeHuman CC0 Sculpted Human Path ----
  if (isHuman) {
    const layout = computeHumanRigLayout(body.id, baseProp, headScale);
    const off = layout.jointOffsets;

    const makeJoint = (id, parent) => {
      const g = new THREE.Group();
      const p = off[id];
      g.position.set(p[0], p[1], p[2]);
      parent.add(g);
      joints[id] = g;
      return g;
    };

    const pelvis = makeJoint("pelvis", root);
    pelvis.userData.baseY = layout.pelvisBaseY;
    pelvis.userData.refBaseY = 0.92;

    const spine = makeJoint("spine", pelvis);
    const chest = makeJoint("chest", spine);
    makeJoint("head", chest);

    for (const side of ["l", "r"]) {
      const sign = side === "l" ? 1 : -1;
      const shId = side + "Shoulder";
      const shoulder = makeJoint(shId, chest);
      shoulder.userData.basePos = [...off[shId]];
      shoulder.userData.sideSign = sign;
      shoulder.userData.torsoScale = layout.torsoScale;
      const elbow = makeJoint(side + "Elbow", shoulder);
      makeJoint(side + "Hand", elbow);

      const hip = makeJoint(side + "Hip", pelvis);
      const knee = makeJoint(side + "Knee", hip);
      makeJoint(side + "Foot", knee);
    }

    const deformer = buildSeamlessHumanRig(root, joints, mats, {
      bodyType: body.id,
      prop: baseProp,
      headScale,
      bodyRelief,
      layout
    });

    const humanProp = { ...prop, totalHeight: layout.totalHeight };
    return { root, joints, handRigs, footRigs, pelvisBaseY: layout.pelvisBaseY, proportion: humanProp, deformer };
  }

  const segsTorso = styleDef.segs ? styleDef.segs[0] : (planar ? 12 : 24);
  const segsLimb = styleDef.segs ? styleDef.segs[1] : (planar ? 10 : 20);
  const chibi = prop.chibiFace || 0;
  const ls = prop.limbScale * body.limbMul;

  const pelvisBaseY = prop.hipDrop + prop.thighLen + prop.shinLen + prop.footH;

  // ---- 1. Pelvis ----
  const pelvis = new THREE.Group();
  pelvis.position.set(0, pelvisBaseY, 0);
  pelvis.userData.baseY = pelvisBaseY;
  pelvis.userData.refBaseY = 0.92;
  root.add(pelvis);
  joints.pelvis = pelvis;

  const pW = prop.pelvisW * body.hipMul;
  const pD = prop.pelvisD * (0.96 + 0.08 * body.hipMul);
  const pH = prop.pelvisH;
  const wW = prop.waistW * body.waistMul;
  const wD = prop.waistD * (0.92 + 0.08 * body.waistMul);

  const pelvisSlices = [
    { y: -pH * 0.52, rx: pW * 0.52, rz: pD * 0.56, cz: 0.004, pow: 2.1 },
    { y: -pH * 0.24, rx: pW * 0.98, rz: pD * 0.92, cz: -0.004, backAdd: pD * 0.24 * (0.9 + 0.2 * body.hipMul), pow: 2.2 },
    { y: pH * 0.14, rx: pW * 1.02, rz: pD * 0.90, cz: 0.0, backAdd: pD * 0.18, pow: 2.3 },
    { y: pH * 0.42, rx: wW * 0.98, rz: wD * 0.95, cz: 0.005, pow: 2.2 }
  ];
  const coreMat = isMuscle ? (mats.core || mats.joint) : mats.body;
  const coreRole = isMuscle ? "core" : "body";
  const jointMat = isMuscle ? (mats.core || mats.joint) : mats.joint;
  const jointRole = isMuscle ? "core" : "joint";

  if (!isHuman) {
    addPart(
      pelvis,
      buildLoftedGeometry(isMuscle ? scaleCoreSlices(pelvisSlices, 0.91, 0.90, true) : pelvisSlices, segsTorso, planar),
      coreMat,
      { role: coreRole, jointId: "pelvis" }
    );
    if (isMuscle) {
      addPelvisAnatomy(pelvis, mats, { pW, pD, pH, wW, wD, body, chibi, relief: bodyRelief }, dynamicMuscles);
    }
  }

  // ---- 2. Spine / Waist (nested into pelvis top so bends stay seamless) ----
  const spine = new THREE.Group();
  spine.position.set(0, pH * 0.34, 0);
  pelvis.add(spine);
  joints.spine = spine;

  const waistH = prop.torsoH * 0.36;
  const waistSlices = [
    { y: -0.018, rx: wW * 0.96, rz: wD * 0.94, cz: 0.004, pow: 2.2 },
    { y: waistH * 0.46, rx: wW * 0.93, rz: wD * 0.93, cz: 0.008, pow: 2.2 },
    { y: waistH * 1.02, rx: wW * 1.04, rz: wD * 0.98, cz: 0.006, pow: 2.2 }
  ];
  if (!isHuman) {
    addPart(spine, createJointSphere(Math.min(wW, wD) * 0.78, planar), jointMat, {
      scale: [1.06, 0.76, 0.90],
      role: jointRole,
      jointId: "spine"
    });
    addPart(
      spine,
      buildLoftedGeometry(isMuscle ? scaleCoreSlices(waistSlices, 0.92, 0.91, true) : waistSlices, segsTorso, planar),
      coreMat,
      { role: coreRole, jointId: "spine" }
    );
    if (isMuscle) {
      addSpineAnatomy(spine, mats, { wW, wD, pW, waistH, body, chibi, relief: bodyRelief }, dynamicMuscles);
    }
  }

  // ---- 3. Chest / Ribcage ----
  const chest = new THREE.Group();
  chest.position.set(0, waistH * 0.94, 0);
  spine.add(chest);
  joints.chest = chest;

  const chestH = prop.torsoH * 0.64;
  const cW = prop.chestW * body.chestWMul;
  const cD = prop.chestD * body.chestDMul;
  const shHalf = prop.shoulderHalf * body.shoulderMul;
  const bust = body.bustAmount * (1 - 0.72 * chibi);

  const chestSlices = [
    { y: -0.014, rx: wW * 1.02, rz: wD * 0.97, cz: 0.005, pow: 2.2 },
    { y: chestH * 0.25, rx: cW * 0.94, rz: cD * 0.96, cz: 0.008, frontAdd: cD * 0.14 * bust, backAdd: cD * 0.08, pow: 2.3 },
    { y: chestH * 0.56, rx: cW * 1.05, rz: cD * 1.04, cz: 0.006, frontAdd: cD * (0.14 + 0.34 * bust), backAdd: cD * 0.12, pow: 2.35 },
    { y: chestH * 0.80, rx: shHalf * 0.98, rz: cD * 0.92, cz: -0.004, frontAdd: cD * 0.10, pow: 2.3 },
    { y: chestH * 0.96, rx: shHalf * 0.68, rz: cD * 0.68, cz: -0.008, pow: 2.1 },
    { y: chestH * 1.05, rx: prop.neckR * 1.20, rz: prop.neckR * 1.15, cz: -0.004, pow: 2.0 }
  ];
  if (!isHuman) {
    addPart(
      chest,
      buildLoftedGeometry(isMuscle ? scaleCoreSlices(chestSlices, 0.91, 0.90, true) : chestSlices, segsTorso, planar),
      coreMat,
      { role: coreRole, jointId: "chest" }
    );
    if (isMuscle) {
      addChestAnatomy(chest, mats, { cW, cD, wW, wD, chestH, shHalf, neckR: prop.neckR * (0.94 + 0.08 * body.limbMul), body, chibi, relief: bodyRelief }, dynamicMuscles);
    }
    if (!isMuscle) {
      const chestGuide = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.01, wD * 0.98),
          new THREE.Vector3(0, chestH * 0.56, cD * (1.16 + 0.30 * bust)),
          new THREE.Vector3(0, chestH * 0.90, cD * 0.88)
        ]),
        mats.guideLine
      );
      chestGuide.userData.partRole = "guide";
      chest.add(chestGuide);
    }
  }

  // ---- 4. Neck & Head ----
  const head = new THREE.Group();
  head.position.set(0, chestH * 1.02, -0.002);
  chest.add(head);
  joints.head = head;

  const neckR = prop.neckR * (0.94 + 0.08 * body.limbMul);
  const neckSlices = [
    { y: -0.016, rx: neckR * 1.38, rz: neckR * 1.24, cz: -0.006, pow: 2.0 },
    { y: prop.neckH * 0.46, rx: neckR * 0.96, rz: neckR * 0.98, cz: 0.004, pow: 2.0 },
    { y: prop.neckH * 1.12, rx: neckR * 1.00, rz: neckR * 1.06, cz: 0.008, pow: 2.0 }
  ];
  if (!isHuman) {
    addPart(
      head,
      buildLoftedGeometry(isMuscle ? scaleCoreSlices(neckSlices, 0.90, 0.90, false) : neckSlices, planar ? 10 : 16, planar),
      jointMat,
      { role: jointRole, jointId: "head" }
    );
    if (isMuscle) {
      addNeckAnatomy(head, mats, { neckH: prop.neckH, neckR, shHalf, prop, body, chibi, relief: bodyRelief }, dynamicMuscles);
    }
  }

  const headMeshGroup = buildSculptedHeadGroup(mats, "head", prop, body, planar);
  headMeshGroup.position.set(0, prop.neckH * 0.88, 0.010);
  head.add(headMeshGroup);

  // ---- 5. Arms (Left = +X, Right = -X) ----
  function buildArm(side) {
    const sign = side === "l" ? 1 : -1;
    const shId = side + "Shoulder";
    const elId = side + "Elbow";
    const haId = side + "Hand";

    const shoulder = new THREE.Group();
    shoulder.position.set(sign * shHalf, chestH * 0.82, -0.002);
    shoulder.userData.basePos = [sign * shHalf, chestH * 0.82, -0.002];
    shoulder.userData.sideSign = sign;
    shoulder.userData.torsoScale = prop.torsoH / 0.412;
    chest.add(shoulder);
    joints[shId] = shoulder;

    const shR = 0.052 * ls;
    const uLen = prop.armUpper;
    const uR = 0.044 * ls;
    if (!isHuman) {
      addPart(shoulder, createJointSphere(shR, planar), jointMat, {
        scale: [0.96, 1.06, 1.0],
        role: jointRole,
        jointId: shId
      });

      const upperArmSlices = [
        { y: 0.024, rx: shR * 0.96, rz: shR * 0.96, pow: 2.1 },
        { y: -uLen * 0.18, rx: uR * 1.20, rz: uR * 1.12, cx: sign * uR * 0.10, pow: 2.1 },
        { y: -uLen * 0.58, rx: uR * 0.97, rz: uR * 1.04, pow: 2.05 },
        { y: -uLen * (isMuscle ? 1.01 : 0.96), rx: uR * 0.78, rz: uR * 0.84, pow: 2.05 }
      ];
      addPart(
        shoulder,
        buildLimbGeometry(isMuscle ? scaleCoreSlices(upperArmSlices, 0.88, 0.88, false) : upperArmSlices, segsLimb, planar),
        coreMat,
        { role: coreRole, jointId: shId }
      );
      if (isMuscle) {
        addUpperArmAnatomy(shoulder, mats, { shR, uR, uLen, body, chibi, relief: bodyRelief }, side, dynamicMuscles);
      }
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -uLen, 0);
    shoulder.add(elbow);
    joints[elId] = elbow;

    const elR = 0.035 * ls;
    const lLen = prop.armLower;
    if (!isHuman) {
      addPart(elbow, createJointSphere(elR, planar), jointMat, {
        role: jointRole,
        jointId: elId
      });

      const forearmSlices = [
        { y: isMuscle ? lLen * 0.03 : 0.0, rx: elR * 0.96, rz: elR * 0.98, pow: 2.05 },
        { y: -lLen * 0.28, rx: elR * 1.12, rz: elR * 1.08, cz: elR * 0.08, pow: 2.1 },
        { y: -lLen * 0.68, rx: elR * 0.84, rz: elR * 0.92, pow: 2.1 },
        { y: -lLen * (isMuscle ? 1.01 : 0.98), rx: elR * 0.56, rz: elR * 0.72, pow: 2.2 }
      ];
      addPart(
        elbow,
        buildLimbGeometry(isMuscle ? scaleCoreSlices(forearmSlices, 0.88, 0.88, false) : forearmSlices, segsLimb, planar),
        coreMat,
        { role: coreRole, jointId: elId }
      );
      if (isMuscle) {
        addForearmAnatomy(elbow, mats, { elR, lLen, body, chibi, relief: bodyRelief }, side, dynamicMuscles);
      }
    }

    const hand = new THREE.Group();
    hand.position.set(0, -lLen, 0);
    elbow.add(hand);
    joints[haId] = hand;

    if (!isHuman) {
      addPart(hand, createJointSphere(0.022 * ls, planar), jointMat, {
        scale: [0.85, 0.85, 1.05],
        role: jointRole,
        jointId: haId
      });
    }
    const builtHand = buildSculptedHand(mats, side, prop.handLen, ls, planar, haId, chibi, false);
    hand.add(builtHand.group);
    handRigs[side] = builtHand.rig;
  }

  buildArm("l");
  buildArm("r");

  // ---- 6. Legs (Left = +X, Right = -X) ----
  function buildLeg(side) {
    const sign = side === "l" ? 1 : -1;
    const hipId = side + "Hip";
    const kneeId = side + "Knee";
    const footId = side + "Foot";

    const hip = new THREE.Group();
    hip.position.set(sign * prop.hipX * body.hipMul, -prop.hipDrop, 0);
    pelvis.add(hip);
    joints[hipId] = hip;

    const hipR = 0.056 * ls * (0.96 + 0.06 * body.hipMul);
    const tLen = prop.thighLen;
    const tR = 0.068 * ls * (0.95 + 0.08 * body.hipMul);
    if (!isHuman) {
      addPart(hip, createJointSphere(hipR, planar), jointMat, {
        role: jointRole,
        jointId: hipId
      });

      const thighSlices = [
        { y: 0.012, rx: tR * 0.98, rz: tR * 0.98, pow: 2.1 },
        { y: -tLen * 0.25, rx: tR * 1.06, rz: tR * 1.10, frontAdd: tR * 0.08, pow: 2.1 },
        { y: -tLen * 0.62, rx: tR * 0.88, rz: tR * 0.94, frontAdd: tR * 0.06, pow: 2.05 },
        { y: -tLen * (isMuscle ? 1.01 : 0.97), rx: tR * 0.68, rz: tR * 0.72, frontAdd: tR * 0.06, pow: 2.1 }
      ];
      addPart(
        hip,
        buildLimbGeometry(isMuscle ? scaleCoreSlices(thighSlices, 0.88, 0.88, true) : thighSlices, segsLimb, planar),
        coreMat,
        { role: coreRole, jointId: hipId }
      );
      if (isMuscle) {
        addThighAnatomy(hip, mats, { tR, tLen, body, chibi, relief: bodyRelief }, side, dynamicMuscles);
      }
    }

    const knee = new THREE.Group();
    knee.position.set(0, -tLen, 0);
    hip.add(knee);
    joints[kneeId] = knee;

    const knR = 0.045 * ls;
    const sLen = prop.shinLen;
    if (!isHuman) {
      addPart(knee, createJointSphere(knR, planar), jointMat, {
        role: jointRole,
        jointId: kneeId
      });

      const shinSlices = [
        { y: isMuscle ? sLen * 0.03 : 0.0, rx: knR * 0.98, rz: knR * 1.02, pow: 2.1 },
        { y: -sLen * 0.28, rx: knR * 1.06, rz: knR * 1.10, backAdd: knR * 0.28, pow: 2.1 },
        { y: -sLen * 0.64, rx: knR * 0.78, rz: knR * 0.86, backAdd: knR * 0.14, pow: 2.05 },
        { y: -sLen * (isMuscle ? 1.03 : 0.97), rx: knR * 0.56, rz: knR * 0.64, pow: 2.05 }
      ];
      addPart(
        knee,
        buildLimbGeometry(isMuscle ? scaleCoreSlices(shinSlices, 0.88, 0.88, true) : shinSlices, segsLimb, planar),
        coreMat,
        { role: coreRole, jointId: kneeId }
      );
      if (isMuscle) {
        addShinAnatomy(knee, mats, { knR, sLen, body, chibi, relief: bodyRelief }, side, dynamicMuscles);
      }
    }

    const foot = new THREE.Group();
    foot.position.set(0, -sLen, 0);
    knee.add(foot);
    joints[footId] = foot;

    if (!isHuman) {
      addPart(foot, createJointSphere(0.030 * ls, planar), jointMat, {
        role: jointRole,
        jointId: footId
      });
    }
    const builtFoot = buildSculptedFoot(mats, side, prop.footLen, prop.footH, ls, planar, footId, chibi, false);
    foot.add(builtFoot.group);
    footRigs[side] = builtFoot.rig;
  }

  buildLeg("l");
  buildLeg("r");

  let deformer = null;
  if (isHuman) {
    const spineY = pelvisBaseY + pH * 0.34;
    const chestY = spineY + waistH * 0.94;
    const headY = chestY + chestH * 1.02;
    const shoulderY = chestY + chestH * 0.82;
    const elbowY = shoulderY - prop.armUpper;
    const handY = elbowY - prop.armLower;
    const hipY = pelvisBaseY - prop.hipDrop;
    const kneeY = hipY - prop.thighLen;
    const footY = kneeY - prop.shinLen;

    deformer = buildSeamlessHumanRig(root, joints, mats, {
      pelvisY: pelvisBaseY, spineY, chestY, headY,
      shoulderX: shHalf, shoulderY, shoulderZ: -0.002, elbowY, handY,
      hipX: prop.hipX * body.hipMul, hipY, kneeY, footY,
      pW, pD, pH, wW, wD, cW, cD, chestH, shHalf,
      neckH: prop.neckH, neckR,
      shR: 0.052 * ls, uR: 0.044 * ls, uLen: prop.armUpper, elR: 0.035 * ls, lLen: prop.armLower,
      hipR: 0.056 * ls * (0.96 + 0.06 * body.hipMul),
      tR: 0.068 * ls * (0.95 + 0.08 * body.hipMul),
      tLen: prop.thighLen, knR: 0.045 * ls, sLen: prop.shinLen,
      body, chibi, relief: bodyRelief
    });
  } else if (isMuscle && dynamicMuscles && dynamicMuscles.length > 0) {
    deformer = createDynamicMuscleRig(root, joints, dynamicMuscles);
  }

  return { root, joints, handRigs, footRigs, pelvisBaseY, proportion: prop, deformer };
}

export function buildStandaloneSculptedHead(mats, bodyTypeId = "neutral", planar = true) {
  const g = new THREE.Group();
  const body = BODY_TYPE_MAP[bodyTypeId] || BODY_TYPE_MAP.neutral;
  const prop = resolveProportion(8.0);

  addPart(g, new THREE.CylinderGeometry(0.22, 0.30, 0.20, planar ? 10 : 24), mats.joint, {
    pos: [0, 0.10, -0.02],
    role: "joint"
  });
  addPart(g, new THREE.CylinderGeometry(0.145, 0.18, 0.32, planar ? 10 : 20), mats.body, {
    pos: [0, 0.34, -0.01]
  });

  const head = buildSculptedHeadGroup(mats, null, prop, body, planar);
  head.scale.setScalar(2.75);
  head.position.set(0, 0.44, 0.02);
  g.add(head);
  return g;
}

/**
 * Standalone close-up sculpted anatomical hand model (upright, palm facing +Z).
 * Returns { root, handRig }.
 */
export function buildStandaloneSculptedHand(mats, bodyTypeId = "neutral", planar = false, side = "r", presetId = "relax") {
  const root = new THREE.Group();
  const body = BODY_TYPE_MAP[bodyTypeId] || BODY_TYPE_MAP.neutral;
  const prop = resolveProportion(7.5);
  const ls = prop.limbScale * body.limbMul;
  const sign = side === "l" ? 1 : -1;
  const scale = 4.6;

  // Compact wrist/forearm pedestal base resting on y = 0
  addPart(root, new THREE.CylinderGeometry(0.18, 0.24, 0.10, planar ? 10 : 24), mats.joint, {
    pos: [0, 0.05, 0],
    role: "joint"
  });

  const forearmSlices = [
    { y: 0.09, rx: 0.125 * ls, rz: 0.105 * ls, pow: planar ? 2.4 : 2.1 },
    { y: 0.24, rx: 0.118 * ls, rz: 0.092 * ls, pow: planar ? 2.4 : 2.15 },
    { y: 0.37, rx: 0.106 * ls, rz: 0.076 * ls, pow: planar ? 2.4 : 2.2 }
  ];
  addPart(root, buildLoftedGeometry(forearmSlices, planar ? 8 : 18, planar), mats.body);

  addPart(root, createJointSphere(0.092 * ls, planar), mats.joint, {
    pos: [0, 0.38, 0],
    scale: [1.08, 0.78, 0.82],
    role: "joint"
  });

  // Orient hand upright (+Y fingers, +Z palm, thumb on viewer right for right hand / left for left hand)
  const handWrap = new THREE.Group();
  handWrap.position.set(0, 0.39, 0);
  handWrap.rotation.order = "YXZ";
  handWrap.rotation.set(0, -sign * Math.PI * 0.5, Math.PI);
  handWrap.scale.setScalar(scale);
  root.add(handWrap);

  const built = buildSculptedHand(mats, side, prop.handLen, ls, planar, null, 0, true);
  handWrap.add(built.group);
  applyHandPoseToRig(built.rig, presetId);

  return { root, handRig: built.rig };
}

/**
 * Standalone close-up sculpted anatomical foot model with lower shin stub & ankle pivot.
 * Returns { root, footRig, ankleGroup, alignGround }.
 */
export function buildStandaloneSculptedFoot(mats, bodyTypeId = "neutral", planar = false, side = "r", presetId = "flat") {
  const root = new THREE.Group();
  const body = BODY_TYPE_MAP[bodyTypeId] || BODY_TYPE_MAP.neutral;
  const prop = resolveProportion(7.5);
  const ls = prop.limbScale * body.limbMul;
  const scale = 3.45;

  const holder = new THREE.Group();
  holder.position.set(0, prop.footH * scale, -prop.footLen * 0.22 * scale);
  root.add(holder);

  // Short lower-shin cylinder above ankle tapering smoothly into the ankle dome
  const shinH = 0.28;
  const ankRx = 0.033 * ls * scale;
  const ankRz = 0.037 * ls * scale;
  const shinSlices = [
    { y: -0.032, rx: ankRx * 0.72, rz: ankRz * 0.72, pow: 2.0 },
    { y: 0.005, rx: ankRx * 0.98, rz: ankRz * 0.98, pow: planar ? 2.2 : 2.05 },
    { y: shinH * 0.48, rx: 0.037 * ls * scale, rz: 0.041 * ls * scale, cz: -0.003 * scale, pow: planar ? 2.3 : 2.1 },
    { y: shinH, rx: 0.043 * ls * scale, rz: 0.046 * ls * scale, cz: -0.006 * scale, pow: planar ? 2.3 : 2.1 }
  ];
  addPart(holder, buildLoftedGeometry(shinSlices, planar ? 10 : 20, planar), mats.body);

  // Subtle recessed top collar ring slightly above loft top to avoid z-fighting
  addPart(holder, new THREE.CylinderGeometry(0.036 * ls * scale, 0.040 * ls * scale, 0.012, planar ? 10 : 20), mats.joint, {
    pos: [0, shinH + 0.008, -0.006 * scale],
    role: "joint"
  });

  const ankleGroup = new THREE.Group();
  ankleGroup.rotation.order = "XYZ";
  holder.add(ankleGroup);

  // Continuous body-toned ankle bridge dome matching shin & dorsal foot width (no exposed dark band)
  addPart(ankleGroup, createJointSphere(ankRx * 1.02, planar), mats.body, {
    pos: [0, -0.006, 0.004],
    scale: [1.0, 1.04, ankRz / ankRx]
  });

  const footScaleWrap = new THREE.Group();
  footScaleWrap.scale.setScalar(scale);
  ankleGroup.add(footScaleWrap);

  const built = buildSculptedFoot(mats, side, prop.footLen, prop.footH, ls, planar, null, 0, true);
  footScaleWrap.add(built.group);

  const applyPreset = (id) => {
    const preset = resolveFootPreset(id);
    const sign = side === "l" ? 1 : -1;
    ankleGroup.rotation.set(
      (preset.ankleRx || 0) * DEG2RAD,
      0,
      sign * (preset.ankleRz || 0) * DEG2RAD
    );
    applyFootPoseToRig(built.rig, preset.id);
    // Keep lowest point of the foot resting flush on ground y = 0
    holder.position.y = prop.footH * scale;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ankleGroup);
    if (!box.isEmpty()) {
      holder.position.y -= box.min.y;
    }
  };

  applyPreset(presetId);

  return { root, footRig: built.rig, ankleGroup, applyPreset };
}
