// chi3d (xnye.chi3d) - Articulated mannequin joint definitions, limits, and 90 built-in pose presets.
// Coordinate convention (Three.js right-handed, character facing +Z, +Y up, +X = character's left):
// - Upper body (+Y): +rx leans forward, +ry turns to char-left, +rz leans to char-right
// - Hanging limbs (-Y): -rx swings forward, +rx swings backward;
//   elbows flex at -rx (-152..5), knees bend at +rx (0..158);
//   lShoulder/lHip abduct outward at +rz, rShoulder/rHip abduct outward at -rz;
//   lShoulder/rShoulder shrug elevates (+Y) and gently protracts (+Z, inward) clavicle.

export const JOINT_DEFS = [
  {
    id: "pelvis",
    label: "骨盆 / 重心",
    group: "躯干",
    axes: [
      { key: "rx", label: "前倾/后仰", min: -180, max: 180, step: 1 },
      { key: "ry", label: "水平转向", min: -180, max: 180, step: 1 },
      { key: "rz", label: "侧倾", min: -180, max: 180, step: 1 },
      { key: "ty", label: "重心高低", min: -0.85, max: 0.60, step: 0.02 }
    ]
  },
  {
    id: "spine",
    label: "腰腹",
    group: "躯干",
    axes: [
      { key: "rx", label: "弯腰/挺腰", min: -45, max: 65, step: 1 },
      { key: "ry", label: "扭腰", min: -55, max: 55, step: 1 },
      { key: "rz", label: "侧弯", min: -45, max: 45, step: 1 }
    ]
  },
  {
    id: "chest",
    label: "胸腔",
    group: "躯干",
    axes: [
      { key: "rx", label: "含胸/挺胸", min: -40, max: 55, step: 1 },
      { key: "ry", label: "转胸", min: -60, max: 60, step: 1 },
      { key: "rz", label: "侧倾", min: -45, max: 45, step: 1 }
    ]
  },
  {
    id: "head",
    label: "头部 / 颈",
    group: "躯干",
    axes: [
      { key: "rx", label: "低头/抬头", min: -60, max: 65, step: 1 },
      { key: "ry", label: "左看/右看", min: -85, max: 85, step: 1 },
      { key: "rz", label: "歪头", min: -48, max: 48, step: 1 }
    ]
  },
  {
    id: "lShoulder",
    label: "左肩 / 上臂",
    group: "左上肢",
    axes: [
      { key: "rx", label: "前举/后摆", min: -175, max: 95, step: 1 },
      { key: "ry", label: "内旋/外旋", min: -105, max: 105, step: 1 },
      { key: "rz", label: "侧抬", min: -25, max: 170, step: 1 },
      { key: "shrug", label: "耸肩/沉肩", min: -20, max: 35, step: 1 }
    ]
  },
  {
    id: "lElbow",
    label: "左肘 / 前臂",
    group: "左上肢",
    axes: [
      { key: "rx", label: "屈肘", min: -152, max: 5, step: 1 },
      { key: "ry", label: "前臂旋转", min: -105, max: 105, step: 1 }
    ]
  },
  {
    id: "lHand",
    label: "左手腕",
    group: "左上肢",
    axes: [
      { key: "rx", label: "桡偏/尺偏", min: -75, max: 75, step: 1 },
      { key: "rz", label: "掌屈/背伸", min: -65, max: 65, step: 1 }
    ]
  },
  {
    id: "rShoulder",
    label: "右肩 / 上臂",
    group: "右上肢",
    axes: [
      { key: "rx", label: "前举/后摆", min: -175, max: 95, step: 1 },
      { key: "ry", label: "外旋/内旋", min: -105, max: 105, step: 1 },
      { key: "rz", label: "侧抬", min: -170, max: 25, step: 1 },
      { key: "shrug", label: "耸肩/沉肩", min: -20, max: 35, step: 1 }
    ]
  },
  {
    id: "rElbow",
    label: "右肘 / 前臂",
    group: "右上肢",
    axes: [
      { key: "rx", label: "屈肘", min: -152, max: 5, step: 1 },
      { key: "ry", label: "前臂旋转", min: -105, max: 105, step: 1 }
    ]
  },
  {
    id: "rHand",
    label: "右手腕",
    group: "右上肢",
    axes: [
      { key: "rx", label: "桡偏/尺偏", min: -75, max: 75, step: 1 },
      { key: "rz", label: "掌屈/背伸", min: -65, max: 65, step: 1 }
    ]
  },
  {
    id: "lHip",
    label: "左髋 / 大腿",
    group: "左下肢",
    axes: [
      { key: "rx", label: "抬腿/后伸", min: -150, max: 65, step: 1 },
      { key: "ry", label: "内旋/外旋", min: -65, max: 70, step: 1 },
      { key: "rz", label: "外展/内收", min: -35, max: 95, step: 1 }
    ]
  },
  {
    id: "lKnee",
    label: "左膝 / 小腿",
    group: "左下肢",
    axes: [
      { key: "rx", label: "屈膝", min: 0, max: 158, step: 1 }
    ]
  },
  {
    id: "lFoot",
    label: "左脚踝",
    group: "左下肢",
    axes: [
      { key: "rx", label: "勾脚/绷脚", min: -50, max: 72, step: 1 },
      { key: "rz", label: "内外翻", min: -36, max: 36, step: 1 }
    ]
  },
  {
    id: "rHip",
    label: "右髋 / 大腿",
    group: "右下肢",
    axes: [
      { key: "rx", label: "抬腿/后伸", min: -150, max: 65, step: 1 },
      { key: "ry", label: "外旋/内旋", min: -70, max: 65, step: 1 },
      { key: "rz", label: "外展/内收", min: -95, max: 35, step: 1 }
    ]
  },
  {
    id: "rKnee",
    label: "右膝 / 小腿",
    group: "右下肢",
    axes: [
      { key: "rx", label: "屈膝", min: 0, max: 158, step: 1 }
    ]
  },
  {
    id: "rFoot",
    label: "右脚踝",
    group: "右下肢",
    axes: [
      { key: "rx", label: "勾脚/绷脚", min: -50, max: 72, step: 1 },
      { key: "rz", label: "内外翻", min: -36, max: 36, step: 1 }
    ]
  }
];

export const JOINT_MAP = Object.create(null);
for (const def of JOINT_DEFS) {
  JOINT_MAP[def.id] = def;
}

export function createZeroPose() {
  const pose = {};
  for (const def of JOINT_DEFS) {
    const entry = {};
    for (const ax of def.axes) entry[ax.key] = 0;
    pose[def.id] = entry;
  }
  return pose;
}

export function normalizePose(raw) {
  const out = createZeroPose();
  if (!raw || typeof raw !== "object") return out;
  for (const def of JOINT_DEFS) {
    const src = raw[def.id];
    if (!src || typeof src !== "object") continue;
    for (const ax of def.axes) {
      const v = Number(src[ax.key]);
      if (Number.isFinite(v)) {
        out[def.id][ax.key] = Math.max(ax.min, Math.min(ax.max, v));
      }
    }
  }
  return out;
}

// Sparse pose serialization for compact store.* snapshots
export function compactPose(pose) {
  const out = {};
  for (const def of JOINT_DEFS) {
    const src = pose[def.id];
    if (!src) continue;
    let hasNonZero = false;
    const sub = {};
    for (const ax of def.axes) {
      const v = Number(src[ax.key]) || 0;
      if (Math.abs(v) > 1e-4) {
        sub[ax.key] = Math.round(v * 100) / 100;
        hasNonZero = true;
      }
    }
    if (hasNonZero) out[def.id] = sub;
  }
  return out;
}

const SYM_PAIRS = [
  ["lShoulder", "rShoulder"],
  ["lElbow", "rElbow"],
  ["lHand", "rHand"],
  ["lHip", "rHip"],
  ["lKnee", "rKnee"],
  ["lFoot", "rFoot"]
];

const CENTER_JOINTS = ["pelvis", "spine", "chest", "head"];

export function mirrorPose(pose) {
  const src = normalizePose(pose);
  const dst = createZeroPose();

  for (const id of CENTER_JOINTS) {
    const s = src[id];
    const d = dst[id];
    if ("rx" in d) d.rx = s.rx;
    if ("ry" in d) d.ry = -s.ry;
    if ("rz" in d) d.rz = -s.rz;
    if ("ty" in d) d.ty = s.ty;
  }

  for (const [lid, rid] of SYM_PAIRS) {
    const sl = src[lid];
    const sr = src[rid];
    const dl = dst[lid];
    const dr = dst[rid];
    for (const key of Object.keys(dl)) {
      if (key === "ry" || key === "rz") {
        dl[key] = -sr[key];
        dr[key] = -sl[key];
      } else {
        dl[key] = sr[key];
        dr[key] = sl[key];
      }
    }
  }
  return normalizePose(dst);
}

export const UPPER_BODY_JOINTS = [
  "spine", "chest", "head",
  "lShoulder", "lElbow", "lHand",
  "rShoulder", "rElbow", "rHand"
];

export const LOWER_BODY_JOINTS = [
  "pelvis",
  "lHip", "lKnee", "lFoot",
  "rHip", "rKnee", "rFoot"
];

export function mergePoseByScope(currentPose, targetPose, scope = "full") {
  const cur = normalizePose(currentPose);
  const tgt = normalizePose(targetPose);
  if (scope === "upper") {
    for (const id of UPPER_BODY_JOINTS) cur[id] = { ...tgt[id] };
    return normalizePose(cur);
  }
  if (scope === "lower") {
    for (const id of LOWER_BODY_JOINTS) cur[id] = { ...tgt[id] };
    return normalizePose(cur);
  }
  return tgt;
}

export const POSE_CATEGORIES = [
  { id: "all", name: "全部" },
  { id: "daily", name: "日常" },
  { id: "action", name: "动态" },
  { id: "floor", name: "坐卧" },
  { id: "illust", name: "插画" },
  { id: "music", name: "乐器" }
];

