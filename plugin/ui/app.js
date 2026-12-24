// chi3d (xnye.chi3d) - Studio UI Controller
// Viewport-first architecture, direct 3D joint drag sync, interactive Light Sphere,
// SVG body map, 24 human poses with undo stack, full 2.8~8.0 head-ratio expansion,
// collapsible inspector sheet, dual-mode switching, and 1-tap smart stamping.

import {
  Chi3DScene,
  MODEL_DEFS,
  MODEL_MAP,
  resolveProportion,
  BODY_TYPE_PRESETS,
  BODY_TYPE_MAP,
  MODEL_STYLES,
  normalizeStyleId,
  resolveStyle,
  isStyleAllowedForRatio,
  FOCAL_MIN_MM,
  FOCAL_MAX_MM,
  FOCAL_DEFAULT_MM,
  focalToFovDeg,
  resolveFocalHint,
  LIGHT_PRESETS,
  CEL_PRESETS,
  DEFAULT_CEL_CONFIG,
  normalizeCelConfig,
  MATCAP_PRESETS,
  CLOTH_PRESETS,
  CLOTH_FLOOR_MODES,
  CLOTH_PROP_VIS,
  CLOTH_FABRICS,
  CLOTH_STYLES,
  CLOTH_PATTERNS,
  getClothPresetDef,
  getClothInnerOptions,
  getClothInnerDef,
  getDefaultClothState,
  normalizeClothState
} from "./scene.js";
import { preloadHumanAsset } from "./human.js";
import { base64ToArrayBuffer } from "./importer.js";
import { escapeHtml } from "./utils.js";
import { setLocale, detectDefaultLocale, applyDomI18n } from "./i18n.js";
import {
  STATE_KEY,
  MAX_CUSTOM_POSES,
  storeGetJson as storeGetJsonRaw,
  storeSetJson as storeSetJsonRaw,
  storeSetJsonSync,
  makeUniquePoseName,
  loadCustomPoses,
  saveCustomPoseSlot,
  deleteCustomPoseSlot,
  loadFavoritePoseIds,
  saveFavoritePoseIds
} from "./pose-store.js";
import {
  LIB_MAX_ITEMS,
  LIB_MAX_FILE_BYTES,
  formatBytes,
  isWorkspaceAvailable,
  getLibraryTotalBytes,
  loadLibraryIndex,
  saveModelToLibrary,
  readModelFromLibrary,
  deleteModelFromLibrary,
  clearModelLibrary,
  reconcileLibraryOrphans
} from "./model-library.js";
import {
  JOINT_DEFS,
  JOINT_MAP,
  POSE_CATEGORIES,
  POSE_PRESETS,
  normalizePose,
  compactPose,
  mirrorPose,
  mergePoseByScope,
  blendPoses,
  searchPosePresets,
  getPoseRecommendedCamera,
  getPoseDefaultExtremities,
  generateRandomPose
} from "./poses.js";
import {
  getPoseControls,
  hasPoseControls,
  getDefaultPoseControlValues,
  normalizePoseControlValues,
  arePoseControlsAtDefault,
  evaluatePoseWithControls
} from "./pose-controls.js";
import { buildPoseIconSvg } from "./pose-icons.js";
import {
  HAND_CATEGORIES,
  FOOT_CATEGORIES,
  HAND_PRESETS,
  FOOT_PRESETS,
  DEFAULT_EXTREMITIES,
  normalizeExtremities,
  mirrorExtremities,
  resolveHandPreset,
  resolveFootPreset
} from "./extremities.js";
import {
  queryDocumentStatus,
  executeSmartStamp,
  executeMultiPassStamp,
  exportTransparentPng,
  pollFileSaveStatus,
  computeStampRect,
  computeExportSize
} from "./stamp.js";

const APP_VERSION = "1.0.0";
const PANEL_ID = "studio";
const WORKSHOP_BOUNDS = { width: 340, height: 480 };
const WORKSHOP_LIMITS = { minW: 280, maxW: 560, minH: 360, maxH: 640 };
const REF_BOUNDS = { width: 220, height: 260 };
const REF_LIMITS = { minW: 150, maxW: 480, minH: 160, maxH: 580 };
const MAX_UNDO = 24;

function logWarn(msg, err) {
  try {
    if (window.reverie && typeof window.reverie.log === "function") {
      window.reverie.log("warn", `[chi3d] ${msg}${err ? ": " + String(err) : ""}`);
    }
  } catch (_) {}
}

// Preload binary human mesh asset asynchronously BEFORE scene initialization
try {
  await preloadHumanAsset();
} catch (err) {
  logWarn("preloadHumanAsset failed; falling back to articulated figure", err);
}

const PRIMITIVE_IDS = ["cube", "sphere", "cylinder", "cone", "refbox"];
const TOP_MODEL_CATEGORIES = [
  { id: "mannequin", short: "人偶", name: "人偶素体" },
  { id: "head", short: "头模", name: "块面头模" },
  { id: "hand", short: "手模", name: "解剖手模" },
  { id: "foot", short: "足模", name: "解剖足模" },
  { id: "cloth", short: "布料", name: "布料褶皱" },
  { id: "primitive", short: "几何体", name: "基础几何体（方块 / 球体 / 圆柱 / 圆锥 / 参照盒）" }
];

function isPrimitiveModel(id) {
  return PRIMITIVE_IDS.includes(id);
}

function clampBounds(bounds, limits, fallback) {
  const w = Number(bounds && bounds.width);
  const h = Number(bounds && bounds.height);
  return {
    width: Math.round(Math.max(limits.minW, Math.min(limits.maxW, Number.isFinite(w) ? w : fallback.width))),
    height: Math.round(Math.max(limits.minH, Math.min(limits.maxH, Number.isFinite(h) ? h : fallback.height)))
  };
}

const LAYER_COLORS = [
  { id: 0, hex: null, label: "无" },
  { id: 1, hex: "#C97B7A", label: "红" },
  { id: 2, hex: "#D49B6A", label: "橙" },
  { id: 3, hex: "#D8C37A", label: "黄" },
  { id: 4, hex: "#7FA88A", label: "绿" },
  { id: 5, hex: "#7299B8", label: "蓝" },
  { id: 6, hex: "#A484B0", label: "紫" },
  { id: 7, hex: "#9E8578", label: "棕" },
  { id: 8, hex: "#869AA6", label: "灰" }
];

const LIGHT_PRESET_DOT_GRAD = {
  rembrandt: "radial-gradient(circle at 72% 28%, #fff6e5 0%, #7d8691 58%, #2b3138 100%)",
  top: "radial-gradient(circle at 50% 14%, #fff6e5 0%, #7d8691 55%, #2b3138 100%)",
  rim: "radial-gradient(circle at 50% 50%, #2a3038 40%, #8fb8dc 92%, #eef6ff 100%)",
  front: "radial-gradient(circle at 54% 42%, #fffaf0 0%, #9fa7b0 68%, #47505a 100%)",
  dramatic: "radial-gradient(circle at 90% 48%, #fff6e5 0%, #6d757e 45%, #1d2228 92%)",
  cinema: "radial-gradient(circle at 72% 30%, #ffd59a 0%, #4b7094 64%, #182738 100%)",
  sunset: "radial-gradient(circle at 82% 62%, #ffae68 0%, #b46a5a 55%, #2b2234 100%)",
  neon: "radial-gradient(circle at 76% 32%, #5ce8ff 0%, #7a3e9e 58%, #d946ef 100%)",
  custom: "conic-gradient(from 40deg, #e8d5b7, #7299b8, #4b5563, #e8d5b7)"
};

const PRIMITIVE_HINTS = {
  cube: { title: "立方体", desc: "练习一点/两点/三点透视与三大面受光关系" },
  sphere: { title: "石膏球", desc: "观察明暗交界线、高光、反光与投影过渡" },
  cylinder: { title: "圆柱体", desc: "辅助理解肢体圆柱体块与曲面渐变光影" },
  cone: { title: "圆锥体", desc: "观察尖端收敛透视与锥面高光衰减" },
  refbox: { title: "透视参照盒", desc: "作为人物与构图的空间体块比例参照框" }
};

// ---- Host Bridge Helpers ----

async function hostInvoke(method, args) {
  if (!window.reverie || typeof window.reverie.invokeAsync !== "function") {
    return { ok: false, error: "preview mode" };
  }
  try {
    return (await window.reverie.invokeAsync(method, args || {})) || { ok: false, error: "empty" };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

async function storeGetJson(key) {
  return await storeGetJsonRaw(hostInvoke, key);
}

async function storeSetJson(key, obj) {
  const res = await storeSetJsonRaw(hostInvoke, key, obj);
  return Boolean(res && res.ok);
}

// ---- Adaptive Light/Dark Theme Detection from --rv-bg ----

function parseRgbColor(str) {
  if (!str) return null;
  const s = str.trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }
  // Support both legacy comma syntax rgb(r, g, b) and CSS Color 4 space syntax rgb(r g b / a)
  const rgb = s.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

function syncHostThemeClass() {
  const style = getComputedStyle(document.documentElement);
  const bgVal = style.getPropertyValue("--rv-bg") || style.getPropertyValue("--c-bg");
  const rgb = parseRgbColor(bgVal);
  if (rgb) {
    const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    const isLight = lum > 0.58;
    document.body.classList.toggle("theme-light", isLight);
    if (typeof scene !== "undefined" && scene) {
      scene.setLightTheme(isLight);
    }
  }
}

// ---- Custom In-Page Toast ----

const toastEl = document.getElementById("toastEl");
let toastTimer = null;

function showToast(msg, durationMs = 1800) {
  if (!toastEl || !msg) return;
  toastEl.textContent = String(msg);
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, durationMs);
}

// ---- App State ----

const state = {
  uiMode: "workshop",       // "workshop" | "reference"
  workshopBounds: { ...WORKSHOP_BOUNDS },
  refBounds: { ...REF_BOUNDS },
  activeTab: "pose",        // "model" | "pose" | "light" | "stamp"
  drawerCollapsed: false,
  poseSub: "presets",       // "presets" | "extremities" | "joints" | "saved"
  clothSub: "presets",      // "presets" | "obstacles" | "wind"
  renderSub: "style",       // "style" | "light" | "lens"
  poseCat: "all",           // "all" | "daily" | "action" | "floor" | "illust" | "music"
  poseScope: "full",        // "full" | "upper" | "lower"
  ikMode: false,
  extPart: "hand",          // "hand" | "foot"
  extSide: "both",          // "both" | "l" | "r"
  extHandCat: "all",
  extFootCat: "all",
  detailSide: "r",          // "l" | "r" for standalone hand/foot models
  modelId: "mannequin",
  lastPrimitiveId: "cube",
  headRatio: 6.5,
  headScale: 1.0,
  bodyRelief: 0.65,
  bodyType: "neutral",
  surfaceStyle: "human",
  detailSurfaceStyle: "planar",
  renderStyle: "clay",
  matcapPreset: "plaster",
  toonOutline: true,
  cel: normalizeCelConfig(null),
  showGrid: true,
  showCom: false,
  showGroundContact: false,
  showGroundShadow: true,
  sobelInk: false,
  autoMirrorSync: true,
  autoGuideSync: false,
  viewLocked: false,
  selectedJointId: null,
  selectedExtJointId: null,
  activePoseId: "stand",
  poseSearchQuery: "",
  poseFavOnly: false,
  poseSearchOpen: false,
  favoritePoseIds: [],
  poseControls: getDefaultPoseControlValues("stand"),
  poseMirrored: false,
  morphTrayCollapsed: false,
  pose: normalizePose(POSE_PRESETS[0].pose),
  extremities: normalizeExtremities(getPoseDefaultExtremities("stand")),
  cloth: getDefaultClothState("pleat_skirt"),
  primitiveTransform: { scale: 1, rotY: 0 },
  lightPresetId: "rembrandt",
  lighting: {
    keyAz: 42,
    keyEl: 46,
    keyInt: 1.75,
    keyColor: "#fff8ef",
    rimAz: -135,
    rimInt: 0.85,
    rimColor: "#a8c7e4",
    ambInt: 0.42
  },
  stamp: {
    outputMode: "export",   // "export" | "download"
    passMode: "single",     // "single" | "multipass"
    passes: ["lineart", "base", "shadow", "rim", "groundShadow"],
    aspect: "viewport",     // "viewport" | "canvas" | "3:4" | "1:1" | "4:3"
    layerName: "3D参考图层",
    opacity: 75,
    colorLabel: 5,
    res: 1536,
    autoTransform: true,
    includeGrid: false,
    sobelInk: false
  },
  customPoses: [], // [{ id, name, pose, ext }] max 24 (split per-slot store keys)
  extLibrary: []   // [{ id, name, format, size, meshes, joints, tex, chunks, at }] persisted in workspace.*
};

let docStatus = null;
let isBusy = false;
let saveTimer = null;
let hasPendingSave = false;
let overlaysMenuOpen = false;
let hudHelpOpen = false;
let extModalOpen = false;
let exportPreviewOpen = false;
let extModalBusy = false;
let extModalReconciled = false;
let pendingImportMode = "temp"; // "temp" | "save"
let confirmClearLibUntil = 0;
let confirmDelLibId = null;
let confirmDelLibUntil = 0;
let userPickedModelSinceBoot = false;
let helpHighlightTimer = 0;
let hostCanvasMirrored = false;
let lastGuidePushAt = 0;
let guideSyncTimer = 0;
let editingSavedSlotId = null;

// Pose A -> B SLERP Blend session
let poseBlendState = {
  active: false,
  poseA: null,
  extA: null,
  poseB: null,
  extB: null,
  targetName: "",
  t: 0
};

const poseUndoStack = [];
const poseRedoStack = [];

function capturePoseUndoSnapshot() {
  return {
    activePoseId: state.activePoseId,
    poseControls: { ...state.poseControls },
    poseMirrored: state.poseMirrored,
    pose: compactPose(state.pose),
    extremities: { ...state.extremities }
  };
}

function pushPoseUndo() {
  poseUndoStack.push(capturePoseUndoSnapshot());
  if (poseUndoStack.length > MAX_UNDO) poseUndoStack.shift();
  poseRedoStack.length = 0;
  updateUndoButton();
}

function updateUndoButton() {
  const btnUndo = document.getElementById("btnUndoPose");
  if (btnUndo) btnUndo.disabled = poseUndoStack.length === 0;
  const btnRedo = document.getElementById("btnRedoPose");
  if (btnRedo) btnRedo.disabled = poseRedoStack.length === 0;
}

function updateCamUndoButton() {
  const btn = document.getElementById("btnCamUndo");
  if (btn) btn.disabled = !scene || !scene.canUndoCamera();
}

// ---- Initialize 3D Scene ----

const viewportWrap = document.getElementById("viewportWrap");
const viewportCanvas = document.getElementById("viewportCanvas");

let sceneReady = false;
const scene = new Chi3DScene(viewportCanvas, {
  onJointSelect(jointId) {
    state.selectedJointId = jointId;
    renderJointHudBar();
    renderBodyMapSelection();
    renderJointSliders();
    scheduleSaveState();
  },
  onJointDragStart() {
    pushPoseUndo();
  },
  onJointDrag(jointId, jointVals) {
    const wasPreset = state.activePoseId !== "custom";
    state.activePoseId = "custom";
    state.poseMirrored = false;
    state.pose[jointId] = { ...jointVals };
    if (wasPreset) {
      document.querySelectorAll("#posePresetGrid .tile.active").forEach((b) => b.classList.remove("active"));
      renderPoseMorphControls();
    }
    if (state.poseSub === "joints" && state.selectedJointId === jointId) {
      syncJointSliderValues(jointId);
    }
  },
  onIkDrag(rootId, midId, nextPose) {
    const wasPreset = state.activePoseId !== "custom";
    state.activePoseId = "custom";
    state.poseMirrored = false;
    if (nextPose[rootId]) state.pose[rootId] = { ...nextPose[rootId] };
    if (nextPose[midId]) state.pose[midId] = { ...nextPose[midId] };
    if (wasPreset) {
      document.querySelectorAll("#posePresetGrid .tile.active").forEach((b) => b.classList.remove("active"));
      renderPoseMorphControls();
    }
    if (state.poseSub === "joints" && (state.selectedJointId === rootId || state.selectedJointId === midId)) {
      syncJointSliderValues(state.selectedJointId);
    }
  },
  onFocalChange() {
    if (!sceneReady) return;
    syncFocalControl();
  },
  onRollChange() {
    if (!sceneReady) return;
    syncRollControl();
  },
  onLockedTouch() {
    showToast("视角已锁定，点右上角锁图标解锁", 1300);
  },
  onInteractingChange(active) {
    document.body.classList.toggle("is-3d-interacting", !!active);
  },
  onCamUndoChange() {
    updateCamUndoButton();
  },
  onInteractionEnd() {
    setActiveCameraViewChip(null);
    setActiveShotChip(null);
    updateCamUndoButton();
    if (state.autoGuideSync) schedulePerspectiveGuidePush();
    scheduleSaveState();
  }
});
sceneReady = true;

scene.setMannequinConfig({ detailSurfaceStyle: state.detailSurfaceStyle }, false);
scene.setPose(state.pose);
scene.setExtremities(state.extremities);
scene.setDetailSide(state.detailSide, false);
scene.setSelectedJoint(null);

// Responsive viewport resize + GPU-composited bottom inspector inset sync
let viewportSyncRaf = 0;
let isWindowResizing = false;
let isHostCollapsed = false;
let isPageHidden = typeof document !== "undefined" && document.hidden === true;
let resizeCooldownUntil = 0;
let lastSelfBounds = null;

function syncSceneResizeSuspension() {
  scene.setResizeSuspended(isWindowResizing || isHostCollapsed || isPageHidden);
}

function markSelfBounds(width, height, cooldownMs = 260) {
  const now = performance.now();
  lastSelfBounds = { width: Math.round(width), height: Math.round(height), at: now };
  if (now + cooldownMs > resizeCooldownUntil) {
    resizeCooldownUntil = now + cooldownMs;
  }
}

let cachedInspectorHeight = 200;

function readInspectorHeightPx() {
  const sheet = document.getElementById("inspectorSheet");
  const h = sheet ? sheet.offsetHeight : 0;
  if (h > 0) cachedInspectorHeight = h;
  return cachedInspectorHeight;
}

function isLandscapeSplit() {
  if (state.uiMode === "reference" || state.drawerCollapsed) return false;
  const w = window.innerWidth || 0;
  const h = window.innerHeight || 0;
  if (w <= 0 || h <= 0) return false;
  return ((w / h) >= 1.25 && w >= 440) || (h <= 360 && w >= 380);
}

function getInspectorInsetPx(useCache = false) {
  if (state.uiMode === "reference" || state.drawerCollapsed || isLandscapeSplit()) return 0;
  if (useCache) return cachedInspectorHeight;
  return readInspectorHeightPx();
}

function applyViewportSizeNow(immediateRender = false) {
  viewportSyncRaf = 0;
  if (isWindowResizing || isHostCollapsed || isPageHidden) return;
  // Pure DOM reads first (zero forced reflow after canvas buffer resize)
  const rect = viewportWrap.getBoundingClientRect();
  // Guard against transient tiny bounds while host collapses/expands the floating panel
  if (rect.width < 80 || rect.height < 80) return;
  const insetPx = getInspectorInsetPx(false);
  scene.resize(rect.width, rect.height, {
    bottomInset: insetPx,
    immediate: immediateRender
  });
  updateExportViewfinder();
}

function syncViewportSize(immediate = false) {
  if (isWindowResizing || isHostCollapsed || isPageHidden) return;
  if (immediate) {
    if (viewportSyncRaf) {
      cancelAnimationFrame(viewportSyncRaf);
      viewportSyncRaf = 0;
    }
    applyViewportSizeNow(true);
    return;
  }
  if (!viewportSyncRaf) {
    viewportSyncRaf = requestAnimationFrame(() => applyViewportSizeNow(false));
  }
}

if (typeof ResizeObserver === "function") {
  new ResizeObserver(() => syncViewportSize()).observe(viewportWrap);
}
window.addEventListener("resize", () => syncViewportSize());
requestAnimationFrame(() => syncViewportSize(true));

// ---- Persistence (throttled store.set) ----

function buildSnapshot() {
  const activeExt = state.modelId === "external" ? scene.getExternalInfo() : null;
  const persistSavedExt = Boolean(activeExt && activeExt.libId);
  const extJointsSnap = persistSavedExt
    ? scene.getExternalJoints()
        .filter((j) => Math.abs(j.offsetDeg.rx) > 0.1 || Math.abs(j.offsetDeg.ry) > 0.1 || Math.abs(j.offsetDeg.rz) > 0.1)
        .map((j) => [j.id, Math.round(j.offsetDeg.rx), Math.round(j.offsetDeg.ry), Math.round(j.offsetDeg.rz)])
    : undefined;
  return {
    v: 6,
    uiMode: state.uiMode,
    workshopBounds: { ...state.workshopBounds },
    refBounds: { ...state.refBounds },
    activeTab: state.activeTab,
    drawerCollapsed: state.drawerCollapsed,
    poseSub: state.poseSub,
    clothSub: state.clothSub,
    renderSub: state.renderSub,
    poseCat: state.poseCat,
    poseScope: state.poseScope,
    ikMode: state.ikMode || undefined,
    extPart: state.extPart,
    extSide: state.extSide,
    detailSide: state.detailSide,
    modelId: persistSavedExt ? "external" : (state.modelId === "external" ? "mannequin" : state.modelId),
    lastExtLibId: persistSavedExt ? activeExt.libId : undefined,
    lastExtXform: persistSavedExt ? { scale: activeExt.scale, rotY: activeExt.rotY } : undefined,
    lastExtJoints: extJointsSnap && extJointsSnap.length ? extJointsSnap : undefined,
    primitiveTransform: scene.primitiveTransform ? { ...scene.primitiveTransform } : undefined,
    headRatio: Math.round(state.headRatio * 10) / 10,
    headScale: Math.round(state.headScale * 100) / 100,
    bodyRelief: Math.round(state.bodyRelief * 100) / 100,
    bodyType: state.bodyType,
    surfaceStyle: state.surfaceStyle,
    detailSurfaceStyle: state.detailSurfaceStyle,
    renderStyle: persistSavedExt ? state.renderStyle : (state.renderStyle === "original" ? "clay" : state.renderStyle),
    matcapPreset: state.matcapPreset,
    toonOutline: state.toonOutline,
    cel: { ...state.cel },
    showGrid: state.showGrid,
    showCom: state.showCom,
    showGroundContact: state.showGroundContact,
    showGroundShadow: state.showGroundShadow,
    autoMirrorSync: state.autoMirrorSync,
    autoGuideSync: state.autoGuideSync,
    viewLocked: state.viewLocked,
    activePoseId: state.activePoseId,
    poseControls: hasPoseControls(state.activePoseId) ? { ...state.poseControls } : undefined,
    poseMirrored: state.poseMirrored || undefined,
    morphTrayCollapsed: state.morphTrayCollapsed || undefined,
    pose: compactPose(state.pose),
    extremities: { ...state.extremities },
    cloth: { ...state.cloth },
    camera: scene.getCameraSnapshot(),
    lightPresetId: state.lightPresetId,
    lighting: state.lighting,
    stamp: state.stamp
  };
}

function scheduleSaveState(delayMs = 320) {
  hasPendingSave = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    hasPendingSave = false;
    storeSetJson(STATE_KEY, buildSnapshot());
  }, delayMs);
}

function flushPendingSaveSync() {
  if (!hasPendingSave) return;
  hasPendingSave = false;
  clearTimeout(saveTimer);
  saveTimer = null;
  storeSetJsonSync(STATE_KEY, buildSnapshot());
}

window.addEventListener("pagehide", flushPendingSaveSync);

async function applyHostSettings() {
  try {
    const res = await hostInvoke("settings.getAll", {});
    const cfg = (res && res.ok && res.value && typeof res.value === "object") ? res.value : {};
    const lang = cfg.language && cfg.language !== "auto" ? cfg.language : detectDefaultLocale();
    setLocale(lang);
    applyDomI18n(document);
    const density = cfg.touchDensity === "compact" ? "compact" : "comfortable";
    document.body.classList.toggle("touch-comfortable", density !== "compact");
    if (typeof cfg.autoMirrorSync === "boolean") state.autoMirrorSync = cfg.autoMirrorSync;
    if (typeof cfg.defaultGroundShadow === "boolean") state.showGroundShadow = cfg.defaultGroundShadow;
    if (typeof cfg.defaultSobelInk === "boolean") {
      state.sobelInk = cfg.defaultSobelInk;
      state.stamp.sobelInk = cfg.defaultSobelInk;
    }
    if (typeof cfg.autoSyncGuide === "boolean") state.autoGuideSync = cfg.autoSyncGuide;
  } catch (err) {
    document.body.classList.add("touch-comfortable");
    setLocale(detectDefaultLocale());
    logWarn("settings.getAll fallback", err);
  }
}

async function syncCanvasMirrorFromHost() {
  const res = await hostInvoke("view.get", {});
  if (res && res.ok && res.value && typeof res.value.mirror === "boolean") {
    hostCanvasMirrored = res.value.mirror;
    scene.setCanvasMirror(Boolean(state.autoMirrorSync && hostCanvasMirrored));
  }
}

async function pushPerspectiveGuideToHost(silent = false) {
  const params = scene.getPerspectiveGuideParams();
  lastGuidePushAt = performance.now();
  const res = await hostInvoke("guide.set", params);
  if (!silent) {
    if (res && res.ok) {
      showToast(`已同步 3D 透视线 (${Math.round(scene.focalMm)}mm · 俯仰 ${params.perspectivePitchDeg}°)`, 1500);
    } else {
      showToast("透视线同步失败：" + ((res && res.error) || "未连接画布"), 1800);
    }
  }
  return Boolean(res && res.ok);
}

function schedulePerspectiveGuidePush() {
  clearTimeout(guideSyncTimer);
  guideSyncTimer = setTimeout(() => {
    guideSyncTimer = 0;
    if (state.autoGuideSync) pushPerspectiveGuideToHost(true);
  }, 160);
}

async function pullPerspectiveGuideFromHost(silent = false) {
  const res = await hostInvoke("guide.get", {});
  if (!res || !res.ok || !res.value) {
    if (!silent) showToast("读取画布透视失败：未连接宿主", 1600);
    return false;
  }
  const ok = scene.applyPerspectiveGuideParams(res.value);
  if (ok) {
    syncFocalControl();
    syncRollControl();
    setActiveCameraViewChip(null);
    if (!silent) showToast("已按画布 3D 透视线对齐镜头", 1400);
    scheduleSaveState();
  } else if (!silent) {
    showToast("画布尚未开启 3D 透视参考线（可先点「同步 3D 透视线」）", 2000);
  }
  return ok;
}

