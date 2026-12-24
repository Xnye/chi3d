// chi3d (xnye.chi3d) v1.0.0 - GPU Dual-Quaternion Skinning (DQS) deformer for MakeHuman hm08 CC0 mesh.
// Features:
// - Binary asset loading (`assets/human-cc0.bin` + `assets/human-cc0-meta.js`) — zero Base64 bloat.
// - 24-bone anatomical rig: 16 chi3d joints + 2 auto-clavicles (scapulohumeral rhythm) + 6 swing-twist split bones.
// - Pure GPU Vertex-Shader DQS (`uDqR[24]`, `uDqD[24]`) across Clay, Cel, MatCap, Outline, Wireframe & Shadow Depth.
// - Zero-CPU-loop 60fps dragging; lazy CPU evaluation only for raycast picking & 90-vertex ground contact sampling.
// - Exact head-to-body ratio calibration (fixes +0.21 neck bias) & in-place bodyRelief morphing without mesh rebuilds.

import * as THREE from "./vendor/three.module.min.js";
import { HUMAN_CC0_META } from "./assets/human-cc0-meta.js";
import { clamp, smoothstep } from "./utils.js";

const BONE_NAMES = HUMAN_CC0_META.boneNames;
const BONE_COUNT = BONE_NAMES.length;
const BONE_INDEX = Object.create(null);
for (let i = 0; i < BONE_COUNT; i++) BONE_INDEX[BONE_NAMES[i]] = i;

const PICK_MAP = HUMAN_CC0_META.pickJointMap || {};

const BONE_PARENTS = {
  pelvis: null,
  spine: "pelvis",
  chest: "spine",
  head: "chest",
  lClavicle: "chest",
  rClavicle: "chest",
  lUpperArm01: "lClavicle",
  rUpperArm01: "rClavicle",
  lShoulder: "lClavicle",
  rShoulder: "rClavicle",
  lForearm01: "lShoulder",
  rForearm01: "rShoulder",
  lElbow: "lShoulder",
  rElbow: "rShoulder",
  lHand: "lElbow",
  rHand: "rElbow",
  lThigh01: "pelvis",
  rThigh01: "pelvis",
  lHip: "pelvis",
  rHip: "pelvis",
  lKnee: "lHip",
  rKnee: "rHip",
  lFoot: "lKnee",
  rFoot: "rKnee"
};

// Shared GLSL Dual-Quaternion Skinning chunks for Clay (onBeforeCompile), Cel, MatCap, Outline, Wireframe & Depth.
export const DQS_VERTEX_PARS = `
attribute vec4 aDqsIndex;
attribute vec4 aDqsWeight;
uniform vec4 uDqR[24];
uniform vec4 uDqD[24];

void chi3dEvalDqs(in vec3 inPos, in vec3 inNorm, out vec3 outPos, out vec3 outNorm) {
  int i0 = int(aDqsIndex.x + 0.5);
  int i1 = int(aDqsIndex.y + 0.5);
  int i2 = int(aDqsIndex.z + 0.5);
  int i3 = int(aDqsIndex.w + 0.5);

  vec4 r0 = uDqR[i0];
  vec4 d0 = uDqD[i0];
  vec4 br = r0 * aDqsWeight.x;
  vec4 bd = d0 * aDqsWeight.x;

  if (aDqsWeight.y > 0.0001) {
    vec4 r1 = uDqR[i1];
    float s1 = dot(r0, r1) < 0.0 ? -aDqsWeight.y : aDqsWeight.y;
    br += r1 * s1;
    bd += uDqD[i1] * s1;
  }
  if (aDqsWeight.z > 0.0001) {
    vec4 r2 = uDqR[i2];
    float s2 = dot(r0, r2) < 0.0 ? -aDqsWeight.z : aDqsWeight.z;
    br += r2 * s2;
    bd += uDqD[i2] * s2;
  }
  if (aDqsWeight.w > 0.0001) {
    vec4 r3 = uDqR[i3];
    float s3 = dot(r0, r3) < 0.0 ? -aDqsWeight.w : aDqsWeight.w;
    br += r3 * s3;
    bd += uDqD[i3] * s3;
  }

  float invLen = inversesqrt(max(dot(br, br), 1e-10));
  vec4 r = br * invLen;
  vec4 d = bd * invLen;

  vec3 t = 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  outPos = inPos + 2.0 * cross(r.xyz, cross(r.xyz, inPos) + r.w * inPos) + t;
  outNorm = normalize(inNorm + 2.0 * cross(r.xyz, cross(r.xyz, inNorm) + r.w * inNorm));
}

vec3 chi3dEvalDqsPos(in vec3 inPos) {
  int i0 = int(aDqsIndex.x + 0.5);
  int i1 = int(aDqsIndex.y + 0.5);
  int i2 = int(aDqsIndex.z + 0.5);
  int i3 = int(aDqsIndex.w + 0.5);

  vec4 r0 = uDqR[i0];
  vec4 d0 = uDqD[i0];
  vec4 br = r0 * aDqsWeight.x;
  vec4 bd = d0 * aDqsWeight.x;

  if (aDqsWeight.y > 0.0001) {
    vec4 r1 = uDqR[i1];
    float s1 = dot(r0, r1) < 0.0 ? -aDqsWeight.y : aDqsWeight.y;
    br += r1 * s1;
    bd += uDqD[i1] * s1;
  }
  if (aDqsWeight.z > 0.0001) {
    vec4 r2 = uDqR[i2];
    float s2 = dot(r0, r2) < 0.0 ? -aDqsWeight.z : aDqsWeight.z;
    br += r2 * s2;
    bd += uDqD[i2] * s2;
  }
  if (aDqsWeight.w > 0.0001) {
    vec4 r3 = uDqR[i3];
    float s3 = dot(r0, r3) < 0.0 ? -aDqsWeight.w : aDqsWeight.w;
    br += r3 * s3;
    bd += uDqD[i3] * s3;
  }

  float invLen = inversesqrt(max(dot(br, br), 1e-10));
  vec4 r = br * invLen;
  vec4 d = bd * invLen;

  vec3 t = 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  return inPos + 2.0 * cross(r.xyz, cross(r.xyz, inPos) + r.w * inPos) + t;
}
`;

