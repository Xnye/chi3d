// chi3d (xnye.chi3d) - Offline Three.js 3D viewport, sculpted mannequins, external GLB/VRM/OBJ support,
// lighting, shading styles, touch orbit/pinch/pan controller, and transparent offscreen capture.

import * as THREE from "./vendor/three.module.min.js";
import { JOINT_DEFS, JOINT_MAP, normalizePose } from "./poses.js";
import { normalizeExtremities } from "./extremities.js";
import {
  PROPORTION_PRESETS,
  PROPORTION_MAP,
  resolveProportion,
  BODY_TYPE_PRESETS,
  BODY_TYPE_MAP,
  SURFACE_STYLES,
  MODEL_STYLES,
  MODEL_STYLE_MAP,
  normalizeStyleId,
  resolveStyle,
  setActiveModelStyle,
  isStyleAllowedForRatio,
  buildArticulatedMannequin,
  buildStandaloneSculptedHead,
  buildStandaloneSculptedHand,
  buildStandaloneSculptedFoot,
  applyHandPoseToRig,
  applyFootPoseToRig
} from "./mannequin.js";
import { parseExternalModelBuffer } from "./importer.js";
import { PosingGuides } from "./guides.js";
import { DQS_VERTEX_PARS, patchMaterialForDqs } from "./human.js";
import {
  MATCAP_PRESETS,
  MATCAP_PRESET_MAP,
  createMatcapTexture,
  createProceduralStudioEnv,
  attachWeldedSmoothNormals,
  createGroundShadowCatcher,
  OffscreenPassComposer
} from "./render-passes.js";
import {
  CLOTH_PRESETS,
  CLOTH_PRESET_MAP,
  CLOTH_INNER_OPTIONS,
  CLOTH_FLOOR_MODES,
  CLOTH_PROP_VIS,
  CLOTH_FABRICS,
  CLOTH_FABRIC_MAP,
  CLOTH_STYLES,
  CLOTH_STYLE_MAP,
  CLOTH_PATTERNS,
  CLOTH_PATTERN_MAP,
  getClothPresetDef,
  getClothInnerOptions,
  getClothInnerDef,
  getDefaultClothState,
  normalizeClothState,
  ClothWorkshop
} from "./cloth.js";

export {
  PROPORTION_PRESETS,
  PROPORTION_MAP,
  resolveProportion,
  BODY_TYPE_PRESETS,
  BODY_TYPE_MAP,
  SURFACE_STYLES,
  MODEL_STYLES,
  MODEL_STYLE_MAP,
  normalizeStyleId,
  resolveStyle,
  isStyleAllowedForRatio,
  CLOTH_PRESETS,
  CLOTH_PRESET_MAP,
  CLOTH_INNER_OPTIONS,
  CLOTH_FLOOR_MODES,
  CLOTH_PROP_VIS,
  CLOTH_FABRICS,
  CLOTH_FABRIC_MAP,
  CLOTH_STYLES,
  CLOTH_STYLE_MAP,
  CLOTH_PATTERNS,
  CLOTH_PATTERN_MAP,
  getClothPresetDef,
  getClothInnerOptions,
  getClothInnerDef,
  getDefaultClothState,
  normalizeClothState,
  MATCAP_PRESETS,
  MATCAP_PRESET_MAP
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const MODEL_DEFS = [
  { id: "mannequin", name: "人偶素体", short: "人偶", targetY: 0.86, defaultDist: 4.35 },
  { id: "head", name: "块面头模", short: "头模", targetY: 0.56, defaultDist: 2.05 },
  { id: "hand", name: "解剖手模", short: "手模", targetY: 0.66, defaultDist: 2.25 },
  { id: "foot", name: "解剖足模", short: "足模", targetY: 0.28, defaultDist: 2.25 },
  { id: "cloth", name: "布料褶皱", short: "布料", targetY: 0.78, defaultDist: 3.15 },
  { id: "cube", name: "立方体", short: "方块", targetY: 0.58, defaultDist: 2.85 },
  { id: "sphere", name: "石膏球", short: "球体", targetY: 0.64, defaultDist: 2.85 },
  { id: "cylinder", name: "圆柱体", short: "圆柱", targetY: 0.68, defaultDist: 3.00 },
  { id: "cone", name: "圆锥体", short: "圆锥", targetY: 0.69, defaultDist: 3.05 },
  { id: "refbox", name: "透视参照盒", short: "参照盒", targetY: 0.84, defaultDist: 3.90 }
];

export const MODEL_MAP = Object.create(null);
for (const m of MODEL_DEFS) MODEL_MAP[m.id] = m;

export const FOCAL_MIN_MM = 12;
export const FOCAL_MAX_MM = 300;
export const FOCAL_DEFAULT_MM = 50;

export const FOCAL_PRESETS = [
  { mm: 14, label: "14mm", hint: "极广角" },
  { mm: 24, label: "24mm", hint: "强透视" },
  { mm: 35, label: "35mm", hint: "广角" },
  { mm: 50, label: "50mm", hint: "标准" },
  { mm: 85, label: "85mm", hint: "肖像" },
  { mm: 135, label: "135mm", hint: "长焦" },
  { mm: 200, label: "200mm", hint: "超长焦" }
];

export function resolveFocalHint(mm) {
  const v = Number(mm) || FOCAL_DEFAULT_MM;
  if (v <= 16) return "极广角";
  if (v <= 28) return "强透视";
  if (v <= 42) return "广角";
  if (v <= 65) return "标准";
  if (v <= 105) return "肖像";
  if (v <= 165) return "长焦";
  if (v <= 240) return "超长焦";
  return "近正交";
}

export const LIGHT_PRESETS = [
  { id: "rembrandt", name: "伦勃朗", keyAz: 42, keyEl: 46, keyInt: 1.75, rimAz: -135, rimInt: 0.85, ambInt: 0.42, keyColor: "#fffaf2", rimColor: "#b8d4f0" },
  { id: "top", name: "顶光", keyAz: 12, keyEl: 78, keyInt: 1.85, rimAz: -155, rimInt: 0.55, ambInt: 0.36, keyColor: "#ffffff", rimColor: "#c8dcf2" },
  { id: "rim", name: "逆光轮廓", keyAz: 148, keyEl: 32, keyInt: 1.95, rimAz: -38, rimInt: 1.15, ambInt: 0.30, keyColor: "#fff2df", rimColor: "#9cc8f5" },
  { id: "front", name: "柔和正面", keyAz: 18, keyEl: 26, keyInt: 1.35, rimAz: -145, rimInt: 0.45, ambInt: 0.68, keyColor: "#fffcf8", rimColor: "#d6e4f2" },
  { id: "dramatic", name: "戏剧侧光", keyAz: 88, keyEl: 16, keyInt: 2.15, rimAz: -98, rimInt: 0.70, ambInt: 0.22, keyColor: "#ffe9cc", rimColor: "#7ea8dc" },
  { id: "cinema", name: "冷暖电影", keyAz: 52, keyEl: 34, keyInt: 1.90, rimAz: -125, rimInt: 1.25, ambInt: 0.32, keyColor: "#ffd29d", rimColor: "#5cb8ff" },
  { id: "sunset", name: "落日金边", keyAz: 126, keyEl: 18, keyInt: 2.05, rimAz: -55, rimInt: 1.10, ambInt: 0.28, keyColor: "#ff9b6a", rimColor: "#9a86e8" },
  { id: "neon", name: "赛博霓虹", keyAz: 68, keyEl: 24, keyInt: 1.95, rimAz: -112, rimInt: 1.45, ambInt: 0.26, keyColor: "#ff5ca8", rimColor: "#3ee8ff" }
];

export const CEL_PRESETS = [
  {
    id: "anime",
    name: "日系清透",
    short: "日系",
    litTint: 0xfbf8f3,
    shadowTint: 0x9ab0d1,
    deepTint: 0x677ea4,
    rimColor: 0xffffff,
    inkColor: 0x222d40,
    dot: "linear-gradient(135deg, #fbf9f5 48%, #9ab1d6 52%)"
  },
  {
    id: "warm",
    name: "暖阳动画",
    short: "暖阳",
    litTint: 0xfff5e6,
    shadowTint: 0xb799b2,
    deepTint: 0x7e6180,
    rimColor: 0xfff1cf,
    inkColor: 0x352530,
    dot: "linear-gradient(135deg, #fff5e6 48%, #c2a5bc 52%)"
  },
  {
    id: "vivid",
    name: "赛璐璐高反差",
    short: "赛璐璐",
    litTint: 0xfcfcfc,
    shadowTint: 0x7d98c6,
    deepTint: 0x4b628f,
    rimColor: 0xe6f5ff,
    inkColor: 0x151e2c,
    dot: "linear-gradient(135deg, #ffffff 48%, #7691c4 52%)"
  },
  {
    id: "mono",
    name: "黑白漫画",
    short: "漫画",
    litTint: 0xfafafa,
    shadowTint: 0x9ca4b0,
    deepTint: 0x525a66,
    rimColor: 0xffffff,
    inkColor: 0x12161c,
    dot: "linear-gradient(135deg, #ffffff 48%, #68707c 52%)"
  }
];

export const CEL_PRESET_MAP = Object.create(null);
for (const p of CEL_PRESETS) CEL_PRESET_MAP[p.id] = p;

export const DEFAULT_CEL_CONFIG = {
  preset: "anime",
  outline: 1.0,
  shadowShift: 0.0,
  rim: 0.65,
  deepShadow: 0.55
};

export function normalizeCelConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const preset = typeof src.preset === "string" && CEL_PRESET_MAP[src.preset]
    ? src.preset
    : DEFAULT_CEL_CONFIG.preset;
  const outline = Number.isFinite(Number(src.outline))
    ? Math.max(0, Math.min(2.0, Math.round(Number(src.outline) * 10) / 10))
    : DEFAULT_CEL_CONFIG.outline;
  const shadowShift = Number.isFinite(Number(src.shadowShift))
    ? Math.max(-0.45, Math.min(0.45, Math.round(Number(src.shadowShift) * 100) / 100))
    : DEFAULT_CEL_CONFIG.shadowShift;
  const rim = Number.isFinite(Number(src.rim))
    ? Math.max(0, Math.min(1.0, Math.round(Number(src.rim) * 100) / 100))
    : DEFAULT_CEL_CONFIG.rim;
  const deepShadow = Number.isFinite(Number(src.deepShadow))
    ? Math.max(0, Math.min(1.0, Math.round(Number(src.deepShadow) * 100) / 100))
    : DEFAULT_CEL_CONFIG.deepShadow;
  return { preset, outline, shadowShift, rim, deepShadow };
}

export function focalToFovDeg(mm) {
  const safeMm = Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, Number(mm) || FOCAL_DEFAULT_MM));
  return 2 * Math.atan(12 / safeMm) * RAD2DEG;
}

function createToonGradientTexture() {
  const data = new Uint8Array([
    62, 62, 62, 255,
    126, 126, 126, 255,
    192, 192, 192, 255,
    240, 240, 240, 255
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function addMesh(parent, geo, mat, opts = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  mesh.userData.partRole = opts.role || "body";
  if (opts.jointId) mesh.userData.jointId = opts.jointId;
  parent.add(mesh);
  return mesh;
}

/**
 * Attach corner/edge-averaged smooth normals derived from box-local position
 * so BackSide cel outlines do not crack along hard box edges.
 */
function attachBoxSmoothNormals(geo) {
  const pos = geo.getAttribute("position");
  if (!pos) return geo;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.lengthSq() > 1e-8) v.normalize();
    else v.set(0, 1, 0);
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  geo.setAttribute("smoothNormal", new THREE.BufferAttribute(out, 3));
  return geo;
}

function buildPrimitiveModel(id, mats) {
  const g = new THREE.Group();
  if (id === "cube") {
    addMesh(g, attachBoxSmoothNormals(new THREE.BoxGeometry(1.16, 1.16, 1.16, 2, 2, 2)), mats.body, { pos: [0, 0.58, 0] });
    const tmpBox = new THREE.BoxGeometry(1.164, 1.164, 1.164);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(tmpBox), mats.guideLine);
    tmpBox.dispose();
    edges.position.set(0, 0.58, 0);
    edges.userData.partRole = "guide";
    g.add(edges);
  } else if (id === "sphere") {
    addMesh(g, new THREE.SphereGeometry(0.64, 36, 24), mats.body, { pos: [0, 0.64, 0] });
  } else if (id === "cylinder") {
    addMesh(g, attachWeldedSmoothNormals(new THREE.CylinderGeometry(0.50, 0.50, 1.36, 36, 4)), mats.body, { pos: [0, 0.68, 0] });
  } else if (id === "cone") {
    addMesh(g, attachWeldedSmoothNormals(new THREE.ConeGeometry(0.62, 1.38, 36, 4)), mats.body, { pos: [0, 0.69, 0] });
  } else if (id === "refbox") {
    const w = 0.88, h = 1.68, d = 0.54;
    addMesh(g, attachBoxSmoothNormals(new THREE.BoxGeometry(w, h, d, 2, 4, 2)), mats.body, { pos: [0, h / 2, 0] });
    const tmpRefBox = new THREE.BoxGeometry(w + 0.006, h + 0.006, d + 0.006);
    const outerEdges = new THREE.LineSegments(new THREE.EdgesGeometry(tmpRefBox), mats.guideLine);
    tmpRefBox.dispose();
    outerEdges.position.set(0, h / 2, 0);
    outerEdges.userData.partRole = "guide";
    g.add(outerEdges);

    const ringPts = [];
    for (const frac of [0.5, 0.72, 0.86]) {
      const y = h * frac;
      const hw = w / 2 + 0.004;
      const hd = d / 2 + 0.004;
      ringPts.push(
        new THREE.Vector3(-hw, y, hd), new THREE.Vector3(hw, y, hd),
        new THREE.Vector3(hw, y, hd), new THREE.Vector3(hw, y, -hd),
        new THREE.Vector3(hw, y, -hd), new THREE.Vector3(-hw, y, -hd),
        new THREE.Vector3(-hw, y, -hd), new THREE.Vector3(-hw, y, hd)
      );
    }
    ringPts.push(new THREE.Vector3(0, 0, d / 2 + 0.005), new THREE.Vector3(0, h, d / 2 + 0.005));
    const guideSegs = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ringPts), mats.guideLine);
    guideSegs.userData.partRole = "guide";
    g.add(guideSegs);
  }
  return g;
}