async function restoreFromStore() {
  await applyHostSettings();
  const saved = await storeGetJson(STATE_KEY);
  state.customPoses = await loadCustomPoses(hostInvoke);
  state.favoritePoseIds = await loadFavoritePoseIds(hostInvoke);
  state.extLibrary = await loadLibraryIndex(hostInvoke);

  let pendingRestoreExt = null;

  if (saved && typeof saved === "object") {
    if (saved.modelId === "external" && typeof saved.lastExtLibId === "string" && saved.lastExtLibId) {
      const hit = state.extLibrary.find((it) => it.id === saved.lastExtLibId);
      if (hit) {
        pendingRestoreExt = {
          item: hit,
          renderStyle: saved.renderStyle,
          camera: saved.camera,
          xform: saved.lastExtXform || null,
          joints: saved.lastExtJoints || null
        };
      }
    } else if (saved.modelId && MODEL_MAP[saved.modelId]) {
      state.modelId = saved.modelId;
      if (isPrimitiveModel(saved.modelId)) state.lastPrimitiveId = saved.modelId;
    }
    if (saved.primitiveTransform && typeof saved.primitiveTransform === "object") {
      state.primitiveTransform = {
        scale: Number(saved.primitiveTransform.scale) || 1,
        rotY: Number(saved.primitiveTransform.rotY) || 0
      };
      scene.setPrimitiveTransform(state.primitiveTransform);
    }
    if (typeof saved.headRatio === "number" && Number.isFinite(saved.headRatio)) {
      state.headRatio = resolveProportion(saved.headRatio).ratio;
    } else if (typeof saved.proportionId === "string") {
      state.headRatio = resolveProportion(saved.proportionId).ratio;
    }
    if (typeof saved.headScale === "number" && Number.isFinite(saved.headScale)) {
      state.headScale = Math.max(0.90, Math.min(1.10, saved.headScale));
    }
    if (typeof saved.bodyRelief === "number" && Number.isFinite(saved.bodyRelief)) {
      state.bodyRelief = Math.max(0, Math.min(1, saved.bodyRelief));
    }
    if (saved.bodyType && BODY_TYPE_MAP[saved.bodyType]) {
      state.bodyType = saved.bodyType;
    }
    if (typeof saved.surfaceStyle === "string") {
      state.surfaceStyle = normalizeStyleId(saved.surfaceStyle);
    }
    if (!isStyleAllowedForRatio(state.surfaceStyle, state.headRatio)) {
      state.surfaceStyle = resolveFallbackStyleForRatio(state.headRatio);
    }
    if (saved.detailSurfaceStyle === "smooth" || saved.detailSurfaceStyle === "planar") {
      state.detailSurfaceStyle = saved.detailSurfaceStyle;
    }
    if (saved.cel && typeof saved.cel === "object") {
      state.cel = normalizeCelConfig(saved.cel);
    }
    if (typeof saved.matcapPreset === "string" && MATCAP_PRESETS.some((p) => p.id === saved.matcapPreset)) {
      state.matcapPreset = saved.matcapPreset;
    }
    if (["clay", "cel", "matcap", "wireframe"].includes(saved.renderStyle)) {
      state.renderStyle = saved.renderStyle;
    } else if (saved.renderStyle === "toon") {
      state.renderStyle = "cel";
      if (!(saved.cel && typeof saved.cel === "object")) {
        state.cel = normalizeCelConfig({ ...state.cel, deepShadow: 0 });
      }
    }
    if (typeof saved.toonOutline === "boolean") state.toonOutline = saved.toonOutline;
    if (typeof saved.showGrid === "boolean") state.showGrid = saved.showGrid;
    if (typeof saved.showCom === "boolean") state.showCom = saved.showCom;
    if (typeof saved.showGroundContact === "boolean") state.showGroundContact = saved.showGroundContact;
    if (typeof saved.showGroundShadow === "boolean") state.showGroundShadow = saved.showGroundShadow;
    if (typeof saved.autoMirrorSync === "boolean") state.autoMirrorSync = saved.autoMirrorSync;
    if (typeof saved.autoGuideSync === "boolean") state.autoGuideSync = saved.autoGuideSync;
    if (typeof saved.viewLocked === "boolean") state.viewLocked = saved.viewLocked;
    if (typeof saved.drawerCollapsed === "boolean") state.drawerCollapsed = saved.drawerCollapsed;
    if (saved.poseSub && ["presets", "extremities", "joints", "saved"].includes(saved.poseSub)) {
      state.poseSub = saved.poseSub;
    }
    if (saved.clothSub && ["presets", "obstacles", "wind"].includes(saved.clothSub)) {
      state.clothSub = saved.clothSub;
    } else if (saved.cloth && ["presets", "obstacles", "wind"].includes(saved.cloth.subTab)) {
      state.clothSub = saved.cloth.subTab;
    }
    if (saved.renderSub && ["style", "light", "lens"].includes(saved.renderSub)) {
      state.renderSub = saved.renderSub;
    }
    if (saved.poseCat && POSE_CATEGORIES.some((c) => c.id === saved.poseCat)) {
      state.poseCat = saved.poseCat;
    }
    if (["full", "upper", "lower"].includes(saved.poseScope)) {
      state.poseScope = saved.poseScope;
    }
    if (typeof saved.ikMode === "boolean") {
      state.ikMode = saved.ikMode;
    }
    if (saved.extPart === "hand" || saved.extPart === "foot") state.extPart = saved.extPart;
    if (["both", "l", "r"].includes(saved.extSide)) state.extSide = saved.extSide;
    if (saved.detailSide === "l" || saved.detailSide === "r") state.detailSide = saved.detailSide;
    if (typeof saved.activePoseId === "string") state.activePoseId = saved.activePoseId;
    if (typeof saved.poseMirrored === "boolean") state.poseMirrored = saved.poseMirrored;
    if (typeof saved.morphTrayCollapsed === "boolean") state.morphTrayCollapsed = saved.morphTrayCollapsed;
    state.poseControls = normalizePoseControlValues(state.activePoseId, saved.poseControls);
    if (saved.pose && typeof saved.pose === "object") {
      state.pose = normalizePose(saved.pose);
    }
    if (saved.extremities && typeof saved.extremities === "object") {
      state.extremities = normalizeExtremities(saved.extremities);
    } else if (typeof saved.activePoseId === "string") {
      state.extremities = normalizeExtremities(getPoseDefaultExtremities(saved.activePoseId));
    }
    if (saved.cloth && typeof saved.cloth === "object") {
      state.cloth = normalizeClothState(saved.cloth);
    }
    if (typeof saved.lightPresetId === "string") state.lightPresetId = saved.lightPresetId;
    if (saved.lighting && typeof saved.lighting === "object") {
      Object.assign(state.lighting, saved.lighting);
    }
    if (saved.stamp && typeof saved.stamp === "object") {
      Object.assign(state.stamp, saved.stamp);
      state.stamp.outputMode = state.stamp.outputMode === "download" ? "download" : "export";
      state.stamp.passMode = state.stamp.passMode === "multipass" ? "multipass" : "single";
      if (!Array.isArray(state.stamp.passes) || state.stamp.passes.length === 0) {
        state.stamp.passes = ["lineart", "base", "shadow", "rim", "groundShadow"];
      }
      state.sobelInk = Boolean(state.stamp.sobelInk);
      const validAspects = ["viewport", "canvas", "3:4", "1:1", "4:3"];
      if (!validAspects.includes(state.stamp.aspect)) {
        state.stamp.aspect = "viewport";
      }
    }
    if (saved.activeTab && ["model", "pose", "light", "stamp"].includes(saved.activeTab)) {
      state.activeTab = saved.activeTab;
    }
    if (saved.uiMode === "reference" || saved.uiMode === "workshop") {
      state.uiMode = saved.uiMode;
    }
    if (saved.workshopBounds && typeof saved.workshopBounds === "object") {
      state.workshopBounds = clampBounds(saved.workshopBounds, WORKSHOP_LIMITS, WORKSHOP_BOUNDS);
    }
    if (saved.refBounds && typeof saved.refBounds === "object") {
      state.refBounds = clampBounds(saved.refBounds, REF_LIMITS, REF_BOUNDS);
    }

    scene.setMannequinConfig({
      headRatio: state.headRatio,
      headScale: state.headScale,
      bodyRelief: state.bodyRelief,
      bodyType: state.bodyType,
      surfaceStyle: state.surfaceStyle,
      detailSurfaceStyle: state.detailSurfaceStyle
    }, false);
    scene.setDetailSide(state.detailSide, false);
    scene.setExtremities(state.extremities);
    scene.setClothState(state.cloth, { warmUp: true });
    scene.setModel(state.modelId, false);
    scene.setPose(state.pose);
    scene.setExtremities(state.extremities);
    scene.setSelectedJoint(null);
    scene.setIkMode(state.ikMode);
    scene.setCelConfig(state.cel);
    scene.setMatcapPreset(state.matcapPreset);
    scene.setRenderStyle(state.renderStyle);
    scene.setToonOutline(state.toonOutline);
    scene.setShowGrid(state.showGrid);
    scene.setShowCom(state.showCom);
    scene.setShowGroundContact(state.showGroundContact);
    scene.setShowGroundShadow(state.showGroundShadow);
    scene.setSobelInk(state.sobelInk);
    scene.setViewLocked(state.viewLocked);
    scene.setLighting(state.lighting);
    if (saved.camera) {
      scene.applyCameraSnapshot(saved.camera);
    } else {
      scene.resetCamera();
    }
  } else {
    scene.setShowGroundShadow(state.showGroundShadow);
    scene.setSobelInk(state.sobelInk);
    scene.setMatcapPreset(state.matcapPreset);
  }

  await syncCanvasMirrorFromHost();
  applyUiMode(state.uiMode, false);
  applyDrawerState(false, false);
  setActiveTab(state.activeTab, false, false);
  setPoseSub(state.poseSub, false);
  setRenderSub(state.renderSub, false);
  syncAllUI();

  if (pendingRestoreExt) {
    restoreSavedExternalOnBoot(pendingRestoreExt);
  }
}

async function restoreSavedExternalOnBoot({ item, renderStyle, camera, xform, joints }) {
  try {
    const readRes = await readModelFromLibrary(hostInvoke, item);
    if (!readRes.ok || !readRes.buffer || userPickedModelSinceBoot) return;
    const info = await scene.loadExternalModel(item.name, readRes.buffer, {
      sourceType: "saved",
      libId: item.id,
      sizeBytes: item.size,
      keepRawBuffer: false
    });
    if (userPickedModelSinceBoot) return;
    state.modelId = "external";
    state.selectedJointId = null;
    if (xform && typeof xform === "object") {
      scene.setExternalTransform(xform);
    }
    if (Array.isArray(joints)) {
      for (const j of joints) {
        if (!Array.isArray(j) || j.length < 4) continue;
        scene.setExternalBoneAxis(j[0], "rx", j[1]);
        scene.setExternalBoneAxis(j[0], "ry", j[2]);
        scene.setExternalBoneAxis(j[0], "rz", j[3]);
      }
    }
    if (["clay", "cel", "matcap", "wireframe"].includes(renderStyle) || (renderStyle === "original" && info.hasTextures)) {
      state.renderStyle = renderStyle;
    } else if (renderStyle === "toon") {
      state.renderStyle = "cel";
    } else {
      state.renderStyle = info.hasTextures ? "original" : "clay";
    }
    scene.setRenderStyle(state.renderStyle);
    state.selectedExtJointId = info.joints.length ? info.joints[0].id : null;
    if (camera) {
      scene.applyCameraSnapshot(camera);
    }
    syncAllUI();
    pushHostStatus();
  } catch (err) {
    logWarn("restoreSavedExternalOnBoot failed", err);
  }
}

// ---- Host Status & Dual Mode Switching ----

function pushHostStatus() {
  const modelDef = MODEL_MAP[state.modelId];
  const shortModel = state.modelId === "external" ? "外部" : (modelDef ? modelDef.short : "3D");
  const subText = state.uiMode === "reference"
    ? "参考"
    : `${Math.round(scene.focalMm || FOCAL_DEFAULT_MM)}mm · ${shortModel}`.slice(0, 22);
  hostInvoke("panel.setStatus", {
    id: PANEL_ID,
    text: "chi3d",
    subText,
    color: "#7299B8"
  });
}

let modeSwitchSeq = 0;
let modeSwitchFrozen = false;
let modeSwitchUnfreezeRaf = 0;
let modeSwitchSettleTimer = 0;
let modeSwitchStatusTimer = 0;
let drawerAnimTimer = 0;

function boostDrawerSlideElements() {
  const sheet = document.getElementById("inspectorSheet");
  const hudBottom = document.querySelector(".hud-bottom");
  if (sheet) sheet.classList.add("is-animating");
  if (hudBottom) hudBottom.classList.add("is-animating");
  clearTimeout(drawerAnimTimer);
  drawerAnimTimer = setTimeout(() => {
    drawerAnimTimer = 0;
    if (sheet) sheet.classList.remove("is-animating");
    if (hudBottom) hudBottom.classList.remove("is-animating");
  }, 390);
}

async function applyUiMode(mode, notifyHost = true) {
  state.uiMode = mode === "reference" ? "reference" : "workshop";
  const isRef = state.uiMode === "reference";
  const seq = ++modeSwitchSeq;

  if (modeSwitchUnfreezeRaf) {
    cancelAnimationFrame(modeSwitchUnfreezeRaf);
    modeSwitchUnfreezeRaf = 0;
  }
  clearTimeout(modeSwitchSettleTimer);
  modeSwitchSettleTimer = 0;
  clearTimeout(modeSwitchStatusTimer);
  modeSwitchStatusTimer = 0;

  // Read target inset & viewport geometry BEFORE mutating body classes (zero forced reflow)
  const targetInset = getInspectorInsetPx(true);
  const shouldFreeze = !!notifyHost && (!isWindowResizing || modeSwitchFrozen);
  if (shouldFreeze && !isWindowResizing) {
    const vpRect = viewportWrap.getBoundingClientRect();
    if (viewportSyncRaf) {
      cancelAnimationFrame(viewportSyncRaf);
      viewportSyncRaf = 0;
    }
    if (vpRect.width > 0 && vpRect.height > 0) {
      viewportWrap.style.setProperty("--resize-cw", `${Math.round(vpRect.width)}px`);
      viewportWrap.style.setProperty("--resize-ch", `${Math.round(vpRect.height)}px`);
    }
    isWindowResizing = true;
    modeSwitchFrozen = true;
    syncSceneResizeSuspension();
    document.body.classList.add("window-resizing");
  }

  const applyModeDomAndScene = () => {
    document.body.classList.toggle("ref-mode", isRef);
    if (isRef) {
      setOverlaysMenuOpen(false);
      if (hudHelpOpen) setHudHelpOpen(false);
      if (extModalOpen && !extModalBusy) setExtModalOpen(false);
      if (exportPreviewOpen) setExportPreviewOpen(false);
    }
    scene.setSelectedJoint(isRef ? null : state.selectedJointId);
    scene.setHideIkHandles(isRef);
    scene.setBottomInset(targetInset, false);
    renderJointHudBar();
    updateHudButtons();
  };

  // When shrinking into reference mode (or non-host restore / unfrozen), apply immediately.
  // When expanding into workshop mode while frozen, keep ref-mode active during panel.setBounds
  // so .inspector/.dock only lay out ONCE at the final larger window size.
  if (isRef || !notifyHost || !modeSwitchFrozen) {
    applyModeDomAndScene();
  }

  if (notifyHost) {
    const target = isRef ? state.refBounds : state.workshopBounds;
    markSelfBounds(target.width, target.height, 360);
    const finishModeUnfreeze = () => {
      if (!modeSwitchFrozen || seq !== modeSwitchSeq) return;
      if (!isRef) {
        applyModeDomAndScene();
      }
      modeSwitchFrozen = false;
      isWindowResizing = false;
      resizeCooldownUntil = performance.now() + 280;
      document.body.classList.remove("window-resizing");
      viewportWrap.style.removeProperty("--resize-cw");
      viewportWrap.style.removeProperty("--resize-ch");
      syncSceneResizeSuspension();
      syncViewportSize(true);
      requestAnimationFrame(() => {
        if (seq !== modeSwitchSeq) return;
        window.dispatchEvent(new CustomEvent("chi3d-resize-end"));
      });
      modeSwitchSettleTimer = setTimeout(() => {
        modeSwitchSettleTimer = 0;
        syncViewportSize(false);
      }, 110);
    };
    // Hard safety net so panel never remains visually frozen if host IPC stalls
    const safetyTimer = setTimeout(finishModeUnfreeze, 600);
    try {
      await hostInvoke("panel.setBounds", {
        id: PANEL_ID,
        width: target.width,
        height: target.height,
        collapsed: false,
        persist: true
      });
    } finally {
      clearTimeout(safetyTimer);
      if (modeSwitchFrozen && seq === modeSwitchSeq) {
        modeSwitchUnfreezeRaf = requestAnimationFrame(() => {
          modeSwitchUnfreezeRaf = 0;
          finishModeUnfreeze();
        });
      }
    }
    if (seq !== modeSwitchSeq) return;
    modeSwitchStatusTimer = setTimeout(() => {
      modeSwitchStatusTimer = 0;
      if (seq === modeSwitchSeq) pushHostStatus();
    }, 120);
    scheduleSaveState(280);
    return;
  }
  requestAnimationFrame(() => syncViewportSize());
}

function applyDrawerState(save = true, animate = true) {
  const canAnim = animate && document.body.classList.contains("motion-ready") && state.uiMode !== "reference";
  // Read cached inspector height BEFORE toggling body.drawer-collapsed (zero forced reflow)
  const targetInset = getInspectorInsetPx(true);
  if (canAnim) {
    boostDrawerSlideElements();
  }
  document.body.classList.toggle("drawer-collapsed", !!state.drawerCollapsed);
  const btn = document.getElementById("btnToggleDrawer");
  if (btn) {
    const label = state.drawerCollapsed ? "展开面板" : "收起面板";
    btn.dataset.help = label;
    btn.setAttribute("aria-label", label);
  }
  if (hudHelpOpen) renderHudHelpOverlay();
  scene.setBottomInset(targetInset, canAnim);
  updateExportViewfinder();
  if (canAnim) {
    setTimeout(updateExportViewfinder, 380);
  }
  // Defer persistence until after the 360ms slide finishes when animated
  if (save) scheduleSaveState(canAnim ? 420 : 320);
}

function setActiveTab(tabId, allowCollapseToggle = true, save = true) {
  if (allowCollapseToggle && state.activeTab === tabId && !state.drawerCollapsed) {
    state.drawerCollapsed = true;
    applyDrawerState(save, true);
    return;
  }
  const wasCollapsed = state.drawerCollapsed;
  state.activeTab = tabId;
  state.drawerCollapsed = false;
  applyDrawerState(false, wasCollapsed);

  document.body.classList.toggle("stamp-tab-active", tabId === "stamp");

  document.querySelectorAll("#dockTabs .dock-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".sheet-pane").forEach((p) => {
    p.classList.toggle("active", p.id === "pane-" + tabId);
  });
  if (tabId === "light") {
    if (state.renderSub === "light") scheduleLightSphereRender();
    syncRenderResetButton();
  } else if (tabId === "stamp") {
    refreshDocStatus();
    updateExportViewfinder();
  }
  if (save) scheduleSaveState();
}

function setRenderSub(subId, save = true) {
  const next = ["style", "light", "lens"].includes(subId) ? subId : "style";
  state.renderSub = next;
  document.querySelectorAll("#renderSubSeg .tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.renderSub === next);
  });
  document.querySelectorAll("#renderBody .render-sub-pane").forEach((p) => {
    p.classList.toggle("active", p.id === "renderSub-" + next);
  });
  if (next === "light") {
    scheduleLightSphereRender();
  }
  syncRenderResetButton();
  if (save) scheduleSaveState();
}

function setPoseSub(subId, save = true) {
  state.poseSub = subId;
  document.querySelectorAll("#poseSubSeg .tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.sub === subId);
  });
  if (state.modelId === "mannequin") {
    document.querySelectorAll("#poseMannequinSection .sub-pane").forEach((p) => {
      p.classList.toggle("active", p.id === "poseSub-" + subId);
    });
  }
  if (subId === "joints" && state.modelId === "mannequin") {
    if (!state.selectedJointId) {
      state.selectedJointId = "chest";
      scene.setSelectedJoint("chest");
      renderJointHudBar();
      renderBodyMapSelection();
    }
    renderJointSliders();
  }
  if (subId === "extremities") {
    renderExtremityControls();
  }
  if (save) scheduleSaveState();
}

// ---- Viewport HUD Rendering, Display Aids Popover & "?" Guide ----

function clearHelpHighlights() {
  clearTimeout(helpHighlightTimer);
  document.querySelectorAll(".is-help-highlight").forEach((el) => {
    el.classList.remove("is-help-highlight");
  });
}

function setOverlaysMenuOpen(open) {
  overlaysMenuOpen = !!open;
  if (overlaysMenuOpen && hudHelpOpen) setHudHelpOpen(false);
  const pop = document.getElementById("hudOverlaysPopover");
  const btn = document.getElementById("btnOverlaysMenu");
  if (pop) pop.classList.toggle("open", overlaysMenuOpen);
  if (btn) {
    btn.classList.toggle("active", overlaysMenuOpen);
    btn.setAttribute("aria-expanded", overlaysMenuOpen ? "true" : "false");
  }
}

function setHudHelpOpen(open) {
  hudHelpOpen = !!open;
  if (hudHelpOpen && overlaysMenuOpen) setOverlaysMenuOpen(false);
  clearHelpHighlights();
  const overlay = document.getElementById("hudHelpOverlay");
  const btn = document.getElementById("btnHudHelp");
  if (hudHelpOpen) renderHudHelpOverlay();
  if (overlay) {
    overlay.classList.toggle("open", hudHelpOpen);
    overlay.setAttribute("aria-hidden", hudHelpOpen ? "false" : "true");
  }
  if (btn) {
    btn.classList.toggle("active", hudHelpOpen);
    btn.setAttribute("aria-pressed", hudHelpOpen ? "true" : "false");
  }
}

function isVisibleEl(el) {
  if (!el) return false;
  if (el.getClientRects().length === 0) return false;
  let cur = el;
  while (cur && cur.nodeType === 1) {
    const st = getComputedStyle(cur);
    if (st.display === "none" || st.visibility === "hidden") return false;
    cur = cur.parentElement;
  }
  return true;
}

function clonePrimaryIconSvg(btn) {
  if (!btn) return null;
  const svgs = Array.from(btn.querySelectorAll("svg.ic"));
  const visible = svgs.find((s) => getComputedStyle(s).display !== "none") || svgs[0];
  return visible ? visible.cloneNode(true) : null;
}

function renderHudHelpOverlay() {
  const list = document.getElementById("hudHelpList");
  const foot = document.getElementById("hudHelpFoot");
  if (!list) return;
  list.innerHTML = "";

  const isRef = state.uiMode === "reference";
  const sections = [];

  const tlBtns = Array.from(document.querySelectorAll("#styleSeg .seg-btn")).filter(isVisibleEl);
  if (tlBtns.length) {
    sections.push({
      title: "左上 · 着色",
      items: tlBtns.map((b) => ({ label: b.dataset.help || b.getAttribute("aria-label") || "", target: b }))
    });
  }

  const trBtns = Array.from(document.querySelectorAll("#hudUtilGroup .hud-item"))
    .filter((b) => b.id !== "btnHudHelp" && isVisibleEl(b));
  if (trBtns.length) {
    sections.push({
      title: "右上 · 视口",
      items: trBtns.map((b) => ({ label: b.dataset.help || b.getAttribute("aria-label") || "", target: b }))
    });
  }

  const camSeg = document.getElementById("cameraAngles");
  if (!isRef && isVisibleEl(camSeg)) {
    const sampleBtn = camSeg.querySelector('.seg-btn[data-view="threeQuarter"]') || camSeg.querySelector(".seg-btn");
    sections.push({
      title: "左下 · 视角",
      items: [{ label: "正/3⁄4/侧/背/顶/仰", target: camSeg, iconFrom: sampleBtn }]
    });
  }

  const brBtns = [
    ...Array.from(document.querySelectorAll("#hudContextGroup .hud-item")).filter(isVisibleEl),
    ...Array.from(document.querySelectorAll("#hudViewGroup .hud-item")).filter(isVisibleEl)
  ];
  if (brBtns.length) {
    sections.push({
      title: "右下 · 操控",
      items: brBtns.map((b) => ({ label: b.dataset.help || b.getAttribute("aria-label") || "", target: b }))
    });
  }

  for (const sec of sections) {
    const secEl = document.createElement("div");
    secEl.className = "hud-help-sec";

    const titleEl = document.createElement("div");
    titleEl.className = "hud-help-sec-title";
    titleEl.textContent = sec.title;
    secEl.appendChild(titleEl);

    const itemsWrap = document.createElement("div");
    itemsWrap.className = "hud-help-items";

    for (const item of sec.items) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "hud-help-chip";
      const icon = clonePrimaryIconSvg(item.iconFrom || item.target);
      if (icon) chip.appendChild(icon);
      const span = document.createElement("span");
      span.textContent = item.label;
      chip.appendChild(span);

      const highlightTarget = () => {
        clearHelpHighlights();
        if (item.target) item.target.classList.add("is-help-highlight");
      };
      chip.addEventListener("pointerenter", highlightTarget);
      chip.addEventListener("pointerleave", clearHelpHighlights);
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        highlightTarget();
        helpHighlightTimer = setTimeout(clearHelpHighlights, 950);
      });
      itemsWrap.appendChild(chip);
    }

    secEl.appendChild(itemsWrap);
    list.appendChild(secEl);
  }

  if (foot) {
    if (isRef) {
      foot.textContent = "单指旋转 · 双指缩放平移 · 点空白处关闭";
    } else if (state.modelId === "mannequin") {
      foot.textContent = "单指旋转 · 双指缩放平移 · 点选关节直拖";
    } else if (state.modelId === "cloth") {
      foot.textContent = "单指旋转 · 双指缩放平移 · 辅助内可开关褶皱沟线";
    } else {
      foot.textContent = "单指旋转 · 双指缩放平移 · 顶部「显示辅助」控网格";
    }
  }
}

function updateHudButtons() {
  const btnLock = document.getElementById("btnLockView");
  if (btnLock) {
    btnLock.classList.toggle("warn", state.viewLocked);
    btnLock.setAttribute("aria-pressed", state.viewLocked ? "true" : "false");
    const lockHelp = state.viewLocked ? "解锁视角" : "锁定视角";
    btnLock.dataset.help = lockHelp;
    btnLock.title = lockHelp;
    btnLock.setAttribute("aria-label", lockHelp);
  }

  const isCloth = state.modelId === "cloth";
  const isMannequin = state.modelId === "mannequin";

  // Display Aids Popover switches & rows
  const swGrid = document.getElementById("ovSwGrid");
  if (swGrid) swGrid.classList.toggle("on", !!state.showGrid);

  const rowCom = document.getElementById("ovRowCom");
  const swCom = document.getElementById("ovSwCom");
  if (rowCom) rowCom.style.display = isCloth ? "none" : "flex";
  if (swCom) swCom.classList.toggle("on", !!state.showCom);

  const rowContact = document.getElementById("ovRowContact");
  const swContact = document.getElementById("ovSwContact");
  if (rowContact) rowContact.style.display = isCloth ? "none" : "flex";
  if (swContact) swContact.classList.toggle("on", !!state.showGroundContact);

  const swGroundShadow = document.getElementById("ovSwGroundShadow");
  if (swGroundShadow) swGroundShadow.classList.toggle("on", !!state.showGroundShadow);

  const swMirrorSync = document.getElementById("ovSwMirrorSync");
  if (swMirrorSync) swMirrorSync.classList.toggle("on", !!state.autoMirrorSync);

  const swAutoGuide = document.getElementById("swAutoGuideSync");
  if (swAutoGuide) swAutoGuide.classList.toggle("on", !!state.autoGuideSync);

  const rowCrease = document.getElementById("ovRowClothCrease");
  const swCrease = document.getElementById("ovSwClothCrease");
  if (rowCrease) rowCrease.style.display = isCloth ? "flex" : "none";
  if (swCrease) swCrease.classList.toggle("on", !!state.cloth.showCrease);

  const btnOverlays = document.getElementById("btnOverlaysMenu");
  if (btnOverlays) {
    const hasActiveAid = isCloth
      ? !!state.cloth.showCrease
      : (!!state.showCom || !!state.showGroundContact);
    btnOverlays.classList.toggle("has-dot", hasActiveAid);
    btnOverlays.classList.toggle("soft-active", !overlaysMenuOpen && hasActiveAid);
  }
  updateCamUndoButton();

  // Contextual bottom-right pure-icon capsule (Mannequin: IK + LookAtCam; Cloth: Freeze)
  const ctxGroup = document.getElementById("hudContextGroup");
  if (ctxGroup) {
    ctxGroup.style.display = (isMannequin || isCloth) ? "inline-flex" : "none";
  }

  const btnIk = document.getElementById("btnToggleIk");
  if (btnIk) {
    btnIk.style.display = isMannequin ? "" : "none";
    btnIk.classList.toggle("active", !!state.ikMode);
    btnIk.setAttribute("aria-pressed", state.ikMode ? "true" : "false");
    const ikHelp = state.ikMode ? "关闭 IK" : "IK 拉拽";
    btnIk.dataset.help = ikHelp;
    btnIk.title = ikHelp;
  }

  const btnLookCam = document.getElementById("btnLookAtCam");
  if (btnLookCam) {
    btnLookCam.style.display = isMannequin ? "" : "none";
  }

  const btnClothFreeze = document.getElementById("btnToggleClothFreeze");
  if (btnClothFreeze) {
    btnClothFreeze.style.display = isCloth ? "" : "none";
    btnClothFreeze.classList.toggle("active", !!state.cloth.frozen);
    btnClothFreeze.setAttribute("aria-pressed", state.cloth.frozen ? "true" : "false");
    const freezeHelp = state.cloth.frozen ? "继续模拟" : "冻结布料";
    btnClothFreeze.dataset.help = freezeHelp;
    btnClothFreeze.title = freezeHelp;
    btnClothFreeze.setAttribute("aria-label", freezeHelp);
  }

  const btnRef = document.getElementById("btnToggleRefMode");
  if (btnRef) {
    const refHelp = state.uiMode === "reference" ? "展开工坊" : "参考小窗";
    btnRef.dataset.help = refHelp;
    btnRef.title = refHelp;
    btnRef.setAttribute("aria-label", refHelp);
  }

  const btnDrawer = document.getElementById("btnToggleDrawer");
  if (btnDrawer) {
    const drawerHelp = state.drawerCollapsed ? "展开面板" : "收起面板";
    btnDrawer.dataset.help = drawerHelp;
    btnDrawer.title = drawerHelp;
    btnDrawer.setAttribute("aria-label", drawerHelp);
  }

  const extInfo = scene.getExternalInfo();
  const showOrig = state.modelId === "external" && extInfo && extInfo.hasTextures;
  const origBtn = document.getElementById("btnOriginalMat");
  if (origBtn) origBtn.style.display = showOrig ? "" : "none";
  document.querySelectorAll("#styleSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.style === state.renderStyle);
  });

  syncRenderStylePane();
  syncRenderResetButton();

  if (hudHelpOpen) renderHudHelpOverlay();
}

function renderJointHudBar() {
  const bar = document.getElementById("hudJointBar");
  const show = state.uiMode === "workshop" && state.modelId === "mannequin" && !!state.selectedJointId;
  bar.style.display = show ? "inline-flex" : "none";
  if (!show) return;
  const def = JOINT_MAP[state.selectedJointId];
  document.getElementById("hudJointName").textContent = def ? def.label.split(" / ")[0] : state.selectedJointId;
}

// ---- Pane 1: POSE (24 Presets + Body Map + Sliders + Saved) ----

function renderPoseTabVisibility() {
  const isMannequin = state.modelId === "mannequin";
  const isDetailModel = state.modelId === "hand" || state.modelId === "foot";
  const isClothModel = state.modelId === "cloth";
  const extJoints = state.modelId === "external" ? scene.getExternalJoints() : [];
  const showNonMannequinHint = !isMannequin && !isDetailModel && !isClothModel && extJoints.length === 0;
  const showPoseBar = isMannequin || isDetailModel || isClothModel;

  const sheetBar = document.getElementById("poseSheetBar");
  if (sheetBar) sheetBar.style.display = showPoseBar ? "flex" : "none";

  document.getElementById("poseNonMannequinHint").style.display = showNonMannequinHint ? "flex" : "none";
  document.getElementById("poseMannequinSection").style.display = showPoseBar ? "flex" : "none";

  const poseSubSeg = document.getElementById("poseSubSeg");
  const poseActions = document.getElementById("poseMannequinActions");
  const detailHead = document.getElementById("detailPoseHead");
  const clothHead = document.getElementById("clothPoseHead");

  if (isDetailModel) {
    poseSubSeg.style.display = "none";
    poseActions.style.display = "none";
    detailHead.style.display = "flex";
    if (clothHead) clothHead.style.display = "none";
    document.getElementById("detailPoseTitle").textContent =
      state.modelId === "hand"
        ? `解剖手模 · ${HAND_PRESETS.length} 组手势`
        : `解剖足模 · ${FOOT_PRESETS.length} 组脚型`;
    document.querySelectorAll("#poseMannequinSection .sub-pane").forEach((p) => {
      p.classList.toggle("active", p.id === "poseSub-extremities");
    });
  } else if (isClothModel) {
    poseSubSeg.style.display = "none";
    poseActions.style.display = "none";
    detailHead.style.display = "none";
    if (clothHead) clothHead.style.display = "flex";
    document.querySelectorAll("#poseMannequinSection .sub-pane").forEach((p) => {
      p.classList.toggle("active", p.id === "poseSub-cloth");
    });
  } else if (isMannequin) {
    detailHead.style.display = "none";
    if (clothHead) clothHead.style.display = "none";
    poseSubSeg.style.display = "";
    poseActions.style.display = "";
    document.querySelectorAll("#poseMannequinSection .sub-pane").forEach((p) => {
      p.classList.toggle("active", p.id === "poseSub-" + state.poseSub);
    });
  }

  renderExtremityControls();
  renderClothControls();
  renderExternalPoseControls();
}

function renderPoseScopeSeg() {
  document.querySelectorAll("#poseScopeSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.scope === state.poseScope);
  });
}

let poseCatStripBound = false;

function syncPoseCatFade() {
  const wrap = document.getElementById("poseCatStrip");
  if (!wrap) return;
  const maxScroll = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  wrap.classList.toggle("can-scroll-left", maxScroll > 2 && wrap.scrollLeft > 2);
  wrap.classList.toggle("can-scroll-right", maxScroll > 2 && wrap.scrollLeft < maxScroll - 2);
}

function ensureCatBtnVisible(wrap, btn, smooth = false) {
  if (!wrap || !btn) return;
  const pad = 18;
  const left = btn.offsetLeft;
  const right = left + btn.offsetWidth;
  let target = wrap.scrollLeft;
  if (left - pad < target) {
    target = Math.max(0, left - pad);
  } else if (right + pad > target + wrap.clientWidth) {
    target = Math.min(wrap.scrollWidth - wrap.clientWidth, right + pad - wrap.clientWidth);
  }
  if (Math.abs(target - wrap.scrollLeft) > 1) {
    if (smooth && typeof wrap.scrollTo === "function") {
      wrap.scrollTo({ left: target, behavior: "smooth" });
    } else {
      wrap.scrollLeft = target;
    }
  }
}

function bindPoseCatStripInteractions(wrap) {
  if (!wrap || poseCatStripBound) return;
  poseCatStripBound = true;
  wrap.addEventListener("scroll", syncPoseCatFade, { passive: true });
  wrap.addEventListener(
    "wheel",
    (e) => {
      if (wrap.scrollWidth <= wrap.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        wrap.scrollLeft += e.deltaY;
        syncPoseCatFade();
      }
    },
    { passive: false }
  );
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(syncPoseCatFade).observe(wrap);
  }
}