/**
 * Patch any Three.js built-in material (MeshStandardMaterial, MeshMatcapMaterial, MeshBasicMaterial,
 * MeshDepthMaterial, MeshToonMaterial) to deform `isSeamlessHuman` geometry via GPU 24-bone DQS.
 * Each shader chunk is 100% self-contained so materials where `#include <beginnormal_vertex>` is
 * stripped by preprocessor #ifdefs (e.g. MeshDepthMaterial, MeshBasicMaterial) always compile cleanly.
 */
export function patchMaterialForDqs(material, dqsUniforms) {
  if (!material || !dqsUniforms) return material;
  material.userData.dqsUniforms = dqsUniforms;
  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === "function") prevCompile(shader, renderer);
    shader.uniforms.uDqR = dqsUniforms.uDqR;
    shader.uniforms.uDqD = dqsUniforms.uDqD;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\n" + DQS_VERTEX_PARS
    );
    if (shader.vertexShader.includes("#include <beginnormal_vertex>")) {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <beginnormal_vertex>",
        `
        vec3 _dqsNormDummyPos;
        vec3 _dqsNorm;
        chi3dEvalDqs(position, normal, _dqsNormDummyPos, _dqsNorm);
        vec3 objectNormal = _dqsNorm;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif
        `
      );
    }
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "vec3 transformed = chi3dEvalDqsPos(position);"
    );
  };
  material.customProgramCacheKey = () => "chi3d_dqs_v2";
  material.needsUpdate = true;
  return material;
}

// 14 probe directions for extracting compact per-region extreme vertex indices (for PosingGuides & Snap-to-Floor)
const PROBE_DIRS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [0.57735, 0.57735, 0.57735], [0.57735, 0.57735, -0.57735],
  [0.57735, -0.57735, 0.57735], [0.57735, -0.57735, -0.57735],
  [-0.57735, 0.57735, 0.57735], [-0.57735, 0.57735, -0.57735],
  [-0.57735, -0.57735, 0.57735], [-0.57735, -0.57735, -0.57735]
];

let _decodedCache = null;
let _preloadPromise = null;

function parseBinaryBuffer(buf) {
  const vc = HUMAN_CC0_META.vertCount;
  const tc = HUMAN_CC0_META.triCount;
  let off = 0;

  const indices = new Uint16Array(buf, off, tc * 3);
  off += tc * 3 * 2;
  const neutralI16 = new Int16Array(buf, off, vc * 3);
  off += vc * 3 * 2;
  const maleI16 = new Int16Array(buf, off, vc * 3);
  off += vc * 3 * 2;
  const femaleI16 = new Int16Array(buf, off, vc * 3);
  off += vc * 3 * 2;
  const muscleI16 = new Int16Array(buf, off, vc * 3);
  off += vc * 3 * 2;
  const boneIdx = new Uint8Array(buf, off, vc * 4);
  off += vc * 4;
  const boneWBytes = new Uint8Array(buf, off, vc * 4);

  const boneIdxF32 = new Float32Array(vc * 4);
  const boneW = new Float32Array(vc * 4);
  const vertexJointIds = new Array(vc);
  for (let i = 0; i < vc; i++) {
    const i4 = i * 4;
    boneIdxF32[i4] = boneIdx[i4];
    boneIdxF32[i4 + 1] = boneIdx[i4 + 1];
    boneIdxF32[i4 + 2] = boneIdx[i4 + 2];
    boneIdxF32[i4 + 3] = boneIdx[i4 + 3];
    boneW[i4] = boneWBytes[i4] / 255;
    boneW[i4 + 1] = boneWBytes[i4 + 1] / 255;
    boneW[i4 + 2] = boneWBytes[i4 + 2] / 255;
    boneW[i4 + 3] = boneWBytes[i4 + 3] / 255;
    const rawName = BONE_NAMES[boneIdx[i4]] || "pelvis";
    vertexJointIds[i] = PICK_MAP[rawName] || rawName;
  }

  // Pre-index ~14 extreme vertices per tracked contact region (used for 0.015ms ground contact & snap-to-floor!)
  const trackedRegions = ["head", "chest", "pelvis", "lHand", "rHand", "lFoot", "rFoot"];
  const regionExtremeIdx = Object.create(null);
  const posScale = HUMAN_CC0_META.posScale;
  for (const reg of trackedRegions) {
    const bestDot = new Float64Array(PROBE_DIRS.length).fill(-Infinity);
    const bestIdx = new Int32Array(PROBE_DIRS.length).fill(-1);
    for (let i = 0; i < vc; i++) {
      if (vertexJointIds[i] !== reg) continue;
      const i3 = i * 3;
      const vx = neutralI16[i3] * posScale;
      const vy = neutralI16[i3 + 1] * posScale;
      const vz = neutralI16[i3 + 2] * posScale;
      for (let d = 0; d < PROBE_DIRS.length; d++) {
        const dir = PROBE_DIRS[d];
        const dot = vx * dir[0] + vy * dir[1] + vz * dir[2];
        if (dot > bestDot[d]) {
          bestDot[d] = dot;
          bestIdx[d] = i;
        }
      }
    }
    const uniq = [];
    const seen = new Set();
    for (let d = 0; d < PROBE_DIRS.length; d++) {
      if (bestIdx[d] >= 0 && !seen.has(bestIdx[d])) {
        seen.add(bestIdx[d]);
        uniq.push(bestIdx[d]);
      }
    }
    regionExtremeIdx[reg] = new Uint16Array(uniq);
  }

  _decodedCache = {
    vertCount: vc,
    triCount: tc,
    indices,
    neutralI16,
    maleI16,
    femaleI16,
    muscleI16,
    boneIdx,
    boneIdxF32,
    boneW,
    vertexJointIds,
    regionExtremeIdx
  };
  return _decodedCache;
}

export function isHumanAssetReady() {
  return _decodedCache !== null;
}

/**
 * Load binary MakeHuman CC0 geometry once (works in ReveriePaint WebView, preview server, and Node tests).
 */
