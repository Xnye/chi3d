// chi3d (xnye.chi3d) - Rich Hand (24) & Foot (16) Preset Library
// All angles in degrees, canonically defined and mirrored automatically by side ("l" | "r").
//
// Hand pose fields:
//   thumb: { ab: palmar/radial tilt (+Z), opp: inward palm opposition (-sign*X), roll: pronation toward palm, mcp, ip }
//   index / middle / ring / pinky: { splay (+ toward thumb +Z, - toward pinky -Z), mcp, pip, dip }
//
// Foot pose fields:
//   ankleRx: plantarflexion (+ down / tiptoe / pointe) / dorsiflexion (- up / flexed), applied on explicit preset click & standalone foot
//   ankleRz: inversion (- toward midline) / eversion (+ away from midline), canonically for left foot (mirrored for right)
//   toeFlex: forefoot hinge pitch (- toes bend UP for tiptoe/kneel/heel, + toes curl DOWN for pointe/curl)
//   bigToe: extra big-toe pitch offset (- lifted up, + curled down)
//   toeCurl: curl of the 4 lesser toes (+ curled inward, - lifted)
//   arch: subtle medial arch tension 0..1

export const HAND_CATEGORIES = [
  { id: "all", name: "全部" },
  { id: "daily", name: "日常" },
  { id: "hold", name: "持握" },
  { id: "sign", name: "手势" }
];

export const FOOT_CATEGORIES = [
  { id: "all", name: "全部" },
  { id: "ground", name: "着地" },
  { id: "heel", name: "踮跟" },
  { id: "air", name: "悬空" }
];

function f(mcp, pip, dip, splay = 0) {
  return { mcp, pip, dip, splay };
}

function th(ab, opp, roll, mcp, ip) {
  return { ab, opp, roll, mcp, ip };
}