function renderPoseCategories(smoothScroll = false) {
  const wrap = document.getElementById("poseCatStrip");
  if (!wrap) return;
  bindPoseCatStripInteractions(wrap);

  let btns = wrap.querySelectorAll(":scope > button.tab-btn");
  if (btns.length !== POSE_CATEGORIES.length) {
    btns.forEach((b) => b.remove());
    for (const c of POSE_CATEGORIES) {
      const count = c.id === "all"
        ? POSE_PRESETS.length
        : POSE_PRESETS.filter((p) => p.cat === c.id).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn" + (state.poseCat === c.id ? " active" : "");
      btn.dataset.cat = c.id;
      btn.textContent = c.id === "all" ? `${c.name} ${count}` : c.name;
      btn.addEventListener("click", () => {
        state.poseCat = c.id;
        renderPoseCategories(true);
        renderPosePresets();
        scheduleSaveState();
      });
      wrap.appendChild(btn);
    }
    btns = wrap.querySelectorAll(":scope > button.tab-btn");
  } else {
    btns.forEach((b) => {
      b.classList.toggle("active", b.dataset.cat === state.poseCat);
    });
  }

  const activeBtn = wrap.querySelector(":scope > button.tab-btn.active");
  if (activeBtn) ensureCatBtnVisible(wrap, activeBtn, smoothScroll);
  requestAnimationFrame(syncPoseCatFade);
  renderPoseScopeSeg();
}

let renderedPoseCat = null;
let renderedMorphPoseId = null;

function syncPosePresetActive() {
  document.querySelectorAll("#posePresetGrid .tile").forEach((b) => {
    b.classList.toggle("active", b.dataset.poseId === state.activePoseId);
  });
}

function formatMorphValue(ctrl, v) {
  const n = Math.round(v);
  if (ctrl.min < 0 && ctrl.max > 0) {
    if (n > 0) return `+${n}`;
    return String(n);
  }
  return `${n}%`;
}

function updatePoseMorphResetBtn() {
  const btn = document.getElementById("btnResetPoseMorph");
  if (!btn) return;
  btn.disabled = arePoseControlsAtDefault(state.activePoseId, state.poseControls);
}

let morphPadTimer = 0;

function syncMorphGridPadding(hasTray, hasCtrls, controlCount, collapsed, defer = false) {
  const subPresets = document.getElementById("poseSub-presets");
  if (!subPresets) return;
  clearTimeout(morphPadTimer);
  const apply = () => {
    morphPadTimer = 0;
    const isExpanded = hasTray && hasCtrls && !collapsed;
    const isTall = isExpanded && controlCount > 2;
    subPresets.classList.toggle("morph-bar", hasTray && (!hasCtrls || collapsed));
    subPresets.classList.toggle("morph-open", isExpanded && !isTall);
    subPresets.classList.toggle("morph-open-tall", isTall);
  };
  if (defer) {
    morphPadTimer = setTimeout(apply, 250);
  } else {
    apply();
  }
}

function applyActivePoseControls() {
  const preset = POSE_PRESETS.find((p) => p.id === state.activePoseId);
  if (!preset) return;
  let nextPose = evaluatePoseWithControls(preset.pose, preset.id, state.poseControls);
  if (state.poseMirrored) {
    nextPose = mirrorPose(nextPose);
  }
  state.pose = nextPose;
  scene.setPose(state.pose);
  if (state.poseSub === "joints") {
    renderJointSliders();
  }
  updatePoseMorphResetBtn();
}

function renderPoseMorphControls() {
  const tray = document.getElementById("poseMorphTray");
  const titleEl = document.getElementById("poseMorphTitle");
  const countEl = document.getElementById("poseMorphCount");
  const grid = document.getElementById("poseMorphGrid");
  const camBtn = document.getElementById("btnApplyPoseCam");
  const resetBtn = document.getElementById("btnResetPoseMorph");
  if (!tray || !grid) return;

  const controls = getPoseControls(state.activePoseId);
  const hasCtrls = Array.isArray(controls) && controls.length > 0;
  const recCam = getPoseRecommendedCamera(state.activePoseId);

  if (!hasCtrls && !recCam) {
    tray.style.display = "none";
    renderedMorphPoseId = null;
    syncMorphGridPadding(false, false, 0, false, false);
    return;
  }

  const preset = POSE_PRESETS.find((p) => p.id === state.activePoseId);
  const isCollapsed = hasCtrls ? !!state.morphTrayCollapsed : false;
  tray.style.display = "flex";
  tray.classList.toggle("cam-only", !hasCtrls);
  tray.classList.toggle("collapsed", isCollapsed);
  syncMorphGridPadding(true, hasCtrls, hasCtrls ? controls.length : 0, isCollapsed, false);
  if (titleEl) {
    const mirrorTag = state.poseMirrored ? " · 镜像" : "";
    const nextTitle = preset
      ? `${hasCtrls ? "微调" : "构图"} · ${preset.name}${mirrorTag}`
      : "动作微调";
    if (titleEl.textContent !== nextTitle) titleEl.textContent = nextTitle;
  }
  if (camBtn) {
    camBtn.style.display = recCam ? "" : "none";
    if (recCam) camBtn.title = `套用推荐构图：${recCam.hint || "最佳视角"}`;
  }
  if (resetBtn) {
    resetBtn.style.display = hasCtrls ? "" : "none";
  }

  if (!hasCtrls) {
    renderedMorphPoseId = null;
    if (grid.childElementCount > 0) grid.innerHTML = "";
    return;
  }

  const countStr = String(controls.length);
  if (countEl && countEl.textContent !== countStr) countEl.textContent = countStr;
  grid.classList.toggle("cols-1", controls.length === 1);

  state.poseControls = normalizePoseControlValues(state.activePoseId, state.poseControls);

  if (renderedMorphPoseId === state.activePoseId && grid.children.length === controls.length) {
    // Fast in-place value sync (preserves pointer capture & zero DOM churn)
    for (const ctrl of controls) {
      const inp = grid.querySelector(`input[data-ctrl-id="${ctrl.id}"]`);
      const out = grid.querySelector(`span[data-ctrl-val="${ctrl.id}"]`);
      const val = state.poseControls[ctrl.id];
      if (inp && document.activeElement !== inp) inp.value = String(val);
      if (out) out.textContent = formatMorphValue(ctrl, val);
    }
    updatePoseMorphResetBtn();
    return;
  }

  renderedMorphPoseId = state.activePoseId;
  grid.innerHTML = "";

  for (const ctrl of controls) {
    const defVal = ctrl.default ?? 0;
    const curVal = state.poseControls[ctrl.id];
    const row = document.createElement("div");
    row.className = "param-row";
    if (ctrl.minLabel || ctrl.maxLabel) {
      row.title = `${ctrl.label}：${ctrl.minLabel || ctrl.min} ⇄ ${ctrl.maxLabel || ctrl.max}`;
    }

    const meta = document.createElement("div");
    meta.className = "param-meta";

    const lb = document.createElement("span");
    lb.textContent = ctrl.label;

    const valSpan = document.createElement("span");
    valSpan.className = "num resettable";
    valSpan.dataset.ctrlVal = ctrl.id;
    valSpan.title = "点击恢复默认";
    valSpan.textContent = formatMorphValue(ctrl, curVal);

    meta.appendChild(lb);
    meta.appendChild(valSpan);

    const rWrap = document.createElement("div");
    rWrap.className = "range-wrap";

    if (defVal > ctrl.min && defVal < ctrl.max) {
      const tick = document.createElement("span");
      tick.className = "range-zero-tick";
      tick.style.left = `${((defVal - ctrl.min) / (ctrl.max - ctrl.min)) * 100}%`;
      rWrap.appendChild(tick);
    }

    const slider = document.createElement("input");
    slider.type = "range";
    slider.dataset.ctrlId = ctrl.id;
    slider.min = String(ctrl.min);
    slider.max = String(ctrl.max);
    slider.step = String(ctrl.step ?? 1);
    slider.value = String(curVal);

    let started = false;
    slider.addEventListener("pointerdown", () => {
      started = false;
    });
    slider.addEventListener("input", () => {
      if (!started) {
        started = true;
        pushPoseUndo();
      }
      const v = Number(slider.value);
      state.poseControls[ctrl.id] = v;
      valSpan.textContent = formatMorphValue(ctrl, v);
      applyActivePoseControls();
    });
    slider.addEventListener("change", () => {
      scheduleSaveState();
    });

    const resetOne = () => {
      if (Math.abs(Number(slider.value) - defVal) < 1e-4) return;
      pushPoseUndo();
      state.poseControls[ctrl.id] = defVal;
      slider.value = String(defVal);
      valSpan.textContent = formatMorphValue(ctrl, defVal);
      applyActivePoseControls();
      scheduleSaveState();
    };
    slider.addEventListener("dblclick", resetOne);
    valSpan.addEventListener("click", resetOne);

    rWrap.appendChild(slider);
    row.appendChild(meta);
    row.appendChild(rWrap);
    grid.appendChild(row);
  }

  updatePoseMorphResetBtn();
}

const POSE_PRESET_MAP = new Map(POSE_PRESETS.map((p) => [p.id, p]));
let poseGridClickBound = false;
let poseRenderToken = 0;
let poseRenderRaf = 0;

function createPosePresetTile(p) {
  const btn = document.createElement("button");
  const withMorph = hasPoseControls(p.id);
  const isFav = state.favoritePoseIds.includes(p.id);
  btn.className = "tile tile--pose"
    + (withMorph ? " has-morph" : "")
    + (state.activePoseId === p.id ? " active" : "");
  btn.dataset.poseId = p.id;
  const iconWrap = document.createElement("span");
  iconWrap.className = "pose-ico-wrap";
  iconWrap.innerHTML = buildPoseIconSvg(p.pose, p.id);
  const labelEl = document.createElement("span");
  labelEl.className = "pose-label";
  labelEl.textContent = p.name;
  btn.appendChild(iconWrap);
  btn.appendChild(labelEl);
  if (isFav) {
    const star = document.createElement("span");
    star.className = "pose-fav-dot";
    star.textContent = "★";
    btn.appendChild(star);
  }
  btn.title = withMorph
    ? `${p.name}（含 ${getPoseControls(p.id).length} 项联动微调 · 右键/长按星标）`
    : `${p.name}（右键/长按星标收藏）`;
  return btn;
}

function togglePoseFavorite(poseId) {
  if (!poseId) return;
  const idx = state.favoritePoseIds.indexOf(poseId);
  if (idx >= 0) {
    state.favoritePoseIds.splice(idx, 1);
    showToast("已取消动作星标", 900);
  } else {
    state.favoritePoseIds.push(poseId);
    showToast("已星标收藏该动作", 900);
  }
  saveFavoritePoseIds(hostInvoke, state.favoritePoseIds);
  renderedPoseCat = null;
  renderPosePresets();
}

function setPoseBlendActive(open) {
  const next = Boolean(open);
  const bar = document.getElementById("poseBlendBar");
  const btn = document.getElementById("btnTogglePoseBlend");
  const sl = document.getElementById("slPoseBlend");
  const valEl = document.getElementById("valPoseBlend");
  const lbl = document.getElementById("poseBlendLabel");
  const commitBtn = document.getElementById("btnCommitPoseBlend");

  if (!next) {
    if (poseBlendState.active && poseBlendState.poseA && poseBlendState.t > 0) {
      // Cancel without committing: restore Pose A
      state.pose = normalizePose(poseBlendState.poseA);
      if (poseBlendState.extA) state.extremities = normalizeExtremities(poseBlendState.extA);
      scene.setPose(state.pose);
      scene.setExtremities(state.extremities);
    }
    poseBlendState = { active: false, poseA: null, extA: null, poseB: null, extB: null, targetName: "", t: 0 };
    if (bar) bar.style.display = "none";
    if (btn) btn.classList.remove("active");
    return;
  }

  poseBlendState = {
    active: true,
    poseA: normalizePose(state.pose),
    extA: normalizeExtremities(state.extremities),
    poseB: null,
    extB: null,
    targetName: "",
    t: 0
  };
  if (bar) bar.style.display = "flex";
  if (btn) btn.classList.add("active");
  if (lbl) lbl.textContent = "混合目标：点击下方任意动作设为 B";
  if (valEl) valEl.textContent = "0%";
  if (sl) {
    sl.value = "0";
    sl.disabled = true;
  }
  if (commitBtn) commitBtn.disabled = true;
}

function handlePosePresetClick(p) {
  if (poseBlendState.active) {
    poseBlendState.poseB = normalizePose(p.pose);
    poseBlendState.extB = normalizeExtremities(getPoseDefaultExtremities(p.id));
    poseBlendState.targetName = p.name;
    poseBlendState.t = 0.5;
    const lbl = document.getElementById("poseBlendLabel");
    const sl = document.getElementById("slPoseBlend");
    const valEl = document.getElementById("valPoseBlend");
    const commitBtn = document.getElementById("btnCommitPoseBlend");
    if (lbl) lbl.textContent = `A → ${p.name}`;
    if (sl) {
      sl.disabled = false;
      sl.value = "50";
    }
    if (valEl) valEl.textContent = "50%";
    if (commitBtn) commitBtn.disabled = false;
    state.pose = blendPoses(poseBlendState.poseA, poseBlendState.poseB, 0.5);
    scene.setPose(state.pose);
    showToast(`已设混合目标 B：${p.name}，拖动滑杆过渡`, 1400);
    return;
  }

  pushPoseUndo();
  const scope = state.poseScope || "full";
  const targetExt = getPoseDefaultExtremities(p.id);
  if (scope === "upper" || scope === "lower") {
    state.activePoseId = "custom";
    state.poseMirrored = false;
    state.pose = mergePoseByScope(state.pose, p.pose, scope);
    if (scope === "upper") {
      state.extremities = normalizeExtremities({
        ...state.extremities,
        lHand: targetExt.lHand,
        rHand: targetExt.rHand
      });
    } else {
      state.extremities = normalizeExtremities({
        ...state.extremities,
        lFoot: targetExt.lFoot,
        rFoot: targetExt.rFoot
      });
    }
    showToast(`已混搭${scope === "upper" ? "上半身" : "下半身"}：${p.name}`, 1200);
  } else {
    state.activePoseId = p.id;
    state.poseMirrored = false;
    state.poseControls = getDefaultPoseControlValues(p.id);
    state.pose = normalizePose(p.pose);
    state.extremities = normalizeExtremities(targetExt);
  }
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  syncPosePresetActive();
  renderPoseMorphControls();
  renderExtremityControls();
  renderCustomPoses();
  renderJointSliders();
  scheduleSaveState();
}

function renderPosePresets() {
  const wrap = document.getElementById("posePresetGrid");
  if (!wrap) return;
  if (!poseGridClickBound) {
    poseGridClickBound = true;
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".tile--pose");
      if (!btn || !wrap.contains(btn)) return;
      const p = POSE_PRESET_MAP.get(btn.dataset.poseId);
      if (p) handlePosePresetClick(p);
    });
    wrap.addEventListener("contextmenu", (e) => {
      const btn = e.target.closest(".tile--pose");
      if (!btn || !wrap.contains(btn)) return;
      e.preventDefault();
      togglePoseFavorite(btn.dataset.poseId);
    });
  }

  const filterKey = `${state.poseCat}|${state.poseSearchQuery}|${state.poseFavOnly ? 1 : 0}`;
  if (renderedPoseCat === filterKey && wrap.children.length > 0) {
    syncPosePresetActive();
    renderPoseMorphControls();
    return;
  }

  renderedPoseCat = filterKey;
  if (poseRenderRaf) {
    cancelAnimationFrame(poseRenderRaf);
    poseRenderRaf = 0;
  }
  const token = ++poseRenderToken;
  let list = searchPosePresets(state.poseSearchQuery, state.poseCat);
  if (state.poseFavOnly) {
    const favSet = new Set(state.favoritePoseIds);
    list = list.filter((p) => favSet.has(p.id));
  }

  wrap.dataset.renderKey = `${filterKey}:${list.length}`;
  wrap.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "micro-hint";
    empty.style.gridColumn = "1 / -1";
    empty.style.padding = "18px 8px";
    empty.style.textAlign = "center";
    empty.textContent = state.poseFavOnly
      ? "暂无星标动作（右键或长按动作卡片可加星标）"
      : "未匹配到相关动作，换个关键词试试";
    wrap.appendChild(empty);
    renderPoseMorphControls();
    return;
  }

  const FIRST_BATCH = 18;
  const CHUNK_SIZE = 24;
  const firstEnd = Math.min(list.length, FIRST_BATCH);
  const firstFrag = document.createDocumentFragment();
  for (let i = 0; i < firstEnd; i++) {
    firstFrag.appendChild(createPosePresetTile(list[i]));
  }
  wrap.appendChild(firstFrag);

  if (firstEnd < list.length) {
    let cursor = firstEnd;
    const pumpChunk = () => {
      poseRenderRaf = 0;
      if (token !== poseRenderToken) return;
      const end = Math.min(list.length, cursor + CHUNK_SIZE);
      const frag = document.createDocumentFragment();
      for (; cursor < end; cursor++) {
        frag.appendChild(createPosePresetTile(list[cursor]));
      }
      wrap.appendChild(frag);
      if (cursor < list.length) {
        poseRenderRaf = requestAnimationFrame(pumpChunk);
      }
    };
    poseRenderRaf = requestAnimationFrame(pumpChunk);
  }

  renderPoseMorphControls();
}

function renderExtremityControls() {
  const isDetailModel = state.modelId === "hand" || state.modelId === "foot";
  const part = isDetailModel ? state.modelId : state.extPart;
  const isHand = part === "hand";

  const ctrlRow = document.getElementById("extCtrlRow");
  if (ctrlRow) ctrlRow.style.display = isDetailModel ? "none" : "flex";

  document.querySelectorAll("#extPartSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.part === state.extPart);
  });
  document.querySelectorAll("#extSideSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.side === state.extSide);
  });
  document.querySelectorAll("#detailPoseSideSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.side === state.detailSide);
    b.textContent = b.dataset.side === "l" ? (isHand ? "左手" : "左脚") : (isHand ? "右手" : "右脚");
  });

  const cats = isHand ? HAND_CATEGORIES : FOOT_CATEGORIES;
  const presets = isHand ? HAND_PRESETS : FOOT_PRESETS;
  const activeCat = isHand ? state.extHandCat : state.extFootCat;

  const catWrap = document.getElementById("extCatStrip");
  if (catWrap) {
    catWrap.innerHTML = "";
    const catFrag = document.createDocumentFragment();
    for (const c of cats) {
      const count = c.id === "all" ? presets.length : presets.filter((p) => p.cat === c.id).length;
      const btn = document.createElement("button");
      btn.className = "tab-btn" + (activeCat === c.id ? " active" : "");
      btn.textContent = c.id === "all" ? `${c.name} ${count}` : c.name;
      btn.addEventListener("click", () => {
        if (isHand) state.extHandCat = c.id;
        else state.extFootCat = c.id;
        const g = document.getElementById("extPresetGrid");
        if (g) g.scrollTop = 0;
        renderExtremityControls();
      });
      catFrag.appendChild(btn);
    }
    catWrap.appendChild(catFrag);
  }

  const gridWrap = document.getElementById("extPresetGrid");
  if (!gridWrap) return;

  const isHumanMannequin = state.modelId === "mannequin" && state.surfaceStyle === "human";
  const noticeEl = document.getElementById("extHumanNotice");
  const noticeTextEl = document.getElementById("extHumanNoticeText");
  const switchBtnEl = document.getElementById("btnExtSwitchToSmooth");
  if (noticeEl && noticeTextEl) {
    if (isHumanMannequin) {
      noticeEl.style.display = "flex";
      if (switchBtnEl) switchBtnEl.style.display = "";
      noticeTextEl.textContent = isHand
        ? "仿真人体暂不支持手指预设"
        : "仿真人体仅响应脚踝，不含脚趾";
    } else {
      noticeEl.style.display = "none";
    }
  }

  const muteGrid = isHumanMannequin && isHand;
  gridWrap.classList.toggle("is-muted", muteGrid);
  if (muteGrid) gridWrap.setAttribute("aria-disabled", "true");
  else gridWrap.removeAttribute("aria-disabled");

  gridWrap.innerHTML = "";

  const list = activeCat === "all" ? presets : presets.filter((p) => p.cat === activeCat);
  const sideMode = isDetailModel ? state.detailSide : state.extSide;
  const suffix = isHand ? "Hand" : "Foot";

  const gridFrag = document.createDocumentFragment();
  for (const p of list) {
    const isActive = sideMode === "both"
      ? (state.extremities["l" + suffix] === p.id && state.extremities["r" + suffix] === p.id)
      : state.extremities[sideMode + suffix] === p.id;

    const btn = document.createElement("button");
    btn.className = "tile" + (isActive ? " active" : "");
    btn.textContent = p.name;
    btn.disabled = muteGrid;
    btn.addEventListener("click", () => {
      if (muteGrid) return;
      if (!isDetailModel) pushPoseUndo();
      const targetSides = sideMode === "both" ? ["l", "r"] : [sideMode];
      for (const s of targetSides) {
        state.extremities[s + suffix] = p.id;
        if (!isHand && !isDetailModel) {
          const jointId = s + "Foot";
          if (state.pose[jointId]) {
            state.pose[jointId].rx = p.ankleRx || 0;
            state.pose[jointId].rz = s === "l" ? (p.ankleRz || 0) : -(p.ankleRz || 0);
          }
        }
      }
      if (!isHand && !isDetailModel) {
        state.activePoseId = "custom";
        state.poseMirrored = false;
        scene.setPose(state.pose);
        renderPosePresets();
      }
      scene.setExtremities(state.extremities);
      renderExtremityControls();
      renderJointSliders();
      scheduleSaveState();
    });
    gridFrag.appendChild(btn);
  }
  gridWrap.appendChild(gridFrag);
}

function renderBodyMapSelection() {
  document.querySelectorAll("#bodyMapSvg .bm-node").forEach((node) => {
    node.classList.toggle("active", node.dataset.joint === state.selectedJointId);
  });
}

function createZeroableRangeRow({ label, value, min, max, step, isLinear, isUnitless, onStart, onChange, onCommit, onReset }) {
  const row = document.createElement("div");
  row.className = "param-row";

  const meta = document.createElement("div");
  meta.className = "param-meta";

  const lb = document.createElement("span");
  lb.textContent = label;

  const valSpan = document.createElement("span");
  valSpan.className = "num resettable";
  valSpan.title = "点击归零";
  const fmt = (v) => {
    if (isLinear) return Number(v).toFixed(2);
    if (isUnitless) {
      const n = Math.round(v);
      return n > 0 ? `+${n}` : String(n);
    }
    return `${Math.round(v)}°`;
  };
  valSpan.textContent = fmt(value);

  meta.appendChild(lb);
  meta.appendChild(valSpan);

  const rWrap = document.createElement("div");
  rWrap.className = "range-wrap";

  if (min < 0 && max > 0) {
    const tick = document.createElement("span");
    tick.className = "range-zero-tick";
    tick.style.left = `${((-min) / (max - min)) * 100}%`;
    rWrap.appendChild(tick);
  }

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = String(min);
  slider.max = String(max);
  slider.step = String(step);
  slider.value = String(value);

  let started = false;
  slider.addEventListener("pointerdown", () => {
    started = false;
  });
  slider.addEventListener("input", () => {
    if (!started) {
      started = true;
      if (onStart) onStart();
    }
    const v = Number(slider.value);
    valSpan.textContent = fmt(v);
    if (onChange) onChange(v);
  });
  slider.addEventListener("change", () => {
    if (onCommit) onCommit();
  });

  const doReset = () => {
    if (Math.abs(Number(slider.value)) < 1e-4) return;
    if (onStart) onStart();
    slider.value = "0";
    valSpan.textContent = fmt(0);
    if (onReset) onReset();
    if (onCommit) onCommit();
  };
  slider.addEventListener("dblclick", doReset);
  valSpan.addEventListener("click", doReset);

  rWrap.appendChild(slider);
  row.appendChild(meta);
  row.appendChild(rWrap);
  return { row, slider, valSpan, fmt };
}

let activeSliderRefs = Object.create(null);

function renderJointSliders() {
  const container = document.getElementById("jointSliders");
  const labelEl = document.getElementById("selectedJointLabel");
  const resetBtn = document.getElementById("btnResetOneJoint");
  container.innerHTML = "";
  activeSliderRefs = Object.create(null);

  const def = state.selectedJointId ? JOINT_MAP[state.selectedJointId] : null;
  if (!def) {
    labelEl.textContent = "点击左侧部位或 3D 肢体";
    resetBtn.style.visibility = "hidden";
    const hint = document.createElement("div");
    hint.className = "micro-hint";
    hint.style.marginTop = "12px";
    hint.textContent = "点选任意关节后，可直接在 3D 画面拖拽旋转，或在此精调各轴角度。";
    container.appendChild(hint);
    return;
  }

  labelEl.textContent = def.label;
  resetBtn.style.visibility = "visible";
  const curVals = state.pose[def.id] || {};

  for (const ax of def.axes) {
    const isLinear = ax.key === "ty";
    const isUnitless = ax.key === "shrug";
    const built = createZeroableRangeRow({
      label: ax.label,
      value: Number(curVals[ax.key]) || 0,
      min: ax.min,
      max: ax.max,
      step: ax.step,
      isLinear,
      isUnitless,
      onStart: () => pushPoseUndo(),
      onChange: (v) => {
        const wasPreset = state.activePoseId !== "custom";
        state.activePoseId = "custom";
        state.poseMirrored = false;
        state.pose[def.id][ax.key] = v;
        scene.setJointAxis(def.id, ax.key, v);
        if (wasPreset) {
          document.querySelectorAll("#posePresetGrid .tile.active").forEach((b) => b.classList.remove("active"));
          renderPoseMorphControls();
        }
      },
      onReset: () => {
        state.activePoseId = "custom";
        state.poseMirrored = false;
        state.pose[def.id][ax.key] = 0;
        scene.setJointAxis(def.id, ax.key, 0);
        document.querySelectorAll("#posePresetGrid .tile.active").forEach((b) => b.classList.remove("active"));
        renderPoseMorphControls();
      },
      onCommit: () => scheduleSaveState()
    });
    activeSliderRefs[ax.key] = built;
    container.appendChild(built.row);
  }

  // Quick preset switcher shortcut when wrist or ankle joint is selected
  if (def.id === "lHand" || def.id === "rHand" || def.id === "lFoot" || def.id === "rFoot") {
    const isHand = def.id.endsWith("Hand");
    const side = def.id[0];
    const presetObj = isHand
      ? resolveHandPreset(state.extremities[def.id])
      : resolveFootPreset(state.extremities[def.id]);
    const jump = document.createElement("button");
    jump.className = "joint-ext-jump";
    const sLeft = document.createElement("span");
    sLeft.textContent = `${isHand ? "手势" : "脚型"}：${presetObj.name}`;
    const sRight = document.createElement("span");
    sRight.className = "jump-arrow";
    sRight.textContent = `${isHand ? HAND_PRESETS.length : FOOT_PRESETS.length} 组 ▸`;
    jump.appendChild(sLeft);
    jump.appendChild(sRight);
    jump.addEventListener("click", () => {
      state.extPart = isHand ? "hand" : "foot";
      state.extSide = side;
      setPoseSub("extremities", true);
    });
    container.appendChild(jump);
  }
}

function syncJointSliderValues(jointId) {
  const vals = state.pose[jointId];
  if (!vals) return;
  for (const [key, ref] of Object.entries(activeSliderRefs)) {
    if (key in vals) {
      ref.slider.value = String(vals[key]);
      ref.valSpan.textContent = ref.fmt(vals[key]);
    }
  }
}

function resetSelectedJoint() {
  if (!state.selectedJointId || !JOINT_MAP[state.selectedJointId]) return;
  const def = JOINT_MAP[state.selectedJointId];
  pushPoseUndo();
  for (const ax of def.axes) {
    state.pose[def.id][ax.key] = 0;
    scene.setJointAxis(def.id, ax.key, 0);
  }
  state.activePoseId = "custom";
  state.poseMirrored = false;
  renderPosePresets();
  renderJointSliders();
  scheduleSaveState();
  showToast(`已归零：${def.label.split(" / ")[0]}`, 1100);
}

function renderExternalPoseControls() {
  const extSec = document.getElementById("poseExternalSection");
  const extJoints = state.modelId === "external" ? scene.getExternalJoints() : [];
  if (state.modelId !== "external" || extJoints.length === 0) {
    extSec.style.display = "none";
    return;
  }
  extSec.style.display = "flex";

  const titleEl = document.getElementById("extPoseTitle");
  if (titleEl) {
    const info = scene.getExternalInfo();
    titleEl.textContent = info
      ? `外部骨骼 · ${extJoints.length} 项 (${info.format})`
      : `外部模型骨骼 · ${extJoints.length} 项`;
  }

  if (!extJoints.some((j) => j.id === state.selectedExtJointId)) {
    state.selectedExtJointId = extJoints[0].id;
  }

  const chipsWrap = document.getElementById("extJointChips");
  chipsWrap.innerHTML = "";
  for (const j of extJoints) {
    const chip = document.createElement("button");
    chip.className = "tile tile--sm" + (state.selectedExtJointId === j.id ? " active" : "");
    chip.textContent = j.label;
    chip.addEventListener("click", () => {
      state.selectedExtJointId = j.id;
      renderExternalPoseControls();
    });
    chipsWrap.appendChild(chip);
  }

  const cur = extJoints.find((j) => j.id === state.selectedExtJointId) || extJoints[0];
  const slidersWrap = document.getElementById("extJointSliders");
  slidersWrap.innerHTML = "";
  for (const ax of [
    { key: "rx", label: "X 轴" },
    { key: "ry", label: "Y 轴" },
    { key: "rz", label: "Z 轴" }
  ]) {
    const built = createZeroableRangeRow({
      label: `${cur.label} · ${ax.label}`,
      value: Math.round(cur.offsetDeg[ax.key] || 0),
      min: -180,
      max: 180,
      step: 1,
      isLinear: false,
      onChange: (v) => scene.setExternalBoneAxis(cur.id, ax.key, v),
      onReset: () => scene.setExternalBoneAxis(cur.id, ax.key, 0),
      onCommit: () => scheduleSaveState()
    });
    slidersWrap.appendChild(built.row);
  }
}