// 90 curated anatomical, illustration & conservatory instrument pose presets
export const POSE_PRESETS = [
  {
    id: "stand",
    cat: "daily",
    name: "自然站姿",
    pose: {
      pelvis: { rx: 2, ry: -8, rz: 4, ty: -0.02 },
      spine: { rx: -2, ry: 5, rz: -4 },
      chest: { rx: -2, ry: 6, rz: -3 },
      head: { rx: 3, ry: -6, rz: 4 },
      lShoulder: { rx: 4, ry: 8, rz: 10 },
      lElbow: { rx: -16, ry: -10 },
      lHand: { rx: 6, rz: -4 },
      rShoulder: { rx: -6, ry: -10, rz: -12 },
      rElbow: { rx: -22, ry: 12 },
      rHand: { rx: 4, rz: 4 },
      lHip: { rx: -6, ry: 10, rz: 7 },
      lKnee: { rx: 14 },
      lFoot: { rx: -4, rz: -4 },
      rHip: { rx: 4, ry: -6, rz: -3 },
      rKnee: { rx: 4 },
      rFoot: { rx: 0, rz: 3 }
    }
  },
  {
    id: "apose",
    cat: "daily",
    name: "基准 A 姿",
    pose: {
      pelvis: { ty: 0 },
      lShoulder: { rz: 24 },
      lElbow: { rx: -8 },
      rShoulder: { rz: -24 },
      rElbow: { rx: -8 },
      lHip: { rz: 5 },
      rHip: { rz: -5 }
    }
  },
  {
    id: "hiprest",
    cat: "daily",
    name: "叉腰立姿",
    pose: {
      pelvis: { rx: -2, ry: -14, rz: 8, ty: -0.03 },
      spine: { rx: -4, ry: 8, rz: -8 },
      chest: { rx: -4, ry: 10, rz: -6 },
      head: { rx: 4, ry: -10, rz: 8 },
      lShoulder: { rx: 65, ry: -45, rz: 70 },
      lElbow: { rx: -105, ry: 15 },
      lHand: { rx: 20, rz: 20 },
      rShoulder: { rx: -6, ry: -8, rz: -10 },
      rElbow: { rx: -18, ry: 10 },
      lHip: { rx: -8, ry: 14, rz: 12 },
      lKnee: { rx: 18 },
      lFoot: { rx: 10 },
      rHip: { rx: 6, ry: -4, rz: -6 },
      rKnee: { rx: 2 },
      rFoot: { rx: 0, rz: 6 }
    }
  },
  {
    id: "lookback",
    cat: "daily",
    name: "回眸转身",
    pose: {
      pelvis: { rx: 4, ry: 138, rz: -5, ty: -0.02 },
      spine: { rx: -4, ry: 22, rz: 4 },
      chest: { rx: -6, ry: 32, rz: 4 },
      head: { rx: 4, ry: 58, rz: -8 },
      lShoulder: { rx: 8, ry: 10, rz: 14 },
      lElbow: { rx: -30, ry: -14 },
      rShoulder: { rx: -16, ry: -18, rz: -18 },
      rElbow: { rx: -46, ry: 20 },
      lHip: { rx: 6, ry: 6, rz: 6 },
      lKnee: { rx: 8 },
      rHip: { rx: -12, ry: -10, rz: -6 },
      rKnee: { rx: 22 },
      rFoot: { rx: 16 }
    }
  },
  {
    id: "armsCrossed",
    cat: "daily",
    name: "抱臂站立",
    pose: {
      pelvis: { rx: -2, ry: 10, rz: -5, ty: -0.02 },
      spine: { rx: -3, ry: -6, rz: 4 },
      chest: { rx: -4, ry: -6, rz: 3 },
      head: { rx: 5, ry: 8, rz: -5 },
      lShoulder: { rx: -36, ry: -32, rz: 14 },
      lElbow: { rx: -112, ry: 22 },
      lHand: { rx: 10 },
      rShoulder: { rx: -40, ry: 34, rz: -14 },
      rElbow: { rx: -118, ry: -24 },
      rHand: { rx: 10 },
      lHip: { rx: 4, ry: 6, rz: 5 },
      lKnee: { rx: 4 },
      rHip: { rx: -8, ry: -12, rz: -9 },
      rKnee: { rx: 14 },
      rFoot: { rx: 4 }
    }
  },
  {
    id: "wave",
    cat: "daily",
    name: "举手挥手",
    pose: {
      pelvis: { rx: 0, ry: -10, rz: 6, ty: -0.02 },
      spine: { rx: -3, ry: 6, rz: -6 },
      chest: { rx: -4, ry: 8, rz: -6 },
      head: { rx: 2, ry: -8, rz: 10 },
      rShoulder: { rx: -132, ry: -14, rz: -42 },
      rElbow: { rx: -58, ry: 18 },
      rHand: { rx: -12, rz: 14 },
      lShoulder: { rx: 6, ry: 14, rz: 20 },
      lElbow: { rx: -48, ry: -26 },
      lHip: { rx: -8, ry: 10, rz: 8 },
      lKnee: { rx: 14 },
      lFoot: { rx: 6 },
      rHip: { rx: 4, ry: -6, rz: -5 },
      rKnee: { rx: 3 }
    }
  },
  {
    id: "think",
    cat: "daily",
    name: "托腮思考",
    pose: {
      pelvis: { rx: 2, ry: -8, rz: 4, ty: -0.02 },
      spine: { rx: 4, ry: 4, rz: -3 },
      chest: { rx: 4, ry: 6, rz: -3 },
      head: { rx: 14, ry: -8, rz: -10 },
      rShoulder: { rx: -62, ry: 30, rz: -14 },
      rElbow: { rx: -128, ry: -20 },
      rHand: { rx: -20 },
      lShoulder: { rx: -32, ry: -36, rz: 16 },
      lElbow: { rx: -98, ry: 20 },
      lHand: { rx: 8 },
      lHip: { rx: -6, ry: 10, rz: 7 },
      lKnee: { rx: 12 },
      rHip: { rx: 4, ry: -6, rz: -4 },
      rKnee: { rx: 4 }
    }
  },
  {
    id: "stretch",
    cat: "daily",
    name: "伸懒腰",
    pose: {
      pelvis: { rx: -8, ry: 0, rz: 2, ty: 0.01 },
      spine: { rx: -10, ry: 0, rz: -3 },
      chest: { rx: -14, ry: 4, rz: -4 },
      head: { rx: -16, ry: -4, rz: 6 },
      lShoulder: { rx: -158, ry: 10, rz: 26 },
      lElbow: { rx: -24, ry: -12 },
      lHand: { rx: -18 },
      rShoulder: { rx: -154, ry: -10, rz: -28 },
      rElbow: { rx: -26, ry: 12 },
      rHand: { rx: -18 },
      lHip: { rx: 4, ry: 8, rz: 9 },
      lKnee: { rx: 4 },
      rHip: { rx: -4, ry: -8, rz: -9 },
      rKnee: { rx: 6 }
    }
  },
  {
    id: "bow",
    cat: "daily",
    name: "鞠躬致意",
    pose: {
      pelvis: { rx: 30, ry: 0, rz: 0, ty: -0.05 },
      spine: { rx: 18, ry: 0, rz: 0 },
      chest: { rx: 10, ry: 0, rz: 0 },
      head: { rx: 14, ry: 0, rz: 0 },
      lShoulder: { rx: -46, ry: -8, rz: 8 },
      lElbow: { rx: -18, ry: 12 },
      rShoulder: { rx: -46, ry: 8, rz: -8 },
      rElbow: { rx: -18, ry: -12 },
      lHip: { rx: -28, rz: 4 },
      lKnee: { rx: 10 },
      lFoot: { rx: -6 },
      rHip: { rx: -28, rz: -4 },
      rKnee: { rx: 10 },
      rFoot: { rx: -6 }
    }
  },
  {
    id: "walk",
    cat: "action",
    name: "行走动态",
    pose: {
      pelvis: { rx: 4, ry: -10, rz: -3, ty: -0.04 },
      spine: { rx: 4, ry: 8, rz: 3 },
      chest: { rx: 4, ry: 10, rz: 2 },
      head: { rx: -4, ry: -8, rz: -2 },
      lShoulder: { rx: -32, ry: 6, rz: 8 },
      lElbow: { rx: -38, ry: -15 },
      rShoulder: { rx: 28, ry: -8, rz: -8 },
      rElbow: { rx: -20, ry: 10 },
      lHip: { rx: 24, ry: 4, rz: 3 },
      lKnee: { rx: 26 },
      lFoot: { rx: 18 },
      rHip: { rx: -32, ry: -4, rz: -3 },
      rKnee: { rx: 12 },
      rFoot: { rx: -10 }
    }
  },
  {
    id: "run",
    cat: "action",
    name: "奔跑冲刺",
    pose: {
      pelvis: { rx: 16, ry: -14, rz: -4, ty: -0.08 },
      spine: { rx: 12, ry: 12, rz: 4 },
      chest: { rx: 10, ry: 16, rz: 3 },
      head: { rx: -18, ry: -14, rz: -2 },
      lShoulder: { rx: -58, ry: 15, rz: 14 },
      lElbow: { rx: -96, ry: -35 },
      rShoulder: { rx: 46, ry: -12, rz: -12 },
      rElbow: { rx: -82, ry: 25 },
      lHip: { rx: 38, ry: 4, rz: 4 },
      lKnee: { rx: 72 },
      lFoot: { rx: 28 },
      rHip: { rx: -66, ry: -6, rz: -4 },
      rKnee: { rx: 46 },
      rFoot: { rx: -12 }
    }
  },
  {
    id: "jump",
    cat: "action",
    name: "腾跃空中",
    pose: {
      pelvis: { rx: -8, ry: 12, rz: -6, ty: 0.22 },
      spine: { rx: -10, ry: -10, rz: 6 },
      chest: { rx: -8, ry: -12, rz: 6 },
      head: { rx: 14, ry: 10, rz: -6 },
      lShoulder: { rx: -135, ry: 10, rz: 28 },
      lElbow: { rx: -36, ry: -18 },
      rShoulder: { rx: 32, ry: -14, rz: -38 },
      rElbow: { rx: -62, ry: 15 },
      lHip: { rx: -74, ry: 10, rz: 12 },
      lKnee: { rx: 94 },
      lFoot: { rx: 40 },
      rHip: { rx: 22, ry: -8, rz: -10 },
      rKnee: { rx: 52 },
      rFoot: { rx: 48 }
    }
  },
  {
    id: "punch",
    cat: "action",
    name: "出拳格斗",
    pose: {
      pelvis: { rx: 8, ry: -34, rz: 0, ty: -0.09 },
      spine: { rx: 8, ry: -16, rz: -4 },
      chest: { rx: 6, ry: -20, rz: -4 },
      head: { rx: -6, ry: 54, rz: 4 },
      rShoulder: { rx: -90, ry: -16, rz: -12 },
      rElbow: { rx: -8, ry: 20 },
      rHand: { rx: 0, rz: 0 },
      lShoulder: { rx: -42, ry: 34, rz: 26 },
      lElbow: { rx: -112, ry: -55 },
      lHand: { rx: 12 },
      lHip: { rx: -38, ry: 18, rz: 14 },
      lKnee: { rx: 36 },
      lFoot: { rx: -6 },
      rHip: { rx: 28, ry: -16, rz: -14 },
      rKnee: { rx: 20 },
      rFoot: { rx: 18 }
    }
  },
  {
    id: "sword",
    cat: "action",
    name: "挥剑斩击",
    pose: {
      pelvis: { rx: 10, ry: 28, rz: -5, ty: -0.10 },
      spine: { rx: 8, ry: 18, rz: 5 },
      chest: { rx: 6, ry: 22, rz: 5 },
      head: { rx: -6, ry: -46, rz: -4 },
      rShoulder: { rx: -122, ry: -24, rz: -34 },
      rElbow: { rx: -44, ry: 30 },
      rHand: { rx: -20, rz: -15 },
      lShoulder: { rx: -72, ry: 42, rz: 10 },
      lElbow: { rx: -76, ry: -40 },
      lHand: { rx: -12 },
      rHip: { rx: -40, ry: -18, rz: -14 },
      rKnee: { rx: 38 },
      rFoot: { rx: -6 },
      lHip: { rx: 26, ry: 14, rz: 14 },
      lKnee: { rx: 22 },
      lFoot: { rx: 16 }
    }
  },
  {
    id: "kick",
    cat: "action",
    name: "前高踢腿",
    pose: {
      pelvis: { rx: -14, ry: -24, rz: -10, ty: -0.05 },
      spine: { rx: -8, ry: 14, rz: 8 },
      chest: { rx: -6, ry: 16, rz: 6 },
      head: { rx: 12, ry: -6, rz: -4 },
      lShoulder: { rx: -54, ry: -18, rz: 24 },
      lElbow: { rx: -102, ry: 18 },
      rShoulder: { rx: -44, ry: 20, rz: -26 },
      rElbow: { rx: -108, ry: -20 },
      lHip: { rx: 6, ry: 16, rz: 8 },
      lKnee: { rx: 14 },
      lFoot: { rx: -4 },
      rHip: { rx: -112, ry: -10, rz: -14 },
      rKnee: { rx: 12 },
      rFoot: { rx: 44 }
    }
  },
  {
    id: "bowDraw",
    cat: "action",
    name: "拉弓瞄准",
    pose: {
      pelvis: { rx: 4, ry: -64, rz: 0, ty: -0.06 },
      spine: { rx: 2, ry: -6, rz: 2 },
      chest: { rx: 2, ry: -8, rz: 2 },
      head: { rx: 0, ry: 72, rz: -4 },
      lShoulder: { rx: -14, ry: 12, rz: 92 },
      lElbow: { rx: -6, ry: -10 },
      lHand: { rx: 0, rz: -12 },
      rShoulder: { rx: -22, ry: -22, rz: -96 },
      rElbow: { rx: -124, ry: 28 },
      rHand: { rx: 12 },
      lHip: { rx: -14, ry: 22, rz: 24 },
      lKnee: { rx: 18 },
      lFoot: { rx: -4 },
      rHip: { rx: 10, ry: -16, rz: -22 },
      rKnee: { rx: 14 },
      rFoot: { rx: 6 }
    }
  },
  {
    id: "guard",
    cat: "action",
    name: "架势格挡",
    pose: {
      pelvis: { rx: 12, ry: -24, rz: 0, ty: -0.04 },
      spine: { rx: 10, ry: 10, rz: 0 },
      chest: { rx: 8, ry: 12, rz: 0 },
      head: { rx: -14, ry: 4, rz: 0 },
      lShoulder: { rx: -86, ry: -28, rz: 18 },
      lElbow: { rx: -114, ry: 22 },
      rShoulder: { rx: -80, ry: 26, rz: -18 },
      rElbow: { rx: -108, ry: -22 },
      lHip: { rx: -42, ry: 16, rz: 14 },
      lKnee: { rx: 46 },
      lFoot: { rx: -8 },
      rHip: { rx: 24, ry: -14, rz: -14 },
      rKnee: { rx: 28 },
      rFoot: { rx: 14 }
    }
  },
  {
    id: "landing",
    cat: "action",
    name: "英雄落地",
    pose: {
      pelvis: { rx: 26, ry: -16, rz: 4, ty: -0.32 },
      spine: { rx: 20, ry: 10, rz: -4 },
      chest: { rx: 16, ry: 12, rz: -4 },
      head: { rx: -36, ry: 12, rz: 0 },
      rShoulder: { rx: -66, ry: -10, rz: -14 },
      rElbow: { rx: -12, ry: 12 },
      rHand: { rx: -58 },
      lShoulder: { rx: 46, ry: 12, rz: 36 },
      lElbow: { rx: -36, ry: -18 },
      lHip: { rx: -102, ry: 14, rz: 16 },
      lKnee: { rx: 100 },
      lFoot: { rx: -12 },
      rHip: { rx: -16, ry: -12, rz: -12 },
      rKnee: { rx: 118 },
      rFoot: { rx: 38 }
    }
  },
  {
    id: "sit",
    cat: "floor",
    name: "常规坐姿",
    pose: {
      pelvis: { rx: -6, ry: 0, rz: 0, ty: -0.44 },
      spine: { rx: 10, ry: 0, rz: 0 },
      chest: { rx: 8, ry: 4, rz: 0 },
      head: { rx: -4, ry: -6, rz: 3 },
      lShoulder: { rx: -22, ry: 14, rz: 10 },
      lElbow: { rx: -58, ry: -30 },
      lHand: { rx: 12 },
      rShoulder: { rx: -26, ry: -14, rz: -10 },
      rElbow: { rx: -64, ry: 30 },
      rHand: { rx: 10 },
      lHip: { rx: -88, ry: 8, rz: 8 },
      lKnee: { rx: 90 },
      lFoot: { rx: 8 },
      rHip: { rx: -86, ry: -6, rz: -6 },
      rKnee: { rx: 82 },
      rFoot: { rx: 10 }
    }
  },
  {
    id: "crouch",
    cat: "floor",
    name: "蹲姿蓄力",
    pose: {
      pelvis: { rx: 24, ry: -12, rz: 0, ty: -0.42 },
      spine: { rx: 22, ry: 10, rz: 0 },
      chest: { rx: 16, ry: 10, rz: 0 },
      head: { rx: -32, ry: -8, rz: 0 },
      lShoulder: { rx: -64, ry: 12, rz: 18 },
      lElbow: { rx: -36, ry: -20 },
      lHand: { rx: -45 },
      rShoulder: { rx: 34, ry: -15, rz: -26 },
      rElbow: { rx: -65, ry: 20 },
      lHip: { rx: -116, ry: 14, rz: 18 },
      lKnee: { rx: 112 },
      lFoot: { rx: -12 },
      rHip: { rx: -32, ry: -12, rz: -16 },
      rKnee: { rx: 118 },
      rFoot: { rx: 42 }
    }
  },
  {
    id: "seiza",
    cat: "floor",
    name: "正坐跪姿",
    pose: {
      pelvis: { rx: 4, ry: 0, rz: 0, ty: -0.58 },
      spine: { rx: -2, ry: 0, rz: 0 },
      chest: { rx: -2, ry: 0, rz: 0 },
      head: { rx: 4, ry: 0, rz: 0 },
      lShoulder: { rx: -18, ry: -12, rz: 10 },
      lElbow: { rx: -42, ry: 16 },
      lHand: { rx: 18 },
      rShoulder: { rx: -18, ry: 12, rz: -10 },
      rElbow: { rx: -42, ry: -16 },
      rHand: { rx: 18 },
      lHip: { rx: -58, ry: 4, rz: 6 },
      lKnee: { rx: 146 },
      lFoot: { rx: 65 },
      rHip: { rx: -58, ry: -4, rz: -6 },
      rKnee: { rx: 146 },
      rFoot: { rx: 65 }
    }
  },
  {
    id: "crossLeg",
    cat: "floor",
    name: "盘腿坐姿",
    pose: {
      pelvis: { rx: -12, ry: 0, rz: 0, ty: -0.78 },
      spine: { rx: 12, ry: 0, rz: 0 },
      chest: { rx: 8, ry: 0, rz: 0 },
      head: { rx: -4, ry: -4, rz: 2 },
      lShoulder: { rx: -20, ry: 10, rz: 16 },
      lElbow: { rx: -54, ry: -18 },
      lHand: { rx: 16 },
      rShoulder: { rx: -20, ry: -10, rz: -16 },
      rElbow: { rx: -54, ry: 18 },
      rHand: { rx: 16 },
      lHip: { rx: -130, ry: 65, rz: 36 },
      lKnee: { rx: 124 },
      lFoot: { rx: 0, rz: -26 },
      rHip: { rx: -128, ry: -65, rz: -34 },
      rKnee: { rx: 122 },
      rFoot: { rx: 0, rz: 26 }
    }
  },
  {
    id: "kneelOne",
    cat: "floor",
    name: "单膝跪地",
    pose: {
      pelvis: { rx: 6, ry: -10, rz: 0, ty: -0.41 },
      spine: { rx: 4, ry: 6, rz: 0 },
      chest: { rx: 2, ry: 6, rz: 0 },
      head: { rx: -4, ry: -6, rz: 0 },
      lShoulder: { rx: -32, ry: 10, rz: 10 },
      lElbow: { rx: -62, ry: -24 },
      rShoulder: { rx: 6, ry: -8, rz: -12 },
      rElbow: { rx: -26, ry: 12 },
      lHip: { rx: -102, ry: 6, rz: 8 },
      lKnee: { rx: 98 },
      lFoot: { rx: 0 },
      rHip: { rx: 2, ry: -4, rz: -6 },
      rKnee: { rx: 98 },
      rFoot: { rx: 56 }
    }
  },
  {
    id: "recline",
    cat: "floor",
    name: "半卧斜倚",
    pose: {
      pelvis: { rx: -36, ry: -16, rz: 8, ty: -0.80 },
      spine: { rx: 16, ry: 10, rz: -6 },
      chest: { rx: 12, ry: 10, rz: -6 },
      head: { rx: 12, ry: -10, rz: 8 },
      lShoulder: { rx: 44, ry: 10, rz: 26 },
      lElbow: { rx: -20, ry: -10 },
      lHand: { rx: -58 },
      rShoulder: { rx: -38, ry: -16, rz: -16 },
      rElbow: { rx: -56, ry: 25 },
      lHip: { rx: -104, ry: 14, rz: 14 },
      lKnee: { rx: 98 },
      lFoot: { rx: 16 },
      rHip: { rx: -68, ry: -10, rz: -10 },
      rKnee: { rx: 16 },
      rFoot: { rx: 28 }
    }
  },
  // ---- Expanded 12 Additional Human Poses (Total 36) ----
  {
    id: "handsBehind",
    cat: "daily",
    name: "背手站立",
    pose: {
      pelvis: { rx: -2, ry: -10, rz: 4, ty: -0.02 },
      spine: { rx: -4, ry: 6, rz: -4 },
      chest: { rx: -6, ry: 8, rz: -3 },
      head: { rx: 4, ry: -10, rz: 7 },
      lShoulder: { rx: 26, ry: -18, rz: 16 },
      lElbow: { rx: -58, ry: 34 },
      lHand: { rx: 12 },
      rShoulder: { rx: 26, ry: 18, rz: -16 },
      rElbow: { rx: -58, ry: -34 },
      rHand: { rx: 12 },
      lHip: { rx: -4, ry: 8, rz: 6 },
      lKnee: { rx: 8 },
      rHip: { rx: 4, ry: -6, rz: -4 },
      rKnee: { rx: 4 }
    }
  },
  {
    id: "pointForward",
    cat: "daily",
    name: "前指姿态",
    pose: {
      pelvis: { rx: 4, ry: -22, rz: 3, ty: -0.03 },
      spine: { rx: 2, ry: 10, rz: -3 },
      chest: { rx: 2, ry: 14, rz: -2 },
      head: { rx: -2, ry: -4, rz: 2 },
      rShoulder: { rx: -88, ry: -6, rz: -8 },
      rElbow: { rx: -6, ry: 8 },
      rHand: { rx: 0, rz: 0 },
      lShoulder: { rx: 10, ry: 20, rz: 32 },
      lElbow: { rx: -84, ry: -46 },
      lHand: { rx: 18 },
      lHip: { rx: -18, ry: 12, rz: 10 },
      lKnee: { rx: 18 },
      lFoot: { rx: -4 },
      rHip: { rx: 14, ry: -10, rz: -8 },
      rKnee: { rx: 8 },
      rFoot: { rx: 8 }
    }
  },
  {
    id: "leanWall",
    cat: "daily",
    name: "倚靠松弛",
    pose: {
      pelvis: { rx: -10, ry: 14, rz: -8, ty: -0.04 },
      spine: { rx: 6, ry: -6, rz: 8 },
      chest: { rx: 4, ry: -6, rz: 6 },
      head: { rx: 8, ry: 14, rz: -8 },
      lShoulder: { rx: 12, ry: -10, rz: 12 },
      lElbow: { rx: -36, ry: 18 },
      rShoulder: { rx: -14, ry: 18, rz: -18 },
      rElbow: { rx: -68, ry: -24 },
      lHip: { rx: -14, ry: 10, rz: 6 },
      lKnee: { rx: 10 },
      rHip: { rx: -28, ry: -14, rz: -10 },
      rKnee: { rx: 64 },
      rFoot: { rx: 28 }
    }
  },
  {
    id: "salute",
    cat: "daily",
    name: "立正敬礼",
    pose: {
      pelvis: { rx: -2, ry: 0, rz: 0, ty: 0 },
      spine: { rx: -3, ry: 0, rz: 0 },
      chest: { rx: -4, ry: 0, rz: 0 },
      head: { rx: -2, ry: 0, rz: 0 },
      rShoulder: { rx: -74, ry: 16, rz: -48 },
      rElbow: { rx: -126, ry: -24 },
      rHand: { rx: -8, rz: 6 },
      lShoulder: { rx: 2, ry: 4, rz: 9 },
      lElbow: { rx: -10, ry: -6 },
      lHip: { rx: 0, ry: 6, rz: 4 },
      lKnee: { rx: 2 },
      rHip: { rx: 0, ry: -6, rz: -4 },
      rKnee: { rx: 2 }
    }
  },
  {
    id: "dashSlide",
    cat: "action",
    name: "低姿滑铲",
    pose: {
      pelvis: { rx: -32, ry: -26, rz: 10, ty: -0.36 },
      spine: { rx: 20, ry: 14, rz: -8 },
      chest: { rx: 16, ry: 14, rz: -6 },
      head: { rx: 12, ry: 10, rz: -4 },
      lShoulder: { rx: -42, ry: 12, rz: 46 },
      lElbow: { rx: -32, ry: -14 },
      rShoulder: { rx: 32, ry: -10, rz: -38 },
      rElbow: { rx: -24, ry: 16 },
      rHand: { rx: -48 },
      lHip: { rx: -76, ry: 10, rz: 10 },
      lKnee: { rx: 14 },
      lFoot: { rx: 22 },
      rHip: { rx: -34, ry: -24, rz: -26 },
      rKnee: { rx: 118 },
      rFoot: { rx: 34 }
    }
  },
  {
    id: "uppercut",
    cat: "action",
    name: "上勾重拳",
    pose: {
      pelvis: { rx: 10, ry: 30, rz: -8, ty: -0.06 },
      spine: { rx: -4, ry: 18, rz: 8 },
      chest: { rx: -10, ry: 22, rz: 8 },
      head: { rx: -10, ry: -46, rz: -6 },
      rShoulder: { rx: -108, ry: 24, rz: -16 },
      rElbow: { rx: -88, ry: -32 },
      rHand: { rx: 10 },
      lShoulder: { rx: -52, ry: -30, rz: 24 },
      lElbow: { rx: -116, ry: 28 },
      lHip: { rx: -46, ry: 18, rz: 16 },
      lKnee: { rx: 48 },
      lFoot: { rx: -8 },
      rHip: { rx: 22, ry: -14, rz: -14 },
      rKnee: { rx: 34 },
      rFoot: { rx: 28 }
    }
  },
  {
    id: "backflipArc",
    cat: "action",
    name: "空中反弓",
    pose: {
      pelvis: { rx: -34, ry: 8, rz: -4, ty: 0.26 },
      spine: { rx: -24, ry: -4, rz: 4 },
      chest: { rx: -22, ry: -6, rz: 4 },
      head: { rx: -24, ry: 0, rz: 0 },
      lShoulder: { rx: -124, ry: 12, rz: 46 },
      lElbow: { rx: -34, ry: -14 },
      rShoulder: { rx: -118, ry: -12, rz: -48 },
      rElbow: { rx: -38, ry: 14 },
      lHip: { rx: 26, ry: 8, rz: 12 },
      lKnee: { rx: 68 },
      lFoot: { rx: 46 },
      rHip: { rx: 14, ry: -8, rz: -10 },
      rKnee: { rx: 86 },
      rFoot: { rx: 50 }
    }
  },
  {
    id: "spinKick",
    cat: "action",
    name: "侧展高踢",
    pose: {
      pelvis: { rx: -4, ry: -56, rz: -26, ty: 0.04 },
      spine: { rx: 4, ry: 18, rz: 12 },
      chest: { rx: 4, ry: 22, rz: 10 },
      head: { rx: 2, ry: 32, rz: 10 },
      lShoulder: { rx: -42, ry: -20, rz: 36 },
      lElbow: { rx: -94, ry: 18 },
      rShoulder: { rx: -34, ry: 18, rz: -48 },
      rElbow: { rx: -86, ry: -18 },
      lHip: { rx: 4, ry: 22, rz: 20 },
      lKnee: { rx: 12 },
      lFoot: { rx: -6 },
      rHip: { rx: -38, ry: -24, rz: -78 },
      rKnee: { rx: 8 },
      rFoot: { rx: 38 }
    }
  },
  {
    id: "sneak",
    cat: "action",
    name: "潜行猫步",
    pose: {
      pelvis: { rx: 24, ry: -14, rz: 4, ty: -0.12 },
      spine: { rx: 18, ry: 10, rz: -4 },
      chest: { rx: 14, ry: 12, rz: -2 },
      head: { rx: -28, ry: -6, rz: 0 },
      lShoulder: { rx: -46, ry: -14, rz: 22 },
      lElbow: { rx: -74, ry: 18 },
      lHand: { rx: -24 },
      rShoulder: { rx: 18, ry: 14, rz: -24 },
      rElbow: { rx: -86, ry: -18 },
      rHand: { rx: -16 },
      lHip: { rx: -68, ry: 8, rz: 10 },
      lKnee: { rx: 74 },
      lFoot: { rx: -10 },
      rHip: { rx: 12, ry: -8, rz: -8 },
      rKnee: { rx: 64 },
      rFoot: { rx: 30 }
    }
  },
  {
    id: "hugKnees",
    cat: "floor",
    name: "抱膝坐姿",
    pose: {
      pelvis: { rx: -16, ry: 0, rz: 0, ty: -0.80 },
      spine: { rx: 24, ry: 0, rz: 0 },
      chest: { rx: 20, ry: 0, rz: 0 },
      head: { rx: 18, ry: -8, rz: 8 },
      lShoulder: { rx: -68, ry: -22, rz: 14 },
      lElbow: { rx: -86, ry: 26 },
      lHand: { rx: 14 },
      rShoulder: { rx: -68, ry: 22, rz: -14 },
      rElbow: { rx: -88, ry: -26 },
      rHand: { rx: 14 },
      lHip: { rx: -130, ry: 8, rz: 10 },
      lKnee: { rx: 112 },
      lFoot: { rx: 8 },
      rHip: { rx: -128, ry: -8, rz: -10 },
      rKnee: { rx: 110 },
      rFoot: { rx: 8 }
    }
  },
  {
    id: "sideSit",
    cat: "floor",
    name: "侧身坐姿",
    pose: {
      pelvis: { rx: -8, ry: 18, rz: -10, ty: -0.74 },
      spine: { rx: 6, ry: -10, rz: 10 },
      chest: { rx: 6, ry: -12, rz: 8 },
      head: { rx: 4, ry: 10, rz: -8 },
      lShoulder: { rx: 14, ry: 8, rz: 28 },
      lElbow: { rx: -8, ry: -10 },
      lHand: { rx: -58 },
      rShoulder: { rx: -26, ry: 16, rz: -14 },
      rElbow: { rx: -62, ry: -20 },
      lHip: { rx: -124, ry: 65, rz: 36 },
      lKnee: { rx: 120 },
      lFoot: { rx: 4, rz: -22 },
      rHip: { rx: -70, ry: 55, rz: 0 },
      rKnee: { rx: 146 },
      rFoot: { rx: 55, rz: -14 }
    }
  },
  {
    id: "proneChin",
    cat: "floor",
    name: "俯卧翘腿",
    pose: {
      pelvis: { rx: 88, ry: 0, rz: 0, ty: -0.82 },
      spine: { rx: -18, ry: 0, rz: 0 },
      chest: { rx: -22, ry: 0, rz: 0 },
      head: { rx: -32, ry: -6, rz: 6 },
      lShoulder: { rx: -62, ry: -60, rz: -5 },
      lElbow: { rx: -142, ry: 18 },
      lHand: { rx: -14 },
      rShoulder: { rx: -62, ry: 60, rz: 5 },
      rElbow: { rx: -142, ry: -18 },
      rHand: { rx: -14 },
      lHip: { rx: 10, ry: 4, rz: 8 },
      lKnee: { rx: 94 },
      lFoot: { rx: 44 },
      rHip: { rx: 10, ry: -4, rz: -8 },
      rKnee: { rx: 68 },
      rFoot: { rx: 40 }
    }
  },
  // ---- Expanded 24 Additional Full-Body Poses (Total 60) ----
  {
    id: "tpose",
    cat: "daily",
    name: "标准 T 姿",
    pose: {
      pelvis: { ty: 0 },
      lShoulder: { rz: 90 },
      lElbow: { rx: -2 },
      rShoulder: { rz: -90 },
      rElbow: { rx: -2 },
      lHip: { rz: 3 },
      rHip: { rz: -3 }
    }
  },
  {
    id: "peacePose",
    cat: "daily",
    name: "剪刀手比耶",
    pose: {
      pelvis: { rx: -2, ry: -12, rz: 7, ty: 0.02 },
      spine: { rx: -3, ry: 8, rz: -6 },
      chest: { rx: -4, ry: 10, rz: -5 },
      head: { rx: 4, ry: -8, rz: 12 },
      rShoulder: { rx: -80, ry: 10, rz: -40 },
      rElbow: { rx: -116, ry: -32 },
      rHand: { rx: -8, rz: 8 },
      lShoulder: { rx: 30, ry: -20, rz: 20 },
      lElbow: { rx: -82, ry: 20 },
      lHand: { rx: 20, rz: -12 },
      lHip: { rx: 4, ry: 6, rz: 5 },
      lKnee: { rx: 4 },
      lFoot: { rx: 0, rz: -4 },
      rHip: { rx: -14, ry: 12, rz: -10 },
      rKnee: { rx: 28 },
      rFoot: { rx: 14, rz: 4 }
    }
  },
  {
    id: "handsInPocket",
    cat: "daily",
    name: "插兜酷站",
    pose: {
      pelvis: { rx: -8, ry: 14, rz: -5, ty: 0.00 },
      spine: { rx: 6, ry: -8, rz: 4 },
      chest: { rx: 6, ry: -8, rz: 3 },
      head: { rx: 8, ry: 10, rz: -6 },
      lShoulder: { rx: 22, ry: -22, rz: 20 },
      lElbow: { rx: -66, ry: 20 },
      lHand: { rx: 14, rz: 8 },
      rShoulder: { rx: 22, ry: 32, rz: -18 },
      rElbow: { rx: -68, ry: -20 },
      rHand: { rx: 14, rz: -8 },
      lHip: { rx: 8, ry: 10, rz: 6 },
      lKnee: { rx: 4 },
      lFoot: { rx: 0, rz: 3 },
      rHip: { rx: -10, ry: -10, rz: -6 },
      rKnee: { rx: 14 },
      rFoot: { rx: 2, rz: -3 }
    }
  },
  {
    id: "pray",
    cat: "daily",
    name: "双手合十",
    pose: {
      pelvis: { rx: 2, ry: 0, rz: 2, ty: 0.00 },
      spine: { rx: 4, ry: 0, rz: -2 },
      chest: { rx: 4, ry: 0, rz: -2 },
      head: { rx: 16, ry: 0, rz: 4 },
      lShoulder: { rx: -28, ry: -46, rz: -3 },
      lElbow: { rx: -114, ry: -32 },
      lHand: { rx: -7, rz: 40 },
      rShoulder: { rx: -28, ry: 46, rz: 3 },
      rElbow: { rx: -114, ry: 32 },
      rHand: { rx: -7, rz: -40 },
      lHip: { rx: -4, ry: 6, rz: 5 },
      lKnee: { rx: 6 },
      lFoot: { rx: 0 },
      rHip: { rx: 2, ry: -6, rz: -4 },
      rKnee: { rx: 4 },
      rFoot: { rx: 0 }
    }
  },
  {
    id: "cheerBoth",
    cat: "daily",
    name: "双臂欢呼",
    pose: {
      pelvis: { rx: -6, ry: -6, rz: 3, ty: 0.04 },
      spine: { rx: -8, ry: 4, rz: -3 },
      chest: { rx: -10, ry: 4, rz: -3 },
      head: { rx: -14, ry: -4, rz: 6 },
      lShoulder: { rx: -152, ry: 12, rz: 34 },
      lElbow: { rx: -16, ry: -12 },
      lHand: { rx: -12, rz: -8 },
      rShoulder: { rx: -156, ry: -12, rz: -36 },
      rElbow: { rx: -14, ry: 12 },
      rHand: { rx: -12, rz: 8 },
      lHip: { rx: -8, ry: 10, rz: 12 },
      lKnee: { rx: 12 },
      lFoot: { rx: 14 },
      rHip: { rx: 6, ry: -10, rz: -10 },
      rKnee: { rx: 10 },
      rFoot: { rx: 14 }
    }
  },
  {
    id: "phoneHold",
    cat: "daily",
    name: "单手持机",
    pose: {
      pelvis: { rx: 2, ry: -8, rz: 4, ty: 0.01 },
      spine: { rx: 4, ry: 5, rz: -4 },
      chest: { rx: 6, ry: 6, rz: -3 },
      head: { rx: 26, ry: -8, rz: 4 },
      rShoulder: { rx: -24, ry: 28, rz: -12 },
      rElbow: { rx: -96, ry: -54 },
      rHand: { rx: -16, rz: -6 },
      lShoulder: { rx: -12, ry: -20, rz: 12 },
      lElbow: { rx: -48, ry: 18 },
      lHand: { rx: 6 },
      lHip: { rx: -6, ry: 10, rz: 7 },
      lKnee: { rx: 12 },
      lFoot: { rx: -2 },
      rHip: { rx: 4, ry: -6, rz: -4 },
      rKnee: { rx: 4 },
      rFoot: { rx: 0 }
    }
  },
  {
    id: "catwalk",
    cat: "daily",
    name: "模特台步",
    pose: {
      pelvis: { rx: -4, ry: -18, rz: -8, ty: 0.00 },
      spine: { rx: -4, ry: 14, rz: 8 },
      chest: { rx: -6, ry: 18, rz: 6 },
      head: { rx: -4, ry: -12, rz: -4 },
      lShoulder: { rx: 16, ry: 8, rz: 12 },
      lElbow: { rx: -18, ry: -14 },
      lHand: { rx: 12, rz: -8 },
      rShoulder: { rx: -18, ry: -8, rz: -14 },
      rElbow: { rx: -26, ry: 16 },
      rHand: { rx: 14, rz: 8 },
      lHip: { rx: -22, ry: 8, rz: -2 },
      lKnee: { rx: 8 },
      lFoot: { rx: 14 },
      rHip: { rx: 16, ry: -6, rz: -2 },
      rKnee: { rx: 18 },
      rFoot: { rx: 18 }
    }
  },
  {
    id: "carryHug",
    cat: "daily",
    name: "怀抱物件",
    pose: {
      pelvis: { rx: -6, ry: 6, rz: -3, ty: 0.00 },
      spine: { rx: -6, ry: -4, rz: 3 },
      chest: { rx: -4, ry: -4, rz: 2 },
      head: { rx: 8, ry: 4, rz: -5 },
      lShoulder: { rx: -12, ry: -22, rz: 16 },
      lElbow: { rx: -94, ry: 46 },
      lHand: { rx: 10, rz: -10 },
      rShoulder: { rx: -14, ry: 22, rz: -16 },
      rElbow: { rx: -96, ry: -46 },
      rHand: { rx: 10, rz: 10 },
      lHip: { rx: 4, ry: 8, rz: 5 },
      lKnee: { rx: 6 },
      rHip: { rx: -6, ry: -8, rz: -7 },
      rKnee: { rx: 12 }
    }
  },
  {
    id: "floatMagic",
    cat: "action",
    name: "浮空施法",
    pose: {
      pelvis: { rx: -14, ry: -18, rz: 8, ty: 0.28 },
      spine: { rx: -12, ry: 12, rz: -6 },
      chest: { rx: -12, ry: 16, rz: -6 },
      head: { rx: 14, ry: -10, rz: 8 },
      rShoulder: { rx: -88, ry: -14, rz: -24 },
      rElbow: { rx: -28, ry: 36 },
      rHand: { rx: -28, rz: 10 },
      lShoulder: { rx: -32, ry: 24, rz: 54 },
      lElbow: { rx: -54, ry: -32 },
      lHand: { rx: -18, rz: -12 },
      lHip: { rx: -34, ry: 14, rz: 12 },
      lKnee: { rx: 72 },
      lFoot: { rx: 52 },
      rHip: { rx: 10, ry: -10, rz: -8 },
      rKnee: { rx: 28 },
      rFoot: { rx: 56 }
    }
  },
  {
    id: "dualPistol",
    cat: "action",
    name: "双枪瞄准",
    pose: {
      pelvis: { rx: 10, ry: -26, rz: 0, ty: -0.07 },
      spine: { rx: 8, ry: 12, rz: 0 },
      chest: { rx: 6, ry: 16, rz: 0 },
      head: { rx: -12, ry: -4, rz: -6 },
      rShoulder: { rx: -86, ry: -8, rz: -14 },
      rElbow: { rx: -10, ry: 10 },
      rHand: { rx: 8, rz: -6 },
      lShoulder: { rx: -84, ry: -10, rz: 18 },
      lElbow: { rx: -12, ry: -10 },
      lHand: { rx: 8, rz: 6 },
      lHip: { rx: -40, ry: 16, rz: 16 },
      lKnee: { rx: 38 },
      lFoot: { rx: -8 },
      rHip: { rx: 20, ry: -14, rz: -16 },
      rKnee: { rx: 12 },
      rFoot: { rx: 14 }
    }
  },
  {
    id: "spearThrust",
    cat: "action",
    name: "长枪突刺",
    pose: {
      pelvis: { rx: 14, ry: -48, rz: -4, ty: -0.10 },
      spine: { rx: 10, ry: -10, rz: 4 },
      chest: { rx: 10, ry: -14, rz: 4 },
      head: { rx: -16, ry: 62, rz: -6 },
      lShoulder: { rx: -72, ry: 18, rz: 28 },
      lElbow: { rx: -22, ry: -26 },
      lHand: { rx: 14 },
      rShoulder: { rx: 28, ry: -24, rz: -46 },
      rElbow: { rx: -94, ry: 34 },
      rHand: { rx: 12 },
      lHip: { rx: -54, ry: 24, rz: 22 },
      lKnee: { rx: 52 },
      lFoot: { rx: -12 },
      rHip: { rx: 16, ry: -14, rz: -14 },
      rKnee: { rx: 10 },
      rFoot: { rx: 18 }
    }
  },
  {
    id: "greatSword",
    cat: "action",
    name: "扛剑肩担",
    pose: {
      pelvis: { rx: -6, ry: -20, rz: 6, ty: 0.00 },
      spine: { rx: -6, ry: 10, rz: -6 },
      chest: { rx: -6, ry: 12, rz: -6 },
      head: { rx: 8, ry: -6, rz: 4 },
      rShoulder: { rx: -52, ry: 8, rz: -24 },
      rElbow: { rx: -132, ry: -12 },
      rHand: { rx: -12, rz: -8 },
      lShoulder: { rx: 6, ry: 18, rz: 24 },
      lElbow: { rx: -36, ry: -24 },
      lHand: { rx: 8 },
      lHip: { rx: -18, ry: 16, rz: 18 },
      lKnee: { rx: 18 },
      lFoot: { rx: -4 },
      rHip: { rx: 12, ry: -14, rz: -16 },
      rKnee: { rx: 8 },
      rFoot: { rx: 4 }
    }
  },
  {
    id: "balletArabesque",
    cat: "action",
    name: "芭蕾单足",
    pose: {
      pelvis: { rx: 22, ry: -16, rz: -6, ty: 0.05 },
      spine: { rx: -12, ry: 8, rz: 4 },
      chest: { rx: -14, ry: 10, rz: 4 },
      head: { rx: -8, ry: 4, rz: -6 },
      lShoulder: { rx: -114, ry: -10, rz: 16 },
      lElbow: { rx: -18, ry: 14 },
      lHand: { rx: -18, rz: -8 },
      rShoulder: { rx: 38, ry: -12, rz: -42 },
      rElbow: { rx: -20, ry: 14 },
      rHand: { rx: -16, rz: 10 },
      lHip: { rx: -22, ry: 16, rz: 6 },
      lKnee: { rx: 6 },
      lFoot: { rx: 18 },
      rHip: { rx: 54, ry: -24, rz: -16 },
      rKnee: { rx: 12 },
      rFoot: { rx: 56 }
    }
  },
  {
    id: "sprintStart",
    cat: "action",
    name: "起跑蓄势",
    pose: {
      pelvis: { rx: 58, ry: -6, rz: 0, ty: -0.18 },
      spine: { rx: 14, ry: 4, rz: 0 },
      chest: { rx: 10, ry: 4, rz: 0 },
      head: { rx: -46, ry: 0, rz: 0 },
      lShoulder: { rx: -86, ry: 6, rz: 10 },
      lElbow: { rx: -6, ry: -8 },
      lHand: { rx: -68 },
      rShoulder: { rx: -84, ry: -6, rz: -10 },
      rElbow: { rx: -8, ry: 8 },
      rHand: { rx: -68 },
      lHip: { rx: -110, ry: 6, rz: 10 },
      lKnee: { rx: 98 },
      lFoot: { rx: 12 },
      rHip: { rx: -58, ry: -6, rz: -10 },
      rKnee: { rx: 84 },
      rFoot: { rx: 28 }
    }
  },
  {
    id: "airFall",
    cat: "action",
    name: "失重坠落",
    pose: {
      pelvis: { rx: -48, ry: 16, rz: -14, ty: 0.24 },
      spine: { rx: 10, ry: -10, rz: 10 },
      chest: { rx: 12, ry: -12, rz: 8 },
      head: { rx: 22, ry: 10, rz: -10 },
      lShoulder: { rx: -126, ry: -12, rz: 42 },
      lElbow: { rx: -32, ry: 16 },
      lHand: { rx: -18 },
      rShoulder: { rx: -94, ry: 16, rz: -46 },
      rElbow: { rx: -58, ry: -18 },
      rHand: { rx: -12 },
      lHip: { rx: -44, ry: 12, rz: 16 },
      lKnee: { rx: 78 },
      lFoot: { rx: 26 },
      rHip: { rx: -12, ry: -12, rz: -14 },
      rKnee: { rx: 36 },
      rFoot: { rx: 48 }
    }
  },
  {
    id: "throwPitch",
    cat: "action",
    name: "全力投掷",
    pose: {
      pelvis: { rx: 8, ry: -32, rz: 8, ty: -0.07 },
      spine: { rx: -6, ry: -18, rz: -6 },
      chest: { rx: -8, ry: -24, rz: -8 },
      head: { rx: 4, ry: 64, rz: 6 },
      rShoulder: { rx: -28, ry: 42, rz: -104 },
      rElbow: { rx: -98, ry: 22 },
      rHand: { rx: -28 },
      lShoulder: { rx: -68, ry: -14, rz: 58 },
      lElbow: { rx: -26, ry: 16 },
      lHand: { rx: -8 },
      lHip: { rx: -38, ry: 18, rz: 18 },
      lKnee: { rx: 36 },
      lFoot: { rx: -6 },
      rHip: { rx: 22, ry: -16, rz: -16 },
      rKnee: { rx: 14 },
      rFoot: { rx: 16 }
    }
  },
  {
    id: "wallJump",
    cat: "action",
    name: "飞跃跨栏",
    pose: {
      pelvis: { rx: 14, ry: -24, rz: 14, ty: 0.22 },
      spine: { rx: 12, ry: 12, rz: -10 },
      chest: { rx: 10, ry: 14, rz: -8 },
      head: { rx: -16, ry: 8, rz: -6 },
      lShoulder: { rx: -12, ry: 12, rz: 46 },
      lElbow: { rx: -16, ry: -14 },
      lHand: { rx: -58 },
      rShoulder: { rx: -116, ry: -16, rz: -42 },
      rElbow: { rx: -48, ry: 18 },
      rHand: { rx: -10 },
      lHip: { rx: -86, ry: 22, rz: 28 },
      lKnee: { rx: 98 },
      lFoot: { rx: -18 },
      rHip: { rx: 18, ry: -12, rz: -24 },
      rKnee: { rx: 72 },
      rFoot: { rx: 46 }
    }
  },
  {
    id: "legCrossSit",
    cat: "floor",
    name: "翘腿优雅坐",
    pose: {
      pelvis: { rx: -10, ry: -8, rz: 3, ty: -0.42 },
      spine: { rx: 10, ry: 6, rz: -3 },
      chest: { rx: 6, ry: 6, rz: -2 },
      head: { rx: -2, ry: -4, rz: 6 },
      lShoulder: { rx: -26, ry: -12, rz: 14 },
      lElbow: { rx: -66, ry: 22 },
      lHand: { rx: 16 },
      rShoulder: { rx: -18, ry: -14, rz: -16 },
      rElbow: { rx: -58, ry: 26 },
      rHand: { rx: 14 },
      lHip: { rx: -80, ry: 2, rz: -8 },
      lKnee: { rx: 94 },
      lFoot: { rx: 8 },
      rHip: { rx: -108, ry: -24, rz: 20 },
      rKnee: { rx: 78 },
      rFoot: { rx: 28 }
    }
  },
  {
    id: "wSit",
    cat: "floor",
    name: "鸭子坐姿",
    pose: {
      pelvis: { rx: -8, ry: 0, rz: 0, ty: -0.72 },
      spine: { rx: 8, ry: 0, rz: 0 },
      chest: { rx: 6, ry: 0, rz: 0 },
      head: { rx: 8, ry: -6, rz: 8 },
      lShoulder: { rx: -16, ry: -10, rz: 18 },
      lElbow: { rx: -48, ry: 16 },
      lHand: { rx: 16 },
      rShoulder: { rx: -16, ry: 10, rz: -18 },
      rElbow: { rx: -48, ry: -16 },
      rHand: { rx: 16 },
      lHip: { rx: -75, ry: -55, rz: -5 },
      lKnee: { rx: 146 },
      lFoot: { rx: 60, rz: 20 },
      rHip: { rx: -75, ry: 55, rz: 5 },
      rKnee: { rx: 146 },
      rFoot: { rx: 60, rz: -20 }
    }
  },
  {
    id: "sitBackLean",
    cat: "floor",
    name: "撑地后仰坐",
    pose: {
      pelvis: { rx: -28, ry: 0, rz: 0, ty: -0.80 },
      spine: { rx: 4, ry: 0, rz: 0 },
      chest: { rx: 2, ry: 0, rz: 0 },
      head: { rx: 14, ry: -10, rz: 6 },
      lShoulder: { rx: 38, ry: -8, rz: 28 },
      lElbow: { rx: -24, ry: -10 },
      lHand: { rx: -56 },
      rShoulder: { rx: 38, ry: 8, rz: -28 },
      rElbow: { rx: -24, ry: 10 },
      rHand: { rx: -56 },
      lHip: { rx: -118, ry: 10, rz: 12 },
      lKnee: { rx: 112 },
      lFoot: { rx: 10 },
      rHip: { rx: -72, ry: -10, rz: -12 },
      rKnee: { rx: 14 },
      rFoot: { rx: 26 }
    }
  },
  {
    id: "deepSquat",
    cat: "floor",
    name: "亚洲深蹲",
    pose: {
      pelvis: { rx: 18, ry: 0, rz: 0, ty: -0.56 },
      spine: { rx: 24, ry: 0, rz: 0 },
      chest: { rx: 18, ry: 0, rz: 0 },
      head: { rx: -34, ry: -6, rz: 4 },
      lShoulder: { rx: -66, ry: -14, rz: 18 },
      lElbow: { rx: -78, ry: 16 },
      lHand: { rx: 14 },
      rShoulder: { rx: -66, ry: 14, rz: -18 },
      rElbow: { rx: -78, ry: -16 },
      rHand: { rx: 14 },
      lHip: { rx: -126, ry: 18, rz: 20 },
      lKnee: { rx: 140 },
      lFoot: { rx: -34 },
      rHip: { rx: -126, ry: -18, rz: -20 },
      rKnee: { rx: 140 },
      rFoot: { rx: -34 }
    }
  },
  {
    id: "lieBack",
    cat: "floor",
    name: "仰卧舒展",
    pose: {
      pelvis: { rx: -90, ry: 0, rz: 0, ty: -0.78 },
      spine: { rx: 0, ry: 0, rz: 0 },
      chest: { rx: 0, ry: 0, rz: 0 },
      head: { rx: -4, ry: -14, rz: 4 },
      lShoulder: { rx: -10, ry: 30, rz: 130 },
      lElbow: { rx: -48, ry: 20 },
      lHand: { rx: 6 },
      rShoulder: { rx: 4, ry: -32, rz: -26 },
      rElbow: { rx: -16, ry: 14 },
      rHand: { rx: 10 },
      lHip: { rx: -48, ry: 8, rz: 10 },
      lKnee: { rx: 98 },
      lFoot: { rx: 28 },
      rHip: { rx: -4, ry: -10, rz: -10 },
      rKnee: { rx: 10 },
      rFoot: { rx: 24 }
    }
  },
  {
    id: "sideLie",
    cat: "floor",
    name: "侧卧慵懒",
    pose: {
      pelvis: { rx: -4, ry: 0, rz: -82, ty: -0.78 },
      spine: { rx: 2, ry: 4, rz: 14 },
      chest: { rx: 2, ry: 4, rz: 16 },
      head: { rx: 4, ry: 8, rz: 18 },
      lShoulder: { rx: -65, ry: -25, rz: 50 },
      lElbow: { rx: -140, ry: 0 },
      lHand: { rx: -16 },
      rShoulder: { rx: -24, ry: 18, rz: -14 },
      rElbow: { rx: -56, ry: -22 },
      rHand: { rx: 10 },
      lHip: { rx: -14, ry: 6, rz: -8 },
      lKnee: { rx: 24 },
      lFoot: { rx: 20 },
      rHip: { rx: -56, ry: -12, rz: -4 },
      rKnee: { rx: 86 },
      rFoot: { rx: 28 }
    }
  },
  {
    id: "allFours",
    cat: "floor",
    name: "四肢撑地",
    pose: {
      pelvis: { rx: 66, ry: 0, rz: 0, ty: -0.43 },
      spine: { rx: 14, ry: 0, rz: 0 },
      chest: { rx: 12, ry: 0, rz: 0 },
      head: { rx: -48, ry: 0, rz: 0 },
      lShoulder: { rx: -86, ry: 4, rz: 8 },
      lElbow: { rx: -24, ry: -6 },
      lHand: { rx: -62 },
      rShoulder: { rx: -86, ry: -4, rz: -8 },
      rElbow: { rx: -24, ry: 6 },
      rHand: { rx: -62 },
      lHip: { rx: -66, ry: 4, rz: 8 },
      lKnee: { rx: 94 },
      lFoot: { rx: 65 },
      rHip: { rx: -66, ry: -4, rz: -8 },
      rKnee: { rx: 94 },
      rFoot: { rx: 65 }
    }
  },
  // ---- Expanded 20 Illustration & Expressive Anime Poses (cat: "illust") ----
  {
    id: "curlFloatLook",
    cat: "illust",
    name: "蜷膝浮空回望",
    pose: {
      pelvis: { rx: -22, ry: -20, rz: -16, ty: 0.06 },
      spine: { rx: 22, ry: 18, rz: 14 },
      chest: { rx: 16, ry: 22, rz: 12 },
      head: { rx: -14, ry: -32, rz: 14 },
      rShoulder: { rx: -20, ry: 8, rz: -42, shrug: 4 },
      rElbow: { rx: -48, ry: -20 },
      rHand: { rx: 10, rz: 14 },
      lShoulder: { rx: 24, ry: -16, rz: 22, shrug: 18 },
      lElbow: { rx: -24, ry: 22 },
      lHand: { rx: -14, rz: -16 },
      rHip: { rx: -142, ry: -8, rz: -8 },
      rKnee: { rx: 134 },
      rFoot: { rx: 28, rz: 10 },
      lHip: { rx: -112, ry: 12, rz: 4 },
      lKnee: { rx: 146 },
      lFoot: { rx: 48, rz: -8 }
    }
  },
  {
    id: "fetalCurl",
    cat: "illust",
    name: "胎姿侧蜷",
    pose: {
      pelvis: { rx: -10, ry: -14, rz: -78, ty: -0.62 },
      spine: { rx: 38, ry: 10, rz: 14 },
      chest: { rx: 34, ry: 14, rz: 12 },
      head: { rx: 30, ry: -16, rz: 14 },
      lShoulder: { rx: -68, ry: -26, rz: 24, shrug: 22 },
      lElbow: { rx: -116, ry: 26 },
      lHand: { rx: 10, rz: 18 },
      rShoulder: { rx: -64, ry: 32, rz: -18, shrug: 18 },
      rElbow: { rx: -112, ry: -24 },
      rHand: { rx: 12, rz: -16 },
      lHip: { rx: -140, ry: 12, rz: 8 },
      lKnee: { rx: 144 },
      lFoot: { rx: 44, rz: -10 },
      rHip: { rx: -124, ry: -14, rz: -12 },
      rKnee: { rx: 136 },
      rFoot: { rx: 48, rz: 8 }
    }
  },
  {
    id: "zeroGDrift",
    cat: "illust",
    name: "失重仰漂",
    pose: {
      pelvis: { rx: -58, ry: 16, rz: -12, ty: 0.24 },
      spine: { rx: -18, ry: -10, rz: 10 },
      chest: { rx: -18, ry: -14, rz: 8 },
      head: { rx: -22, ry: 16, rz: -14 },
      lShoulder: { rx: -118, ry: -14, rz: 58, shrug: 8 },
      lElbow: { rx: -38, ry: 28 },
      lHand: { rx: -14, rz: -24 },
      rShoulder: { rx: -68, ry: 22, rz: -64, shrug: 6 },
      rElbow: { rx: -54, ry: -34 },
      rHand: { rx: -10, rz: 22 },
      lHip: { rx: -48, ry: 18, rz: 16 },
      lKnee: { rx: 92 },
      lFoot: { rx: 56, rz: -8 },
      rHip: { rx: 14, ry: -14, rz: -12 },
      rKnee: { rx: 32 },
      rFoot: { rx: 62, rz: 6 }
    }
  },
  {
    id: "fallReach",
    cat: "illust",
    name: "坠落伸手",
    pose: {
      pelvis: { rx: -42, ry: -22, rz: 18, ty: 0.22 },
      spine: { rx: 12, ry: 16, rz: -12 },
      chest: { rx: 10, ry: 22, rz: -10 },
      head: { rx: -16, ry: -14, rz: 12 },
      rShoulder: { rx: -116, ry: -12, rz: -22, shrug: 20 },
      rElbow: { rx: -12, ry: 42 },
      rHand: { rx: -16, rz: -18 },
      lShoulder: { rx: 28, ry: -24, rz: 58, shrug: 10 },
      lElbow: { rx: -56, ry: -24 },
      lHand: { rx: -12, rz: 16 },
      lHip: { rx: -74, ry: 16, rz: 22 },
      lKnee: { rx: 108 },
      lFoot: { rx: 46 },
      rHip: { rx: -18, ry: -18, rz: -16 },
      rKnee: { rx: 48 },
      rFoot: { rx: 54 }
    }
  },
  {
    id: "upsideHover",
    cat: "illust",
    name: "倒悬失重",
    pose: {
      pelvis: { rx: -146, ry: 18, rz: 26, ty: 0.32 },
      spine: { rx: -14, ry: -14, rz: -12 },
      chest: { rx: -16, ry: -18, rz: -10 },
      head: { rx: -20, ry: 28, rz: 18 },
      lShoulder: { rx: -136, ry: -18, rz: 36, shrug: 12 },
      lElbow: { rx: -44, ry: 24 },
      lHand: { rx: -14, rz: -20 },
      rShoulder: { rx: -62, ry: 28, rz: -52, shrug: 8 },
      rElbow: { rx: -88, ry: -28 },
      rHand: { rx: 10, rz: 22 },
      lHip: { rx: -64, ry: 16, rz: 18 },
      lKnee: { rx: 118 },
      lFoot: { rx: 58 },
      rHip: { rx: 12, ry: -12, rz: -14 },
      rKnee: { rx: 38 },
      rFoot: { rx: 62 }
    }
  },
  {
    id: "startledBack",
    cat: "illust",
    name: "受惊跌坐",
    pose: {
      pelvis: { rx: -28, ry: 18, rz: -10, ty: -0.76 },
      spine: { rx: 14, ry: -12, rz: 10 },
      chest: { rx: 14, ry: -16, rz: 8 },
      head: { rx: -18, ry: 12, rz: -12 },
      lShoulder: { rx: 42, ry: -12, rz: 28, shrug: 14 },
      lElbow: { rx: -14, ry: -68 },
      lHand: { rx: -10, rz: -58 },
      rShoulder: { rx: -58, ry: 34, rz: -18, shrug: 24 },
      rElbow: { rx: -104, ry: -26 },
      rHand: { rx: -12, rz: -24 },
      rHip: { rx: -124, ry: -16, rz: -22 },
      rKnee: { rx: 114 },
      rFoot: { rx: 10, rz: 8 },
      lHip: { rx: -94, ry: 24, rz: 18 },
      lKnee: { rx: 86 },
      lFoot: { rx: 22, rz: -12 }
    }
  },
  {
    id: "shyTuck",
    cat: "illust",
    name: "缩肩内八",
    pose: {
      pelvis: { rx: 6, ry: -14, rz: 6, ty: -0.04 },
      spine: { rx: 8, ry: 8, rz: -6 },
      chest: { rx: 10, ry: 10, rz: -4 },
      head: { rx: 16, ry: -10, rz: 14 },
      lShoulder: { rx: -26, ry: -34, rz: 8, shrug: 24 },
      lElbow: { rx: -104, ry: 28 },
      lHand: { rx: 8, rz: 18 },
      rShoulder: { rx: -28, ry: 36, rz: -8, shrug: 24 },
      rElbow: { rx: -108, ry: -28 },
      rHand: { rx: 8, rz: -18 },
      lHip: { rx: -10, ry: -26, rz: 4 },
      lKnee: { rx: 18 },
      lFoot: { rx: 0, rz: 12 },
      rHip: { rx: -6, ry: 24, rz: -4 },
      rKnee: { rx: 14 },
      rFoot: { rx: 4, rz: -12 }
    }
  },
  {
    id: "kneelLookUp",
    cat: "illust",
    name: "跪坐仰视",
    pose: {
      pelvis: { rx: 14, ry: -10, rz: 4, ty: -0.56 },
      spine: { rx: -8, ry: 8, rz: -4 },
      chest: { rx: -10, ry: 10, rz: -3 },
      head: { rx: -30, ry: -8, rz: 12 },
      lShoulder: { rx: -18, ry: -18, rz: 12, shrug: 10 },
      lElbow: { rx: -48, ry: 22 },
      lHand: { rx: 8, rz: 14 },
      rShoulder: { rx: -26, ry: 24, rz: -14, shrug: 12 },
      rElbow: { rx: -72, ry: -28 },
      rHand: { rx: 12, rz: -16 },
      lHip: { rx: -64, ry: -12, rz: 8 },
      lKnee: { rx: 150 },
      lFoot: { rx: 66, rz: 8 },
      rHip: { rx: -64, ry: 12, rz: -8 },
      rKnee: { rx: 150 },
      rFoot: { rx: 66, rz: -8 }
    }
  },
  {
    id: "sideTwistSit",
    cat: "illust",
    name: "拧腰侧坐回眸",
    pose: {
      pelvis: { rx: -10, ry: 36, rz: -16, ty: -0.74 },
      spine: { rx: 4, ry: -26, rz: 14 },
      chest: { rx: -4, ry: -34, rz: 10 },
      head: { rx: 6, ry: -32, rz: -14 },
      lShoulder: { rx: 28, ry: 10, rz: 30, shrug: 6 },
      lElbow: { rx: -12, ry: -68 },
      lHand: { rx: -8, rz: -56 },
      rShoulder: { rx: -42, ry: 24, rz: -18, shrug: 8 },
      rElbow: { rx: -78, ry: -24 },
      rHand: { rx: 10, rz: -16 },
      lHip: { rx: -126, ry: 60, rz: 34 },
      lKnee: { rx: 126 },
      lFoot: { rx: 24, rz: -22 },
      rHip: { rx: -82, ry: 48, rz: 6 },
      rKnee: { rx: 146 },
      rFoot: { rx: 56, rz: -14 }
    }
  },
  {
    id: "proneLookBack",
    cat: "illust",
    name: "伏卧大回眸",
    pose: {
      pelvis: { rx: 86, ry: -18, rz: 10, ty: -0.78 },
      spine: { rx: -24, ry: 24, rz: -12 },
      chest: { rx: -28, ry: 36, rz: -12 },
      head: { rx: -26, ry: 46, rz: 14 },
      lShoulder: { rx: -62, ry: -18, rz: 24, shrug: 12 },
      lElbow: { rx: -86, ry: -54 },
      lHand: { rx: -8, rz: -44 },
      rShoulder: { rx: -74, ry: 26, rz: -22, shrug: 8 },
      rElbow: { rx: -116, ry: 38 },
      rHand: { rx: 12, rz: 18 },
      lHip: { rx: 12, ry: 10, rz: 12 },
      lKnee: { rx: 112 },
      lFoot: { rx: 54 },
      rHip: { rx: 6, ry: -12, rz: -10 },
      rKnee: { rx: 62 },
      rFoot: { rx: 48 }
    }
  },
  {
    id: "wallCurlSit",
    cat: "illust",
    name: "靠墙蜷坐",
    pose: {
      pelvis: { rx: -20, ry: -14, rz: 6, ty: -0.78 },
      spine: { rx: 18, ry: 10, rz: -6 },
      chest: { rx: 14, ry: 12, rz: -4 },
      head: { rx: 14, ry: -14, rz: 14 },
      lShoulder: { rx: -58, ry: -14, rz: 16, shrug: 10 },
      lElbow: { rx: -96, ry: -34 },
      lHand: { rx: 12, rz: 20 },
      rShoulder: { rx: 14, ry: -12, rz: -26, shrug: -4 },
      rElbow: { rx: -24, ry: 42 },
      rHand: { rx: -8, rz: 24 },
      lHip: { rx: -136, ry: 14, rz: 16 },
      lKnee: { rx: 128 },
      lFoot: { rx: 12 },
      rHip: { rx: -84, ry: -16, rz: -18 },
      rKnee: { rx: 28 },
      rFoot: { rx: 24, rz: 10 }
    }
  },
  {
    id: "slumpLounge",
    cat: "illust",
    name: "颓废瘫坐",
    pose: {
      pelvis: { rx: -44, ry: 10, rz: -6, ty: -0.79 },
      spine: { rx: 22, ry: -8, rz: 6 },
      chest: { rx: 18, ry: -8, rz: 4 },
      head: { rx: 22, ry: 12, rz: -12 },
      lShoulder: { rx: 32, ry: 16, rz: 34, shrug: 14 },
      lElbow: { rx: -42, ry: -24 },
      lHand: { rx: 10, rz: -22 },
      rShoulder: { rx: -28, ry: -16, rz: -22, shrug: 8 },
      rElbow: { rx: -52, ry: 28 },
      rHand: { rx: 14, rz: 14 },
      lHip: { rx: -88, ry: 26, rz: 26 },
      lKnee: { rx: 78 },
      lFoot: { rx: 20, rz: -10 },
      rHip: { rx: -66, ry: -22, rz: -22 },
      rKnee: { rx: 24 },
      rFoot: { rx: 30, rz: 12 }
    }
  },
  {
    id: "highAngleSit",
    cat: "illust",
    name: "俯视仰望坐",
    pose: {
      pelvis: { rx: -16, ry: -10, rz: 6, ty: -0.78 },
      spine: { rx: 20, ry: 8, rz: -6 },
      chest: { rx: 12, ry: 10, rz: -4 },
      head: { rx: -46, ry: -6, rz: 12 },
      lShoulder: { rx: -56, ry: -22, rz: 18, shrug: 16 },
      lElbow: { rx: -76, ry: -28 },
      lHand: { rx: 10, rz: -24 },
      rShoulder: { rx: -48, ry: 24, rz: -24, shrug: 14 },
      rElbow: { rx: -68, ry: 32 },
      rHand: { rx: 10, rz: 24 },
      lHip: { rx: -136, ry: 20, rz: 24 },
      lKnee: { rx: 126 },
      lFoot: { rx: 10, rz: -8 },
      rHip: { rx: -122, ry: -24, rz: -26 },
      rKnee: { rx: 120 },
      rFoot: { rx: 14, rz: 10 }
    }
  },
  {
    id: "leanInClose",
    cat: "illust",
    name: "俯身逼近",
    pose: {
      pelvis: { rx: 26, ry: -12, rz: 6, ty: -0.08 },
      spine: { rx: 24, ry: 10, rz: -6 },
      chest: { rx: 16, ry: 12, rz: -6 },
      head: { rx: -44, ry: -10, rz: 14 },
      lShoulder: { rx: 34, ry: -22, rz: 18, shrug: 6 },
      lElbow: { rx: -64, ry: 38 },
      lHand: { rx: 12 },
      rShoulder: { rx: 34, ry: 22, rz: -18, shrug: 6 },
      rElbow: { rx: -64, ry: -38 },
      rHand: { rx: 12 },
      lHip: { rx: -32, ry: 10, rz: 8 },
      lKnee: { rx: 16 },
      lFoot: { rx: -8 },
      rHip: { rx: -18, ry: -10, rz: -8 },
      rKnee: { rx: 10 },
      rFoot: { rx: 6 }
    }
  },
  {
    id: "reachCamera",
    cat: "illust",
    name: "伸手邀约",
    pose: {
      pelvis: { rx: 4, ry: -28, rz: 6, ty: -0.04 },
      spine: { rx: 6, ry: 14, rz: -6 },
      chest: { rx: 6, ry: 22, rz: -4 },
      head: { rx: -4, ry: -8, rz: 10 },
      rShoulder: { rx: -96, ry: -16, rz: -12, shrug: 12 },
      rElbow: { rx: -10, ry: -58 },
      rHand: { rx: -6, rz: -26 },
      lShoulder: { rx: 16, ry: 14, rz: 24, shrug: -4 },
      lElbow: { rx: -44, ry: -20 },
      lHand: { rx: 10 },
      lHip: { rx: -22, ry: 14, rz: 12 },
      lKnee: { rx: 24 },
      lFoot: { rx: -4 },
      rHip: { rx: 16, ry: -12, rz: -10 },
      rKnee: { rx: 14 },
      rFoot: { rx: 18 }
    }
  },
  {
    id: "ledgeDangle",
    cat: "illust",
    name: "高台晃腿",
    pose: {
      pelvis: { rx: -14, ry: -8, rz: 4, ty: 0.14 },
      spine: { rx: 12, ry: 8, rz: -4 },
      chest: { rx: 8, ry: 10, rz: -3 },
      head: { rx: 8, ry: -12, rz: 10 },
      lShoulder: { rx: 18, ry: 6, rz: 24, shrug: 12 },
      lElbow: { rx: -12, ry: -72 },
      lHand: { rx: -8, rz: -54 },
      rShoulder: { rx: 16, ry: -6, rz: -24, shrug: 12 },
      rElbow: { rx: -12, ry: 72 },
      rHand: { rx: -8, rz: 54 },
      lHip: { rx: -74, ry: 10, rz: 8 },
      lKnee: { rx: 32 },
      lFoot: { rx: 46 },
      rHip: { rx: -92, ry: -8, rz: -8 },
      rKnee: { rx: 106 },
      rFoot: { rx: 38 }
    }
  },
  {
    id: "allFoursLook",
    cat: "illust",
    name: "跪趴回眸",
    pose: {
      pelvis: { rx: 56, ry: -20, rz: 10, ty: -0.44 },
      spine: { rx: -16, ry: 18, rz: -10 },
      chest: { rx: -12, ry: 28, rz: -10 },
      head: { rx: -32, ry: 42, rz: 16 },
      lShoulder: { rx: -74, ry: 8, rz: 14, shrug: 8 },
      lElbow: { rx: -18, ry: -76 },
      lHand: { rx: -6, rz: -58 },
      rShoulder: { rx: -84, ry: -12, rz: -12, shrug: 6 },
      rElbow: { rx: -28, ry: 76 },
      rHand: { rx: -6, rz: 58 },
      lHip: { rx: -58, ry: 8, rz: 10 },
      lKnee: { rx: 100 },
      lFoot: { rx: 64 },
      rHip: { rx: -66, ry: -8, rz: -12 },
      rKnee: { rx: 106 },
      rFoot: { rx: 66 }
    }
  },
  {
    id: "sideArchLie",
    cat: "illust",
    name: "侧卧反弓",
    pose: {
      pelvis: { rx: -12, ry: 16, rz: -86, ty: -0.76 },
      spine: { rx: -12, ry: -16, rz: 16 },
      chest: { rx: -14, ry: -20, rz: 14 },
      head: { rx: 6, ry: 22, rz: 18 },
      lShoulder: { rx: -144, ry: -18, rz: 34, shrug: 10 },
      lElbow: { rx: -62, ry: 24 },
      lHand: { rx: -10, rz: -16 },
      rShoulder: { rx: -38, ry: 24, rz: -20, shrug: 4 },
      rElbow: { rx: -64, ry: -32 },
      rHand: { rx: 12, rz: -18 },
      lHip: { rx: -8, ry: 12, rz: -10 },
      lKnee: { rx: 28 },
      lFoot: { rx: 52 },
      rHip: { rx: -68, ry: -16, rz: -6 },
      rKnee: { rx: 106 },
      rFoot: { rx: 56 }
    }
  },
  {
    id: "twirlSkirt",
    cat: "illust",
    name: "旋转回眸",
    pose: {
      pelvis: { rx: -4, ry: 108, rz: -8, ty: 0.02 },
      spine: { rx: -6, ry: 26, rz: 8 },
      chest: { rx: -8, ry: 36, rz: 8 },
      head: { rx: 4, ry: 52, rz: -14 },
      lShoulder: { rx: -42, ry: 18, rz: 66, shrug: 4 },
      lElbow: { rx: -32, ry: -26 },
      lHand: { rx: -14, rz: -20 },
      rShoulder: { rx: -74, ry: -18, rz: -48, shrug: 6 },
      rElbow: { rx: -48, ry: 28 },
      rHand: { rx: -12, rz: 18 },
      lHip: { rx: 8, ry: 14, rz: 6 },
      lKnee: { rx: 8 },
      lFoot: { rx: 32 },
      rHip: { rx: -36, ry: -14, rz: -12 },
      rKnee: { rx: 72 },
      rFoot: { rx: 54 }
    }
  },
  {
    id: "runLookBack",
    cat: "illust",
    name: "奔跑回头",
    pose: {
      pelvis: { rx: 14, ry: 122, rz: -6, ty: -0.06 },
      spine: { rx: 8, ry: 24, rz: 6 },
      chest: { rx: 6, ry: 34, rz: 6 },
      head: { rx: -6, ry: 54, rz: -10 },
      rShoulder: { rx: 58, ry: -16, rz: -26, shrug: 6 },
      rElbow: { rx: -18, ry: 42 },
      rHand: { rx: -12, rz: 20 },
      lShoulder: { rx: -56, ry: 18, rz: 18, shrug: 4 },
      lElbow: { rx: -84, ry: -28 },
      lHand: { rx: 8 },
      lHip: { rx: -58, ry: 8, rz: 8 },
      lKnee: { rx: 46 },
      lFoot: { rx: -8 },
      rHip: { rx: 36, ry: -8, rz: -8 },
      rKnee: { rx: 66 },
      rFoot: { rx: 36 }
    }
  },
  // ---- Expanded 10 Conservatory-Accurate Instrument Poses (cat: "music") ----
  {
    id: "erhuPlay",
    cat: "music",
    name: "拉二胡",
    pose: {
      pelvis: { rx: 4, ry: 0, rz: 0, ty: -0.38 },
      spine: { rx: 2, ry: 2, rz: 0 },
      chest: { rx: 0, ry: 4, rz: 0 },
      head: { rx: 6, ry: 6, rz: -4 },
      lShoulder: { rx: -28, ry: -22, rz: 20, shrug: -8 },
      lElbow: { rx: -106, ry: 14 },
      lHand: { rx: -6, rz: 8 },
      rShoulder: { rx: -4, ry: 16, rz: -24, shrug: -8 },
      rElbow: { rx: -74, ry: -68 },
      rHand: { rx: 6, rz: -14 },
      lHip: { rx: -92, ry: 8, rz: 10 },
      lKnee: { rx: 90 },
      lFoot: { rx: 0, rz: -4 },
      rHip: { rx: -90, ry: -10, rz: -12 },
      rKnee: { rx: 88 },
      rFoot: { rx: 0, rz: 4 }
    }
  },
  {
    id: "pianoPlay",
    cat: "music",
    name: "弹钢琴",
    pose: {
      pelvis: { rx: 6, ry: 0, rz: 0, ty: -0.37 },
      spine: { rx: 4, ry: 0, rz: 0 },
      chest: { rx: 2, ry: 0, rz: 0 },
      head: { rx: 20, ry: -2, rz: 2 },
      lShoulder: { rx: -22, ry: -2, rz: 8, shrug: -8 },
      lElbow: { rx: -78, ry: -88 },
      lHand: { rx: 0, rz: -8 },
      rShoulder: { rx: -22, ry: 2, rz: -8, shrug: -8 },
      rElbow: { rx: -78, ry: 88 },
      rHand: { rx: 0, rz: 8 },
      lHip: { rx: -92, ry: 6, rz: 10 },
      lKnee: { rx: 90 },
      lFoot: { rx: 0 },
      rHip: { rx: -90, ry: -6, rz: -10 },
      rKnee: { rx: 82 },
      rFoot: { rx: -12 }
    }
  },
  {
    id: "violinPlay",
    cat: "music",
    name: "拉小提琴",
    pose: {
      pelvis: { rx: -2, ry: -14, rz: 2, ty: -0.02 },
      spine: { rx: -2, ry: 6, rz: -2 },
      chest: { rx: -2, ry: 8, rz: -2 },
      head: { rx: 14, ry: 24, rz: -16 },
      lShoulder: { rx: -68, ry: -12, rz: 6, shrug: -2 },
      lElbow: { rx: -64, ry: 92 },
      lHand: { rx: 0, rz: 6 },
      rShoulder: { rx: -44, ry: 32, rz: -24, shrug: -6 },
      rElbow: { rx: -96, ry: 72 },
      rHand: { rx: 6, rz: 18 },
      lHip: { rx: -8, ry: 14, rz: 10 },
      lKnee: { rx: 8 },
      lFoot: { rx: -2 },
      rHip: { rx: 6, ry: -12, rz: -10 },
      rKnee: { rx: 4 },
      rFoot: { rx: 2 }
    }
  },
  {
    id: "guzhengPlay",
    cat: "music",
    name: "弹古筝",
    pose: {
      pelvis: { rx: 8, ry: 0, rz: 0, ty: -0.37 },
      spine: { rx: 6, ry: 0, rz: 0 },
      chest: { rx: 4, ry: 0, rz: 0 },
      head: { rx: 18, ry: 6, rz: -4 },
      lShoulder: { rx: -30, ry: -8, rz: 24, shrug: -6 },
      lElbow: { rx: -66, ry: -84 },
      lHand: { rx: -4, rz: -10 },
      rShoulder: { rx: -22, ry: 14, rz: -16, shrug: -6 },
      rElbow: { rx: -80, ry: 86 },
      rHand: { rx: 4, rz: 10 },
      lHip: { rx: -94, ry: 4, rz: 5 },
      lKnee: { rx: 92 },
      lFoot: { rx: 0 },
      rHip: { rx: -94, ry: -4, rz: -5 },
      rKnee: { rx: 92 },
      rFoot: { rx: 0 }
    }
  },
  {
    id: "flutePlay",
    cat: "music",
    name: "吹横笛",
    pose: {
      pelvis: { rx: -2, ry: -24, rz: 2, ty: -0.02 },
      spine: { rx: -2, ry: 4, rz: -2 },
      chest: { rx: -2, ry: 4, rz: -2 },
      head: { rx: 4, ry: 16, rz: 6 },
      lShoulder: { rx: -95, ry: -45, rz: -25, shrug: -4 },
      lElbow: { rx: -95, ry: 68 },
      lHand: { rx: -8, rz: 18 },
      rShoulder: { rx: -56, ry: -10, rz: -38, shrug: -6 },
      rElbow: { rx: -102, ry: 42 },
      rHand: { rx: -6, rz: 46 },
      lHip: { rx: -4, ry: 10, rz: 8 },
      lKnee: { rx: 6 },
      rHip: { rx: 4, ry: -12, rz: -8 },
      rKnee: { rx: 4 }
    }
  },
  {
    id: "pipaPlay",
    cat: "music",
    name: "抱琵琶",
    pose: {
      pelvis: { rx: 4, ry: 4, rz: 0, ty: -0.38 },
      spine: { rx: 2, ry: -2, rz: 0 },
      chest: { rx: 0, ry: -4, rz: 0 },
      head: { rx: 8, ry: 14, rz: -6 },
      lShoulder: { rx: -56, ry: -12, rz: 24, shrug: -6 },
      lElbow: { rx: -106, ry: 56 },
      lHand: { rx: -6, rz: 6 },
      rShoulder: { rx: -12, ry: 36, rz: -24, shrug: -6 },
      rElbow: { rx: -102, ry: 16 },
      rHand: { rx: 8, rz: 14 },
      lHip: { rx: -92, ry: 4, rz: 4 },
      lKnee: { rx: 90 },
      lFoot: { rx: 0 },
      rHip: { rx: -92, ry: -4, rz: -4 },
      rKnee: { rx: 90 },
      rFoot: { rx: 0 }
    }
  },
  {
    id: "guitarPlay",
    cat: "music",
    name: "弹吉他",
    pose: {
      pelvis: { rx: 8, ry: 6, rz: 0, ty: -0.37 },
      spine: { rx: 6, ry: -4, rz: 0 },
      chest: { rx: 6, ry: -4, rz: 0 },
      head: { rx: 20, ry: 18, rz: -8 },
      lShoulder: { rx: -34, ry: 10, rz: 36, shrug: -6 },
      lElbow: { rx: -92, ry: 82 },
      lHand: { rx: 0, rz: 8 },
      rShoulder: { rx: -14, ry: 40, rz: -30, shrug: -4 },
      rElbow: { rx: -98, ry: 22 },
      rHand: { rx: 8, rz: 14 },
      lHip: { rx: -92, ry: 10, rz: 12 },
      lKnee: { rx: 90 },
      lFoot: { rx: 0 },
      rHip: { rx: -90, ry: -8, rz: -10 },
      rKnee: { rx: 88 },
      rFoot: { rx: 0 }
    }
  },
  {
    id: "celloPlay",
    cat: "music",
    name: "拉大提琴",
    pose: {
      pelvis: { rx: 8, ry: 0, rz: 0, ty: -0.32 },
      spine: { rx: 6, ry: 0, rz: 0 },
      chest: { rx: 4, ry: 2, rz: 0 },
      head: { rx: 12, ry: 10, rz: -8 },
      lShoulder: { rx: -52, ry: -26, rz: 52, shrug: -6 },
      lElbow: { rx: -126, ry: 24 },
      lHand: { rx: -6, rz: 14 },
      rShoulder: { rx: -32, ry: 16, rz: -36, shrug: -6 },
      rElbow: { rx: -78, ry: 64 },
      rHand: { rx: 6, rz: 14 },
      lHip: { rx: -90, ry: 18, rz: 26 },
      lKnee: { rx: 86 },
      lFoot: { rx: 0, rz: -8 },
      rHip: { rx: -88, ry: -18, rz: -26 },
      rKnee: { rx: 84 },
      rFoot: { rx: 0, rz: 8 }
    }
  },
  {
    id: "electricGuitar",
    cat: "music",
    name: "摇滚电吉他",
    pose: {
      pelvis: { rx: 6, ry: -22, rz: 6, ty: -0.08 },
      spine: { rx: 8, ry: 12, rz: -6 },
      chest: { rx: 6, ry: 14, rz: -6 },
      head: { rx: 14, ry: 14, rz: -10 },
      lShoulder: { rx: -36, ry: 18, rz: 44, shrug: 4 },
      lElbow: { rx: -78, ry: 84 },
      lHand: { rx: 0, rz: 8 },
      rShoulder: { rx: -10, ry: 34, rz: -26, shrug: -2 },
      rElbow: { rx: -78, ry: 28 },
      rHand: { rx: 10, rz: 12 },
      lHip: { rx: -30, ry: 16, rz: 18 },
      lKnee: { rx: 32 },
      lFoot: { rx: -6 },
      rHip: { rx: 14, ry: -16, rz: -18 },
      rKnee: { rx: 18 },
      rFoot: { rx: 10 }
    }
  },
  {
    id: "singerMic",
    cat: "music",
    name: "握麦开唱",
    pose: {
      pelvis: { rx: -6, ry: -18, rz: 8, ty: -0.03 },
      spine: { rx: -8, ry: 12, rz: -8 },
      chest: { rx: -10, ry: 14, rz: -6 },
      head: { rx: -16, ry: -6, rz: 10 },
      rShoulder: { rx: -68, ry: 22, rz: -20, shrug: 4 },
      rElbow: { rx: -116, ry: -26 },
      rHand: { rx: -10, rz: 12 },
      lShoulder: { rx: -32, ry: -12, rz: 46, shrug: 4 },
      lElbow: { rx: -48, ry: 32 },
      lHand: { rx: -12, rz: -18 },
      lHip: { rx: -16, ry: 14, rz: 12 },
      lKnee: { rx: 22 },
      lFoot: { rx: 8 },
      rHip: { rx: 8, ry: -10, rz: -10 },
      rKnee: { rx: 6 },
      rFoot: { rx: 0 }
    }
  }
];