export const HAND_PRESETS = [
  // ---- 日常 (Daily, 6) ----
  {
    id: "relax",
    cat: "daily",
    name: "自然放松",
    thumb: th(22, 22, 52, 12, 10),
    index: f(18, 22, 12, 4),
    middle: f(26, 30, 16, 1),
    ring: f(34, 38, 20, -2),
    pinky: f(42, 46, 24, -5)
  },
  {
    id: "open",
    cat: "daily",
    name: "五指张开",
    thumb: th(44, 10, 24, 4, -2),
    index: f(-2, 2, 0, 14),
    middle: f(-3, 2, 0, 2),
    ring: f(-2, 4, 0, -9),
    pinky: f(0, 6, 2, -20)
  },
  {
    id: "flat",
    cat: "daily",
    name: "并拢平掌",
    thumb: th(14, 8, 22, 4, 2),
    index: f(2, 2, 0, -1),
    middle: f(2, 2, 0, 0),
    ring: f(3, 3, 0, 1),
    pinky: f(4, 4, 2, 2)
  },
  {
    id: "soft",
    cat: "daily",
    name: "轻垂柔手",
    thumb: th(18, 24, 56, 14, 10),
    index: f(12, 16, 8, 6),
    middle: f(28, 32, 16, 1),
    ring: f(34, 36, 18, -3),
    pinky: f(20, 24, 12, -9)
  },
  {
    id: "cup",
    cat: "daily",
    name: "捧物弧掌",
    thumb: th(22, 32, 54, 18, 16),
    index: f(32, 34, 24, 1),
    middle: f(34, 38, 26, 0),
    ring: f(36, 40, 26, -1),
    pinky: f(38, 42, 28, -2)
  },
  {
    id: "claw",
    cat: "daily",
    name: "半张抓挠",
    thumb: th(36, 26, 46, 18, 30),
    index: f(18, 56, 44, 12),
    middle: f(22, 62, 48, 2),
    ring: f(26, 64, 48, -8),
    pinky: f(30, 62, 46, -16)
  },

  // ---- 持握 (Hold / Action, 6) ----
  {
    id: "fist",
    cat: "hold",
    name: "紧握拳头",
    thumb: th(6, 28, 78, 32, 34),
    index: f(88, 98, 58, -2),
    middle: f(90, 100, 60, 0),
    ring: f(92, 100, 60, 1),
    pinky: f(94, 98, 58, 3)
  },
  {
    id: "grip",
    cat: "hold",
    name: "握剑持柄",
    thumb: th(14, 34, 72, 26, 26),
    index: f(46, 78, 44, 0),
    middle: f(50, 80, 46, 0),
    ring: f(54, 82, 48, 0),
    pinky: f(58, 82, 48, 1)
  },
  {
    id: "cupHold",
    cat: "hold",
    name: "端杯握瓶",
    thumb: th(26, 32, 60, 18, 18),
    index: f(34, 48, 28, 3),
    middle: f(38, 52, 30, 0),
    ring: f(42, 54, 32, -2),
    pinky: f(46, 56, 34, -4)
  },
  {
    id: "pen",
    cat: "hold",
    name: "执笔捏持",
    thumb: th(16, 38, 64, 14, 12),
    index: f(50, 54, 30, 2),
    middle: f(56, 56, 30, 8),
    ring: f(82, 88, 52, -1),
    pinky: f(88, 92, 54, -2)
  },
  {
    id: "pinch",
    cat: "hold",
    name: "双指轻捏",
    thumb: th(18, 38, 64, 14, 14),
    index: f(52, 54, 34, 2),
    middle: f(14, 18, 10, 2),
    ring: f(22, 26, 14, -4),
    pinky: f(30, 34, 18, -10)
  },
  {
    id: "trigger",
    cat: "hold",
    name: "持枪扣扳",
    thumb: th(24, 24, 46, 10, 8),
    index: f(24, 52, 34, 4),
    middle: f(80, 90, 52, 0),
    ring: f(84, 92, 54, 0),
    pinky: f(88, 94, 54, 1)
  },
  {
    id: "pianoKey",
    cat: "hold",
    name: "弹琴拱手",
    thumb: th(24, 20, 44, 10, 12),
    index: f(24, 42, 32, 4),
    middle: f(26, 46, 34, 1),
    ring: f(28, 46, 34, -2),
    pinky: f(24, 38, 28, -5)
  },
  {
    id: "erhuHold",
    cat: "hold",
    name: "虎口按弦",
    thumb: th(28, 24, 48, 12, 10),
    index: f(34, 46, 34, 5),
    middle: f(42, 54, 38, 1),
    ring: f(48, 58, 40, -3),
    pinky: f(40, 48, 32, -7)
  },
  {
    id: "erhuBow",
    cat: "hold",
    name: "二胡持弓",
    thumb: th(26, 30, 54, 14, 12),
    index: f(30, 56, 34, 6),
    middle: f(52, 66, 38, 0),
    ring: f(56, 68, 40, -3),
    pinky: f(42, 48, 26, -8)
  },
  {
    id: "violinBow",
    cat: "hold",
    name: "提琴持弓",
    thumb: th(18, 34, 60, 16, 14),
    index: f(36, 42, 24, 7),
    middle: f(46, 56, 32, 1),
    ring: f(48, 58, 34, -2),
    pinky: f(34, 34, 18, -8)
  },

  // ---- 手势 (Sign / Expression, 12) ----
  {
    id: "point",
    cat: "sign",
    name: "食指指点",
    thumb: th(4, 28, 82, 30, 28),
    index: f(2, 4, 2, 2),
    middle: f(86, 96, 56, 0),
    ring: f(90, 98, 58, 0),
    pinky: f(92, 98, 58, 1)
  },
  {
    id: "peace",
    cat: "sign",
    name: "比耶剪刀",
    thumb: th(2, 28, 84, 34, 30),
    index: f(2, 4, 2, 12),
    middle: f(2, 4, 2, -10),
    ring: f(88, 96, 58, 0),
    pinky: f(92, 98, 58, 1)
  },
  {
    id: "thumbsUp",
    cat: "sign",
    name: "竖大拇指",
    thumb: th(44, 12, 24, 4, -8),
    index: f(88, 98, 58, -1),
    middle: f(90, 100, 60, 0),
    ring: f(92, 100, 60, 1),
    pinky: f(94, 98, 58, 2)
  },
  {
    id: "ok",
    cat: "sign",
    name: "OK 手势",
    thumb: th(20, 38, 60, 14, 16),
    index: f(52, 58, 36, 2),
    middle: f(8, 10, 6, 4),
    ring: f(14, 16, 8, -5),
    pinky: f(20, 22, 10, -14)
  },
  {
    id: "fingerGun",
    cat: "sign",
    name: "手枪比划",
    thumb: th(44, 12, 22, 4, -6),
    index: f(2, 4, 2, 4),
    middle: f(86, 96, 56, 0),
    ring: f(90, 98, 58, 0),
    pinky: f(92, 98, 58, 1)
  },
  {
    id: "orchid",
    cat: "sign",
    name: "兰花指",
    thumb: th(8, 44, 76, 22, 18),
    index: f(8, 12, 6, 12),
    middle: f(62, 58, 30, 6),
    ring: f(16, 18, 8, -7),
    pinky: f(8, 12, 6, -18)
  },
  {
    id: "three",
    cat: "sign",
    name: "比三手势",
    thumb: th(-4, 24, 88, 36, 30),
    index: f(2, 4, 2, 11),
    middle: f(2, 4, 2, 0),
    ring: f(4, 6, 4, -10),
    pinky: f(90, 96, 58, 0)
  },
  {
    id: "four",
    cat: "sign",
    name: "比四手势",
    thumb: th(-10, 18, 88, 26, 20),
    index: f(2, 4, 2, 9),
    middle: f(2, 4, 2, 2),
    ring: f(3, 5, 2, -5),
    pinky: f(4, 6, 4, -12)
  },
  {
    id: "rock",
    cat: "sign",
    name: "摇滚手势",
    thumb: th(2, 28, 84, 32, 28),
    index: f(2, 4, 2, 10),
    middle: f(88, 98, 58, 0),
    ring: f(90, 98, 58, 0),
    pinky: f(4, 8, 4, -14)
  },
  {
    id: "callMe",
    cat: "sign",
    name: "六六电话",
    thumb: th(44, 12, 24, 4, -6),
    index: f(86, 96, 56, 0),
    middle: f(90, 98, 58, 0),
    ring: f(92, 98, 58, 0),
    pinky: f(6, 10, 6, -16)
  },
  {
    id: "fingerHeart",
    cat: "sign",
    name: "比心手势",
    thumb: th(18, 42, 64, 12, 8),
    index: f(54, 54, 24, 6),
    middle: f(88, 96, 58, 0),
    ring: f(90, 98, 58, 0),
    pinky: f(92, 98, 58, 1)
  },
  {
    id: "beckon",
    cat: "sign",
    name: "勾手招手",
    thumb: th(14, 28, 66, 20, 18),
    index: f(22, 72, 54, 4),
    middle: f(72, 84, 50, 0),
    ring: f(78, 88, 52, 0),
    pinky: f(84, 92, 54, 1)
  }
];

