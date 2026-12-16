// chi3d (xnye.chi3d) - Procedural artistic anatomy (écorché) geometry builder for drawing reference.
// Constructs anatomically faithful origin-to-insertion muscle bellies, tendons/aponeuroses,
// bony landmarks, and recessed structural cores attached directly to each articulated joint.
//
// Coordinate convention (matching mannequin.js / poses.js):
// - Character faces +Z, +Y up, +X = character's left (side === "l" => sign = +1, "r" => -1).
// - Hanging arms (mid-pronation matching sculpted hand):
//   thumb/radial = +Z, pinky/ulnar = -Z, palm/flexor = -sign*X, dorsum/extensor = +sign*X.
// - Hanging legs:
//   anterior = +Z, posterior = -Z, lateral = +sign*X, medial = -sign*X.

import * as THREE from "./vendor/three.module.min.js";

const _vA = new THREE.Vector3();
const _tVec = new THREE.Vector3();
const _nVec = new THREE.Vector3();
const _bVec = new THREE.Vector3();
const _prevT = new THREE.Vector3();
const _prevN = new THREE.Vector3();
const _rotAxis = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Catmull-Rom interpolation on 3D vector arrays with endpoint clamping.
 */
function sampleCatmullRom(pts, t) {
  const n = pts.length;
  if (n === 1) return pts[0].clone();
  const scaled = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(scaled));
  const u = scaled - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n - 1, i + 2)];

  const u2 = u * u;
  const u3 = u2 * u;
  const out = new THREE.Vector3();
  out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
  out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
  out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3);
  return out;
}

/**
 * Smooth scalar interpolation along control stations.
 */
function sampleScalar(arr, t) {
  const n = arr.length;
  if (n === 1) return arr[0];
  const scaled = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(scaled));
  const u = scaled - i;
  const s = u * u * (3 - 2 * u);
  return arr[i] + (arr[i + 1] - arr[i]) * s;
}

/**
 * Build an anatomically sculpted muscle / tendon / bone geometry lofted along a 3D curve.
 * Right-handed frame: B = T x N => {T, N, B}, outward radial = B*cos(a) + N*sin(a).
 * Outward CCW winding: side quads (a, d, e) & (a, e, b); start cap (tip, c, nextC); end cap (tip, nextC, c).
 */
export function buildMuscleRibbon(stations, opts = {}) {
  const lengthSegs = opts.lengthSegs || Math.max(8, (stations.length - 1) * 3);
  const radialSegs = opts.radialSegs || 12;
  const endTaper = opts.endTaper !== undefined ? opts.endTaper : 0.35;

  const ctrlPts = stations.map((s) => new THREE.Vector3(s.p[0], s.p[1], s.p[2]));
  const ctrlRw = stations.map((s) => Math.max(0.0005, s.rw));
  const ctrlRt = stations.map((s) => Math.max(0.0005, s.rt));
  const ctrlPow = stations.map((s) => s.pow || opts.pow || 2.0);
  const ctrlCurve = stations.map((s) => s.curve !== undefined ? s.curve : (opts.curve || 0));
  const ctrlFlatBack = stations.map((s) => s.flatBack !== undefined ? s.flatBack : (opts.flatBack !== undefined ? opts.flatBack : 0.45));
  const ctrlSkew = stations.map((s) => s.skew !== undefined ? s.skew : (opts.skew || 0));

  const hasNormalHint = stations.some((s) => Array.isArray(s.n));
  const ctrlNormals = stations.map((s) => {
    if (Array.isArray(s.n)) {
      const v = new THREE.Vector3(s.n[0], s.n[1], s.n[2]);
      return v.lengthSq() > 1e-8 ? v.normalize() : new THREE.Vector3(0, 0, 1);
    }
    return null;
  });

  if (hasNormalHint) {
    let lastN = ctrlNormals.find((n) => n !== null) || new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < ctrlNormals.length; i++) {
      if (ctrlNormals[i]) lastN = ctrlNormals[i];
      else ctrlNormals[i] = lastN.clone();
    }
  }

  const nRings = lengthSegs + 1;
  const ringPts = [];
  for (let r = 0; r < nRings; r++) {
    ringPts.push(sampleCatmullRom(ctrlPts, r / lengthSegs));
  }

  const positions = [];
  const indices = [];

  for (let r = 0; r < nRings; r++) {
    const t = r / lengthSegs;
    const center = ringPts[r];

    if (r === 0) _tVec.subVectors(ringPts[1], ringPts[0]);
    else if (r === nRings - 1) _tVec.subVectors(ringPts[r], ringPts[r - 1]);
    else _tVec.subVectors(ringPts[r + 1], ringPts[r - 1]);
    if (_tVec.lengthSq() < 1e-10) _tVec.set(0, -1, 0);
    else _tVec.normalize();

    if (hasNormalHint) {
      const scaled = t * (ctrlNormals.length - 1);
      const idx = Math.min(ctrlNormals.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      _nVec.lerpVectors(ctrlNormals[idx], ctrlNormals[idx + 1], frac);
      _nVec.addScaledVector(_tVec, -_nVec.dot(_tVec));
      if (_nVec.lengthSq() < 1e-8) {
        if (r > 0) _nVec.copy(_prevN);
        else _nVec.set(Math.abs(_tVec.z) < 0.9 ? 0 : 1, 0, Math.abs(_tVec.z) < 0.9 ? 1 : 0);
        _nVec.addScaledVector(_tVec, -_nVec.dot(_tVec));
      }
      _nVec.normalize();
      if (r > 0 && _nVec.dot(_prevN) < 0) _nVec.negate();
    } else if (r === 0) {
      const ref = Math.abs(_tVec.z) < 0.85 ? _vA.set(0, 0, 1) : _vA.set(1, 0, 0);
      _nVec.copy(ref).addScaledVector(_tVec, -ref.dot(_tVec)).normalize();
    } else {
      _rotAxis.crossVectors(_prevT, _tVec);
      const axisLen = _rotAxis.length();
      if (axisLen > 1e-6) {
        _rotAxis.divideScalar(axisLen);
        const angle = Math.acos(clamp(_prevT.dot(_tVec), -1, 1));
        _quat.setFromAxisAngle(_rotAxis, angle);
        _nVec.copy(_prevN).applyQuaternion(_quat);
      } else {
        _nVec.copy(_prevN);
      }
      _nVec.addScaledVector(_tVec, -_nVec.dot(_tVec)).normalize();
    }

    _bVec.crossVectors(_tVec, _nVec).normalize();
    _prevT.copy(_tVec);
    _prevN.copy(_nVec);

    const rw = sampleScalar(ctrlRw, t);
    const rt = sampleScalar(ctrlRt, t);
    const pow = sampleScalar(ctrlPow, t);
    const curve = sampleScalar(ctrlCurve, t);
    const flatBack = sampleScalar(ctrlFlatBack, t);
    const skew = sampleScalar(ctrlSkew, t);

    for (let c = 0; c < radialSegs; c++) {
      const a = (c / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      const u = Math.sign(ca) * Math.pow(Math.abs(ca), 2.0 / pow);
      const v = Math.sign(sa) * Math.pow(Math.abs(sa), 2.0 / pow);

      const localB = u * rw;
      let localN = v * rt;

      if (localN < 0 && flatBack > 0) {
        localN *= (1 - flatBack);
      }
      if (skew !== 0 && sa > 0) {
        localN *= (1 + skew * ca);
      }
      if (curve !== 0) {
        localN -= curve * u * u * rw;
      }

      const px = center.x + _bVec.x * localB + _nVec.x * localN;
      const py = center.y + _bVec.y * localB + _nVec.y * localN;
      const pz = center.z + _bVec.z * localB + _nVec.z * localN;
      positions.push(px, py, pz);
    }
  }

  // Side wall triangles — OUTWARD CCW winding: (a, d, e) and (a, e, b)
  for (let r = 0; r < nRings - 1; r++) {
    const rowA = r * radialSegs;
    const rowB = (r + 1) * radialSegs;
    for (let c = 0; c < radialSegs; c++) {
      const nextC = (c + 1) % radialSegs;
      const a = rowA + c;
      const b = rowA + nextC;
      const d = rowB + c;
      const e = rowB + nextC;
      indices.push(a, d, e);
      indices.push(a, e, b);
    }
  }

  // Start cap — OUTWARD normal along -T: (startCapIdx, c, nextC)
  const startCapIdx = positions.length / 3;
  _tVec.subVectors(ringPts[1], ringPts[0]);
  if (_tVec.lengthSq() > 1e-10) _tVec.normalize();
  const startTip = ringPts[0].clone().addScaledVector(_tVec, -Math.min(ctrlRw[0], ctrlRt[0]) * endTaper);
  positions.push(startTip.x, startTip.y, startTip.z);
  for (let c = 0; c < radialSegs; c++) {
    const nextC = (c + 1) % radialSegs;
    indices.push(startCapIdx, c, nextC);
  }

  // End cap — OUTWARD normal along +T: (endCapIdx, lastStart + nextC, lastStart + c)
  const endCapIdx = positions.length / 3;
  const lastStart = (nRings - 1) * radialSegs;
  _tVec.subVectors(ringPts[nRings - 1], ringPts[nRings - 2]);
  if (_tVec.lengthSq() > 1e-10) _tVec.normalize();
  const endTip = ringPts[nRings - 1].clone().addScaledVector(_tVec, Math.min(ctrlRw[ctrlRw.length - 1], ctrlRt[ctrlRt.length - 1]) * endTaper);
  positions.push(endTip.x, endTip.y, endTip.z);
  for (let c = 0; c < radialSegs; c++) {
    const nextC = (c + 1) % radialSegs;
    indices.push(endCapIdx, lastStart + nextC, lastStart + c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedBlob(pos, radii, rot = null, segW = 12, segH = 8) {
  const geo = new THREE.SphereGeometry(1, segW, segH);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (rot) q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], "XYZ"));
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    q,
    new THREE.Vector3(radii[0], radii[1], radii[2])
  );
  geo.applyMatrix4(m);
  return geo;
}

function mirrorStations(stations, sign) {
  if (sign >= 0) return stations;
  return stations.map((s) => ({
    ...s,
    p: [-s.p[0], s.p[1], s.p[2]],
    n: s.n ? [-s.n[0], s.n[1], s.n[2]] : undefined,
    skew: s.skew ? -s.skew : 0
  }));
}

