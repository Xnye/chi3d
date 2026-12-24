// chi3d (xnye.chi3d) v1.0.0 - Non-intrusive 3D Posing Guides:
// 1. Center of Mass (CoM) weighted plumb line & ground projection target
// 2. Ground contact shadows, grounded rings, floor-clip indicator & near-ground clearance lines
// Supports BOTH procedural mannequins and GPU-DQS seamless CC0 human, skips celOutline clones,
// scales contact thresholds with bodyScale, dirty-checks buffers, and exposes dispose().

import * as THREE from "./vendor/three.module.min.js";

const PROBE_DIRS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [0.57735, 0.57735, 0.57735], [0.57735, 0.57735, -0.57735],
  [0.57735, -0.57735, 0.57735], [0.57735, -0.57735, -0.57735],
  [-0.57735, 0.57735, 0.57735], [-0.57735, 0.57735, -0.57735],
  [-0.57735, -0.57735, 0.57735], [-0.57735, -0.57735, -0.57735]
];

const CONTACT_REGIONS = [
  { id: "head",    mode: "mesh",  baseRadius: 0.145, ringScale: 0.86, hoverMax: 0.38 },
  { id: "chest",   mode: "mesh",  baseRadius: 0.190, ringScale: 0.92, hoverMax: 0.34 },
  { id: "pelvis",  mode: "mesh",  baseRadius: 0.175, ringScale: 0.90, hoverMax: 0.36 },
  { id: "lElbow",  mode: "joint", baseRadius: 0.085, ringScale: 0.74, hoverMax: 0.28, jointR: 0.036 },
  { id: "rElbow",  mode: "joint", baseRadius: 0.085, ringScale: 0.74, hoverMax: 0.28, jointR: 0.036 },
  { id: "lHand",   mode: "mesh",  baseRadius: 0.090, ringScale: 0.78, hoverMax: 0.30 },
  { id: "rHand",   mode: "mesh",  baseRadius: 0.090, ringScale: 0.78, hoverMax: 0.30 },
  { id: "lKnee",   mode: "joint", baseRadius: 0.095, ringScale: 0.78, hoverMax: 0.28, jointR: 0.046 },
  { id: "rKnee",   mode: "joint", baseRadius: 0.095, ringScale: 0.78, hoverMax: 0.28, jointR: 0.046 },
  { id: "lFoot",   mode: "mesh",  baseRadius: 0.125, ringScale: 0.88, hoverMax: 0.30 },
  { id: "rFoot",   mode: "mesh",  baseRadius: 0.125, ringScale: 0.88, hoverMax: 0.30 }
];

const GROUND_CONTACT_MAX_Y = 0.036;
const GROUND_CLIP_MIN_Y    = -0.055;
const DEFAULT_HOVER_MAX_Y  = 0.34;
const SHADOW_MAX_Y         = 0.56;
const PATCH_TOLERANCE_Y    = 0.026;

const THEME_PALETTE = {
  dark: {
    comColor: 0xebb969,
    comCore: 0xfff3dc,
    contactRing: 0x66c49e,
    clipRing: 0xd9807e,
    hoverLine: 0x90bce0,
    hoverDot: 0xbfe0fa,
    shadowHex: 0x05080c,
    shadowBaseAlpha: 0.50
  },
  light: {
    comColor: 0xc28127,
    comCore: 0xfff8eb,
    contactRing: 0x2d8f6b,
    clipRing: 0xc05553,
    hoverLine: 0x4b7ca6,
    hoverDot: 0x356996,
    shadowHex: 0x16202a,
    shadowBaseAlpha: 0.30
  }
};

function createSoftShadowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
  grad.addColorStop(0.32, "rgba(255,255,255,0.72)");
  grad.addColorStop(0.68, "rgba(255,255,255,0.22)");
  grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function extractExtremeLocalPoints(geometry) {
  const posAttr = geometry && geometry.attributes && geometry.attributes.position;
  if (!posAttr || posAttr.count === 0) return [];

  const nDirs = PROBE_DIRS.length;
  const bestDot = new Float64Array(nDirs).fill(-Infinity);
  const bestIdx = new Int32Array(nDirs).fill(-1);

  const count = posAttr.count;
  for (let i = 0; i < count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    for (let d = 0; d < nDirs; d++) {
      const dir = PROBE_DIRS[d];
      const dot = vx * dir[0] + vy * dir[1] + vz * dir[2];
      if (dot > bestDot[d]) {
        bestDot[d] = dot;
        bestIdx[d] = i;
      }
    }
  }

  const pts = [];
  const seen = new Set();
  for (let d = 0; d < nDirs; d++) {
    const idx = bestIdx[d];
    if (idx < 0 || seen.has(idx)) continue;
    seen.add(idx);
    const px = posAttr.getX(idx);
    const py = posAttr.getY(idx);
    const pz = posAttr.getZ(idx);
    let dup = false;
    for (let j = 0; j < pts.length; j++) {
      const q = pts[j];
      if (Math.abs(q.x - px) < 1e-3 && Math.abs(q.y - py) < 1e-3 && Math.abs(q.z - pz) < 1e-3) {
        dup = true;
        break;
      }
    }
    if (!dup) pts.push(new THREE.Vector3(px, py, pz));
  }
  return pts;
}

export class PosingGuides {
  constructor(scene) {
    this.scene = scene;
    this.showCom = false;
    this.showGroundContact = false;
    this.isLightTheme = false;

    this._shadowTex = createSoftShadowTexture();

    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._comPos = new THREE.Vector3();
    this._lastComPos = new THREE.Vector3(NaN, NaN, NaN);
    this._box = new THREE.Box3();
    this._boxCenter = new THREE.Vector3();
    this._boxSize = new THREE.Vector3();
    this._hasCom = false;
    this._subjectBoundsDirty = true;
    this._humanSampleBuf = Array.from({ length: 16 }, () => new THREE.Vector3());

    this._regionSamples = Object.create(null);
    this._isMannequin = false;
    this._isSeamlessHuman = false;
    this._geometries = [];
    this._materials = [];

    this.comGroup = this._buildComOverlay();
    this.comGroup.visible = false;
    this.scene.add(this.comGroup);

    this.contactGroup = this._buildContactOverlay();
    this.contactGroup.visible = false;
    this.scene.add(this.contactGroup);

    this.setLightTheme(false);
  }

  _trackGeo(g) {
    this._geometries.push(g);
    return g;
  }

  _trackMat(m) {
    this._materials.push(m);
    return m;
  }

  markSubjectDirty() {
    this._subjectBoundsDirty = true;
  }