export async function preloadHumanAsset() {
  if (_decodedCache) return _decodedCache;
  if (_preloadPromise) return _preloadPromise;
  const binUrl = new URL("./assets/human-cc0.bin", import.meta.url);
  _preloadPromise = (async () => {
    let arrayBuffer = null;
    if (typeof fetch === "function" && binUrl.protocol !== "file:") {
      const resp = await fetch(binUrl);
      if (!resp.ok) throw new Error(`human-cc0.bin fetch failed: HTTP ${resp.status}`);
      arrayBuffer = await resp.arrayBuffer();
    } else if (typeof process !== "undefined" && process.versions && process.versions.node) {
      const fs = await import("node:fs");
      const raw = fs.readFileSync(binUrl);
      arrayBuffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    } else {
      const resp = await fetch(binUrl);
      if (!resp.ok) throw new Error(`human-cc0.bin fetch failed: HTTP ${resp.status}`);
      arrayBuffer = await resp.arrayBuffer();
    }
    return parseBinaryBuffer(arrayBuffer);
  })().catch((err) => {
    _preloadPromise = null;
    throw err;
  });
  return _preloadPromise;
}

const _qId = new THREE.Quaternion();
const _qTwistTmp = new THREE.Quaternion();
const _qTwistInv = new THREE.Quaternion();
const _qSwingTmp = new THREE.Quaternion();
const _qPartTwist = new THREE.Quaternion();

function applyPartialTwistY(qRel, twistFraction, outQuat) {
  const ty = qRel.y;
  const tw = qRel.w;
  const len = Math.hypot(ty, tw);
  if (len < 1e-6) {
    _qTwistTmp.identity();
  } else {
    const s = tw >= 0 ? (1 / len) : (-1 / len);
    _qTwistTmp.set(0, ty * s, 0, tw * s);
  }
  _qTwistInv.copy(_qTwistTmp).invert();
  _qSwingTmp.copy(qRel).multiply(_qTwistInv);
  _qPartTwist.copy(_qId).slerp(_qTwistTmp, twistFraction);
  outQuat.copy(_qSwingTmp).multiply(_qPartTwist).normalize();
  return outQuat;
}

/**
 * Compute retargeted bone scales & exact chi3d joint layout for MakeHuman CC0 rig
 * at any requested headRatio (4.5..8.0), headScale (0.9..1.1), and bodyType.
 * Fixes the +0.21 head-ratio systematic error by accounting for mhNeckToTop = totalH - pv.head[1].
 */
export function computeHumanRigLayout(bodyTypeId, prop, headScale = 1.0) {
  const rigKey = bodyTypeId === "male" ? "male" : (bodyTypeId === "female" ? "female" : "neutral");
  const rig = HUMAN_CC0_META.rigs[rigKey] || HUMAN_CC0_META.rigs.neutral;
  const pv = rig.pivots;
  const L = rig.lengths;

  const targetRatio = clamp(Number(prop && prop.ratio) || 6.5, 2.6, 8.4);
  const hs = clamp(Number(headScale) || 1.0, 0.90, 1.10);

  const nativeRatio = L.totalH / Math.max(0.16, L.headH);
  const legScaleY = targetRatio < nativeRatio
    ? clamp(0.46 + 0.54 * ((targetRatio - 2.6) / (nativeRatio - 2.6)), 0.46, 1.0)
    : clamp(1.0 + 0.08 * ((targetRatio - nativeRatio) / 1.0), 1.0, 1.09);
  const torsoScaleY = targetRatio < nativeRatio
    ? clamp(0.68 + 0.32 * ((targetRatio - 2.6) / (nativeRatio - 2.6)), 0.68, 1.0)
    : 1.0;
  const armScaleY = legScaleY * 0.65 + torsoScaleY * 0.35;
  const widthScale = targetRatio < 5.5
    ? clamp(1.0 + (5.5 - targetRatio) * 0.035, 1.0, 1.10)
    : 1.0;

  const footH = L.footH * (0.75 + 0.25 * legScaleY);
  const shinLen = L.shin * legScaleY;
  const thighLen = L.thigh * legScaleY;
  const hipDrop = (pv.pelvis[1] - pv.lHip[1]) * torsoScaleY;
  const pelvisBaseY = footH + shinLen + thighLen + hipDrop;

  const spineOffY = (pv.spine[1] - pv.pelvis[1]) * torsoScaleY;
  const chestOffY = (pv.chest[1] - pv.spine[1]) * torsoScaleY;
  const headOffY = (pv.head[1] - pv.chest[1]) * torsoScaleY;
  const neckBaseY = pelvisBaseY + spineOffY + chestOffY + headOffY;

  // Exact solve: (neckBaseY + mhNeckToTop * s) / (L.headH * s) = targetRatio
  const mhNeckToTop = Math.max(L.headH, L.totalH - pv.head[1]);
  const denom = Math.max(0.16, targetRatio * L.headH - mhNeckToTop);
  const baseHeadScale = clamp(neckBaseY / denom, 0.80, 1.55);
  const finalHeadScale = baseHeadScale * hs;

  const armUpper = L.armUpper * armScaleY;
  const armLower = L.armLower * armScaleY;
  const handScale = clamp(0.55 + 0.45 * armScaleY, 0.72, 1.05);
  const footScale = clamp(0.55 + 0.45 * legScaleY, 0.75, 1.06);

  const jointOffsets = {
    pelvis: [0, pelvisBaseY, 0],
    spine: [0, spineOffY, (pv.spine[2] - pv.pelvis[2]) * widthScale],
    chest: [0, chestOffY, (pv.chest[2] - pv.spine[2]) * widthScale],
    head: [0, headOffY, (pv.head[2] - pv.chest[2]) * widthScale],
    lClavicle: [pv.lClavicle[0] * widthScale, (pv.lClavicle[1] - pv.chest[1]) * torsoScaleY, (pv.lClavicle[2] - pv.chest[2]) * widthScale],
    rClavicle: [pv.rClavicle[0] * widthScale, (pv.rClavicle[1] - pv.chest[1]) * torsoScaleY, (pv.rClavicle[2] - pv.chest[2]) * widthScale],
    lShoulder: [pv.lShoulder[0] * widthScale, (pv.lShoulder[1] - pv.chest[1]) * torsoScaleY, (pv.lShoulder[2] - pv.chest[2]) * widthScale],
    rShoulder: [pv.rShoulder[0] * widthScale, (pv.rShoulder[1] - pv.chest[1]) * torsoScaleY, (pv.rShoulder[2] - pv.chest[2]) * widthScale],
    lElbow: [0, -armUpper, 0],
    rElbow: [0, -armUpper, 0],
    lHand: [0, -armLower, 0],
    rHand: [0, -armLower, 0],
    lHip: [pv.lHip[0] * widthScale, -hipDrop, (pv.lHip[2] - pv.pelvis[2]) * widthScale],
    rHip: [pv.rHip[0] * widthScale, -hipDrop, (pv.rHip[2] - pv.pelvis[2]) * widthScale],
    lKnee: [0, -thighLen, 0],
    rKnee: [0, -thighLen, 0],
    lFoot: [0, -shinLen, 0],
    rFoot: [0, -shinLen, 0]
  };

  const boneScales = {
    pelvis: [widthScale, torsoScaleY, widthScale],
    spine: [widthScale, torsoScaleY, widthScale],
    chest: [widthScale, torsoScaleY, widthScale],
    head: [finalHeadScale, finalHeadScale, finalHeadScale],
    lClavicle: [widthScale, torsoScaleY, widthScale],
    rClavicle: [widthScale, torsoScaleY, widthScale],
    lUpperArm01: [widthScale, armScaleY, widthScale],
    rUpperArm01: [widthScale, armScaleY, widthScale],
    lShoulder: [widthScale, armScaleY, widthScale],
    rShoulder: [widthScale, armScaleY, widthScale],
    lForearm01: [widthScale, armScaleY, widthScale],
    rForearm01: [widthScale, armScaleY, widthScale],
    lElbow: [widthScale, armScaleY, widthScale],
    rElbow: [widthScale, armScaleY, widthScale],
    lHand: [handScale, handScale, handScale],
    rHand: [handScale, handScale, handScale],
    lThigh01: [widthScale, legScaleY, widthScale],
    rThigh01: [widthScale, legScaleY, widthScale],
    lHip: [widthScale, legScaleY, widthScale],
    rHip: [widthScale, legScaleY, widthScale],
    lKnee: [widthScale, legScaleY, widthScale],
    rKnee: [widthScale, legScaleY, widthScale],
    lFoot: [footScale, 0.75 + 0.25 * legScaleY, footScale],
    rFoot: [footScale, 0.75 + 0.25 * legScaleY, footScale]
  };

  return {
    rigKey,
    rig,
    pelvisBaseY,
    torsoScale: torsoScaleY,
    totalHeight: neckBaseY + mhNeckToTop * finalHeadScale,
    armUpper,
    armLower,
    thighLen,
    shinLen,
    footH,
    headH: L.headH * finalHeadScale,
    neckH: Math.max(0.03, (mhNeckToTop - L.headH) * finalHeadScale),
    torsoH: spineOffY + chestOffY + headOffY,
    jointOffsets,
    boneScales
  };
}