function renderCustomPoses() {
  const wrap = document.getElementById("customPoseList");
  const headEl = document.getElementById("savedPoseHeading");
  if (headEl) {
    headEl.textContent = `我的动作槽位 (${state.customPoses.length}/${MAX_CUSTOM_POSES})`;
  }
  wrap.innerHTML = "";
  if (!state.customPoses.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const p = document.createElement("p");
    p.className = "empty-msg";
    p.textContent = "摆好动作后点右上角「+ 保存当前」，最多可存 24 组并支持重命名";
    empty.appendChild(p);
    wrap.appendChild(empty);
    return;
  }

  state.customPoses.forEach((slot, idx) => {
    const row = document.createElement("div");
    row.className = "saved-row";
    row.dataset.poseId = slot.id;

    if (editingSavedSlotId === slot.id) {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "saved-rename-input";
      inp.maxLength = 28;
      inp.value = slot.name;
      const commitRename = async () => {
        const nextName = inp.value.trim().slice(0, 28);
        editingSavedSlotId = null;
        if (nextName && nextName !== slot.name) {
          slot.name = nextName;
          await saveCustomPoseSlot(hostInvoke, slot, state.customPoses);
          showToast(`已重命名：${nextName}`, 1000);
        }
        renderCustomPoses();
      };
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitRename();
        } else if (ev.key === "Escape") {
          editingSavedSlotId = null;
          renderCustomPoses();
        }
      });
      inp.addEventListener("blur", commitRename);
      row.appendChild(inp);
      wrap.appendChild(row);
      requestAnimationFrame(() => {
        inp.focus();
        inp.select();
      });
      return;
    }

    const applyBtn = document.createElement("button");
    applyBtn.className = "tile tile--pose" + (state.activePoseId === slot.id ? " active" : "");
    const iconWrap = document.createElement("span");
    iconWrap.className = "pose-ico-wrap";
    iconWrap.innerHTML = buildPoseIconSvg(slot.pose, null);
    const labelEl = document.createElement("span");
    labelEl.className = "pose-label";
    labelEl.textContent = slot.name;
    applyBtn.appendChild(iconWrap);
    applyBtn.appendChild(labelEl);
    applyBtn.title = slot.name;
    applyBtn.addEventListener("click", () => {
      pushPoseUndo();
      state.activePoseId = slot.id;
      state.poseMirrored = false;
      state.pose = normalizePose(slot.pose);
      state.extremities = normalizeExtremities(slot.ext || DEFAULT_EXTREMITIES);
      scene.setPose(state.pose);
      scene.setExtremities(state.extremities);
      renderPosePresets();
      renderExtremityControls();
      renderCustomPoses();
      renderJointSliders();
      scheduleSaveState();
      showToast(`已载入：${slot.name}`, 1100);
    });

    const editBtn = document.createElement("button");
    editBtn.className = "saved-edit-btn";
    editBtn.innerHTML = `<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11.2 2.8l2 2-7.4 7.4-2.6.6.6-2.6 7.4-7.4z"/></svg>`;
    editBtn.title = "重命名";
    editBtn.setAttribute("aria-label", `重命名 ${slot.name}`);
    editBtn.addEventListener("click", () => {
      editingSavedSlotId = slot.id;
      renderCustomPoses();
    });

    const delBtn = document.createElement("button");
    delBtn.className = "del-btn";
    delBtn.innerHTML = `<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`;
    delBtn.title = "删除";
    delBtn.setAttribute("aria-label", `删除 ${slot.name}`);
    delBtn.addEventListener("click", async () => {
      const removed = state.customPoses.splice(idx, 1)[0];
      if (removed) {
        await deleteCustomPoseSlot(hostInvoke, removed.id, state.customPoses);
      }
      renderCustomPoses();
      showToast("已删除收藏动作", 1100);
    });

    row.appendChild(applyBtn);
    row.appendChild(editBtn);
    row.appendChild(delBtn);
    wrap.appendChild(row);
  });
}

// ---- Pane 2: INTERACTIVE LIGHT SPHERE + PRESETS + LENS ----

const lightCanvas = document.getElementById("lightSphereCanvas");
const lightCtx = lightCanvas.getContext("2d");
let lightSphereLut = null;
let lightSphereImg = null;
let lightSphereRaf = 0;

function ensureLightSphereLut() {
  const w = lightCanvas.width;
  const h = lightCanvas.height;
  if (lightSphereLut && lightSphereLut.w === w && lightSphereLut.h === h) {
    return lightSphereLut;
  }
  const cx = w * 0.5;
  const cy = h * 0.5;
  const R = w * 0.42;
  const pixels = [];
  for (let py = 0; py < h; py++) {
    const ny = (cy - py) / R;
    const ny2 = ny * ny;
    for (let px = 0; px < w; px++) {
      const nx = (px - cx) / R;
      const d2 = nx * nx + ny2;
      if (d2 > 1.0) continue;
      const nz = Math.sqrt(1.0 - d2);
      const fresnel = Math.pow(1.0 - nz, 2.2);
      const edge = Math.min(1, (1.0 - Math.sqrt(d2)) * R * 0.9);
      pixels.push((py * w + px) * 4, nx, ny, nz, 0.35 + fresnel, Math.round(Math.max(0, edge) * 255));
    }
  }
  lightSphereImg = lightCtx.createImageData(w, h);
  lightSphereLut = { w, h, cx, cy, R, data: new Float32Array(pixels) };
  return lightSphereLut;
}

function scheduleLightSphereRender() {
  if (lightSphereRaf) return;
  lightSphereRaf = requestAnimationFrame(() => {
    lightSphereRaf = 0;
    renderLightSphere();
  });
}

function renderLightSphere() {
  const lut = ensureLightSphereLut();
  const { w, h, cx, cy, R, data: lutData } = lut;

  const l = state.lighting;
  const kAz = (l.keyAz * Math.PI) / 180;
  const kEl = (l.keyEl * Math.PI) / 180;
  const kx = Math.cos(kEl) * Math.sin(kAz);
  const ky = Math.sin(kEl);
  const kz = Math.cos(kEl) * Math.cos(kAz);

  const rAz = (l.rimAz * Math.PI) / 180;
  const rEl = (24 * Math.PI) / 180;
  const rx = Math.cos(rEl) * Math.sin(rAz);
  const ry = Math.sin(rEl);
  const rz = Math.cos(rEl) * Math.cos(rAz);

  // Hoist Blinn-Phong half-vector outside pixel loop
  const hLen = Math.hypot(kx, ky, kz + 1.0) || 1;
  const hx = kx / hLen;
  const hy = ky / hLen;
  const hz = (kz + 1.0) / hLen;
  const specCoeff = l.keyInt * 0.14;

  const keyScale = l.keyInt * 0.56;
  const rimScale = l.rimInt * 0.48;
  const ambBase = 0.16 + l.ambInt * 0.34;
  const ambR = ambBase * 0.96;
  const ambG = ambBase * 0.95;
  const ambB = ambBase * 0.93;
  const keyR = keyScale * 1.02;
  const keyG = keyScale * 0.99;
  const keyB = keyScale * 0.93;
  const rimR = rimScale * 0.72;
  const rimG = rimScale * 0.86;
  const rimB = rimScale * 1.05;

  const out = lightSphereImg.data;
  for (let i = 0, len = lutData.length; i < len; i += 6) {
    const idx = lutData[i];
    const nx = lutData[i + 1];
    const ny = lutData[i + 2];
    const nz = lutData[i + 3];
    const rimF = lutData[i + 4];
    const alpha = lutData[i + 5];

    const ndl = nx * kx + ny * ky + nz * kz;
    const ndlPos = ndl > 0 ? ndl : 0;
    const ndr = nx * rx + ny * ry + nz * rz;
    const ndrRim = ndr > 0 ? ndr * rimF : 0;

    let spec = 0;
    const ndh = nx * hx + ny * hy + nz * hz;
    if (ndh > 0.5) {
      const s2 = ndh * ndh;
      const s4 = s2 * s2;
      const s8 = s4 * s4;
      const s16 = s8 * s8;
      spec = s16 * s4 * s2 * specCoeff;
    }

    const rVal = ambR + ndlPos * keyR + ndrRim * rimR + spec;
    const gVal = ambG + ndlPos * keyG + ndrRim * rimG + spec;
    const bVal = ambB + ndlPos * keyB + ndrRim * rimB + spec;

    out[idx] = (rVal < 1 ? rVal : 1) * 242 + 0.5;
    out[idx + 1] = (gVal < 1 ? gVal : 1) * 238 + 0.5;
    out[idx + 2] = (bVal < 1 ? bVal : 1) * 232 + 0.5;
    out[idx + 3] = alpha;
  }
  lightCtx.putImageData(lightSphereImg, 0, 0);

  // Subtle theme-adaptive sphere rim + key light handle
  const rootCs = getComputedStyle(document.documentElement);
  const isLightTheme = document.body.classList.contains("theme-light");
  const accentCol = (rootCs.getPropertyValue("--c-accent") || "#7299b8").trim() || "#7299b8";
  const accentHiCol = (rootCs.getPropertyValue("--c-accent-hi") || "#8bb2d1").trim() || "#8bb2d1";

  lightCtx.save();
  lightCtx.strokeStyle = isLightTheme ? "rgba(15, 23, 42, 0.18)" : "rgba(255, 255, 255, 0.16)";
  lightCtx.lineWidth = 1;
  lightCtx.beginPath();
  lightCtx.arc(cx, cy, R, 0, Math.PI * 2);
  lightCtx.stroke();

  // Key light draggable handle position
  const isBack = kz < 0;
  let px, py;
  if (!isBack) {
    px = cx + kx * R * 0.92;
    py = cy - ky * R * 0.92;
  } else {
    const norm2d = Math.hypot(kx, ky) || 1;
    px = cx + (kx / norm2d) * R * 0.98;
    py = cy - (ky / norm2d) * R * 0.98;
  }

  const sScale = w / 184;
  lightCtx.beginPath();
  lightCtx.arc(px, py, 14 * sScale, 0, Math.PI * 2);
  lightCtx.fillStyle = isBack
    ? (isLightTheme ? "rgba(82, 124, 158, 0.24)" : "rgba(139, 178, 209, 0.28)")
    : (isLightTheme ? "rgba(215, 165, 90, 0.30)" : "rgba(255, 240, 206, 0.32)");
  lightCtx.fill();

  lightCtx.beginPath();
  lightCtx.arc(px, py, 7.5 * sScale, 0, Math.PI * 2);
  if (isBack) {
    lightCtx.fillStyle = isLightTheme ? "#f8fafc" : "#222933";
    lightCtx.fill();
    lightCtx.strokeStyle = isLightTheme ? accentCol : accentHiCol;
    lightCtx.lineWidth = 2.2 * sScale;
    lightCtx.stroke();
  } else {
    lightCtx.fillStyle = "#fff8ea";
    lightCtx.fill();
    lightCtx.strokeStyle = accentCol;
    lightCtx.lineWidth = 2.2 * sScale;
    lightCtx.stroke();
  }
  lightCtx.restore();

  const backTag = isBack ? " 逆" : "";
  document.getElementById("lightAngleReadout").textContent =
    `${Math.round(l.keyAz)}° / ${Math.round(l.keyEl)}°${backTag}`;
}

function updateLightFromSpherePointer(clientX, clientY) {
  const wrap = document.getElementById("lightPadWrap");
  const rect = wrap.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
  const r = Math.hypot(nx, ny);

  const clampedR = Math.min(1.05, r);
  const angle2d = Math.atan2(ny, nx);
  const polar = (clampedR / 0.80) * (Math.PI * 0.5);
  const maxPolar = Math.PI * 0.86;
  const p = Math.min(maxPolar, polar);

  const sinP = Math.sin(p);
  const lx = sinP * Math.cos(angle2d);
  const ly = sinP * Math.sin(angle2d);
  const lz = Math.cos(p);

  const azDeg = Math.round((Math.atan2(lx, lz) * 180) / Math.PI);
  const elDeg = Math.max(-30, Math.min(85, Math.round((Math.asin(Math.max(-1, Math.min(1, ly))) * 180) / Math.PI)));

  const wasPreset = state.lightPresetId !== "custom";
  state.lightPresetId = "custom";
  state.lighting.keyAz = azDeg;
  state.lighting.keyEl = elDeg;
  scene.setLighting({ keyAz: azDeg, keyEl: elDeg });
  scheduleLightSphereRender();
  if (wasPreset) syncLightPresetActive();
}

(function bindLightSphereDrag() {
  const pad = document.getElementById("lightPadWrap");
  let dragging = false;
  pad.addEventListener("pointerdown", (e) => {
    dragging = true;
    pad.setPointerCapture(e.pointerId);
    updateLightFromSpherePointer(e.clientX, e.clientY);
  });
  pad.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    updateLightFromSpherePointer(e.clientX, e.clientY);
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    scheduleSaveState();
  };
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", end);
})();

function syncLightPresetActive() {
  document.querySelectorAll("#lightPresetGrid .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.lp === state.lightPresetId);
  });
  syncRenderResetButton();
}

const RENDER_STYLE_META = {
  clay: {
    title: "石膏素模",
    desc: "柔和物理明暗过渡，适合观察体块转折与三大面光影"
  },
  cel: {
    title: "三渲二",
    desc: "动漫赛璐璐一阶/二阶色块阴影、边缘高光与等宽描边"
  },
  matcap: {
    title: "雕塑材质",
    desc: "零光照计算的 ZBrush 级雕塑材质球（石膏/陶土/亮瓷/青铜）"
  },
  toon: {
    title: "三渲二",
    desc: "动漫赛璐璐分层明暗与轮廓描边"
  },
  wireframe: {
    title: "透视线框",
    desc: "半透明遮挡与结构网格，辅助理解透视与轮廓穿插"
  },
  original: {
    title: "外部原材质",
    desc: "保留外部模型原始贴图与材质效果（切换三渲二可保留贴图转赛璐璐）"
  }
};

function isCelDefault() {
  const c = state.cel;
  const d = DEFAULT_CEL_CONFIG;
  return (
    c.preset === d.preset &&
    Math.abs(c.outline - d.outline) < 0.01 &&
    Math.abs(c.shadowShift - d.shadowShift) < 0.005 &&
    Math.abs(c.rim - d.rim) < 0.01 &&
    Math.abs(c.deepShadow - d.deepShadow) < 0.01
  );
}

function syncRenderResetButton() {
  const btn = document.getElementById("btnResetRenderSub");
  if (!btn) return;
  if (state.renderSub === "light") {
    btn.disabled = state.lightPresetId === LIGHT_PRESETS[0].id;
    btn.title = "恢复伦勃朗默认布光";
  } else if (state.renderSub === "lens") {
    btn.disabled = Math.round(scene.focalMm) === FOCAL_DEFAULT_MM && Math.abs(scene.rollDeg || 0) < 0.5;
    btn.title = "恢复 50mm 标准水平镜头";
  } else if (state.renderStyle === "matcap") {
    btn.disabled = state.matcapPreset === "plaster";
    btn.title = "恢复石膏灰雕塑球";
  } else {
    btn.disabled = state.renderStyle !== "cel" || isCelDefault();
    btn.title = "恢复三渲二默认参数";
  }
}

let lastNonCelStyle = "clay";

function renderMatcapPresets() {
  const wrap = document.getElementById("matcapPresetSeg");
  if (!wrap || wrap.querySelectorAll(":scope > .seg-btn").length > 0) return;
  for (const p of MATCAP_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn" + (state.matcapPreset === p.id ? " active" : "");
    btn.dataset.matcap = p.id;
    btn.title = `${p.name} (MatCap)`;
    const dot = document.createElement("span");
    dot.className = "cel-dot";
    dot.style.background = p.dot;
    const tx = document.createElement("span");
    tx.textContent = p.short;
    btn.appendChild(dot);
    btn.appendChild(tx);
    btn.addEventListener("click", () => {
      state.matcapPreset = scene.setMatcapPreset(p.id);
      if (state.renderStyle !== "matcap") {
        applyRenderStyle("matcap", false);
      } else {
        syncRenderStylePane();
      }
      scheduleSaveState();
    });
    wrap.appendChild(btn);
  }
}

function syncRenderStylePane() {
  const isCel = state.renderStyle === "cel";
  const isMatcap = state.renderStyle === "matcap";
  if (!isCel && ["clay", "matcap", "wireframe", "original"].includes(state.renderStyle)) {
    lastNonCelStyle = state.renderStyle;
  }
  const meta = RENDER_STYLE_META[state.renderStyle] || RENDER_STYLE_META.clay;
  const nameEl = document.getElementById("renderStyleName");
  if (nameEl && nameEl.textContent !== meta.title) {
    nameEl.textContent = meta.title;
  }
  const swCel = document.getElementById("toggleCelMode");
  if (swCel) swCel.classList.toggle("on", isCel);
  const celPanel = document.getElementById("celConfigPanel");
  if (celPanel) celPanel.classList.toggle("is-inactive", !isCel);
  const matcapRow = document.getElementById("matcapConfigRow");
  if (matcapRow) {
    matcapRow.classList.toggle("is-inactive", !isMatcap);
    matcapRow.style.removeProperty("opacity");
  }
  document.querySelectorAll("#matcapPresetSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.matcap === state.matcapPreset);
  });
  syncCelControls();
}

function ensureCelModeActive() {
  if (state.renderStyle === "cel") return;
  state.renderStyle = "cel";
  scene.setRenderStyle("cel");
  updateHudButtons();
}

function applyRenderStyle(style, save = true) {
  const normalized = style === "toon" ? "cel" : style;
  if (normalized !== "cel" && ["clay", "matcap", "wireframe", "original"].includes(normalized)) {
    lastNonCelStyle = normalized;
  }
  state.renderStyle = normalized;
  scene.setRenderStyle(state.renderStyle);
  updateHudButtons();
  if (save) scheduleSaveState();
}

function renderCelPresets() {
  const wrap = document.getElementById("celPresetSeg");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (const p of CEL_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn" + (state.cel.preset === p.id ? " active" : "");
    btn.dataset.celPreset = p.id;
    btn.title = p.name;

    const dot = document.createElement("span");
    dot.className = "cel-dot";
    dot.style.background = p.dot;

    const tx = document.createElement("span");
    tx.textContent = p.short;

    btn.appendChild(dot);
    btn.appendChild(tx);
    btn.addEventListener("click", () => {
      state.cel = scene.setCelConfig({ preset: p.id });
      ensureCelModeActive();
      syncCelControls();
      syncRenderResetButton();
      scheduleSaveState();
    });
    wrap.appendChild(btn);
  }
}

function syncCelControls() {
  const c = state.cel;
  document.querySelectorAll("#celPresetSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.celPreset === c.preset);
  });
  const slOutline = document.getElementById("slCelOutline");
  const valOutline = document.getElementById("valCelOutline");
  if (slOutline) slOutline.value = String(c.outline);
  if (valOutline) valOutline.textContent = c.outline <= 0.01 ? "关闭" : c.outline.toFixed(1) + "×";

  const shiftPct = Math.round(c.shadowShift * 100);
  const slShift = document.getElementById("slCelShift");
  const valShift = document.getElementById("valCelShift");
  if (slShift) slShift.value = String(shiftPct);
  if (valShift) valShift.textContent = (shiftPct > 0 ? "+" : "") + shiftPct + "%";

  const rimPct = Math.round(c.rim * 100);
  const slRim = document.getElementById("slCelRim");
  const valRim = document.getElementById("valCelRim");
  if (slRim) slRim.value = String(rimPct);
  if (valRim) valRim.textContent = rimPct + "%";

  const deepPct = Math.round(c.deepShadow * 100);
  const slDeep = document.getElementById("slCelDeep");
  const valDeep = document.getElementById("valCelDeep");
  if (slDeep) slDeep.value = String(deepPct);
  if (valDeep) valDeep.textContent = deepPct === 0 ? "二分" : deepPct + "%";
}

function renderLightPresets() {
  const wrap = document.getElementById("lightPresetGrid");
  wrap.innerHTML = "";

  const items = [
    ...LIGHT_PRESETS.map((lp) => ({
      id: lp.id,
      label: lp.name.replace("柔和", "").replace("戏剧", "").replace("轮廓", ""),
      title: lp.name,
      preset: lp
    })),
    {
      id: "custom",
      label: "自定义",
      title: "拖动左侧光球或下方滑杆自由打光",
      preset: null
    }
  ];

  for (const item of items) {
    const btn = document.createElement("button");
    btn.className = "seg-btn" + (state.lightPresetId === item.id ? " active" : "");
    btn.dataset.lp = item.id;

    const dot = document.createElement("span");
    dot.className = "lp-dot" + (item.id === "custom" ? " is-custom" : "");
    dot.style.background = LIGHT_PRESET_DOT_GRAD[item.id] || LIGHT_PRESET_DOT_GRAD.rembrandt;

    const tx = document.createElement("span");
    tx.textContent = item.label;

    btn.appendChild(dot);
    btn.appendChild(tx);
    btn.title = item.title;
    btn.addEventListener("click", () => {
      if (item.preset) {
        state.lightPresetId = item.id;
        state.lighting = {
          keyAz: item.preset.keyAz,
          keyEl: item.preset.keyEl,
          keyInt: item.preset.keyInt,
          keyColor: item.preset.keyColor || "#fff8ef",
          rimAz: item.preset.rimAz,
          rimInt: item.preset.rimInt,
          rimColor: item.preset.rimColor || "#a8c7e4",
          ambInt: item.preset.ambInt
        };
        scene.setLighting(state.lighting);
        syncLightPresetActive();
        syncLightSliders();
        renderLightSphere();
        scheduleSaveState();
      } else {
        state.lightPresetId = "custom";
        syncLightPresetActive();
        scheduleSaveState();
      }
    });
    wrap.appendChild(btn);
  }
}

const FOCAL_LOG_SPAN = Math.log(FOCAL_MAX_MM / FOCAL_MIN_MM);
let focalAnimRaf = 0;

function focalMmToSlider(mm) {
  const clamped = Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, Number(mm) || FOCAL_DEFAULT_MM));
  return Math.round((Math.log(clamped / FOCAL_MIN_MM) / FOCAL_LOG_SPAN) * 1000);
}

function sliderToFocalMm(val) {
  const t = Math.max(0, Math.min(1, Number(val) / 1000));
  return Math.round(FOCAL_MIN_MM * Math.exp(t * FOCAL_LOG_SPAN));
}

function cancelFocalAnimation() {
  if (focalAnimRaf) {
    cancelAnimationFrame(focalAnimRaf);
    focalAnimRaf = 0;
  }
}

function syncFocalControl(sliderOverride) {
  const mm = Math.round(scene.focalMm);
  const hint = resolveFocalHint(mm);
  const fovDeg = focalToFovDeg(mm);
  const readout = document.getElementById("fovReadout");
  if (readout) {
    readout.textContent = `${mm}mm · ${hint}`;
    readout.title = `等效 ${mm}mm · ${hint}（垂直视角 ${fovDeg.toFixed(1)}°），点击恢复 ${FOCAL_DEFAULT_MM}mm`;
  }

  const slFocal = document.getElementById("slFocal");
  if (slFocal) {
    const nextVal = String(
      sliderOverride !== undefined ? Math.round(sliderOverride) : focalMmToSlider(mm)
    );
    if (slFocal.value !== nextVal) slFocal.value = nextVal;
  }

  syncRenderResetButton();
  updateExportViewfinder();
}

function syncRollControl() {
  const deg = Math.round(scene.rollDeg || 0);
  const sl = document.getElementById("slCamRoll");
  const valEl = document.getElementById("valCamRoll");
  if (sl && document.activeElement !== sl) {
    sl.value = String(deg);
  }
  if (valEl) {
    valEl.textContent = deg > 0 ? `+${deg}°` : `${deg}°`;
  }
  syncRenderResetButton();
  updateExportViewfinder();
}

function animateFocalTo(targetMm, duration = 260) {
  cancelFocalAnimation();
  const clampedTarget = Math.round(
    Math.max(FOCAL_MIN_MM, Math.min(FOCAL_MAX_MM, Number(targetMm) || FOCAL_DEFAULT_MM))
  );
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startSlider = focalMmToSlider(scene.focalMm);
  const endSlider = focalMmToSlider(clampedTarget);

  if (reduceMotion || Math.abs(endSlider - startSlider) < 2) {
    scene.setFocalLength(clampedTarget, true);
    syncFocalControl(endSlider);
    scheduleSaveState();
    return;
  }

  const startTime = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - p, 4);
    const curSlider = startSlider + (endSlider - startSlider) * eased;
    const curMm = p >= 1 ? clampedTarget : sliderToFocalMm(curSlider);
    if (curMm !== scene.focalMm) {
      scene.setFocalLength(curMm, true);
    }
    syncFocalControl(curSlider);
    if (p < 1) {
      focalAnimRaf = requestAnimationFrame(tick);
    } else {
      focalAnimRaf = 0;
      scheduleSaveState();
    }
  };
  focalAnimRaf = requestAnimationFrame(tick);
}

let rollAnimRaf = 0;

function cancelRollAnimation() {
  if (rollAnimRaf) {
    cancelAnimationFrame(rollAnimRaf);
    rollAnimRaf = 0;
  }
}

function animateRollTo(targetDeg, duration = 240) {
  cancelRollAnimation();
  const clampedTarget = Math.max(-35, Math.min(35, Math.round((Number(targetDeg) || 0) * 10) / 10));
  const startDeg = Number(scene.rollDeg) || 0;
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || Math.abs(clampedTarget - startDeg) < 0.5) {
    scene.setCameraRoll(clampedTarget);
    syncRollControl();
    scheduleSaveState();
    return;
  }

  const startTime = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - p, 4);
    const curDeg = p >= 1 ? clampedTarget : startDeg + (clampedTarget - startDeg) * eased;
    scene.setCameraRoll(curDeg);
    syncRollControl();
    if (p < 1) {
      rollAnimRaf = requestAnimationFrame(tick);
    } else {
      rollAnimRaf = 0;
      scheduleSaveState();
    }
  };
  rollAnimRaf = requestAnimationFrame(tick);
}

function syncLightSliders() {
  const l = state.lighting;
  document.getElementById("slKeyInt").value = String(l.keyInt);
  document.getElementById("valKeyInt").textContent = Number(l.keyInt).toFixed(2);
  document.getElementById("slAmbInt").value = String(l.ambInt);
  document.getElementById("valAmbInt").textContent = Number(l.ambInt).toFixed(2);
  document.getElementById("slRimAz").value = String(l.rimAz);
  document.getElementById("valRimAz").textContent = `${Math.round(l.rimAz)}°`;
  document.getElementById("slRimInt").value = String(l.rimInt);
  document.getElementById("valRimInt").textContent = Number(l.rimInt).toFixed(2);
}

// ---- Pane 3: MODEL & FULL HEAD-TO-BODY RATIO EXPANSION ----

let renderedModelGridHasExt = null;

function selectBuiltInModel(targetId) {
  userPickedModelSinceBoot = true;
  state.modelId = targetId;
  if (isPrimitiveModel(targetId)) {
    state.lastPrimitiveId = targetId;
  }
  if (state.renderStyle === "original") state.renderStyle = "clay";
  scene.setModel(targetId, true);
  if (targetId === "mannequin") {
    scene.setPose(state.pose);
    scene.setExtremities(state.extremities);
    scene.setSelectedJoint(state.selectedJointId);
  } else {
    state.selectedJointId = null;
    if (targetId === "hand" || targetId === "foot") {
      scene.setDetailSide(state.detailSide, false);
      scene.setExtremities(state.extremities);
    } else if (targetId === "cloth") {
      scene.setClothState(state.cloth, { warmUp: true });
    }
  }
  syncAllUI();
  pushHostStatus();
  scheduleSaveState();
}

function renderModelGrid() {
  const wrap = document.getElementById("modelGrid");
  if (!wrap) return;
  const extInfo = scene.getExternalInfo();
  const hasExt = Boolean(extInfo);
  const savedCount = state.extLibrary.length;
  const activeCatId = isPrimitiveModel(state.modelId) ? "primitive" : state.modelId;

  // Rebuild buttons only when external slot presence changes; otherwise toggle .active in-place for smooth glider
  if (renderedModelGridHasExt !== hasExt || wrap.querySelectorAll(":scope > button").length === 0) {
    renderedModelGridHasExt = hasExt;
    wrap.querySelectorAll(":scope > button").forEach((b) => b.remove());

    for (const cat of TOP_MODEL_CATEGORIES) {
      const btn = document.createElement("button");
      btn.className = "tile";
      btn.dataset.modelCat = cat.id;
      btn.textContent = cat.short;
      btn.title = cat.name;
      btn.addEventListener("click", () => {
        const targetId = cat.id === "primitive" ? (state.lastPrimitiveId || "cube") : cat.id;
        if (state.modelId === targetId) return;
        selectBuiltInModel(targetId);
      });
      wrap.appendChild(btn);
    }

    if (hasExt) {
      const extBtn = document.createElement("button");
      extBtn.className = "tile";
      extBtn.dataset.modelCat = "external";
      extBtn.textContent = "外部";
      extBtn.addEventListener("click", () => {
        if (state.modelId === "external") return;
        userPickedModelSinceBoot = true;
        state.modelId = "external";
        state.selectedJointId = null;
        scene.setModel("external", true);
        syncAllUI();
        pushHostStatus();
        scheduleSaveState();
      });
      wrap.appendChild(extBtn);
    }

    const importBtn = document.createElement("button");
    importBtn.className = "tile tile--dashed" + (hasExt ? "" : " tile--span2");
    importBtn.dataset.action = "import";
    importBtn.addEventListener("click", () => setExtModalOpen(true));
    wrap.appendChild(importBtn);
  }

  const extCount = scene.getExternalModels().length;
  wrap.querySelectorAll(":scope > button[data-model-cat]").forEach((btn) => {
    const isAct = btn.dataset.modelCat === activeCatId;
    btn.classList.toggle("active", isAct);
    if (btn.dataset.modelCat === "external" && extInfo) {
      btn.textContent = extCount > 1 ? `外部 ${extCount}` : "外部";
      btn.title = `切换外部模型：${extInfo.fileName}`;
    }
  });

  const importActionBtn = wrap.querySelector(':scope > button[data-action="import"]');
  if (importActionBtn) {
    if (hasExt) {
      importActionBtn.textContent = savedCount > 0 ? `模型库 ${savedCount}` : "+ 导入";
    } else {
      importActionBtn.textContent = savedCount > 0 ? `外部库 (${savedCount}) / 导入` : "+ 导入模型";
    }
    importActionBtn.title = "打开外部模型导入与管理窗口（支持临时打开或存入本地库）";
  }

  renderExternalModelSection();
  if (extModalOpen) renderExtLibModal();
}

function renderExternalModelSection() {
  const sec = document.getElementById("externalModelSection");
  if (!sec) return;
  const models = scene.getExternalModels();
  const extInfo = scene.getExternalInfo();
  const show = state.modelId === "external" && Boolean(extInfo) && models.length > 0;
  sec.style.display = show ? "flex" : "none";
  if (!show) return;

  const titleEl = document.getElementById("extLibTitle");
  if (titleEl) {
    const tag = extInfo.sourceType === "saved" ? "已入库" : "临时";
    titleEl.textContent = models.length > 1 ? `外部模型 (${models.length}/6 · ${tag})` : `外部模型 · ${tag}`;
  }

  const btnToPose = document.getElementById("btnExtToPose");
  if (btnToPose) {
    btnToPose.style.display = extInfo.jointCount > 0 ? "" : "none";
  }

  const listWrap = document.getElementById("extModelList");
  if (listWrap) {
    listWrap.innerHTML = "";
    for (const m of models) {
      const btn = document.createElement("button");
      btn.className = "tile tile--sm" + (m.active ? " active" : "");
      const baseName = String(m.fileName || "model").replace(/\.[^.]+$/, "");
      const dotCls = m.sourceType === "saved" ? "ext-src-dot ext-src-dot--saved" : "ext-src-dot";
      btn.innerHTML = `<span class="${dotCls}"></span><span class="ext-fmt-tag">${escapeHtml(m.format)}</span><span class="pose-label"></span>`;
      btn.querySelector(".pose-label").textContent = baseName;
      const srcLabel = m.sourceType === "saved" ? "已存库" : "临时内存";
      btn.title = `${m.fileName} (${m.format} · ${srcLabel} · ${m.meshCount} 网格 · ${m.jointCount} 骨骼)`;
      btn.addEventListener("click", () => {
        if (m.active) return;
        userPickedModelSinceBoot = true;
        scene.selectExternalModel(m.id, true);
        const nextInfo = scene.getExternalInfo();
        state.renderStyle = nextInfo && nextInfo.hasTextures ? "original" : "clay";
        scene.setRenderStyle(state.renderStyle);
        const joints = scene.getExternalJoints();
        state.selectedExtJointId = joints.length ? joints[0].id : null;
        syncAllUI();
        pushHostStatus();
        scheduleSaveState();
      });
      listWrap.appendChild(btn);
    }
  }

  const extBar = document.getElementById("externalModelInfo");
  if (extBar) {
    const texNote = extInfo.hasTextures ? "含贴图" : "无贴图";
    const sizePart = extInfo.sizeBytes > 0 ? ` · ${formatBytes(extInfo.sizeBytes)}` : "";
    extBar.textContent = `${extInfo.fileName} · ${extInfo.format}${sizePart} · ${extInfo.meshCount} 网格 · ${extInfo.jointCount} 骨骼 · ${texNote}`;
  }

  const slScale = document.getElementById("slExtScale");
  const valScale = document.getElementById("valExtScale");
  if (slScale) slScale.value = String(extInfo.scale);
  if (valScale) valScale.textContent = `${Number(extInfo.scale).toFixed(2)}×`;

  const slRotY = document.getElementById("slExtRotY");
  const valRotY = document.getElementById("valExtRotY");
  if (slRotY) slRotY.value = String(Math.round(extInfo.rotY));
  if (valRotY) valRotY.textContent = `${Math.round(extInfo.rotY)}°`;
}

