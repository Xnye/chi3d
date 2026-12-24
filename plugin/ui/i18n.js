// chi3d (xnye.chi3d) v1.0.0 - Lightweight zh-CN / en bilingual UI localization.
// Defaults to host/browser locale and supports live switching via ReveriePaint settings.

const DICT = {
  "zh-CN": {
    "tab.model": "模型",
    "tab.pose": "姿态",
    "tab.light": "渲染",
    "tab.stamp": "落图",
    "style.clay": "石膏素模",
    "style.cel": "三渲二",
    "style.matcap": "雕塑 MatCap",
    "style.wireframe": "透视线框",
    "style.original": "外部原材质",
    "pose.presets": "动作库",
    "pose.extremities": "手足",
    "pose.joints": "部位",
    "pose.saved": "收藏",
    "pose.search": "搜索动作 / 分类...",
    "pose.blend": "姿态混合",
    "pose.snapFloor": "一键贴地",
    "pose.undo": "撤销姿态",
    "pose.redo": "重做姿态",
    "pose.mirror": "左右镜像",
    "pose.reset": "重置姿态",
    "pose.random": "随机姿态",
    "cam.undo": "撤销视角",
    "cam.syncGuide": "同步透视尺",
    "cam.syncGuideActive": "已同步 3D 透视尺",
    "cam.followMirror": "跟随画布镜像",
    "render.style": "着色",
    "render.light": "布光",
    "render.lens": "镜头",
    "render.groundShadow": "地面投影",
    "render.sobelInk": "内轮廓线",
    "stamp.export": "导出画布",
    "stamp.download": "下载 PNG",
    "stamp.single": "合并单层",
    "stamp.multipass": "多通道组",
    "stamp.preview": "预览",
    "stamp.ctaExport": "导出到画布",
    "stamp.ctaMulti": "导出多通道图层组",
    "stamp.ctaDownload": "下载透明 PNG",
    "hud.overlays": "视口辅助",
    "hud.grid": "地面网格",
    "hud.com": "重心铅垂线",
    "hud.contact": "贴地指示",
    "hud.groundShadow": "地面投影",
    "hud.clothCrease": "褶皱沟线",
    "hud.lock": "锁定视角",
    "hud.ref": "参考小窗",
    "hud.help": "按钮说明",
    "hud.ik": "IK 拉拽",
    "hud.lookAt": "一键看镜头",
    "hud.snapFloor": "自动贴地",
    "hud.camUndo": "撤销视角",
    "hud.resetCam": "复位视角",
    "hud.collapse": "收起面板",
    "toast.snappedFloor": "已自动贴合地面",
    "toast.guideSynced": "已同步至 ReveriePaint 3D 透视尺",
    "toast.guideFailed": "同步透视尺失败",
    "toast.camUndone": "已恢复上一视角",
    "toast.poseRedone": "已重做姿态",
    "toast.poseUndone": "已撤销上一步姿态",
    "toast.contextLost": "WebGL 上下文暂时丢失，正在恢复...",
    "toast.contextRestored": "WebGL 视口已恢复",
    "toast.saveOverflow": "存储空间已满，请删除旧动作后再保存"
  },
  en: {
    "tab.model": "Model",
    "tab.pose": "Pose",
    "tab.light": "Render",
    "tab.stamp": "Stamp",
    "style.clay": "Clay",
    "style.cel": "Cel Toon",
    "style.matcap": "MatCap",
    "style.wireframe": "Wireframe",
    "style.original": "Original",
    "pose.presets": "Poses",
    "pose.extremities": "Hands/Feet",
    "pose.joints": "Joints",
    "pose.saved": "Saved",
    "pose.search": "Search poses...",
    "pose.blend": "Pose Blend",
    "pose.snapFloor": "Snap Floor",
    "pose.undo": "Undo Pose",
    "pose.redo": "Redo Pose",
    "pose.mirror": "Mirror Pose",
    "pose.reset": "Reset Pose",
    "pose.random": "Random Pose",
    "cam.undo": "Undo Camera",
    "cam.syncGuide": "Sync 3D Guide",
    "cam.syncGuideActive": "3D Perspective Synced",
    "cam.followMirror": "Follow Canvas Flip",
    "render.style": "Shading",
    "render.light": "Lighting",
    "render.lens": "Lens",
    "render.groundShadow": "Floor Shadow",
    "render.sobelInk": "Inner Ink",
    "stamp.export": "To Canvas",
    "stamp.download": "Save PNG",
    "stamp.single": "Single Layer",
    "stamp.multipass": "Multi-Pass",
    "stamp.preview": "Preview",
    "stamp.ctaExport": "Stamp to Canvas",
    "stamp.ctaMulti": "Stamp Render Passes",
    "stamp.ctaDownload": "Download PNG",
    "hud.overlays": "Viewport Aids",
    "hud.grid": "Floor Grid",
    "hud.com": "Center of Mass",
    "hud.contact": "Ground Contact",
    "hud.groundShadow": "Floor Shadow",
    "hud.clothCrease": "Cloth Creases",
    "hud.lock": "Lock View",
    "hud.ref": "Mini Reference",
    "hud.help": "HUD Guide",
    "hud.ik": "IK Drag",
    "hud.lookAt": "Look at Camera",
    "hud.snapFloor": "Snap to Floor",
    "hud.camUndo": "Undo Camera",
    "hud.resetCam": "Reset View",
    "hud.collapse": "Collapse Sheet",
    "toast.snappedFloor": "Snapped figure to ground",
    "toast.guideSynced": "Synced 3D camera to ReveriePaint perspective guide",
    "toast.guideFailed": "Perspective guide sync failed",
    "toast.camUndone": "Restored previous camera angle",
    "toast.poseRedone": "Redid pose",
    "toast.poseUndone": "Undid pose",
    "toast.contextLost": "WebGL context lost, recovering...",
    "toast.contextRestored": "WebGL viewport restored",
    "toast.saveOverflow": "Storage full — delete an older pose first"
  }
};

let currentLocale = detectDefaultLocale();

export function detectDefaultLocale() {
  const nav = (typeof navigator !== "undefined" && (navigator.language || (navigator.languages && navigator.languages[0]))) || "zh-CN";
  return String(nav).toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

export function getLocale() {
  return currentLocale;
}

export function setLocale(loc) {
  if (loc === "auto" || !loc) {
    currentLocale = detectDefaultLocale();
  } else {
    currentLocale = String(loc).toLowerCase().startsWith("zh") ? "zh-CN" : "en";
  }
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = currentLocale;
  }
  return currentLocale;
}

export function t(key, fallback = "") {
  const table = DICT[currentLocale] || DICT["zh-CN"];
  if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  const zh = DICT["zh-CN"];
  if (Object.prototype.hasOwnProperty.call(zh, key)) return zh[key];
  return fallback || key;
}

/** Apply localized labels to static DOM nodes carrying `data-i18n` / `data-i18n-title` / `data-i18n-placeholder`. */
export function applyDomI18n(root = typeof document !== "undefined" ? document : null) {
  if (!root) return;
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key, el.textContent);
  });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) {
      const text = t(key, el.getAttribute("title") || "");
      el.setAttribute("title", text);
      if (el.hasAttribute("data-help")) el.setAttribute("data-help", text);
    }
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key) el.setAttribute("placeholder", t(key, el.getAttribute("placeholder") || ""));
  });
}