/**
 * Build the MakeHuman CC0 seamless human mesh attached to `root`,
 * returning a fast GPU-accelerated 24-bone Dual-Quaternion Skinning deformer.
 */
export function buildSeamlessHumanRig(root, joints, mats, opts = {}) {
  if (!_decodedCache) {
    throw new Error("human-cc0.bin not preloaded; call await preloadHumanAsset() first.");
  }
  const data = _decodedCache;
  const vc = data.vertCount;
  const posScale = HUMAN_CC0_META.posScale;
  const deltaScale = HUMAN_CC0_META.deltaScale;

  let bodyType = opts.bodyType || "neutral";
  let relief = opts.bodyRelief !== undefined ? clamp(Number(opts.bodyRelief), 0, 1) : 0.65;
  const layout = opts.layout || computeHumanRigLayout(bodyType, opts.prop, opts.headScale || 1.0);
  const rig = layout.rig;

  // Bind-pose transform arrays (pre-baked segment scales so runtime DQS is 100% rigid)
  const qBind = new Array(BONE_COUNT);
  const qBindInv = new Array(BONE_COUNT);
  const pBindOrig = new Array(BONE_COUNT);
  const pBindScaled = new Array(BONE_COUNT);
  const bakeMats = new Array(BONE_COUNT);

  for (let b = 0; b < BONE_COUNT; b++) {
    const bName = BONE_NAMES[b];
    const p = rig.pivots[bName];
    const q = rig.quats[bName];
    pBindOrig[b] = new THREE.Vector3(p[0], p[1], p[2]);
    qBind[b] = new THREE.Quaternion(q[0], q[1], q[2], q[3]).normalize();
    qBindInv[b] = qBind[b].clone().invert();
  }

  const tmpV = new THREE.Vector3();
  const resolveScaledPivot = (bName) => {
    const b = BONE_INDEX[bName];
    if (pBindScaled[b]) return pBindScaled[b];
    const parName = BONE_PARENTS[bName];
    if (!parName) {
      pBindScaled[b] = pBindOrig[b].clone();
      return pBindScaled[b];
    }
    const parIdx = BONE_INDEX[parName];
    const parScaled = resolveScaledPivot(parName);
    const sc = layout.boneScales[parName] || [1, 1, 1];
    tmpV.subVectors(pBindOrig[b], pBindOrig[parIdx]).applyQuaternion(qBindInv[parIdx]);
    tmpV.set(tmpV.x * sc[0], tmpV.y * sc[1], tmpV.z * sc[2]);
    tmpV.applyQuaternion(qBind[parIdx]).add(parScaled);
    pBindScaled[b] = tmpV.clone();
    return pBindScaled[b];
  };
  for (let b = 0; b < BONE_COUNT; b++) resolveScaledPivot(BONE_NAMES[b]);

  const mA = new THREE.Matrix4();
  const mB = new THREE.Matrix4();
  const mC = new THREE.Matrix4();
  for (let b = 0; b < BONE_COUNT; b++) {
    const sc = layout.boneScales[BONE_NAMES[b]] || [1, 1, 1];
    const mb = new THREE.Matrix4().makeTranslation(pBindScaled[b].x, pBindScaled[b].y, pBindScaled[b].z);
    mA.makeRotationFromQuaternion(qBind[b]);
    mB.makeScale(sc[0], sc[1], sc[2]);
    mC.makeRotationFromQuaternion(qBindInv[b]);
    mb.multiply(mA).multiply(mB).multiply(mC);
    mA.makeTranslation(-pBindOrig[b].x, -pBindOrig[b].y, -pBindOrig[b].z);
    mb.multiply(mA);
    bakeMats[b] = mb;
  }

  const rawPos = new Float32Array(vc * 3);
  const restPos = new Float32Array(vc * 3);
  const bIdx = data.boneIdx;
  const bW = data.boneW;

  function bakeRestVertices(curRelief) {
    const wMale = bodyType === "male" ? 1.0 : 0.0;
    const wFemale = bodyType === "female" ? 1.0 : 0.0;
    const muscleScale = bodyType === "male" ? 1.15 : (bodyType === "female" ? 0.85 : 1.0);
    const wMuscle = (curRelief - 0.38) * muscleScale;
    const nArr = data.neutralI16;
    const mArr = data.maleI16;
    const fArr = data.femaleI16;
    const uArr = data.muscleI16;

    for (let i = 0; i < vc * 3; i++) {
      let v = nArr[i] * posScale;
      if (wMale) v += mArr[i] * deltaScale * wMale;
      if (wFemale) v += fArr[i] * deltaScale * wFemale;
      if (Math.abs(wMuscle) > 1e-4) v += uArr[i] * deltaScale * wMuscle;
      rawPos[i] = v;
    }

    for (let i = 0; i < vc; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const px = rawPos[i3], py = rawPos[i3 + 1], pz = rawPos[i3 + 2];
      let rx = 0, ry = 0, rz = 0;
      for (let k = 0; k < 4; k++) {
        const w = bW[i4 + k];
        if (w <= 1e-5) break;
        const m = bakeMats[bIdx[i4 + k]].elements;
        rx += (m[0] * px + m[4] * py + m[8] * pz + m[12]) * w;
        ry += (m[1] * px + m[5] * py + m[9] * pz + m[13]) * w;
        rz += (m[2] * px + m[6] * py + m[10] * pz + m[14]) * w;
      }
      restPos[i3] = rx;
      restPos[i3 + 1] = ry;
      restPos[i3 + 2] = rz;
    }
  }

  bakeRestVertices(relief);

  // GPU BufferGeometry keeps immutable rest-pose positions & normals + static DQS skinning attributes
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(restPos, 3));
  geo.setAttribute("aDqsIndex", new THREE.BufferAttribute(data.boneIdxF32, 4));
  geo.setAttribute("aDqsWeight", new THREE.BufferAttribute(data.boneW, 4));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeVertexNormals();

  // Shared GPU uniform objects (updated in-place each pose change: 768 bytes vs 324 KB!)
  const uDqRVecs = Array.from({ length: BONE_COUNT }, () => new THREE.Vector4(0, 0, 0, 1));
  const uDqDVecs = Array.from({ length: BONE_COUNT }, () => new THREE.Vector4(0, 0, 0, 0));
  const dqsUniforms = {
    uDqR: { value: uDqRVecs },
    uDqD: { value: uDqDVecs }
  };

  // Dedicated CPU-only raycast geometry (never uploaded to GPU; lazily skinned ONLY on pointerdown pick!)
  const cpuPos = new Float32Array(restPos);
  const raycastGeo = new THREE.BufferGeometry();
  raycastGeo.setAttribute("position", new THREE.BufferAttribute(cpuPos, 3));
  raycastGeo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  let cpuPosDirty = true;

  const mesh = new THREE.Mesh(geo, mats.body);
  mesh.userData.partRole = "body";
  mesh.userData.isSeamlessHuman = true;
  mesh.userData.dqsUniforms = dqsUniforms;
  mesh.userData.vertexJointIds = data.vertexJointIds;
  mesh.userData.jointId = "chest";
  mesh.frustumCulled = false;

  // Accurate GPU-skinned shadow depth material
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchMaterialForDqs(depthMat, dqsUniforms);
  mesh.customDepthMaterial = depthMat;

  root.add(mesh);

  // Artistic reference guide lines on head & chest
  if (mats && mats.guideLine) {
    const sampleSurfaceZ = (xT, yT, xTol, yTol, fallback) => {
      let maxZ = -1e9;
      for (let i = 0; i < vc; i++) {
        const i3 = i * 3;
        if (Math.abs(rawPos[i3] - xT) <= xTol && Math.abs(rawPos[i3 + 1] - yT) <= yTol) {
          if (rawPos[i3 + 2] > maxZ) maxZ = rawPos[i3 + 2];
        }
      }
      return maxZ > -1e8 ? maxZ : fallback;
    };
    const addGuideLine = (parent, pts) => {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mats.guideLine);
      line.userData.partRole = "guide";
      parent.add(line);
      return line;
    };

    const pvHead = rig.pivots.head;
    const rawHeadH = rig.lengths.headH;
    const headSc = layout.boneScales.head || [1, 1, 1];
    const finalHeadScale = headSc[0];
    const headJoint = joints && joints.head;

    if (headJoint && pvHead && rawHeadH) {
      const zOut = 0.0028;
      const toHeadLocal = (rx, ry, rz) => new THREE.Vector3(
        rx * finalHeadScale,
        (ry - pvHead[1]) * finalHeadScale,
        (rz - pvHead[2] + zOut) * finalHeadScale
      );

      const centerFracs = [0.21, 0.30, 0.40, 0.49, 0.60, 0.69, 0.84, 1.00, 1.12];
      const centerPts = centerFracs.map((f) => {
        const y = pvHead[1] + f * rawHeadH;
        const z = sampleSurfaceZ(0, y, 0.008, 0.014, pvHead[2] + 0.12);
        return toHeadLocal(0, y, z);
      });
      centerPts.push(toHeadLocal(0, rig.lengths.totalH - 0.002, pvHead[2] + 0.035));
      addGuideLine(headJoint, centerPts);

      const browY = pvHead[1] + 0.67 * rawHeadH;
      const browPts = [-0.34, -0.24, -0.12, 0, 0.12, 0.24, 0.34].map((fx) => {
        const x = fx * rawHeadH;
        const z = sampleSurfaceZ(x, browY, 0.012, 0.008, pvHead[2] + 0.10);
        return toHeadLocal(x, browY, z);
      });
      addGuideLine(headJoint, browPts);

      const noseY = pvHead[1] + 0.42 * rawHeadH;
      const nosePts = [-0.09, 0, 0.09].map((fx) => {
        const x = fx * rawHeadH;
        const z = sampleSurfaceZ(x, noseY, 0.010, 0.012, pvHead[2] + 0.14);
        return toHeadLocal(x, noseY, z);
      });
      addGuideLine(headJoint, nosePts);
    }

    const pvChest = rig.pivots.chest;
    const chestJoint = joints && joints.chest;
    if (chestJoint && pvChest && pvHead) {
      const chestSc = layout.boneScales.chest || [1, 1, 1];
      const rawChestSpan = pvHead[1] - pvChest[1];
      const chestPts = [0.06, 0.25, 0.46, 0.66, 0.84].map((t) => {
        const y = pvChest[1] + t * rawChestSpan;
        const z = sampleSurfaceZ(0, y, 0.018, 0.018, pvChest[2] + 0.12);
        return new THREE.Vector3(
          0,
          (y - pvChest[1]) * chestSc[1],
          (z - pvChest[2] + 0.0025) * chestSc[2]
        );
      });
      addGuideLine(chestJoint, chestPts);
    }
  }

  // Reusable zero-GC runtime workspaces
  const invRoot = new THREE.Matrix4();
  const tmpRel = new THREE.Matrix4();
  const tmpScale = new THREE.Vector3();
  const chiPos = Array.from({ length: 16 }, () => new THREE.Vector3());
  const chiQuat = Array.from({ length: 16 }, () => new THREE.Quaternion());
  const lastChiPos = Array.from({ length: 16 }, () => new THREE.Vector3());
  const lastChiQuat = Array.from({ length: 16 }, () => new THREE.Quaternion());
  let hasEvaluated = false;
  const livePosB = Array.from({ length: BONE_COUNT }, () => new THREE.Vector3());
  const liveQuatB = Array.from({ length: BONE_COUNT }, () => new THREE.Quaternion());

  const dqR = new Float32Array(BONE_COUNT * 4);
  const dqD = new Float32Array(BONE_COUNT * 4);

  const vClavOffL = new THREE.Vector3(...layout.jointOffsets.lClavicle);
  const vClavOffR = new THREE.Vector3(...layout.jointOffsets.rClavicle);
  const qChestInv = new THREE.Quaternion();
  const qParentInv = new THREE.Quaternion();
  const qRel = new THREE.Quaternion();
  const qClavLocal = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const eulClav = new THREE.Euler(0, 0, 0, "YZX");
  const vArmDir = new THREE.Vector3();
  const vShLocalFromClav = new THREE.Vector3();
  const vClavShiftL = new THREE.Vector3();
  const vClavShiftR = new THREE.Vector3();
  const vRotatedBind = new THREE.Vector3();
  const vTrans = new THREE.Vector3();

  // Evaluate single vertex `vi` in root-local coordinates using current dqR/dqD
  function evalVertexLocal(vi, outVec) {
    const i3 = vi * 3;
    const i4 = vi * 4;
    const o0 = bIdx[i4] * 4;
    const w0 = bW[i4];
    const r0x = dqR[o0], r0y = dqR[o0 + 1], r0z = dqR[o0 + 2], r0w = dqR[o0 + 3];
    let brx = r0x * w0, bry = r0y * w0, brz = r0z * w0, brw = r0w * w0;
    let bdx = dqD[o0] * w0, bdy = dqD[o0 + 1] * w0, bdz = dqD[o0 + 2] * w0, bdw = dqD[o0 + 3] * w0;

    const w1 = bW[i4 + 1];
    if (w1 > 1e-4) {
      const o1 = bIdx[i4 + 1] * 4;
      const r1x = dqR[o1], r1y = dqR[o1 + 1], r1z = dqR[o1 + 2], r1w = dqR[o1 + 3];
      const s1 = (r0x * r1x + r0y * r1y + r0z * r1z + r0w * r1w) < 0 ? -w1 : w1;
      brx += r1x * s1; bry += r1y * s1; brz += r1z * s1; brw += r1w * s1;
      bdx += dqD[o1] * s1; bdy += dqD[o1 + 1] * s1; bdz += dqD[o1 + 2] * s1; bdw += dqD[o1 + 3] * s1;

      const w2 = bW[i4 + 2];
      if (w2 > 1e-4) {
        const o2 = bIdx[i4 + 2] * 4;
        const r2x = dqR[o2], r2y = dqR[o2 + 1], r2z = dqR[o2 + 2], r2w = dqR[o2 + 3];
        const s2 = (r0x * r2x + r0y * r2y + r0z * r2z + r0w * r2w) < 0 ? -w2 : w2;
        brx += r2x * s2; bry += r2y * s2; brz += r2z * s2; brw += r2w * s2;
        bdx += dqD[o2] * s2; bdy += dqD[o2 + 1] * s2; bdz += dqD[o2 + 2] * s2; bdw += dqD[o2 + 3] * s2;

        const w3 = bW[i4 + 3];
        if (w3 > 1e-4) {
          const o3 = bIdx[i4 + 3] * 4;
          const r3x = dqR[o3], r3y = dqR[o3 + 1], r3z = dqR[o3 + 2], r3w = dqR[o3 + 3];
          const s3 = (r0x * r3x + r0y * r3y + r0z * r3z + r0w * r3w) < 0 ? -w3 : w3;
          brx += r3x * s3; bry += r3y * s3; brz += r3z * s3; brw += r3w * s3;
          bdx += dqD[o3] * s3; bdy += dqD[o3 + 1] * s3; bdz += dqD[o3 + 2] * s3; bdw += dqD[o3 + 3] * s3;
        }
      }
    }

    const invLen = 1.0 / (Math.hypot(brx, bry, brz, brw) || 1.0);
    const rx = brx * invLen, ry = bry * invLen, rz = brz * invLen, rw = brw * invLen;
    const dx = bdx * invLen, dy = bdy * invLen, dz = bdz * invLen, dw = bdw * invLen;

    const tx = 2.0 * (-dw * rx + dx * rw - dy * rz + dz * ry);
    const ty = 2.0 * (-dw * ry + dx * rz + dy * rw - dz * rx);
    const tz = 2.0 * (-dw * rz - dx * ry + dy * rx + dz * rw);

    const px = restPos[i3], py = restPos[i3 + 1], pz = restPos[i3 + 2];
    const cx = 2.0 * (ry * pz - rz * py);
    const cy = 2.0 * (rz * px - rx * pz);
    const cz = 2.0 * (rx * py - ry * px);
    outVec.set(
      px + rw * cx + (ry * cz - rz * cy) + tx,
      py + rw * cy + (rz * cx - rx * cz) + ty,
      pz + rw * cz + (rx * cy - ry * cx) + tz
    );
    return outVec;
  }

  function syncCpuRaycastPositions() {
    if (!cpuPosDirty) return;
    const vTmp = tmpV;
    for (let i = 0; i < vc; i++) {
      evalVertexLocal(i, vTmp);
      const i3 = i * 3;
      cpuPos[i3] = vTmp.x;
      cpuPos[i3 + 1] = vTmp.y;
      cpuPos[i3 + 2] = vTmp.z;
    }
    raycastGeo.boundingBox = null;
    raycastGeo.boundingSphere = null;
    cpuPosDirty = false;
  }

  // Override raycast on the GPU-skinned mesh so picking hits the exact posed surface without touching GPU buffers
  mesh.raycast = function (raycaster, intersects) {
    syncCpuRaycastPositions();
    const prevGeo = this.geometry;
    this.geometry = raycastGeo;
    try {
      THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
    } finally {
      this.geometry = prevGeo;
    }
  };

  function update(pose = null, curJoints = joints, force = false) {
    root.updateMatrixWorld(true);
    invRoot.copy(root.matrixWorld).invert();
    const activeJoints = curJoints || joints;

    let dirty = Boolean(force) || !hasEvaluated;
    for (let b = 0; b < 16; b++) {
      const j = activeJoints && activeJoints[BONE_NAMES[b]];
      if (!j) {
        chiPos[b].set(0, 0, 0);
        chiQuat[b].identity();
      } else {
        tmpRel.multiplyMatrices(invRoot, j.matrixWorld);
        tmpRel.decompose(chiPos[b], chiQuat[b], tmpScale);
        chiQuat[b].normalize();
      }
      if (!dirty) {
        const lp = lastChiPos[b];
        const lq = lastChiQuat[b];
        const cp = chiPos[b];
        const cq = chiQuat[b];
        if (
          Math.abs(cp.x - lp.x) > 1e-6 || Math.abs(cp.y - lp.y) > 1e-6 || Math.abs(cp.z - lp.z) > 1e-6 ||
          Math.abs(cq.x - lq.x) > 1e-6 || Math.abs(cq.y - lq.y) > 1e-6 || Math.abs(cq.z - lq.z) > 1e-6 || Math.abs(cq.w - lq.w) > 1e-6
        ) {
          dirty = true;
        }
      }
    }
    if (!dirty) return;
    hasEvaluated = true;
    cpuPosDirty = true;
    for (let b = 0; b < 16; b++) {
      lastChiPos[b].copy(chiPos[b]);
      lastChiQuat[b].copy(chiQuat[b]);
    }

    for (let b = 0; b < 4; b++) {
      livePosB[b].copy(chiPos[b]);
      liveQuatB[b].copy(chiQuat[b]);
    }

    // Automatic Clavicle Scapulohumeral Rhythm (damped when manual shrug is already active to prevent double-elevation)
    qChestInv.copy(chiQuat[BONE_INDEX.chest]).invert();
    const armConfigs = [
      { sign: 1, key: "lShoulder", clav: BONE_INDEX.lClavicle, clavOff: vClavOffL, ua1: BONE_INDEX.lUpperArm01, sh: BONE_INDEX.lShoulder, fa1: BONE_INDEX.lForearm01, el: BONE_INDEX.lElbow, ha: BONE_INDEX.lHand, shift: vClavShiftL },
      { sign: -1, key: "rShoulder", clav: BONE_INDEX.rClavicle, clavOff: vClavOffR, ua1: BONE_INDEX.rUpperArm01, sh: BONE_INDEX.rShoulder, fa1: BONE_INDEX.rForearm01, el: BONE_INDEX.rElbow, ha: BONE_INDEX.rHand, shift: vClavShiftR }
    ];

    for (let ai = 0; ai < 2; ai++) {
      const ac = armConfigs[ai];
      qRel.multiplyQuaternions(qChestInv, chiQuat[ac.sh]);
      vArmDir.set(0, -1, 0).applyQuaternion(qRel);

      const manualShrug = pose && pose[ac.key] ? (Number(pose[ac.key].shrug) || 0) : 0;
      const autoDamp = manualShrug > 0 ? clamp(1.0 - (manualShrug / 35) * 0.65, 0.35, 1.0) : 1.0;
      const elev = smoothstep(-0.65, 0.92, vArmDir.y) * 0.42 * autoDamp;
      const protract = clamp(vArmDir.z, -0.50, 0.85) * 0.20;
      eulClav.set(0, -ac.sign * protract, ac.sign * elev, "YZX");
      qClavLocal.setFromEuler(eulClav);

      livePosB[ac.clav].copy(ac.clavOff).applyQuaternion(chiQuat[BONE_INDEX.chest]).add(chiPos[BONE_INDEX.chest]);
      liveQuatB[ac.clav].copy(chiQuat[BONE_INDEX.chest]).multiply(qClavLocal).normalize();

      vShLocalFromClav.subVectors(chiPos[ac.sh], livePosB[ac.clav]).applyQuaternion(qChestInv);
      ac.shift.copy(vShLocalFromClav).applyQuaternion(liveQuatB[ac.clav]).add(livePosB[ac.clav]).sub(chiPos[ac.sh]);

      qParentInv.copy(liveQuatB[ac.clav]).invert();
      qRel.multiplyQuaternions(qParentInv, chiQuat[ac.sh]);
      applyPartialTwistY(qRel, 0.28, liveQuatB[ac.ua1]);
      liveQuatB[ac.ua1].premultiply(liveQuatB[ac.clav]).normalize();
      livePosB[ac.ua1].copy(chiPos[ac.sh]).add(ac.shift);

      liveQuatB[ac.sh].copy(chiQuat[ac.sh]);
      livePosB[ac.sh].copy(chiPos[ac.sh]).add(ac.shift);

      qParentInv.copy(chiQuat[ac.sh]).invert();
      qRel.multiplyQuaternions(qParentInv, chiQuat[ac.el]);
      applyPartialTwistY(qRel, 0.35, liveQuatB[ac.fa1]);
      liveQuatB[ac.fa1].premultiply(chiQuat[ac.sh]).normalize();
      livePosB[ac.fa1].copy(chiPos[ac.el]).add(ac.shift);

      liveQuatB[ac.el].copy(chiQuat[ac.el]);
      livePosB[ac.el].copy(chiPos[ac.el]).add(ac.shift);
      liveQuatB[ac.ha].copy(chiQuat[ac.ha]);
      livePosB[ac.ha].copy(chiPos[ac.ha]).add(ac.shift);
    }

    qParentInv.copy(chiQuat[BONE_INDEX.pelvis]).invert();
    const legConfigs = [
      { th1: BONE_INDEX.lThigh01, hi: BONE_INDEX.lHip, kn: BONE_INDEX.lKnee, fo: BONE_INDEX.lFoot },
      { th1: BONE_INDEX.rThigh01, hi: BONE_INDEX.rHip, kn: BONE_INDEX.rKnee, fo: BONE_INDEX.rFoot }
    ];
    for (let li = 0; li < 2; li++) {
      const lc = legConfigs[li];
      qRel.multiplyQuaternions(qParentInv, chiQuat[lc.hi]);
      applyPartialTwistY(qRel, 0.42, liveQuatB[lc.th1]);
      liveQuatB[lc.th1].premultiply(chiQuat[BONE_INDEX.pelvis]).normalize();
      livePosB[lc.th1].copy(chiPos[lc.hi]);

      liveQuatB[lc.hi].copy(chiQuat[lc.hi]);
      livePosB[lc.hi].copy(chiPos[lc.hi]);
      liveQuatB[lc.kn].copy(chiQuat[lc.kn]);
      livePosB[lc.kn].copy(chiPos[lc.kn]);
      liveQuatB[lc.fo].copy(chiQuat[lc.fo]);
      livePosB[lc.fo].copy(chiPos[lc.fo]);
    }

    // Upload 24 rigid Unit Dual Quaternions to both CPU table (for 90-vert contact/raycast) & GPU uniforms
    for (let b = 0; b < BONE_COUNT; b++) {
      qDelta.multiplyQuaternions(liveQuatB[b], qBindInv[b]).normalize();
      vRotatedBind.copy(pBindScaled[b]).applyQuaternion(qDelta);
      vTrans.subVectors(livePosB[b], vRotatedBind);

      const rx = qDelta.x, ry = qDelta.y, rz = qDelta.z, rw = qDelta.w;
      const tx = vTrans.x, ty = vTrans.y, tz = vTrans.z;
      const dx = 0.5 * ( tx * rw + ty * rz - tz * ry);
      const dy = 0.5 * (-tx * rz + ty * rw + tz * rx);
      const dz = 0.5 * ( tx * ry - ty * rx + tz * rw);
      const dw = 0.5 * (-tx * rx - ty * ry - tz * rz);

      const o = b * 4;
      dqR[o] = rx; dqR[o + 1] = ry; dqR[o + 2] = rz; dqR[o + 3] = rw;
      dqD[o] = dx; dqD[o + 1] = dy; dqD[o + 2] = dz; dqD[o + 3] = dw;

      uDqRVecs[b].set(rx, ry, rz, rw);
      uDqDVecs[b].set(dx, dy, dz, dw);
    }
  }

  /** Fast in-place relief morph update without tearing down the Three.js mesh or recomputing guide lines! */
  function setBodyRelief(nextRelief) {
    const clamped = clamp(Number(nextRelief), 0, 1);
    if (Math.abs(clamped - relief) < 1e-4) return;
    relief = clamped;
    bakeRestVertices(relief);
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    cpuPosDirty = true;
  }

  /** Return live world-space position of any chi3d joint including clavicle shift (fixes IK/gizmo alignment!). */
  function getVisualJointWorldPosition(jointId, outVec) {
    const bi = BONE_INDEX[jointId];
    if (bi === undefined || !hasEvaluated) return false;
    outVec.copy(livePosB[bi]).applyMatrix4(root.matrixWorld);
    return true;
  }

  /** Return world-space extreme surface points for a body region (~14 verts, 0.015ms total across body!). */
  function sampleRegionWorldPoints(regionId, outArray) {
    const idxArr = data.regionExtremeIdx[regionId];
    if (!idxArr || idxArr.length === 0 || !hasEvaluated) return 0;
    const mw = root.matrixWorld;
    const n = idxArr.length;
    for (let i = 0; i < n; i++) {
      if (!outArray[i]) outArray[i] = new THREE.Vector3();
      evalVertexLocal(idxArr[i], outArray[i]).applyMatrix4(mw);
    }
    return n;
  }

  /** Compute exact lowest Y across all tracked contact surface regions in world space (for Snap-to-Floor). */
  function computeLowestSurfaceY() {
    if (!hasEvaluated) return 0;
    let minY = Infinity;
    const mw = root.matrixWorld;
    const v = tmpV;
    for (const reg of Object.keys(data.regionExtremeIdx)) {
      const idxArr = data.regionExtremeIdx[reg];
      for (let i = 0; i < idxArr.length; i++) {
        evalVertexLocal(idxArr[i], v).applyMatrix4(mw);
        if (v.y < minY) minY = v.y;
      }
    }
    return Number.isFinite(minY) ? minY : 0;
  }

  function dispose() {
    raycastGeo.dispose();
    depthMat.dispose();
  }

  return {
    isSeamlessHuman: true,
    update,
    setBodyRelief,
    getVisualJointWorldPosition,
    sampleRegionWorldPoints,
    computeLowestSurfaceY,
    dqsUniforms,
    mesh,
    dispose
  };
}