function renderPrimitiveConfig() {
  const sec = document.getElementById("primitiveConfigSection");
  if (!sec) return;
  const isPrim = isPrimitiveModel(state.modelId);
  sec.style.display = isPrim ? "flex" : "none";
  if (!isPrim) return;

  const shapeWrap = document.getElementById("primitiveShapeGrid");
  if (shapeWrap && shapeWrap.querySelectorAll(":scope > .seg-btn").length === 0) {
    for (const pid of PRIMITIVE_IDS) {
      const def = MODEL_MAP[pid];
      if (!def) continue;
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.prim = pid;
      btn.textContent = def.short;
      btn.title = def.name;
      btn.addEventListener("click", () => {
        if (state.modelId === pid) return;
        selectBuiltInModel(pid);
      });
      shapeWrap.appendChild(btn);
    }
  }
  if (shapeWrap) {
    shapeWrap.querySelectorAll(":scope > .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.prim === state.modelId);
    });
  }

  const primHint = PRIMITIVE_HINTS[state.modelId];
  if (primHint) {
    const dEl = document.getElementById("primitiveHintDesc");
    if (dEl) dEl.textContent = `${primHint.title} · ${primHint.desc}`;
  }
  syncPrimitiveTransformControls();
}

function syncPrimitiveTransformControls() {
  const tf = scene.primitiveTransform || { scale: 1, rotY: 0 };
  const slScale = document.getElementById("slPrimScale");
  const valScale = document.getElementById("valPrimScale");
  const slRotY = document.getElementById("slPrimRotY");
  const valRotY = document.getElementById("valPrimRotY");
  const btnReset = document.getElementById("btnPrimResetXform");
  if (slScale && document.activeElement !== slScale) slScale.value = String(tf.scale);
  if (valScale) valScale.textContent = `${Number(tf.scale).toFixed(2)}×`;
  if (slRotY && document.activeElement !== slRotY) slRotY.value = String(Math.round(tf.rotY));
  if (valRotY) valRotY.textContent = `${Math.round(tf.rotY)}°`;
  if (btnReset) {
    btnReset.disabled = Math.abs(tf.scale - 1) < 0.005 && Math.abs(tf.rotY) < 0.5;
  }
}

function resolveFallbackStyleForRatio(ratio) {
  return isStyleAllowedForRatio("human", ratio) ? "human" : "smooth";
}

/** Falls back to the best allowed style when the current style does not suit `ratio`. */
function fitStyleToRatio(ratio) {
  if (isStyleAllowedForRatio(state.surfaceStyle, ratio)) return false;
  const prev = MODEL_STYLES.find((s) => s.id === state.surfaceStyle);
  const nextId = resolveFallbackStyleForRatio(ratio);
  const next = MODEL_STYLES.find((s) => s.id === nextId);
  state.surfaceStyle = nextId;
  scene.setMannequinConfig({ surfaceStyle: nextId }, false);
  scene.setExtremities(state.extremities);
  showToast(`${prev ? prev.name : "该风格"}不适合这个头身比，已切回${next ? next.name : "关节人偶"}`);
  renderExtremityControls();
  return true;
}

let renderedSurfaceMode = null;

function renderMannequinConfig() {
  renderPrimitiveConfig();

  const sec = document.getElementById("mannequinConfigSection");
  const propRow = document.getElementById("proportionRow");
  const detailSideRow = document.getElementById("detailSideRow");

  const isDetailModel = state.modelId === "hand" || state.modelId === "foot";
  const isMannequin = state.modelId === "mannequin";
  const show = isMannequin || state.modelId === "head" || isDetailModel;
  sec.style.display = show ? "flex" : "none";
  if (!show) return;

  propRow.style.display = isMannequin ? "flex" : "none";
  if (detailSideRow) {
    detailSideRow.style.display = isDetailModel ? "flex" : "none";
    if (isDetailModel) {
      const isHand = state.modelId === "hand";
      document.getElementById("detailSideLabel").textContent = "左右";
      document.querySelectorAll("#detailSideGrid .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.side === state.detailSide);
        b.textContent = b.dataset.side === "l" ? (isHand ? "左手" : "左脚") : (isHand ? "右手" : "右脚");
      });
    }
  }

  document.getElementById("proportionReadout").textContent = `${state.headRatio.toFixed(1)} 头`;
  document.getElementById("slHeadRatio").value = String(Math.max(2.8, Math.min(8.0, state.headRatio)));

  const bWrap = document.getElementById("bodyTypeGrid");
  if (bWrap && bWrap.querySelectorAll(":scope > .seg-btn").length === 0) {
    for (const b of BODY_TYPE_PRESETS) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.bodyType = b.id;
      btn.textContent = b.name;
      btn.addEventListener("click", () => {
        state.bodyType = b.id;
        scene.setMannequinConfig({ bodyType: b.id }, false);
        renderMannequinConfig();
        scheduleSaveState();
      });
      bWrap.appendChild(btn);
    }
  }
  if (bWrap) {
    bWrap.querySelectorAll(":scope > .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.bodyType === state.bodyType);
    });
  }

  const sLabel = document.getElementById("surfaceStyleLabel");
  if (sLabel) sLabel.textContent = isMannequin ? "结构" : "表面";

  const sWrap = document.getElementById("surfaceStyleGrid");
  const nextSurfaceMode = isMannequin ? "mannequin" : "detail";
  if (sWrap && renderedSurfaceMode !== nextSurfaceMode) {
    renderedSurfaceMode = nextSurfaceMode;
    sWrap.querySelectorAll(":scope > .seg-btn").forEach((b) => b.remove());
    if (isMannequin) {
      for (const s of MODEL_STYLES) {
        const btn = document.createElement("button");
        btn.className = "seg-btn";
        btn.dataset.surfaceStyle = s.id;
        btn.textContent = s.short;
        btn.addEventListener("click", () => {
          const allowed = isStyleAllowedForRatio(s.id, state.headRatio);
          if (!allowed) {
            showToast(`${s.name}仅适合 ${s.minRatio} 头身以上`);
            return;
          }
          state.surfaceStyle = s.id;
          scene.setMannequinConfig({ surfaceStyle: s.id }, false);
          renderMannequinConfig();
          renderExtremityControls();
          scheduleSaveState();
        });
        sWrap.appendChild(btn);
      }
    } else {
      const detailStyles = [
        { id: "smooth", label: "光滑素体" },
        { id: "planar", label: "解剖块面" }
      ];
      for (const ds of detailStyles) {
        const btn = document.createElement("button");
        btn.className = "seg-btn";
        btn.dataset.surfaceStyle = ds.id;
        btn.textContent = ds.label;
        btn.addEventListener("click", () => {
          state.detailSurfaceStyle = ds.id;
          scene.setMannequinConfig({ detailSurfaceStyle: ds.id }, false);
          renderMannequinConfig();
          scheduleSaveState();
        });
        sWrap.appendChild(btn);
      }
    }
  }
  if (sWrap) {
    if (isMannequin) {
      sWrap.querySelectorAll(":scope > .seg-btn").forEach((btn) => {
        const sid = btn.dataset.surfaceStyle;
        const s = MODEL_STYLES.find((x) => x.id === sid);
        const allowed = isStyleAllowedForRatio(sid, state.headRatio);
        btn.classList.toggle("active", state.surfaceStyle === sid);
        btn.classList.toggle("is-disabled", !allowed);
        btn.setAttribute("aria-disabled", allowed ? "false" : "true");
        if (s) {
          btn.title = allowed ? `${s.name} · ${s.desc}` : `${s.name} · 仅适合 ${s.minRatio} 头身以上`;
        }
      });
    } else {
      const activeDetailStyle = state.detailSurfaceStyle === "smooth" ? "smooth" : "planar";
      sWrap.querySelectorAll(":scope > .seg-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.surfaceStyle === activeDetailStyle);
      });
    }
  }

  // Head size fine-tune & skeletal/muscle surface relief sliders
  const fineRow = document.getElementById("mannequinFineRow");
  const reliefRow = document.getElementById("bodyReliefRow");
  const lblRelief = document.getElementById("lblBodyRelief");
  const slHeadScale = document.getElementById("slHeadScale");
  const valHeadScale = document.getElementById("valHeadScale");
  const slBodyRelief = document.getElementById("slBodyRelief");
  const valBodyRelief = document.getElementById("valBodyRelief");
  if (fineRow) {
    fineRow.style.display = isMannequin ? "grid" : "none";
    if (isMannequin) {
      const styleDef = resolveStyle(state.surfaceStyle);
      const showRelief = Boolean(styleDef.human || styleDef.muscle);
      if (reliefRow) reliefRow.style.display = showRelief ? "flex" : "none";
      fineRow.classList.toggle("single-col", !showRelief);
      if (lblRelief) {
        if (styleDef.muscle) {
          lblRelief.textContent = "肌肉起伏";
          lblRelief.title = "调节解剖肌肉线条与骨点轮廓的起伏强度";
        } else {
          lblRelief.textContent = "体态起伏";
          lblRelief.title = "调节仿真人体的肌肉体态与轮廓起伏强度";
        }
      }
      const headPct = Math.round((state.headScale - 1.0) * 100);
      if (slHeadScale) slHeadScale.value = String(headPct);
      if (valHeadScale) {
        valHeadScale.textContent = headPct > 0 ? `+${headPct}%` : `${headPct}%`;
      }
      const rPct = Math.round(state.bodyRelief * 100);
      if (slBodyRelief) slBodyRelief.value = String(rPct);
      if (valBodyRelief) valBodyRelief.textContent = `${rPct}%`;
    }
  }
}

let renderedClothInnerKind = null;

function applyClothUpdate(partial, opts = {}) {
  state.cloth = scene.setClothState(partial, opts);
  renderClothConfig();
  renderClothControls();
  updateHudButtons();
  if (opts.save !== false) {
    scheduleSaveState(opts.saveDelay || 320);
  }
}

function setClothSubTab(subId, save = true) {
  if (!["presets", "obstacles", "wind"].includes(subId)) return;
  state.clothSub = subId;
  renderClothControls();
  if (save) scheduleSaveState();
}

function renderClothConfig() {
  const sec = document.getElementById("clothConfigSection");
  if (!sec) return;
  const show = state.modelId === "cloth";
  sec.style.display = show ? "flex" : "none";
  if (!show) return;

  const fWrap = document.getElementById("clothFabricGrid");
  if (fWrap && fWrap.querySelectorAll(".seg-btn").length === 0) {
    for (const f of CLOTH_FABRICS) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.fabric = f.id;
      btn.textContent = f.name;
      btn.addEventListener("click", () => {
        applyClothUpdate({ fabric: f.id });
      });
      fWrap.appendChild(btn);
    }
  }
  if (fWrap) {
    fWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.fabric === state.cloth.fabric);
    });
  }

  const sWrap = document.getElementById("clothStyleGrid");
  if (sWrap && sWrap.querySelectorAll(".seg-btn").length === 0) {
    for (const st of CLOTH_STYLES) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.clothStyle = st.id;
      btn.textContent = st.name;
      btn.title = st.desc || st.name;
      btn.addEventListener("click", () => {
        applyClothUpdate({ style: st.id });
      });
      sWrap.appendChild(btn);
    }
  }
  if (sWrap) {
    sWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.clothStyle === state.cloth.style);
    });
  }

  const pWrap = document.getElementById("clothPatternGrid");
  if (pWrap && pWrap.querySelectorAll(".seg-btn").length === 0) {
    for (const p of CLOTH_PATTERNS) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.pattern = p.id;
      btn.textContent = p.name;
      btn.addEventListener("click", () => {
        applyClothUpdate({ pattern: p.id });
      });
      pWrap.appendChild(btn);
    }
  }
  if (pWrap) {
    pWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.pattern === state.cloth.pattern);
    });
  }

  const vWrap = document.getElementById("clothPropVisGrid");
  if (vWrap && vWrap.querySelectorAll(".seg-btn").length === 0) {
    for (const v of CLOTH_PROP_VIS) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.propVis = v.id;
      btn.textContent = v.name;
      btn.title = v.id === "solid"
        ? "实体显示内部与地面遮蔽物"
        : (v.id === "ghost" ? "半透明显示遮蔽物，透视看清顶起关系" : "隐藏遮蔽物（仍保持物理顶起与拖地碰撞）");
      btn.addEventListener("click", () => {
        applyClothUpdate({ propVis: v.id });
      });
      vWrap.appendChild(btn);
    }
  }
  if (vWrap) {
    vWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.propVis === state.cloth.propVis);
    });
  }
}

function renderClothControls() {
  if (state.modelId !== "cloth") return;
  const def = getClothPresetDef(state.cloth.preset);
  const sub = state.clothSub || "presets";

  document.querySelectorAll("#clothSubSeg .tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.clothSub === sub);
  });
  document.querySelectorAll("#poseSub-cloth > .cloth-sub-pane").forEach((p) => {
    p.classList.toggle("active", p.id === "clothSub-" + sub);
  });

  // Sub-tab 1: 8 prototypes + 2 context shape sliders
  const pGrid = document.getElementById("clothPresetGrid");
  if (pGrid && pGrid.querySelectorAll(".tile").length === 0) {
    for (const p of CLOTH_PRESETS) {
      const btn = document.createElement("button");
      btn.className = "tile";
      btn.dataset.clothPreset = p.id;
      btn.textContent = p.short;
      btn.title = `${p.name}（${p.desc}）`;
      btn.addEventListener("click", () => {
        const nextDef = getClothPresetDef(p.id);
        applyClothUpdate(
          {
            preset: nextDef.id,
            p1: nextDef.p1.default,
            p2: nextDef.p2.default,
            innerObstacle: nextDef.defaultInner,
            innerParam: nextDef.defaultInnerParam,
            floorMode: nextDef.defaultFloor,
            floorHeight: nextDef.defaultFloorHeight,
            slack: nextDef.defaultSlack,
            wind: nextDef.defaultWind,
            windAz: nextDef.defaultWindAz,
            gravity: nextDef.defaultGravity,
            frozen: false
          },
          { warmUp: true, resetCam: true }
        );
        setActiveCameraViewChip("threeQuarter");
      });
      pGrid.appendChild(btn);
    }
  }
  if (pGrid) {
    pGrid.querySelectorAll(".tile").forEach((b) => {
      b.classList.toggle("active", b.dataset.clothPreset === state.cloth.preset);
    });
  }

  const lblP1 = document.getElementById("lblClothP1");
  const valP1 = document.getElementById("valClothP1");
  const slP1 = document.getElementById("slClothP1");
  if (lblP1) lblP1.textContent = def.p1.label;
  if (slP1) {
    slP1.min = String(def.p1.min);
    slP1.max = String(def.p1.max);
    slP1.step = String(def.p1.step || 1);
    slP1.value = String(state.cloth.p1);
  }
  if (valP1) valP1.textContent = `${Math.round(state.cloth.p1)}${def.p1.unit}`;

  const lblP2 = document.getElementById("lblClothP2");
  const valP2 = document.getElementById("valClothP2");
  const slP2 = document.getElementById("slClothP2");
  if (lblP2) lblP2.textContent = def.p2.label;
  if (slP2) {
    slP2.min = String(def.p2.min);
    slP2.max = String(def.p2.max);
    slP2.step = String(def.p2.step || 1);
    slP2.value = String(state.cloth.p2);
  }
  if (valP2) valP2.textContent = `${Math.round(state.cloth.p2)}${def.p2.unit}`;

  // Sub-tab 2: Inner Obstacles & Floor/Step Pooling
  const innerWrap = document.getElementById("clothInnerGrid");
  const innerOpts = getClothInnerOptions(def.id);
  if (innerWrap && renderedClothInnerKind !== def.kind) {
    renderedClothInnerKind = def.kind;
    innerWrap.querySelectorAll(".seg-btn").forEach((b) => b.remove());
    for (const opt of innerOpts) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.inner = opt.id;
      btn.textContent = opt.name;
      btn.addEventListener("click", () => {
        const nextDef = getClothInnerDef(state.cloth.preset, opt.id);
        const clampedParam = Math.max(nextDef.paramMin, Math.min(nextDef.paramMax, state.cloth.innerParam));
        const nextParam = opt.id === "stride" && state.cloth.innerObstacle !== "stride" ? 38 : clampedParam;
        applyClothUpdate({ innerObstacle: opt.id, innerParam: nextParam });
      });
      innerWrap.appendChild(btn);
    }
  }
  if (innerWrap) {
    innerWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.inner === state.cloth.innerObstacle);
    });
  }

  const floorWrap = document.getElementById("clothFloorGrid");
  if (floorWrap && floorWrap.querySelectorAll(".seg-btn").length === 0) {
    for (const fm of CLOTH_FLOOR_MODES) {
      const btn = document.createElement("button");
      btn.className = "seg-btn";
      btn.dataset.floor = fm.id;
      btn.textContent = fm.name;
      btn.addEventListener("click", () => {
        applyClothUpdate({ floorMode: fm.id });
      });
      floorWrap.appendChild(btn);
    }
  }
  if (floorWrap) {
    floorWrap.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.floor === state.cloth.floorMode);
    });
  }

  const innerDef = getClothInnerDef(def.id, state.cloth.innerObstacle);
  const rowInner = document.getElementById("rowClothInnerParam");
  const lblInner = document.getElementById("lblClothInnerParam");
  const valInner = document.getElementById("valClothInnerParam");
  const slInner = document.getElementById("slClothInnerParam");
  if (rowInner) rowInner.classList.toggle("is-disabled", !!innerDef.disabled);
  if (lblInner) lblInner.textContent = innerDef.paramLabel;
  if (slInner) {
    slInner.min = String(innerDef.paramMin);
    slInner.max = String(innerDef.paramMax);
    slInner.value = String(state.cloth.innerParam);
  }
  if (valInner) {
    valInner.textContent = innerDef.disabled ? "—" : `${Math.round(state.cloth.innerParam)}${innerDef.paramUnit}`;
  }

  const rowFloorH = document.getElementById("rowClothFloorHeight");
  const slFloorH = document.getElementById("slClothFloorHeight");
  const valFloorH = document.getElementById("valClothFloorHeight");
  const floorDisabled = state.cloth.floorMode === "none";
  if (rowFloorH) rowFloorH.classList.toggle("is-disabled", floorDisabled);
  if (slFloorH) slFloorH.value = String(state.cloth.floorHeight);
  if (valFloorH) valFloorH.textContent = floorDisabled ? "—" : `${Math.round(state.cloth.floorHeight)}%`;

  // Sub-tab 3: Wind, Slack & Gravity
  const slWind = document.getElementById("slClothWind");
  const valWind = document.getElementById("valClothWind");
  if (slWind) slWind.value = String(state.cloth.wind);
  if (valWind) valWind.textContent = `${Math.round(state.cloth.wind)}%`;

  const slWindAz = document.getElementById("slClothWindAz");
  const valWindAz = document.getElementById("valClothWindAz");
  if (slWindAz) slWindAz.value = String(state.cloth.windAz);
  if (valWindAz) valWindAz.textContent = `${Math.round(state.cloth.windAz)}°`;

  const slSlack = document.getElementById("slClothSlack");
  const valSlack = document.getElementById("valClothSlack");
  if (slSlack) slSlack.value = String(state.cloth.slack);
  if (valSlack) valSlack.textContent = `${Math.round(state.cloth.slack)}%`;

  const slGrav = document.getElementById("slClothGravity");
  const valGrav = document.getElementById("valClothGravity");
  if (slGrav) slGrav.value = String(state.cloth.gravity);
  if (valGrav) valGrav.textContent = `${Math.round(state.cloth.gravity)}%`;
}

// ---- Pane 4: Stamp & Export Settings + Document Status ----

function resolvePrimaryStampLabel() {
  if (state.stamp.outputMode === "download") {
    return "下载透明 PNG";
  }
  if (!docStatus || !docStatus.ok) {
    return "下载透明 PNG";
  }
  if (docStatus.stampImageSupported === false && !docStatus.canPixelWrite) {
    return "保存透明 PNG";
  }
  if (state.stamp.passMode === "multipass") {
    const cnt = (state.stamp.passes && state.stamp.passes.length) || 5;
    return `导出 ${cnt} 通道图层组`;
  }
  return "导出到画布";
}

function isLegacyStampFallback() {
  return (
    state.stamp.outputMode !== "download" &&
    !!(docStatus && docStatus.ok && docStatus.stampImageSupported === false && !docStatus.canPixelWrite)
  );
}

function syncStampFieldVisibility() {
  const showLayerOpts = state.stamp.outputMode !== "download" && !isLegacyStampFallback();
  const exportOpts = document.getElementById("stampExportOptions");
  if (exportOpts) exportOpts.style.display = showLayerOpts ? "flex" : "none";
  const passChecks = document.getElementById("multiPassChecks");
  if (passChecks) {
    passChecks.style.display = (showLayerOpts && state.stamp.passMode === "multipass") ? "flex" : "none";
  }
  const rowAuto = document.getElementById("rowAutoTransform");
  if (rowAuto) rowAuto.style.display = showLayerOpts ? "flex" : "none";
  const switchesWrap = document.getElementById("stampSwitches");
  if (switchesWrap) switchesWrap.classList.toggle("stamp-switches--single", !showLayerOpts);
}

function resolveExportSpec() {
  const hasHost = !!(window.reverie && typeof window.reverie.invokeAsync === "function");
  const hasDoc = !!(docStatus && docStatus.ok && docStatus.width > 0 && docStatus.height > 0);
  const rawMode = state.stamp.aspect || "viewport";

  let targetAspect = null;
  let aspectLabel = "视口";
  let effectiveMode = rawMode;

  if (rawMode === "3:4") {
    targetAspect = 3 / 4;
    aspectLabel = "3:4";
  } else if (rawMode === "1:1") {
    targetAspect = 1;
    aspectLabel = "1:1";
  } else if (rawMode === "4:3") {
    targetAspect = 4 / 3;
    aspectLabel = "4:3";
  } else if (rawMode === "canvas") {
    if (hasDoc) {
      targetAspect = docStatus.width / docStatus.height;
      aspectLabel = "画布比例";
    } else {
      effectiveMode = "viewport";
      targetAspect = null;
      aspectLabel = "视口";
    }
  }

  const frameRect = scene.computeSafeFrameRect(targetAspect);
  const willWriteCanvas =
    hasHost &&
    hasDoc &&
    state.stamp.outputMode !== "download" &&
    !(docStatus.stampImageSupported === false && !docStatus.canPixelWrite);

  let width = 1024;
  let height = 1024;
  if (willWriteCanvas) {
    const r = computeStampRect(docStatus.width, docStatus.height, frameRect.aspect, state.stamp.res);
    width = r.width;
    height = r.height;
  } else {
    const sz = computeExportSize(frameRect.aspect, state.stamp.res);
    width = sz.width;
    height = sz.height;
  }

  return {
    mode: effectiveMode,
    targetAspect,
    aspectLabel,
    frameRect,
    width,
    height,
    willWriteCanvas
  };
}

let lastViewfinderCache = {
  isFull: null,
  x: null,
  y: null,
  w: null,
  h: null,
  badgeText: "",
  badgeTop: null
};

function updateExportViewfinder() {
  const spec = resolveExportSpec();
  const boxEl = document.getElementById("exportFrameBox");
  const badgeEl = document.getElementById("exportFrameBadge");
  if (boxEl) {
    const fr = spec.frameRect;
    const nextIsFull = !!fr.isFullViewport;
    const nextX = Math.round(fr.x);
    const nextY = Math.round(fr.y);
    const nextW = Math.max(1, Math.round(fr.width));
    const nextH = Math.max(1, Math.round(fr.height));
    if (lastViewfinderCache.isFull !== nextIsFull) {
      boxEl.classList.toggle("is-full-viewport", nextIsFull);
      lastViewfinderCache.isFull = nextIsFull;
    }
    if (lastViewfinderCache.x !== nextX) {
      boxEl.style.left = `${nextX}px`;
      lastViewfinderCache.x = nextX;
    }
    if (lastViewfinderCache.y !== nextY) {
      boxEl.style.top = `${nextY}px`;
      lastViewfinderCache.y = nextY;
    }
    if (lastViewfinderCache.w !== nextW) {
      boxEl.style.width = `${nextW}px`;
      lastViewfinderCache.w = nextW;
    }
    if (lastViewfinderCache.h !== nextH) {
      boxEl.style.height = `${nextH}px`;
      lastViewfinderCache.h = nextH;
    }
    if (badgeEl) {
      const nextBadgeText = `${spec.width}×${spec.height} · ${spec.aspectLabel}${state.stamp.includeGrid ? " · 网格" : ""}`;
      if (lastViewfinderCache.badgeText !== nextBadgeText) {
        badgeEl.textContent = nextBadgeText;
        lastViewfinderCache.badgeText = nextBadgeText;
      }
      const nextBadgeTop = Math.round(fr.y < 32 ? Math.min(Math.max(4, fr.height - 22), 35 - fr.y) : 5);
      if (lastViewfinderCache.badgeTop !== nextBadgeTop) {
        badgeEl.style.top = `${nextBadgeTop}px`;
        lastViewfinderCache.badgeTop = nextBadgeTop;
      }
    }
  }
}

function setExportPreviewOpen(open) {
  exportPreviewOpen = !!open;
  if (exportPreviewOpen) {
    if (hudHelpOpen) setHudHelpOpen(false);
    if (overlaysMenuOpen) setOverlaysMenuOpen(false);
    if (extModalOpen && !extModalBusy) setExtModalOpen(false);
  }
  const overlay = document.getElementById("exportPreviewOverlay");
  if (overlay) {
    overlay.classList.toggle("open", exportPreviewOpen);
    overlay.setAttribute("aria-hidden", exportPreviewOpen ? "false" : "true");
  }
}

function openExportPreview() {
  if (isBusy) return;
  const spec = resolveExportSpec();
  let dataUrl = "";
  try {
    const offscreen = scene.captureTransparentCanvas(
      spec.width,
      spec.height,
      !!state.stamp.includeGrid,
      { zoomMul: spec.frameRect.zoomMul, sobelInk: !!state.stamp.sobelInk }
    );
    dataUrl = offscreen.toDataURL("image/png");
  } catch (e) {
    showToast("生成预览失败：" + String(e), 2200);
    return;
  }

  const imgEl = document.getElementById("exportPreviewImg");
  if (imgEl) {
    imgEl.src = dataUrl;
    imgEl.style.opacity = spec.willWriteCanvas ? String(state.stamp.opacity / 100) : "1";
  }

  const ratioEl = document.getElementById("exportPreviewRatio");
  if (ratioEl) ratioEl.textContent = spec.aspectLabel;

  const metaEl = document.getElementById("exportPreviewMeta");
  if (metaEl) {
    const focalMm = Math.round(scene.focalMm || FOCAL_DEFAULT_MM);
    const rollDeg = Math.round(scene.rollDeg || 0);
    const chips = [
      `${spec.width} × ${spec.height} px`,
      "透明 PNG",
      `${focalMm}mm`
    ];
    if (rollDeg !== 0) {
      chips.push(`倾角 ${rollDeg > 0 ? "+" : ""}${rollDeg}°`);
    }
    if (spec.willWriteCanvas) {
      chips.push(`不透明度 ${state.stamp.opacity}%`);
    }
    chips.push(state.stamp.includeGrid ? "含地面网格" : "无网格");
    metaEl.innerHTML = "";
    for (const text of chips) {
      const span = document.createElement("span");
      span.className = "export-spec-chip";
      span.textContent = text;
      metaEl.appendChild(span);
    }
  }

  const confirmBtn = document.getElementById("btnExportPreviewConfirm");
  if (confirmBtn) {
    confirmBtn.textContent = resolvePrimaryStampLabel();
  }

  setExportPreviewOpen(true);
}

function updateStampStatusUI() {
  const sizeText = document.getElementById("docSizeText");
  const modeHint = document.getElementById("docModeHint");
  const primaryLabel = document.getElementById("primaryStampLabel");
  const isDownload = state.stamp.outputMode === "download";

  syncStampFieldVisibility();

  if (!docStatus || !docStatus.ok) {
    sizeText.classList.remove("warn");
    sizeText.textContent = "独立预览";
    sizeText.title = "未检测到 ReveriePaint 宿主画布";
    modeHint.classList.remove("warn", "warn-box");
    modeHint.textContent = isDownload
      ? "离屏渲染透明背景 PNG 并下载到本地"
      : "未连接画布，点击下方按钮将下载透明 PNG";
    if (!isBusy) primaryLabel.textContent = resolvePrimaryStampLabel();
    updateExportViewfinder();
    return;
  }

  const mp = (docStatus.pixels / 1_000_000).toFixed(2);
  sizeText.textContent = `${docStatus.width}×${docStatus.height}`;
  sizeText.title = `${docStatus.width} × ${docStatus.height} px (${mp}M px)`;

  if (isDownload) {
    sizeText.classList.remove("warn");
    modeHint.classList.remove("warn", "warn-box");
    modeHint.textContent = "渲染透明背景图片并保存";
  } else if (docStatus.stampImageSupported === true) {
    sizeText.classList.remove("warn");
    modeHint.classList.remove("warn", "warn-box");
    modeHint.textContent = docStatus.canPixelWrite
      ? "直接创建新参考图层"
      : `大画布直写已就绪 (${mp}M px · 单张 ≤2048px)`;
  } else if (docStatus.stampImageSupported === false && !docStatus.canPixelWrite) {
    sizeText.classList.add("warn");
    modeHint.classList.add("warn", "warn-box");
    modeHint.textContent = `画布超 4M 像素 (${mp}M)，旧版宿主不支持直写图层，将保存为透明 PNG`;
  } else if (docStatus.stampImageSupported === false) {
    sizeText.classList.remove("warn");
    modeHint.classList.remove("warn", "warn-box");
    modeHint.textContent = "兼容模式 (pixels.write)，支持透明直写新图层";
  } else {
    sizeText.classList.remove("warn");
    modeHint.classList.remove("warn", "warn-box");
    modeHint.textContent = "支持透明直写新图层并自动切换原生变换工具";
  }

  if (!isBusy) {
    primaryLabel.textContent = resolvePrimaryStampLabel();
  }
  updateExportViewfinder();
}