// ---- Anatomically Plausible Random Pose Synthesizer ----

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function randPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function blendPoses(poseA, poseB, t) {
  const a = normalizePose(poseA);
  const b = normalizePose(poseB);
  const out = createZeroPose();
  for (const def of JOINT_DEFS) {
    for (const ax of def.axes) {
      out[def.id][ax.key] = a[def.id][ax.key] * (1 - t) + b[def.id][ax.key] * t;
    }
  }
  return out;
}

// Safe left-arm gestures (mirrored automatically for right arm)
const STANDING_ARM_TEMPLATES = [
  // Relaxed hang
  () => ({
    s: { rx: randRange(-12, 14), ry: randRange(-10, 14), rz: randRange(8, 20) },
    e: { rx: randRange(-32, -8), ry: randRange(-16, 14) },
    h: { rx: randRange(-10, 14), rz: randRange(-10, 10) }
  }),
  // Hand on hip
  () => ({
    s: { rx: randRange(2, 16), ry: randRange(18, 32), rz: randRange(36, 48) },
    e: { rx: randRange(-104, -86), ry: randRange(-66, -48) },
    h: { rx: randRange(14, 28), rz: randRange(-18, -6) }
  }),
  // Raised wave / cheer
  () => ({
    s: { rx: randRange(-148, -116), ry: randRange(-14, 18), rz: randRange(22, 46) },
    e: { rx: randRange(-74, -22), ry: randRange(-24, 18) },
    h: { rx: randRange(-20, 14), rz: randRange(-16, 16) }
  }),
  // Folded near chest / holding item
  () => ({
    s: { rx: randRange(-56, -28), ry: randRange(-34, -14), rz: randRange(12, 24) },
    e: { rx: randRange(-118, -82), ry: randRange(8, 30) },
    h: { rx: randRange(-14, 16), rz: randRange(-10, 10) }
  }),
  // Reaching / pointing forward
  () => ({
    s: { rx: randRange(-96, -64), ry: randRange(-14, 16), rz: randRange(8, 24) },
    e: { rx: randRange(-28, -6), ry: randRange(-18, 18) },
    h: { rx: randRange(-18, 14), rz: randRange(-12, 12) }
  }),
  // Behind back
  () => ({
    s: { rx: randRange(20, 34), ry: randRange(-22, -10), rz: randRange(14, 24) },
    e: { rx: randRange(-68, -44), ry: randRange(24, 42) },
    h: { rx: randRange(4, 18), rz: randRange(-8, 8) }
  }),
  // Touching chin / hair / head
  () => ({
    s: { rx: randRange(-108, -66), ry: randRange(-26, -6), rz: randRange(16, 36) },
    e: { rx: randRange(-134, -106), ry: randRange(10, 28) },
    h: { rx: randRange(-24, 8), rz: randRange(-14, 14) }
  })
];