function mergeIndexedGeometries(geos) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    const idx = g.getIndex();
    totalVerts += pos.count;
    totalIndices += idx ? idx.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    let norm = g.getAttribute("normal");
    if (!norm) {
      g.computeVertexNormals();
      norm = g.getAttribute("normal");
    }
    positions.set(pos.array, vOffset * 3);
    normals.set(norm.array, vOffset * 3);

    const idx = g.getIndex();
    if (idx) {
      const arr = idx.array;
      for (let i = 0; i < arr.length; i++) {
        indices[iOffset + i] = arr[i] + vOffset;
      }
      iOffset += arr.length;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createJointBuilder(parent, mats, jointId) {
  const buckets = {
    muscle: [],
    tendon: [],
    bone: [],
    core: []
  };
  return {
    addRibbon(role, stations, opts) {
      buckets[role].push(buildMuscleRibbon(stations, opts));
    },
    addMirroredRibbon(role, stations, sign, opts) {
      buckets[role].push(buildMuscleRibbon(mirrorStations(stations, sign), opts));
    },
    addBlob(role, pos, radii, rot, segW, segH) {
      buckets[role].push(buildSculptedBlob(pos, radii, rot, segW, segH));
    },
    flush() {
      for (const role of ["core", "muscle", "tendon", "bone"]) {
        const list = buckets[role];
        if (!list.length) continue;
        const merged = mergeIndexedGeometries(list);
        const mat = mats[role] || (role === "core" ? mats.joint : mats.body);
        const mesh = new THREE.Mesh(merged, mat);
        mesh.userData.partRole = role;
        if (jointId) mesh.userData.jointId = jointId;
        parent.add(mesh);
      }
    }
  };
}

function getAnatomyProfile(body, chibi) {
  const isFemale = body.id === "female";
  const isMale = body.id === "male";
  const bust = body.bustAmount * (1 - 0.72 * chibi);
  return {
    isFemale,
    isMale,
    bust,
    relief: isMale ? 1.06 : (isFemale ? 0.80 : 0.96),
    abRelief: isMale ? 1.02 : (isFemale ? 0.54 : 0.82),
    obliqueRelief: isMale ? 1.02 : (isFemale ? 0.72 : 0.90),
    pecRelief: isMale ? 1.12 : (isFemale ? 0.65 : 0.96)
  };
}

// ============================================================================
// 1. PELVIS & GLUTEAL REGION
// ============================================================================
export function addPelvisAnatomy(pelvis, mats, ctx) {
  const { pW, pD, pH, wW, wD, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(pelvis, mats, "pelvis");
  const R = ap.relief;

  // Bony Sacral Triangle (flat inverted triangle between upper glutes — key posterior anchor)
  jb.addRibbon("bone", [
    { p: [0, pH * 0.36, -pD * 0.84], rw: pW * 0.28, rt: pD * 0.08, n: [0, 0.15, -1], pow: 2.3, flatBack: 0.75 },
    { p: [0, pH * 0.16, -pD * 0.88], rw: pW * 0.22, rt: pD * 0.08, n: [0, 0, -1], pow: 2.3, flatBack: 0.75 },
    { p: [0, -pH * 0.06, -pD * 0.82], rw: pW * 0.10, rt: pD * 0.06, n: [0, -0.1, -1], pow: 2.1, flatBack: 0.70 },
    { p: [0, -pH * 0.22, -pD * 0.72], rw: pW * 0.04, rt: pD * 0.04, n: [0, -0.2, -1], pow: 2.0, flatBack: 0.65 }
  ], { lengthSegs: 8, radialSegs: 10 });

  for (const sx of [1, -1]) {
    // Lower Rectus Abdominis pelvic taper (hypogastric belly -> pubic symphysis)
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.22, pH * 0.44, wD * 0.84], rw: wW * 0.22, rt: wD * 0.12 * ap.abRelief, n: [0.14, 0, 1], pow: 2.15, flatBack: 0.65 },
      { p: [wW * 0.19, pH * 0.16, pD * 0.83], rw: wW * 0.20, rt: wD * 0.13 * ap.abRelief, n: [0.12, 0, 1], pow: 2.15, flatBack: 0.65 },
      { p: [wW * 0.13, -pH * 0.12, pD * 0.78], rw: wW * 0.14, rt: wD * 0.11 * ap.abRelief, n: [0.10, -0.15, 1], pow: 2.1, flatBack: 0.65 },
      { p: [wW * 0.06, -pH * 0.36, pD * 0.66], rw: wW * 0.08, rt: wD * 0.07 * ap.abRelief, n: [0.06, -0.3, 1], pow: 2.0, flatBack: 0.65 }
    ], sx, { lengthSegs: 9, radialSegs: 10 });

    // Iliac Crest bony rim (flush structural edge from PSIS around lateral hip to ASIS — no overhanging shelf)
    jb.addMirroredRibbon("bone", [
      { p: [pW * 0.34, pH * 0.30, -pD * 0.76], rw: pH * 0.048, rt: pD * 0.042, n: [0.35, 0.35, -0.85], pow: 2.1, flatBack: 0.75 },
      { p: [pW * 0.76, pH * 0.31, -pD * 0.22], rw: pH * 0.052, rt: pW * 0.044, n: [0.90, 0.35, -0.25], pow: 2.1, flatBack: 0.75 },
      { p: [pW * 0.80, pH * 0.22, pD * 0.32], rw: pH * 0.052, rt: pW * 0.044, n: [0.80, 0.25, 0.55], pow: 2.1, flatBack: 0.75 },
      { p: [pW * 0.65, pH * 0.10, pD * 0.62], rw: pH * 0.052, rt: pW * 0.046, n: [0.50, 0.05, 0.86], pow: 2.0, flatBack: 0.75 }
    ], sx, { lengthSegs: 10, radialSegs: 8 });

    // Subtle Inguinal Fold (ASIS -> pubis; nestled flush into anterior pelvis crease)
    jb.addMirroredRibbon("tendon", [
      { p: [pW * 0.64, pH * 0.09, pD * 0.62], rw: pH * 0.028, rt: pD * 0.026, n: [0.40, -0.1, 0.90], pow: 2.1, flatBack: 0.80 },
      { p: [pW * 0.38, -pH * 0.13, pD * 0.72], rw: pH * 0.026, rt: pD * 0.024, n: [0.22, -0.2, 0.95], pow: 2.1, flatBack: 0.80 },
      { p: [pW * 0.08, -pH * 0.36, pD * 0.63], rw: pH * 0.026, rt: pD * 0.024, n: [0.05, -0.3, 0.95], pow: 2.0, flatBack: 0.80 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });

    // Gluteus Medius (broad upper-outer hip fan filling iliac crest down to greater trochanter smoothly)
    jb.addMirroredRibbon("muscle", [
      { p: [pW * 0.56, pH * 0.24, -pD * 0.54], rw: pH * 0.20, rt: pW * 0.16 * R, n: [0.62, 0.18, -0.76], pow: 2.15, curve: 0.22, flatBack: 0.62 },
      { p: [pW * 0.84, pH * 0.08, -pD * 0.18], rw: pH * 0.28, rt: pW * 0.20 * R, n: [0.94, 0.08, -0.32], pow: 2.2, curve: 0.24, flatBack: 0.58 },
      { p: [pW * 0.88, -pH * 0.14, -pD * 0.02], rw: pH * 0.24, rt: pW * 0.17 * R, n: [0.98, -0.05, -0.06], pow: 2.15, curve: 0.18, flatBack: 0.58 },
      { p: [pW * 0.84, -pH * 0.40, -pD * 0.04], rw: pH * 0.16, rt: pW * 0.12 * R, n: [0.98, -0.10, 0], pow: 2.05, flatBack: 0.62 }
    ], sx, { lengthSegs: 10, radialSegs: 12 });

    // Gluteus Maximus (classic square-butterfly sculptural wing sweeping smoothly into gluteal fold & IT band)
    const gFull = ap.isFemale ? 1.10 : (ap.isMale ? 0.94 : 1.00);
    jb.addMirroredRibbon("muscle", [
      { p: [pW * 0.16, pH * 0.18, -pD * 0.72], rw: pH * 0.26, rt: pD * 0.17 * gFull, n: [0.16, 0.18, -0.97], pow: 2.25, curve: 0.18, flatBack: 0.65 },
      { p: [pW * 0.44, -pH * 0.08, -pD * 0.78], rw: pH * 0.44 * gFull, rt: pD * 0.26 * gFull, n: [0.34, 0.0, -0.94], pow: 2.3, curve: 0.24, flatBack: 0.60 },
      { p: [pW * 0.58, -pH * 0.34, -pD * 0.72], rw: pH * 0.42 * gFull, rt: pD * 0.26 * gFull, n: [0.46, -0.16, -0.87], pow: 2.3, curve: 0.24, flatBack: 0.60 },
      { p: [pW * 0.72, -pH * 0.56, -pD * 0.46], rw: pH * 0.28, rt: pD * 0.20 * gFull, n: [0.68, -0.28, -0.68], pow: 2.15, curve: 0.16, flatBack: 0.62 },
      { p: [pW * 0.80, -pH * 0.68, -pD * 0.16], rw: pH * 0.16, rt: pD * 0.12, n: [0.90, -0.18, -0.40], pow: 2.0, flatBack: 0.65 }
    ], sx, { lengthSegs: 12, radialSegs: 12 });

    // Lower Posterior Glute-to-Hamstring Transitional Cushion (eliminates harsh shelf under gluteal fold)
    jb.addMirroredRibbon("muscle", [
      { p: [pW * 0.44, -pH * 0.46, -pD * 0.68], rw: pW * 0.34, rt: pD * 0.16 * gFull, n: [0.24, -0.35, -0.90], pow: 2.15, curve: 0.16, flatBack: 0.65 },
      { p: [pW * 0.48, -pH * 0.66, -pD * 0.50], rw: pW * 0.30, rt: pD * 0.14 * gFull, n: [0.24, -0.25, -0.94], pow: 2.1, curve: 0.14, flatBack: 0.65 }
    ], sx, { lengthSegs: 6, radialSegs: 10 });

    // Tensor Fasciae Latae (TFL: front-outer hip bridge from ASIS down into lateral thigh/IT band)
    jb.addMirroredRibbon("muscle", [
      { p: [pW * 0.68, pH * 0.08, pD * 0.58], rw: pW * 0.13, rt: pD * 0.10 * R, n: [0.65, 0.05, 0.76], pow: 2.0, flatBack: 0.60 },
      { p: [pW * 0.82, -pH * 0.16, pD * 0.40], rw: pW * 0.18, rt: pD * 0.15 * R, n: [0.84, 0, 0.54], pow: 2.05, flatBack: 0.55 },
      { p: [pW * 0.86, -pH * 0.46, pD * 0.20], rw: pW * 0.16, rt: pD * 0.13 * R, n: [0.94, 0, 0.34], pow: 2.05, flatBack: 0.55 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });

    // Iliopsoas / Anterior Hip Crease Bridge (prevents front groin hollow between pelvis and upper thigh)
    jb.addMirroredRibbon("muscle", [
      { p: [pW * 0.46, -pH * 0.14, pD * 0.68], rw: pW * 0.22, rt: pD * 0.12 * R, n: [0.22, -0.12, 0.97], pow: 2.1, flatBack: 0.60 },
      { p: [pW * 0.48, -pH * 0.44, pD * 0.56], rw: pW * 0.24, rt: pD * 0.16 * R, n: [0.20, -0.15, 0.97], pow: 2.1, flatBack: 0.60 }
    ], sx, { lengthSegs: 6, radialSegs: 10 });
  }

  jb.flush();
}