function renderStampControls() {
  document.querySelectorAll("#stampModeSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === state.stamp.outputMode);
  });

  const hasDoc = !!(docStatus && docStatus.ok && docStatus.width > 0 && docStatus.height > 0);
  const effectiveAspect = state.stamp.aspect === "canvas" && !hasDoc ? "viewport" : (state.stamp.aspect || "viewport");
  document.querySelectorAll("#aspectGrid .seg-btn").forEach((b) => {
    const isCanvasBtn = b.dataset.aspect === "canvas";
    b.classList.toggle("is-disabled", isCanvasBtn && !hasDoc);
    b.classList.toggle("active", b.dataset.aspect === effectiveAspect);
    if (isCanvasBtn) {
      b.title = hasDoc
        ? `按当前画布比例 (${docStatus.width}×${docStatus.height}) 取景`
        : "连接画布后可按画布比例取景";
    }
  });

  syncStampFieldVisibility();

  document.getElementById("inputLayerName").value = state.stamp.layerName;
  document.getElementById("slStampOpacity").value = String(state.stamp.opacity);
  document.getElementById("valStampOpacity").textContent = `${state.stamp.opacity}%`;

  const dotsWrap = document.getElementById("colorLabelDots");
  if (dotsWrap && dotsWrap.childElementCount === 0) {
    for (const c of LAYER_COLORS) {
      const dot = document.createElement("button");
      dot.className = "color-dot" + (c.hex ? "" : " is-none");
      dot.dataset.colorId = String(c.id);
      if (c.hex) {
        dot.style.background = c.hex;
      } else {
        dot.textContent = "无";
      }
      dot.title = c.label;
      dot.addEventListener("click", () => {
        state.stamp.colorLabel = c.id;
        renderStampControls();
        scheduleSaveState();
      });
      dotsWrap.appendChild(dot);
    }
  }
  if (dotsWrap) {
    dotsWrap.querySelectorAll(".color-dot").forEach((dot) => {
      dot.classList.toggle("active", Number(dot.dataset.colorId) === state.stamp.colorLabel);
    });
  }

  document.querySelectorAll("#resGrid .seg-btn").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.res) === state.stamp.res);
  });

  document.querySelectorAll("#stampPassModeSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.passMode === (state.stamp.passMode || "single"));
  });
  const activePasses = new Set(state.stamp.passes || ["lineart", "base", "shadow", "rim", "groundShadow"]);
  document.querySelectorAll("#multiPassChecks .pass-chip").forEach((b) => {
    b.classList.toggle("active", activePasses.has(b.dataset.passId));
  });

  document.getElementById("toggleAutoTransform").classList.toggle("on", !!state.stamp.autoTransform);
  document.getElementById("toggleIncludeGrid").classList.toggle("on", !!state.stamp.includeGrid);
  const swSobel = document.getElementById("toggleSobelInkExport");
  if (swSobel) swSobel.classList.toggle("on", !!state.stamp.sobelInk);
  updateStampStatusUI();
}

async function refreshDocStatus(forceProbe = false) {
  docStatus = await queryDocumentStatus({ forceProbe });
  updateStampStatusUI();
}

function syncAllUI() {
  syncHostThemeClass();
  updateHudButtons();
  renderJointHudBar();
  renderPoseTabVisibility();
  renderPoseCategories();
  renderPosePresets();
  renderBodyMapSelection();
  renderJointSliders();
  renderCustomPoses();
  renderLightPresets();
  renderCelPresets();
  renderMatcapPresets();
  syncCelControls();
  syncFocalControl();
  syncRollControl();
  syncLightSliders();
  renderLightSphere();
  syncRenderStylePane();
  syncRenderResetButton();
  renderModelGrid();
  renderMannequinConfig();
  renderClothConfig();
  renderStampControls();
  updateUndoButton();
}

// ---- Wire Global & Static Listeners ----

// Render style switcher (Top-Left HUD)
document.querySelectorAll("#styleSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyRenderStyle(btn.dataset.style, true);
  });
});

// Rendering sub-tabs (着色 / 布光 / 镜头)
document.querySelectorAll("#renderSubSeg .tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    setRenderSub(btn.dataset.renderSub, true);
  });
});

const rowToggleCelModeEl = document.getElementById("rowToggleCelMode");
if (rowToggleCelModeEl) {
  rowToggleCelModeEl.addEventListener("click", () => {
    if (state.renderStyle === "cel") {
      const fallback = (lastNonCelStyle === "original" && state.modelId !== "external")
        ? "clay"
        : (lastNonCelStyle || "clay");
      applyRenderStyle(fallback, true);
    } else {
      applyRenderStyle("cel", true);
    }
  });
}

// Cel-shading (三渲二) sliders + click-to-reset readouts
(function bindCelSliders() {
  const bind = (slId, valId, key, toCfg, defVal) => {
    const sl = document.getElementById(slId);
    const valEl = document.getElementById(valId);
    if (!sl) return;
    sl.addEventListener("input", () => {
      state.cel = scene.setCelConfig({ [key]: toCfg(Number(sl.value)) });
      ensureCelModeActive();
      syncCelControls();
      syncRenderResetButton();
    });
    sl.addEventListener("change", () => scheduleSaveState());
    const resetFn = () => {
      state.cel = scene.setCelConfig({ [key]: defVal });
      ensureCelModeActive();
      syncCelControls();
      syncRenderResetButton();
      scheduleSaveState();
    };
    sl.addEventListener("dblclick", resetFn);
    if (valEl) valEl.addEventListener("click", resetFn);
  };
  bind("slCelOutline", "valCelOutline", "outline", (v) => v, DEFAULT_CEL_CONFIG.outline);
  bind("slCelShift", "valCelShift", "shadowShift", (v) => v / 100, DEFAULT_CEL_CONFIG.shadowShift);
  bind("slCelRim", "valCelRim", "rim", (v) => v / 100, DEFAULT_CEL_CONFIG.rim);
  bind("slCelDeep", "valCelDeep", "deepShadow", (v) => v / 100, DEFAULT_CEL_CONFIG.deepShadow);
})();

const btnResetRenderSubEl = document.getElementById("btnResetRenderSub");
if (btnResetRenderSubEl) {
  btnResetRenderSubEl.addEventListener("click", () => {
    if (state.renderSub === "light") {
      const def = LIGHT_PRESETS[0];
      state.lightPresetId = def.id;
      state.lighting = {
        keyAz: def.keyAz,
        keyEl: def.keyEl,
        keyInt: def.keyInt,
        keyColor: def.keyColor || "#fff8ef",
        rimAz: def.rimAz,
        rimInt: def.rimInt,
        rimColor: def.rimColor || "#a8c7e4",
        ambInt: def.ambInt
      };
      scene.setLighting(state.lighting);
      syncLightPresetActive();
      syncLightSliders();
      renderLightSphere();
      updateHudButtons();
      scheduleSaveState();
      showToast("已恢复伦勃朗默认布光", 1000);
    } else if (state.renderSub === "lens") {
      animateFocalTo(FOCAL_DEFAULT_MM, 260);
      animateRollTo(0, 240);
      showToast("已恢复 50mm 水平标准镜头", 1000);
    } else if (state.renderStyle === "matcap") {
      state.matcapPreset = scene.setMatcapPreset("plaster");
      syncRenderStylePane();
      syncRenderResetButton();
      scheduleSaveState();
      showToast("已恢复石膏灰雕塑球", 1000);
    } else if (state.renderStyle === "cel") {
      state.cel = scene.setCelConfig({ ...DEFAULT_CEL_CONFIG });
      syncCelControls();
      syncRenderResetButton();
      scheduleSaveState();
      showToast("已恢复三渲二默认参数", 1000);
    }
  });
}

// Top-right HUD capsule, Overlays popover & "?" Help Guide
const btnOverlaysMenuEl = document.getElementById("btnOverlaysMenu");
if (btnOverlaysMenuEl) {
  btnOverlaysMenuEl.addEventListener("click", (e) => {
    e.stopPropagation();
    setOverlaysMenuOpen(!overlaysMenuOpen);
  });
}

const btnHudHelpEl = document.getElementById("btnHudHelp");
if (btnHudHelpEl) {
  btnHudHelpEl.addEventListener("click", (e) => {
    e.stopPropagation();
    setHudHelpOpen(!hudHelpOpen);
  });
}

const btnCloseHudHelpEl = document.getElementById("btnCloseHudHelp");
if (btnCloseHudHelpEl) {
  btnCloseHudHelpEl.addEventListener("click", (e) => {
    e.stopPropagation();
    setHudHelpOpen(false);
  });
}

const hudHelpOverlayEl = document.getElementById("hudHelpOverlay");
if (hudHelpOverlayEl) {
  hudHelpOverlayEl.addEventListener("click", (e) => {
    if (e.target === hudHelpOverlayEl) {
      setHudHelpOpen(false);
    }
  });
}

document.addEventListener("pointerdown", (e) => {
  if (overlaysMenuOpen) {
    const pop = document.getElementById("hudOverlaysPopover");
    const btn = document.getElementById("btnOverlaysMenu");
    if (pop && !pop.contains(e.target) && btn && !btn.contains(e.target)) {
      setOverlaysMenuOpen(false);
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (exportPreviewOpen) setExportPreviewOpen(false);
    if (extModalOpen && !extModalBusy) setExtModalOpen(false);
    if (hudHelpOpen) setHudHelpOpen(false);
    if (overlaysMenuOpen) setOverlaysMenuOpen(false);
    if (poseBlendState.active) setPoseBlendActive(false);
    return;
  }
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;

  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) {
      const btn = document.getElementById("btnUndoPose");
      if (btn && !btn.disabled && state.modelId === "mannequin") {
        e.preventDefault();
        btn.click();
      }
      return;
    }
    if ((k === "z" && e.shiftKey) || k === "y") {
      const btn = document.getElementById("btnRedoPose");
      if (btn && !btn.disabled && state.modelId === "mannequin") {
        e.preventDefault();
        btn.click();
      }
      return;
    }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const k = e.key.toLowerCase();
  if (k === "m" && state.modelId === "mannequin") {
    const btn = document.getElementById("btnMirrorPose");
    if (btn) btn.click();
  } else if (k === "g" && state.modelId === "mannequin") {
    const btn = document.getElementById("btnSnapFloor");
    if (btn) btn.click();
  } else if (k === "l") {
    const btn = document.getElementById("btnLockView");
    if (btn) btn.click();
  } else if (k >= "1" && k <= "6" && !state.viewLocked) {
    const views = ["front", "threeQuarter", "side", "back", "top", "low"];
    const viewId = views[Number(k) - 1];
    if (viewId) {
      cancelFocalAnimation();
      cancelRollAnimation();
      scene.setCameraView(viewId, true);
      setActiveCameraViewChip(viewId);
      setActiveShotChip("full");
      scheduleSaveState(340);
    }
  }
});

document.getElementById("btnLockView").addEventListener("click", () => {
  state.viewLocked = !state.viewLocked;
  scene.setViewLocked(state.viewLocked);
  updateHudButtons();
  showToast(state.viewLocked ? "视角已锁定" : "视角已解锁", 1100);
  scheduleSaveState();
});

const ovRowGridEl = document.getElementById("ovRowGrid");
if (ovRowGridEl) {
  ovRowGridEl.addEventListener("click", () => {
    state.showGrid = !state.showGrid;
    scene.setShowGrid(state.showGrid);
    updateHudButtons();
    scheduleSaveState();
  });
}

const ovRowComEl = document.getElementById("ovRowCom");
if (ovRowComEl) {
  ovRowComEl.addEventListener("click", () => {
    state.showCom = !state.showCom;
    scene.setShowCom(state.showCom);
    updateHudButtons();
    scheduleSaveState();
  });
}

const ovRowContactEl = document.getElementById("ovRowContact");
if (ovRowContactEl) {
  ovRowContactEl.addEventListener("click", () => {
    state.showGroundContact = !state.showGroundContact;
    scene.setShowGroundContact(state.showGroundContact);
    updateHudButtons();
    scheduleSaveState();
  });
}

const ovRowGroundShadowEl = document.getElementById("ovRowGroundShadow");
if (ovRowGroundShadowEl) {
  ovRowGroundShadowEl.addEventListener("click", () => {
    state.showGroundShadow = !state.showGroundShadow;
    scene.setShowGroundShadow(state.showGroundShadow);
    updateHudButtons();
    scheduleSaveState();
  });
}

const ovRowMirrorSyncEl = document.getElementById("ovRowMirrorSync");
if (ovRowMirrorSyncEl) {
  ovRowMirrorSyncEl.addEventListener("click", () => {
    state.autoMirrorSync = !state.autoMirrorSync;
    scene.setCanvasMirror(Boolean(state.autoMirrorSync && hostCanvasMirrored));
    updateHudButtons();
    showToast(state.autoMirrorSync ? "已开启跟随画布水平镜像" : "已关闭画布镜像联动", 1100);
    scheduleSaveState();
  });
}

const btnCamUndoEl = document.getElementById("btnCamUndo");
if (btnCamUndoEl) {
  btnCamUndoEl.addEventListener("click", () => {
    if (state.viewLocked) {
      showToast("视角已锁定", 1000);
      return;
    }
    if (scene.undoCamera()) {
      setActiveCameraViewChip(null);
      setActiveShotChip(null);
      syncFocalControl();
      syncRollControl();
      updateCamUndoButton();
      scheduleSaveState();
    }
  });
}

const btnSyncPerspGuideEl = document.getElementById("btnSyncPerspGuide");
if (btnSyncPerspGuideEl) {
  btnSyncPerspGuideEl.addEventListener("click", () => {
    pushPerspectiveGuideToHost(false);
  });
}

const btnPullPerspGuideEl = document.getElementById("btnPullPerspGuide");
if (btnPullPerspGuideEl) {
  btnPullPerspGuideEl.addEventListener("click", () => {
    pullPerspectiveGuideFromHost(false);
  });
}

const rowAutoGuideSyncEl = document.getElementById("rowAutoGuideSync");
if (rowAutoGuideSyncEl) {
  rowAutoGuideSyncEl.addEventListener("click", () => {
    state.autoGuideSync = !state.autoGuideSync;
    updateHudButtons();
    if (state.autoGuideSync) {
      pushPerspectiveGuideToHost(false);
    } else {
      showToast("已关闭透视线自动联动", 1100);
    }
    scheduleSaveState();
  });
}

const ovRowClothCreaseEl = document.getElementById("ovRowClothCrease");
if (ovRowClothCreaseEl) {
  ovRowClothCreaseEl.addEventListener("click", () => {
    applyClothUpdate({ showCrease: !state.cloth.showCrease });
  });
}

document.getElementById("btnToggleIk").addEventListener("click", () => {
  state.ikMode = !state.ikMode;
  scene.setIkMode(state.ikMode);
  updateHudButtons();
  showToast(state.ikMode ? "已开启 IK 拉拽：直接拖手脚控点即可摆姿" : "已切回关节旋转模式", 1400);
  scheduleSaveState();
});

document.getElementById("btnLookAtCam").addEventListener("click", () => {
  if (state.modelId !== "mannequin") return;
  pushPoseUndo();
  const updated = scene.lookAtCamera();
  if (!updated) return;
  state.activePoseId = "custom";
  state.poseMirrored = false;
  state.pose.spine = updated.spine;
  state.pose.chest = updated.chest;
  state.pose.head = updated.head;
  syncPosePresetActive();
  renderPoseMorphControls();
  renderJointSliders();
  showToast("已将视线转向当前镜头", 1100);
  scheduleSaveState();
});

function toggleClothFrozen() {
  const nextFrozen = !state.cloth.frozen;
  applyClothUpdate({ frozen: nextFrozen });
  showToast(nextFrozen ? "已冻结布料，可随时临摹或落图" : "已恢复物理模拟", 1200);
}

document.getElementById("btnToggleClothFreeze").addEventListener("click", toggleClothFrozen);

const btnPrimToLightEl = document.getElementById("btnPrimToLight");
if (btnPrimToLightEl) {
  btnPrimToLightEl.addEventListener("click", () => setActiveTab("light", false, true));
}

const slPrimScaleEl = document.getElementById("slPrimScale");
const valPrimScaleEl = document.getElementById("valPrimScale");
if (slPrimScaleEl) {
  const applyScale = (val, save = false) => {
    state.primitiveTransform = scene.setPrimitiveTransform({ scale: val });
    syncPrimitiveTransformControls();
    if (save) scheduleSaveState();
  };
  slPrimScaleEl.addEventListener("input", () => applyScale(Number(slPrimScaleEl.value), false));
  slPrimScaleEl.addEventListener("change", () => scheduleSaveState());
  slPrimScaleEl.addEventListener("dblclick", () => applyScale(1, true));
  if (valPrimScaleEl) {
    valPrimScaleEl.addEventListener("click", () => applyScale(1, true));
  }
}

const slPrimRotYEl = document.getElementById("slPrimRotY");
const valPrimRotYEl = document.getElementById("valPrimRotY");
if (slPrimRotYEl) {
  const applyRotY = (val, save = false) => {
    state.primitiveTransform = scene.setPrimitiveTransform({ rotY: val });
    syncPrimitiveTransformControls();
    if (save) scheduleSaveState();
  };
  slPrimRotYEl.addEventListener("input", () => applyRotY(Number(slPrimRotYEl.value), false));
  slPrimRotYEl.addEventListener("change", () => scheduleSaveState());
  slPrimRotYEl.addEventListener("dblclick", () => applyRotY(0, true));
  if (valPrimRotYEl) {
    valPrimRotYEl.addEventListener("click", () => applyRotY(0, true));
  }
}

const btnPrimResetXformEl = document.getElementById("btnPrimResetXform");
if (btnPrimResetXformEl) {
  btnPrimResetXformEl.addEventListener("click", () => {
    state.primitiveTransform = scene.resetPrimitiveTransform();
    syncPrimitiveTransformControls();
    scheduleSaveState();
    showToast("已恢复几何体默认缩放与朝向", 950);
  });
}

const btnEmptyToLightEl = document.getElementById("btnEmptyToLight");
if (btnEmptyToLightEl) {
  btnEmptyToLightEl.addEventListener("click", () => setActiveTab("light", false, true));
}

document.getElementById("btnClothGust").addEventListener("click", () => {
  scene.triggerClothGust();
  state.cloth = scene.getClothState();
  renderClothControls();
  updateHudButtons();
  showToast("已施加随机阵风扰动", 1000);
});

document.getElementById("btnClothReset").addEventListener("click", () => {
  const def = getClothPresetDef(state.cloth.preset);
  applyClothUpdate(
    {
      p1: def.p1.default,
      p2: def.p2.default,
      innerObstacle: def.defaultInner,
      innerParam: def.defaultInnerParam,
      floorMode: def.defaultFloor,
      floorHeight: def.defaultFloorHeight,
      slack: def.defaultSlack,
      wind: def.defaultWind,
      windAz: def.defaultWindAz,
      gravity: def.defaultGravity,
      frozen: false
    },
    { forceRebuild: true, warmUp: true }
  );
  showToast(`已重抛「${def.name}」并恢复默认`, 1100);
});

document.querySelectorAll("#clothSubSeg .tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    setClothSubTab(btn.dataset.clothSub, true);
  });
});

function bindClothRange(sliderId, valId, key, getDefaultFn) {
  const sl = document.getElementById(sliderId);
  const valEl = document.getElementById(valId);
  if (!sl) return;

  const commit = (nextVal, save) => {
    applyClothUpdate({ [key]: Number(nextVal) }, { save, warmUp: true });
  };

  sl.addEventListener("input", () => {
    commit(sl.value, false);
  });
  sl.addEventListener("change", () => {
    commit(sl.value, true);
  });

  const resetToDefault = () => {
    const defVal = getDefaultFn(getClothPresetDef(state.cloth.preset));
    commit(defVal, true);
  };
  sl.addEventListener("dblclick", resetToDefault);
  if (valEl) {
    valEl.addEventListener("click", resetToDefault);
  }
}

bindClothRange("slClothP1", "valClothP1", "p1", (d) => d.p1.default);
bindClothRange("slClothP2", "valClothP2", "p2", (d) => d.p2.default);
bindClothRange("slClothInnerParam", "valClothInnerParam", "innerParam", (d) => d.defaultInnerParam);
bindClothRange("slClothFloorHeight", "valClothFloorHeight", "floorHeight", (d) => d.defaultFloorHeight);
bindClothRange("slClothWind", "valClothWind", "wind", (d) => d.defaultWind);
bindClothRange("slClothWindAz", "valClothWindAz", "windAz", (d) => d.defaultWindAz);
bindClothRange("slClothSlack", "valClothSlack", "slack", (d) => d.defaultSlack);
bindClothRange("slClothGravity", "valClothGravity", "gravity", (d) => d.defaultGravity);

document.getElementById("btnToggleRefMode").addEventListener("click", () => {
  applyUiMode(state.uiMode === "reference" ? "workshop" : "reference", true);
});

// Active joint HUD quick actions
document.getElementById("hudJointName").addEventListener("click", () => {
  setActiveTab("pose", false, true);
  setPoseSub("joints", true);
});

document.getElementById("btnHudResetJoint").addEventListener("click", resetSelectedJoint);

document.getElementById("btnHudDeselectJoint").addEventListener("click", () => {
  state.selectedJointId = null;
  scene.setSelectedJoint(null);
  renderJointHudBar();
  renderBodyMapSelection();
  renderJointSliders();
});

function setActiveCameraViewChip(viewId) {
  document.querySelectorAll("#cameraAngles .seg-btn").forEach((b) => {
    b.classList.toggle("active", !!viewId && b.dataset.view === viewId);
  });
}

function setActiveShotChip(shotId) {
  document.querySelectorAll("#lensShotSeg .seg-btn").forEach((b) => {
    b.classList.toggle("active", !!shotId && b.dataset.shot === shotId);
  });
}

// Camera angle shortcuts & reset & drawer collapse
document.querySelectorAll("#cameraAngles .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.viewLocked) {
      showToast("视角已锁定", 1000);
      return;
    }
    cancelFocalAnimation();
    cancelRollAnimation();
    scene.setCameraView(btn.dataset.view, true);
    setActiveCameraViewChip(btn.dataset.view);
    setActiveShotChip("full");
    scheduleSaveState(340);
  });
});

document.getElementById("btnResetCam").addEventListener("click", () => {
  if (state.viewLocked) {
    showToast("请先解锁视角", 1000);
    return;
  }
  cancelFocalAnimation();
  cancelRollAnimation();
  scene.resetCamera(true);
  setActiveCameraViewChip("threeQuarter");
  setActiveShotChip("full");
  scheduleSaveState(340);
});

document.getElementById("btnToggleDrawer").addEventListener("click", () => {
  state.drawerCollapsed = !state.drawerCollapsed;
  applyDrawerState(true);
});

// Bottom dock tabs
document.querySelectorAll("#dockTabs .dock-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    setActiveTab(btn.dataset.tab, true, true);
  });
});

// Pose sub-tabs & toolbar actions
document.querySelectorAll("#poseSubSeg .tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setPoseSub(btn.dataset.sub, true));
});

document.getElementById("btnRandomPose").addEventListener("click", () => {
  pushPoseUndo();
  const gen = generateRandomPose(state.poseCat);
  state.activePoseId = "random";
  state.poseMirrored = false;
  state.pose = gen.pose;
  state.extremities = normalizeExtremities(gen.extremities);
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  renderPosePresets();
  renderExtremityControls();
  renderCustomPoses();
  renderJointSliders();
  showToast(`随机姿态：${gen.label}`, 1200);
  scheduleSaveState();
});

document.getElementById("btnUndoPose").addEventListener("click", () => {
  const prev = poseUndoStack.pop();
  if (!prev) return;
  poseRedoStack.push(capturePoseUndoSnapshot());
  if (poseRedoStack.length > MAX_UNDO) poseRedoStack.shift();
  state.activePoseId = prev.activePoseId;
  state.poseMirrored = !!prev.poseMirrored;
  state.poseControls = normalizePoseControlValues(state.activePoseId, prev.poseControls);
  state.pose = normalizePose(prev.pose);
  if (prev.extremities) state.extremities = normalizeExtremities(prev.extremities);
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  renderPosePresets();
  renderExtremityControls();
  renderCustomPoses();
  renderJointSliders();
  updateUndoButton();
  scheduleSaveState();
});

const btnRedoPoseEl = document.getElementById("btnRedoPose");
if (btnRedoPoseEl) {
  btnRedoPoseEl.addEventListener("click", () => {
    const next = poseRedoStack.pop();
    if (!next) return;
    poseUndoStack.push(capturePoseUndoSnapshot());
    if (poseUndoStack.length > MAX_UNDO) poseUndoStack.shift();
    state.activePoseId = next.activePoseId;
    state.poseMirrored = !!next.poseMirrored;
    state.poseControls = normalizePoseControlValues(state.activePoseId, next.poseControls);
    state.pose = normalizePose(next.pose);
    if (next.extremities) state.extremities = normalizeExtremities(next.extremities);
    scene.setPose(state.pose);
    scene.setExtremities(state.extremities);
    renderPosePresets();
    renderExtremityControls();
    renderCustomPoses();
    renderJointSliders();
    updateUndoButton();
    scheduleSaveState();
  });
}

const btnSnapFloorEl = document.getElementById("btnSnapFloor");
if (btnSnapFloorEl) {
  btnSnapFloorEl.addEventListener("click", () => {
    if (state.modelId !== "mannequin") return;
    pushPoseUndo();
    const snapped = scene.snapToFloor();
    if (!snapped) return;
    state.pose = snapped;
    state.activePoseId = "custom";
    state.poseMirrored = false;
    syncPosePresetActive();
    renderPoseMorphControls();
    renderJointSliders();
    showToast("已将模型最低点贴齐地面", 1500);
    scheduleSaveState();
  });
}

// Pose search, star filter & A->B SLERP Blend bar wiring
const btnTogglePoseSearchEl = document.getElementById("btnTogglePoseSearch");
const poseSearchBarEl = document.getElementById("poseSearchBar");
const poseSearchInputEl = document.getElementById("poseSearchInput");
const btnFilterFavEl = document.getElementById("btnFilterFav");
const btnClearPoseSearchEl = document.getElementById("btnClearPoseSearch");

if (btnTogglePoseSearchEl && poseSearchBarEl) {
  btnTogglePoseSearchEl.addEventListener("click", () => {
    state.poseSearchOpen = !state.poseSearchOpen;
    poseSearchBarEl.style.display = state.poseSearchOpen ? "flex" : "none";
    btnTogglePoseSearchEl.classList.toggle("active", state.poseSearchOpen);
    if (state.poseSearchOpen && poseSearchInputEl) {
      requestAnimationFrame(() => poseSearchInputEl.focus());
    } else if (!state.poseSearchOpen && (state.poseSearchQuery || state.poseFavOnly)) {
      state.poseSearchQuery = "";
      state.poseFavOnly = false;
      if (poseSearchInputEl) poseSearchInputEl.value = "";
      if (btnFilterFavEl) btnFilterFavEl.classList.remove("active");
      if (btnClearPoseSearchEl) btnClearPoseSearchEl.style.display = "none";
      renderPosePresets();
    }
  });
}

if (poseSearchInputEl) {
  poseSearchInputEl.addEventListener("input", () => {
    state.poseSearchQuery = poseSearchInputEl.value.trim();
    if (btnClearPoseSearchEl) {
      btnClearPoseSearchEl.style.display = (state.poseSearchQuery || state.poseFavOnly) ? "" : "none";
    }
    renderPosePresets();
  });
}

if (btnFilterFavEl) {
  btnFilterFavEl.addEventListener("click", () => {
    state.poseFavOnly = !state.poseFavOnly;
    btnFilterFavEl.classList.toggle("active", state.poseFavOnly);
    if (btnClearPoseSearchEl) {
      btnClearPoseSearchEl.style.display = (state.poseSearchQuery || state.poseFavOnly) ? "" : "none";
    }
    renderPosePresets();
  });
}

if (btnClearPoseSearchEl) {
  btnClearPoseSearchEl.addEventListener("click", () => {
    state.poseSearchQuery = "";
    state.poseFavOnly = false;
    if (poseSearchInputEl) poseSearchInputEl.value = "";
    if (btnFilterFavEl) btnFilterFavEl.classList.remove("active");
    btnClearPoseSearchEl.style.display = "none";
    renderPosePresets();
  });
}

const btnTogglePoseBlendEl = document.getElementById("btnTogglePoseBlend");
if (btnTogglePoseBlendEl) {
  btnTogglePoseBlendEl.addEventListener("click", () => {
    setPoseBlendActive(!poseBlendState.active);
  });
}

const slPoseBlendEl = document.getElementById("slPoseBlend");
const valPoseBlendEl = document.getElementById("valPoseBlend");
if (slPoseBlendEl) {
  slPoseBlendEl.addEventListener("input", () => {
    if (!poseBlendState.active || !poseBlendState.poseA || !poseBlendState.poseB) return;
    const pct = Number(slPoseBlendEl.value) || 0;
    poseBlendState.t = pct / 100;
    if (valPoseBlendEl) valPoseBlendEl.textContent = `${pct}%`;
    state.pose = blendPoses(poseBlendState.poseA, poseBlendState.poseB, poseBlendState.t);
    scene.setPose(state.pose);
  });
}

const btnCommitPoseBlendEl = document.getElementById("btnCommitPoseBlend");
if (btnCommitPoseBlendEl) {
  btnCommitPoseBlendEl.addEventListener("click", () => {
    if (!poseBlendState.active || !poseBlendState.poseA || !poseBlendState.poseB) return;
    // Push original poseA onto undo stack before committing blended result
    poseUndoStack.push({
      activePoseId: state.activePoseId,
      poseControls: { ...state.poseControls },
      poseMirrored: state.poseMirrored,
      pose: compactPose(poseBlendState.poseA),
      extremities: { ...(poseBlendState.extA || state.extremities) }
    });
    if (poseUndoStack.length > MAX_UNDO) poseUndoStack.shift();
    poseRedoStack.length = 0;
    updateUndoButton();

    const finalPose = blendPoses(poseBlendState.poseA, poseBlendState.poseB, poseBlendState.t);
    const nameB = poseBlendState.targetName;
    const pct = Math.round(poseBlendState.t * 100);
    poseBlendState.t = 0; // Prevent setPoseBlendActive(false) from reverting
    setPoseBlendActive(false);

    state.activePoseId = "custom";
    state.poseMirrored = false;
    state.pose = finalPose;
    scene.setPose(state.pose);
    syncPosePresetActive();
    renderPoseMorphControls();
    renderJointSliders();
    scheduleSaveState();
    showToast(`已定格混合姿态 (${pct}% → ${nameB})`, 1300);
  });
}

const btnClosePoseBlendEl = document.getElementById("btnClosePoseBlend");
if (btnClosePoseBlendEl) {
  btnClosePoseBlendEl.addEventListener("click", () => setPoseBlendActive(false));
}

document.getElementById("btnMirrorPose").addEventListener("click", () => {
  pushPoseUndo();
  state.pose = mirrorPose(state.pose);
  state.extremities = mirrorExtremities(state.extremities);
  if (hasPoseControls(state.activePoseId) || getPoseRecommendedCamera(state.activePoseId)) {
    state.poseMirrored = !state.poseMirrored;
  } else {
    state.activePoseId = "custom";
    state.poseMirrored = false;
  }
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  renderPosePresets();
  renderExtremityControls();
  renderJointSliders();
  showToast("已左右镜像", 1000);
  scheduleSaveState();
});

document.getElementById("btnResetPose").addEventListener("click", () => {
  pushPoseUndo();
  state.activePoseId = "apose";
  state.poseMirrored = false;
  state.poseControls = getDefaultPoseControlValues("apose");
  state.pose = normalizePose(POSE_PRESETS.find((p) => p.id === "apose").pose);
  state.extremities = normalizeExtremities(getPoseDefaultExtremities("apose"));
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  renderPosePresets();
  renderExtremityControls();
  renderJointSliders();
  showToast("已重置基准 A 姿", 1000);
  scheduleSaveState();
});

document.querySelectorAll("#poseScopeSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = ["full", "upper", "lower"].includes(btn.dataset.scope) ? btn.dataset.scope : "full";
    if (state.poseScope === next) return;
    state.poseScope = next;
    renderPoseScopeSeg();
    const hint = next === "upper"
      ? "混搭模式：仅套用上半身与手势"
      : (next === "lower" ? "混搭模式：仅套用下半身与脚型" : "已切回全身动作套用");
    showToast(hint, 1300);
    scheduleSaveState();
  });
});