export const FOOT_PRESETS = [
  // ---- 着地 (Grounded, 5) ----
  {
    id: "flat",
    cat: "ground",
    name: "平踩站立",
    ankleRx: 0,
    ankleRz: 0,
    toeFlex: 0,
    bigToe: 0,
    toeCurl: 0,
    arch: 0.15
  },
  {
    id: "heelStand",
    cat: "ground",
    name: "脚跟翘尖",
    ankleRx: -24,
    ankleRz: 0,
    toeFlex: -8,
    bigToe: -4,
    toeCurl: -4,
    arch: 0.25
  },
  {
    id: "toeLift",
    cat: "ground",
    name: "脚趾上翘",
    ankleRx: 0,
    ankleRz: 0,
    toeFlex: -24,
    bigToe: -10,
    toeCurl: -12,
    arch: 0.3
  },
  {
    id: "bigToeUp",
    cat: "ground",
    name: "翘大拇趾",
    ankleRx: 0,
    ankleRz: 0,
    toeFlex: -4,
    bigToe: -28,
    toeCurl: 8,
    arch: 0.25
  },
  {
    id: "evert",
    cat: "ground",
    name: "外翻承重",
    ankleRx: 4,
    ankleRz: 18,
    toeFlex: -4,
    bigToe: 0,
    toeCurl: 4,
    arch: 0.1
  },

  // ---- 踮跟 (Tiptoe / Heel / Push-off, 6) ----
  {
    id: "tiptoe",
    cat: "heel",
    name: "垫脚尖",
    ankleRx: 42,
    ankleRz: 0,
    toeFlex: -42,
    bigToe: -4,
    toeCurl: 0,
    arch: 0.72
  },
  {
    id: "heelHigh",
    cat: "heel",
    name: "高跟脚型",
    ankleRx: 48,
    ankleRz: 0,
    toeFlex: -46,
    bigToe: -2,
    toeCurl: 4,
    arch: 0.92
  },
  {
    id: "heelMid",
    cat: "heel",
    name: "中跟微垫",
    ankleRx: 24,
    ankleRz: 0,
    toeFlex: -24,
    bigToe: 0,
    toeCurl: 2,
    arch: 0.55
  },
  {
    id: "stridePush",
    cat: "heel",
    name: "迈步蹬地",
    ankleRx: 30,
    ankleRz: 0,
    toeFlex: -32,
    bigToe: -4,
    toeCurl: 2,
    arch: 0.62
  },
  {
    id: "kneelPush",
    cat: "heel",
    name: "跪地蹬脚",
    ankleRx: 52,
    ankleRz: 0,
    toeFlex: -56,
    bigToe: -4,
    toeCurl: 0,
    arch: 0.8
  },
  {
    id: "sprintToe",
    cat: "heel",
    name: "起跑前蹬",
    ankleRx: 36,
    ankleRz: -4,
    toeFlex: -44,
    bigToe: -6,
    toeCurl: 4,
    arch: 0.78
  },

  // ---- 悬空 (Air / Flex / Pointe / Curl, 5) ----
  {
    id: "relax",
    cat: "air",
    name: "自然悬空",
    ankleRx: 20,
    ankleRz: -4,
    toeFlex: 8,
    bigToe: 2,
    toeCurl: 10,
    arch: 0.35
  },
  {
    id: "pointe",
    cat: "air",
    name: "芭蕾绷脚",
    ankleRx: 62,
    ankleRz: -4,
    toeFlex: 26,
    bigToe: 8,
    toeCurl: 22,
    arch: 1.0
  },
  {
    id: "dorsiflex",
    cat: "air",
    name: "用力勾脚",
    ankleRx: -34,
    ankleRz: 0,
    toeFlex: -18,
    bigToe: -8,
    toeCurl: -10,
    arch: 0.4
  },
  {
    id: "toeCurl",
    cat: "air",
    name: "脚趾蜷缩",
    ankleRx: 18,
    ankleRz: -6,
    toeFlex: 22,
    bigToe: 14,
    toeCurl: 42,
    arch: 0.65
  },
  {
    id: "invert",
    cat: "air",
    name: "内翻收脚",
    ankleRx: 16,
    ankleRz: -22,
    toeFlex: 10,
    bigToe: 4,
    toeCurl: 16,
    arch: 0.45
  }
];