// ============================================================================
// 2. SPINE / ABDOMEN / LOWER BACK
// ============================================================================
export function addSpineAnatomy(spine, mats, ctx) {
  const { wW, wD, pW, waistH, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(spine, mats, "spine");
  const R = ap.relief;
  const hipFlareX = Math.max(wW * 0.84, (pW || wW) * 0.78);

  // Subtle Linea Alba central seam
  jb.addRibbon("tendon", [
    { p: [0, -0.016, wD * 0.86], rw: wW * 0.045, rt: wD * 0.035, n: [0, 0, 1], pow: 2.2, flatBack: 0.75 },
    { p: [0, waistH * 0.50, wD * 0.88], rw: wW * 0.042, rt: wD * 0.032, n: [0, 0, 1], pow: 2.2, flatBack: 0.75 },
    { p: [0, waistH * 1.04, wD * 0.90], rw: wW * 0.045, rt: wD * 0.035, n: [0, 0, 1], pow: 2.2, flatBack: 0.75 }
  ], { lengthSegs: 8, radialSegs: 8 });

  // Thoracolumbar Aponeurosis (flush subtle lower-back diamond tendon sheet)
  jb.addRibbon("tendon", [
    { p: [0, -0.018, -wD * 0.84], rw: wW * 0.24, rt: wD * 0.055, n: [0, 0, -1], pow: 2.4, curve: 0.14, flatBack: 0.75 },
    { p: [0, waistH * 0.44, -wD * 0.82], rw: wW * 0.36, rt: wD * 0.055, n: [0, 0, -1], pow: 2.4, curve: 0.16, flatBack: 0.75 },
    { p: [0, waistH * 0.98, -wD * 0.85], rw: wW * 0.24, rt: wD * 0.055, n: [0, 0, -1], pow: 2.4, curve: 0.14, flatBack: 0.75 }
  ], { lengthSegs: 8, radialSegs: 10 });

  for (const sx of [1, -1]) {
    // Rectus Abdominis (organic sculpted bellies — rounded cross-section, gentle tendinous intersections!)
    const abT = wD * 0.16 * ap.abRelief;
    // Lower-umbilical segment
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.21, -0.018, wD * 0.85], rw: wW * 0.23, rt: abT * 0.78, n: [0.16, 0, 1], pow: 2.15, curve: 0.14, flatBack: 0.65 },
      { p: [wW * 0.22, waistH * 0.22, wD * 0.88], rw: wW * 0.25, rt: abT * 1.08, n: [0.16, 0, 1], pow: 2.15, curve: 0.16, flatBack: 0.62 },
      { p: [wW * 0.23, waistH * 0.48, wD * 0.87], rw: wW * 0.22, rt: abT * 0.56, n: [0.16, 0, 1], pow: 2.15, curve: 0.14, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });

    // Middle rectus segment
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.23, waistH * 0.49, wD * 0.87], rw: wW * 0.23, rt: abT * 0.60, n: [0.16, 0, 1], pow: 2.15, curve: 0.14, flatBack: 0.65 },
      { p: [wW * 0.24, waistH * 0.76, wD * 0.90], rw: wW * 0.26, rt: abT * 1.10, n: [0.16, 0, 1], pow: 2.15, curve: 0.16, flatBack: 0.62 },
      { p: [wW * 0.25, waistH * 1.04, wD * 0.91], rw: wW * 0.24, rt: abT * 0.68, n: [0.16, 0, 1], pow: 2.15, curve: 0.14, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });

    // External Oblique (flares naturally from waist into iliac crest — seamless hourglass on female & iliac pad on male)
    const obT = wW * 0.17 * ap.obliqueRelief;
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.84, waistH * 1.08, wD * 0.08], rw: wD * 0.62, rt: obT * 0.82, n: [0.96, 0, 0.22], pow: 2.15, curve: 0.24, flatBack: 0.62 },
      { p: [wW * 0.82, waistH * 0.60, wD * 0.12], rw: wD * 0.60, rt: obT * 0.90, n: [0.95, 0, 0.26], pow: 2.15, curve: 0.24, flatBack: 0.62 },
      { p: [wW * 0.42 + hipFlareX * 0.56, waistH * 0.20, wD * 0.14], rw: wD * 0.62, rt: obT * 1.08, n: [0.94, -0.06, 0.28], pow: 2.15, curve: 0.24, flatBack: 0.60 },
      { p: [hipFlareX, -0.026, wD * 0.18], rw: wD * 0.52, rt: obT * 0.82, n: [0.88, -0.18, 0.42], pow: 2.1, curve: 0.18, flatBack: 0.62 }
    ], sx, { lengthSegs: 10, radialSegs: 12 });

    // Lumbar Erector Spinae (twin vertical columns flanking the spinal groove)
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.30, -0.022, -wD * 0.78], rw: wW * 0.28, rt: wD * 0.23 * R, n: [0.28, 0, -0.96], pow: 2.1, curve: 0.14, flatBack: 0.60 },
      { p: [wW * 0.34, waistH * 0.48, -wD * 0.77], rw: wW * 0.30, rt: wD * 0.24 * R, n: [0.30, 0, -0.95], pow: 2.1, curve: 0.14, flatBack: 0.60 },
      { p: [wW * 0.35, waistH * 1.06, -wD * 0.80], rw: wW * 0.29, rt: wD * 0.22 * R, n: [0.30, 0, -0.95], pow: 2.1, curve: 0.14, flatBack: 0.60 }
    ], sx, { lengthSegs: 10, radialSegs: 10 });
  }

  jb.flush();
}