  _buildComOverlay() {
    const group = new THREE.Group();
    group.name = "chi3d_com_guide";

    const marker = new THREE.Group();
    const outerRingMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0xebb969, transparent: true, opacity: 0.90,
      side: THREE.DoubleSide, depthTest: false, depthWrite: false
    }));
    const outerRing = new THREE.Mesh(this._trackGeo(new THREE.RingGeometry(0.76, 1.0, 28)), outerRingMat);
    outerRing.renderOrder = 95;

    const coreMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0xfff3dc, transparent: true, opacity: 0.94,
      side: THREE.DoubleSide, depthTest: false, depthWrite: false
    }));
    const coreDot = new THREE.Mesh(this._trackGeo(new THREE.CircleGeometry(0.24, 16)), coreMat);
    coreDot.renderOrder = 96;

    const markerCrossGeo = this._trackGeo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.45, 0, 0), new THREE.Vector3(-0.62, 0, 0),
      new THREE.Vector3(0.62, 0, 0),  new THREE.Vector3(1.45, 0, 0),
      new THREE.Vector3(0, -1.45, 0), new THREE.Vector3(0, -0.62, 0),
      new THREE.Vector3(0, 0.62, 0),  new THREE.Vector3(0, 1.45, 0)
    ]));
    const markerCrossMat = this._trackMat(new THREE.LineBasicMaterial({
      color: 0xebb969, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false
    }));
    const markerCross = new THREE.LineSegments(markerCrossGeo, markerCrossMat);
    markerCross.renderOrder = 95;

    marker.add(outerRing, coreDot, markerCross);
    group.add(marker);

    const plumbGeo = this._trackGeo(new THREE.BufferGeometry());
    plumbGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 0, 0, 0.002, 0], 3));
    const plumbMat = this._trackMat(new THREE.LineDashedMaterial({
      color: 0xebb969, transparent: true, opacity: 0.88,
      dashSize: 0.042, gapSize: 0.028, depthWrite: false
    }));
    const plumbLine = new THREE.Line(plumbGeo, plumbMat);
    plumbLine.renderOrder = 92;
    group.add(plumbLine);

    const groundTarget = new THREE.Group();
    const gRingMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0xebb969, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false
    }));
    const gRing = new THREE.Mesh(this._trackGeo(new THREE.RingGeometry(0.058, 0.072, 32)), gRingMat);
    gRing.rotation.x = -Math.PI / 2;
    gRing.renderOrder = 91;

    const gInnerDotMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: 0xebb969, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false
    }));
    const gInnerDot = new THREE.Mesh(this._trackGeo(new THREE.CircleGeometry(0.018, 16)), gInnerDotMat);
    gInnerDot.rotation.x = -Math.PI / 2;
    gInnerDot.renderOrder = 92;

    const tickGeo = this._trackGeo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.125, 0, 0), new THREE.Vector3(-0.076, 0, 0),
      new THREE.Vector3(0.076, 0, 0),  new THREE.Vector3(0.125, 0, 0),
      new THREE.Vector3(0, 0, -0.125), new THREE.Vector3(0, 0, -0.076),
      new THREE.Vector3(0, 0, 0.076),  new THREE.Vector3(0, 0, 0.125)
    ]));
    const tickMat = this._trackMat(new THREE.LineBasicMaterial({
      color: 0xebb969, transparent: true, opacity: 0.82, depthWrite: false
    }));
    const gTicks = new THREE.LineSegments(tickGeo, tickMat);
    gTicks.renderOrder = 91;

    groundTarget.add(gRing, gInnerDot, gTicks);
    group.add(groundTarget);

    this._com = {
      marker, outerRingMat, coreMat, markerCrossMat,
      plumbLine, plumbGeo, plumbMat, groundTarget, gRingMat, gInnerDotMat, tickMat
    };
    return group;
  }

  _buildContactOverlay() {
    const group = new THREE.Group();
    group.name = "chi3d_contact_guide";

    const shadowGeo = this._trackGeo(new THREE.PlaneGeometry(2, 2));
    shadowGeo.rotateX(-Math.PI / 2);

    const ringGeo = this._trackGeo(new THREE.RingGeometry(0.84, 1.0, 28));
    ringGeo.rotateX(-Math.PI / 2);

    const floorDotGeo = this._trackGeo(new THREE.RingGeometry(0.52, 1.0, 20));
    floorDotGeo.rotateX(-Math.PI / 2);

    const topDotGeo = this._trackGeo(new THREE.CircleGeometry(1.0, 14));

    this._contactSlots = [];
    for (let i = 0; i < CONTACT_REGIONS.length; i++) {
      const shadowMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x05080c, map: this._shadowTex, transparent: true, opacity: 0, depthWrite: false
      }));
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.renderOrder = 2;
      shadow.visible = false;

      const ringMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x66c49e, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.renderOrder = 90;
      ring.visible = false;

      const dropGeo = this._trackGeo(new THREE.BufferGeometry());
      dropGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.2, 0, 0, 0.002, 0], 3));
      const dropMat = this._trackMat(new THREE.LineDashedMaterial({
        color: 0x90bce0, transparent: true, opacity: 0.72, dashSize: 0.022, gapSize: 0.018, depthWrite: false
      }));
      const dropLine = new THREE.Line(dropGeo, dropMat);
      dropLine.renderOrder = 89;
      dropLine.visible = false;

      const floorDotMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x90bce0, transparent: true, opacity: 0.76, side: THREE.DoubleSide, depthWrite: false
      }));
      const floorDot = new THREE.Mesh(floorDotGeo, floorDotMat);
      floorDot.renderOrder = 90;
      floorDot.visible = false;

      const topDotMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0xbfe0fa, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false
      }));
      const topDot = new THREE.Mesh(topDotGeo, topDotMat);
      topDot.renderOrder = 91;
      topDot.visible = false;

      group.add(shadow, ring, dropLine, floorDot, topDot);
      this._contactSlots.push({
        region: CONTACT_REGIONS[i],
        shadow, shadowMat,
        ring, ringMat,
        dropLine, dropGeo, dropMat,
        floorDot, floorDotMat,
        topDot, topDotMat,
        topPos: new THREE.Vector3(),
        lastDrop: new THREE.Vector3(NaN, NaN, NaN),
        hasHoverTop: false
      });
    }

    return group;
  }

  setShowCom(show) {
    this.showCom = !!show;
    if (!this.showCom) this.comGroup.visible = false;
  }

  setShowGroundContact(show) {
    this.showGroundContact = !!show;
    if (!this.showGroundContact) this.contactGroup.visible = false;
  }

  setLightTheme(isLight) {
    this.isLightTheme = !!isLight;
    const p = this.isLightTheme ? THEME_PALETTE.light : THEME_PALETTE.dark;

    this._com.outerRingMat.color.setHex(p.comColor);
    this._com.coreMat.color.setHex(p.comCore);
    this._com.markerCrossMat.color.setHex(p.comColor);
    this._com.plumbMat.color.setHex(p.comColor);
    this._com.gRingMat.color.setHex(p.comColor);
    this._com.gInnerDotMat.color.setHex(p.comColor);
    this._com.tickMat.color.setHex(p.comColor);

    for (const slot of this._contactSlots) {
      slot.shadowMat.color.setHex(p.shadowHex);
      slot.dropMat.color.setHex(p.hoverLine);
      slot.floorDotMat.color.setHex(p.hoverLine);
      slot.topDotMat.color.setHex(p.hoverDot);
    }
  }

  indexSubject(subjectGroup, modelId) {
    this._regionSamples = Object.create(null);
    this._isMannequin = modelId === "mannequin";
    this._isSeamlessHuman = false;
    this._subjectBoundsDirty = true;
    this._lastComPos.set(NaN, NaN, NaN);
    if (!this._isMannequin || !subjectGroup) return;

    const trackedMeshIds = new Set(
      CONTACT_REGIONS.filter((r) => r.mode === "mesh").map((r) => r.id)
    );
    subjectGroup.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;
      if (node.userData && (node.userData.isWireOverlay || node.userData.isCelOutline)) return;
      if (node.userData && node.userData.isSeamlessHuman) {
        this._isSeamlessHuman = true;
        return;
      }
      const jid = node.userData && node.userData.jointId;
      if (!jid || !trackedMeshIds.has(jid)) return;
      const pts = extractExtremeLocalPoints(node.geometry);
      if (pts.length === 0) return;
      if (!this._regionSamples[jid]) this._regionSamples[jid] = [];
      this._regionSamples[jid].push({ mesh: node, points: pts });
    });
  }

  /** Compute exact lowest world-space Y across the current subject (used by Snap-to-Floor). */
  computeLowestSurfaceY(ctx) {
    if (!ctx || !ctx.subjectGroup) return 0;
    ctx.subjectGroup.updateMatrixWorld(true);

    if (this._isMannequin && this._isSeamlessHuman && ctx.mannequinDeformer && typeof ctx.mannequinDeformer.computeLowestSurfaceY === "function") {
      return ctx.mannequinDeformer.computeLowestSurfaceY();
    }

    if (this._isMannequin) {
      let minY = Infinity;
      const bodyScale = ctx.mannequinProportion ? Math.max(0.50, Math.min(1.15, ctx.mannequinProportion.totalHeight / 1.68)) : 1.0;
      for (let i = 0; i < CONTACT_REGIONS.length; i++) {
        const reg = CONTACT_REGIONS[i];
        if (reg.mode === "joint") {
          const joint = ctx.mannequinJoints && ctx.mannequinJoints[reg.id];
          if (joint) {
            joint.getWorldPosition(this._v1);
            const y = this._v1.y - (reg.jointR || 0.04) * Math.max(0.75, bodyScale);
            if (y < minY) minY = y;
          }
          continue;
        }
        const entries = this._regionSamples[reg.id];
        if (!entries) continue;
        for (let e = 0; e < entries.length; e++) {
          const { mesh, points } = entries[e];
          const mw = mesh.matrixWorld;
          for (let p = 0; p < points.length; p++) {
            this._v1.copy(points[p]).applyMatrix4(mw);
            if (this._v1.y < minY) minY = this._v1.y;
          }
        }
      }
      if (Number.isFinite(minY)) return minY;
    }

    this._computeCleanSubjectBox(ctx.subjectGroup);
    return this._box.isEmpty() ? 0 : this._box.min.y;
  }

  _computeCleanSubjectBox(subjectGroup) {
    this._box.makeEmpty();
    subjectGroup.traverse((node) => {
      if (!node.isMesh || !node.visible) return;
      if (node.userData && (node.userData.isWireOverlay || node.userData.isCelOutline)) return;
      this._box.expandByObject(node);
    });
  }

  _computeMannequinCom(joints, prop, deformer, outVec) {
    if (!joints || !joints.pelvis) return false;
    const ratio = (prop && prop.ratio) || 6.5;
    const headScale = Math.max(0.85, Math.min(3.2, Math.pow(7.0 / ratio, 1.35)));
    const chestH = prop ? prop.torsoH * 0.64 : 0.26;
    const headLocalY = prop ? prop.neckH * 0.88 + prop.headH * 0.50 : 0.17;
    const handLocalY = prop ? -prop.handLen * 0.45 : -0.07;
    const footLocalY = prop ? -prop.footH * 0.55 : -0.04;
    const footLocalZ = prop ? prop.footLen * 0.24 : 0.05;
    const hasVisualJoint = deformer && typeof deformer.getVisualJointWorldPosition === "function";

    const getJPos = (id, out) => {
      if (hasVisualJoint && deformer.getVisualJointWorldPosition(id, out)) return true;
      const j = joints[id];
      if (!j) return false;
      j.getWorldPosition(out);
      return true;
    };

    let sumX = 0, sumY = 0, sumZ = 0, sumW = 0;
    const accum = (v, w) => {
      sumX += v.x * w; sumY += v.y * w; sumZ += v.z * w; sumW += w;
    };
    const accumMid = (idA, idB, t, w) => {
      if (!getJPos(idA, this._v1) || !getJPos(idB, this._v2)) return;
      this._v1.lerp(this._v2, t);
      accum(this._v1, w);
    };
    const accumLocal = (j, lx, ly, lz, w) => {
      if (!j) return;
      this._v1.set(lx, ly, lz);
      j.localToWorld(this._v1);
      accum(this._v1, w);
    };

    accumLocal(joints.pelvis, 0, 0, 0, 0.142);
    accumMid("spine", "chest", 0.5, 0.139);
    accumLocal(joints.chest, 0, chestH * 0.52, 0, 0.216);
    accumLocal(joints.head, 0, headLocalY, 0.01, 0.081 * headScale);

    accumMid("lShoulder", "lElbow", 0.44, 0.028);
    accumMid("rShoulder", "rElbow", 0.44, 0.028);
    accumMid("lElbow", "lHand", 0.43, 0.016);
    accumMid("rElbow", "rHand", 0.43, 0.016);
    if (getJPos("lHand", this._v1)) accum(this._v1, 0.006);
    if (getJPos("rHand", this._v1)) accum(this._v1, 0.006);

    accumMid("lHip", "lKnee", 0.43, 0.100);
    accumMid("rHip", "rKnee", 0.43, 0.100);
    accumMid("lKnee", "lFoot", 0.43, 0.0465);
    accumMid("rKnee", "rFoot", 0.43, 0.0465);
    accumLocal(joints.lFoot, 0, footLocalY, footLocalZ, 0.0145);
    accumLocal(joints.rFoot, 0, footLocalY, footLocalZ, 0.0145);

    if (sumW <= 1e-6) return false;
    outVec.set(sumX / sumW, sumY / sumW, sumZ / sumW);
    return true;
  }

  _updateComOverlay(ctx) {
    if (!this.showCom) {
      this.comGroup.visible = false;
      this._hasCom = false;
      return;
    }

    let ok = false;
    if (ctx.modelId === "mannequin") {
      ok = this._computeMannequinCom(ctx.mannequinJoints, ctx.mannequinProportion, ctx.mannequinDeformer, this._comPos);
    } else if (ctx.subjectGroup) {
      if (this._subjectBoundsDirty) {
        this._computeCleanSubjectBox(ctx.subjectGroup);
        this._subjectBoundsDirty = false;
      }
      if (!this._box.isEmpty()) {
        this._box.getCenter(this._comPos);
        ok = true;
      }
    }

    this._hasCom = ok;
    if (!ok) {
      this.comGroup.visible = false;
      return;
    }

    const { x, y, z } = this._comPos;
    if (
      Math.abs(x - this._lastComPos.x) > 1e-5 ||
      Math.abs(y - this._lastComPos.y) > 1e-5 ||
      Math.abs(z - this._lastComPos.z) > 1e-5
    ) {
      this._lastComPos.set(x, y, z);
      this._com.marker.position.set(x, y, z);
      const posAttr = this._com.plumbGeo.attributes.position;
      posAttr.setXYZ(0, x, y, z);
      posAttr.setXYZ(1, x, 0.002, z);
      posAttr.needsUpdate = true;
      this._com.plumbLine.computeLineDistances();
      this._com.groundTarget.position.set(x, 0.003, z);
    }
    this.comGroup.visible = true;
  }

  _applyContactSlot(slot, cx, cz, minY, baseRadius, ringScale, palette, hoverMaxY, shadowMaxY, contactMaxY, clipMinY) {
    slot.hasHoverTop = false;

    if (minY <= shadowMaxY) {
      const h = Math.max(0, minY);
      const t = h / shadowMaxY;
      const alpha = palette.shadowBaseAlpha * Math.pow(1 - t, 2.15);
      if (alpha > 0.012) {
        const rad = baseRadius * (1.0 + h * 1.35);
        slot.shadow.position.set(cx, 0.0008, cz);
        slot.shadow.scale.set(rad, 1, rad);
        slot.shadowMat.opacity = alpha;
        slot.shadow.visible = true;
      } else {
        slot.shadow.visible = false;
      }
    } else {
      slot.shadow.visible = false;
    }

    if (minY < clipMinY) {
      const rad = baseRadius * ringScale * 0.72;
      slot.ring.position.set(cx, 0.0026, cz);
      slot.ring.scale.set(rad, 1, rad);
      slot.ringMat.color.setHex(palette.clipRing);
      slot.ringMat.opacity = 0.88;
      slot.ring.visible = true;
      slot.dropLine.visible = false;
      slot.floorDot.visible = false;
      slot.topDot.visible = false;
    } else if (minY <= contactMaxY) {
      const closeness = 1 - Math.max(0, minY) / Math.max(1e-4, contactMaxY);
      const rad = baseRadius * ringScale * (0.64 + 0.14 * closeness);
      slot.ring.position.set(cx, 0.0026, cz);
      slot.ring.scale.set(rad, 1, rad);
      slot.ringMat.color.setHex(palette.contactRing);
      slot.ringMat.opacity = 0.56 + 0.34 * closeness;
      slot.ring.visible = true;
      slot.dropLine.visible = false;
      slot.floorDot.visible = false;
      slot.topDot.visible = false;
    } else if (minY <= hoverMaxY) {
      const fadeStart = hoverMaxY * 0.55;
      const fade = 1 - Math.max(0, (minY - fadeStart) / Math.max(0.05, hoverMaxY - fadeStart));
      const opacityMul = Math.max(0.32, Math.min(1.0, fade));

      slot.ring.visible = false;

      if (
        Math.abs(cx - slot.lastDrop.x) > 1e-5 ||
        Math.abs(minY - slot.lastDrop.y) > 1e-5 ||
        Math.abs(cz - slot.lastDrop.z) > 1e-5
      ) {
        slot.lastDrop.set(cx, minY, cz);
        const posAttr = slot.dropGeo.attributes.position;
        posAttr.setXYZ(0, cx, minY, cz);
        posAttr.setXYZ(1, cx, 0.002, cz);
        posAttr.needsUpdate = true;
        slot.dropLine.computeLineDistances();
      }
      slot.dropMat.opacity = 0.76 * opacityMul;
      slot.dropLine.visible = true;

      const dotRad = Math.max(0.016, Math.min(0.030, baseRadius * 0.24));
      slot.floorDot.position.set(cx, 0.0024, cz);
      slot.floorDot.scale.set(dotRad, 1, dotRad);
      slot.floorDotMat.opacity = 0.80 * opacityMul;
      slot.floorDot.visible = true;

      slot.topPos.set(cx, minY, cz);
      slot.topDot.position.copy(slot.topPos);
      slot.topDotMat.opacity = 0.90 * opacityMul;
      slot.topDot.visible = true;
      slot.hasHoverTop = true;
    } else {
      slot.ring.visible = false;
      slot.dropLine.visible = false;
      slot.floorDot.visible = false;
      slot.topDot.visible = false;
    }
  }

  _hideSlot(slot) {
    slot.shadow.visible = false;
    slot.ring.visible = false;
    slot.dropLine.visible = false;
    slot.floorDot.visible = false;
    slot.topDot.visible = false;
    slot.hasHoverTop = false;
  }

  _updateContactOverlay(ctx) {
    if (!this.showGroundContact) {
      this.contactGroup.visible = false;
      return;
    }

    const palette = this.isLightTheme ? THEME_PALETTE.light : THEME_PALETTE.dark;

    if (this._isMannequin) {
      const prop = ctx.mannequinProportion;
      const bodyScale = prop ? Math.max(0.50, Math.min(1.15, prop.totalHeight / 1.68)) : 1.0;
      const threshScale = Math.max(0.55, bodyScale);
      const shadowMaxY = SHADOW_MAX_Y * bodyScale;
      const contactMaxY = GROUND_CONTACT_MAX_Y * threshScale;
      const clipMinY = GROUND_CLIP_MIN_Y * threshScale;
      const patchTol = PATCH_TOLERANCE_Y * threshScale;
      const deformer = ctx.mannequinDeformer;
      const useHumanSampler = this._isSeamlessHuman && deformer && typeof deformer.sampleRegionWorldPoints === "function";

      for (let i = 0; i < this._contactSlots.length; i++) {
        const slot = this._contactSlots[i];
        const reg = slot.region;
        const hoverMaxY = (reg.hoverMax || DEFAULT_HOVER_MAX_Y) * bodyScale;
        const rad = reg.baseRadius * Math.max(0.68, bodyScale);

        if (reg.mode === "joint") {
          const gotVis = deformer && typeof deformer.getVisualJointWorldPosition === "function" && deformer.getVisualJointWorldPosition(reg.id, this._v1);
          if (!gotVis) {
            const joint = ctx.mannequinJoints && ctx.mannequinJoints[reg.id];
            if (!joint) {
              this._hideSlot(slot);
              continue;
            }
            joint.getWorldPosition(this._v1);
          }
          const jr = (reg.jointR || 0.04) * Math.max(0.75, bodyScale);
          this._applyContactSlot(slot, this._v1.x, this._v1.z, this._v1.y - jr, rad, reg.ringScale, palette, hoverMaxY, shadowMaxY, contactMaxY, clipMinY);
          continue;
        }

        // Fast GPU-DQS seamless human path (~14 pre-indexed extreme vertices per region)
        if (useHumanSampler) {
          const cntPts = deformer.sampleRegionWorldPoints(reg.id, this._humanSampleBuf);
          if (cntPts === 0) {
            this._hideSlot(slot);
            continue;
          }
          let minY = Infinity;
          for (let p = 0; p < cntPts; p++) {
            const y = this._humanSampleBuf[p].y;
            if (y < minY) minY = y;
          }
          if (!Number.isFinite(minY)) {
            this._hideSlot(slot);
            continue;
          }
          let sumX = 0, sumZ = 0, cnt = 0;
          const yCut = minY + patchTol;
          for (let p = 0; p < cntPts; p++) {
            const v = this._humanSampleBuf[p];
            if (v.y <= yCut) {
              sumX += v.x;
              sumZ += v.z;
              cnt++;
            }
          }
          if (cnt === 0) {
            this._hideSlot(slot);
            continue;
          }
          this._applyContactSlot(slot, sumX / cnt, sumZ / cnt, minY, rad, reg.ringScale, palette, hoverMaxY, shadowMaxY, contactMaxY, clipMinY);
          continue;
        }

        const entries = this._regionSamples[reg.id];
        if (!entries || entries.length === 0) {
          this._hideSlot(slot);
          continue;
        }

        let minY = Infinity;
        for (let e = 0; e < entries.length; e++) {
          const { mesh, points } = entries[e];
          const mw = mesh.matrixWorld;
          for (let p = 0; p < points.length; p++) {
            this._v1.copy(points[p]).applyMatrix4(mw);
            if (this._v1.y < minY) minY = this._v1.y;
          }
        }
        if (!Number.isFinite(minY)) {
          this._hideSlot(slot);
          continue;
        }

        let sumX = 0, sumZ = 0, cnt = 0;
        const yCut = minY + patchTol;
        for (let e = 0; e < entries.length; e++) {
          const { mesh, points } = entries[e];
          const mw = mesh.matrixWorld;
          for (let p = 0; p < points.length; p++) {
            this._v1.copy(points[p]).applyMatrix4(mw);
            if (this._v1.y <= yCut) {
              sumX += this._v1.x;
              sumZ += this._v1.z;
              cnt++;
            }
          }
        }
        if (cnt === 0) {
          this._hideSlot(slot);
          continue;
        }

        this._applyContactSlot(slot, sumX / cnt, sumZ / cnt, minY, rad, reg.ringScale, palette, hoverMaxY, shadowMaxY, contactMaxY, clipMinY);
      }
      this.contactGroup.visible = true;
    } else if (ctx.subjectGroup) {
      for (let i = 1; i < this._contactSlots.length; i++) {
        this._hideSlot(this._contactSlots[i]);
      }
      const slot = this._contactSlots[0];
      if (this._subjectBoundsDirty) {
        this._computeCleanSubjectBox(ctx.subjectGroup);
        this._subjectBoundsDirty = false;
      }
      if (this._box.isEmpty()) {
        this._hideSlot(slot);
        this.contactGroup.visible = false;
        return;
      }
      this._box.getCenter(this._boxCenter);
      this._box.getSize(this._boxSize);
      const footprintRad = Math.max(0.12, Math.min(0.65, Math.hypot(this._boxSize.x, this._boxSize.z) * 0.42));
      this._applyContactSlot(
        slot,
        this._boxCenter.x,
        this._boxCenter.z,
        this._box.min.y,
        footprintRad,
        0.92,
        palette,
        DEFAULT_HOVER_MAX_Y,
        SHADOW_MAX_Y,
        GROUND_CONTACT_MAX_Y,
        GROUND_CLIP_MIN_Y
      );
      this.contactGroup.visible = true;
    } else {
      this.contactGroup.visible = false;
    }
  }

  update(ctx, camera, forceHide = false) {
    if (forceHide || (!this.showCom && !this.showGroundContact)) {
      this.comGroup.visible = false;
      this.contactGroup.visible = false;
      return;
    }

    if (ctx.subjectGroup) {
      ctx.subjectGroup.updateMatrixWorld(true);
    }

    this._updateComOverlay(ctx);
    this._updateContactOverlay(ctx);
    this._updateBillboards(camera);
  }

  _updateBillboards(camera) {
    if (!camera) return;
    const fovScale = camera.fov
      ? Math.tan((camera.fov * Math.PI) / 360) / 0.24
      : 1;

    if (this.showCom && this._hasCom && this.comGroup.visible) {
      const dist = camera.position.distanceTo(this._comPos);
      const s = Math.max(0.015, Math.min(0.046, dist * fovScale * 0.0088));
      this._com.marker.quaternion.copy(camera.quaternion);
      this._com.marker.scale.setScalar(s);
    }

    if (this.showGroundContact && this.contactGroup.visible) {
      for (let i = 0; i < this._contactSlots.length; i++) {
        const slot = this._contactSlots[i];
        if (!slot.hasHoverTop || !slot.topDot.visible) continue;
        const dist = camera.position.distanceTo(slot.topPos);
        const s = Math.max(0.006, Math.min(0.015, dist * fovScale * 0.0028));
        slot.topDot.quaternion.copy(camera.quaternion);
        slot.topDot.scale.setScalar(s);
      }
    }
  }

  dispose() {
    this.scene.remove(this.comGroup);
    this.scene.remove(this.contactGroup);
    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
    if (this._shadowTex) this._shadowTex.dispose();
    this._geometries.length = 0;
    this._materials.length = 0;
  }
}