export class Chi3DScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._defaultToneMapping = THREE.AgXToneMapping !== undefined ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMapping = this._defaultToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this._studioEnv = createProceduralStudioEnv(this.renderer);
    if (this._studioEnv.envMap) {
      this.scene.environment = this._studioEnv.envMap;
      if ("environmentIntensity" in this.scene) this.scene.environmentIntensity = 0.48;
    }
    this._passComposer = new OffscreenPassComposer();
    this._dqsMaterialCache = new WeakMap();
    this._matcapTextures = Object.create(null);
    this.matcapPreset = "plaster";
    this.sobelInk = false;
    this._canvasMirrored = false;
    this._camUndoStack = [];
    this._camDragStartSnap = null;
    this._renderRequestedInTick = false;
    this._isInteracting = false;
    this._boundListeners = [];

    this._onContextLost = (e) => {
      e.preventDefault();
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
      if (this.callbacks.onContextLost) this.callbacks.onContextLost();
    };
    this._onContextRestored = () => {
      this._markShadowDirty();
      this.requestRender();
      if (this.callbacks.onContextRestored) this.callbacks.onContextRestored();
    };
    canvas.addEventListener("webglcontextlost", this._onContextLost, false);
    canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);

    this.focalMm = 50;
    this.camera = new THREE.PerspectiveCamera(focalToFovDeg(this.focalMm), 1, 0.05, 80);

    this.target = new THREE.Vector3(0, 0.86, 0);
    this.theta = 0.42;
    this.phi = 1.40;
    this.radius = 4.35;
    this.rollDeg = 0;
    this.viewLocked = false;

    this.toonTex = createToonGradientTexture();
    this.celConfig = normalizeCelConfig(null);
    this.materials = this._createMaterials();
    this.renderStyle = "clay";
    this.toonOutline = true;

    this.lightState = {
      keyAz: 42,
      keyEl: 46,
      keyInt: 1.75,
      rimAz: -135,
      rimInt: 0.85,
      ambInt: 0.42,
      keyColor: "#fffaf2",
      rimColor: "#b8d4f0"
    };
    this._setupLights();

    this._groundShadow = createGroundShadowCatcher();
    this.showGroundShadow = true;
    this._groundShadow.mesh.visible = true;
    this.scene.add(this._groundShadow.mesh);

    this.grid = new THREE.GridHelper(3.6, 12, 0x7b96ad, 0x5c6873);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.28;
    this.grid.position.y = -0.002;
    this.scene.add(this.grid);
    this.showGrid = true;

    this.subjectGroup = new THREE.Group();
    this.scene.add(this.subjectGroup);

    this.modelId = "mannequin";
    this.headRatio = 6.5;
    this.headScale = 1.0;
    this.bodyRelief = 0.65;
    this.bodyType = "neutral";
    this.surfaceStyle = "human";
    this.detailSurfaceStyle = "planar";
    this.detailSide = "r";
    this.mannequinDeformer = null;
    this.primitiveGroup = null;
    this.primitiveTransform = { scale: 1, rotY: 0 };
    this.externalModels = []; // [{ id, root, fileName, format, meshCount, hasTextures, joints, scale, rotY }]
    this.externalData = null; // currently active entry in externalModels
    this._extSeq = 0;
    this._extTmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
    this._extTmpQuat = new THREE.Quaternion();

    this.mannequinJoints = Object.create(null);
    this.mannequinHandRigs = Object.create(null);
    this.mannequinFootRigs = Object.create(null);
    this.mannequinProportion = null;
    this.standaloneHandRig = null;
    this.standaloneFootCtrl = null;
    this.selectedJointId = null;
    this.wireOverlays = [];
    this.celOutlines = [];
    this.pose = normalizePose(null);
    this.extremities = normalizeExtremities(null);

    this.pivotGizmo = this._createPivotGizmo();
    this.pivotGizmo.visible = false;
    this.scene.add(this.pivotGizmo);

    this.ikMode = false;
    this._hideIkHandles = false;
    this.ikHandles = this._createIkHandles();
    this._ikDrag = null;
    this._camAnim = null;

    this.guides = new PosingGuides(this.scene);
    this.showCom = false;
    this.showGroundContact = false;
    this._isLightTheme = false;

    this.clothWorkshop = null;
    this.clothState = getDefaultClothState("pleat_skirt");
    this._lastTickTime = 0;

    // Reusable math scratch objects (avoid per-frame / per-pointermove GC churn)
    this._tmpVec1 = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpVec3 = new THREE.Vector3();
    this._tmpVec4 = new THREE.Vector3();
    this._tmpVec5 = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpNdc = new THREE.Vector2();
    this._tmpBox = new THREE.Box3();
    this._tmpSize = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpMat4 = new THREE.Matrix4();
    this._tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
    this._tmpPlane = new THREE.Plane();
    this._pickableMeshes = [];

    this._width = 0;
    this._height = 0;
    this._bottomInset = 0;
    this._insetAnim = null;
    this._resizeSuspended = false;

    this._raf = 0;
    this._inTick = false;
    this._needsRender = false;
    this._onTick = this._tick.bind(this);

    this._rebuildSubject();
    this.resetCamera();
    this._applyLighting();

    this.raycaster = new THREE.Raycaster();
    this.pointers = new Map();
    this._tapInfo = null;
    this._jointDrag = null;
    this._lastPinchDist = 0;
    this._lastMid = null;
    this._wheelTimer = null;
    this._bindPointerEvents();

    this.requestRender();
  }

  _createMuscleFiberTextures() {
    const size = 256;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cctx = colorCanvas.getContext("2d");

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext("2d");

    // Base light studio anatomical terracotta-rose (high-value so form & lighting read cleanly)
    cctx.fillStyle = "#d9988e";
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);

    // Longitudinal muscle fascicles along V (top->bottom = origin->insertion)
    for (let x = 0; x < size; x++) {
      const f1 = Math.sin(x * 0.42) * 0.5 + Math.sin(x * 1.15 + 1.3) * 0.35 + Math.sin(x * 2.4 + 0.7) * 0.15;
      const shade = Math.round(f1 * 13);
      const r = Math.max(0, Math.min(255, 217 + shade));
      const g = Math.max(0, Math.min(255, 152 + Math.round(shade * 0.80)));
      const b = Math.max(0, Math.min(255, 142 + Math.round(shade * 0.76)));
      cctx.fillStyle = `rgb(${r},${g},${b})`;
      cctx.fillRect(x, 0, 1, size);

      const bv = Math.max(0, Math.min(255, 128 + Math.round(f1 * 44)));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, 0, 1, size);
    }

    // Subtle perimysium fiber sheen
    for (let i = 0; i < 32; i++) {
      const x = ((i * 73 + 17) % size);
      cctx.fillStyle = i % 3 === 0 ? "rgba(246, 224, 218, 0.24)" : "rgba(176, 108, 98, 0.14)";
      cctx.fillRect(x, 0, 1, size);
    }

    // Smooth myotendinous pale taper near origin (v=0) and insertion (v=1)
    const topGrad = cctx.createLinearGradient(0, 0, 0, size * 0.18);
    topGrad.addColorStop(0.0, "rgba(242, 236, 227, 0.80)");
    topGrad.addColorStop(0.55, "rgba(235, 214, 206, 0.32)");
    topGrad.addColorStop(1.0, "rgba(217, 152, 142, 0.0)");
    cctx.fillStyle = topGrad;
    cctx.fillRect(0, 0, size, size * 0.18);

    const botGrad = cctx.createLinearGradient(0, size * 0.82, 0, size);
    botGrad.addColorStop(0.0, "rgba(217, 152, 142, 0.0)");
    botGrad.addColorStop(0.45, "rgba(235, 214, 206, 0.32)");
    botGrad.addColorStop(1.0, "rgba(242, 236, 227, 0.80)");
    cctx.fillStyle = botGrad;
    cctx.fillRect(0, size * 0.82, size, size * 0.18);

    const colorTex = new THREE.CanvasTexture(colorCanvas);
    colorTex.wrapS = THREE.RepeatWrapping;
    colorTex.wrapT = THREE.ClampToEdgeWrapping;
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.needsUpdate = true;

    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.ClampToEdgeWrapping;
    bumpTex.needsUpdate = true;

    return { colorTex, bumpTex };
  }

  _getMatcapTexture(presetId) {
    const id = MATCAP_PRESET_MAP[presetId] ? presetId : "plaster";
    if (!this._matcapTextures[id]) {
      this._matcapTextures[id] = createMatcapTexture(id);
    }
    return this._matcapTextures[id];
  }

  _createMaterials() {
    const muscleTex = this._createMuscleFiberTextures();
    this._muscleTex = muscleTex;
    const clayBody = new THREE.MeshStandardMaterial({
      color: 0xece6de,
      roughness: 0.68,
      metalness: 0.02
    });
    const clayJoint = new THREE.MeshStandardMaterial({
      color: 0xc9bfb2,
      roughness: 0.64,
      metalness: 0.04
    });
    const clayMuscle = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: muscleTex.colorTex,
      bumpMap: muscleTex.bumpTex,
      bumpScale: 0.0032,
      roughness: 0.68,
      metalness: 0.03
    });
    const clayTendon = new THREE.MeshStandardMaterial({
      color: 0xf1ece3,
      roughness: 0.56,
      metalness: 0.03
    });
    const clayBone = new THREE.MeshStandardMaterial({
      color: 0xf7f3eb,
      roughness: 0.48,
      metalness: 0.03
    });
    const clayCore = new THREE.MeshStandardMaterial({
      color: 0xc2928a,
      roughness: 0.80,
      metalness: 0.02
    });
    const claySelected = new THREE.MeshStandardMaterial({
      color: 0x8eb4d4,
      emissive: 0x1d354a,
      emissiveIntensity: 0.35,
      roughness: 0.62,
      metalness: 0.06
    });

    const toonBody = new THREE.MeshToonMaterial({
      color: 0xefeae3,
      gradientMap: this.toonTex
    });
    const toonJoint = new THREE.MeshToonMaterial({
      color: 0xc7beb2,
      gradientMap: this.toonTex
    });
    const toonMuscle = new THREE.MeshToonMaterial({
      color: 0xdfa69e,
      gradientMap: this.toonTex
    });
    const toonTendon = new THREE.MeshToonMaterial({
      color: 0xf3eee6,
      gradientMap: this.toonTex
    });
    const toonBone = new THREE.MeshToonMaterial({
      color: 0xf9f5ed,
      gradientMap: this.toonTex
    });
    const toonCore = new THREE.MeshToonMaterial({
      color: 0xc9968e,
      gradientMap: this.toonTex
    });
    const toonSelected = new THREE.MeshToonMaterial({
      color: 0x8eb4d4,
      gradientMap: this.toonTex
    });

    const wireOccluder = new THREE.MeshBasicMaterial({
      color: 0x1d252d,
      transparent: true,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const wireLine = new THREE.MeshBasicMaterial({
      color: 0xdce8f4,
      wireframe: true,
      transparent: true,
      opacity: 0.88
    });
    const wireSelected = new THREE.MeshBasicMaterial({
      color: 0x8ac4f2,
      wireframe: true,
      transparent: true,
      opacity: 1.0
    });
    const wireSkinned = new THREE.MeshBasicMaterial({
      color: 0xdce8f4,
      wireframe: true
    });

    const guideLine = new THREE.LineBasicMaterial({
      color: 0x5c7288,
      transparent: true,
      opacity: 0.58
    });

    const celBody = this._createCelMaterial(0xeae3da);
    const celJoint = this._createCelMaterial(0xcbc2b5);
    const celMuscle = this._createCelMaterial(0xdca39a);
    const celTendon = this._createCelMaterial(0xede7dd);
    const celBone = this._createCelMaterial(0xf4efe5);
    const celCore = this._createCelMaterial(0xc6948c);
    const celSelected = this._createCelMaterial(0x86b2d8);
    const celOutline = this._createCelOutlineMaterial();
    const matcapTex = this._getMatcapTexture(this.matcapPreset);
    const matcapBody = new THREE.MeshMatcapMaterial({ matcap: matcapTex, color: 0xffffff });
    const matcapSelected = new THREE.MeshMatcapMaterial({ matcap: matcapTex, color: 0x9ac4e8 });
    const matcapCloth = new THREE.MeshMatcapMaterial({ matcap: matcapTex, color: 0xffffff, side: THREE.DoubleSide });

    return {
      clay: {
        body: clayBody,
        joint: clayJoint,
        muscle: clayMuscle,
        tendon: clayTendon,
        bone: clayBone,
        core: clayCore,
        selected: claySelected
      },
      toon: {
        body: toonBody,
        joint: toonJoint,
        muscle: toonMuscle,
        tendon: toonTendon,
        bone: toonBone,
        core: toonCore,
        selected: toonSelected
      },
      cel: {
        body: celBody,
        joint: celJoint,
        muscle: celMuscle,
        tendon: celTendon,
        bone: celBone,
        core: celCore,
        selected: celSelected
      },
      matcap: {
        body: matcapBody,
        selected: matcapSelected,
        cloth: matcapCloth
      },
      celOutline,
      wire: { occluder: wireOccluder, line: wireLine, selected: wireSelected, skinned: wireSkinned },
      guideLine
    };
  }

  _getDqsMaterial(kind, dqsUniforms) {
    if (!dqsUniforms) return null;
    let map = this._dqsMaterialCache.get(dqsUniforms);
    if (!map) {
      map = Object.create(null);
      this._dqsMaterialCache.set(dqsUniforms, map);
    }
    if (map[kind]) return map[kind];

    let mat = null;
    if (kind === "clay") {
      mat = patchMaterialForDqs(this.materials.clay.body.clone(), dqsUniforms);
    } else if (kind === "toon") {
      mat = patchMaterialForDqs(this.materials.toon.body.clone(), dqsUniforms);
    } else if (kind === "matcap") {
      mat = patchMaterialForDqs(this.materials.matcap.body.clone(), dqsUniforms);
    } else if (kind === "cel") {
      mat = this._createCelMaterial(0xeae3da, { dqsUniforms });
    } else if (kind === "celOutline") {
      mat = this._createCelOutlineMaterial({ dqsUniforms });
    } else if (kind === "wireOccluder") {
      mat = patchMaterialForDqs(this.materials.wire.occluder.clone(), dqsUniforms);
    } else if (kind === "wireLine") {
      mat = patchMaterialForDqs(this.materials.wire.line.clone(), dqsUniforms);
    }
    if (mat) map[kind] = mat;
    return mat;
  }

  _createCelMaterial(baseColorHex, opts = {}) {
    const preset = CEL_PRESET_MAP[this.celConfig.preset] || CEL_PRESETS[0];
    const hasMap = Boolean(opts.map);
    const dqsUniforms = opts.dqsUniforms || null;
    const isDqs = Boolean(dqsUniforms);
    const uniforms = {
      uKeyDir: { value: new THREE.Vector3(0.46, 0.72, 0.52).normalize() },
      uRimDir: { value: new THREE.Vector3(-0.64, 0.41, -0.64).normalize() },
      uKeyInt: { value: 1.75 },
      uAmbInt: { value: 0.42 },
      uRimInt: { value: 0.55 },
      uBaseColor: { value: new THREE.Color(baseColorHex) },
      uLitTint: { value: new THREE.Color(preset.litTint) },
      uShadowTint: { value: new THREE.Color(preset.shadowTint) },
      uDeepTint: { value: new THREE.Color(preset.deepTint) },
      uRimColor: { value: new THREE.Color(preset.rimColor) },
      uInkColor: { value: new THREE.Color(preset.inkColor) },
      uShadowShift: { value: this.celConfig.shadowShift },
      uDeepStrength: { value: this.celConfig.deepShadow },
      uGrazingInk: { value: opts.grazingInk ? 0.65 : 0.16 },
      uHasMap: { value: hasMap ? 1.0 : 0.0 },
      uMap: { value: opts.map || null },
      uPassMode: { value: 0.0 } // 0=normal cel, 1=shadow-only multiply pass, 2=rim-only screen pass, 3=flat base pass
    };
    if (isDqs) {
      uniforms.uDqR = dqsUniforms.uDqR;
      uniforms.uDqD = dqsUniforms.uDqD;
    }
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        #include <common>
        ${isDqs ? DQS_VERTEX_PARS : "#include <skinning_pars_vertex>"}
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 objectNormal = vec3(normal);
          vec3 transformed = vec3(position);
          ${isDqs
            ? "chi3dEvalDqs(position, normal, transformed, objectNormal);"
            : "#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>"}
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          // Exact inverse-transpose world normal (correct under non-uniform limb/primitive scaling!)
          vec3 viewN = normalize(normalMatrix * objectNormal);
          vWorldNormal = normalize((vec4(viewN, 0.0) * viewMatrix).xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uKeyDir;
        uniform vec3 uRimDir;
        uniform float uKeyInt;
        uniform float uAmbInt;
        uniform float uRimInt;
        uniform vec3 uBaseColor;
        uniform vec3 uLitTint;
        uniform vec3 uShadowTint;
        uniform vec3 uDeepTint;
        uniform vec3 uRimColor;
        uniform vec3 uInkColor;
        uniform float uShadowShift;
        uniform float uDeepStrength;
        uniform float uGrazingInk;
        uniform float uHasMap;
        uniform sampler2D uMap;
        uniform float uPassMode;

        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uKeyDir);
          vec3 R = normalize(uRimDir);

          vec3 baseCol = uBaseColor;
          if (uHasMap > 0.5) {
            baseCol *= texture2D(uMap, vUv).rgb;
          }

          float ndl = dot(N, L);
          float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);

          float shadeSignal = ndl + uShadowShift - 0.14;
          float aa = 0.028;
          float litMask = smoothstep(-aa, aa, shadeSignal);
          float deepMask = smoothstep(-0.40 - aa, -0.40 + aa, shadeSignal);
          float deepMix = mix(1.0, deepMask, uDeepStrength);

          float hemiBounce = mix(0.88, 1.04, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
          float ambLift = clamp((uAmbInt - 0.42) * 0.10, -0.05, 0.08);
          float keyGain = clamp(0.88 + (uKeyInt - 1.55) * 0.10, 0.74, 1.04);

          if (uPassMode > 0.5 && uPassMode < 1.5) {
            // Isolated Shadow Multiply Pass: white where lit, cool/warm tinted where in 1st/2nd shadow
            vec3 sh1 = clamp(uShadowTint * hemiBounce + vec3(ambLift * 0.35), 0.0, 1.0);
            vec3 sh2 = clamp(uDeepTint * hemiBounce + vec3(ambLift * 0.18), 0.0, 1.0);
            vec3 shOnly = mix(mix(sh2, sh1, deepMix), vec3(1.0), litMask);
            gl_FragColor = vec4(shOnly, 1.0);
            #include <colorspace_fragment>
            return;
          }

          float rimDot = max(0.0, dot(N, R));
          float fresnel = 1.0 - ndv;
          float rimVal = fresnel * (0.28 + 0.72 * smoothstep(-0.15, 0.45, rimDot));
          float rimMask = smoothstep(0.54, 0.63, rimVal) * clamp(uRimInt, 0.0, 1.4);

          if (uPassMode > 1.5 && uPassMode < 2.5) {
            // Isolated Rim Highlight Pass (for Screen / Add layer)
            float ra = clamp(rimMask * 0.85, 0.0, 1.0);
            gl_FragColor = vec4(uRimColor, ra);
            #include <colorspace_fragment>
            return;
          }

          vec3 shadow1 = clamp(baseCol * uShadowTint * hemiBounce + vec3(ambLift * 0.45), 0.0, 1.0);
          vec3 shadow2 = clamp(baseCol * uDeepTint * hemiBounce + vec3(ambLift * 0.25), 0.0, 1.0);
          vec3 shadowTone = mix(shadow2, shadow1, deepMix);

          float litGrad = 0.90 + 0.10 * smoothstep(0.10, 0.88, ndl);
          vec3 litTone = clamp(baseCol * uLitTint * litGrad * mix(0.95, 1.02, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * keyGain, 0.0, 1.0);

          if (uPassMode > 2.5) {
            // Flat Base Color / Soft Lit Pass
            gl_FragColor = vec4(litTone, 1.0);
            #include <colorspace_fragment>
            return;
          }

          vec3 col = mix(shadowTone, litTone, litMask);

          vec3 H = normalize(L + V);
          float spec = smoothstep(0.945, 0.970, dot(N, H)) * litMask * 0.18;
          col = mix(col, uRimColor, spec);
          col = mix(col, uRimColor, clamp(rimMask * 0.42, 0.0, 0.48));

          if (uGrazingInk > 0.01) {
            float gInk = (1.0 - smoothstep(0.11, 0.24, ndv)) * uGrazingInk;
            col = mix(col, uInkColor, gInk);
          }

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: opts.side !== undefined ? opts.side : THREE.FrontSide
    });
  }

  _createCelOutlineMaterial(opts = {}) {
    const preset = CEL_PRESET_MAP[this.celConfig.preset] || CEL_PRESETS[0];
    const dqsUniforms = opts.dqsUniforms || null;
    const isDqs = Boolean(dqsUniforms);
    const uniforms = {
      uInkColor: { value: new THREE.Color(preset.inkColor) },
      uOutlineWidth: { value: this.celConfig.outline },
      uAspect: { value: 1.0 }
    };
    if (isDqs) {
      uniforms.uDqR = dqsUniforms.uDqR;
      uniforms.uDqD = dqsUniforms.uDqD;
    }
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        #include <common>
        attribute vec3 smoothNormal;
        ${isDqs ? DQS_VERTEX_PARS : "#include <skinning_pars_vertex>"}
        uniform float uOutlineWidth;
        uniform float uAspect;
        void main() {
          vec3 srcNorm = length(smoothNormal) > 1e-4 ? smoothNormal : normal;
          vec3 objectNormal = srcNorm;
          vec3 transformed = vec3(position);
          ${isDqs
            ? "chi3dEvalDqs(position, srcNorm, transformed, objectNormal);"
            : "#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>"}
          vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
          // View-space Z bias (invariant to camera near/far changes!)
          mvPos.z -= 0.0022;
          vec4 clipPos = projectionMatrix * mvPos;
          vec3 viewNormal = normalize(normalMatrix * objectNormal);
          vec2 clipNorm = (mat3(projectionMatrix) * viewNormal).xy;
          float len = length(clipNorm);
          vec2 dir = len > 1e-5 ? (clipNorm / len) : vec2(0.0);
          // Distance-clamped width prevents over-bloated outlines at telephoto/far zoom
          float distFactor = clamp(3.6 / max(-mvPos.z, 0.6), 0.65, 1.35);
          float scale = uOutlineWidth * 0.0033 * distFactor;
          vec2 aspectScale = vec2(uAspect > 0.01 ? (1.0 / uAspect) : 1.0, 1.0);
          clipPos.xy += dir * scale * aspectScale * clipPos.w;
          gl_Position = clipPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uInkColor;
        void main() {
          gl_FragColor = vec4(uInkColor, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: true
    });
  }

  _syncCelUniforms() {
    const ls = this.lightState;
    const cfg = this.celConfig;
    const preset = CEL_PRESET_MAP[cfg.preset] || CEL_PRESETS[0];

    const kAz = ls.keyAz * DEG2RAD;
    const kEl = ls.keyEl * DEG2RAD;
    const kx = Math.cos(kEl) * Math.sin(kAz);
    const ky = Math.sin(kEl);
    const kz = Math.cos(kEl) * Math.cos(kAz);

    const rAz = ls.rimAz * DEG2RAD;
    const rEl = 24 * DEG2RAD;
    const rx = Math.cos(rEl) * Math.sin(rAz);
    const ry = Math.sin(rEl);
    const rz = Math.cos(rEl) * Math.cos(rAz);

    const rimEffective = cfg.rim * Math.max(0.25, Math.min(1.6, ls.rimInt * 0.95));
    const applyToMat = (mat, isSkinned = false) => {
      if (!mat || !mat.uniforms || !mat.uniforms.uKeyDir) return;
      const u = mat.uniforms;
      u.uKeyDir.value.set(kx, ky, kz).normalize();
      u.uRimDir.value.set(rx, ry, rz).normalize();
      u.uKeyInt.value = ls.keyInt;
      u.uAmbInt.value = ls.ambInt;
      u.uRimInt.value = rimEffective;
      u.uLitTint.value.setHex(preset.litTint);
      u.uShadowTint.value.setHex(preset.shadowTint);
      u.uDeepTint.value.setHex(preset.deepTint);
      u.uRimColor.value.setHex(preset.rimColor);
      u.uInkColor.value.setHex(preset.inkColor);
      u.uShadowShift.value = cfg.shadowShift;
      u.uDeepStrength.value = cfg.deepShadow;
      u.uGrazingInk.value = cfg.outline > 0.01
        ? (isSkinned ? Math.min(0.85, 0.35 + cfg.outline * 0.32) : Math.min(0.32, cfg.outline * 0.14))
        : 0.0;
    };

    for (const key of Object.keys(this.materials.cel)) {
      applyToMat(this.materials.cel[key], false);
    }

    const syncOutline = (mat) => {
      if (!mat || !mat.uniforms || !mat.uniforms.uOutlineWidth) return;
      mat.uniforms.uInkColor.value.setHex(preset.inkColor);
      mat.uniforms.uOutlineWidth.value = cfg.outline;
      mat.uniforms.uAspect.value = this.camera ? this.camera.aspect : 1.0;
    };
    syncOutline(this.materials.celOutline);

    if (this.mannequinDeformer && this.mannequinDeformer.dqsUniforms) {
      const dMap = this._dqsMaterialCache.get(this.mannequinDeformer.dqsUniforms);
      if (dMap) {
        if (dMap.cel) applyToMat(dMap.cel, false);
        if (dMap.celOutline) syncOutline(dMap.celOutline);
      }
    }

    for (const ext of this.externalModels) {
      if (!ext || !ext.root) continue;
      ext.root.traverse((n) => {
        if (n.isMesh && n.userData && n.userData.celMaterial) {
          applyToMat(n.userData.celMaterial, !!n.isSkinnedMesh);
        }
      });
    }
  }

  _createPivotGizmo() {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8cc0e8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.renderOrder = 98;

    const dotGeo = new THREE.CircleGeometry(0.24, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.renderOrder = 99;

    group.add(ring);
    group.add(dot);
    group.renderOrder = 98;
    return group;
  }

  _getJointWorldPos(jointId, out) {
    if (this.mannequinDeformer && typeof this.mannequinDeformer.getVisualJointWorldPosition === "function") {
      if (this.mannequinDeformer.getVisualJointWorldPosition(jointId, out)) return true;
    }
    const j = this.mannequinJoints[jointId];
    if (!j) return false;
    j.getWorldPosition(out);
    return true;
  }

  _updatePivotGizmo(forceHide = false) {
    if (forceHide || this.modelId !== "mannequin" || !this.selectedJointId) {
      this.pivotGizmo.visible = false;
      return;
    }
    this.subjectGroup.updateMatrixWorld(true);
    const pos = this._tmpVec1;
    if (!this._getJointWorldPos(this.selectedJointId, pos)) {
      this.pivotGizmo.visible = false;
      return;
    }
    this.pivotGizmo.position.copy(pos);
    this.pivotGizmo.quaternion.copy(this.camera.quaternion);
    const dist = this.camera.position.distanceTo(pos);
    const fovScale = Math.tan((this.camera.fov * DEG2RAD) * 0.5) / 0.24;
    const s = Math.max(0.025, Math.min(0.11, dist * fovScale * 0.022));
    this.pivotGizmo.scale.setScalar(s);
    this.pivotGizmo.visible = true;
  }

  _createIkHandles() {
    const specs = [
      { id: "lHand", rootId: "lShoulder", midId: "lElbow", isLeg: false, sideSign: 1 },
      { id: "rHand", rootId: "rShoulder", midId: "rElbow", isLeg: false, sideSign: -1 },
      { id: "lFoot", rootId: "lHip", midId: "lKnee", isLeg: true, sideSign: 1 },
      { id: "rFoot", rootId: "rHip", midId: "rKnee", isLeg: true, sideSign: -1 }
    ];
    const handles = [];
    for (const sp of specs) {
      const group = new THREE.Group();
      const ringGeo = new THREE.RingGeometry(0.75, 1.0, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: sp.isLeg ? 0x6ec4a0 : 0x7eb4e2,
        transparent: true,
        opacity: 0.80,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.renderOrder = 96;

      const fillGeo = new THREE.CircleGeometry(0.28, 16);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false
      });
      const fill = new THREE.Mesh(fillGeo, fillMat);
      fill.renderOrder = 97;

      group.add(ring);
      group.add(fill);
      group.visible = false;
      group.renderOrder = 96;
      this.scene.add(group);
      handles.push({ ...sp, group, ringMat, worldPos: new THREE.Vector3() });
    }
    return handles;
  }

  _updateIkHandles(forceHide = false) {
    const show = !forceHide && !this._hideIkHandles && this.ikMode && this.modelId === "mannequin" && !this.viewLocked;
    if (!show) {
      for (const h of this.ikHandles) h.group.visible = false;
      return;
    }
    this.subjectGroup.updateMatrixWorld(true);
    const fovScale = Math.tan((this.camera.fov * DEG2RAD) * 0.5) / 0.24;
    for (const h of this.ikHandles) {
      if (!this._getJointWorldPos(h.id, h.worldPos)) {
        h.group.visible = false;
        continue;
      }
      h.group.position.copy(h.worldPos);
      h.group.quaternion.copy(this.camera.quaternion);
      const dist = this.camera.position.distanceTo(h.worldPos);
      const activeMul = (this._ikDrag && this._ikDrag.endId === h.id) ? 1.24 : 1.0;
      const s = Math.max(0.022, Math.min(0.072, dist * fovScale * 0.0175)) * activeMul;
      h.group.scale.setScalar(s);
      h.ringMat.opacity = (this._ikDrag && this._ikDrag.endId === h.id) ? 0.98 : 0.78;
      h.group.visible = true;
    }
  }

  _updateGuides(forceHide = false) {
    if (!this.guides) return;
    this.guides.update(
      {
        modelId: this.modelId,
        subjectGroup: this.subjectGroup,
        mannequinJoints: this.mannequinJoints,
        mannequinProportion: this.mannequinProportion,
        mannequinDeformer: this.mannequinDeformer
      },
      this.camera,
      forceHide || this.modelId === "cloth"
    );
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xf8f5f0, 0x6b7b8e, 0.46);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffaf2, 1.75);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 14.0;
    const sc = 1.55;
    this.keyLight.shadow.camera.left = -sc;
    this.keyLight.shadow.camera.right = sc;
    this.keyLight.shadow.camera.top = sc;
    this.keyLight.shadow.camera.bottom = -sc;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.022;
    this.keyLight.shadow.radius = 2.6;
    this.keyLight.target.position.set(0, 0.82, 0);
    this.scene.add(this.keyLight.target);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xb8d4f0, 0.85);
    this.scene.add(this.rimLight);
  }

  _clearSubject() {
    this.wireOverlays = [];
    this.celOutlines = [];
    if (this.mannequinDeformer) {
      if (this.mannequinDeformer.dqsUniforms) {
        const dMap = this._dqsMaterialCache.get(this.mannequinDeformer.dqsUniforms);
        if (dMap) {
          for (const k of Object.keys(dMap)) {
            if (dMap[k] && typeof dMap[k].dispose === "function") dMap[k].dispose();
          }
          this._dqsMaterialCache.delete(this.mannequinDeformer.dqsUniforms);
        }
      }
      if (typeof this.mannequinDeformer.dispose === "function") {
        this.mannequinDeformer.dispose();
      }
      this.mannequinDeformer = null;
    }
    this.mannequinJoints = Object.create(null);
    this.mannequinHandRigs = Object.create(null);
    this.mannequinFootRigs = Object.create(null);
    this.mannequinProportion = null;
    this.standaloneHandRig = null;
    this.standaloneFootCtrl = null;
    this.primitiveGroup = null;
    while (this.subjectGroup.children.length > 0) {
      const child = this.subjectGroup.children[0];
      const isExternal = this.externalModels.some((m) => m.root === child);
      const isCloth = this.clothWorkshop && child === this.clothWorkshop.root;
      if (!isExternal && !isCloth) {
        child.traverse((n) => {
          if (n.geometry) n.geometry.dispose();
        });
      }
      this.subjectGroup.remove(child);
    }
  }

  _disposeExternalEntry(entry) {
    if (!entry) return;
    entry.rawBuffer = null;
    if (!entry.root) return;
    const disposedTex = new Set();
    const disposedSkel = new Set();
    const texKeys = [
      "map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap",
      "aoMap", "bumpMap", "alphaMap", "lightMap", "specularMap", "envMap"
    ];
    entry.root.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
      if (n.isSkinnedMesh && n.skeleton && typeof n.skeleton.dispose === "function" && !disposedSkel.has(n.skeleton)) {
        disposedSkel.add(n.skeleton);
        n.skeleton.dispose();
      }
      if (n.userData && n.userData.celMaterial && typeof n.userData.celMaterial.dispose === "function") {
        n.userData.celMaterial.dispose();
        n.userData.celMaterial = null;
      }
      const orig = n.userData && n.userData.origMaterial;
      if (orig) {
        const list = Array.isArray(orig) ? orig : [orig];
        for (const m of list) {
          if (!m) continue;
          for (const tk of texKeys) {
            const t = m[tk];
            if (t && typeof t.dispose === "function" && !disposedTex.has(t)) {
              disposedTex.add(t);
              t.dispose();
            }
          }
          if (typeof m.dispose === "function") m.dispose();
        }
      }
    });
  }

  _disposeExternal() {
    for (const entry of this.externalModels) {
      this._disposeExternalEntry(entry);
    }
    this.externalModels = [];
    this.externalData = null;
  }

  _rebuildSubject() {
    this._clearSubject();
    const initMats = {
      body: this.materials.clay.body,
      joint: this.materials.clay.joint,
      muscle: this.materials.clay.muscle,
      tendon: this.materials.clay.tendon,
      bone: this.materials.clay.bone,
      core: this.materials.clay.core,
      guideLine: this.materials.guideLine
    };

    const isDetailModel = this.modelId === "head" || this.modelId === "hand" || this.modelId === "foot";
    const detailFlat = this.detailSurfaceStyle === "planar";
    setActiveModelStyle(isDetailModel ? (detailFlat ? "planar" : "smooth") : this.surfaceStyle);

    this.mannequinDeformer = null;
    if (this.modelId === "mannequin") {
      const { root, joints, handRigs, footRigs, proportion, deformer } = buildArticulatedMannequin(initMats, {
        headRatio: this.headRatio,
        headScale: this.headScale,
        bodyRelief: this.bodyRelief,
        bodyType: this.bodyType,
        surfaceStyle: this.surfaceStyle
      });
      this.mannequinJoints = joints;
      this.mannequinHandRigs = handRigs;
      this.mannequinFootRigs = footRigs;
      this.mannequinProportion = proportion;
      this.mannequinDeformer = deformer || null;
      this.subjectGroup.add(root);
      this._applyPoseToRig();
      this._applyExtremitiesToRig();
    } else if (this.modelId === "head") {
      this.subjectGroup.add(
        buildStandaloneSculptedHead(initMats, this.bodyType, detailFlat)
      );
    } else if (this.modelId === "hand") {
      const side = this.detailSide === "l" ? "l" : "r";
      const presetId = this.extremities[side + "Hand"];
      const built = buildStandaloneSculptedHand(initMats, this.bodyType, detailFlat, side, presetId);
      this.standaloneHandRig = built.handRig;
      this.subjectGroup.add(built.root);
    } else if (this.modelId === "foot") {
      const side = this.detailSide === "l" ? "l" : "r";
      const presetId = this.extremities[side + "Foot"];
      const built = buildStandaloneSculptedFoot(initMats, this.bodyType, detailFlat, side, presetId);
      this.standaloneFootCtrl = built;
      this.subjectGroup.add(built.root);
    } else if (this.modelId === "cloth") {
      if (!this.clothWorkshop) {
        const maxAniso = this.renderer.capabilities ? this.renderer.capabilities.getMaxAnisotropy() : 4;
        this.clothWorkshop = new ClothWorkshop(this.toonTex, maxAniso);
      }
      this.clothWorkshop.setLightTheme(this._isLightTheme);
      this.clothWorkshop.setLightState(this.lightState);
      this.clothWorkshop.setToonOutline(this.toonOutline);
      if (typeof this.clothWorkshop.setCelConfig === "function") {
        this.clothWorkshop.setCelConfig(this.celConfig);
      }
      this.clothWorkshop.setState(this.clothState, { warmUp: true });
      this.subjectGroup.add(this.clothWorkshop.root);
    } else if (this.modelId === "external" && this.externalData) {
      this.subjectGroup.add(this.externalData.root);
    } else {
      const primRoot = buildPrimitiveModel(this.modelId, initMats);
      primRoot.scale.setScalar(this.primitiveTransform.scale);
      primRoot.rotation.y = this.primitiveTransform.rotY * DEG2RAD;
      this.primitiveGroup = primRoot;
      this.subjectGroup.add(primRoot);
    }

    // Add wireframe & cel-outline overlay clones for both static meshes AND SkinnedMeshes (external rigged GLB/VRM/PMX!)
    const baseMeshes = [];
    const skinnedMeshes = [];
    this._pickableMeshes = [];
    if (this.modelId !== "cloth") {
      this.subjectGroup.traverse((n) => {
        if (!n.isMesh) return;
        if (n.userData && n.userData.isWireOverlay) {
          this.wireOverlays.push(n);
          return;
        }
        if (n.userData && n.userData.isCelOutline) {
          this.celOutlines.push(n);
          return;
        }
        if (n.isSkinnedMesh) {
          n.castShadow = true;
          n.receiveShadow = true;
          if (!n.userData || !n.userData._hasOverlays) {
            skinnedMeshes.push(n);
          }
        } else {
          if (!n.userData || !n.userData._hasOverlays) {
            baseMeshes.push(n);
          }
          if (n.userData && n.userData.jointId) {
            this._pickableMeshes.push(n);
          }
        }
      });
      for (const m of baseMeshes) {
        m.userData._hasOverlays = true;
        m.castShadow = true;
        m.receiveShadow = true;
        const dqsU = m.userData && m.userData.dqsUniforms;
        const wireMat = dqsU ? this._getDqsMaterial("wireLine", dqsU) : this.materials.wire.line;
        const outlineMat = dqsU ? this._getDqsMaterial("celOutline", dqsU) : this.materials.celOutline;

        const overlay = new THREE.Mesh(m.geometry, wireMat);
        overlay.position.copy(m.position);
        overlay.rotation.copy(m.rotation);
        overlay.scale.copy(m.scale).multiplyScalar(1.003);
        overlay.userData.isWireOverlay = true;
        overlay.userData.dqsUniforms = dqsU || null;
        overlay.userData.jointId = m.userData.jointId || null;
        overlay.frustumCulled = !dqsU;
        overlay.visible = false;
        m.parent.add(overlay);
        this.wireOverlays.push(overlay);

        const outline = new THREE.Mesh(m.geometry, outlineMat);
        outline.position.copy(m.position);
        outline.rotation.copy(m.rotation);
        outline.scale.copy(m.scale);
        outline.userData.isCelOutline = true;
        outline.userData.dqsUniforms = dqsU || null;
        outline.userData.jointId = m.userData.jointId || null;
        outline.frustumCulled = !dqsU;
        outline.visible = false;
        m.parent.add(outline);
        this.celOutlines.push(outline);
      }
      for (const sm of skinnedMeshes) {
        sm.userData._hasOverlays = true;
        if (sm.skeleton && sm.geometry) {
          const outline = new THREE.SkinnedMesh(sm.geometry, this.materials.celOutline);
          outline.position.copy(sm.position);
          outline.rotation.copy(sm.rotation);
          outline.scale.copy(sm.scale);
          outline.bind(sm.skeleton, sm.bindMatrix);
          outline.frustumCulled = false;
          outline.userData.isCelOutline = true;
          outline.visible = false;
          sm.parent.add(outline);
          this.celOutlines.push(outline);
        }
      }
    }

    this._syncCelUniforms();
    this._applyMaterials();
    if (this.guides) {
      this.guides.indexSubject(this.subjectGroup, this.modelId);
    }
    this._fitShadowCameraToSubject();
    this._markShadowDirty();
    this.requestRender();
  }

  _fitShadowCameraToSubject() {
    if (!this.keyLight || !this.keyLight.shadow) return;
    const cam = this.keyLight.shadow.camera;
    const box = new THREE.Box3();
    this.subjectGroup.updateMatrixWorld(true);
    this.subjectGroup.traverse((n) => {
      if (!n.isMesh || !n.visible) return;
      if (n.userData && (n.userData.isWireOverlay || n.userData.isCelOutline)) return;
      if (n.userData && n.userData.isSeamlessHuman) {
        // Approximate bounds from totalHeight for GPU-skinned human without CPU skinning
        const h = this.mannequinProportion ? this.mannequinProportion.totalHeight : 1.7;
        box.expandByPoint(new THREE.Vector3(-0.75, -0.1, -0.75));
        box.expandByPoint(new THREE.Vector3(0.75, h + 0.15, 0.75));
        return;
      }
      box.expandByObject(n);
    });
    if (box.isEmpty()) {
      cam.left = -1.55; cam.right = 1.55; cam.top = 1.55; cam.bottom = -1.55;
      this.keyLight.target.position.set(0, 0.82, 0);
      cam.updateProjectionMatrix();
      return;
    }
    const center = box.getCenter(this._tmpVec1);
    const size = box.getSize(this._tmpVec2);
    const half = Math.max(0.55, Math.min(4.2, Math.max(size.x, size.y, size.z) * 0.78 + 0.25));
    this.keyLight.target.position.copy(center);
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 0.5;
    cam.far = Math.max(14.0, half * 6 + 10);
    cam.updateProjectionMatrix();
  }

  _getExternalCelMaterial(node) {
    if (node.userData.celMaterial) return node.userData.celMaterial;
    const orig = Array.isArray(node.userData.origMaterial)
      ? node.userData.origMaterial[0]
      : node.userData.origMaterial;
    const map = orig && orig.map ? orig.map : null;
    const colorHex = orig && orig.color && typeof orig.color.getHex === "function"
      ? orig.color.getHex()
      : 0xf5f0e9;
    const mat = this._createCelMaterial(map ? 0xffffff : colorHex, {
      map,
      grazingInk: !!node.isSkinnedMesh,
      side: orig && orig.side !== undefined ? orig.side : THREE.FrontSide
    });
    node.userData.celMaterial = mat;
    this._syncCelUniforms();
    return mat;
  }

  _applyMaterials(hideSelection = false) {
    const style = this.renderStyle;
    const sel = hideSelection ? null : this.selectedJointId;
    const showCelOutline = style === "cel" && this.celConfig.outline > 0.01;

    this.renderer.toneMapping = (style === "toon" || style === "cel" || style === "matcap")
      ? THREE.NoToneMapping
      : this._defaultToneMapping;
    if (this.keyLight) {
      this.keyLight.castShadow = style !== "wireframe" && style !== "matcap";
    }
    if (this._groundShadow && this._groundShadow.mesh) {
      this._groundShadow.mesh.visible = Boolean(this.showGroundShadow && style !== "wireframe" && style !== "matcap");
    }
    this.materials.guideLine.opacity = style === "wireframe" ? 0.85 : (style === "cel" ? 0.36 : 0.48);
    this.materials.guideLine.color.setHex(
      style === "wireframe" ? 0x9ec7eb : (style === "cel" ? 0x3b4a62 : 0x5c7288)
    );

    if (this.modelId === "cloth" && this.clothWorkshop) {
      if (typeof this.clothWorkshop.setCelConfig === "function") {
        this.clothWorkshop.setCelConfig(this.celConfig);
      }
      if (typeof this.clothWorkshop.setMatcapMaterial === "function") {
        this.clothWorkshop.setMatcapMaterial(this.materials.matcap.cloth);
      }
      this.clothWorkshop.setRenderStyle(style);
      this.clothWorkshop.setCaptureMode(hideSelection);
      this._markShadowDirty();
      this.requestRender();
      return;
    }

    this.subjectGroup.traverse((node) => {
      if (!node.isMesh) return;
      const dqsU = node.userData && node.userData.dqsUniforms;
      const isSelected = Boolean(sel && !node.userData.isSeamlessHuman && node.userData.jointId === sel);
      if (node.userData.isWireOverlay) {
        node.visible = style === "wireframe";
        node.material = dqsU
          ? this._getDqsMaterial("wireLine", dqsU)
          : (isSelected ? this.materials.wire.selected : this.materials.wire.line);
        return;
      }
      if (node.userData.isCelOutline) {
        node.visible = showCelOutline;
        return;
      }

      if (style === "original" && node.userData.origMaterial) {
        node.material = node.userData.origMaterial;
        return;
      }
      if (style === "wireframe") {
        node.material = dqsU
          ? this._getDqsMaterial("wireOccluder", dqsU)
          : (node.isSkinnedMesh ? this.materials.wire.skinned : this.materials.wire.occluder);
      } else if (style === "matcap") {
        node.material = dqsU
          ? this._getDqsMaterial("matcap", dqsU)
          : (isSelected ? this.materials.matcap.selected : this.materials.matcap.body);
      } else if (style === "cel") {
        if (dqsU) {
          node.material = this._getDqsMaterial("cel", dqsU);
        } else if (this.modelId === "external" && node.userData.origMaterial) {
          node.material = this._getExternalCelMaterial(node);
        } else if (isSelected) {
          node.material = this.materials.cel.selected;
        } else {
          node.material = this.materials.cel[node.userData.partRole] || this.materials.cel.body;
        }
      } else if (style === "toon") {
        node.material = dqsU
          ? this._getDqsMaterial("toon", dqsU)
          : (isSelected ? this.materials.toon.selected : (this.materials.toon[node.userData.partRole] || this.materials.toon.body));
      } else {
        node.material = dqsU
          ? this._getDqsMaterial("clay", dqsU)
          : (isSelected ? this.materials.clay.selected : (this.materials.clay[node.userData.partRole] || this.materials.clay.body));
      }
    });
    this._syncCelUniforms();
    this._markShadowDirty();
    this.requestRender();
  }

  _applyShoulderShrug(jointId, group, vals) {
    if ((jointId !== "lShoulder" && jointId !== "rShoulder") || !group.userData.basePos) return;
    const bp = group.userData.basePos;
    const sign = group.userData.sideSign || (jointId === "lShoulder" ? 1 : -1);
    const tScale = group.userData.torsoScale || 1;
    const s = Number(vals.shrug) || 0;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    if (s >= 0) {
      const t = s / 35;
      dx = -sign * 0.012 * t * tScale;
      dy = 0.036 * t * tScale;
      dz = 0.014 * t * tScale;
    } else {
      const t = -s / 20;
      dx = sign * 0.004 * t * tScale;
      dy = -0.016 * t * tScale;
      dz = -0.004 * t * tScale;
    }
    group.position.set(bp[0] + dx, bp[1] + dy, bp[2] + dz);
  }

  _applySingleJointToRig(jointId, skipDeformer = false) {
    if (this.modelId !== "mannequin") return;
    const group = this.mannequinJoints[jointId];
    const vals = this.pose[jointId];
    if (!group || !vals) return;
    group.rotation.order = "XYZ";
    group.rotation.x = (vals.rx || 0) * DEG2RAD;
    group.rotation.y = (vals.ry || 0) * DEG2RAD;
    group.rotation.z = (vals.rz || 0) * DEG2RAD;
    if (jointId === "pelvis") {
      const baseY = group.userData.baseY || 0.86;
      const refY = group.userData.refBaseY || 0.92;
      group.position.y = baseY + (vals.ty || 0) * (baseY / refY);
    } else {
      this._applyShoulderShrug(jointId, group, vals);
    }
    if (!skipDeformer) {
      if (this.mannequinDeformer) {
        this.mannequinDeformer.update(this.pose, this.mannequinJoints);
      }
      this._markShadowDirty();
      this.requestRender();
    }
  }

  _applyPoseToRig() {
    if (this.modelId !== "mannequin") return;
    for (const def of JOINT_DEFS) {
      const group = this.mannequinJoints[def.id];
      const vals = this.pose[def.id];
      if (!group || !vals) continue;
      group.rotation.order = "XYZ";
      group.rotation.x = (vals.rx || 0) * DEG2RAD;
      group.rotation.y = (vals.ry || 0) * DEG2RAD;
      group.rotation.z = (vals.rz || 0) * DEG2RAD;
      if (def.id === "pelvis") {
        const baseY = group.userData.baseY || 0.86;
        const refY = group.userData.refBaseY || 0.92;
        group.position.y = baseY + (vals.ty || 0) * (baseY / refY);
      } else {
        this._applyShoulderShrug(def.id, group, vals);
      }
    }
    if (this.mannequinDeformer) {
      this.mannequinDeformer.update(this.pose, this.mannequinJoints);
    }
    this._markShadowDirty();
    this.requestRender();
  }

  _applyExtremitiesToRig() {
    if (this.modelId === "mannequin") {
      if (this.mannequinHandRigs.l) applyHandPoseToRig(this.mannequinHandRigs.l, this.extremities.lHand);
      if (this.mannequinHandRigs.r) applyHandPoseToRig(this.mannequinHandRigs.r, this.extremities.rHand);
      if (this.mannequinFootRigs.l) applyFootPoseToRig(this.mannequinFootRigs.l, this.extremities.lFoot);
      if (this.mannequinFootRigs.r) applyFootPoseToRig(this.mannequinFootRigs.r, this.extremities.rFoot);
    } else if (this.modelId === "hand" && this.standaloneHandRig) {
      const side = this.detailSide === "l" ? "l" : "r";
      applyHandPoseToRig(this.standaloneHandRig, this.extremities[side + "Hand"]);
    } else if (this.modelId === "foot" && this.standaloneFootCtrl) {
      const side = this.detailSide === "l" ? "l" : "r";
      this.standaloneFootCtrl.applyPreset(this.extremities[side + "Foot"]);
    }
    this._markShadowDirty();
    this.requestRender();
  }

  _getVisibleHeight() {
    const h = this._height || this.canvas.clientHeight || 240;
    const inset = Math.max(0, Math.min(h - 96, this._bottomInset));
    return Math.max(96, h - inset);
  }

  getVisibleAspect() {
    const w = this._width || this.canvas.clientWidth || 340;
    const visH = this._getVisibleHeight();
    return w > 0 && visH > 0 ? w / visH : 1;
  }

  _updateCameraProjection() {
    const w = this._width || this.canvas.clientWidth || 340;
    const h = this._height || this.canvas.clientHeight || 240;
    const inset = Math.max(0, Math.min(h - 96, this._bottomInset));
    const visH = Math.max(96, h - inset);
    this.camera.aspect = w / h;
    if (inset > 0.5) {
      this.camera.zoom = visH / h;
      this.camera.setViewOffset(w, h, 0, inset * 0.5, w, h);
    } else {
      this.camera.zoom = 1;
      this.camera.clearViewOffset();
    }
    if (this.materials && this.materials.celOutline) {
      this.materials.celOutline.uniforms.uAspect.value = this.camera.aspect;
    }
  }

  setBottomInset(insetPx, animate = false) {
    const target = Math.max(0, Number(insetPx) || 0);
    if (!animate || Math.abs(target - this._bottomInset) < 0.5) {
      this._insetAnim = null;
      if (Math.abs(target - this._bottomInset) > 0.1 || target === 0) {
        this._bottomInset = target;
        this._updateCameraProjection();
        this.requestRender();
      }
      return;
    }
    this._insetAnim = {
      from: this._bottomInset,
      to: target,
      start: performance.now(),
      duration: 360
    };
    this.requestRender();
  }

  _computeSubjectFraming(theta = this.theta, phi = this.phi, fovDeg = this.camera ? this.camera.fov : focalToFovDeg(50)) {
    this.subjectGroup.updateMatrixWorld(true);
    const box = this._tmpBox.setFromObject(this.subjectGroup);
    if (box.isEmpty()) {
      const def = MODEL_MAP[this.modelId] || MODEL_DEFS[0];
      return { targetX: 0, targetY: def.targetY, targetZ: 0, dist: def.defaultDist, dist50: def.defaultDist };
    }
    const size = this._tmpSize;
    const center = this._tmpCenter;
    box.getSize(size);
    box.getCenter(center);

    const visW = this._width || this.canvas.clientWidth || 340;
    const fullH = this._height || this.canvas.clientHeight || 480;
    const visH = this._getVisibleHeight();
    const visAspect = Math.max(0.65, visW / visH || this.camera.aspect || 1.45);
    const fullAspect = Math.max(0.65, visW / fullH || visAspect);
    // Keep horizontal framing safe even if the user collapses the bottom drawer afterward.
    const effAspect = Math.min(visAspect, Math.max(0.74, fullAspect * 1.04));

    const sinPhi = Math.sin(phi);
    const fwdX = -sinPhi * Math.sin(theta);
    const fwdY = -Math.cos(phi);
    const fwdZ = -sinPhi * Math.cos(theta);
    // Right = normalize(fwd x worldUp), Up = right x fwd
    let rx = -fwdZ;
    let rz = fwdX;
    const rLen = Math.hypot(rx, rz);
    if (rLen > 1e-5) {
      rx /= rLen;
      rz /= rLen;
    } else {
      rx = 1;
      rz = 0;
    }
    const ux = -rz * fwdY;
    const uy = rz * fwdX - rx * fwdZ;
    const uz = rx * fwdY;

    const hx = Math.max(0.2, size.x * 0.5);
    const hy = Math.max(0.2, size.y * 0.5);
    const hz = Math.max(0.2, size.z * 0.5);

    const tanHalfFov = Math.tan(((Number(fovDeg) || focalToFovDeg(50)) * DEG2RAD) * 0.5);
    const tan50 = Math.tan((focalToFovDeg(50) * DEG2RAD) * 0.5);
    const fillV = this._bottomInset > 0.5 ? 0.60 : 0.68;
    const fillH = 0.78;

    let reqDist = 1.4;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          const dx = sx * hx;
          const dy = sy * hy;
          const dz = sz * hz;
          const cx = Math.abs(dx * rx + dz * rz);
          const cy = Math.abs(dx * ux + dy * uy + dz * uz);
          const cz = dx * fwdX + dy * fwdY + dz * fwdZ; // negative = closer to camera
          const dv = cy / (tanHalfFov * fillV) - cz;
          const dh = cx / (tanHalfFov * effAspect * fillH) - cz;
          if (dv > reqDist) reqDist = dv;
          if (dh > reqDist) reqDist = dh;
        }
      }
    }

    const extraPad = this.modelId === "hand"
      ? 1.18
      : (this.modelId === "foot" ? 1.08 : (this.modelId === "cloth" ? 0.84 : 1.0));
    const extraY = this.modelId === "hand" ? 0.04 : 0;
    const dist = Math.max(1.35, reqDist * extraPad);
    return {
      targetX: center.x,
      targetY: center.y + extraY,
      targetZ: center.z,
      dist,
      dist50: dist * (tanHalfFov / tan50)
    };
  }

  _getRadiusBounds() {
    const scale = this.focalMm / FOCAL_DEFAULT_MM;
    const minR = Math.max(0.22, Math.min(1.8, 0.55 * scale));
    const maxR = Math.max(18.0, 18.0 * scale);
    return { minR, maxR };
  }

  _applyCamera(scheduleRender = true) {
    const { minR, maxR } = this._getRadiusBounds();
    this.phi = Math.max(0.08, Math.min(Math.PI - 0.08, this.phi));
    this.radius = Math.max(minR, Math.min(maxR, this.radius));

    const nextNear = this.radius > 8.0
      ? Math.min(2.0, Math.max(0.05, (this.radius - 3.5) * 0.12))
      : Math.max(0.02, Math.min(0.05, this.radius * 0.04));
    const nextFar = Math.max(80, this.radius * 4 + 40);
    if (Math.abs(this.camera.near - nextNear) > 0.005 || Math.abs(this.camera.far - nextFar) > 2) {
      this.camera.near = nextNear;
      this.camera.far = nextFar;
      this.camera.updateProjectionMatrix();
    }

    const sinPhi = Math.sin(this.phi);
    const x = this.target.x + this.radius * sinPhi * Math.sin(this.theta);
    const y = this.target.y + this.radius * Math.cos(this.phi);
    const z = this.target.z + this.radius * sinPhi * Math.cos(this.theta);

    this.camera.up.set(0, 1, 0);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
    if (Math.abs(this.rollDeg) > 1e-4) {
      this.camera.rotateZ(this.rollDeg * DEG2RAD);
    }
    this.camera.updateMatrixWorld();
    if (scheduleRender) this.requestRender();
  }

  _applyLighting() {
    const ls = this.lightState;
    const dist = 6.0;
    const kAz = ls.keyAz * DEG2RAD;
    const kEl = ls.keyEl * DEG2RAD;
    this.keyLight.position.set(
      dist * Math.cos(kEl) * Math.sin(kAz),
      dist * Math.sin(kEl) + 1.0,
      dist * Math.cos(kEl) * Math.cos(kAz)
    );
    this.keyLight.intensity = ls.keyInt;
    if (ls.keyColor) this.keyLight.color.set(ls.keyColor);

    const rAz = ls.rimAz * DEG2RAD;
    const rEl = 24 * DEG2RAD;
    this.rimLight.position.set(
      dist * Math.cos(rEl) * Math.sin(rAz),
      dist * Math.sin(rEl) + 1.0,
      dist * Math.cos(rEl) * Math.cos(rAz)
    );
    this.rimLight.intensity = ls.rimInt;
    if (ls.rimColor) this.rimLight.color.set(ls.rimColor);

    this.hemiLight.intensity = ls.ambInt;
    this._syncCelUniforms();
    if (this.clothWorkshop) {
      this.clothWorkshop.setLightState(ls);
    }
    this._markShadowDirty();
    this.requestRender();
  }

  // ---- Public API ----

  setModel(modelId, resetCam = true) {
    if (modelId === "external" && !this.externalData) modelId = "mannequin";
    if (modelId !== "external" && !MODEL_MAP[modelId]) modelId = "mannequin";
    this.modelId = modelId;
    if (modelId !== "mannequin") this.selectedJointId = null;
    if (modelId !== "external" && this.renderStyle === "original") {
      this.renderStyle = "clay";
    }
    this._rebuildSubject();
    if (resetCam) {
      this.resetCamera();
    }
  }

  setMannequinConfig({ headRatio, proportionId, bodyType, surfaceStyle, detailSurfaceStyle, headScale, bodyRelief }, resetCam = false) {
    let mannequinChanged = false;
    let bodyTypeChanged = false;
    let detailStyleChanged = false;
    let reliefChanged = false;
    const nextRatioInput = headRatio !== undefined ? headRatio : proportionId;
    if (nextRatioInput !== undefined) {
      const resolved = resolveProportion(nextRatioInput);
      if (Math.abs(resolved.ratio - this.headRatio) > 0.01) {
        this.headRatio = resolved.ratio;
        mannequinChanged = true;
      }
    }
    if (headScale !== undefined) {
      const hs = Math.max(0.90, Math.min(1.10, Number(headScale) || 1.0));
      if (Math.abs(hs - this.headScale) > 0.005) {
        this.headScale = hs;
        mannequinChanged = true;
      }
    }
    if (bodyRelief !== undefined) {
      const br = Math.max(0, Math.min(1, Number(bodyRelief)));
      if (Math.abs(br - this.bodyRelief) > 0.005) {
        this.bodyRelief = br;
        reliefChanged = true;
      }
    }
    if (bodyType && BODY_TYPE_MAP[bodyType] && bodyType !== this.bodyType) {
      this.bodyType = bodyType;
      bodyTypeChanged = true;
    }
    if (surfaceStyle) {
      const normStyle = normalizeStyleId(surfaceStyle);
      if (MODEL_STYLE_MAP[normStyle] && normStyle !== this.surfaceStyle) {
        this.surfaceStyle = normStyle;
        mannequinChanged = true;
      }
    }
    if (detailSurfaceStyle === "planar" || detailSurfaceStyle === "smooth") {
      if (detailSurfaceStyle !== this.detailSurfaceStyle) {
        this.detailSurfaceStyle = detailSurfaceStyle;
        detailStyleChanged = true;
      }
    }

    // Fast in-place relief morph on GPU-DQS human (zero mesh teardown / zero 324k guide-line rescan!)
    if (
      this.modelId === "mannequin" &&
      reliefChanged &&
      !mannequinChanged &&
      !bodyTypeChanged &&
      this.surfaceStyle === "human" &&
      this.mannequinDeformer &&
      typeof this.mannequinDeformer.setBodyRelief === "function"
    ) {
      this.mannequinDeformer.setBodyRelief(this.bodyRelief);
      this._markShadowDirty();
      this.requestRender();
      return;
    }
    if (reliefChanged) mannequinChanged = true;

    const isDetailModel = this.modelId === "head" || this.modelId === "hand" || this.modelId === "foot";
    const shouldRebuild =
      (this.modelId === "mannequin" && (mannequinChanged || bodyTypeChanged)) ||
      (isDetailModel && (detailStyleChanged || bodyTypeChanged));
    if (!shouldRebuild) return;
    this._rebuildSubject();
    if (resetCam) {
      this.resetCamera();
    }
  }

  setDetailSide(side, resetCam = false) {
    const next = side === "l" ? "l" : "r";
    if (next === this.detailSide) return;
    this.detailSide = next;
    if (this.modelId === "hand" || this.modelId === "foot") {
      this._rebuildSubject();
      if (resetCam) this.resetCamera();
    }
  }

  setExtremities(ext) {
    this.extremities = normalizeExtremities(ext);
    this._applyExtremitiesToRig();
  }

  async loadExternalModel(fileName, arrayBuffer, meta = {}) {
    const parsed = await parseExternalModelBuffer(fileName, arrayBuffer);
    const libId = typeof meta.libId === "string" && meta.libId ? meta.libId : null;
    if (libId) {
      const dupIdx = this.externalModels.findIndex((m) => m.libId === libId);
      if (dupIdx >= 0) {
        const [oldEntry] = this.externalModels.splice(dupIdx, 1);
        if (this.externalData === oldEntry && this.modelId === "external") {
          this._clearSubject();
        }
        this._disposeExternalEntry(oldEntry);
      }
    }
    const id = "ext_" + (++this._extSeq);
    const sourceType = meta.sourceType === "saved" ? "saved" : "temp";
    const sizeBytes = Number(meta.sizeBytes) || (arrayBuffer ? arrayBuffer.byteLength : 0);
    const entry = {
      id,
      ...parsed,
      scale: 1,
      rotY: 0,
      sourceType,
      libId,
      sizeBytes,
      rawBuffer: sourceType === "temp" && meta.keepRawBuffer ? arrayBuffer : null
    };
    this.externalModels.push(entry);
    // Keep up to 6 external models in memory; evict oldest non-active if needed
    while (this.externalModels.length > 6) {
      const removed = this.externalModels.shift();
      if (removed && removed !== entry) {
        this._disposeExternalEntry(removed);
      }
    }
    this.externalData = entry;
    this.modelId = "external";
    this.selectedJointId = null;
    if (entry.hasTextures) {
      this.renderStyle = "original";
    } else if (this.renderStyle === "original") {
      this.renderStyle = "clay";
    }
    this._rebuildSubject();
    this.resetCamera();
    return {
      id: entry.id,
      fileName: entry.fileName,
      format: entry.format,
      meshCount: entry.meshCount,
      hasTextures: entry.hasTextures,
      scale: entry.scale,
      rotY: entry.rotY,
      sourceType: entry.sourceType,
      libId: entry.libId,
      sizeBytes: entry.sizeBytes,
      canSave: Boolean(entry.rawBuffer),
      joints: this.getExternalJoints()
    };
  }

  hasExternalModel() {
    return this.externalModels.length > 0 && Boolean(this.externalData);
  }

  findExternalByLibId(libId) {
    if (!libId) return null;
    const hit = this.externalModels.find((m) => m.libId === libId);
    return hit ? hit.id : null;
  }

  getExternalRawBuffer(extId) {
    const hit = this.externalModels.find((m) => m.id === extId);
    return hit && hit.rawBuffer instanceof ArrayBuffer ? hit.rawBuffer : null;
  }

  markExternalSaved(extId, libId) {
    const hit = this.externalModels.find((m) => m.id === extId);
    if (!hit) return false;
    hit.sourceType = "saved";
    hit.libId = libId || null;
    hit.rawBuffer = null;
    return true;
  }

  getExternalModels() {
    return this.externalModels.map((m) => ({
      id: m.id,
      fileName: m.fileName,
      format: m.format || "3D",
      meshCount: m.meshCount,
      hasTextures: m.hasTextures,
      jointCount: m.joints.length,
      scale: m.scale,
      rotY: m.rotY,
      sourceType: m.sourceType || "temp",
      libId: m.libId || null,
      sizeBytes: m.sizeBytes || 0,
      canSave: Boolean(m.rawBuffer),
      active: this.externalData === m
    }));
  }

  selectExternalModel(extId, resetCam = true) {
    const target = this.externalModels.find((m) => m.id === extId);
    if (!target) return false;
    this.externalData = target;
    this.modelId = "external";
    this.selectedJointId = null;
    if (target.hasTextures) {
      if (this.renderStyle === "original" || !this.renderStyle) this.renderStyle = "original";
    } else if (this.renderStyle === "original") {
      this.renderStyle = "clay";
    }
    this._rebuildSubject();
    if (resetCam) this.resetCamera();
    return true;
  }

  removeExternalModel(extId) {
    const idx = this.externalModels.findIndex((m) => m.id === extId);
    if (idx < 0) return false;
    const [removed] = this.externalModels.splice(idx, 1);
    const wasActive = this.externalData === removed;
    if (wasActive && this.modelId === "external") {
      this._clearSubject();
    }
    this._disposeExternalEntry(removed);
    if (wasActive) {
      if (this.externalModels.length > 0) {
        this.externalData = this.externalModels[Math.min(idx, this.externalModels.length - 1)];
        if (this.modelId === "external") {
          if (!this.externalData.hasTextures && this.renderStyle === "original") {
            this.renderStyle = "clay";
          }
          this._rebuildSubject();
          this.resetCamera();
        }
      } else {
        this.externalData = null;
        if (this.modelId === "external") {
          this.setModel("mannequin", true);
        }
      }
    }
    return true;
  }

  setExternalTransform({ scale, rotY } = {}) {
    if (!this.externalData) return;
    if (typeof scale === "number" && Number.isFinite(scale)) {
      this.externalData.scale = Math.max(0.3, Math.min(2.5, scale));
      this.externalData.root.scale.setScalar(this.externalData.scale);
    }
    if (typeof rotY === "number" && Number.isFinite(rotY)) {
      this.externalData.rotY = Math.max(-180, Math.min(180, rotY));
      this.externalData.root.rotation.y = this.externalData.rotY * DEG2RAD;
    }
    this.externalData.root.updateMatrixWorld(true);
    this._markShadowDirty();
    this.requestRender();
  }

  resetExternalTransform() {
    this.setExternalTransform({ scale: 1, rotY: 0 });
  }

  setPrimitiveTransform({ scale, rotY } = {}) {
    if (typeof scale === "number" && Number.isFinite(scale)) {
      this.primitiveTransform.scale = Math.max(0.5, Math.min(1.8, Math.round(scale * 100) / 100));
    }
    if (typeof rotY === "number" && Number.isFinite(rotY)) {
      this.primitiveTransform.rotY = Math.max(-180, Math.min(180, Math.round(rotY)));
    }
    if (this.primitiveGroup) {
      this.primitiveGroup.scale.setScalar(this.primitiveTransform.scale);
      this.primitiveGroup.rotation.y = this.primitiveTransform.rotY * DEG2RAD;
      this.primitiveGroup.updateMatrixWorld(true);
      this._markShadowDirty();
      this.requestRender();
    }
    return { ...this.primitiveTransform };
  }

  resetPrimitiveTransform() {
    return this.setPrimitiveTransform({ scale: 1, rotY: 0 });
  }

  getExternalInfo() {
    if (!this.externalData) return null;
    return {
      id: this.externalData.id,
      fileName: this.externalData.fileName,
      format: this.externalData.format || "3D",
      meshCount: this.externalData.meshCount,
      hasTextures: this.externalData.hasTextures,
      jointCount: this.externalData.joints.length,
      scale: this.externalData.scale,
      rotY: this.externalData.rotY,
      sourceType: this.externalData.sourceType || "temp",
      libId: this.externalData.libId || null,
      sizeBytes: this.externalData.sizeBytes || 0,
      canSave: Boolean(this.externalData.rawBuffer)
    };
  }

  getExternalJoints() {
    if (!this.externalData) return [];
    return this.externalData.joints.map((j) => ({
      id: j.id,
      label: j.label,
      offsetDeg: { ...j.offsetDeg }
    }));
  }

  _applyExternalBoneEntry(entry) {
    if (!entry || !entry.bone) return;
    this._extTmpEuler.set(
      entry.offsetDeg.rx * DEG2RAD,
      entry.offsetDeg.ry * DEG2RAD,
      entry.offsetDeg.rz * DEG2RAD,
      "XYZ"
    );
    this._extTmpQuat.setFromEuler(this._extTmpEuler);
    if (entry.baseQuat) {
      entry.bone.quaternion.copy(entry.baseQuat).multiply(this._extTmpQuat);
    } else {
      entry.bone.rotation.set(
        entry.baseRot.x + entry.offsetDeg.rx * DEG2RAD,
        entry.baseRot.y + entry.offsetDeg.ry * DEG2RAD,
        entry.baseRot.z + entry.offsetDeg.rz * DEG2RAD
      );
    }
  }

  _applyExternalBoneAppend() {
    const fn = this.externalData && this.externalData.root && this.externalData.root.userData && this.externalData.root.userData.applyBoneAppend;
    if (typeof fn === "function") fn();
  }

  setExternalBoneAxis(jointId, axisKey, deg) {
    if (!this.externalData) return;
    const entry = this.externalData.joints.find((j) => j.id === jointId);
    if (!entry) return;
    entry.offsetDeg[axisKey] = Number(deg) || 0;
    this._applyExternalBoneEntry(entry);
    this._applyExternalBoneAppend();
    this._markShadowDirty();
    this.requestRender();
  }

  resetExternalBone(jointId) {
    if (!this.externalData) return;
    const entry = this.externalData.joints.find((j) => j.id === jointId);
    if (!entry) return;
    entry.offsetDeg = { rx: 0, ry: 0, rz: 0 };
    this._applyExternalBoneEntry(entry);
    this._applyExternalBoneAppend();
    this._markShadowDirty();
    this.requestRender();
  }

  resetExternalPose() {
    if (!this.externalData) return;
    for (const entry of this.externalData.joints) {
      entry.offsetDeg = { rx: 0, ry: 0, rz: 0 };
      this._applyExternalBoneEntry(entry);
    }
    this._applyExternalBoneAppend();
    this._markShadowDirty();
    this.requestRender();
  }

  setPose(pose) {
    this.pose = normalizePose(pose);
    this._applyPoseToRig();
  }

  setJointAxis(jointId, axisKey, value) {
    if (!this.pose[jointId]) return;
    this.pose[jointId][axisKey] = value;
    this._applySingleJointToRig(jointId);
  }

  setSelectedJoint(jointId) {
    this.selectedJointId = this.modelId === "mannequin" ? (jointId || null) : null;
    this._applyMaterials();
  }

  setIkMode(enabled) {
    this.ikMode = !!enabled;
    if (!this.ikMode) this._ikDrag = null;
    this.requestRender();
  }

  setHideIkHandles(hide) {
    this._hideIkHandles = !!hide;
    this.requestRender();
  }

  /**
   * One-click Look-At Camera: smoothly turns the mannequin's head (and gently shares extreme
   * horizontal turn with chest/spine) so its gaze meets the active 3D camera from any orbit angle.
   */
  lookAtCamera() {
    if (this.modelId !== "mannequin") return null;
    const headJ = this.mannequinJoints.head;
    const chestJ = this.mannequinJoints.chest;
    if (!headJ || !chestJ) return null;

    const clampAxis = (jid, key, deg) => {
      const def = JOINT_MAP[jid];
      const ax = def && def.axes.find((a) => a.key === key);
      if (!ax) return deg;
      return Math.round(Math.max(ax.min, Math.min(ax.max, deg)) * 10) / 10;
    };

    const getDirInChest = () => {
      this.subjectGroup.updateMatrixWorld(true);
      const headPos = this._tmpVec1;
      headJ.getWorldPosition(headPos);
      // Offset slightly up to eye level along head +Y
      const eyeOff = this._tmpVec2.set(0, 0.16, 0).applyQuaternion(headJ.getWorldQuaternion(this._tmpQuat));
      headPos.add(eyeOff);

      const dirW = this._tmpVec3.copy(this.camera.position).sub(headPos);
      if (dirW.lengthSq() < 1e-6) return null;
      dirW.normalize();

      const chestQuat = this._tmpQuat;
      chestJ.getWorldQuaternion(chestQuat).invert();
      return dirW.applyQuaternion(chestQuat).normalize();
    };

    let dir = getDirInChest();
    if (!dir) return null;

    // If camera is strongly to the side or behind chest, lend natural follow-through to chest/spine yaw
    const rawYawDeg = Math.atan2(dir.x, dir.z) * RAD2DEG;
    if (Math.abs(rawYawDeg) > 62) {
      const excess = rawYawDeg - Math.sign(rawYawDeg) * 58;
      this.pose.chest.ry = clampAxis("chest", "ry", (this.pose.chest.ry || 0) + excess * 0.42);
      this.pose.spine.ry = clampAxis("spine", "ry", (this.pose.spine.ry || 0) + excess * 0.28);
      this._applySingleJointToRig("spine", true);
      this._applySingleJointToRig("chest", true);
      dir = getDirInChest();
      if (!dir) return null;
    }

    // Exact XYZ Euler solution: Rx(rx) * Ry(ry) * (0,0,1) = (sin(ry), -sin(rx)*cos(ry), cos(rx)*cos(ry))
    let ryDeg;
    let rxDeg;
    if (dir.z >= -0.05) {
      ryDeg = Math.asin(Math.max(-0.996, Math.min(0.996, dir.x))) * RAD2DEG;
      rxDeg = Math.atan2(-dir.y, Math.max(0.05, dir.z)) * RAD2DEG;
    } else {
      // Camera still behind chest even after torso assist: clamp gaze cleanly to max over-shoulder turn
      ryDeg = dir.x >= 0 ? 85 : -85;
      rxDeg = Math.asin(Math.max(-0.85, Math.min(0.85, -dir.y))) * RAD2DEG;
    }

    this.pose.head.ry = clampAxis("head", "ry", ryDeg);
    this.pose.head.rx = clampAxis("head", "rx", rxDeg);

    // Gently level head roll toward camera up so tilted/floating poses still hold natural eye line
    const camUp = this._tmpVec4.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const chestInv = this._tmpQuat;
    chestJ.getWorldQuaternion(chestInv).invert();
    camUp.applyQuaternion(chestInv);
    const targetQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.pose.head.rx * DEG2RAD, this.pose.head.ry * DEG2RAD, 0, "XYZ")
    );
    const upInHead = camUp.clone().applyQuaternion(targetQuat.invert());
    const levelRollDeg = Math.atan2(-upInHead.x, Math.max(0.15, upInHead.y)) * RAD2DEG;
    this.pose.head.rz = clampAxis("head", "rz", Math.max(-28, Math.min(28, levelRollDeg * 0.65)));

    this._applyPoseToRig();
    return {
      spine: { ...this.pose.spine },
      chest: { ...this.pose.chest },
      head: { ...this.pose.head }
    };
  }

  /**
   * Compute framing target & distance for a shot type ("full" | "half" | "bust")
   * at a given camera orientation & vertical FOV.
   */
  _computeShotFraming(shotType = "full", theta = this.theta, phi = this.phi, fovDeg = this.camera ? this.camera.fov : focalToFovDeg(50)) {
    if (shotType !== "half" && shotType !== "bust") {
      return this._computeSubjectFraming(theta, phi, fovDeg);
    }

    const tanHalfFov = Math.tan(((Number(fovDeg) || focalToFovDeg(50)) * DEG2RAD) * 0.5);
    const fillV = this._bottomInset > 0.5 ? 0.68 : 0.74;

    // On mannequin, anchor directly to live pelvis/chest/head world joints (works sitting/kneeling/lying!)
    if (this.modelId === "mannequin" && this.mannequinJoints && this.mannequinJoints.head && this.mannequinJoints.chest) {
      this.subjectGroup.updateMatrixWorld(true);
      const pPelvis = this._tmpVec1;
      const pChest = this._tmpVec2;
      const pHead = this._tmpVec3;
      if (this.mannequinJoints.pelvis) this.mannequinJoints.pelvis.getWorldPosition(pPelvis);
      this.mannequinJoints.chest.getWorldPosition(pChest);
      this.mannequinJoints.head.getWorldPosition(pHead);

      const headH = (this.mannequinProportion && this.mannequinProportion.headH) || 0.22;
      const headUp = this._tmpVec4.set(0, 1, 0).applyQuaternion(
        this.mannequinJoints.head.getWorldQuaternion(this._tmpQuat)
      );
      const crown = this._tmpVec5.copy(pHead).addScaledVector(headUp, headH * 1.05);

      if (shotType === "bust") {
        const span = Math.max(0.36, pChest.distanceTo(crown) * 1.18);
        const ctr = pChest.lerp(crown, 0.56);
        const dist = Math.max(0.55, (span * 0.5) / (tanHalfFov * fillV) + 0.16);
        return { targetX: ctr.x, targetY: ctr.y, targetZ: ctr.z, dist };
      }
      // "half": waist/pelvis up to crown
      const basePt = this.mannequinJoints.pelvis ? pPelvis : pChest;
      const span = Math.max(0.68, basePt.distanceTo(crown) * 1.14);
      const ctr = basePt.lerp(crown, 0.52);
      const dist = Math.max(0.85, (span * 0.5) / (tanHalfFov * fillV) + 0.20);
      return { targetX: ctr.x, targetY: ctr.y, targetZ: ctr.z, dist };
    }

    // Fallback for external models / primitives using subject bounding box
    // (_computeSubjectFraming already updates matrixWorld and populates _tmpBox/_tmpSize/_tmpCenter)
    const full = this._computeSubjectFraming(theta, phi, fovDeg);
    const box = this._tmpBox;
    if (box.isEmpty()) return full;
    const size = this._tmpSize;
    const center = this._tmpCenter;
    if (shotType === "bust") {
      return {
        targetX: center.x,
        targetY: box.min.y + size.y * 0.78,
        targetZ: center.z,
        dist: Math.max(0.55, full.dist * 0.38)
      };
    }
    return {
      targetX: center.x,
      targetY: box.min.y + size.y * 0.68,
      targetZ: center.z,
      dist: Math.max(0.85, full.dist * 0.60)
    };
  }

  /**
   * One-shot camera framing ("full" | "half" | "bust") preserving current orbit angle & lens.
   */
  frameShot(shotType = "full", animate = true) {
    if (this.viewLocked) return;
    this._camAnim = null;
    const framing = this._computeShotFraming(shotType, this.theta, this.phi, this.camera.fov);
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!animate || reduceMotion) {
      this.target.set(framing.targetX, framing.targetY, framing.targetZ);
      this.radius = framing.dist;
      this._applyCamera();
      return;
    }

    this._camAnim = {
      start: performance.now(),
      duration: 300,
      fromTheta: this.theta,
      toTheta: this.theta,
      fromPhi: this.phi,
      toPhi: this.phi,
      fromRadius: this.radius,
      toRadius: framing.dist,
      fromTx: this.target.x,
      fromTy: this.target.y,
      fromTz: this.target.z,
      toTx: framing.targetX,
      toTy: framing.targetY,
      toTz: framing.targetZ,
      fromFocal: this.focalMm,
      toFocal: this.focalMm,
      fromRoll: this.rollDeg,
      toRoll: this.rollDeg
    };
    this.requestRender();
  }

  setCameraRoll(deg) {
    const next = Math.max(-35, Math.min(35, Math.round((Number(deg) || 0) * 10) / 10));
    this.rollDeg = next;
    this._applyCamera();
    return this.rollDeg;
  }

  /**
   * Compute safe viewfinder rectangle (in CSS px of the visible viewport strip above the drawer)
   * and the exact camera zoom multiplier so offscreen capture matches the frame 1:1.
   */
  computeSafeFrameRect(targetAspect = null) {
    const visW = Math.max(1, this._width || this.canvas.clientWidth || 340);
    const visH = Math.max(1, this._getVisibleHeight());
    const visAspect = visW / visH;

    if (!targetAspect || !Number.isFinite(targetAspect) || targetAspect <= 0) {
      return {
        x: 0,
        y: 0,
        width: visW,
        height: visH,
        visW,
        visH,
        aspect: visAspect,
        zoomMul: 1.0,
        isFullViewport: true
      };
    }

    const safeAspect = Math.max(0.4, Math.min(2.5, targetAspect));
    const padX = Math.min(14, visW * 0.04);
    const padY = Math.min(12, visH * 0.05);
    const maxW = Math.max(32, visW - padX * 2);
    const maxH = Math.max(32, visH - padY * 2);

    let boxW = maxW;
    let boxH = boxW / safeAspect;
    if (boxH > maxH) {
      boxH = maxH;
      boxW = boxH * safeAspect;
    }
    const x = (visW - boxW) * 0.5;
    const y = (visH - boxH) * 0.5;
    return {
      x,
      y,
      width: boxW,
      height: boxH,
      visW,
      visH,
      aspect: safeAspect,
      zoomMul: visH / Math.max(1, boxH),
      isFullViewport: false
    };
  }

  /**
   * Smoothly frame the subject using a pose's recommended illustration/concert camera recipe.
   */
  applyCameraRecipe(recipe, mirrored = false, animate = true) {
    if (!recipe || this.viewLocked) return;
    this._camAnim = null;

    const targetFocal = Math.round(
      Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, Number(recipe.focalMm) || FOCAL_DEFAULT_MM))
    );
    const targetFov = focalToFovDeg(targetFocal);
    const targetTheta = (Number(recipe.theta) || 0.42) * (mirrored ? -1 : 1);
    const targetPhi = Math.max(0.16, Math.min(Math.PI - 0.16, Number(recipe.phi) || 1.40));
    const shotType = recipe.focus === "bust" || recipe.focus === "half" ? recipe.focus : "full";
    const framing = this._computeShotFraming(shotType, targetTheta, targetPhi, targetFov);
    const distMul = Number(recipe.distMul) || 1.0;
    const targetRadius = framing.dist * distMul;
    const targetRoll = Math.max(-35, Math.min(35, (Number(recipe.roll) || 0) * (mirrored ? -1 : 1)));

    // Shortest angular path for theta
    let dTheta = targetTheta - this.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;

    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!animate || reduceMotion) {
      this.focalMm = targetFocal;
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
      this.target.set(framing.targetX, framing.targetY, framing.targetZ);
      this.theta = this.theta + dTheta;
      this.phi = targetPhi;
      this.radius = targetRadius;
      this.rollDeg = targetRoll;
      this._applyCamera();
      if (this.callbacks.onFocalChange) this.callbacks.onFocalChange(this.focalMm);
      if (this.callbacks.onRollChange) this.callbacks.onRollChange(this.rollDeg);
      return;
    }

    this._camAnim = {
      start: performance.now(),
      duration: 360,
      fromTheta: this.theta,
      toTheta: this.theta + dTheta,
      fromPhi: this.phi,
      toPhi: targetPhi,
      fromRadius: this.radius,
      toRadius: targetRadius,
      fromTx: this.target.x,
      fromTy: this.target.y,
      fromTz: this.target.z,
      toTx: framing.targetX,
      toTy: framing.targetY,
      toTz: framing.targetZ,
      fromFocal: this.focalMm,
      toFocal: targetFocal,
      fromRoll: this.rollDeg,
      toRoll: targetRoll
    };
    this.requestRender();
  }

  setRenderStyle(style) {
    const allowed = ["clay", "toon", "cel", "matcap", "wireframe", "original"];
    if (!allowed.includes(style)) style = "clay";
    if (style === "original" && !(this.modelId === "external" && this.externalData)) {
      style = "clay";
    }
    this.renderStyle = style;
    this._applyMaterials();
  }

  setMatcapPreset(presetId) {
    const id = MATCAP_PRESET_MAP[presetId] ? presetId : "plaster";
    this.matcapPreset = id;
    const tex = this._getMatcapTexture(id);
    if (this.materials && this.materials.matcap) {
      this.materials.matcap.body.matcap = tex;
      this.materials.matcap.body.needsUpdate = true;
      this.materials.matcap.selected.matcap = tex;
      this.materials.matcap.selected.needsUpdate = true;
      this.materials.matcap.cloth.matcap = tex;
      this.materials.matcap.cloth.needsUpdate = true;
    }
    if (this.mannequinDeformer && this.mannequinDeformer.dqsUniforms) {
      const dMap = this._dqsMaterialCache.get(this.mannequinDeformer.dqsUniforms);
      if (dMap && dMap.matcap) {
        dMap.matcap.matcap = tex;
        dMap.matcap.needsUpdate = true;
      }
    }
    this.requestRender();
    return id;
  }

  setShowGroundShadow(show) {
    this.showGroundShadow = !!show;
    if (this._groundShadow && this._groundShadow.mesh) {
      this._groundShadow.mesh.visible = Boolean(this.showGroundShadow && this.renderStyle !== "wireframe" && this.renderStyle !== "matcap");
    }
    this._markShadowDirty();
    this.requestRender();
  }

  setSobelInk(enabled) {
    this.sobelInk = !!enabled;
  }

  setCanvasMirror(mirrored) {
    this._canvasMirrored = !!mirrored;
    if (this.canvas) {
      this.canvas.style.transform = this._canvasMirrored ? "scaleX(-1)" : "";
    }
    this.requestRender();
  }

  /** Snap the mannequin's lowest surface point flush to ground y = 0. Returns updated pose or null. */
  snapToFloor() {
    if (this.modelId !== "mannequin" || !this.mannequinJoints.pelvis || !this.guides) return null;
    const minY = this.guides.computeLowestSurfaceY({
      modelId: this.modelId,
      subjectGroup: this.subjectGroup,
      mannequinJoints: this.mannequinJoints,
      mannequinProportion: this.mannequinProportion,
      mannequinDeformer: this.mannequinDeformer
    });
    if (!Number.isFinite(minY)) return null;
    const pelvis = this.mannequinJoints.pelvis;
    const baseY = pelvis.userData.baseY || 0.86;
    const refY = pelvis.userData.refBaseY || 0.92;
    const scale = baseY / refY;
    const deltaTy = -minY / Math.max(0.2, scale);
    const curTy = Number(this.pose.pelvis.ty) || 0;
    const nextTy = Math.max(-0.85, Math.min(0.60, Math.round((curTy + deltaTy) * 1000) / 1000));
    this.pose.pelvis.ty = nextTy;
    this._applySingleJointToRig("pelvis");
    return normalizePose(this.pose);
  }

  pushCameraUndo(snap = null) {
    const cur = snap || this.getCameraSnapshot();
    const top = this._camUndoStack[this._camUndoStack.length - 1];
    if (
      top &&
      Math.abs(top.theta - cur.theta) < 0.015 &&
      Math.abs(top.phi - cur.phi) < 0.015 &&
      Math.abs(top.radius - cur.radius) < 0.03 &&
      Math.abs(top.tx - cur.tx) < 0.01 &&
      Math.abs(top.ty - cur.ty) < 0.01 &&
      Math.abs(top.tz - cur.tz) < 0.01 &&
      top.focalMm === cur.focalMm &&
      Math.abs(top.rollDeg - cur.rollDeg) < 0.5
    ) {
      return;
    }
    this._camUndoStack.push(cur);
    if (this._camUndoStack.length > 24) this._camUndoStack.shift();
    if (this.callbacks.onCamUndoChange) this.callbacks.onCamUndoChange(this._camUndoStack.length);
  }

  canUndoCamera() {
    return this._camUndoStack.length > 0;
  }

  undoCamera() {
    if (this._camUndoStack.length === 0) return false;
    const prev = this._camUndoStack.pop();
    this._camAnim = null;
    this.applyCameraSnapshot(prev);
    if (this.callbacks.onFocalChange) this.callbacks.onFocalChange(this.focalMm);
    if (this.callbacks.onRollChange) this.callbacks.onRollChange(this.rollDeg);
    if (this.callbacks.onCamUndoChange) this.callbacks.onCamUndoChange(this._camUndoStack.length);
    return true;
  }

  /** Map chi3d 3D camera parameters to ReveriePaint `guide.set` 3D perspective fields. */
  getPerspectiveGuideParams() {
    let yawDeg = (this.theta * RAD2DEG) % 360;
    if (yawDeg > 180) yawDeg -= 360;
    if (yawDeg < -180) yawDeg += 360;
    const pitchDeg = Math.max(-85, Math.min(85, (Math.PI * 0.5 - this.phi) * RAD2DEG));
    const rollDeg = Math.max(-90, Math.min(90, this.rollDeg || 0));
    const fovDeg = Math.max(20, Math.min(110, Math.round(this.camera.fov)));
    return {
      visible: true,
      mode: "perspective",
      perspective3d: true,
      perspectiveYawDeg: Math.round(yawDeg * 10) / 10,
      perspectivePitchDeg: Math.round(pitchDeg * 10) / 10,
      perspectiveRollDeg: Math.round(rollDeg * 10) / 10,
      perspectiveFovDeg: fovDeg,
      perspectiveShowGround: true
    };
  }

  /** Reverse-sync ReveriePaint `guide.changed` 3D perspective angles back into chi3d camera. */
  applyPerspectiveGuideParams(g) {
    if (!g || g.mode !== "perspective" || !g.perspective3d || this.viewLocked) return false;
    let changed = false;
    if (typeof g.perspectiveYawDeg === "number" && Number.isFinite(g.perspectiveYawDeg)) {
      this.theta = g.perspectiveYawDeg * DEG2RAD;
      changed = true;
    }
    if (typeof g.perspectivePitchDeg === "number" && Number.isFinite(g.perspectivePitchDeg)) {
      this.phi = Math.max(0.08, Math.min(Math.PI - 0.08, Math.PI * 0.5 - g.perspectivePitchDeg * DEG2RAD));
      changed = true;
    }
    if (typeof g.perspectiveRollDeg === "number" && Number.isFinite(g.perspectiveRollDeg)) {
      this.rollDeg = Math.max(-35, Math.min(35, g.perspectiveRollDeg));
      changed = true;
    }
    if (typeof g.perspectiveFovDeg === "number" && Number.isFinite(g.perspectiveFovDeg)) {
      const fovRad = Math.max(10, Math.min(120, g.perspectiveFovDeg)) * DEG2RAD;
      const nextMm = Math.round(Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, 12 / Math.tan(fovRad * 0.5))));
      if (Math.abs(nextMm - this.focalMm) >= 1) {
        this.setFocalLength(nextMm, true);
        if (this.callbacks.onFocalChange) this.callbacks.onFocalChange(this.focalMm);
      }
    }
    if (changed) {
      this._applyCamera();
      if (this.callbacks.onRollChange) this.callbacks.onRollChange(this.rollDeg);
    }
    return changed;
  }

  setCelConfig(partial) {
    this.celConfig = normalizeCelConfig({ ...this.celConfig, ...(partial || {}) });
    this._syncCelUniforms();
    if (this.renderStyle === "cel") {
      const showOutline = this.celConfig.outline > 0.01;
      for (const o of this.celOutlines) {
        o.visible = showOutline;
      }
    }
    if (this.clothWorkshop && typeof this.clothWorkshop.setCelConfig === "function") {
      this.clothWorkshop.setCelConfig(this.celConfig);
    }
    this.requestRender();
    return { ...this.celConfig };
  }

  setToonOutline(enabled) {
    this.toonOutline = !!enabled;
    if (this.clothWorkshop) {
      this.clothWorkshop.setToonOutline(this.toonOutline);
      this.requestRender();
    }
  }

  setShowGrid(show) {
    this.showGrid = !!show;
    this.grid.visible = this.showGrid;
    this.requestRender();
  }

  setShowCom(show) {
    this.showCom = !!show;
    if (this.guides) this.guides.setShowCom(this.showCom);
    this.requestRender();
  }

  setShowGroundContact(show) {
    this.showGroundContact = !!show;
    if (this.guides) this.guides.setShowGroundContact(this.showGroundContact);
    this.requestRender();
  }

  setLightTheme(isLight) {
    this._isLightTheme = !!isLight;
    if (this.guides) this.guides.setLightTheme(this._isLightTheme);
    if (this.clothWorkshop) this.clothWorkshop.setLightTheme(this._isLightTheme);
    if (this._groundShadow) this._groundShadow.setLightTheme(this._isLightTheme);
    if (this.grid && this.grid.material) {
      const mats = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
      for (const m of mats) {
        if (m && m.color) m.color.setHex(this._isLightTheme ? 0x627386 : 0x7b96ad);
        if (m) m.opacity = this._isLightTheme ? 0.24 : 0.30;
      }
    }
    this.requestRender();
  }

  setClothState(partial, opts = {}) {
    this.clothState = normalizeClothState({ ...this.clothState, ...partial });
    if (this.modelId === "cloth" && this.clothWorkshop) {
      const { presetChanged } = this.clothWorkshop.setState(this.clothState, opts);
      this.clothState = this.clothWorkshop.getState();
      if (opts.resetCam && presetChanged) {
        this.resetCamera();
      }
      this._markShadowDirty();
      this.requestRender();
    }
    return { ...this.clothState };
  }

  getClothState() {
    return { ...this.clothState };
  }

  triggerClothGust() {
    if (this.modelId !== "cloth" || !this.clothWorkshop) return;
    this.clothWorkshop.triggerGust();
    this.clothState.frozen = false;
    this._markShadowDirty();
    this.requestRender();
  }

  resetClothSimulation() {
    if (this.modelId !== "cloth" || !this.clothWorkshop) return;
    this.clothWorkshop.resetSimulation();
    this._markShadowDirty();
    this.requestRender();
  }

  setViewLocked(locked) {
    this.viewLocked = !!locked;
    if (this.viewLocked) {
      this.pointers.clear();
      this._tapInfo = null;
      this._jointDrag = null;
      this._ikDrag = null;
      this._camAnim = null;
      if (this._wheelTimer) {
        clearTimeout(this._wheelTimer);
        this._wheelTimer = 0;
      }
      this._setInteracting(false);
    }
  }

  _setInteracting(active) {
    const next = !!active;
    if (next === this._isInteracting) return;
    this._isInteracting = next;
    if (this.callbacks.onInteractingChange) this.callbacks.onInteractingChange(next);
  }

  setFocalLength(mm, keepFraming = true) {
    const oldFov = this.camera.fov;
    const nextMm = Math.round(
      Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, Number(mm) || FOCAL_DEFAULT_MM))
    );
    const newFov = focalToFovDeg(nextMm);
    this.focalMm = nextMm;
    if (keepFraming && Math.abs(newFov - oldFov) > 1e-4) {
      const ratio = Math.tan((oldFov * DEG2RAD) / 2) / Math.tan((newFov * DEG2RAD) / 2);
      const { minR, maxR } = this._getRadiusBounds();
      this.radius = Math.max(minR, Math.min(maxR, this.radius * ratio));
    }
    this.camera.fov = newFov;
    this.camera.updateProjectionMatrix();
    this._applyCamera();
  }

  setLighting(partial) {
    Object.assign(this.lightState, partial);
    this._applyLighting();
  }

  setCameraView(preset, animate = false) {
    this._camAnim = null;
    let targetTheta = 0.42;
    let targetPhi = 1.40;
    if (preset === "front") {
      targetTheta = 0.0;
      targetPhi = 1.48;
    } else if (preset === "side") {
      targetTheta = Math.PI / 2;
      targetPhi = 1.48;
    } else if (preset === "back") {
      targetTheta = Math.PI;
      targetPhi = 1.48;
    } else if (preset === "top") {
      targetTheta = 0.25;
      targetPhi = 0.48;
    } else if (preset === "low") {
      targetTheta = 0.42;
      targetPhi = 1.88;
    } else {
      if (this.modelId === "foot") {
        targetTheta = this.detailSide === "r" ? 1.05 : -1.05;
        targetPhi = 1.24;
      } else if (this.modelId === "cloth") {
        const cDef = getClothPresetDef(this.clothState.preset);
        targetTheta = cDef.camTheta;
        targetPhi = cDef.camPhi;
      } else {
        targetTheta = 0.42;
        targetPhi = 1.40;
      }
    }
    const framing = this._computeSubjectFraming(targetTheta, targetPhi, this.camera.fov);
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!animate || reduceMotion) {
      this.theta = targetTheta;
      this.phi = targetPhi;
      this.target.set(framing.targetX, framing.targetY, framing.targetZ);
      this.radius = framing.dist;
      this.rollDeg = 0;
      this._applyCamera();
      if (this.callbacks.onFocalChange) this.callbacks.onFocalChange(this.focalMm);
      if (this.callbacks.onRollChange) this.callbacks.onRollChange(this.rollDeg);
      return;
    }

    let dTheta = targetTheta - this.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;

    this._camAnim = {
      start: performance.now(),
      duration: 280,
      fromTheta: this.theta,
      toTheta: this.theta + dTheta,
      fromPhi: this.phi,
      toPhi: targetPhi,
      fromRadius: this.radius,
      toRadius: framing.dist,
      fromTx: this.target.x,
      fromTy: this.target.y,
      fromTz: this.target.z,
      toTx: framing.targetX,
      toTy: framing.targetY,
      toTz: framing.targetZ,
      fromFocal: this.focalMm,
      toFocal: this.focalMm,
      fromRoll: this.rollDeg,
      toRoll: 0
    };
    this.requestRender();
  }

  resetCamera(animate = false) {
    this.setCameraView("threeQuarter", animate);
  }

  getCameraSnapshot() {
    return {
      theta: Math.round(this.theta * 1000) / 1000,
      phi: Math.round(this.phi * 1000) / 1000,
      radius: Math.round(this.radius * 1000) / 1000,
      tx: Math.round(this.target.x * 1000) / 1000,
      ty: Math.round(this.target.y * 1000) / 1000,
      tz: Math.round(this.target.z * 1000) / 1000,
      focalMm: this.focalMm,
      rollDeg: Math.round(this.rollDeg * 10) / 10
    };
  }

  applyCameraSnapshot(snap) {
    if (!snap || typeof snap !== "object") return;
    if (typeof snap.focalMm === "number") {
      this.focalMm = Math.round(Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, snap.focalMm)));
      this.camera.fov = focalToFovDeg(this.focalMm);
      this.camera.updateProjectionMatrix();
    }
    if (typeof snap.theta === "number") this.theta = snap.theta;
    if (typeof snap.phi === "number") this.phi = snap.phi;
    if (typeof snap.radius === "number") this.radius = snap.radius;
    if (typeof snap.rollDeg === "number") {
      this.rollDeg = Math.max(-35, Math.min(35, snap.rollDeg));
    }
    if (typeof snap.tx === "number" && typeof snap.ty === "number" && typeof snap.tz === "number") {
      this.target.set(snap.tx, snap.ty, snap.tz);
    }
    this._applyCamera();
  }

  setResizeSuspended(suspended) {
    const next = !!suspended;
    if (next === this._resizeSuspended) return;
    this._resizeSuspended = next;
    this._lastTickTime = 0;
    if (next) {
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
      return;
    }
    if (
      this._needsRender ||
      this._insetAnim ||
      this._camAnim ||
      (this.modelId === "cloth" && this.clothWorkshop && this.clothWorkshop.isAnimating())
    ) {
      this.requestRender();
    }
  }

  resize(width, height, options = null) {
    if (this._resizeSuspended) return;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const sizeChanged = w !== this._width || h !== this._height;

    let insetChanged = false;
    if (options && typeof options.bottomInset === "number") {
      const targetInset = Math.max(0, Number(options.bottomInset) || 0);
      this._insetAnim = null;
      if (Math.abs(targetInset - this._bottomInset) > 0.1 || (targetInset === 0 && this._bottomInset !== 0)) {
        this._bottomInset = targetInset;
        insetChanged = true;
      }
    }

    if (!sizeChanged && !insetChanged) return;

    if (sizeChanged) {
      this._width = w;
      this._height = h;
      this.renderer.setSize(w, h, false);
    }
    this._updateCameraProjection();

    if (options && options.immediate) {
      this._renderNow();
    } else {
      this.requestRender();
    }
  }

  _markShadowDirty() {
    if (this.renderer && this.renderer.shadowMap) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  _renderNow() {
    this._needsRender = false;
    this._updatePivotGizmo(false);
    this._updateIkHandles(false);
    this._updateGuides(false);
    this.renderer.render(this.scene, this.camera);
  }

  requestRender() {
    this._needsRender = true;
    if (this._resizeSuspended) return;
    if (this._inTick) {
      this._renderRequestedInTick = true;
      return;
    }
    if (!this._raf) {
      this._raf = requestAnimationFrame(this._onTick);
    }
  }

  _tick(now) {
    this._raf = 0;
    if (this._resizeSuspended) {
      this._lastTickTime = 0;
      return;
    }
    this._inTick = true;
    this._renderRequestedInTick = false;
    let keepAnimating = false;
    try {
      const dtSec = this._lastTickTime > 0 ? (now - this._lastTickTime) / 1000 : 1 / 60;
      this._lastTickTime = now;

      if (this._insetAnim) {
        const a = this._insetAnim;
        const t = Math.min(1, Math.max(0, (now - a.start) / a.duration));
        const eased = t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
        this._bottomInset = a.from + (a.to - a.from) * eased;
        this._updateCameraProjection();
        this._needsRender = true;
        if (t >= 1) {
          this._bottomInset = a.to;
          this._insetAnim = null;
        } else {
          keepAnimating = true;
        }
      }

      if (this._camAnim) {
        const c = this._camAnim;
        const t = Math.min(1, Math.max(0, (now - c.start) / c.duration));
        const eased = t >= 1 ? 1 : 1 - Math.pow(1 - t, 4);
        this.theta = c.fromTheta + (c.toTheta - c.fromTheta) * eased;
        this.phi = c.fromPhi + (c.toPhi - c.fromPhi) * eased;
        this.radius = c.fromRadius + (c.toRadius - c.fromRadius) * eased;
        this.target.set(
          c.fromTx + ((c.toTx ?? 0) - c.fromTx) * eased,
          c.fromTy + (c.toTy - c.fromTy) * eased,
          c.fromTz + ((c.toTz ?? 0) - c.fromTz) * eased
        );
        let focalNotified = false;
        const nextFocal = Math.round(c.fromFocal + (c.toFocal - c.fromFocal) * eased);
        if (nextFocal !== this.focalMm) {
          this.focalMm = nextFocal;
          this.camera.fov = focalToFovDeg(nextFocal);
          this.camera.updateProjectionMatrix();
          if (this.callbacks.onFocalChange) this.callbacks.onFocalChange(nextFocal);
          focalNotified = true;
        }
        let rollNotified = false;
        const hasRoll = typeof c.fromRoll === "number" && typeof c.toRoll === "number";
        if (hasRoll) {
          const prevRoll = this.rollDeg;
          const nextRoll = c.fromRoll + (c.toRoll - c.fromRoll) * eased;
          this.rollDeg = nextRoll;
          if (Math.round(nextRoll) !== Math.round(prevRoll)) {
            if (this.callbacks.onRollChange) this.callbacks.onRollChange(this.rollDeg);
            rollNotified = true;
          }
        }
        this._applyCamera(false);
        this._needsRender = true;
        if (t >= 1) {
          this._camAnim = null;
          if (c.toFocal !== c.fromFocal && !focalNotified && this.callbacks.onFocalChange) {
            this.callbacks.onFocalChange(this.focalMm);
          }
          if (hasRoll && Math.abs(c.toRoll - c.fromRoll) > 1e-4 && !rollNotified && this.callbacks.onRollChange) {
            this.callbacks.onRollChange(this.rollDeg);
          }
        } else {
          keepAnimating = true;
        }
      }

      if (this.modelId === "cloth" && this.clothWorkshop && this.clothWorkshop.isAnimating()) {
        const stillActive = this.clothWorkshop.stepFrame(dtSec);
        this._markShadowDirty();
        this._needsRender = true;
        if (stillActive) keepAnimating = true;
      }

      if (this._needsRender) {
        this._renderNow();
      }
    } finally {
      this._inTick = false;
    }

    const shouldContinue = keepAnimating || this._renderRequestedInTick;
    this._renderRequestedInTick = false;
    if (shouldContinue && !this._resizeSuspended) {
      if (!this._raf) {
        this._raf = requestAnimationFrame(this._onTick);
      }
    } else if (!this._raf) {
      this._lastTickTime = 0;
      if (this.pointers.size === 0 && !this._wheelTimer) {
        this._setInteracting(false);
      }
    }
  }

  _prepareCaptureCamera(w, h, zoomMul) {
    this.camera.zoom = zoomMul;
    this.camera.clearViewOffset();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const syncAspect = (mat) => {
      if (mat && mat.uniforms && mat.uniforms.uAspect) mat.uniforms.uAspect.value = this.camera.aspect;
    };
    syncAspect(this.materials.celOutline);
    if (this.mannequinDeformer && this.mannequinDeformer.dqsUniforms) {
      const dMap = this._dqsMaterialCache.get(this.mannequinDeformer.dqsUniforms);
      if (dMap && dMap.celOutline) syncAspect(dMap.celOutline);
    }
  }

  captureTransparentCanvas(outWidth, outHeight, includeGrid = false, opts = null) {
    const w = Math.max(64, Math.min(2048, Math.round(outWidth)));
    const h = Math.max(64, Math.min(2048, Math.round(outHeight)));
    const zoomMul = Math.max(0.25, Math.min(8.0, Number(opts && opts.zoomMul) || 1.0));
    const useSobel = opts && opts.sobelInk !== undefined ? !!opts.sobelInk : this.sobelInk;

    const prevGrid = this.grid.visible;
    const prevShadowW = this.keyLight && this.keyLight.shadow ? this.keyLight.shadow.mapSize.x : 1024;
    const prevShadowMap = this.keyLight && this.keyLight.shadow ? this.keyLight.shadow.map : null;
    let upgradedShadow = false;

    try {
      if (this.modelId === "cloth" && this.clothWorkshop && typeof this.clothWorkshop.flushWarmup === "function") {
        this.clothWorkshop.flushWarmup();
      }
      this.grid.visible = !!includeGrid;
      this._applyMaterials(true);
      this._updatePivotGizmo(true);
      this._updateIkHandles(true);
      this._updateGuides(true);
      this._prepareCaptureCamera(w, h, zoomMul);

      // Upgrade shadow map to 2048x2048 with tight subject frustum during export
      if (this.keyLight && this.keyLight.castShadow && this.keyLight.shadow && prevShadowW < 2048) {
        this._fitShadowCameraToSubject();
        this.keyLight.shadow.mapSize.set(2048, 2048);
        if (prevShadowMap) {
          prevShadowMap.dispose();
          this.keyLight.shadow.map = null;
        }
        upgradedShadow = true;
      }
      this._markShadowDirty();

      const preset = CEL_PRESET_MAP[this.celConfig.preset] || CEL_PRESETS[0];
      const canvas = this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, {
        sobelInk: useSobel,
        inkColorHex: preset.inkColor,
        edgeStrength: Math.max(0.4, Math.min(1.25, (Number(this.celConfig.outline) || 1.0) * 0.92))
      });

      if (this._canvasMirrored) {
        const flipped = document.createElement("canvas");
        flipped.width = w;
        flipped.height = h;
        const fctx = flipped.getContext("2d");
        fctx.translate(w, 0);
        fctx.scale(-1, 1);
        fctx.drawImage(canvas, 0, 0);
        return flipped;
      }
      return canvas;
    } finally {
      if (upgradedShadow && this.keyLight && this.keyLight.shadow) {
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
        this.keyLight.shadow.mapSize.set(prevShadowW, prevShadowW);
      }
      this.grid.visible = prevGrid;
      this._applyMaterials(false);
      this._updateCameraProjection();
      this._updatePivotGizmo(false);
      this._updateIkHandles(false);
      this._updateGuides(false);
      this._markShadowDirty();
      this._renderNow();
    }
  }

  /**
   * Studio Multi-Pass Capture: exports clean separated transparent render passes for ReveriePaint layer groups:
   * - base (Normal): flat/lit base tone
   * - shadow (Multiply): isolated 1st/2nd cel shadow tone (white in lit zones)
   * - rim (Screen): isolated silhouette rim light on transparent alpha
   * - lineart (Multiply): Screen-Space Sobel (depth + normal) crisp ink lines
   * - groundShadow (Multiply): isolated floor cast shadow (if enabled)
   */
  captureMultiPassCanvases(outWidth, outHeight, includeGrid = false, opts = null) {
    const w = Math.max(64, Math.min(2048, Math.round(outWidth)));
    const h = Math.max(64, Math.min(2048, Math.round(outHeight)));
    const zoomMul = Math.max(0.25, Math.min(8.0, Number(opts && opts.zoomMul) || 1.0));
    const passesWanted = (opts && opts.passes) || ["base", "shadow", "rim", "lineart", "groundShadow"];

    const prevGrid = this.grid.visible;
    const prevStyle = this.renderStyle;
    const prevGroundVis = this._groundShadow ? this._groundShadow.mesh.visible : false;
    const preset = CEL_PRESET_MAP[this.celConfig.preset] || CEL_PRESETS[0];

    const setCelPassMode = (modeVal) => {
      for (const k of Object.keys(this.materials.cel)) {
        if (this.materials.cel[k] && this.materials.cel[k].uniforms && this.materials.cel[k].uniforms.uPassMode) {
          this.materials.cel[k].uniforms.uPassMode.value = modeVal;
        }
      }
      if (this.mannequinDeformer && this.mannequinDeformer.dqsUniforms) {
        const dMap = this._dqsMaterialCache.get(this.mannequinDeformer.dqsUniforms);
        if (dMap && dMap.cel && dMap.cel.uniforms && dMap.cel.uniforms.uPassMode) {
          dMap.cel.uniforms.uPassMode.value = modeVal;
        }
      }
      for (const ext of this.externalModels) {
        if (!ext || !ext.root) continue;
        ext.root.traverse((n) => {
          if (n.isMesh && n.userData && n.userData.celMaterial && n.userData.celMaterial.uniforms.uPassMode) {
            n.userData.celMaterial.uniforms.uPassMode.value = modeVal;
          }
        });
      }
    };

    const maybeFlip = (c) => {
      if (!this._canvasMirrored || !c) return c;
      const f = document.createElement("canvas");
      f.width = w; f.height = h;
      const ctx = f.getContext("2d");
      ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0);
      return f;
    };

    const out = {};
    try {
      if (this.modelId === "cloth" && this.clothWorkshop && typeof this.clothWorkshop.flushWarmup === "function") {
        this.clothWorkshop.flushWarmup();
      }
      this._updatePivotGizmo(true);
      this._updateIkHandles(true);
      this._updateGuides(true);
      this._prepareCaptureCamera(w, h, zoomMul);
      this._fitShadowCameraToSubject();

      // 1. Base pass (current shading without ground shadow catcher, or flat lit base in cel)
      if (passesWanted.includes("base")) {
        this.grid.visible = !!includeGrid;
        if (this._groundShadow) this._groundShadow.mesh.visible = false;
        this.renderStyle = prevStyle === "wireframe" ? "clay" : prevStyle;
        this._applyMaterials(true);
        if (this.renderStyle === "cel") {
          for (const o of this.celOutlines) o.visible = false;
          setCelPassMode(3.0);
        }
        this._markShadowDirty();
        out.base = maybeFlip(this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, { sobelInk: false }));
      }

      // 2. Shadow Multiply pass (isolated cel 1st/2nd shadow)
      if (passesWanted.includes("shadow") && this.modelId !== "cloth") {
        this.grid.visible = false;
        if (this._groundShadow) this._groundShadow.mesh.visible = false;
        this.renderStyle = "cel";
        this._applyMaterials(true);
        for (const o of this.celOutlines) o.visible = false;
        setCelPassMode(1.0);
        out.shadow = maybeFlip(this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, { sobelInk: false }));
      }

      // 3. Rim Highlight Screen pass
      if (passesWanted.includes("rim") && this.modelId !== "cloth") {
        this.grid.visible = false;
        if (this._groundShadow) this._groundShadow.mesh.visible = false;
        this.renderStyle = "cel";
        this._applyMaterials(true);
        for (const o of this.celOutlines) o.visible = false;
        setCelPassMode(2.0);
        out.rim = maybeFlip(this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, { sobelInk: false }));
      }

      // 4. Crisp Sobel Line Art pass (pure ink lines on transparent alpha!)
      if (passesWanted.includes("lineart")) {
        this.grid.visible = false;
        if (this._groundShadow) this._groundShadow.mesh.visible = false;
        setCelPassMode(0.0);
        out.lineart = maybeFlip(this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, {
          lineArtOnly: true,
          inkColorHex: preset.inkColor,
          edgeStrength: Math.max(0.65, Math.min(1.4, (Number(this.celConfig.outline) || 1.0) * 1.05))
        }));
      }

      // 5. Isolated Ground Cast Shadow pass
      if (passesWanted.includes("groundShadow") && this._groundShadow) {
        this.grid.visible = false;
        this.renderStyle = "clay";
        this._applyMaterials(true);
        const savedColorWrite = [];
        this.subjectGroup.traverse((n) => {
          if (n.isMesh && !n.userData.isWireOverlay && !n.userData.isCelOutline && n.material) {
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            for (const m of mats) {
              if (!m) continue;
              savedColorWrite.push([m, m.colorWrite]);
              m.colorWrite = false;
            }
          }
        });
        this._groundShadow.mesh.visible = true;
        this._markShadowDirty();
        out.groundShadow = maybeFlip(this._passComposer.captureCanvas(this.renderer, this.scene, this.camera, w, h, { sobelInk: false }));
        for (const [m, prevCw] of savedColorWrite) {
          m.colorWrite = prevCw;
        }
      }

      return out;
    } finally {
      setCelPassMode(0.0);
      this.renderStyle = prevStyle;
      this.grid.visible = prevGrid;
      if (this._groundShadow) this._groundShadow.mesh.visible = prevGroundVis;
      this._applyMaterials(false);
      this._updateCameraProjection();
      this._updatePivotGizmo(false);
      this._updateIkHandles(false);
      this._updateGuides(false);
      this._markShadowDirty();
      this._renderNow();
    }
  }

  // ---- Touch / Mouse Orbit + Pinch + Pan + Direct Joint Drag ----

  _raycastJoint(clientX, clientY) {
    if (this.modelId !== "mannequin" || this._pickableMeshes.length === 0) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this._tmpNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this._tmpNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this._pickableMeshes, false);
    for (const h of hits) {
      if (h.object && h.object.userData) {
        if (h.object.userData.vertexJointIds && h.face) {
          const jid = h.object.userData.vertexJointIds[h.face.a];
          if (jid) return { jointId: jid, point: h.point.clone() };
        }
        if (h.object.userData.jointId) {
          return { jointId: h.object.userData.jointId, point: h.point.clone() };
        }
      }
    }
    return null;
  }

  _dragSelectedJoint(dx, dy) {
    if (!this._jointDrag) return;
    const { jointId, localHitOffset } = this._jointDrag;
    const joint = this.mannequinJoints[jointId];
    const def = JOINT_MAP[jointId];
    if (!joint || !def) return;

    this.subjectGroup.updateMatrixWorld(true);
    const pivotWorld = this._tmpVec1;
    joint.getWorldPosition(pivotWorld);

    const camRight = this._tmpVec2;
    const camUp = this._tmpVec3;
    const camFwd = this._tmpVec4;
    this.camera.matrixWorld.extractBasis(camRight, camUp, camFwd);

    const moveWorld = this._tmpVec5
      .set(0, 0, 0)
      .addScaledVector(camRight, dx)
      .addScaledVector(camUp, -dy);

    const moveMag = moveWorld.length();
    if (moveMag < 1e-4) return;

    const worldRotAxis = camFwd.set(0, 0, 0);
    let hasLeverAxis = false;
    if (localHitOffset) {
      const hitWorld = this._tmpSize.copy(localHitOffset);
      joint.localToWorld(hitWorld);
      const lever = hitWorld.sub(pivotWorld);
      if (lever.length() > 0.045) {
        lever.normalize();
        worldRotAxis.crossVectors(lever, moveWorld);
        hasLeverAxis = worldRotAxis.lengthSq() >= 1e-6;
      }
    }
    if (!hasLeverAxis) {
      worldRotAxis
        .set(0, 0, 0)
        .addScaledVector(camUp, dx)
        .addScaledVector(camRight, dy);
    }

    const parentWorldQuat = this._tmpQuat.identity();
    if (joint.parent) {
      joint.parent.getWorldQuaternion(parentWorldQuat);
    }
    const localAxis = worldRotAxis.applyQuaternion(parentWorldQuat.invert());
    const axisLen = localAxis.length();
    if (axisLen < 1e-5) return;
    localAxis.divideScalar(axisLen);

    // True quaternion incremental rotation in parent local space (fixes axis corruption on already-rotated joints!)
    const angleRad = axisLen * 0.58 * DEG2RAD;
    const qDelta = this._extTmpQuat.setFromAxisAngle(localAxis, angleRad);
    const vals = this.pose[jointId];
    this._tmpEuler.set(
      (Number(vals.rx) || 0) * DEG2RAD,
      (Number(vals.ry) || 0) * DEG2RAD,
      (Number(vals.rz) || 0) * DEG2RAD,
      "XYZ"
    );
    const qCur = new THREE.Quaternion().setFromEuler(this._tmpEuler);
    qCur.premultiply(qDelta).normalize();
    this._tmpEuler.setFromQuaternion(qCur, "XYZ");

    let changed = false;
    for (const ax of def.axes) {
      let targetDeg = 0;
      if (ax.key === "rx") targetDeg = this._tmpEuler.x * RAD2DEG;
      else if (ax.key === "ry") targetDeg = this._tmpEuler.y * RAD2DEG;
      else if (ax.key === "rz") targetDeg = this._tmpEuler.z * RAD2DEG;
      else continue;

      const next = Math.max(ax.min, Math.min(ax.max, targetDeg));
      if (Math.abs(next - (Number(vals[ax.key]) || 0)) > 1e-3) {
        vals[ax.key] = Math.round(next * 10) / 10;
        changed = true;
      }
    }
    if (changed) {
      this._applySingleJointToRig(jointId);
      if (this.callbacks.onJointDrag) {
        this.callbacks.onJointDrag(jointId, { ...vals });
      }
    }
  }

  _pickIkHandle(clientX, clientY) {
    if (!this.ikMode || this.modelId !== "mannequin") return null;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.subjectGroup.updateMatrixWorld(true);

    let best = null;
    let bestDist = 28; // generous touch hit radius in px
    const proj = this._tmpVec1;
    for (const h of this.ikHandles) {
      if (!this._getJointWorldPos(h.id, proj)) continue;
      proj.project(this.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(clientX - sx, clientY - sy);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    if (best) return best;

    // Fallback: raycast directly on hand/forearm or foot/shin mesh in IK mode
    const hit = this._raycastJoint(clientX, clientY);
    if (!hit) return null;
    const map = {
      lHand: "lHand", lElbow: "lHand",
      rHand: "rHand", rElbow: "rHand",
      lFoot: "lFoot", lKnee: "lFoot",
      rFoot: "rFoot", rKnee: "rFoot"
    };
    const endId = map[hit.jointId];
    return endId ? this.ikHandles.find((h) => h.id === endId) || null : null;
  }

  _beginIkDrag(pointerId, handle) {
    const rootJ = this.mannequinJoints[handle.rootId];
    const midJ = this.mannequinJoints[handle.midId];
    const endJ = this.mannequinJoints[handle.id];
    const parentJ = rootJ && rootJ.parent;
    if (!rootJ || !midJ || !endJ || !parentJ) return null;

    this.subjectGroup.updateMatrixWorld(true);
    const endWorld = new THREE.Vector3();
    endJ.getWorldPosition(endWorld);

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    // Capture current elbow/knee pole vector in parent local space to prevent sudden snap
    const rootPos = rootJ.position.clone();
    const midWorld = new THREE.Vector3();
    midJ.getWorldPosition(midWorld);
    const midLocal = parentJ.worldToLocal(midWorld.clone());
    const endLocal = parentJ.worldToLocal(endWorld.clone());

    const dVec = endLocal.clone().sub(rootPos);
    const dLenSq = dVec.lengthSq();
    const mVec = midLocal.clone().sub(rootPos);
    const curPole = new THREE.Vector3();
    if (dLenSq > 1e-5) {
      curPole.copy(mVec).addScaledVector(dVec, -mVec.dot(dVec) / dLenSq);
    }
    const defaultPole = handle.isLeg
      ? new THREE.Vector3(handle.sideSign * 0.24, 0.14, 0.96).normalize()
      : new THREE.Vector3(handle.sideSign * 0.48, -0.26, -0.84).normalize();

    const poleLocal = curPole.length() > 0.025
      ? curPole.normalize().multiplyScalar(0.76).addScaledVector(defaultPole, 0.24).normalize()
      : defaultPole;

    // Read exact actual joint-to-joint segment lengths (fixes 5-6.9cm IK undershoot in human mode!)
    const L1 = Math.max(0.05, midJ.position.length());
    const L2 = Math.max(0.05, endJ.position.length());

    return {
      id: pointerId,
      endId: handle.id,
      rootId: handle.rootId,
      midId: handle.midId,
      isLeg: handle.isLeg,
      sideSign: handle.sideSign,
      L1,
      L2,
      planePoint: endWorld,
      planeNormal: camDir.negate().normalize(),
      poleLocal,
      started: false
    };
  }

  _solveIkDrag(clientX, clientY) {
    const drag = this._ikDrag;
    if (!drag) return;
    const rootJ = this.mannequinJoints[drag.rootId];
    const parentJ = rootJ && rootJ.parent;
    if (!rootJ || !parentJ) return;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this._tmpNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this._tmpNdc, this.camera);
    this._tmpPlane.setFromNormalAndCoplanarPoint(drag.planeNormal, drag.planePoint);
    const hitWorld = this._tmpVec1;
    if (!this.raycaster.ray.intersectPlane(this._tmpPlane, hitWorld)) return;

    this.subjectGroup.updateMatrixWorld(true);
    const targetLocal = parentJ.worldToLocal(hitWorld.clone());
    const S = rootJ.position;
    const D = this._tmpVec2.copy(targetLocal).sub(S);
    const rawDist = D.length();
    if (rawDist < 1e-5) return;

    const { L1, L2, isLeg } = drag;
    const minD = Math.abs(L1 - L2) + 0.025;
    const maxD = L1 + L2 - 0.004;
    const d = Math.max(minD, Math.min(maxD, rawDist));
    const eD = this._tmpVec3.copy(D).divideScalar(rawDist);

    // Law of cosines for bend angle beta and upper-limb offset alpha
    const cosBeta = Math.max(-1, Math.min(1, (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
    const beta = Math.acos(cosBeta);
    const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const alpha = Math.acos(cosAlpha);

    // Project pole perpendicular to eD
    const eP = this._tmpVec4.copy(drag.poleLocal).addScaledVector(eD, -drag.poleLocal.dot(eD));
    if (eP.lengthSq() < 1e-5) {
      eP.set(drag.sideSign, 0, isLeg ? 0.5 : -0.5);
      eP.addScaledVector(eD, -eP.dot(eD));
    }
    eP.normalize();

    // Upper bone direction (pointing along local -Y of root joint)
    const uDir = this._tmpVec5
      .copy(eD).multiplyScalar(Math.cos(alpha))
      .addScaledVector(eP, Math.sin(alpha))
      .normalize();

    // Zero-GC orthonormal basis [localX, localY, localZ] using preallocated scratch vectors
    const localY = this._tmpSize.copy(uDir).negate();
    const localX = this._tmpBoxCenter;
    if (isLeg) localX.crossVectors(eP, eD);
    else localX.crossVectors(eD, eP);
    if (localX.lengthSq() < 1e-6) return;
    localX.normalize();
    const localZ = this._tmpVec1.crossVectors(localX, localY).normalize();

    this._tmpMat4.makeBasis(localX, localY, localZ);
    this._tmpEuler.setFromRotationMatrix(this._tmpMat4, "XYZ");

    const clampAx = (jid, key, deg) => {
      const def = JOINT_MAP[jid];
      const ax = def && def.axes.find((a) => a.key === key);
      if (!ax) return deg;
      return Math.round(Math.max(ax.min, Math.min(ax.max, deg)) * 10) / 10;
    };

    const rootVals = this.pose[drag.rootId];
    rootVals.rx = clampAx(drag.rootId, "rx", this._tmpEuler.x * RAD2DEG);
    rootVals.ry = clampAx(drag.rootId, "ry", this._tmpEuler.y * RAD2DEG);
    rootVals.rz = clampAx(drag.rootId, "rz", this._tmpEuler.z * RAD2DEG);

    const midVals = this.pose[drag.midId];
    midVals.rx = clampAx(drag.midId, "rx", (isLeg ? beta : -beta) * RAD2DEG);

    // Batch joint updates so deformer runs ONCE per pointermove instead of twice!
    this._applySingleJointToRig(drag.rootId, true);
    this._applySingleJointToRig(drag.midId, false);
    if (this.callbacks.onIkDrag) {
      this.callbacks.onIkDrag(drag.rootId, drag.midId, this.pose);
    }
  }

  _bindPointerEvents() {
    const el = this.canvas;
    el.style.touchAction = "none";
    const addL = (evt, fn, opts) => {
      el.addEventListener(evt, fn, opts);
      this._boundListeners.push([evt, fn, opts]);
    };

    addL("contextmenu", (e) => e.preventDefault());

    addL("pointerdown", (e) => {
      if (this.viewLocked) {
        if (this.callbacks.onLockedTouch) this.callbacks.onLockedTouch();
        return;
      }
      this._camAnim = null;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
      if (this.pointers.size === 1) {
        this._camDragStartSnap = this.getCameraSnapshot();
        this._camDragged = false;
      }

      if (this.pointers.size === 1) {
        this._tapInfo = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          time: performance.now(),
          moved: false
        };
        this._jointDrag = null;
        this._ikDrag = null;

        if (this.ikMode && this.modelId === "mannequin" && e.button === 0 && !e.shiftKey) {
          const handle = this._pickIkHandle(e.clientX, e.clientY);
          if (handle) {
            this._ikDrag = this._beginIkDrag(e.pointerId, handle);
            this._setInteracting(true);
            this.requestRender();
            return;
          }
        }

        if (this.modelId === "mannequin" && this.selectedJointId && e.button === 0 && !e.shiftKey) {
          const hit = this._raycastJoint(e.clientX, e.clientY);
          if (hit && hit.jointId === this.selectedJointId) {
            const joint = this.mannequinJoints[hit.jointId];
            let localHitOffset = null;
            if (joint) {
              this.subjectGroup.updateMatrixWorld(true);
              localHitOffset = joint.worldToLocal(hit.point.clone());
            }
            this._jointDrag = {
              id: e.pointerId,
              jointId: hit.jointId,
              localHitOffset,
              started: false
            };
          }
        }
      } else {
        this._tapInfo = null;
        this._jointDrag = null;
        this._ikDrag = null;
        this._initTwoPointerGesture();
      }
    });

    addL("pointermove", (e) => {
      if (this.viewLocked || !this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;
      const effDx = this._canvasMirrored ? -dx : dx;

      if (this.pointers.size === 1) {
        if (this._tapInfo && this._tapInfo.id === e.pointerId) {
          const dist = Math.hypot(e.clientX - this._tapInfo.startX, e.clientY - this._tapInfo.startY);
          if (dist > 5) this._tapInfo.moved = true;
        }
        if (this._ikDrag && this._ikDrag.id === e.pointerId) {
          if (this._tapInfo && !this._tapInfo.moved) return;
          if (!this._ikDrag.started) {
            this._ikDrag.started = true;
            this._setInteracting(true);
            if (this.callbacks.onJointDragStart) {
              this.callbacks.onJointDragStart(this._ikDrag.endId);
            }
          }
          this._solveIkDrag(e.clientX, e.clientY);
          return;
        }
        if (this._jointDrag && this._jointDrag.id === e.pointerId) {
          if (this._tapInfo && !this._tapInfo.moved) return;
          if (!this._jointDrag.started) {
            this._jointDrag.started = true;
            this._setInteracting(true);
            if (this.callbacks.onJointDragStart) {
              this.callbacks.onJointDragStart(this._jointDrag.jointId);
            }
          }
          this._dragSelectedJoint(effDx, dy);
          return;
        }
        if (!this._camDragged && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
          this._camDragged = true;
          this._setInteracting(true);
          if (this._camDragStartSnap) {
            this.pushCameraUndo(this._camDragStartSnap);
            this._camDragStartSnap = null;
          }
        }
        const isPan = e.shiftKey || prev.button === 2 || prev.button === 1;
        if (isPan) {
          this._panByPixels(effDx, dy);
        } else {
          this._orbitByPixels(effDx, dy);
        }
      } else if (this.pointers.size >= 2) {
        if (!this._camDragged) {
          this._camDragged = true;
          this._setInteracting(true);
          if (this._camDragStartSnap) {
            this.pushCameraUndo(this._camDragStartSnap);
            this._camDragStartSnap = null;
          }
        }
        this._handleTwoPointerMove();
      }
    });

    const endPointer = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const wasTap = this._tapInfo &&
        this._tapInfo.id === e.pointerId &&
        !this._tapInfo.moved &&
        (performance.now() - this._tapInfo.time) < 320;
      const wasJointDrag = this._jointDrag && this._jointDrag.id === e.pointerId && this._jointDrag.started;
      const wasIkDrag = this._ikDrag && this._ikDrag.id === e.pointerId && this._ikDrag.started;

      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this._lastPinchDist = 0;
        this._lastMid = null;
      }
      if (this.pointers.size === 0) {
        this._setInteracting(false);
        this._camDragStartSnap = null;
      }

      if (wasTap && !this.viewLocked) {
        this._handleTapPick(e.clientX, e.clientY);
      } else if ((wasJointDrag || wasIkDrag || this.pointers.size === 0) && !this.viewLocked) {
        if (this.callbacks.onInteractionEnd) this.callbacks.onInteractionEnd();
      }
      this._tapInfo = null;
      this._jointDrag = null;
      this._ikDrag = null;
      if (this.ikMode) this.requestRender();
    };

    addL("pointerup", endPointer);
    addL("pointercancel", endPointer);

    addL("wheel", (e) => {
      if (this.viewLocked) return;
      e.preventDefault();
      this._camAnim = null;
      if (!this._wheelTimer) this.pushCameraUndo();
      this._setInteracting(true);
      const factor = Math.exp(e.deltaY * 0.0012);
      this.radius *= factor;
      this._applyCamera();
      clearTimeout(this._wheelTimer);
      this._wheelTimer = setTimeout(() => {
        this._wheelTimer = 0;
        this._setInteracting(false);
        if (this.callbacks.onInteractionEnd) this.callbacks.onInteractionEnd();
      }, 220);
    }, { passive: false });
  }

  _initTwoPointerGesture() {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return;
    this._lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    this._lastMid = {
      x: (pts[0].x + pts[1].x) * 0.5,
      y: (pts[0].y + pts[1].y) * 0.5
    };
  }

  _handleTwoPointerMove() {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return;
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const mid = {
      x: (pts[0].x + pts[1].x) * 0.5,
      y: (pts[0].y + pts[1].y) * 0.5
    };

    if (this._lastPinchDist > 4 && dist > 4) {
      const ratio = this._lastPinchDist / dist;
      this.radius *= ratio;
    }
    if (this._lastMid) {
      this._panByPixels(mid.x - this._lastMid.x, mid.y - this._lastMid.y);
    }
    this._lastPinchDist = dist;
    this._lastMid = mid;
    this._applyCamera();
  }

  _orbitByPixels(dx, dy) {
    const w = Math.max(120, this.canvas.clientWidth || 300);
    const h = Math.max(120, this.canvas.clientHeight || 240);
    this.theta -= (dx / w) * Math.PI * 1.45;
    this.phi -= (dy / h) * Math.PI * 1.15;
    this._applyCamera();
  }

  _panByPixels(dx, dy) {
    const h = Math.max(96, this._getVisibleHeight());
    const visibleHeight = 2 * this.radius * Math.tan((this.camera.fov * DEG2RAD) / 2);
    const scale = visibleHeight / h;

    const right = this._tmpVec1;
    const up = this._tmpVec2;
    const fwd = this._tmpVec3;
    this.camera.matrixWorld.extractBasis(right, up, fwd);

    this.target.addScaledVector(right, -dx * scale);
    this.target.addScaledVector(up, dy * scale);
    this.target.x = Math.max(-2.5, Math.min(2.5, this.target.x));
    this.target.y = Math.max(-1.0, Math.min(3.0, this.target.y));
    this.target.z = Math.max(-2.5, Math.min(2.5, this.target.z));
    this._applyCamera();
  }

  _handleTapPick(clientX, clientY) {
    if (this.modelId !== "mannequin") return;
    const hit = this._raycastJoint(clientX, clientY);
    if (hit) {
      this.setSelectedJoint(hit.jointId);
      if (this.callbacks.onJointSelect) this.callbacks.onJointSelect(hit.jointId);
    } else if (this.selectedJointId) {
      this.setSelectedJoint(null);
      if (this.callbacks.onJointSelect) this.callbacks.onJointSelect(null);
    }
  }

  dispose() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    if (this._wheelTimer) {
      clearTimeout(this._wheelTimer);
      this._wheelTimer = 0;
    }
    if (this.canvas) {
      this.canvas.removeEventListener("webglcontextlost", this._onContextLost, false);
      this.canvas.removeEventListener("webglcontextrestored", this._onContextRestored, false);
      for (const [evt, fn, opts] of this._boundListeners) {
        this.canvas.removeEventListener(evt, fn, opts);
      }
      this._boundListeners.length = 0;
    }
    this._clearSubject();
    this._disposeExternal();
    if (this.clothWorkshop && typeof this.clothWorkshop.dispose === "function") {
      this.clothWorkshop.dispose();
      this.clothWorkshop = null;
    }
    if (this.guides && typeof this.guides.dispose === "function") {
      this.guides.dispose();
      this.guides = null;
    }
    if (this._groundShadow) {
      this._groundShadow.dispose();
      this._groundShadow = null;
    }
    if (this._passComposer) {
      this._passComposer.dispose();
      this._passComposer = null;
    }
    if (this._studioEnv) {
      this._studioEnv.dispose();
      this._studioEnv = null;
    }
    if (this.toonTex) this.toonTex.dispose();
    if (this._muscleTex) {
      if (this._muscleTex.colorTex) this._muscleTex.colorTex.dispose();
      if (this._muscleTex.bumpTex) this._muscleTex.bumpTex.dispose();
    }
    for (const k of Object.keys(this._matcapTextures)) {
      if (this._matcapTextures[k]) this._matcapTextures[k].dispose();
    }
    this._matcapTextures = Object.create(null);

    const disposeMatGroup = (obj) => {
      if (!obj) return;
      if (typeof obj.dispose === "function") { obj.dispose(); return; }
      for (const k of Object.keys(obj)) {
        if (obj[k] && typeof obj[k].dispose === "function") obj[k].dispose();
      }
    };
    disposeMatGroup(this.materials.clay);
    disposeMatGroup(this.materials.toon);
    disposeMatGroup(this.materials.cel);
    disposeMatGroup(this.materials.matcap);
    disposeMatGroup(this.materials.wire);
    if (this.materials.celOutline) this.materials.celOutline.dispose();
    if (this.materials.guideLine) this.materials.guideLine.dispose();

    const disposeObj = (obj) => {
      if (!obj) return;
      obj.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const arr = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of arr) if (m && m.dispose) m.dispose();
        }
      });
    };
    disposeObj(this.grid);
    disposeObj(this.pivotGizmo);
    for (const h of this.ikHandles) disposeObj(h.group);

    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