function applyArmTemplate(pose, side, tpl) {
  const isLeft = side === "l";
  const sign = isLeft ? 1 : -1;
  pose[side + "Shoulder"] = {
    rx: tpl.s.rx,
    ry: tpl.s.ry * sign,
    rz: tpl.s.rz * sign
  };
  pose[side + "Elbow"] = {
    rx: tpl.e.rx,
    ry: tpl.e.ry * sign
  };
  pose[side + "Hand"] = {
    rx: tpl.h.rx,
    rz: tpl.h.rz * sign
  };
}

function synthesizeStandingPose() {
  const pose = createZeroPose();
  const hipTilt = randRange(-9, 9);
  const hipTurn = randRange(-28, 28);
  const torsoLean = randRange(-6, 10);

  pose.pelvis = { rx: torsoLean * 0.4, ry: hipTurn, rz: hipTilt, ty: randRange(-0.04, 0) };
  pose.spine = { rx: torsoLean * 0.35 - 2, ry: -hipTurn * 0.35 + randRange(-8, 8), rz: -hipTilt * 0.72 };
  pose.chest = { rx: torsoLean * 0.25 - 2, ry: -hipTurn * 0.3 + randRange(-10, 10), rz: -hipTilt * 0.55 };
  pose.head = {
    rx: randRange(-12, 16),
    ry: -hipTurn * 0.25 + randRange(-26, 26),
    rz: randRange(-14, 14)
  };

  // Support leg (opposite side of pelvis drop) + relaxed free leg
  const leftPlant = hipTilt <= 0;
  const plantHip = { rx: randRange(-4, 8), ry: randRange(4, 12), rz: randRange(3, 8) };
  const freeHip = { rx: randRange(-22, 12), ry: randRange(-14, 16), rz: randRange(6, 16) };
  const plantKnee = { rx: randRange(2, 12) };
  const freeKnee = { rx: randRange(10, 34) };

  if (leftPlant) {
    pose.lHip = plantHip;
    pose.lKnee = plantKnee;
    pose.lFoot = { rx: randRange(-4, 6), rz: -hipTilt * 0.5 };
    pose.rHip = { rx: freeHip.rx, ry: -freeHip.ry, rz: -freeHip.rz };
    pose.rKnee = freeKnee;
    pose.rFoot = { rx: randRange(-6, 18), rz: randRange(-6, 8) };
  } else {
    pose.rHip = { rx: plantHip.rx, ry: -plantHip.ry, rz: -plantHip.rz };
    pose.rKnee = plantKnee;
    pose.rFoot = { rx: randRange(-4, 6), rz: -hipTilt * 0.5 };
    pose.lHip = freeHip;
    pose.lKnee = freeKnee;
    pose.lFoot = { rx: randRange(-6, 18), rz: randRange(-8, 6) };
  }

  // Pick two distinct arm templates for expressive variety
  const idxL = Math.floor(Math.random() * STANDING_ARM_TEMPLATES.length);
  let idxR = Math.floor(Math.random() * STANDING_ARM_TEMPLATES.length);
  if (idxR === idxL && Math.random() < 0.75) {
    idxR = (idxR + 1 + Math.floor(Math.random() * (STANDING_ARM_TEMPLATES.length - 1))) % STANDING_ARM_TEMPLATES.length;
  }
  applyArmTemplate(pose, "l", STANDING_ARM_TEMPLATES[idxL]());
  applyArmTemplate(pose, "r", STANDING_ARM_TEMPLATES[idxR]());

  return { pose: normalizePose(pose), label: "站姿摆拍" };
}