document.getElementById("btnApplyPoseCam").addEventListener("click", () => {
  if (state.viewLocked) {
    showToast("视角已锁定，请先解锁", 1100);
    return;
  }
  const rec = getPoseRecommendedCamera(state.activePoseId);
  if (!rec) return;
  cancelFocalAnimation();
  cancelRollAnimation();
  scene.applyCameraRecipe(rec, state.poseMirrored, true);
  setActiveCameraViewChip(null);
  setActiveShotChip(rec.focus === "bust" || rec.focus === "half" ? rec.focus : "full");
  syncFocalControl();
  showToast(`已切换构图：${rec.hint || "推荐视角"}`, 1300);
  scheduleSaveState(420);
});

document.getElementById("btnToggleMorphTray").addEventListener("click", () => {
  const controls = getPoseControls(state.activePoseId);
  if (!Array.isArray(controls) || controls.length === 0) return;
  state.morphTrayCollapsed = !state.morphTrayCollapsed;
  const tray = document.getElementById("poseMorphTray");
  if (tray) {
    tray.classList.toggle("collapsed", state.morphTrayCollapsed);
  }
  // Defer grid padding update until after the 240ms GPU transform completes -> zero reflow during flight
  syncMorphGridPadding(true, true, controls.length, state.morphTrayCollapsed, true);
  scheduleSaveState();
});

document.getElementById("btnResetPoseMorph").addEventListener("click", () => {
  if (!hasPoseControls(state.activePoseId)) return;
  if (arePoseControlsAtDefault(state.activePoseId, state.poseControls)) return;
  pushPoseUndo();
  state.poseControls = getDefaultPoseControlValues(state.activePoseId);
  applyActivePoseControls();
  renderPoseMorphControls();
  scheduleSaveState();
  showToast("已恢复该动作默认参数", 1000);
});

// Hand / Foot preset panel toggles
document.querySelectorAll("#extPartSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.extPart = btn.dataset.part === "foot" ? "foot" : "hand";
    const g = document.getElementById("extPresetGrid");
    if (g) g.scrollTop = 0;
    renderExtremityControls();
    scheduleSaveState();
  });
});

document.querySelectorAll("#extSideSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.extSide = ["both", "l", "r"].includes(btn.dataset.side) ? btn.dataset.side : "both";
    renderExtremityControls();
    scheduleSaveState();
  });
});

const btnExtSwitchToSmoothEl = document.getElementById("btnExtSwitchToSmooth");
if (btnExtSwitchToSmoothEl) {
  btnExtSwitchToSmoothEl.addEventListener("click", () => {
    if (state.modelId !== "mannequin" || state.surfaceStyle === "smooth") return;
    state.surfaceStyle = "smooth";
    scene.setMannequinConfig({ surfaceStyle: "smooth" }, false);
    renderMannequinConfig();
    renderExtremityControls();
    renderJointSliders();
    showToast("已切至关节人偶", 1100);
    scheduleSaveState();
  });
}

function switchDetailSide(side) {
  const next = side === "l" ? "l" : "r";
  if (state.detailSide === next) return;
  state.detailSide = next;
  scene.setDetailSide(next, state.modelId === "foot");
  scene.setExtremities(state.extremities);
  renderExtremityControls();
  renderMannequinConfig();
  scheduleSaveState();
}

document.querySelectorAll("#detailPoseSideSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchDetailSide(btn.dataset.side));
});

document.querySelectorAll("#detailSideGrid .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchDetailSide(btn.dataset.side));
});

document.getElementById("btnResetDetailPose").addEventListener("click", () => {
  const side = state.detailSide === "l" ? "l" : "r";
  if (state.modelId === "hand") {
    state.extremities[side + "Hand"] = "relax";
    showToast("已重置为自然放松手势", 1000);
  } else if (state.modelId === "foot") {
    state.extremities[side + "Foot"] = "flat";
    showToast("已重置为平踩站立脚型", 1000);
  }
  scene.setExtremities(state.extremities);
  renderExtremityControls();
  scheduleSaveState();
});

document.getElementById("btnResetOneJoint").addEventListener("click", resetSelectedJoint);

// SVG Body Map node clicks
document.querySelectorAll("#bodyMapSvg .bm-node").forEach((node) => {
  node.addEventListener("click", () => {
    const jid = node.dataset.joint;
    if (!JOINT_MAP[jid]) return;
    state.selectedJointId = jid;
    scene.setSelectedJoint(jid);
    renderJointHudBar();
    renderBodyMapSelection();
    renderJointSliders();
    scheduleSaveState();
  });
});

document.getElementById("btnSwitchMannequin").addEventListener("click", () => {
  userPickedModelSinceBoot = true;
  state.modelId = "mannequin";
  if (state.renderStyle === "original") state.renderStyle = "clay";
  scene.setModel("mannequin", true);
  scene.setPose(state.pose);
  scene.setExtremities(state.extremities);
  scene.setSelectedJoint(state.selectedJointId);
  syncAllUI();
  pushHostStatus();
  scheduleSaveState();
});

const btnResetOneExtBoneEl = document.getElementById("btnResetOneExtBone");
if (btnResetOneExtBoneEl) {
  btnResetOneExtBoneEl.addEventListener("click", () => {
    if (!state.selectedExtJointId) return;
    scene.resetExternalBone(state.selectedExtJointId);
    renderExternalPoseControls();
    showToast("已归零当前外部骨骼", 1000);
  });
}

document.getElementById("btnResetExternalPose").addEventListener("click", () => {
  scene.resetExternalPose();
  renderExternalPoseControls();
  showToast("已重置全部外部骨骼", 1100);
});

const btnOpenExtModalEl = document.getElementById("btnOpenExtModal");
if (btnOpenExtModalEl) {
  btnOpenExtModalEl.addEventListener("click", () => setExtModalOpen(true));
}

const btnExtToPoseEl = document.getElementById("btnExtToPose");
if (btnExtToPoseEl) {
  btnExtToPoseEl.addEventListener("click", () => setActiveTab("pose", false, true));
}

const btnExtResetXformEl = document.getElementById("btnExtResetXform");
if (btnExtResetXformEl) {
  btnExtResetXformEl.addEventListener("click", () => {
    scene.resetExternalTransform();
    renderExternalModelSection();
    showToast("已恢复外部模型默认缩放与朝向", 1100);
  });
}

const btnExtDeleteCurEl = document.getElementById("btnExtDeleteCur");
if (btnExtDeleteCurEl) {
  btnExtDeleteCurEl.addEventListener("click", () => {
    const info = scene.getExternalInfo();
    if (!info) return;
    unloadExternalFromScene(info.id);
    const note = info.sourceType === "saved" ? `已退出当前视图（模型库中仍保留）` : `已移除：${info.fileName}`;
    showToast(note, 1400);
  });
}

const slExtScaleEl = document.getElementById("slExtScale");
const valExtScaleEl = document.getElementById("valExtScale");
if (slExtScaleEl) {
  const applyScale = (v, save = false) => {
    scene.setExternalTransform({ scale: v });
    slExtScaleEl.value = String(v);
    if (valExtScaleEl) valExtScaleEl.textContent = `${Number(v).toFixed(2)}×`;
    if (save) scheduleSaveState();
  };
  slExtScaleEl.addEventListener("input", () => applyScale(Number(slExtScaleEl.value), false));
  slExtScaleEl.addEventListener("change", () => scheduleSaveState());
  slExtScaleEl.addEventListener("dblclick", () => applyScale(1, true));
  if (valExtScaleEl) valExtScaleEl.addEventListener("click", () => applyScale(1, true));
}

const slExtRotYEl = document.getElementById("slExtRotY");
const valExtRotYEl = document.getElementById("valExtRotY");
if (slExtRotYEl) {
  const applyRotY = (v, save = false) => {
    scene.setExternalTransform({ rotY: v });
    slExtRotYEl.value = String(Math.round(v));
    if (valExtRotYEl) valExtRotYEl.textContent = `${Math.round(v)}°`;
    if (save) scheduleSaveState();
  };
  slExtRotYEl.addEventListener("input", () => applyRotY(Number(slExtRotYEl.value), false));
  slExtRotYEl.addEventListener("change", () => scheduleSaveState());
  slExtRotYEl.addEventListener("dblclick", () => applyRotY(0, true));
  if (valExtRotYEl) valExtRotYEl.addEventListener("click", () => applyRotY(0, true));
}

document.getElementById("btnSaveCustomPose").addEventListener("click", async () => {
  if (state.customPoses.length >= MAX_CUSTOM_POSES) {
    showToast(`最多保存 ${MAX_CUSTOM_POSES} 组，请先删除旧项`, 1600);
    return;
  }
  const slotId = "u_" + Date.now().toString(36).slice(-6) + "_" + Math.floor(Math.random() * 1296).toString(36);
  const slotName = makeUniquePoseName(state.customPoses, "自定义动作");
  const newSlot = {
    id: slotId,
    name: slotName,
    pose: compactPose(state.pose),
    ext: { ...state.extremities },
    at: Date.now()
  };
  state.customPoses.push(newSlot);
  state.activePoseId = slotId;
  const saveRes = await saveCustomPoseSlot(hostInvoke, newSlot, state.customPoses);
  if (!saveRes.ok) {
    state.customPoses.pop();
    showToast("保存动作失败（存储空间不足）", 1800);
    return;
  }
  renderCustomPoses();
  showToast(`已保存：${slotName}`, 1200);
});

// Continuous head-to-body ratio slider (full 2.8 ~ 8.0, rAF-coalesced rebuild)
const slHeadRatioEl = document.getElementById("slHeadRatio");
let headRatioRaf = 0;
let pendingHeadRatio = null;

function flushHeadRatioUpdate() {
  headRatioRaf = 0;
  if (pendingHeadRatio === null) return;
  const r = pendingHeadRatio;
  pendingHeadRatio = null;
  state.headRatio = r;
  scene.setMannequinConfig({ headRatio: r }, false);
  if (fitStyleToRatio(r)) renderMannequinConfig();
  document.getElementById("proportionReadout").textContent = `${r.toFixed(1)} 头`;
}

slHeadRatioEl.addEventListener("input", () => {
  pendingHeadRatio = Math.round(Number(slHeadRatioEl.value) * 10) / 10;
  if (!headRatioRaf) {
    headRatioRaf = requestAnimationFrame(flushHeadRatioUpdate);
  }
});
slHeadRatioEl.addEventListener("change", () => {
  if (headRatioRaf) {
    cancelAnimationFrame(headRatioRaf);
    flushHeadRatioUpdate();
  }
  renderMannequinConfig();
  pushHostStatus();
  scheduleSaveState();
});

// Head size fine-tune slider (-10% ~ +10%, rAF-coalesced rebuild)
const slHeadScaleEl = document.getElementById("slHeadScale");
const valHeadScaleEl = document.getElementById("valHeadScale");
let headScaleRaf = 0;
let pendingHeadScale = null;

function flushHeadScaleUpdate() {
  headScaleRaf = 0;
  if (pendingHeadScale === null) return;
  const hs = pendingHeadScale;
  pendingHeadScale = null;
  state.headScale = hs;
  scene.setMannequinConfig({ headScale: hs }, false);
  renderMannequinConfig();
}

if (slHeadScaleEl) {
  slHeadScaleEl.addEventListener("input", () => {
    const pct = Math.max(-10, Math.min(10, Math.round(Number(slHeadScaleEl.value) || 0)));
    pendingHeadScale = Math.round((1 + pct / 100) * 100) / 100;
    if (!headScaleRaf) headScaleRaf = requestAnimationFrame(flushHeadScaleUpdate);
  });
  slHeadScaleEl.addEventListener("change", () => {
    if (headScaleRaf) {
      cancelAnimationFrame(headScaleRaf);
      flushHeadScaleUpdate();
    }
    scheduleSaveState();
  });
  slHeadScaleEl.addEventListener("dblclick", () => {
    state.headScale = 1.0;
    scene.setMannequinConfig({ headScale: 1.0 }, false);
    renderMannequinConfig();
    scheduleSaveState();
  });
}
if (valHeadScaleEl) {
  valHeadScaleEl.addEventListener("click", () => {
    if (Math.abs(state.headScale - 1.0) < 0.005) return;
    state.headScale = 1.0;
    scene.setMannequinConfig({ headScale: 1.0 }, false);
    renderMannequinConfig();
    scheduleSaveState();
  });
}

// Skeletal / muscle surface relief slider (0% ~ 100%, in-place GPU-DQS morph on human!)
const slBodyReliefEl = document.getElementById("slBodyRelief");
const valBodyReliefEl = document.getElementById("valBodyRelief");
let bodyReliefRaf = 0;
let pendingBodyRelief = null;

function flushBodyReliefUpdate() {
  bodyReliefRaf = 0;
  if (pendingBodyRelief === null) return;
  const br = pendingBodyRelief;
  pendingBodyRelief = null;
  state.bodyRelief = br;
  scene.setMannequinConfig({ bodyRelief: br }, false);
  renderMannequinConfig();
}

if (slBodyReliefEl) {
  slBodyReliefEl.addEventListener("input", () => {
    pendingBodyRelief = Math.max(0, Math.min(1, Number(slBodyReliefEl.value) / 100));
    if (!bodyReliefRaf) bodyReliefRaf = requestAnimationFrame(flushBodyReliefUpdate);
  });
  slBodyReliefEl.addEventListener("change", () => {
    if (bodyReliefRaf) {
      cancelAnimationFrame(bodyReliefRaf);
      flushBodyReliefUpdate();
    }
    scheduleSaveState();
  });
  slBodyReliefEl.addEventListener("dblclick", () => {
    state.bodyRelief = 0.65;
    scene.setMannequinConfig({ bodyRelief: 0.65 }, false);
    renderMannequinConfig();
    scheduleSaveState();
  });
}
if (valBodyReliefEl) {
  valBodyReliefEl.addEventListener("click", () => {
    if (Math.abs(state.bodyRelief - 0.65) < 0.01) return;
    state.bodyRelief = 0.65;
    scene.setMannequinConfig({ bodyRelief: 0.65 }, false);
    renderMannequinConfig();
    scheduleSaveState();
  });
}

// Continuous logarithmic focal length slider (12mm ~ 300mm) + animated reset to 50mm
const slFocalEl = document.getElementById("slFocal");
if (slFocalEl) {
  slFocalEl.addEventListener("pointerdown", () => cancelFocalAnimation());
  slFocalEl.addEventListener("input", () => {
    cancelFocalAnimation();
    const mm = sliderToFocalMm(slFocalEl.value);
    if (mm !== scene.focalMm) {
      scene.setFocalLength(mm, true);
    }
    syncFocalControl(Number(slFocalEl.value));
  });
  slFocalEl.addEventListener("change", () => scheduleSaveState());
  slFocalEl.addEventListener("dblclick", () => {
    animateFocalTo(FOCAL_DEFAULT_MM);
  });
}

const fovReadoutEl = document.getElementById("fovReadout");
if (fovReadoutEl) {
  fovReadoutEl.addEventListener("click", () => {
    if (Math.round(scene.focalMm) === FOCAL_DEFAULT_MM) return;
    animateFocalTo(FOCAL_DEFAULT_MM);
  });
}

// One-shot framing shortcuts (全身 / 半身 / 胸像)
const SHOT_LABELS = { full: "全身", half: "半身", bust: "胸像" };
document.querySelectorAll("#lensShotSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.viewLocked) {
      showToast("视角已锁定，请先解锁", 1100);
      return;
    }
    const shot = btn.dataset.shot || "full";
    cancelRollAnimation();
    scene.frameShot(shot, true);
    setActiveCameraViewChip(null);
    setActiveShotChip(shot);
    showToast(`已取景：${SHOT_LABELS[shot] || shot}`, 900);
    scheduleSaveState(380);
  });
});

// Camera Dutch tilt / roll slider (-35° ~ +35°)
const slCamRollEl = document.getElementById("slCamRoll");
const valCamRollEl = document.getElementById("valCamRoll");
if (slCamRollEl) {
  const applyRoll = (deg, save) => {
    if (state.viewLocked) {
      slCamRollEl.value = String(Math.round(scene.rollDeg || 0));
      showToast("视角已锁定，请先解锁", 1100);
      return;
    }
    cancelRollAnimation();
    scene.setCameraRoll(deg);
    syncRollControl();
    if (save) scheduleSaveState();
  };
  slCamRollEl.addEventListener("input", () => applyRoll(Number(slCamRollEl.value), false));
  slCamRollEl.addEventListener("change", () => scheduleSaveState());
  slCamRollEl.addEventListener("dblclick", () => {
    if (state.viewLocked) {
      showToast("视角已锁定，请先解锁", 1100);
      return;
    }
    animateRollTo(0, 240);
  });
  if (valCamRollEl) {
    valCamRollEl.addEventListener("click", () => {
      if (state.viewLocked) {
        showToast("视角已锁定，请先解锁", 1100);
        return;
      }
      if (Math.abs(scene.rollDeg || 0) < 0.5) return;
      animateRollTo(0, 240);
    });
  }
}

// Lighting intensity / rim sliders (with double-click & click-value reset to default)
const LIGHT_SLIDERS = [
  { id: "slKeyInt", valId: "valKeyInt", key: "keyInt", fmt: (v) => Number(v).toFixed(2) },
  { id: "slAmbInt", valId: "valAmbInt", key: "ambInt", fmt: (v) => Number(v).toFixed(2) },
  { id: "slRimAz", valId: "valRimAz", key: "rimAz", fmt: (v) => `${Math.round(v)}°` },
  { id: "slRimInt", valId: "valRimInt", key: "rimInt", fmt: (v) => Number(v).toFixed(2) }
];

for (const cfg of LIGHT_SLIDERS) {
  const el = document.getElementById(cfg.id);
  const valEl = document.getElementById(cfg.valId);
  const applyVal = (v, save) => {
    const wasPreset = state.lightPresetId !== "custom";
    state.lightPresetId = "custom";
    state.lighting[cfg.key] = v;
    if (el) el.value = String(v);
    if (valEl) valEl.textContent = cfg.fmt(v);
    scene.setLighting({ [cfg.key]: v });
    scheduleLightSphereRender();
    if (wasPreset) syncLightPresetActive();
    updateHudButtons();
    if (save) scheduleSaveState();
  };
  el.addEventListener("input", () => applyVal(Number(el.value), false));
  el.addEventListener("change", () => scheduleSaveState());
  const resetOne = () => {
    const def = LIGHT_PRESETS[0][cfg.key];
    if (Math.abs(Number(el.value) - def) < 1e-4) return;
    applyVal(def, true);
  };
  el.addEventListener("dblclick", resetOne);
  if (valEl) valEl.addEventListener("click", resetOne);
}

// ---- External Model Import & Dedicated Library Window ----

function unloadExternalFromScene(extId) {
  scene.removeExternalModel(extId);
  const nextInfo = scene.getExternalInfo();
  if (!nextInfo) {
    if (state.modelId === "external") {
      state.modelId = "mannequin";
      if (state.renderStyle === "original") state.renderStyle = "clay";
    }
    state.selectedExtJointId = null;
  } else if (state.modelId === "external") {
    state.renderStyle = nextInfo.hasTextures ? "original" : "clay";
    scene.setRenderStyle(state.renderStyle);
    const joints = scene.getExternalJoints();
    state.selectedExtJointId = joints.length ? joints[0].id : null;
  }
  syncAllUI();
  pushHostStatus();
  scheduleSaveState();
}

function setExtModalBusyState(busy, text = "") {
  extModalBusy = Boolean(busy);
  const busyEl = document.getElementById("extModalBusy");
  const textEl = document.getElementById("extModalBusyText");
  if (busyEl) busyEl.style.display = extModalBusy ? "flex" : "none";
  if (textEl && text) textEl.textContent = text;
  const btnTemp = document.getElementById("btnExtImportTemp");
  const btnSave = document.getElementById("btnExtImportSave");
  if (btnTemp) btnTemp.disabled = extModalBusy;
  if (btnSave) btnSave.disabled = extModalBusy;
}

function setExtModalOpen(open) {
  extModalOpen = Boolean(open);
  if (extModalOpen) {
    if (hudHelpOpen) setHudHelpOpen(false);
    if (overlaysMenuOpen) setOverlaysMenuOpen(false);
    confirmClearLibUntil = 0;
    confirmDelLibId = null;
    confirmDelLibUntil = 0;
    renderExtLibModal();
    if (!extModalReconciled && isWorkspaceAvailable()) {
      extModalReconciled = true;
      reconcileLibraryOrphans(hostInvoke, state.extLibrary);
    }
  } else {
    confirmClearLibUntil = 0;
    confirmDelLibId = null;
    confirmDelLibUntil = 0;
  }
  const overlay = document.getElementById("extLibModal");
  if (overlay) {
    overlay.classList.toggle("open", extModalOpen);
    overlay.setAttribute("aria-hidden", extModalOpen ? "false" : "true");
  }
}

function renderExtLibModal() {
  const activeExt = state.modelId === "external" ? scene.getExternalInfo() : null;
  const memModels = scene.getExternalModels();
  const tempModels = memModels.filter((m) => m.sourceType !== "saved");
  const savedItems = state.extLibrary;
  const now = Date.now();

  // Temporary (in-memory) models section
  const tempGroup = document.getElementById("extTempGroup");
  const tempList = document.getElementById("extTempList");
  if (tempGroup && tempList) {
    tempGroup.style.display = tempModels.length > 0 ? "flex" : "none";
    tempList.innerHTML = "";
    for (const m of tempModels) {
      const isCur = Boolean(activeExt && activeExt.id === m.id);
      const row = document.createElement("div");
      row.className = "ext-item" + (isCur ? " active" : "");

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "ext-item-main";
      const sizeStr = m.sizeBytes > 0 ? formatBytes(m.sizeBytes) : "";
      const boneStr = m.jointCount > 0 ? `${m.jointCount} 骨` : "静态";
      const metaParts = [sizeStr, boneStr].filter(Boolean).join(" · ");
      mainBtn.innerHTML =
        `<div class="ext-item-line1"><span class="ext-item-fmt">${escapeHtml(m.format)}</span><span class="ext-item-name"></span></div>` +
        `<div class="ext-item-line2"><span>${escapeHtml(metaParts)}</span>${isCur ? '<span class="ext-item-badge">当前</span>' : ""}</div>`;
      mainBtn.querySelector(".ext-item-name").textContent = m.fileName;
      mainBtn.addEventListener("click", () => {
        if (extModalBusy) return;
        userPickedModelSinceBoot = true;
        scene.selectExternalModel(m.id, true);
        state.modelId = "external";
        state.selectedJointId = null;
        const nextInfo = scene.getExternalInfo();
        state.renderStyle = nextInfo && nextInfo.hasTextures ? "original" : "clay";
        scene.setRenderStyle(state.renderStyle);
        const joints = scene.getExternalJoints();
        state.selectedExtJointId = joints.length ? joints[0].id : null;
        syncAllUI();
        pushHostStatus();
        scheduleSaveState();
        setExtModalOpen(false);
      });
      row.appendChild(mainBtn);

      const actions = document.createElement("div");
      actions.className = "ext-item-actions";

      if (m.canSave && isWorkspaceAvailable()) {
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "ext-mini-btn";
        saveBtn.textContent = "存库";
        saveBtn.title = "转为本地永久模型库（关窗不丢）";
        saveBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          promoteTempModelToLibrary(m.id);
        });
        actions.appendChild(saveBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "ext-mini-btn ext-mini-btn--icon ext-mini-btn--danger";
      delBtn.title = "从内存移除";
      delBtn.setAttribute("aria-label", "移除临时模型");
      delBtn.innerHTML = `<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`;
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (extModalBusy) return;
        unloadExternalFromScene(m.id);
        renderExtLibModal();
        showToast(`已移除：${m.fileName}`, 1200);
      });
      actions.appendChild(delBtn);

      row.appendChild(actions);
      tempList.appendChild(row);
    }
  }

  // Saved (persisted workspace) library section
  const savedGroup = document.getElementById("extSavedGroup");
  const savedList = document.getElementById("extSavedList");
  const usageEl = document.getElementById("extSavedUsage");
  const clearBtn = document.getElementById("btnClearExtLib");
  if (savedGroup && savedList) {
    savedGroup.style.display = savedItems.length > 0 ? "flex" : "none";
    if (usageEl) {
      usageEl.textContent = `${savedItems.length}/${LIB_MAX_ITEMS} · ${formatBytes(getLibraryTotalBytes(savedItems))}`;
    }
    if (clearBtn) {
      const confirming = confirmClearLibUntil > now;
      clearBtn.textContent = confirming ? "确认清空?" : "清空";
    }
    savedList.innerHTML = "";
    for (const item of savedItems) {
      const loadedExtId = scene.findExternalByLibId(item.id);
      const isCur = Boolean(activeExt && activeExt.libId === item.id);
      const row = document.createElement("div");
      row.className = "ext-item" + (isCur ? " active" : "");

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "ext-item-main";
      const boneStr = item.joints > 0 ? `${item.joints} 骨` : "静态";
      const statusHtml = isCur
        ? '<span class="ext-item-badge">当前</span>'
        : (loadedExtId ? '<span class="ext-item-badge">已载入</span>' : "<span>点击载入</span>");
      mainBtn.innerHTML =
        `<div class="ext-item-line1"><span class="ext-item-fmt">${escapeHtml(item.format)}</span><span class="ext-item-name"></span></div>` +
        `<div class="ext-item-line2"><span>${escapeHtml(formatBytes(item.size))} · ${escapeHtml(boneStr)}</span>${statusHtml}</div>`;
      mainBtn.querySelector(".ext-item-name").textContent = item.name;
      mainBtn.addEventListener("click", () => {
        if (extModalBusy) return;
        activateSavedLibraryModel(item);
      });
      row.appendChild(mainBtn);

      const actions = document.createElement("div");
      actions.className = "ext-item-actions";

      const isConfirmingDel = confirmDelLibId === item.id && confirmDelLibUntil > now;
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = isConfirmingDel
        ? "ext-mini-btn ext-mini-btn--confirm"
        : "ext-mini-btn ext-mini-btn--icon ext-mini-btn--danger";
      delBtn.title = isConfirmingDel ? "再次点击彻底删除" : "从本地模型库删除";
      delBtn.setAttribute("aria-label", "删除本地模型");
      if (isConfirmingDel) {
        delBtn.textContent = "删?";
      } else {
        delBtn.innerHTML = `<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>`;
      }
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (extModalBusy) return;
        if (confirmDelLibId === item.id && confirmDelLibUntil > Date.now()) {
          confirmDelLibId = null;
          confirmDelLibUntil = 0;
          deleteSavedLibraryItem(item);
        } else {
          confirmDelLibId = item.id;
          confirmDelLibUntil = Date.now() + 3000;
          renderExtLibModal();
          setTimeout(() => {
            if (confirmDelLibId === item.id && Date.now() >= confirmDelLibUntil) {
              confirmDelLibId = null;
              if (extModalOpen) renderExtLibModal();
            }
          }, 3100);
        }
      });
      actions.appendChild(delBtn);

      row.appendChild(actions);
      savedList.appendChild(row);
    }
  }

  const emptyEl = document.getElementById("extModalEmpty");
  if (emptyEl) {
    emptyEl.style.display = tempModels.length === 0 && savedItems.length === 0 ? "block" : "none";
  }
}

async function importModelBuffer(fileName, arrayBuffer, mode = "temp") {
  userPickedModelSinceBoot = true;
  const wantSave = mode === "save";
  const byteLen = arrayBuffer ? arrayBuffer.byteLength : 0;
  setExtModalBusyState(true, "正在解析模型...");
  showToast("正在解析模型...", 1600);
  try {
    const info = await scene.loadExternalModel(fileName, arrayBuffer, {
      sourceType: "temp",
      sizeBytes: byteLen,
      keepRawBuffer: byteLen > 0 && byteLen <= LIB_MAX_FILE_BYTES
    });
    state.modelId = "external";
    state.selectedJointId = null;
    state.renderStyle = info.hasTextures ? "original" : "clay";
    scene.setRenderStyle(state.renderStyle);
    state.selectedExtJointId = info.joints.length ? info.joints[0].id : null;
    syncAllUI();
    pushHostStatus();

    const boneNote = info.joints.length > 0 ? ` · ${info.joints.length} 骨骼` : "";
    if (wantSave) {
      setExtModalBusyState(true, "正在存入本地模型库...");
      const saveRes = await saveModelToLibrary(
        hostInvoke,
        {
          fileName: info.fileName,
          arrayBuffer,
          format: info.format,
          meshCount: info.meshCount,
          jointCount: info.joints.length,
          hasTextures: info.hasTextures
        },
        state.extLibrary,
        (done, total) => {
          if (total > 1) setExtModalBusyState(true, `正在写入模型库 ${done}/${total}...`);
        }
      );
      if (saveRes.ok && saveRes.item) {
        state.extLibrary = saveRes.items;
        scene.markExternalSaved(info.id, saveRes.item.id);
        syncAllUI();
        scheduleSaveState();
        setExtModalBusyState(false);
        setExtModalOpen(false);
        showToast(`已存库并打开 [${info.format}]：${info.fileName}${boneNote}`, 2200);
        return;
      }
      // Graceful fallback: model is already loaded in memory as temporary
      syncAllUI();
      setExtModalBusyState(false);
      setExtModalOpen(false);
      showToast(`已临时打开（未存库：${saveRes.error || "写入失败"}）`, 3200);
      return;
    }

    setExtModalBusyState(false);
    setExtModalOpen(false);
    showToast(`已临时打开 [${info.format}]：${info.fileName}${boneNote}`, 2000);
  } catch (e) {
    setExtModalBusyState(false);
    showToast("解析失败：" + (e.message || String(e)), 3400);
  }
}

async function promoteTempModelToLibrary(extId) {
  if (extModalBusy) return;
  const models = scene.getExternalModels();
  const target = models.find((m) => m.id === extId);
  const rawBuffer = scene.getExternalRawBuffer(extId);
  if (!target || !rawBuffer) {
    showToast("该模型原始字节已释放，请重新导入存库", 2200);
    return;
  }
  setExtModalBusyState(true, "正在存入本地模型库...");
  const saveRes = await saveModelToLibrary(
    hostInvoke,
    {
      fileName: target.fileName,
      arrayBuffer: rawBuffer,
      format: target.format,
      meshCount: target.meshCount,
      jointCount: target.jointCount,
      hasTextures: target.hasTextures
    },
    state.extLibrary,
    (done, total) => {
      if (total > 1) setExtModalBusyState(true, `正在写入模型库 ${done}/${total}...`);
    }
  );
  setExtModalBusyState(false);
  if (saveRes.ok && saveRes.item) {
    state.extLibrary = saveRes.items;
    scene.markExternalSaved(extId, saveRes.item.id);
    syncAllUI();
    scheduleSaveState();
    renderExtLibModal();
    showToast(`已存入模型库：${target.fileName}`, 1800);
  } else {
    showToast(saveRes.error || "存入模型库失败", 2800);
  }
}