export const HAND_PRESET_MAP = Object.create(null);
for (const p of HAND_PRESETS) HAND_PRESET_MAP[p.id] = p;

export const FOOT_PRESET_MAP = Object.create(null);
for (const p of FOOT_PRESETS) FOOT_PRESET_MAP[p.id] = p;

export const DEFAULT_EXTREMITIES = {
  lHand: "relax",
  rHand: "relax",
  lFoot: "flat",
  rFoot: "flat"
};

export function normalizeExtremities(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    lHand: HAND_PRESET_MAP[src.lHand] ? src.lHand : DEFAULT_EXTREMITIES.lHand,
    rHand: HAND_PRESET_MAP[src.rHand] ? src.rHand : DEFAULT_EXTREMITIES.rHand,
    lFoot: FOOT_PRESET_MAP[src.lFoot] ? src.lFoot : DEFAULT_EXTREMITIES.lFoot,
    rFoot: FOOT_PRESET_MAP[src.rFoot] ? src.rFoot : DEFAULT_EXTREMITIES.rFoot
  };
}

export function mirrorExtremities(ext) {
  const cur = normalizeExtremities(ext);
  return {
    lHand: cur.rHand,
    rHand: cur.lHand,
    lFoot: cur.rFoot,
    rFoot: cur.lFoot
  };
}

export function resolveHandPreset(id) {
  return HAND_PRESET_MAP[id] || HAND_PRESET_MAP.relax;
}

export function resolveFootPreset(id) {
  return FOOT_PRESET_MAP[id] || FOOT_PRESET_MAP.flat;
}