function synthesizeDynamicPose() {
  const pose = createZeroPose();
  const isAirborne = Math.random() < 0.34;
  const twist = randRange(-38, 38);

  if (isAirborne) {
    const arch = randRange(-24, 14);
    pose.pelvis = { rx: arch * 0.6, ry: twist * 0.6, rz: randRange(-12, 12), ty: randRange(0.14, 0.28) };
    pose.spine = { rx: arch * 0.4, ry: -twist * 0.35, rz: -pose.pelvis.rz * 0.5 };
    pose.chest = { rx: arch * 0.4, ry: -twist * 0.35, rz: -pose.pelvis.rz * 0.4 };
    pose.head = { rx: -arch * 0.5 + randRange(-12, 14), ry: twist * 0.4 + randRange(-18, 18), rz: randRange(-10, 10) };

    pose.lHip = { rx: randRange(-88, -32), ry: randRange(4, 18), rz: randRange(8, 22) };
    pose.lKnee = { rx: randRange(64, 118) };
    pose.lFoot = { rx: randRange(26, 52), rz: 0 };
    pose.rHip = { rx: randRange(-10, 34), ry: randRange(-14, -4), rz: randRange(-22, -6) };
    pose.rKnee = { rx: randRange(24, 88) };
    pose.rFoot = { rx: randRange(32, 56), rz: 0 };

    pose.lShoulder = { rx: randRange(-148, -96), ry: randRange(-12, 20), rz: randRange(24, 52) };
    pose.lElbow = { rx: randRange(-64, -18), ry: randRange(-20, 10) };
    pose.rShoulder = { rx: randRange(-60, 44), ry: randRange(-22, 14), rz: randRange(-54, -22) };
    pose.rElbow = { rx: randRange(-92, -26), ry: randRange(-10, 24) };
    return { pose: normalizePose(pose), label: "腾跃动态" };
  }

  // Grounded athletic stride / combat lunge
  const lean = randRange(6, 22);
  pose.pelvis = { rx: lean * 0.6, ry: twist, rz: randRange(-8, 8), ty: randRange(-0.18, -0.06) };
  pose.spine = { rx: lean * 0.4, ry: -twist * 0.45 + randRange(-12, 12), rz: -pose.pelvis.rz * 0.6 };
  pose.chest = { rx: lean * 0.3, ry: -twist * 0.45 + randRange(-12, 12), rz: -pose.pelvis.rz * 0.5 };
  pose.head = { rx: -lean * 0.7 + randRange(-10, 8), ry: twist * 0.45 + randRange(-16, 16), rz: randRange(-8, 8) };

  pose.lHip = { rx: randRange(-62, -26), ry: randRange(6, 20), rz: randRange(8, 18) };
  pose.lKnee = { rx: randRange(24, 62) };
  pose.lFoot = { rx: randRange(-14, 4), rz: 0 };
  pose.rHip = { rx: randRange(16, 40), ry: randRange(-18, -6), rz: randRange(-18, -6) };
  pose.rKnee = { rx: randRange(14, 52) };
  pose.rFoot = { rx: randRange(12, 32), rz: 0 };

  // Opposing dynamic arms
  pose.rShoulder = { rx: randRange(-120, -48), ry: randRange(-24, 20), rz: randRange(-34, -10) };
  pose.rElbow = { rx: randRange(-104, -12), ry: randRange(-20, 28) };
  pose.lShoulder = { rx: randRange(-42, 46), ry: randRange(-24, 28), rz: randRange(14, 42) };
  pose.lElbow = { rx: randRange(-114, -28), ry: randRange(-38, 18) };

  return { pose: normalizePose(pose), label: "运动格斗" };
}

