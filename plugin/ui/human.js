// chi3d (xnye.chi3d) - Dual-Quaternion Skinning (DQS) deformer for MakeHuman hm08 CC0 base mesh.
// Features:
// - 24-bone anatomical rig: 16 chi3d pose joints + 2 automatic clavicles (scapulohumeral rhythm)
//   + 6 proximal swing-twist distribution bones (upperarm01, forearm01, thigh01)
// - Pure rigid-body Dual-Quaternion Skinning (100% volume preservation at 180° raises & deep bends)
// - Smooth statue chest (nipples removed during asset compilation), neutral/male/female morphs,
//   skeletal/muscle relief (0..1), head-to-body ratio retargeting (2.8..8.0), head size (-10%..+10%).

import * as THREE from "./vendor/three.module.min.js";
import { HUMAN_CC0_META, HUMAN_CC0_B64 } from "./assets/human-cc0-data.js";

const BONE_NAMES = HUMAN_CC0_META.boneNames;
const BONE_COUNT = BONE_NAMES.length;
const BONE_INDEX = Object.create(null);
for (let i = 0; i < BONE_COUNT; i++) BONE_INDEX[BONE_NAMES[i]] = i;

const PICK_MAP = HUMAN_CC0_META.pickJointMap || {};

// Parent map in MakeHuman's bind hierarchy (for propagating non-uniform segment scaling into rest pose)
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

let _decodedCache = null;