// ============================================================================
// 3. CHEST / RIBCAGE / UPPER BACK
// ============================================================================
export function addChestAnatomy(chest, mats, ctx) {
  const { cW, cD, wW, wD, chestH, shHalf, neckR, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(chest, mats, "chest");
  const R = ap.relief;

  // --- Bony Landmarks ---
  // Sternum (subtle central valley between pectorals)
  jb.addRibbon("bone", [
    { p: [0, chestH * 0.91, cD * 0.72], rw: cW * 0.11, rt: cD * 0.06, n: [0, 0.22, 0.97], pow: 2.2, flatBack: 0.75 },
    { p: [0, chestH * 0.72, cD * 0.86], rw: cW * 0.09, rt: cD * 0.06, n: [0, 0.05, 1], pow: 2.2, flatBack: 0.75 },
    { p: [0, chestH * 0.44, cD * 0.87], rw: cW * 0.08, rt: cD * 0.06, n: [0, -0.05, 1], pow: 2.2, flatBack: 0.75 },
    { p: [0, chestH * 0.34, cD * 0.81], rw: cW * 0.05, rt: cD * 0.04, n: [0, -0.15, 0.98], pow: 2.1, flatBack: 0.75 }
  ], { lengthSegs: 8, radialSegs: 8 });

  // C7 / Trapezius Aponeurotic Diamond (subtle pale oval at neck/upper-back junction)
  jb.addRibbon("tendon", [
    { p: [0, chestH * 1.06, -cD * 0.44], rw: cW * 0.11, rt: cD * 0.055, n: [0, 0.36, -0.93], pow: 2.2, flatBack: 0.75 },
    { p: [0, chestH * 0.88, -cD * 0.70], rw: cW * 0.20, rt: cD * 0.060, n: [0, 0.12, -0.99], pow: 2.3, flatBack: 0.75 },
    { p: [0, chestH * 0.68, -cD * 0.82], rw: cW * 0.09, rt: cD * 0.045, n: [0, 0, -1], pow: 2.2, flatBack: 0.75 }
  ], { lengthSegs: 8, radialSegs: 8 });

  for (const sx of [1, -1]) {
    // Clavicle (S-shaped collarbone seated cleanly along upper chest rim — never cantilevers over a gap)
    jb.addMirroredRibbon("bone", [
      { p: [cW * 0.08, chestH * 0.90, cD * 0.68], rw: chestH * 0.030, rt: cD * 0.055, n: [0.08, 0.34, 0.94], pow: 2.0, flatBack: 0.65 },
      { p: [cW * 0.44, chestH * 0.91, cD * 0.68], rw: chestH * 0.028, rt: cD * 0.055, n: [0.16, 0.40, 0.90], pow: 2.0, flatBack: 0.65 },
      { p: [shHalf * 0.74, chestH * 0.90, cD * 0.36], rw: chestH * 0.028, rt: cD * 0.052, n: [0.38, 0.56, 0.73], pow: 2.0, flatBack: 0.65 },
      { p: [shHalf * 0.96, chestH * 0.89, cD * 0.02], rw: chestH * 0.038, rt: cD * 0.055, n: [0.58, 0.74, 0.34], pow: 2.1, flatBack: 0.68 }
    ], sx, { lengthSegs: 12, radialSegs: 8 });

    // Subclavicular / Anterior Shoulder-Girdle Bridge (seals front axillary pocket during extreme arm swing)
    jb.addBlob("core", [sx * shHalf * 0.86, chestH * 0.82, cD * 0.08], [shHalf * 0.22, chestH * 0.12, cD * 0.42], null, 10, 8);

    // Scapular Spine (subtle posterior bony ridge leading into acromion)
    jb.addMirroredRibbon("bone", [
      { p: [cW * 0.28, chestH * 0.72, -cD * 0.82], rw: chestH * 0.026, rt: cD * 0.050, n: [0.22, 0.14, -0.96], pow: 2.1, flatBack: 0.70 },
      { p: [cW * 0.64, chestH * 0.80, -cD * 0.72], rw: chestH * 0.032, rt: cD * 0.058, n: [0.44, 0.24, -0.86], pow: 2.1, flatBack: 0.70 },
      { p: [shHalf * 0.96, chestH * 0.89, -cD * 0.12], rw: chestH * 0.040, rt: cD * 0.062, n: [0.72, 0.50, -0.48], pow: 2.1, flatBack: 0.70 }
    ], sx, { lengthSegs: 10, radialSegs: 8 });

    // Costal Arch (flush inverted-V lower ribcage border)
    jb.addMirroredRibbon("bone", [
      { p: [cW * 0.07, chestH * 0.36, cD * 0.82], rw: chestH * 0.030, rt: cD * 0.045, n: [0.15, -0.15, 0.98], pow: 2.1, flatBack: 0.75 },
      { p: [cW * 0.44, chestH * 0.22, cD * 0.74], rw: chestH * 0.034, rt: cD * 0.048, n: [0.45, -0.15, 0.88], pow: 2.1, flatBack: 0.75 },
      { p: [cW * 0.76, chestH * 0.06, cD * 0.44], rw: chestH * 0.034, rt: cD * 0.048, n: [0.78, -0.10, 0.62], pow: 2.1, flatBack: 0.75 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });

    // --- Anterior Chest: Pectoralis Major (full continuous fan meeting closely at sternum & tucking under deltoid) ---
    // 1) Clavicular Head (originates flush beneath clavicle, fills the upper chest continuously)
    jb.addMirroredRibbon("muscle", [
      { p: [cW * 0.10, chestH * 0.85, cD * 0.76], rw: chestH * 0.095, rt: cD * 0.16 * ap.pecRelief, n: [0.10, 0.22, 0.97], pow: 2.15, curve: 0.14, flatBack: 0.65 },
      { p: [cW * 0.50, chestH * 0.82, cD * 0.78], rw: chestH * 0.115, rt: cD * 0.22 * ap.pecRelief, n: [0.30, 0.16, 0.94], pow: 2.15, curve: 0.18, flatBack: 0.60 },
      { p: [shHalf * 0.82, chestH * 0.77, cD * 0.48], rw: chestH * 0.095, rt: cD * 0.19 * ap.pecRelief, n: [0.66, 0.06, 0.75], pow: 2.1, curve: 0.14, flatBack: 0.60 },
      { p: [shHalf * 0.98, chestH * 0.72, cD * 0.12], rw: chestH * 0.060, rt: cD * 0.13 * ap.pecRelief, n: [0.92, 0, 0.38], pow: 2.0, flatBack: 0.60 }
    ], sx, { lengthSegs: 12, radialSegs: 12 });

    // 2) Sternocostal Head (broad sculpted chest plate hugging ribcage into anterior axillary fold)
    const stPecT = cD * (ap.isFemale ? 0.18 : 0.27) * ap.pecRelief;
    jb.addMirroredRibbon("muscle", [
      { p: [cW * 0.07, chestH * 0.62, cD * 0.88], rw: chestH * 0.195, rt: stPecT * 0.86, n: [0.08, 0.02, 1], pow: 2.2, curve: 0.14, flatBack: 0.65 },
      { p: [cW * 0.46, chestH * 0.61, cD * 0.90], rw: chestH * 0.215, rt: stPecT * 1.12, n: [0.30, -0.05, 0.95], pow: 2.25, curve: 0.20, flatBack: 0.60, skew: -0.12 },
      { p: [cW * 0.80, chestH * 0.65, cD * 0.66], rw: chestH * 0.165, rt: stPecT * 1.00, n: [0.64, -0.04, 0.77], pow: 2.15, curve: 0.18, flatBack: 0.60 },
      { p: [shHalf * 0.96, chestH * 0.73, cD * 0.26], rw: chestH * 0.095, rt: stPecT * 0.76, n: [0.86, 0, 0.50], pow: 2.05, curve: 0.12, flatBack: 0.60 },
      { p: [shHalf * 1.04, chestH * 0.75, cD * 0.02], rw: chestH * 0.058, rt: stPecT * 0.48, n: [0.96, 0, 0.22], pow: 2.0, flatBack: 0.60 }
    ], sx, { lengthSegs: 12, radialSegs: 12 });

    // Female anatomical mammary contour overlying lower-lateral pectoralis (smooth classical female écorché)
    if (ap.bust > 0.08) {
      jb.addMirroredRibbon("muscle", [
        { p: [cW * 0.42, chestH * 0.72, cD * 0.88], rw: cW * 0.28, rt: cD * 0.18 * ap.bust, n: [0.22, 0.28, 0.94], pow: 2.0, flatBack: 0.70 },
        { p: [cW * 0.48, chestH * 0.54, cD * 0.96], rw: cW * 0.39, rt: cD * 0.36 * ap.bust, n: [0.28, -0.06, 0.96], pow: 2.0, flatBack: 0.65 },
        { p: [cW * 0.46, chestH * 0.38, cD * 0.89], rw: cW * 0.28, rt: cD * 0.22 * ap.bust, n: [0.24, -0.42, 0.87], pow: 2.0, flatBack: 0.70 }
      ], sx, { lengthSegs: 10, radialSegs: 12 });
    }

    // Upper Rectus Abdominis (epigastric top row nestled inside costal arch)
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.24, -0.016, wD * 0.90], rw: wW * 0.25, rt: wD * 0.14 * ap.abRelief, n: [0.16, 0, 1], pow: 2.15, curve: 0.14, flatBack: 0.65 },
      { p: [wW * 0.25, chestH * 0.16, cD * 0.84], rw: wW * 0.26, rt: wD * 0.16 * ap.abRelief, n: [0.16, 0, 1], pow: 2.15, curve: 0.16, flatBack: 0.65 },
      { p: [wW * 0.23, chestH * 0.35, cD * 0.79], rw: wW * 0.20, rt: wD * 0.10 * ap.abRelief, n: [0.14, 0.10, 0.98], pow: 2.1, curve: 0.14, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });

    // Serratus Anterior (4 flush interlocking digitations following the exact tapered ribcage barrel — zero protrusion!)
    const serSpecs = [
      { y0: 0.43, y1: 0.37, z0: 0.02, z1: 0.50, rxFrac: 0.84, w: 0.034 },
      { y0: 0.33, y1: 0.27, z0: 0.00, z1: 0.52, rxFrac: 0.80, w: 0.035 },
      { y0: 0.23, y1: 0.17, z0: 0.02, z1: 0.50, rxFrac: 0.76, w: 0.033 },
      { y0: 0.13, y1: 0.08, z0: 0.04, z1: 0.42, rxFrac: 0.72, w: 0.029 }
    ];
    for (const ss of serSpecs) {
      const xRib = Math.min(cW * ss.rxFrac, (wW + (cW - wW) * (ss.y0 / 0.50)) * 0.92);
      jb.addMirroredRibbon("muscle", [
        { p: [xRib * 0.95, chestH * ss.y0, cD * ss.z0], rw: chestH * ss.w * 0.80, rt: cW * 0.042 * R, n: [0.94, 0, -0.25], pow: 2.1, flatBack: 0.80 },
        { p: [xRib * 0.96, chestH * ((ss.y0 + ss.y1) * 0.5), cD * ((ss.z0 + ss.z1) * 0.48)], rw: chestH * ss.w, rt: cW * 0.048 * R, n: [0.92, 0, 0.38], pow: 2.1, flatBack: 0.78 },
        { p: [xRib * 0.76, chestH * ss.y1, cD * ss.z1], rw: chestH * ss.w * 0.72, rt: cW * 0.036 * R, n: [0.70, 0, 0.71], pow: 2.1, flatBack: 0.80 }
      ], sx, { lengthSegs: 6, radialSegs: 8 });
    }

    // --- Posterior Back: Trapezius (Graceful Neck-Shoulder Slope + Middle/Lower Kite Hood) ---
    // 1) Upper Trapezius — originates high along neck base and slopes smoothly down to acromion (no horizontal shelf!)
    jb.addMirroredRibbon("muscle", [
      { p: [neckR * 0.56, chestH * 1.18, -neckR * 0.74], rw: cD * 0.28, rt: cD * 0.18 * R, n: [0.32, 0.62, -0.72], pow: 2.05, curve: 0.16, flatBack: 0.60 },
      { p: [shHalf * 0.42, chestH * 1.03, -cD * 0.40], rw: cD * 0.38, rt: cD * 0.24 * R, n: [0.36, 0.72, -0.59], pow: 2.1, curve: 0.20, flatBack: 0.58 },
      { p: [shHalf * 0.78, chestH * 0.94, -cD * 0.20], rw: cD * 0.28, rt: cD * 0.18 * R, n: [0.46, 0.76, -0.46], pow: 2.1, curve: 0.16, flatBack: 0.60 },
      { p: [shHalf * 0.97, chestH * 0.90, -cD * 0.06], rw: cD * 0.18, rt: cD * 0.12 * R, n: [0.58, 0.74, -0.34], pow: 2.05, flatBack: 0.65 }
    ], sx, { lengthSegs: 10, radialSegs: 10 });

    // 2) Middle & Lower Trapezius (classic kite/diamond hood down to T12 V-tip)
    jb.addMirroredRibbon("muscle", [
      { p: [cW * 0.42, chestH * 0.88, -cD * 0.72], rw: cW * 0.40, rt: cD * 0.18 * R, n: [0.34, 0.24, -0.91], pow: 2.15, curve: 0.18, flatBack: 0.65 },
      { p: [cW * 0.34, chestH * 0.66, -cD * 0.84], rw: cW * 0.34, rt: cD * 0.18 * R, n: [0.26, 0.06, -0.96], pow: 2.2, curve: 0.16, flatBack: 0.65 },
      { p: [cW * 0.21, chestH * 0.40, -cD * 0.86], rw: cW * 0.24, rt: cD * 0.15 * R, n: [0.18, -0.04, -0.98], pow: 2.15, curve: 0.14, flatBack: 0.65 },
      { p: [cW * 0.06, chestH * 0.10, -cD * 0.82], rw: cW * 0.10, rt: cD * 0.09 * R, n: [0.08, -0.10, -0.99], pow: 2.05, flatBack: 0.70 }
    ], sx, { lengthSegs: 12, radialSegs: 10 });

    // Infraspinatus & Teres Minor (flush triangular pad below scapular spine)
    jb.addMirroredRibbon("muscle", [
      { p: [cW * 0.34, chestH * 0.64, -cD * 0.80], rw: chestH * 0.12, rt: cD * 0.16 * R, n: [0.28, -0.05, -0.96], pow: 2.1, curve: 0.14, flatBack: 0.65 },
      { p: [cW * 0.66, chestH * 0.70, -cD * 0.70], rw: chestH * 0.13, rt: cD * 0.19 * R, n: [0.54, 0.02, -0.84], pow: 2.1, curve: 0.16, flatBack: 0.60 },
      { p: [shHalf * 0.94, chestH * 0.77, -cD * 0.34], rw: chestH * 0.09, rt: cD * 0.14 * R, n: [0.80, 0.05, -0.60], pow: 2.05, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });

    // Teres Major (compact oblique cylinder bridging inferior scapula into posterior axilla)
    jb.addMirroredRibbon("muscle", [
      { p: [cW * 0.46, chestH * 0.50, -cD * 0.78], rw: chestH * 0.072, rt: cD * 0.15 * R, n: [0.40, -0.10, -0.91], pow: 2.05, flatBack: 0.60 },
      { p: [cW * 0.76, chestH * 0.60, -cD * 0.58], rw: chestH * 0.080, rt: cD * 0.18 * R, n: [0.70, -0.04, -0.71], pow: 2.05, flatBack: 0.60 },
      { p: [shHalf * 0.94, chestH * 0.71, -cD * 0.22], rw: chestH * 0.060, rt: cD * 0.13 * R, n: [0.90, 0, -0.42], pow: 2.0, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });

    // Latissimus Dorsi (broad sweeping V-taper fan hugging lower ribcage smoothly into posterior armpit!)
    const latT = cD * (ap.isMale ? 0.21 : (ap.isFemale ? 0.14 : 0.18));
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.42, -0.020, -wD * 0.80], rw: cW * 0.28, rt: latT * 0.72, n: [0.44, 0, -0.90], pow: 2.2, curve: 0.20, flatBack: 0.65 },
      { p: [cW * 0.64, chestH * 0.22, -cD * 0.68], rw: cW * 0.36, rt: latT * 0.96, n: [0.66, 0, -0.75], pow: 2.2, curve: 0.24, flatBack: 0.62 },
      { p: [cW * 0.84, chestH * 0.46, -cD * 0.44], rw: cW * 0.34, rt: latT * 1.08, n: [0.84, 0, -0.54], pow: 2.2, curve: 0.24, flatBack: 0.60 },
      { p: [shHalf * 0.90, chestH * 0.65, -cD * 0.24], rw: cW * 0.22, rt: latT * 0.90, n: [0.90, 0, -0.44], pow: 2.1, curve: 0.18, flatBack: 0.62 },
      { p: [shHalf * 0.98, chestH * 0.75, -cD * 0.06], rw: cW * 0.12, rt: latT * 0.56, n: [0.96, 0, -0.20], pow: 2.0, flatBack: 0.65 }
    ], sx, { lengthSegs: 12, radialSegs: 12 });

    // Thoracic Erector Spinae (paraspinal columns visible beneath lower trap/lat)
    jb.addMirroredRibbon("muscle", [
      { p: [wW * 0.34, -0.020, -wD * 0.78], rw: wW * 0.27, rt: cD * 0.19 * R, n: [0.30, 0, -0.95], pow: 2.1, flatBack: 0.65 },
      { p: [cW * 0.29, chestH * 0.26, -cD * 0.81], rw: cW * 0.25, rt: cD * 0.19 * R, n: [0.26, 0, -0.96], pow: 2.1, flatBack: 0.65 },
      { p: [cW * 0.25, chestH * 0.52, -cD * 0.80], rw: cW * 0.20, rt: cD * 0.15 * R, n: [0.22, 0, -0.97], pow: 2.1, flatBack: 0.68 }
    ], sx, { lengthSegs: 8, radialSegs: 10 });
  }

  jb.flush();
}