function synthesizeBlendedCategoryPose(cat) {
  // Exclude incompatible extreme floor/air pairs when blending
  const excludeIds = new Set([
    "proneChin",
    "backflipArc",
    "dashSlide",
    "landing",
    "lookback",
    "tpose",
    "floatMagic",
    "balletArabesque",
    "sprintStart",
    "airFall",
    "wallJump",
    "lieBack",
    "sideLie",
    "allFours"
  ]);
  const pool = POSE_PRESETS.filter((p) => p.cat === cat && !excludeIds.has(p.id));
  if (pool.length < 2) return null;
  const a = randPick(pool);
  let b = randPick(pool);
  let guard = 0;
  while (b.id === a.id && guard++ < 6) b = randPick(pool);
  const t = randRange(0.28, 0.72);
  const blended = blendPoses(a.pose, b.pose, t);

  // Subtle organic human micro-variation on head/chest/arms
  blended.head.rx += randRange(-10, 10);
  blended.head.ry += randRange(-18, 18);
  blended.head.rz += randRange(-10, 10);
  blended.chest.ry += randRange(-8, 8);
  blended.lElbow.rx += randRange(-14, 14);
  blended.rElbow.rx += randRange(-14, 14);

  const catLabels = { daily: "日常融合", action: "动态融合", floor: "坐卧变体" };
  return { pose: normalizePose(blended), label: catLabels[cat] || "自然变体" };
}