async function activateSavedLibraryModel(item) {
  userPickedModelSinceBoot = true;
  const loadedExtId = scene.findExternalByLibId(item.id);
  if (loadedExtId) {
    scene.selectExternalModel(loadedExtId, true);
    state.modelId = "external";
    state.selectedJointId = null;
    const nextInfo = scene.getExternalInfo();
    state.renderStyle = nextInfo && nextInfo.hasTextures ? "original" : "clay";
    scene.setRenderStyle(state.renderStyle);
    const joints = scene.getExternalJoints();
    state.selectedExtJointId = joints.length ? joints[0].id : null;
    syncAllUI();
    pushHostStatus();
    scheduleSaveState();
    setExtModalOpen(false);
    return;
  }

  setExtModalBusyState(true, `正在载入 ${item.name}...`);
  const readRes = await readModelFromLibrary(hostInvoke, item, (done, total) => {
    if (total > 1) setExtModalBusyState(true, `正在读取模型 ${done}/${total}...`);
  });
  if (!readRes.ok || !readRes.buffer) {
    setExtModalBusyState(false);
    showToast("读取失败：" + (readRes.error || "本地文件已缺失"), 2800);
    return;
  }
  try {
    setExtModalBusyState(true, "正在解析模型...");
    const info = await scene.loadExternalModel(item.name, readRes.buffer, {
      sourceType: "saved",
      libId: item.id,
      sizeBytes: item.size,
      keepRawBuffer: false
    });
    state.modelId = "external";
    state.selectedJointId = null;
    state.renderStyle = info.hasTextures ? "original" : "clay";
    scene.setRenderStyle(state.renderStyle);
    state.selectedExtJointId = info.joints.length ? info.joints[0].id : null;
    syncAllUI();
    pushHostStatus();
    scheduleSaveState();
    setExtModalBusyState(false);
    setExtModalOpen(false);
    showToast(`已载入：${info.fileName}`, 1500);
  } catch (e) {
    setExtModalBusyState(false);
    showToast("解析失败：" + (e.message || String(e)), 3000);
  }
}

async function deleteSavedLibraryItem(item) {
  setExtModalBusyState(true, "正在删除...");
  const res = await deleteModelFromLibrary(hostInvoke, item.id, state.extLibrary);
  state.extLibrary = res.items;
  const loadedExtId = scene.findExternalByLibId(item.id);
  if (loadedExtId) {
    unloadExternalFromScene(loadedExtId);
  } else {
    renderModelGrid();
  }
  setExtModalBusyState(false);
  renderExtLibModal();
  showToast(`已删除：${item.name}`, 1400);
}

async function clearAllSavedLibrary() {
  if (extModalBusy || state.extLibrary.length === 0) return;
  setExtModalBusyState(true, "正在清空模型库...");
  const savedIds = new Set(state.extLibrary.map((it) => it.id));
  await clearModelLibrary(hostInvoke, state.extLibrary);
  state.extLibrary = [];
  const loaded = scene.getExternalModels();
  for (const m of loaded) {
    if (m.libId && savedIds.has(m.libId)) {
      scene.removeExternalModel(m.id);
    }
  }
  const nextInfo = scene.getExternalInfo();
  if (!nextInfo && state.modelId === "external") {
    state.modelId = "mannequin";
    if (state.renderStyle === "original") state.renderStyle = "clay";
    state.selectedExtJointId = null;
  }
  syncAllUI();
  pushHostStatus();
  scheduleSaveState();
  setExtModalBusyState(false);
  renderExtLibModal();
  showToast("已清空本地模型库", 1500);
}

async function pollFilePickJob(jobId) {
  return new Promise((resolve) => {
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts++;
      const res = await hostInvoke("file.read", { jobId });
      if (!res.ok || !res.value) {
        if (attempts >= 120) {
          clearInterval(timer);
          await hostInvoke("file.cancel", { jobId });
          resolve({ ok: false, error: "读取文件超时" });
        }
        return;
      }
      const st = res.value.state;
      if (st === "done") {
        clearInterval(timer);
        resolve({ ok: true, name: res.value.name || "model.glb", data: res.value.data || "" });
      } else if (st === "cancelled" || st === "error" || st === "timeout") {
        clearInterval(timer);
        resolve({ ok: false, cancelled: st === "cancelled", error: res.value.error || st });
      } else if (attempts >= 120) {
        clearInterval(timer);
        await hostInvoke("file.cancel", { jobId });
        resolve({ ok: false, error: "读取超时" });
      }
    }, 500);
  });
}

const hiddenFileInput = document.getElementById("hiddenModelFileInput");
hiddenFileInput.addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const buf = await file.arrayBuffer();
  await importModelBuffer(file.name, buf, pendingImportMode);
});

async function triggerExternalImport(mode = "temp") {
  if (extModalBusy) return;
  pendingImportMode = mode === "save" ? "save" : "temp";
  if (window.reverie && typeof window.reverie.invokeAsync === "function") {
    setExtModalBusyState(true, "等待选择文件...");
    try {
      const pickRes = await hostInvoke("file.pick", {
        mimeTypes: ["model/gltf-binary", "application/zip", "application/json", "application/octet-stream", "*/*"],
        accept: [".glb", ".gltf", ".vrm", ".obj", ".pmx", ".json", ".zip", ".ysm"]
      });
      if (pickRes.ok && pickRes.value) {
        if (typeof pickRes.value.data === "string" && pickRes.value.data) {
          await importModelBuffer(pickRes.value.name || "model.glb", base64ToArrayBuffer(pickRes.value.data), pendingImportMode);
          return;
        }
        if (pickRes.value.jobId) {
          showToast("请选择 .glb / .gltf / .vrm / .obj / .pmx / .geo.json / .zip 文件", 2200);
          const readRes = await pollFilePickJob(pickRes.value.jobId);
          if (readRes.ok && readRes.data) {
            await importModelBuffer(readRes.name, base64ToArrayBuffer(readRes.data), pendingImportMode);
          } else {
            setExtModalBusyState(false);
            if (!readRes.cancelled) {
              showToast("导入失败：" + (readRes.error || "未知错误"), 2400);
            }
          }
          return;
        }
      }
      setExtModalBusyState(false);
    } catch (err) {
      setExtModalBusyState(false);
      logWarn("triggerExternalImport failed", err);
    }
  }
  hiddenFileInput.click();
}

const extLibModalEl = document.getElementById("extLibModal");
if (extLibModalEl) {
  extLibModalEl.addEventListener("click", (e) => {
    if (e.target === extLibModalEl && !extModalBusy) {
      setExtModalOpen(false);
    }
  });
}

const btnCloseExtModalEl = document.getElementById("btnCloseExtModal");
if (btnCloseExtModalEl) {
  btnCloseExtModalEl.addEventListener("click", () => {
    if (!extModalBusy) setExtModalOpen(false);
  });
}

const btnExtImportTempEl = document.getElementById("btnExtImportTemp");
if (btnExtImportTempEl) {
  btnExtImportTempEl.addEventListener("click", () => triggerExternalImport("temp"));
}

const btnExtImportSaveEl = document.getElementById("btnExtImportSave");
if (btnExtImportSaveEl) {
  btnExtImportSaveEl.addEventListener("click", () => triggerExternalImport("save"));
}

const btnClearExtLibEl = document.getElementById("btnClearExtLib");
if (btnClearExtLibEl) {
  btnClearExtLibEl.addEventListener("click", () => {
    if (extModalBusy || state.extLibrary.length === 0) return;
    if (confirmClearLibUntil > Date.now()) {
      confirmClearLibUntil = 0;
      clearAllSavedLibrary();
    } else {
      confirmClearLibUntil = Date.now() + 3000;
      renderExtLibModal();
      setTimeout(() => {
        if (confirmClearLibUntil > 0 && Date.now() >= confirmClearLibUntil) {
          confirmClearLibUntil = 0;
          if (extModalOpen) renderExtLibModal();
        }
      }, 3100);
    }
  });
}

// ---- Stamp & Export Settings Pane Wiring ----

document.querySelectorAll("#stampModeSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.mode === "download" ? "download" : "export";
    if (state.stamp.outputMode === mode) return;
    state.stamp.outputMode = mode;
    renderStampControls();
    scheduleSaveState();
  });
});

document.getElementById("btnRefreshDoc").addEventListener("click", async () => {
  await refreshDocStatus(true);
  showToast("已刷新画布与接口状态", 1100);
});

const inputLayerNameEl = document.getElementById("inputLayerName");
inputLayerNameEl.addEventListener("input", (e) => {
  state.stamp.layerName = e.target.value.trim() || "3D参考图层";
});
inputLayerNameEl.addEventListener("change", (e) => {
  state.stamp.layerName = e.target.value.trim() || "3D参考图层";
  scheduleSaveState();
});

document.querySelectorAll("#stampPassModeSeg .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pm = btn.dataset.passMode === "multipass" ? "multipass" : "single";
    if (state.stamp.passMode === pm) return;
    state.stamp.passMode = pm;
    renderStampControls();
    scheduleSaveState();
  });
});

document.querySelectorAll("#multiPassChecks .pass-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pid = btn.dataset.passId;
    if (!pid) return;
    const set = new Set(state.stamp.passes || ["lineart", "base", "shadow", "rim", "groundShadow"]);
    if (set.has(pid)) {
      if (set.size <= 1) {
        showToast("请至少保留 1 个输出通道", 1100);
        return;
      }
      set.delete(pid);
    } else {
      set.add(pid);
    }
    state.stamp.passes = Array.from(set);
    renderStampControls();
    scheduleSaveState();
  });
});

const rowSobelInkExportEl = document.getElementById("rowSobelInkExport");
if (rowSobelInkExportEl) {
  rowSobelInkExportEl.addEventListener("click", () => {
    state.stamp.sobelInk = !state.stamp.sobelInk;
    state.sobelInk = state.stamp.sobelInk;
    scene.setSobelInk(state.sobelInk);
    renderStampControls();
    scheduleSaveState();
  });
}

document.getElementById("slStampOpacity").addEventListener("input", (e) => {
  state.stamp.opacity = Number(e.target.value);
  document.getElementById("valStampOpacity").textContent = `${state.stamp.opacity}%`;
});
document.getElementById("slStampOpacity").addEventListener("change", () => scheduleSaveState());

document.querySelectorAll("#aspectGrid .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const aspect = btn.dataset.aspect || "viewport";
    if (aspect === "canvas" && !(docStatus && docStatus.ok && docStatus.width > 0 && docStatus.height > 0)) {
      showToast("未连接宿主画布，暂无法按画布比例取景", 1500);
      return;
    }
    if (state.stamp.aspect === aspect) return;
    state.stamp.aspect = aspect;
    renderStampControls();
    scheduleSaveState();
  });
});

document.querySelectorAll("#resGrid .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.stamp.res = Number(btn.dataset.res) || 1536;
    renderStampControls();
    scheduleSaveState();
  });
});

document.getElementById("rowAutoTransform").addEventListener("click", () => {
  state.stamp.autoTransform = !state.stamp.autoTransform;
  renderStampControls();
  scheduleSaveState();
});

document.getElementById("rowIncludeGrid").addEventListener("click", () => {
  state.stamp.includeGrid = !state.stamp.includeGrid;
  renderStampControls();
  scheduleSaveState();
});

// ---- Primary Stamp / Download Execution ----

function setStampBusy(busy, labelText = null) {
  isBusy = busy;
  const primaryBtn = document.getElementById("btnPrimaryStamp");
  const primaryLabel = document.getElementById("primaryStampLabel");
  const previewBtn = document.getElementById("btnPreviewStamp");
  primaryBtn.disabled = busy;
  if (previewBtn) previewBtn.disabled = busy;
  if (busy) {
    primaryLabel.textContent = labelText || "处理中...";
  } else {
    primaryLabel.textContent = resolvePrimaryStampLabel();
  }
}

const btnPreviewStampEl = document.getElementById("btnPreviewStamp");
if (btnPreviewStampEl) {
  btnPreviewStampEl.addEventListener("click", () => openExportPreview());
}

const exportPreviewOverlayEl = document.getElementById("exportPreviewOverlay");
if (exportPreviewOverlayEl) {
  exportPreviewOverlayEl.addEventListener("click", (e) => {
    if (e.target === exportPreviewOverlayEl) setExportPreviewOpen(false);
  });
}

const btnCloseExportPreviewEl = document.getElementById("btnCloseExportPreview");
if (btnCloseExportPreviewEl) {
  btnCloseExportPreviewEl.addEventListener("click", () => setExportPreviewOpen(false));
}

const btnExportPreviewBackEl = document.getElementById("btnExportPreviewBack");
if (btnExportPreviewBackEl) {
  btnExportPreviewBackEl.addEventListener("click", () => setExportPreviewOpen(false));
}

const btnExportPreviewConfirmEl = document.getElementById("btnExportPreviewConfirm");
if (btnExportPreviewConfirmEl) {
  btnExportPreviewConfirmEl.addEventListener("click", () => {
    setExportPreviewOpen(false);
    const primaryBtn = document.getElementById("btnPrimaryStamp");
    if (primaryBtn && !isBusy) primaryBtn.click();
  });
}

function handleSaveResult(res) {
  if (!res.ok) {
    showToast("导出失败：" + (res.error || "未知错误"), 2400);
    setStampBusy(false);
    return;
  }
  if (res.mode === "browserDownload") {
    showToast(`已下载透明 PNG (${res.width}×${res.height})`, 2000);
    setStampBusy(false);
    return;
  }
  setStampBusy(false);
  const hint = res.fallbackReason === "legacy_host_4m"
    ? "旧版宿主不支持 >4M 直写，已转为保存 PNG"
    : "请保存 PNG，保存后可在画布「导入图片」";
  showToast(hint, 2800);
  pollFileSaveStatus(res.jobId, (st, err) => {
    if (st === "done") {
      showToast("透明 PNG 已保存", 2000);
      hostInvoke("ui.toast", { message: "chi3d 透明 PNG 已保存，可在画布「导入图片」" });
    } else if (st !== "cancelled") {
      showToast("PNG 保存失败：" + (err || st), 2400);
    }
  });
}

document.getElementById("btnPrimaryStamp").addEventListener("click", async () => {
  if (isBusy) return;
  const isDownload = state.stamp.outputMode === "download";
  const hasHost = !!(window.reverie && typeof window.reverie.invokeAsync === "function");
  const spec = resolveExportSpec();

  if (isDownload || !hasHost) {
    setStampBusy(true, "渲染中...");
    try {
      const res = await exportTransparentPng({
        scene,
        viewportAspect: spec.frameRect.aspect,
        zoomMul: spec.frameRect.zoomMul,
        exportLongEdge: state.stamp.res,
        includeGrid: state.stamp.includeGrid,
        sobelInk: state.stamp.sobelInk,
        modelId: state.modelId
      });
      handleSaveResult(res);
    } catch (e) {
      showToast("导出异常：" + String(e), 2400);
      setStampBusy(false);
    }
    return;
  }

  if (state.stamp.passMode === "multipass") {
    setStampBusy(true, "渲染多通道...");
    try {
      const res = await executeMultiPassStamp({
        scene,
        viewportAspect: spec.frameRect.aspect,
        zoomMul: spec.frameRect.zoomMul,
        layerName: state.stamp.layerName,
        opacity: state.stamp.opacity / 100,
        colorLabel: state.stamp.colorLabel,
        autoTransform: state.stamp.autoTransform,
        includeGrid: state.stamp.includeGrid,
        exportLongEdge: state.stamp.res,
        passes: state.stamp.passes,
        panelId: PANEL_ID,
        onProgress: (msg) => {
          if (msg) setStampBusy(true, msg.slice(0, 14));
        }
      });
      if (!res.ok) {
        showToast("多通道落图失败：" + (res.error || "未知错误"), 2800);
        setStampBusy(false);
        return;
      }
      await refreshDocStatus();
      setStampBusy(false);
      showToast(`已生成 ${res.passCount} 通道图层${res.grouped ? "组" : ""} (${res.width}×${res.height})`, 2000);
    } catch (e) {
      showToast("多通道落图异常：" + String(e), 2600);
      setStampBusy(false);
    }
    return;
  }

  setStampBusy(true, "落图中...");
  try {
    const res = await executeSmartStamp({
      scene,
      viewportAspect: spec.frameRect.aspect,
      zoomMul: spec.frameRect.zoomMul,
      layerName: state.stamp.layerName,
      opacity: state.stamp.opacity / 100,
      colorLabel: state.stamp.colorLabel,
      autoTransform: state.stamp.autoTransform,
      includeGrid: state.stamp.includeGrid,
      sobelInk: state.stamp.sobelInk,
      exportLongEdge: state.stamp.res,
      modelId: state.modelId,
      panelId: PANEL_ID,
      onProgress: (msg) => {
        if (msg && (msg.includes("像素块") || msg.includes("stampImage"))) {
          setStampBusy(true, "写入中...");
        }
      }
    });

    if (!res.ok) {
      showToast("落图失败：" + (res.error || "未知错误"), 2600);
      setStampBusy(false);
      return;
    }
    if (res.mode === "pngExport") {
      await refreshDocStatus();
      handleSaveResult(res);
      return;
    }
    await refreshDocStatus();
    setStampBusy(false);
    showToast(`已落图 (${res.width}×${res.height})`, 1800);
  } catch (e) {
    showToast("落图异常：" + String(e), 2600);
    setStampBusy(false);
  }
});

// ---- Interactive Window Resize Grip (panel.setBounds) ----

(function bindWindowResizeGrip() {
  const grip = document.getElementById("windowResizeGrip");
  const sizeBadge = document.getElementById("resizeSizeBadge");
  if (!grip) return;

  // Natural host-IPC backpressure (at most 1 panel.setBounds in flight at a time).
  // Dispatch immediately on pointermove & IPC completion with only a tiny 4ms floor
  // for sub-frame desktop/mock bridges so mobile dragging has zero extra rAF trailing lag.
  const MIN_DISPATCH_MS = 4;

  let drag = null;
  let inFlight = false;
  let pendingMove = false;
  let pendingFinal = null;
  let resizeRaf = 0;
  let unfreezeRaf = 0;
  let settleTimer = 0;
  let fallbackUnfreezeTimer = 0;
  let lastSentAt = 0;
  let lastBadgeText = "";

  function getActiveLimits() {
    return state.uiMode === "reference" ? REF_LIMITS : WORKSHOP_LIMITS;
  }

  function getActiveDefault() {
    return state.uiMode === "reference" ? REF_BOUNDS : WORKSHOP_BOUNDS;
  }

  function storeModeBounds(w, h) {
    if (state.uiMode === "reference") {
      state.refBounds = clampBounds({ width: w, height: h }, REF_LIMITS, REF_BOUNDS);
    } else {
      state.workshopBounds = clampBounds({ width: w, height: h }, WORKSHOP_LIMITS, WORKSHOP_BOUNDS);
    }
  }

  function updateSizeBadge(w, h) {
    if (!sizeBadge) return;
    const text = `${w} × ${h}`;
    if (text !== lastBadgeText) {
      lastBadgeText = text;
      sizeBadge.textContent = text;
    }
  }

  function cancelResizeRaf() {
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
  }

  function enterResizingVisualState() {
    clearTimeout(settleTimer);
    clearTimeout(fallbackUnfreezeTimer);
    if (unfreezeRaf) {
      cancelAnimationFrame(unfreezeRaf);
      unfreezeRaf = 0;
    }
    if (viewportSyncRaf) {
      cancelAnimationFrame(viewportSyncRaf);
      viewportSyncRaf = 0;
    }
    const vpRect = viewportWrap.getBoundingClientRect();
    if (vpRect.width > 0 && vpRect.height > 0) {
      viewportWrap.style.setProperty("--resize-cw", `${Math.round(vpRect.width)}px`);
      viewportWrap.style.setProperty("--resize-ch", `${Math.round(vpRect.height)}px`);
    }
    isWindowResizing = true;
    syncSceneResizeSuspension();
    document.body.classList.add("window-resizing");
    if (sizeBadge) sizeBadge.classList.add("show");
  }

  function exitResizingVisualState() {
    clearTimeout(fallbackUnfreezeTimer);
    fallbackUnfreezeTimer = 0;
    if (sizeBadge) sizeBadge.classList.remove("show");
    if (!isWindowResizing || unfreezeRaf) return;
    unfreezeRaf = requestAnimationFrame(() => {
      unfreezeRaf = 0;
      if (!isWindowResizing) return;
      isWindowResizing = false;
      resizeCooldownUntil = performance.now() + 280;
      document.body.classList.remove("window-resizing");
      viewportWrap.style.removeProperty("--resize-cw");
      viewportWrap.style.removeProperty("--resize-ch");
      syncSceneResizeSuspension();
      syncViewportSize(true);
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent("chi3d-resize-end"));
      });
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = 0;
        syncViewportSize(false);
      }, 110);
    });
  }

  function scheduleResizeFrame() {
    if (!drag || resizeRaf) return;
    resizeRaf = requestAnimationFrame(flushResizeFrame);
  }

  function sendBoundsNow(w, h, persist, onDone, frameTs) {
    inFlight = true;
    lastSentAt = typeof frameTs === "number" ? frameTs : performance.now();
    markSelfBounds(w, h, persist ? 360 : 280);
    storeModeBounds(w, h);
    hostInvoke("panel.setBounds", {
      id: PANEL_ID,
      width: w,
      height: h,
      collapsed: false,
      persist
    }).finally(() => {
      inFlight = false;
      if (typeof onDone === "function") onDone();
      if (pendingFinal) {
        const fin = pendingFinal;
        pendingFinal = null;
        sendBoundsNow(fin.w, fin.h, true, () => {
          exitResizingVisualState();
        });
        return;
      }
      if (drag && pendingMove) {
        pendingMove = false;
        dispatchResizeNow(performance.now());
      }
    });
  }

  function dispatchResizeNow(now) {
    if (!drag || !drag.moved) return;

    updateSizeBadge(drag.nextW, drag.nextH);

    if (drag.nextW === drag.sentW && drag.nextH === drag.sentH) {
      pendingMove = false;
      return;
    }

    if (inFlight) {
      pendingMove = true;
      return;
    }

    const ts = typeof now === "number" ? now : performance.now();
    if (ts - lastSentAt < MIN_DISPATCH_MS) {
      scheduleResizeFrame();
      return;
    }

    const w = drag.nextW;
    const h = drag.nextH;
    drag.sentW = w;
    drag.sentH = h;
    pendingMove = false;
    sendBoundsNow(w, h, false, null, ts);
  }

  function flushResizeFrame(now) {
    resizeRaf = 0;
    dispatchResizeNow(now);
  }

  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    try {
      grip.setPointerCapture(e.pointerId);
    } catch (_) {}

    const limits = getActiveLimits();
    const fallback = getActiveDefault();
    const curBounds = state.uiMode === "reference" ? state.refBounds : state.workshopBounds;
    const baseW = Math.round(window.innerWidth || curBounds.width || fallback.width);
    const baseH = Math.round(window.innerHeight || curBounds.height || fallback.height);

    pendingFinal = null;
    pendingMove = false;
    cancelResizeRaf();
    lastBadgeText = "";

    drag = {
      pointerId: e.pointerId,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      baseW,
      baseH,
      nextW: baseW,
      nextH: baseH,
      sentW: baseW,
      sentH: baseH,
      minW: limits.minW,
      maxW: limits.maxW,
      minH: limits.minH,
      maxH: limits.maxH,
      moved: false
    };

    // Query host viewport bounds asynchronously to clamp safely inside screen
    hostInvoke("panel.getBounds", { id: PANEL_ID }).then((res) => {
      if (!drag || !res || !res.ok || !res.value) return;
      const v = res.value;
      if (typeof v.viewportWidth === "number" && v.viewportWidth > 200) {
        drag.maxW = Math.min(limits.maxW, Math.floor(v.viewportWidth - 24));
      }
      if (typeof v.viewportHeight === "number" && v.viewportHeight > 220) {
        drag.maxH = Math.min(limits.maxH, Math.floor(v.viewportHeight - 96));
      }
    });
  });

  grip.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.screenX - drag.startScreenX;
    const dy = e.screenY - drag.startScreenY;
    if (!drag.moved) {
      if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return;
      drag.moved = true;
      enterResizingVisualState();
    }

    const nextW = Math.round(Math.max(drag.minW, Math.min(drag.maxW, drag.baseW + dx)));
    const nextH = Math.round(Math.max(drag.minH, Math.min(drag.maxH, drag.baseH + dy)));
    if (nextW === drag.nextW && nextH === drag.nextH) return;
    drag.nextW = nextW;
    drag.nextH = nextH;
    if (!inFlight) {
      cancelResizeRaf();
      dispatchResizeNow(performance.now());
    } else {
      pendingMove = true;
      updateSizeBadge(nextW, nextH);
    }
  });

  const endResize = (e) => {
    if (!drag) return;
    if (e && typeof e.pointerId === "number" && e.pointerId !== drag.pointerId) return;
    cancelResizeRaf();
    pendingMove = false;

    const finished = drag;
    drag = null;

    if (!finished.moved) {
      exitResizingVisualState();
      return;
    }

    const finalW = finished.nextW;
    const finalH = finished.nextH;
    // Defer persistence slightly so JSON stringify + store.set never collides with unfreeze render
    scheduleSaveState(280);

    // Ensure visual state always recovers promptly even if bridge is slow or in preview mode
    clearTimeout(fallbackUnfreezeTimer);
    fallbackUnfreezeTimer = setTimeout(() => {
      exitResizingVisualState();
    }, 180);

    if (inFlight) {
      pendingFinal = { w: finalW, h: finalH };
    } else {
      sendBoundsNow(finalW, finalH, true, () => {
        exitResizingVisualState();
      });
    }
  };

  grip.addEventListener("pointerup", endResize);
  grip.addEventListener("pointercancel", endResize);
  grip.addEventListener("lostpointercapture", endResize);

  grip.addEventListener("dblclick", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const def = getActiveDefault();
    markSelfBounds(def.width, def.height, 360);
    storeModeBounds(def.width, def.height);
    await hostInvoke("panel.setBounds", {
      id: PANEL_ID,
      width: def.width,
      height: def.height,
      collapsed: false,
      persist: true
    });
    syncViewportSize(true);
    scheduleSaveState(80);
    showToast(`已还原默认尺寸 (${def.width}×${def.height})`, 1200);
  });
})();

// ---- Host Events & Boot ----

let hostExpandRaf = 0;
let hostExpandSettleTimer = 0;

function setHostCollapsedState(collapsed) {
  const next = !!collapsed;
  if (next === isHostCollapsed) return false;
  isHostCollapsed = next;

  if (hostExpandRaf) {
    cancelAnimationFrame(hostExpandRaf);
    hostExpandRaf = 0;
  }
  clearTimeout(hostExpandSettleTimer);
  hostExpandSettleTimer = 0;

  if (next) {
    if (viewportSyncRaf) {
      cancelAnimationFrame(viewportSyncRaf);
      viewportSyncRaf = 0;
    }
    const vpRect = viewportWrap.getBoundingClientRect();
    if (vpRect.width >= 80 && vpRect.height >= 80) {
      viewportWrap.style.setProperty("--resize-cw", `${Math.round(vpRect.width)}px`);
      viewportWrap.style.setProperty("--resize-ch", `${Math.round(vpRect.height)}px`);
    }
    document.body.classList.add("host-collapsed");
    syncSceneResizeSuspension();
    return true;
  }

  // Wait 1 rAF for host panel expand animation/layout before restoring backdrop-filter
  // and checking whether WebGL buffer dimensions actually changed.
  hostExpandRaf = requestAnimationFrame(() => {
    hostExpandRaf = 0;
    if (isHostCollapsed) return;
    document.body.classList.remove("host-collapsed");
    if (!isWindowResizing) {
      viewportWrap.style.removeProperty("--resize-cw");
      viewportWrap.style.removeProperty("--resize-ch");
    }
    syncSceneResizeSuspension();
    syncViewportSize(false);
    hostExpandSettleTimer = setTimeout(() => {
      hostExpandSettleTimer = 0;
      syncViewportSize(false);
    }, 120);
  });
  return true;
}

document.addEventListener("visibilitychange", () => {
  isPageHidden = document.hidden === true;
  if (isPageHidden) flushPendingSaveSync();
  syncSceneResizeSuspension();
  if (!isPageHidden && !isHostCollapsed && !isWindowResizing) {
    syncViewportSize(false);
  }
});

window.addEventListener("reverie-theme-change", () => {
  syncHostThemeClass();
  scheduleLightSphereRender();
  scene.requestRender();
});

if (window.reverie && typeof window.reverie.on === "function") {
  window.reverie.on("document.opened", () => {
    refreshDocStatus();
    syncCanvasMirrorFromHost();
  });
  window.reverie.on("canvas.resized", () => refreshDocStatus());
  window.reverie.on("viewport.changed", () => {
    syncCanvasMirrorFromHost();
  });
  window.reverie.on("guide.changed", async () => {
    if (!state.autoGuideSync) return;
    // Ignore our own recent guide.set push to avoid feedback loops
    if (performance.now() - lastGuidePushAt < 650) return;
    await pullPerspectiveGuideFromHost(true);
  });
  window.reverie.on("panel.boundsChanged", async (payload) => {
    // Handle host panel collapse-to-bubble / expand without store.get IPC or WebGL thrashing
    if (payload && typeof payload.collapsed === "boolean") {
      if (payload.collapsed) {
        setHostCollapsedState(true);
        return;
      }
      if (isHostCollapsed) {
        setHostCollapsedState(false);
        const curBounds = state.uiMode === "reference" ? state.refBounds : state.workshopBounds;
        const sameSize =
          typeof payload.width !== "number" ||
          typeof payload.height !== "number" ||
          (Math.abs(payload.width - curBounds.width) <= 2 && Math.abs(payload.height - curBounds.height) <= 2);
        if (sameSize) return;
      }
    }

    const now = performance.now();
    // Skip redundant store.get & viewport thrashing caused by our own drag/setBounds calls
    if (isWindowResizing || isHostCollapsed) return;
    if (now < resizeCooldownUntil) {
      if (payload && typeof payload.width === "number" && typeof payload.height === "number") {
        if (state.uiMode === "reference") {
          state.refBounds = clampBounds(payload, REF_LIMITS, REF_BOUNDS);
        } else {
          state.workshopBounds = clampBounds(payload, WORKSHOP_LIMITS, WORKSHOP_BOUNDS);
        }
      }
      syncViewportSize();
      return;
    }

    const curBounds = state.uiMode === "reference" ? state.refBounds : state.workshopBounds;
    const matchesCurrent =
      payload &&
      typeof payload.width === "number" &&
      typeof payload.height === "number" &&
      Math.abs(payload.width - curBounds.width) <= 2 &&
      Math.abs(payload.height - curBounds.height) <= 2;

    const matchesSelf =
      lastSelfBounds &&
      now - lastSelfBounds.at < 450 &&
      payload &&
      Math.abs(Number(payload.width) - lastSelfBounds.width) <= 2 &&
      Math.abs(Number(payload.height) - lastSelfBounds.height) <= 2;

    if (!matchesSelf) {
      const saved = await storeGetJson(STATE_KEY);
      if (saved && (saved.uiMode === "reference" || saved.uiMode === "workshop") && saved.uiMode !== state.uiMode) {
        applyUiMode(saved.uiMode, false);
      }
    }
    if (payload && typeof payload.width === "number" && typeof payload.height === "number") {
      if (state.uiMode === "reference") {
        state.refBounds = clampBounds(payload, REF_LIMITS, REF_BOUNDS);
      } else {
        state.workshopBounds = clampBounds(payload, WORKSHOP_LIMITS, WORKSHOP_BOUNDS);
      }
    }
    syncViewportSize();
  });
}

const hudHelpVerEl = document.getElementById("hudHelpVersion");
if (hudHelpVerEl) {
  hudHelpVerEl.textContent = `chi3d v${APP_VERSION}`;
}

syncAllUI();
restoreFromStore().then(() => {
  refreshDocStatus();
  syncViewportSize(true);
  pushHostStatus();
  window.dispatchEvent(new CustomEvent("chi3d-boot-ready"));
});