// ============================================================================
// 4. NECK & ANATOMICAL HEAD MUSCULATURE
// ============================================================================
export function addNeckAnatomy(head, mats, ctx) {
  const { neckH, neckR, shHalf, prop, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(head, mats, "head");
  const R = ap.relief;

  // Laryngeal prominence (Adam's apple) & Trachea column
  jb.addRibbon("bone", [
    { p: [0, -0.024, neckR * 0.74], rw: neckR * 0.26, rt: neckR * 0.20, n: [0, 0, 1], pow: 2.0, flatBack: 0.6 },
    { p: [0, neckH * 0.42, neckR * 0.84], rw: neckR * 0.30, rt: neckR * (ap.isMale ? 0.30 : 0.22), n: [0, 0.1, 1], pow: 1.9, flatBack: 0.6 },
    { p: [0, neckH * 0.86, neckR * 0.80], rw: neckR * 0.32, rt: neckR * 0.22, n: [0, -0.15, 1], pow: 2.0, flatBack: 0.6 }
  ], { lengthSegs: 8, radialSegs: 8 });

  // Nuchal Ligament / Cervical Spine midline
  jb.addRibbon("tendon", [
    { p: [0, -0.028, -neckR * 0.90], rw: neckR * 0.18, rt: neckR * 0.11, n: [0, 0, -1], pow: 2.1, flatBack: 0.7 },
    { p: [0, neckH * 0.55, -neckR * 0.86], rw: neckR * 0.16, rt: neckR * 0.10, n: [0, 0, -1], pow: 2.1, flatBack: 0.7 },
    { p: [0, neckH * 1.18, -neckR * 0.92], rw: neckR * 0.20, rt: neckR * 0.12, n: [0, 0, -1], pow: 2.1, flatBack: 0.7 }
  ], { lengthSegs: 8, radialSegs: 8 });

  for (const sx of [1, -1]) {
    // Sternocleidomastoid (SCM) — iconic V-strap from mastoid behind ear to suprasternal notch!
    jb.addMirroredRibbon("muscle", [
      { p: [neckR * 1.00, neckH * 1.24, -neckR * 0.26], rw: neckR * 0.32, rt: neckR * 0.23 * R, n: [0.92, 0.10, -0.36], pow: 2.0, flatBack: 0.55 },
      { p: [neckR * 0.86, neckH * 0.72, neckR * 0.24], rw: neckR * 0.36, rt: neckR * 0.28 * R, n: [0.80, 0, 0.60], pow: 2.0, flatBack: 0.50 },
      { p: [neckR * 0.56, neckH * 0.22, neckR * 0.76], rw: neckR * 0.30, rt: neckR * 0.23 * R, n: [0.52, -0.05, 0.85], pow: 2.0, flatBack: 0.55 },
      { p: [neckR * 0.20, -0.030, neckR * 1.10], rw: neckR * 0.20, rt: neckR * 0.16 * R, n: [0.20, -0.15, 0.97], pow: 2.0, flatBack: 0.60 }
    ], sx, { lengthSegs: 10, radialSegs: 10 });

    // SCM Clavicular Head
    jb.addMirroredRibbon("muscle", [
      { p: [neckR * 0.88, neckH * 0.70, neckR * 0.14], rw: neckR * 0.24, rt: neckR * 0.17 * R, n: [0.86, 0, 0.50], pow: 2.05, flatBack: 0.60 },
      { p: [neckR * 0.78, neckH * 0.20, neckR * 0.52], rw: neckR * 0.26, rt: neckR * 0.19 * R, n: [0.70, 0, 0.71], pow: 2.05, flatBack: 0.60 },
      { p: [neckR * 0.68, -0.028, neckR * 0.82], rw: neckR * 0.24, rt: neckR * 0.15 * R, n: [0.52, 0.10, 0.85], pow: 2.1, flatBack: 0.65 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });

    // Posterior-Lateral Neck Curtain (Upper Trapezius cervical fibers + Splenius Capitis / Levator Scapulae)
    jb.addMirroredRibbon("muscle", [
      { p: [neckR * 0.50, neckH * 1.28, -neckR * 0.80], rw: neckR * 0.44, rt: neckR * 0.24 * R, n: [0.46, 0.15, -0.87], pow: 2.05, curve: 0.14, flatBack: 0.60 },
      { p: [neckR * 0.74, neckH * 0.64, -neckR * 0.68], rw: neckR * 0.54, rt: neckR * 0.28 * R, n: [0.64, 0.18, -0.75], pow: 2.05, curve: 0.16, flatBack: 0.58 },
      { p: [Math.min(shHalf * 0.38, neckR * 1.40), -0.028, -neckR * 0.56], rw: neckR * 0.60, rt: neckR * 0.28 * R, n: [0.68, 0.48, -0.56], pow: 2.1, curve: 0.16, flatBack: 0.62 }
    ], sx, { lengthSegs: 10, radialSegs: 10 });

    // Subtle Facial / Cranial Landmarks (aligned with headMeshGroup at y = neckH * 0.88, z = 0.010)
    const H = prop.headH;
    const W = prop.headW * 0.5;
    const D = prop.headD * 0.5;
    const hy = neckH * 0.88;
    const hz = 0.010;

    // Masseter (jaw muscle plane)
    jb.addMirroredRibbon("muscle", [
      { p: [0.72 * W, hy + 0.41 * H, hz + 0.14 * D], rw: 0.16 * D, rt: 0.08 * W * R, n: [0.95, 0, 0.30], pow: 2.2, flatBack: 0.72 },
      { p: [0.68 * W, hy + 0.28 * H, hz + 0.12 * D], rw: 0.17 * D, rt: 0.10 * W * R, n: [0.95, -0.08, 0.30], pow: 2.2, flatBack: 0.72 },
      { p: [0.56 * W, hy + 0.17 * H, hz + 0.14 * D], rw: 0.14 * D, rt: 0.07 * W * R, n: [0.86, -0.25, 0.44], pow: 2.1, flatBack: 0.72 }
    ], sx, { lengthSegs: 6, radialSegs: 8 });

    // Brow Ridge (sits cleanly above eye guide line) & Zygomatic Arch
    jb.addMirroredRibbon("bone", [
      { p: [0.10 * W, hy + 0.64 * H, hz + 0.84 * D], rw: 0.026 * H, rt: 0.032 * D, n: [0.12, 0.12, 0.98], pow: 2.1, flatBack: 0.80 },
      { p: [0.52 * W, hy + 0.64 * H, hz + 0.70 * D], rw: 0.026 * H, rt: 0.032 * D, n: [0.48, 0.08, 0.87], pow: 2.1, flatBack: 0.80 },
      { p: [0.78 * W, hy + 0.58 * H, hz + 0.36 * D], rw: 0.022 * H, rt: 0.028 * D, n: [0.82, 0.02, 0.57], pow: 2.0, flatBack: 0.80 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });

    jb.addMirroredRibbon("bone", [
      { p: [0.46 * W, hy + 0.45 * H, hz + 0.66 * D], rw: 0.036 * H, rt: 0.052 * D, n: [0.56, 0.05, 0.83], pow: 2.1, flatBack: 0.75 },
      { p: [0.80 * W, hy + 0.46 * H, hz + 0.32 * D], rw: 0.032 * H, rt: 0.046 * W, n: [0.92, 0, 0.39], pow: 2.1, flatBack: 0.75 },
      { p: [0.85 * W, hy + 0.47 * H, hz - 0.02 * D], rw: 0.024 * H, rt: 0.038 * W, n: [1, 0, 0], pow: 2.0, flatBack: 0.75 }
    ], sx, { lengthSegs: 8, radialSegs: 8 });
  }

  jb.flush();
}

// ============================================================================
// 5. UPPER ARM (DELTOID 3 HEADS, BICEPS, BRACHIALIS, TRICEPS HORSESHOE)
// ============================================================================
export function addUpperArmAnatomy(shoulder, mats, ctx, side) {
  const sign = side === "l" ? 1 : -1;
  const { shR, uR, uLen, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(shoulder, mats, side + "Shoulder");
  const R = ap.relief;

  // --- DELTOID (3 overlapping heads forming a full sculptural shoulder cap tapering to deltoid tuberosity) ---
  const dTubY = -uLen * 0.44;
  const dTubX = uR * 0.84;

  // 1) Lateral (Acromial) Deltoid Head — dominant teardrop cap
  jb.addMirroredRibbon("muscle", [
    { p: [-shR * 0.06, shR * 0.84, 0], rw: shR * 0.52, rt: shR * 0.32 * R, n: [0.28, 0.96, 0], pow: 2.1, curve: 0.20, flatBack: 0.55 },
    { p: [shR * 0.68, shR * 0.30, 0], rw: shR * 0.68, rt: shR * 0.46 * R, n: [0.90, 0.42, 0], pow: 2.15, curve: 0.24, flatBack: 0.52 },
    { p: [uR * 0.92, -uLen * 0.16, 0], rw: shR * 0.56, rt: shR * 0.40 * R, n: [1, 0, 0], pow: 2.1, curve: 0.20, flatBack: 0.52 },
    { p: [dTubX, dTubY, 0], rw: uR * 0.24, rt: uR * 0.18 * R, n: [1, -0.15, 0], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 12, radialSegs: 12 });

  // 2) Anterior (Clavicular) Deltoid Head — overlaps lateral clavicle & deltopectoral groove seamlessly
  jb.addMirroredRibbon("muscle", [
    { p: [-shR * 0.38, shR * 0.70, shR * 0.48], rw: shR * 0.40, rt: shR * 0.28 * R, n: [0.12, 0.58, 0.81], pow: 2.1, curve: 0.16, flatBack: 0.55 },
    { p: [shR * 0.36, shR * 0.14, shR * 0.68], rw: shR * 0.48, rt: shR * 0.36 * R, n: [0.48, 0.14, 0.86], pow: 2.1, curve: 0.18, flatBack: 0.52 },
    { p: [uR * 0.72, -uLen * 0.20, uR * 0.50], rw: shR * 0.38, rt: shR * 0.28 * R, n: [0.76, 0, 0.65], pow: 2.05, curve: 0.14, flatBack: 0.55 },
    { p: [dTubX, dTubY, uR * 0.12], rw: uR * 0.20, rt: uR * 0.14 * R, n: [0.95, -0.10, 0.28], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  // 3) Posterior (Spinal) Deltoid Head — bridges scapular spine smoothly over rear shoulder
  jb.addMirroredRibbon("muscle", [
    { p: [-shR * 0.38, shR * 0.62, -shR * 0.56], rw: shR * 0.42, rt: shR * 0.28 * R, n: [0.12, 0.44, -0.89], pow: 2.1, curve: 0.16, flatBack: 0.55 },
    { p: [shR * 0.38, shR * 0.12, -shR * 0.72], rw: shR * 0.48, rt: shR * 0.36 * R, n: [0.50, 0.12, -0.86], pow: 2.1, curve: 0.18, flatBack: 0.52 },
    { p: [uR * 0.74, -uLen * 0.20, -uR * 0.52], rw: shR * 0.38, rt: shR * 0.28 * R, n: [0.76, 0, -0.65], pow: 2.05, curve: 0.14, flatBack: 0.55 },
    { p: [dTubX, dTubY, -uR * 0.12], rw: uR * 0.20, rt: uR * 0.14 * R, n: [0.95, -0.10, -0.28], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  // --- BICEPS BRACHII (Long Head + Short Head + Distal Tendon) ---
  jb.addMirroredRibbon("muscle", [
    { p: [uR * 0.24, -uLen * 0.16, uR * 0.50], rw: uR * 0.36, rt: uR * 0.30 * R, n: [0.28, 0, 0.96], pow: 2.0, flatBack: 0.50 },
    { p: [uR * 0.25, -uLen * 0.46, uR * 0.62], rw: uR * 0.46, rt: uR * 0.46 * R, n: [0.26, 0, 0.96], pow: 2.0, flatBack: 0.45 },
    { p: [uR * 0.18, -uLen * 0.74, uR * 0.56], rw: uR * 0.40, rt: uR * 0.38 * R, n: [0.20, 0, 0.98], pow: 2.0, flatBack: 0.50 },
    { p: [uR * 0.04, -uLen * 0.96, uR * 0.38], rw: uR * 0.20, rt: uR * 0.16 * R, n: [0.10, 0, 0.99], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [-uR * 0.24, -uLen * 0.14, uR * 0.44], rw: uR * 0.36, rt: uR * 0.30 * R, n: [-0.30, 0, 0.95], pow: 2.0, flatBack: 0.50 },
    { p: [-uR * 0.25, -uLen * 0.48, uR * 0.58], rw: uR * 0.44, rt: uR * 0.44 * R, n: [-0.30, 0, 0.95], pow: 2.0, flatBack: 0.45 },
    { p: [-uR * 0.18, -uLen * 0.76, uR * 0.52], rw: uR * 0.36, rt: uR * 0.34 * R, n: [-0.22, 0, 0.97], pow: 2.0, flatBack: 0.50 },
    { p: [-uR * 0.04, -uLen * 0.96, uR * 0.36], rw: uR * 0.18, rt: uR * 0.14 * R, n: [-0.10, 0, 0.99], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("tendon", [
    { p: [0, -uLen * 0.80, uR * 0.50], rw: uR * 0.22, rt: uR * 0.12, n: [0, 0, 1], pow: 2.1, flatBack: 0.70 },
    { p: [0, -uLen * 1.02, uR * 0.34], rw: uR * 0.16, rt: uR * 0.10, n: [0, 0, 1], pow: 2.0, flatBack: 0.70 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // --- BRACHIALIS (lateral wedge between deltoid insertion, biceps & triceps) ---
  jb.addMirroredRibbon("muscle", [
    { p: [uR * 0.64, -uLen * 0.38, uR * 0.10], rw: uR * 0.34, rt: uR * 0.24 * R, n: [0.96, 0, 0.26], pow: 2.05, flatBack: 0.55 },
    { p: [uR * 0.70, -uLen * 0.66, uR * 0.14], rw: uR * 0.42, rt: uR * 0.34 * R, n: [0.96, 0, 0.26], pow: 2.1, flatBack: 0.52 },
    { p: [uR * 0.58, -uLen * 0.96, uR * 0.12], rw: uR * 0.32, rt: uR * 0.22 * R, n: [0.96, 0, 0.26], pow: 2.05, flatBack: 0.58 }
  ], sign, { lengthSegs: 8, radialSegs: 10 });

  // --- CORACOBRACHIALIS ---
  jb.addMirroredRibbon("muscle", [
    { p: [-uR * 0.56, -uLen * 0.08, uR * 0.06], rw: uR * 0.32, rt: uR * 0.26 * R, n: [-0.98, 0, 0.18], pow: 2.05, flatBack: 0.55 },
    { p: [-uR * 0.62, -uLen * 0.36, uR * 0.04], rw: uR * 0.34, rt: uR * 0.28 * R, n: [-0.98, 0, 0.14], pow: 2.05, flatBack: 0.55 },
    { p: [-uR * 0.52, -uLen * 0.66, 0], rw: uR * 0.22, rt: uR * 0.16 * R, n: [-1, 0, 0], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 8, radialSegs: 8 });

  // --- TRICEPS BRACHII (Lateral Head + Long Head + Medial Head + Flat Horseshoe Tendon) ---
  jb.addMirroredRibbon("muscle", [
    { p: [uR * 0.52, -uLen * 0.18, -uR * 0.44], rw: uR * 0.38, rt: uR * 0.32 * R, n: [0.68, 0, -0.73], pow: 2.05, flatBack: 0.52 },
    { p: [uR * 0.54, -uLen * 0.42, -uR * 0.60], rw: uR * 0.46, rt: uR * 0.44 * R, n: [0.62, 0, -0.78], pow: 2.1, flatBack: 0.48 },
    { p: [uR * 0.34, -uLen * 0.68, -uR * 0.62], rw: uR * 0.38, rt: uR * 0.30 * R, n: [0.38, 0, -0.92], pow: 2.1, flatBack: 0.55 }
  ], sign, { lengthSegs: 9, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [-uR * 0.38, -uLen * 0.12, -uR * 0.46], rw: uR * 0.40, rt: uR * 0.34 * R, n: [-0.52, 0, -0.85], pow: 2.05, flatBack: 0.52 },
    { p: [-uR * 0.38, -uLen * 0.44, -uR * 0.64], rw: uR * 0.48, rt: uR * 0.46 * R, n: [-0.46, 0, -0.89], pow: 2.1, flatBack: 0.48 },
    { p: [-uR * 0.24, -uLen * 0.72, -uR * 0.60], rw: uR * 0.38, rt: uR * 0.30 * R, n: [-0.32, 0, -0.95], pow: 2.1, flatBack: 0.55 }
  ], sign, { lengthSegs: 9, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [-uR * 0.46, -uLen * 0.60, -uR * 0.32], rw: uR * 0.30, rt: uR * 0.26 * R, n: [-0.78, 0, -0.62], pow: 2.05, flatBack: 0.55 },
    { p: [-uR * 0.48, -uLen * 0.82, -uR * 0.34], rw: uR * 0.34, rt: uR * 0.28 * R, n: [-0.76, 0, -0.65], pow: 2.05, flatBack: 0.55 },
    { p: [-uR * 0.34, -uLen * 0.98, -uR * 0.36], rw: uR * 0.24, rt: uR * 0.18 * R, n: [-0.62, 0, -0.78], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 7, radialSegs: 8 });

  jb.addMirroredRibbon("tendon", [
    { p: [0, -uLen * 0.52, -uR * 0.62], rw: uR * 0.34, rt: uR * 0.14, n: [0, 0, -1], pow: 2.4, curve: 0.12, flatBack: 0.70 },
    { p: [0, -uLen * 0.76, -uR * 0.68], rw: uR * 0.42, rt: uR * 0.16, n: [0, 0, -1], pow: 2.4, curve: 0.14, flatBack: 0.70 },
    { p: [0, -uLen * 1.01, -uR * 0.64], rw: uR * 0.32, rt: uR * 0.14, n: [0, 0, -1], pow: 2.2, flatBack: 0.70 }
  ], sign, { lengthSegs: 8, radialSegs: 10 });

  // Humeral Epicondyles
  jb.addBlob("bone", [sign * uR * 0.72, -uLen * 0.97, -uR * 0.04], [uR * 0.22, uR * 0.24, uR * 0.22], null, 8, 6);
  jb.addBlob("bone", [-sign * uR * 0.76, -uLen * 0.97, -uR * 0.08], [uR * 0.26, uR * 0.26, uR * 0.24], null, 8, 6);

  jb.flush();
}

// ============================================================================
// 6. FOREARM (BRACHIORADIALIS SPIRAL, EXTENSORS, FLEXORS, ULNAR CREST)
// ============================================================================
export function addForearmAnatomy(elbow, mats, ctx, side) {
  const sign = side === "l" ? 1 : -1;
  const { elR, lLen, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(elbow, mats, side + "Elbow");
  const R = ap.relief;

  // Olecranon & Subcutaneous Ulnar Border (straight posterior-pinky edge)
  jb.addBlob("bone", [0, 0.004, -elR * 0.84], [elR * 0.40, elR * 0.44, elR * 0.34], null, 10, 8);
  jb.addMirroredRibbon("bone", [
    { p: [0, -lLen * 0.04, -elR * 0.82], rw: elR * 0.24, rt: elR * 0.13, n: [0, 0, -1], pow: 2.1, flatBack: 0.70 },
    { p: [elR * 0.04, -lLen * 0.46, -elR * 0.74], rw: elR * 0.16, rt: elR * 0.11, n: [0.06, 0, -1], pow: 2.1, flatBack: 0.70 },
    { p: [elR * 0.10, -lLen * 0.98, -elR * 0.60], rw: elR * 0.18, rt: elR * 0.14, n: [0.24, 0, -0.97], pow: 2.0, flatBack: 0.65 }
  ], sign, { lengthSegs: 10, radialSegs: 8 });

  // 1. Brachioradialis (lateral elbow -> spirals forward onto thumb/+Z side of forearm)
  jb.addMirroredRibbon("muscle", [
    { p: [elR * 0.68, lLen * 0.06, elR * 0.16], rw: elR * 0.36, rt: elR * 0.26 * R, n: [0.90, 0.10, 0.42], pow: 2.05, flatBack: 0.55 },
    { p: [elR * 0.68, -lLen * 0.18, elR * 0.58], rw: elR * 0.48, rt: elR * 0.44 * R, n: [0.70, 0, 0.71], pow: 2.05, flatBack: 0.50 },
    { p: [elR * 0.40, -lLen * 0.46, elR * 0.68], rw: elR * 0.38, rt: elR * 0.34 * R, n: [0.46, 0, 0.89], pow: 2.05, flatBack: 0.52 },
    { p: [elR * 0.14, -lLen * 0.76, elR * 0.64], rw: elR * 0.24, rt: elR * 0.18 * R, n: [0.18, 0, 0.98], pow: 2.05, flatBack: 0.58 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("tendon", [
    { p: [elR * 0.16, -lLen * 0.70, elR * 0.64], rw: elR * 0.22, rt: elR * 0.12, n: [0.20, 0, 0.98], pow: 2.2, flatBack: 0.70 },
    { p: [elR * 0.04, -lLen * 1.01, elR * 0.58], rw: elR * 0.20, rt: elR * 0.12, n: [0.06, 0, 1], pow: 2.2, flatBack: 0.70 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // 2. Dorsal Extensor Group (+sign*X to -Z)
  jb.addMirroredRibbon("muscle", [
    { p: [elR * 0.74, 0.01, -elR * 0.10], rw: elR * 0.44, rt: elR * 0.32 * R, n: [0.98, 0, -0.18], pow: 2.1, flatBack: 0.52 },
    { p: [elR * 0.78, -lLen * 0.28, -elR * 0.06], rw: elR * 0.50, rt: elR * 0.40 * R, n: [0.99, 0, -0.10], pow: 2.1, flatBack: 0.50 },
    { p: [elR * 0.60, -lLen * 0.58, -elR * 0.04], rw: elR * 0.38, rt: elR * 0.28 * R, n: [0.99, 0, -0.06], pow: 2.1, flatBack: 0.55 },
    { p: [elR * 0.44, -lLen * 0.84, 0], rw: elR * 0.26, rt: elR * 0.16 * R, n: [1, 0, 0], pow: 2.1, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [elR * 0.46, -lLen * 0.04, -elR * 0.58], rw: elR * 0.32, rt: elR * 0.24 * R, n: [0.60, 0, -0.80], pow: 2.05, flatBack: 0.55 },
    { p: [elR * 0.46, -lLen * 0.36, -elR * 0.60], rw: elR * 0.34, rt: elR * 0.26 * R, n: [0.60, 0, -0.80], pow: 2.05, flatBack: 0.55 },
    { p: [elR * 0.34, -lLen * 0.72, -elR * 0.54], rw: elR * 0.24, rt: elR * 0.18 * R, n: [0.50, 0, -0.86], pow: 2.05, flatBack: 0.60 }
  ], sign, { lengthSegs: 8, radialSegs: 8 });

  jb.addMirroredRibbon("tendon", [
    { p: [elR * 0.44, -lLen * 0.72, -elR * 0.08], rw: elR * 0.36, rt: elR * 0.12, n: [0.98, 0, -0.18], pow: 2.3, flatBack: 0.70 },
    { p: [elR * 0.38, -lLen * 1.01, -elR * 0.04], rw: elR * 0.34, rt: elR * 0.12, n: [0.99, 0, -0.10], pow: 2.3, flatBack: 0.70 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // 3. Flexor-Pronator Group (-sign*X)
  jb.addMirroredRibbon("muscle", [
    { p: [-elR * 0.68, 0.01, elR * 0.18], rw: elR * 0.32, rt: elR * 0.24 * R, n: [-0.92, 0, 0.38], pow: 2.05, flatBack: 0.55 },
    { p: [-elR * 0.32, -lLen * 0.24, elR * 0.62], rw: elR * 0.36, rt: elR * 0.26 * R, n: [-0.46, 0, 0.89], pow: 2.05, flatBack: 0.55 },
    { p: [elR * 0.04, -lLen * 0.44, elR * 0.64], rw: elR * 0.24, rt: elR * 0.16 * R, n: [0.06, 0, 1], pow: 2.05, flatBack: 0.60 }
  ], sign, { lengthSegs: 8, radialSegs: 8 });

  jb.addMirroredRibbon("muscle", [
    { p: [-elR * 0.72, 0.00, -elR * 0.14], rw: elR * 0.48, rt: elR * 0.34 * R, n: [-0.96, 0, -0.26], pow: 2.1, curve: 0.16, flatBack: 0.52 },
    { p: [-elR * 0.76, -lLen * 0.30, -elR * 0.16], rw: elR * 0.56, rt: elR * 0.44 * R, n: [-0.96, 0, -0.26], pow: 2.1, curve: 0.18, flatBack: 0.50 },
    { p: [-elR * 0.60, -lLen * 0.60, -elR * 0.12], rw: elR * 0.42, rt: elR * 0.30 * R, n: [-0.96, 0, -0.24], pow: 2.1, curve: 0.14, flatBack: 0.55 },
    { p: [-elR * 0.42, -lLen * 0.84, -elR * 0.08], rw: elR * 0.28, rt: elR * 0.16 * R, n: [-0.98, 0, -0.16], pow: 2.1, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("tendon", [
    { p: [-elR * 0.44, -lLen * 0.72, 0], rw: elR * 0.38, rt: elR * 0.12, n: [-1, 0, 0], pow: 2.3, flatBack: 0.70 },
    { p: [-elR * 0.38, -lLen * 1.01, 0], rw: elR * 0.36, rt: elR * 0.12, n: [-1, 0, 0], pow: 2.3, flatBack: 0.70 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  jb.flush();
}

// ============================================================================
// 7. THIGH (QUADRICEPS, SARTORIUS, IT BAND, ADDUCTORS, HAMSTRINGS, PATELLA)
// ============================================================================
export function addThighAnatomy(hip, mats, ctx, side) {
  const sign = side === "l" ? 1 : -1;
  const { tR, tLen, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(hip, mats, side + "Hip");
  const R = ap.relief;

  // 1. Rectus Femoris (central anterior quad spindle -> flat quadriceps tendon)
  jb.addMirroredRibbon("muscle", [
    { p: [tR * 0.10, -tLen * 0.02, tR * 0.68], rw: tR * 0.34, rt: tR * 0.28 * R, n: [0.12, 0, 0.99], pow: 2.05, flatBack: 0.52 },
    { p: [tR * 0.08, -tLen * 0.34, tR * 0.84], rw: tR * 0.48, rt: tR * 0.44 * R, n: [0.08, 0, 1], pow: 2.08, flatBack: 0.48 },
    { p: [tR * 0.02, -tLen * 0.66, tR * 0.78], rw: tR * 0.40, rt: tR * 0.34 * R, n: [0.02, 0, 1], pow: 2.1, flatBack: 0.52 },
    { p: [0, -tLen * 0.86, tR * 0.66], rw: tR * 0.26, rt: tR * 0.18 * R, n: [0, 0, 1], pow: 2.1, flatBack: 0.60 }
  ], sign, { lengthSegs: 12, radialSegs: 12 });

  jb.addMirroredRibbon("tendon", [
    { p: [0, -tLen * 0.74, tR * 0.72], rw: tR * 0.30, rt: tR * 0.11, n: [0, 0, 1], pow: 2.3, flatBack: 0.72 },
    { p: [0, -tLen * 0.96, tR * 0.66], rw: tR * 0.26, rt: tR * 0.11, n: [0, 0, 1], pow: 2.3, flatBack: 0.72 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // 2. Vastus Lateralis (sweeping outer thigh curve — peak sits HIGHER than vastus medialis)
  jb.addMirroredRibbon("muscle", [
    { p: [tR * 0.74, -tLen * 0.06, tR * 0.14], rw: tR * 0.48, rt: tR * 0.34 * R, n: [0.96, 0, 0.28], pow: 2.1, curve: 0.18, flatBack: 0.52 },
    { p: [tR * 0.76, -tLen * 0.36, tR * 0.24], rw: tR * 0.60, rt: tR * 0.46 * R, n: [0.92, 0, 0.38], pow: 2.15, curve: 0.20, flatBack: 0.48 },
    { p: [tR * 0.62, -tLen * 0.68, tR * 0.30], rw: tR * 0.50, rt: tR * 0.38 * R, n: [0.84, 0, 0.54], pow: 2.15, curve: 0.18, flatBack: 0.52 },
    { p: [tR * 0.44, -tLen * 0.92, tR * 0.40], rw: tR * 0.28, rt: tR * 0.22 * R, n: [0.68, 0, 0.73], pow: 2.05, flatBack: 0.60 }
  ], sign, { lengthSegs: 12, radialSegs: 12 });

  // 3. Iliotibial (IT) Band — flush planar lateral strap (never proud/floating)
  jb.addMirroredRibbon("tendon", [
    { p: [tR * 0.90, -tLen * 0.04, tR * 0.04], rw: tR * 0.24, rt: tR * 0.065, n: [1, 0, 0.06], pow: 2.4, flatBack: 0.80 },
    { p: [tR * 0.91, -tLen * 0.44, tR * 0.02], rw: tR * 0.22, rt: tR * 0.060, n: [1, 0, 0.04], pow: 2.4, flatBack: 0.80 },
    { p: [tR * 0.74, -tLen * 0.82, tR * 0.04], rw: tR * 0.18, rt: tR * 0.055, n: [1, 0, 0.06], pow: 2.4, flatBack: 0.80 },
    { p: [tR * 0.62, -tLen * 1.00, tR * 0.10], rw: tR * 0.14, rt: tR * 0.050, n: [0.98, 0, 0.18], pow: 2.3, flatBack: 0.80 }
  ], sign, { lengthSegs: 10, radialSegs: 8 });

  // 4. Vastus Medialis (iconic lower inner-front teardrop muscle hugging medial knee!)
  jb.addMirroredRibbon("muscle", [
    { p: [-tR * 0.46, -tLen * 0.46, tR * 0.54], rw: tR * 0.30, rt: tR * 0.24 * R, n: [-0.58, 0, 0.81], pow: 2.05, flatBack: 0.55 },
    { p: [-tR * 0.50, -tLen * 0.70, tR * 0.52], rw: tR * 0.42, rt: tR * 0.40 * R, n: [-0.64, 0, 0.77], pow: 2.05, flatBack: 0.50 },
    { p: [-tR * 0.42, -tLen * 0.86, tR * 0.52], rw: tR * 0.36, rt: tR * 0.34 * R, n: [-0.56, -0.10, 0.82], pow: 2.05, flatBack: 0.52 },
    { p: [-tR * 0.24, -tLen * 0.96, tR * 0.54], rw: tR * 0.20, rt: tR * 0.16 * R, n: [-0.36, -0.15, 0.92], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  // 5. Sartorius (S-curve diagonal strap framing the femoral triangle -> inner knee)
  jb.addMirroredRibbon("muscle", [
    { p: [tR * 0.46, 0.014, tR * 0.64], rw: tR * 0.16, rt: tR * 0.13 * R, n: [0.46, 0.05, 0.89], pow: 2.1, flatBack: 0.65 },
    { p: [-tR * 0.10, -tLen * 0.26, tR * 0.78], rw: tR * 0.18, rt: tR * 0.14 * R, n: [-0.14, 0, 0.99], pow: 2.1, flatBack: 0.65 },
    { p: [-tR * 0.56, -tLen * 0.54, tR * 0.44], rw: tR * 0.18, rt: tR * 0.14 * R, n: [-0.74, 0, 0.67], pow: 2.1, flatBack: 0.65 },
    { p: [-tR * 0.68, -tLen * 0.84, -tR * 0.04], rw: tR * 0.15, rt: tR * 0.12 * R, n: [-1, 0, -0.06], pow: 2.05, flatBack: 0.65 },
    { p: [-tR * 0.56, -tLen * 1.00, tR * 0.08], rw: tR * 0.12, rt: tR * 0.09 * R, n: [-0.98, 0, 0.16], pow: 2.05, flatBack: 0.70 }
  ], sign, { lengthSegs: 14, radialSegs: 8 });

  // 6. Adductor Group + Gracilis
  jb.addMirroredRibbon("muscle", [
    { p: [-tR * 0.64, -tLen * 0.04, tR * 0.10], rw: tR * 0.56, rt: tR * 0.36 * R, n: [-0.98, 0, 0.18], pow: 2.1, curve: 0.20, flatBack: 0.55 },
    { p: [-tR * 0.66, -tLen * 0.26, tR * 0.04], rw: tR * 0.54, rt: tR * 0.38 * R, n: [-1, 0, 0.08], pow: 2.1, curve: 0.20, flatBack: 0.52 },
    { p: [-tR * 0.56, -tLen * 0.54, -tR * 0.04], rw: tR * 0.38, rt: tR * 0.28 * R, n: [-1, 0, -0.06], pow: 2.05, curve: 0.14, flatBack: 0.55 },
    { p: [-tR * 0.48, -tLen * 0.76, -tR * 0.08], rw: tR * 0.22, rt: tR * 0.16 * R, n: [-0.98, 0, -0.14], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [-tR * 0.74, -tLen * 0.14, -tR * 0.14], rw: tR * 0.22, rt: tR * 0.16 * R, n: [-0.98, 0, -0.18], pow: 2.05, flatBack: 0.58 },
    { p: [-tR * 0.72, -tLen * 0.54, -tR * 0.20], rw: tR * 0.20, rt: tR * 0.16 * R, n: [-0.96, 0, -0.26], pow: 2.05, flatBack: 0.58 },
    { p: [-tR * 0.62, -tLen * 0.94, -tR * 0.22], rw: tR * 0.14, rt: tR * 0.11 * R, n: [-0.94, 0, -0.34], pow: 2.0, flatBack: 0.62 }
  ], sign, { lengthSegs: 10, radialSegs: 8 });

  // 7. Hamstrings (Biceps Femoris + Semitendinosus/Semimembranosus -> flanking popliteal hollow)
  jb.addMirroredRibbon("muscle", [
    { p: [tR * 0.26, -tLen * 0.04, -tR * 0.70], rw: tR * 0.44, rt: tR * 0.34 * R, n: [0.34, 0, -0.94], pow: 2.1, flatBack: 0.52 },
    { p: [tR * 0.34, -tLen * 0.42, -tR * 0.76], rw: tR * 0.48, rt: tR * 0.40 * R, n: [0.40, 0, -0.92], pow: 2.1, flatBack: 0.50 },
    { p: [tR * 0.40, -tLen * 0.74, -tR * 0.60], rw: tR * 0.36, rt: tR * 0.28 * R, n: [0.54, 0, -0.84], pow: 2.05, flatBack: 0.55 },
    { p: [tR * 0.48, -tLen * 0.98, -tR * 0.34], rw: tR * 0.20, rt: tR * 0.16 * R, n: [0.76, 0, -0.65], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("muscle", [
    { p: [-tR * 0.28, -tLen * 0.04, -tR * 0.70], rw: tR * 0.44, rt: tR * 0.34 * R, n: [-0.36, 0, -0.93], pow: 2.1, flatBack: 0.52 },
    { p: [-tR * 0.34, -tLen * 0.42, -tR * 0.76], rw: tR * 0.48, rt: tR * 0.40 * R, n: [-0.42, 0, -0.91], pow: 2.1, flatBack: 0.50 },
    { p: [-tR * 0.40, -tLen * 0.74, -tR * 0.60], rw: tR * 0.36, rt: tR * 0.28 * R, n: [-0.54, 0, -0.84], pow: 2.05, flatBack: 0.55 },
    { p: [-tR * 0.46, -tLen * 0.98, -tR * 0.36], rw: tR * 0.20, rt: tR * 0.16 * R, n: [-0.74, 0, -0.67], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  // 8. Patella (Shield Kneecap seated snugly on anterior knee joint) & Femoral Condyles
  jb.addRibbon("bone", [
    { p: [0, -tLen * 0.93, tR * 0.60], rw: tR * 0.24, rt: tR * 0.13, n: [0, 0.12, 0.99], pow: 2.15, flatBack: 0.70 },
    { p: [0, -tLen * 0.98, tR * 0.66], rw: tR * 0.27, rt: tR * 0.18, n: [0, 0, 1], pow: 2.15, flatBack: 0.65 },
    { p: [0, -tLen * 1.03, tR * 0.60], rw: tR * 0.15, rt: tR * 0.12, n: [0, -0.20, 0.98], pow: 2.05, flatBack: 0.70 }
  ], { lengthSegs: 6, radialSegs: 10 });

  jb.addBlob("bone", [sign * tR * 0.56, -tLen * 0.98, tR * 0.04], [tR * 0.18, tR * 0.24, tR * 0.24], null, 8, 6);
  jb.addBlob("bone", [-sign * tR * 0.58, -tLen * 0.98, tR * 0.06], [tR * 0.20, tR * 0.26, tR * 0.26], null, 8, 6);

  jb.flush();
}

// ============================================================================
// 8. LOWER LEG / SHIN & CALF (TIBIAL CREST, TIBIALIS ANT, PERONEALS, GASTROCNEMIUS, SOLEUS, ACHILLES)
// ============================================================================
export function addShinAnatomy(knee, mats, ctx, side) {
  const sign = side === "l" ? 1 : -1;
  const { knR, sLen, body, chibi } = ctx;
  const ap = getAnatomyProfile(body, chibi);
  const jb = createJointBuilder(knee, mats, side + "Knee");
  const R = ap.relief;

  // 1. Patellar Ligament (tucked flush on anterior tibia so knee flexion stays seamless) & Tibial Crest
  jb.addMirroredRibbon("tendon", [
    { p: [0, -sLen * 0.02, knR * 0.80], rw: knR * 0.24, rt: knR * 0.11, n: [0, 0, 1], pow: 2.2, flatBack: 0.72 },
    { p: [0, -sLen * 0.11, knR * 0.84], rw: knR * 0.22, rt: knR * 0.13, n: [0, 0, 1], pow: 2.1, flatBack: 0.68 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // Subcutaneous Anterior Tibial Crest descending gently medially to medial malleolus
  jb.addMirroredRibbon("bone", [
    { p: [0, -sLen * 0.09, knR * 0.82], rw: knR * 0.26, rt: knR * 0.18, n: [0, 0, 1], pow: 2.05, flatBack: 0.65 },
    { p: [-knR * 0.08, -sLen * 0.34, knR * 0.78], rw: knR * 0.20, rt: knR * 0.15, n: [-0.24, 0, 0.97], pow: 1.9, flatBack: 0.65 },
    { p: [-knR * 0.16, -sLen * 0.66, knR * 0.64], rw: knR * 0.18, rt: knR * 0.14, n: [-0.36, 0, 0.93], pow: 1.9, flatBack: 0.65 },
    { p: [-knR * 0.32, -sLen * 0.99, knR * 0.38], rw: knR * 0.22, rt: knR * 0.16, n: [-0.66, 0, 0.75], pow: 2.0, flatBack: 0.65 }
  ], sign, { lengthSegs: 12, radialSegs: 8 });

  // Fibular Head bony landmark
  jb.addBlob("bone", [sign * knR * 0.80, -sLen * 0.10, -knR * 0.14], [knR * 0.20, knR * 0.22, knR * 0.22], null, 8, 6);

  // 2. Tibialis Anterior
  jb.addMirroredRibbon("muscle", [
    { p: [knR * 0.38, -sLen * 0.10, knR * 0.64], rw: knR * 0.36, rt: knR * 0.28 * R, n: [0.46, 0, 0.89], pow: 2.05, flatBack: 0.52 },
    { p: [knR * 0.40, -sLen * 0.34, knR * 0.72], rw: knR * 0.44, rt: knR * 0.36 * R, n: [0.48, 0, 0.88], pow: 2.05, flatBack: 0.50 },
    { p: [knR * 0.24, -sLen * 0.64, knR * 0.64], rw: knR * 0.32, rt: knR * 0.24 * R, n: [0.34, 0, 0.94], pow: 2.05, flatBack: 0.55 },
    { p: [-knR * 0.04, -sLen * 0.86, knR * 0.56], rw: knR * 0.18, rt: knR * 0.14 * R, n: [-0.06, 0, 1], pow: 2.0, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.addMirroredRibbon("tendon", [
    { p: [knR * 0.04, -sLen * 0.74, knR * 0.58], rw: knR * 0.22, rt: knR * 0.12, n: [0.08, 0, 1], pow: 2.2, flatBack: 0.70 },
    { p: [-knR * 0.08, -sLen * 1.03, knR * 0.56], rw: knR * 0.22, rt: knR * 0.12, n: [-0.14, 0, 0.99], pow: 2.2, flatBack: 0.70 }
  ], sign, { lengthSegs: 6, radialSegs: 8 });

  // 3. Peroneus Longus / Brevis & Extensor Digitorum Longus (outer shin column)
  jb.addMirroredRibbon("muscle", [
    { p: [knR * 0.76, -sLen * 0.10, 0], rw: knR * 0.36, rt: knR * 0.26 * R, n: [1, 0, 0], pow: 2.05, flatBack: 0.52 },
    { p: [knR * 0.80, -sLen * 0.38, -knR * 0.04], rw: knR * 0.40, rt: knR * 0.30 * R, n: [1, 0, -0.06], pow: 2.05, flatBack: 0.52 },
    { p: [knR * 0.64, -sLen * 0.70, -knR * 0.12], rw: knR * 0.30, rt: knR * 0.22 * R, n: [0.98, 0, -0.18], pow: 2.05, flatBack: 0.58 },
    { p: [knR * 0.52, -sLen * 0.98, -knR * 0.18], rw: knR * 0.18, rt: knR * 0.14 * R, n: [0.94, 0, -0.34], pow: 2.05, flatBack: 0.62 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  // 4. Gastrocnemius (Asymmetric Heart-Shaped Calf Heads: Lateral HIGHER, Medial LOWER & FULLER!)
  jb.addMirroredRibbon("muscle", [
    { p: [knR * 0.34, -sLen * 0.04, -knR * 0.58], rw: knR * 0.36, rt: knR * 0.26 * R, n: [0.46, 0.08, -0.88], pow: 2.05, flatBack: 0.52 },
    { p: [knR * 0.44, -sLen * 0.24, -knR * 0.84], rw: knR * 0.50, rt: knR * 0.48 * R, n: [0.44, 0, -0.90], pow: 2.05, flatBack: 0.48 },
    { p: [knR * 0.36, -sLen * 0.40, -knR * 0.82], rw: knR * 0.42, rt: knR * 0.38 * R, n: [0.38, -0.10, -0.92], pow: 2.1, flatBack: 0.52 },
    { p: [knR * 0.20, -sLen * 0.50, -knR * 0.68], rw: knR * 0.24, rt: knR * 0.18 * R, n: [0.24, -0.20, -0.95], pow: 2.05, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 12 });

  jb.addMirroredRibbon("muscle", [
    { p: [-knR * 0.34, -sLen * 0.06, -knR * 0.60], rw: knR * 0.38, rt: knR * 0.28 * R, n: [-0.46, 0.08, -0.88], pow: 2.05, flatBack: 0.52 },
    { p: [-knR * 0.46, -sLen * 0.28, -knR * 0.88], rw: knR * 0.54, rt: knR * 0.52 * R, n: [-0.44, 0, -0.90], pow: 2.05, flatBack: 0.48 },
    { p: [-knR * 0.38, -sLen * 0.46, -knR * 0.84], rw: knR * 0.44, rt: knR * 0.40 * R, n: [-0.38, -0.12, -0.92], pow: 2.1, flatBack: 0.52 },
    { p: [-knR * 0.20, -sLen * 0.56, -knR * 0.68], rw: knR * 0.24, rt: knR * 0.18 * R, n: [-0.24, -0.22, -0.95], pow: 2.05, flatBack: 0.60 }
  ], sign, { lengthSegs: 10, radialSegs: 12 });

  // 5. Soleus (deep broad lower calf peeking cleanly on both medial & lateral sides)
  for (const hs of [1, -1]) {
    jb.addMirroredRibbon("muscle", [
      { p: [hs * knR * 0.52, -sLen * 0.34, -knR * 0.44], rw: knR * 0.36, rt: knR * 0.26 * R, n: [hs * 0.74, 0, -0.67], pow: 2.1, flatBack: 0.55 },
      { p: [hs * knR * 0.54, -sLen * 0.56, -knR * 0.46], rw: knR * 0.40, rt: knR * 0.30 * R, n: [hs * 0.74, 0, -0.67], pow: 2.1, flatBack: 0.52 },
      { p: [hs * knR * 0.36, -sLen * 0.78, -knR * 0.50], rw: knR * 0.28, rt: knR * 0.22 * R, n: [hs * 0.58, 0, -0.81], pow: 2.05, flatBack: 0.58 },
      { p: [hs * knR * 0.20, -sLen * 0.96, -knR * 0.54], rw: knR * 0.18, rt: knR * 0.14 * R, n: [hs * 0.34, 0, -0.94], pow: 2.0, flatBack: 0.62 }
    ], sign, { lengthSegs: 9, radialSegs: 10 });
  }

  // 6. Achilles Tendon (seamless flow from gastroc aponeurosis all the way down into heel calcaneus!)
  jb.addMirroredRibbon("tendon", [
    { p: [0, -sLen * 0.38, -knR * 0.82], rw: knR * 0.40, rt: knR * 0.14, n: [0, 0, -1], pow: 2.3, curve: 0.12, flatBack: 0.70 },
    { p: [0, -sLen * 0.60, -knR * 0.74], rw: knR * 0.30, rt: knR * 0.20, n: [0, 0, -1], pow: 2.1, flatBack: 0.58 },
    { p: [0, -sLen * 0.84, -knR * 0.70], rw: knR * 0.22, rt: knR * 0.22, n: [0, 0, -1], pow: 2.0, flatBack: 0.52 },
    { p: [0, -sLen * 1.08, -knR * 0.74], rw: knR * 0.26, rt: knR * 0.24, n: [0, 0, -1], pow: 2.0, flatBack: 0.52 }
  ], sign, { lengthSegs: 10, radialSegs: 10 });

  jb.flush();
}