export const POSE_EXTREMITY_DEFAULTS = {
  stand: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  apose: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "flat" },
  hiprest: { lHand: "relax", rHand: "cup", lFoot: "flat", rFoot: "flat" },
  lookback: { lHand: "soft", rHand: "soft", lFoot: "flat", rFoot: "stridePush" },
  armsCrossed: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  wave: { lHand: "relax", rHand: "open", lFoot: "flat", rFoot: "flat" },
  think: { lHand: "relax", rHand: "cup", lFoot: "flat", rFoot: "flat" },
  stretch: { lHand: "open", rHand: "open", lFoot: "tiptoe", rFoot: "tiptoe" },
  bow: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "flat" },
  walk: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "stridePush" },
  run: { lHand: "fist", rHand: "fist", lFoot: "stridePush", rFoot: "sprintToe" },
  jump: { lHand: "open", rHand: "open", lFoot: "pointe", rFoot: "pointe" },
  punch: { lHand: "fist", rHand: "fist", lFoot: "flat", rFoot: "stridePush" },
  sword: { lHand: "grip", rHand: "grip", lFoot: "stridePush", rFoot: "flat" },
  kick: { lHand: "fist", rHand: "fist", lFoot: "flat", rFoot: "pointe" },
  bowDraw: { lHand: "grip", rHand: "pinch", lFoot: "flat", rFoot: "flat" },
  guard: { lHand: "fist", rHand: "fist", lFoot: "flat", rFoot: "stridePush" },
  landing: { lHand: "fist", rHand: "open", lFoot: "flat", rFoot: "kneelPush" },
  sit: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  crouch: { lHand: "relax", rHand: "relax", lFoot: "tiptoe", rFoot: "tiptoe" },
  seiza: { lHand: "flat", rHand: "flat", lFoot: "pointe", rFoot: "pointe" },
  crossLeg: { lHand: "relax", rHand: "relax", lFoot: "invert", rFoot: "invert" },
  kneelOne: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "kneelPush" },
  recline: { lHand: "flat", rHand: "soft", lFoot: "relax", rFoot: "relax" },
  handsBehind: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  pointForward: { lHand: "fist", rHand: "point", lFoot: "flat", rFoot: "stridePush" },
  leanWall: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "stridePush" },
  salute: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "flat" },
  dashSlide: { lHand: "open", rHand: "fist", lFoot: "dorsiflex", rFoot: "kneelPush" },
  uppercut: { lHand: "fist", rHand: "fist", lFoot: "flat", rFoot: "stridePush" },
  backflipArc: { lHand: "open", rHand: "open", lFoot: "pointe", rFoot: "pointe" },
  spinKick: { lHand: "fist", rHand: "open", lFoot: "flat", rFoot: "pointe" },
  sneak: { lHand: "claw", rHand: "claw", lFoot: "tiptoe", rFoot: "stridePush" },
  hugKnees: { lHand: "cup", rHand: "cup", lFoot: "flat", rFoot: "flat" },
  sideSit: { lHand: "flat", rHand: "soft", lFoot: "relax", rFoot: "invert" },
  proneChin: { lHand: "cup", rHand: "cup", lFoot: "relax", rFoot: "relax" },
  tpose: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "flat" },
  peacePose: { lHand: "relax", rHand: "peace", lFoot: "flat", rFoot: "heelMid" },
  handsInPocket: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  pray: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "flat" },
  cheerBoth: { lHand: "open", rHand: "open", lFoot: "heelMid", rFoot: "heelMid" },
  phoneHold: { lHand: "relax", rHand: "cupHold", lFoot: "flat", rFoot: "flat" },
  catwalk: { lHand: "soft", rHand: "soft", lFoot: "heelHigh", rFoot: "stridePush" },
  carryHug: { lHand: "cup", rHand: "cup", lFoot: "flat", rFoot: "flat" },
  floatMagic: { lHand: "open", rHand: "claw", lFoot: "pointe", rFoot: "pointe" },
  dualPistol: { lHand: "trigger", rHand: "trigger", lFoot: "flat", rFoot: "stridePush" },
  spearThrust: { lHand: "grip", rHand: "grip", lFoot: "flat", rFoot: "sprintToe" },
  greatSword: { lHand: "relax", rHand: "grip", lFoot: "flat", rFoot: "flat" },
  balletArabesque: { lHand: "orchid", rHand: "soft", lFoot: "tiptoe", rFoot: "pointe" },
  sprintStart: { lHand: "open", rHand: "open", lFoot: "sprintToe", rFoot: "sprintToe" },
  airFall: { lHand: "open", rHand: "open", lFoot: "relax", rFoot: "pointe" },
  throwPitch: { lHand: "open", rHand: "cupHold", lFoot: "flat", rFoot: "stridePush" },
  wallJump: { lHand: "flat", rHand: "open", lFoot: "dorsiflex", rFoot: "pointe" },
  legCrossSit: { lHand: "soft", rHand: "relax", lFoot: "flat", rFoot: "relax" },
  wSit: { lHand: "soft", rHand: "soft", lFoot: "pointe", rFoot: "pointe" },
  sitBackLean: { lHand: "flat", rHand: "flat", lFoot: "flat", rFoot: "relax" },
  deepSquat: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" },
  lieBack: { lHand: "soft", rHand: "relax", lFoot: "flat", rFoot: "relax" },
  sideLie: { lHand: "cup", rHand: "soft", lFoot: "relax", rFoot: "pointe" },
  allFours: { lHand: "flat", rHand: "flat", lFoot: "kneelPush", rFoot: "kneelPush" },
  // Illustration (20)
  curlFloatLook: { lHand: "open", rHand: "fist", lFoot: "pointe", rFoot: "relax" },
  fetalCurl: { lHand: "soft", rHand: "cup", lFoot: "toeCurl", rFoot: "pointe" },
  zeroGDrift: { lHand: "soft", rHand: "open", lFoot: "pointe", rFoot: "pointe" },
  fallReach: { lHand: "open", rHand: "open", lFoot: "relax", rFoot: "pointe" },
  upsideHover: { lHand: "soft", rHand: "open", lFoot: "pointe", rFoot: "pointe" },
  startledBack: { lHand: "flat", rHand: "open", lFoot: "relax", rFoot: "dorsiflex" },
  shyTuck: { lHand: "cup", rHand: "cup", lFoot: "flat", rFoot: "flat" },
  kneelLookUp: { lHand: "soft", rHand: "soft", lFoot: "pointe", rFoot: "pointe" },
  sideTwistSit: { lHand: "flat", rHand: "soft", lFoot: "relax", rFoot: "pointe" },
  proneLookBack: { lHand: "flat", rHand: "soft", lFoot: "pointe", rFoot: "relax" },
  wallCurlSit: { lHand: "soft", rHand: "relax", lFoot: "flat", rFoot: "relax" },
  slumpLounge: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "relax" },
  highAngleSit: { lHand: "soft", rHand: "soft", lFoot: "flat", rFoot: "flat" },
  leanInClose: { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "heelMid" },
  reachCamera: { lHand: "soft", rHand: "open", lFoot: "flat", rFoot: "stridePush" },
  ledgeDangle: { lHand: "grip", rHand: "grip", lFoot: "pointe", rFoot: "relax" },
  allFoursLook: { lHand: "flat", rHand: "flat", lFoot: "kneelPush", rFoot: "kneelPush" },
  sideArchLie: { lHand: "soft", rHand: "orchid", lFoot: "pointe", rFoot: "pointe" },
  twirlSkirt: { lHand: "orchid", rHand: "soft", lFoot: "tiptoe", rFoot: "pointe" },
  runLookBack: { lHand: "soft", rHand: "open", lFoot: "flat", rFoot: "stridePush" },
  // Instrument / Music (10)
  erhuPlay: { lHand: "erhuHold", rHand: "erhuBow", lFoot: "flat", rFoot: "flat" },
  pianoPlay: { lHand: "pianoKey", rHand: "pianoKey", lFoot: "flat", rFoot: "heelStand" },
  violinPlay: { lHand: "erhuHold", rHand: "violinBow", lFoot: "flat", rFoot: "flat" },
  guzhengPlay: { lHand: "pianoKey", rHand: "pianoKey", lFoot: "flat", rFoot: "flat" },
  flutePlay: { lHand: "pianoKey", rHand: "pianoKey", lFoot: "flat", rFoot: "flat" },
  pipaPlay: { lHand: "erhuHold", rHand: "orchid", lFoot: "flat", rFoot: "flat" },
  guitarPlay: { lHand: "erhuHold", rHand: "pianoKey", lFoot: "flat", rFoot: "flat" },
  celloPlay: { lHand: "erhuHold", rHand: "violinBow", lFoot: "flat", rFoot: "flat" },
  electricGuitar: { lHand: "erhuHold", rHand: "pinch", lFoot: "flat", rFoot: "stridePush" },
  singerMic: { lHand: "open", rHand: "grip", lFoot: "heelMid", rFoot: "flat" }
};