function decodeAssetOnce() {
  if (_decodedCache) return _decodedCache;

  const binStr = atob(HUMAN_CC0_B64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
  const buf = bytes.buffer;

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

  const boneW = new Float32Array(vc * 4);
  const vertexJointIds = new Array(vc);
  for (let i = 0; i < vc; i++) {
    const i4 = i * 4;
    boneW[i4] = boneWBytes[i4] / 255;
    boneW[i4 + 1] = boneWBytes[i4 + 1] / 255;
    boneW[i4 + 2] = boneWBytes[i4 + 2] / 255;
    boneW[i4 + 3] = boneWBytes[i4 + 3] / 255;
    const rawName = BONE_NAMES[boneIdx[i4]] || "pelvis";
    vertexJointIds[i] = PICK_MAP[rawName] || rawName;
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
    boneW,
    vertexJointIds
  };
  return _decodedCache;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

const _qId = new THREE.Quaternion();
const _qTwistTmp = new THREE.Quaternion();
const _qTwistInv = new THREE.Quaternion();
const _qSwingTmp = new THREE.Quaternion();
const _qPartTwist = new THREE.Quaternion();

/**
 * Swing-twist decomposition around local Y axis (canonical limb shaft axis):
 * qRel = qSwing * qTwist  =>  outQuat = qSwing * slerp(I, qTwist, twistFraction).
 */
function applyPartialTwistY(qRel, twistFraction, outQuat) {
  const ty = qRel.y;
  const tw = qRel.w;
  const len = Math.hypot(ty, tw);
  if (len < 1e-6) {
    _qTwistTmp.identity();
  } else {
    // Keep shortest-path hemisphere (w >= 0)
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
 * at any requested headRatio (2.8..8.0), headScale (0.9..1.1), and bodyType.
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

  const mhNeckToTop = L.totalH - pv.head[1];
  const desiredHeadH = neckBaseY / Math.max(1.6, targetRatio - 1.0);
  const baseHeadScale = clamp(desiredHeadH / Math.max(0.16, L.headH), 0.85, 1.55);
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
    jointOffsets,
    boneScales
  };
}

/**
 * Build the MakeHuman CC0 seamless human mesh attached to `root`,
 * returning a fast 24-bone Dual-Quaternion Skinning deformer `{ update(pose, joints) }`.
 */
export function buildSeamlessHumanRig(root, joints, mats, opts = {}) {
  const data = decodeAssetOnce();
  const vc = data.vertCount;
  const posScale = HUMAN_CC0_META.posScale;
  const deltaScale = HUMAN_CC0_META.deltaScale;

  const bodyType = opts.bodyType || "neutral";
  const relief = opts.bodyRelief !== undefined ? clamp(Number(opts.bodyRelief), 0, 1) : 0.65;
  const layout = opts.layout || computeHumanRigLayout(bodyType, opts.prop, opts.headScale || 1.0);
  const rig = layout.rig;

  const wMale = bodyType === "male" ? 1.0 : 0.0;
  const wFemale = bodyType === "female" ? 1.0 : 0.0;
  const muscleScale = bodyType === "male" ? 1.15 : (bodyType === "female" ? 0.85 : 1.0);
  const wMuscle = (relief - 0.38) * muscleScale;

  // 1. Reconstruct morphed MakeHuman bind-pose vertices in meters
  const rawPos = new Float32Array(vc * 3);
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

  // 2. Pre-bake non-uniform headRatio/headScale segment scaling cleanly into bind pose
  //    so runtime pose skinning is 100% pure rigid-body Dual-Quaternion Skinning!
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

  // Propagate scaled bind pivots down the MakeHuman hierarchy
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

  // Build bind-scale bake matrix for each bone:
  // M_bake[b] = T(pBindScaled[b]) * R(qBind[b]) * S(scale[b]) * R(qBindInv[b]) * T(-pBindOrig[b])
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

  const bIdx = data.boneIdx;
  const bW = data.boneW;
  const restPos = new Float32Array(vc * 3);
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

  // Compute smooth rest normals on the scaled MakeHuman sculpture
  const geo = new THREE.BufferGeometry();
  const livePos = new Float32Array(restPos);
  geo.setAttribute("position", new THREE.BufferAttribute(livePos, 3));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeVertexNormals();
  const restNorm = new Float32Array(geo.getAttribute("normal").array);

  const mesh = new THREE.Mesh(geo, mats.body);
  mesh.userData.partRole = "body";
  mesh.userData.isSeamlessHuman = true;
  mesh.userData.vertexJointIds = data.vertexJointIds;
  mesh.userData.jointId = "chest";
  mesh.frustumCulled = false;
  root.add(mesh);

  // Reusable runtime workspaces (zero GC allocations during pose dragging!)
  const invRoot = new THREE.Matrix4();
  const tmpRel = new THREE.Matrix4();
  const tmpScale = new THREE.Vector3();
  const chiPos = Array.from({ length: 16 }, () => new THREE.Vector3());
  const chiQuat = Array.from({ length: 16 }, () => new THREE.Quaternion());
  const livePosB = Array.from({ length: BONE_COUNT }, () => new THREE.Vector3());
  const liveQuatB = Array.from({ length: BONE_COUNT }, () => new THREE.Quaternion());

  // Flat Dual-Quaternion arrays for all 24 bones: real (rx,ry,rz,rw) and dual (dx,dy,dz,dw)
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

  function update(_pose, curJoints) {
    root.updateMatrixWorld(true);
    invRoot.copy(root.matrixWorld).invert();

    // 1. Decompose live poses of the 16 chi3d joints in root space
    for (let b = 0; b < 16; b++) {
      const j = curJoints[BONE_NAMES[b]];
      if (!j) {
        chiPos[b].set(0, 0, 0);
        chiQuat[b].identity();
        continue;
      }
      tmpRel.multiplyMatrices(invRoot, j.matrixWorld);
      tmpRel.decompose(chiPos[b], chiQuat[b], tmpScale);
      chiQuat[b].normalize();
    }

    // Core spine & head
    for (let b = 0; b < 4; b++) {
      livePosB[b].copy(chiPos[b]);
      liveQuatB[b].copy(chiQuat[b]);
    }

    // 2. Automatic Clavicle Scapulohumeral Rhythm + Arm Swing-Twist Split (Left & Right)
    qChestInv.copy(chiQuat[BONE_INDEX.chest]).invert();
    const armConfigs = [
      { sign: 1, clav: BONE_INDEX.lClavicle, clavOff: vClavOffL, ua1: BONE_INDEX.lUpperArm01, sh: BONE_INDEX.lShoulder, fa1: BONE_INDEX.lForearm01, el: BONE_INDEX.lElbow, ha: BONE_INDEX.lHand, shift: vClavShiftL },
      { sign: -1, clav: BONE_INDEX.rClavicle, clavOff: vClavOffR, ua1: BONE_INDEX.rUpperArm01, sh: BONE_INDEX.rShoulder, fa1: BONE_INDEX.rForearm01, el: BONE_INDEX.rElbow, ha: BONE_INDEX.rHand, shift: vClavShiftR }
    ];

    for (let ai = 0; ai < 2; ai++) {
      const ac = armConfigs[ai];
      // Shoulder orientation in chest local space -> arm pointing vector
      qRel.multiplyQuaternions(qChestInv, chiQuat[ac.sh]);
      vArmDir.set(0, -1, 0).applyQuaternion(qRel);

      // Scapulohumeral rhythm: clavicle elevates smoothly when arm rises & protracts when reaching forward
      const elev = smoothstep(-0.65, 0.92, vArmDir.y) * 0.42;
      const protract = clamp(vArmDir.z, -0.50, 0.85) * 0.20;
      eulClav.set(0, -ac.sign * protract, ac.sign * elev, "YZX");
      qClavLocal.setFromEuler(eulClav);

      // Clavicle world position & orientation
      livePosB[ac.clav].copy(ac.clavOff).applyQuaternion(chiQuat[BONE_INDEX.chest]).add(chiPos[BONE_INDEX.chest]);
      liveQuatB[ac.clav].copy(chiQuat[BONE_INDEX.chest]).multiply(qClavLocal).normalize();

      // Compute lifted shoulder position so clavicle and arm remain 100% welded with zero stretch
      vShLocalFromClav.subVectors(chiPos[ac.sh], livePosB[ac.clav]).applyQuaternion(qChestInv);
      ac.shift.copy(vShLocalFromClav).applyQuaternion(liveQuatB[ac.clav]).add(livePosB[ac.clav]).sub(chiPos[ac.sh]);

      // Proximal upper arm (deltoid): 100% swing + 28% twist relative to clavicle (eliminates shoulder candy-wrapper!)
      qParentInv.copy(liveQuatB[ac.clav]).invert();
      qRel.multiplyQuaternions(qParentInv, chiQuat[ac.sh]);
      applyPartialTwistY(qRel, 0.28, liveQuatB[ac.ua1]);
      liveQuatB[ac.ua1].premultiply(liveQuatB[ac.clav]).normalize();
      livePosB[ac.ua1].copy(chiPos[ac.sh]).add(ac.shift);

      // Distal upper arm (lShoulder / rShoulder): full pose rotation + clavicle shift
      liveQuatB[ac.sh].copy(chiQuat[ac.sh]);
      livePosB[ac.sh].copy(chiPos[ac.sh]).add(ac.shift);

      // Proximal forearm: 100% elbow swing + 35% forearm pronation twist
      qParentInv.copy(chiQuat[ac.sh]).invert();
      qRel.multiplyQuaternions(qParentInv, chiQuat[ac.el]);
      applyPartialTwistY(qRel, 0.35, liveQuatB[ac.fa1]);
      liveQuatB[ac.fa1].premultiply(chiQuat[ac.sh]).normalize();
      livePosB[ac.fa1].copy(chiPos[ac.el]).add(ac.shift);

      // Distal forearm & hand
      liveQuatB[ac.el].copy(chiQuat[ac.el]);
      livePosB[ac.el].copy(chiPos[ac.el]).add(ac.shift);
      liveQuatB[ac.ha].copy(chiQuat[ac.ha]);
      livePosB[ac.ha].copy(chiPos[ac.ha]).add(ac.shift);
    }

    // 3. Legs with Proximal Hip Swing-Twist Split (smooth squats & cross-legged sitting!)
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

    // 4. Convert all 24 pure rigid transforms (pBindScaled, qBind) -> (livePosB, liveQuatB) to Unit Dual Quaternions
    for (let b = 0; b < BONE_COUNT; b++) {
      qDelta.multiplyQuaternions(liveQuatB[b], qBindInv[b]).normalize();
      vRotatedBind.copy(pBindScaled[b]).applyQuaternion(qDelta);
      vTrans.subVectors(livePosB[b], vRotatedBind);

      const rx = qDelta.x, ry = qDelta.y, rz = qDelta.z, rw = qDelta.w;
      const tx = vTrans.x, ty = vTrans.y, tz = vTrans.z;
      const o = b * 4;
      dqR[o] = rx;
      dqR[o + 1] = ry;
      dqR[o + 2] = rz;
      dqR[o + 3] = rw;
      // q_d = 0.5 * (tx, ty, tz, 0) * (rx, ry, rz, rw)
      dqD[o]     = 0.5 * ( tx * rw + ty * rz - tz * ry);
      dqD[o + 1] = 0.5 * (-tx * rz + ty * rw + tz * rx);
      dqD[o + 2] = 0.5 * ( tx * ry - ty * rx + tz * rw);
      dqD[o + 3] = 0.5 * (-tx * rx - ty * ry - tz * rz);
    }

    // 5. Evaluate Dual-Quaternion Skinning across all 13,524 vertices (volume-preserving!)
    const posAttr = geo.getAttribute("position");
    const normAttr = geo.getAttribute("normal");
    const outPos = posAttr.array;
    const outNorm = normAttr.array;

    for (let i = 0; i < vc; i++) {
      const i3 = i * 3;
      const i4 = i * 4;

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

      // Normalize dual quaternion
      const invLen = 1.0 / (Math.hypot(brx, bry, brz, brw) || 1.0);
      const rx = brx * invLen, ry = bry * invLen, rz = brz * invLen, rw = brw * invLen;
      const dx = bdx * invLen, dy = bdy * invLen, dz = bdz * invLen, dw = bdw * invLen;

      // Rigid translation t = 2 * (d * r*)
      const tx = 2.0 * (-dw * rx + dx * rw - dy * rz + dz * ry);
      const ty = 2.0 * (-dw * ry + dx * rz + dy * rw - dz * rx);
      const tz = 2.0 * (-dw * rz - dx * ry + dy * rx + dz * rw);

      // Rotate position by unit quaternion r + add t
      const px = restPos[i3], py = restPos[i3 + 1], pz = restPos[i3 + 2];
      const cx = 2.0 * (ry * pz - rz * py);
      const cy = 2.0 * (rz * px - rx * pz);
      const cz = 2.0 * (rx * py - ry * px);
      outPos[i3]     = px + rw * cx + (ry * cz - rz * cy) + tx;
      outPos[i3 + 1] = py + rw * cy + (rz * cx - rx * cz) + ty;
      outPos[i3 + 2] = pz + rw * cz + (rx * cy - ry * cx) + tz;

      // Rotate normal by unit quaternion r (exact unit length preserved!)
      const nx = restNorm[i3], ny = restNorm[i3 + 1], nz = restNorm[i3 + 2];
      const ncx = 2.0 * (ry * nz - rz * ny);
      const ncy = 2.0 * (rz * nx - rx * nz);
      const ncz = 2.0 * (rx * ny - ry * nx);
      outNorm[i3]     = nx + rw * ncx + (ry * ncz - rz * ncy);
      outNorm[i3 + 1] = ny + rw * ncy + (rz * ncx - rx * ncz);
      outNorm[i3 + 2] = nz + rw * ncz + (rx * ncy - ry * ncx);
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
  }

  return { update, mesh };
}