// Curated illustration / concert framing recipes (optional 1-click camera + lens sync)
export const POSE_CAMERAS = {
  // Illustration (20)
  curlFloatLook: { theta: -0.44, phi: 1.12, focalMm: 34, distMul: 0.96, hint: "高机位 3/4 俯拍 · 34mm" },
  fetalCurl: { theta: 0.24, phi: 0.84, focalMm: 38, distMul: 0.95, hint: "斜上俯视 · 38mm" },
  zeroGDrift: { theta: -0.68, phi: 1.06, focalMm: 32, distMul: 0.98, hint: "失重斜俯 · 32mm" },
  fallReach: { theta: -0.34, phi: 0.86, focalMm: 24, distMul: 0.92, hint: "强透视俯拍 · 24mm" },
  upsideHover: { theta: -0.58, phi: 1.24, focalMm: 30, distMul: 0.98, hint: "倒悬斜视 · 30mm" },
  startledBack: { theta: -0.38, phi: 1.04, focalMm: 32, distMul: 0.95, hint: "微俯惊望 · 32mm" },
  shyTuck: { theta: -0.26, phi: 1.26, focalMm: 50, distMul: 0.98, hint: "轻俯甜美 · 50mm" },
  kneelLookUp: { theta: -0.28, phi: 0.80, focalMm: 32, distMul: 0.94, hint: "高角度俯视 · 32mm" },
  sideTwistSit: { theta: -0.78, phi: 1.18, focalMm: 42, distMul: 0.96, hint: "侧后 3/4 · 42mm" },
  proneLookBack: { theta: 0.82, phi: 1.06, focalMm: 38, distMul: 0.95, hint: "回眸俯拍 · 38mm" },
  wallCurlSit: { theta: -0.62, phi: 1.22, focalMm: 45, distMul: 0.96, hint: "斜侧平视 · 45mm" },
  slumpLounge: { theta: 0.44, phi: 1.14, focalMm: 36, distMul: 0.96, hint: "慵懒斜俯 · 36mm" },
  highAngleSit: { theta: -0.22, phi: 0.64, focalMm: 26, distMul: 0.92, hint: "极限俯拍 · 26mm" },
  leanInClose: { theta: -0.22, phi: 1.62, focalMm: 28, distMul: 0.94, hint: "低角仰逼 · 28mm" },
  reachCamera: { theta: -0.32, phi: 1.34, focalMm: 24, distMul: 0.94, hint: "前景强透视 · 24mm" },
  ledgeDangle: { theta: -0.52, phi: 1.56, focalMm: 35, distMul: 0.98, hint: "仰望高台 · 35mm" },
  allFoursLook: { theta: 0.96, phi: 1.12, focalMm: 35, distMul: 0.95, hint: "后侧回眸 · 35mm" },
  sideArchLie: { theta: 0.24, phi: 0.92, focalMm: 40, distMul: 0.96, hint: "斜上卧姿 · 40mm" },
  twirlSkirt: { theta: 2.38, phi: 1.34, focalMm: 38, distMul: 0.98, hint: "回眸转身 · 38mm" },
  runLookBack: { theta: 2.48, phi: 1.30, focalMm: 30, distMul: 0.96, hint: "追拍回头 · 30mm" },
  // Instruments (10)
  erhuPlay: { theta: -0.44, phi: 1.36, focalMm: 55, distMul: 0.96, hint: "右前 3/4 演奏位 · 55mm" },
  pianoPlay: { theta: -0.92, phi: 1.24, focalMm: 50, distMul: 0.96, hint: "琴侧 3/4 俯视 · 50mm" },
  violinPlay: { theta: 0.42, phi: 1.38, focalMm: 55, distMul: 0.98, hint: "左前 3/4 舞台位 · 55mm" },
  guzhengPlay: { theta: -0.54, phi: 1.16, focalMm: 50, distMul: 0.96, hint: "古筝斜上视角 · 50mm" },
  flutePlay: { theta: -0.34, phi: 1.38, focalMm: 55, distMul: 0.98, hint: "笛侧 3/4 肖像 · 55mm" },
  pipaPlay: { theta: -0.38, phi: 1.36, focalMm: 55, distMul: 0.96, hint: "抱琵琶正斜视 · 55mm" },
  guitarPlay: { theta: 0.48, phi: 1.32, focalMm: 50, distMul: 0.96, hint: "吉他指板 3/4 · 50mm" },
  celloPlay: { theta: -0.36, phi: 1.36, focalMm: 55, distMul: 0.96, hint: "大提琴演奏位 · 55mm" },
  electricGuitar: { theta: 0.44, phi: 1.54, focalMm: 32, distMul: 0.96, hint: "摇滚微仰舞台 · 32mm" },
  singerMic: { theta: -0.36, phi: 1.56, focalMm: 35, distMul: 0.96, hint: "主唱舞台仰拍 · 35mm" },
  // Selected existing poses enhanced with recommended framing
  lookback: { theta: 2.38, phi: 1.36, focalMm: 50, distMul: 0.98, hint: "经典回眸视角 · 50mm" },
  landing: { theta: -0.58, phi: 1.56, focalMm: 26, distMul: 0.95, hint: "低角广角冲击 · 26mm" },
  floatMagic: { theta: -0.48, phi: 1.56, focalMm: 30, distMul: 0.98, hint: "浮空仰视 · 30mm" },
  airFall: { theta: -0.42, phi: 0.88, focalMm: 26, distMul: 0.95, hint: "坠落俯视 · 26mm" },
  hugKnees: { theta: -0.74, phi: 1.12, focalMm: 42, distMul: 0.96, hint: "斜俯抱膝 · 42mm" },
  proneChin: { theta: -0.56, phi: 1.18, focalMm: 45, distMul: 0.96, hint: "前斜俯卧 · 45mm" }
};

export function getPoseRecommendedCamera(poseId) {
  return POSE_CAMERAS[poseId] || null;
}

export function getPoseDefaultExtremities(poseId) {
  const d = POSE_EXTREMITY_DEFAULTS[poseId];
  return d ? { ...d } : { lHand: "relax", rHand: "relax", lFoot: "flat", rFoot: "flat" };
}

function synthesizeIllustrationPose() {
  const pose = createZeroPose();
  const mode = Math.random();
  const twist = randRange(-32, 32);
  const shrug = randRange(6, 22);

  if (mode < 0.55) {
    // Expressive curled / floating anime pose
    pose.pelvis = {
      rx: randRange(-42, -14),
      ry: twist,
      rz: randRange(-26, 26),
      ty: randRange(-0.08, 0.24)
    };
    pose.spine = { rx: randRange(12, 30), ry: -twist * 0.7, rz: -pose.pelvis.rz * 0.6 };
    pose.chest = { rx: randRange(8, 22), ry: -twist * 0.8, rz: -pose.pelvis.rz * 0.5 };
    pose.head = { rx: randRange(-14, 22), ry: twist * 1.1 + randRange(-24, 24), rz: randRange(-20, 20) };

    // Asymmetric high tucked leg + trailing leg
    pose.rHip = { rx: randRange(-144, -112), ry: randRange(-18, 10), rz: randRange(-18, 4) };
    pose.rKnee = { rx: randRange(114, 146) };
    pose.rFoot = { rx: randRange(18, 52), rz: randRange(-8, 12) };
    pose.lHip = { rx: randRange(-96, -24), ry: randRange(6, 24), rz: randRange(8, 24) };
    pose.lKnee = { rx: randRange(44, 138) };
    pose.lFoot = { rx: randRange(32, 60), rz: randRange(-12, 6) };

    pose.rShoulder = { rx: randRange(-62, -16), ry: randRange(-18, 24), rz: randRange(-44, -16), shrug };
    pose.rElbow = { rx: randRange(-92, -24), ry: randRange(-28, 24) };
    pose.rHand = { rx: randRange(-12, 16), rz: randRange(-18, 18) };
    pose.lShoulder = { rx: randRange(-108, 32), ry: randRange(-24, 20), rz: randRange(18, 56), shrug: shrug * 0.9 };
    pose.lElbow = { rx: randRange(-74, -18), ry: randRange(-24, 32) };
    pose.lHand = { rx: randRange(-16, 12), rz: randRange(-24, 16) };
    return { pose: normalizePose(pose), label: "插画蜷浮" };
  }

  // Dramatic twisted seated / floor narrative pose
  const pool = POSE_PRESETS.filter((p) => p.cat === "illust" && p.id !== "upsideHover" && p.id !== "allFoursLook" && p.id !== "proneLookBack");
  const a = randPick(pool);
  const res = normalizePose(a.pose);
  res.head.rx += randRange(-12, 12);
  res.head.ry += randRange(-20, 20);
  res.head.rz += randRange(-10, 10);
  res.chest.ry += randRange(-10, 10);
  res.lElbow.rx += randRange(-16, 16);
  res.rElbow.rx += randRange(-16, 16);
  return { pose: normalizePose(res), label: `插画变体·${a.name}` };
}

export function generateRandomPose(preferredCat = "all") {
  let result;
  const validCats = ["daily", "action", "floor", "illust", "music"];
  const cat = validCats.includes(preferredCat)
    ? preferredCat
    : randPick(["daily", "action", "floor", "illust", "illust"]);

  if (cat === "daily") {
    result = Math.random() < 0.72 ? synthesizeStandingPose() : synthesizeBlendedCategoryPose("daily");
  } else if (cat === "action") {
    result = Math.random() < 0.65 ? synthesizeDynamicPose() : synthesizeBlendedCategoryPose("action");
  } else if (cat === "illust") {
    result = synthesizeIllustrationPose();
  } else if (cat === "music") {
    const musicPool = POSE_PRESETS.filter((p) => p.cat === "music");
    const chosen = randPick(musicPool);
    const p = normalizePose(chosen.pose);
    p.head.rx += randRange(-6, 6);
    p.head.ry += randRange(-10, 10);
    p.head.rz += randRange(-6, 6);
    p.spine.ry += randRange(-5, 5);
    return {
      pose: normalizePose(p),
      extremities: getPoseDefaultExtremities(chosen.id),
      label: chosen.name
    };
  } else {
    result = synthesizeBlendedCategoryPose("floor");
  }

  if (!result) result = synthesizeStandingPose();
  const finalPose = Math.random() < 0.5 ? mirrorPose(result.pose) : result.pose;
  const handPool = cat === "action"
    ? ["fist", "grip", "open", "claw", "point"]
    : cat === "illust"
      ? ["soft", "open", "cup", "orchid", "fist", "relax"]
      : ["relax", "soft", "open", "peace", "orchid", "cup", "point"];
  const footPool = cat === "action"
    ? ["flat", "stridePush", "tiptoe", "pointe"]
    : (cat === "floor" || cat === "illust")
      ? ["pointe", "relax", "flat", "toeCurl"]
      : ["flat", "flat", "heelMid", "stridePush"];
  const extremities = {
    lHand: randPick(handPool),
    rHand: randPick(handPool),
    lFoot: randPick(footPool),
    rFoot: randPick(footPool)
  };
  return { pose: normalizePose(finalPose), extremities, label: result.label };
}
