// chi3d (xnye.chi3d) - Declarative Macro Pose Controls (Pose Morphs)
// Provides coordinated multi-joint parametric adjustments for 30 high-frequency poses.
// Every control defines sparse joint-axis deltas relative to the base preset at `default`,
// allowing multiple controls on the same pose to compose smoothly without overwriting each other.

import { JOINT_DEFS, normalizePose } from "./poses.js";

/**
 * Control schema:
 * {
 *   id: string,
 *   label: string,       // Concise Chinese label (2-5 chars)
 *   min: number,         // e.g. 0 or -100
 *   max: number,         // e.g. 100
 *   default: number,     // Rest value matching the unmodified base pose
 *   step?: number,       // Default 1
 *   minLabel?: string,   // Optional semantic cue at min (tooltip / readout)
 *   maxLabel?: string,   // Optional semantic cue at max
 *   pos: SparsePose,     // Delta applied at `max` (relative to `default`)
 *   neg?: SparsePose     // Optional delta applied at `min` (if omitted & min < default, auto-negates `pos`)
 * }
 */

export const POSE_CONTROLS = {
  // ==================== DAILY (10) ====================
  stand: [
    {
      id: "sway",
      label: "重心曲线",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端正",
      maxLabel: "垮胯",
      neg: {
        pelvis: { ry: 6, rz: -4, ty: 0.02 },
        spine: { ry: -4, rz: 4 },
        chest: { ry: -4, rz: 3 },
        head: { ry: 4, rz: -4 },
        lHip: { rx: 4, ry: -6, rz: -3 },
        lKnee: { rx: -10 },
        rHip: { rx: -4, ry: 4, rz: 0 }
      },
      pos: {
        pelvis: { rx: -4, ry: -10, rz: 9, ty: -0.02 },
        spine: { rx: -3, ry: 6, rz: -9 },
        chest: { rx: -4, ry: 8, rz: -7 },
        head: { rx: 2, ry: -8, rz: 8 },
        lShoulder: { rz: 8 },
        rShoulder: { rx: -6, rz: -6 },
        lHip: { rx: -8, ry: 8, rz: 10 },
        lKnee: { rx: 14 },
        lFoot: { rx: 12 },
        rHip: { rx: 6, rz: -6 },
        rFoot: { rz: 6 }
      }
    },
    {
      id: "look",
      label: "视线转向",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "右看",
      maxLabel: "左看",
      pos: {
        spine: { ry: 8 },
        chest: { ry: 14 },
        head: { ry: 42, rz: -6 }
      }
    }
  ],

  hiprest: [
    {
      id: "bothHands",
      label: "双手叉腰",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "单叉",
      maxLabel: "双叉",
      pos: {
        rShoulder: { rx: 71, ry: 53, rz: -45 },
        rElbow: { rx: -77, ry: -25 },
        rHand: { rx: 20, rz: -20 },
        pelvis: { ry: 8, rz: -3 },
        spine: { ry: -4, rz: 3 },
        chest: { rx: -4, ry: -6, rz: 3 },
        head: { rx: -4, ry: 6, rz: -4 }
      }
    },
    {
      id: "attitude",
      label: "气场张力",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "收敛",
      maxLabel: "张扬",
      neg: {
        pelvis: { rz: -5, ty: 0.02 },
        spine: { rx: 4, rz: 5 },
        chest: { rx: 6, rz: 4 },
        head: { rx: 8, rz: -6 },
        lHip: { rz: -6 },
        lKnee: { rx: -10 }
      },
      pos: {
        pelvis: { rx: -6, rz: 6, ty: -0.02 },
        spine: { rx: -6, rz: -6 },
        chest: { rx: -8, rz: -5 },
        head: { rx: -10, rz: 6 },
        lHip: { rx: -6, rz: 8 },
        lKnee: { rx: 10 },
        lFoot: { rx: 12 }
      }
    }
  ],

  lookback: [
    {
      id: "turn",
      label: "回眸幅度",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "微侧",
      maxLabel: "大回眸",
      neg: {
        pelvis: { ry: -34 },
        spine: { ry: -14 },
        chest: { ry: -20 },
        head: { ry: -36, rz: 6 },
        rShoulder: { rx: 10, ry: 12 },
        rElbow: { rx: 24 }
      },
      pos: {
        pelvis: { rx: 4, ry: 18, rz: -4 },
        spine: { rx: -4, ry: 14, rz: 4 },
        chest: { rx: -4, ry: 16, rz: 4 },
        head: { rx: 4, ry: 20, rz: -6 },
        rShoulder: { rx: -12, ry: -10, rz: -8 },
        rElbow: { rx: -22 }
      }
    },
    {
      id: "handRaise",
      label: "抬手轻扶",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "垂手",
      maxLabel: "扶颊",
      pos: {
        rShoulder: { rx: -58, ry: 34, rz: -18 },
        rElbow: { rx: -74, ry: -36 },
        rHand: { rx: -18, rz: 10 }
      }
    }
  ],

  wave: [
    {
      id: "height",
      label: "挥手高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "胸前",
      maxLabel: "高举",
      neg: {
        rShoulder: { rx: 64, ry: 22, rz: 18 },
        rElbow: { rx: -46, ry: -14 },
        rHand: { rx: 6, rz: -6 }
      },
      pos: {
        rShoulder: { rx: -26, ry: -6, rz: -14 },
        rElbow: { rx: 38, ry: -8 },
        chest: { rx: -6, rz: -4 },
        head: { rx: -8, rz: 4 }
      }
    },
    {
      id: "energy",
      label: "活泼度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "克制",
      maxLabel: "欢快",
      neg: {
        pelvis: { rz: -5, ty: 0.02 },
        spine: { rz: 5 },
        chest: { rz: 5 },
        head: { rz: -8 },
        lShoulder: { rz: -10 },
        lElbow: { rx: 28 },
        lHip: { rx: 6, rz: -4 },
        lKnee: { rx: -10 }
      },
      pos: {
        pelvis: { rx: -4, rz: 6, ty: 0.02 },
        spine: { rx: -4, rz: -6 },
        chest: { rx: -4, rz: -5 },
        head: { rx: -6, rz: 10 },
        lShoulder: { rx: 12, rz: 16 },
        lElbow: { rx: -24 },
        lHip: { rx: -8, rz: 8 },
        lKnee: { rx: 18 },
        lFoot: { rx: 20 }
      }
    }
  ],

  bow: [
    {
      id: "depth",
      label: "躬身幅度",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "微欠身",
      maxLabel: "深鞠躬",
      neg: {
        pelvis: { rx: -22, ty: 0.05 },
        spine: { rx: -14 },
        chest: { rx: -8 },
        head: { rx: -4 },
        lShoulder: { rx: 36 },
        rShoulder: { rx: 36 },
        lHip: { rx: 22 },
        lKnee: { rx: -6 },
        lFoot: { rx: 6 },
        rHip: { rx: 22 },
        rKnee: { rx: -6 },
        rFoot: { rx: 6 }
      },
      pos: {
        pelvis: { rx: 20, ty: -0.05 },
        spine: { rx: 12 },
        chest: { rx: 8 },
        head: { rx: 2 },
        lShoulder: { rx: -22 },
        rShoulder: { rx: -22 },
        lHip: { rx: -22 },
        lKnee: { rx: 6 },
        lFoot: { rx: -4 },
        rHip: { rx: -22 },
        rKnee: { rx: 6 },
        rFoot: { rx: -4 }
      }
    },
    {
      id: "hands",
      label: "手部礼仪",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "贴侧",
      maxLabel: "腹前交叠",
      pos: {
        lShoulder: { rx: 16, ry: -26, rz: 8 },
        lElbow: { rx: -58, ry: 20 },
        lHand: { rx: 12, rz: -10 },
        rShoulder: { rx: 16, ry: 26, rz: -8 },
        rElbow: { rx: -58, ry: -20 },
        rHand: { rx: 12, rz: 10 }
      }
    }
  ],

  peacePose: [
    {
      id: "armPos",
      label: "比耶高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "胸前",
      maxLabel: "头顶",
      neg: {
        rShoulder: { rx: 42, ry: 18, rz: 22 },
        rElbow: { rx: 14, ry: -10 },
        rHand: { rx: 12 }
      },
      pos: {
        rShoulder: { rx: -54, ry: -16, rz: -12 },
        rElbow: { rx: 68, ry: 18 },
        rHand: { rx: -10 }
      }
    },
    {
      id: "tilt",
      label: "俏皮歪头",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端正",
      maxLabel: "元气",
      neg: {
        pelvis: { rz: -6 },
        spine: { rz: 5 },
        chest: { rz: 4 },
        head: { rx: -2, rz: -12 }
      },
      pos: {
        pelvis: { rz: 6, ty: -0.02 },
        spine: { rx: -4, rz: -6 },
        chest: { rx: -4, rz: -5 },
        head: { rx: 4, rz: 14 },
        rHip: { rx: -10, rz: -6 },
        rKnee: { rx: 16 },
        rFoot: { rx: 16 }
      }
    },
    {
      id: "kneeIn",
      label: "内八萌系",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "自然",
      maxLabel: "内八",
      pos: {
        pelvis: { rx: 6, ty: -0.04 },
        spine: { rx: 4 },
        lHip: { rx: -8, ry: -22, rz: 4 },
        lKnee: { rx: 14 },
        lFoot: { rx: -4, rz: 8 },
        rHip: { rx: -6, ry: 18, rz: -4 },
        rKnee: { rx: 10 },
        rFoot: { rx: 4, rz: -8 }
      }
    }
  ],

  handsInPocket: [
    {
      id: "slouch",
      label: "松弛度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "笔挺",
      maxLabel: "慵懒",
      neg: {
        pelvis: { rx: 8, ty: 0.02 },
        spine: { rx: -8 },
        chest: { rx: -10 },
        head: { rx: -10, rz: 4 }
      },
      pos: {
        pelvis: { rx: -10, ty: -0.03 },
        spine: { rx: 8 },
        chest: { rx: 10 },
        head: { rx: 10, rz: -6 },
        lKnee: { rx: 8 },
        rKnee: { rx: 10 }
      }
    },
    {
      id: "stance",
      label: "跨步宽窄",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "收拢",
      maxLabel: "大步",
      neg: {
        lHip: { rx: -4, rz: -4 },
        rHip: { rx: 6, rz: 4 },
        rKnee: { rx: -10 }
      },
      pos: {
        pelvis: { ty: -0.05 },
        lHip: { rx: 10, rz: 10 },
        lKnee: { rx: 10 },
        rHip: { rx: -14, rz: -12 },
        rKnee: { rx: 12 },
        rFoot: { rx: -6 }
      }
    }
  ],

  phoneHold: [
    {
      id: "bothHands",
      label: "双手握持",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "单手",
      maxLabel: "双手",
      pos: {
        lShoulder: { rx: -16, ry: -10, rz: 2 },
        lElbow: { rx: -50, ry: 34 },
        lHand: { rx: -22, rz: 8 },
        rShoulder: { ry: 6 },
        head: { ry: 6 }
      }
    },
    {
      id: "height",
      label: "举机高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "低头刷",
      maxLabel: "平举拍",
      neg: {
        head: { rx: 16 },
        chest: { rx: 6 },
        rShoulder: { rx: 16 },
        rElbow: { rx: 20 }
      },
      pos: {
        head: { rx: -24, rz: -4 },
        chest: { rx: -8 },
        rShoulder: { rx: -46, ry: -8, rz: -8 },
        rElbow: { rx: 32, ry: 12 },
        rHand: { rx: 12 }
      }
    }
  ],

  catwalk: [
    {
      id: "stride",
      label: "台步幅面",
      min: 0,
      max: 100,
      default: 55,
      minLabel: "定格",
      maxLabel: "大步",
      neg: {
        lHip: { rx: 14, rz: 4 },
        lKnee: { rx: 4 },
        rHip: { rx: -12, rz: 0 },
        rKnee: { rx: -12 },
        lShoulder: { rx: -12 },
        rShoulder: { rx: 14 }
      },
      pos: {
        pelvis: { ty: -0.04 },
        lHip: { rx: -16, rz: -4 },
        lKnee: { rx: -4 },
        rHip: { rx: 14, rz: -2 },
        rKnee: { rx: 14 },
        rFoot: { rx: 12 },
        lShoulder: { rx: 14 },
        rShoulder: { rx: -14 }
      }
    },
    {
      id: "sway",
      label: "摆胯张力",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "收敛",
      maxLabel: "超模",
      neg: {
        pelvis: { ry: 10, rz: 6 },
        spine: { ry: -8, rz: -6 },
        chest: { ry: -10, rz: -5 },
        head: { ry: 8, rz: 3 }
      },
      pos: {
        pelvis: { rx: -4, ry: -14, rz: -8 },
        spine: { rx: -4, ry: 10, rz: 8 },
        chest: { rx: -4, ry: 14, rz: 6 },
        head: { rx: -4, ry: -10, rz: -5 }
      }
    }
  ],

  pointForward: [
    {
      id: "pitch",
      label: "指向高低",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "指地",
      maxLabel: "指天",
      neg: {
        spine: { rx: 8 },
        chest: { rx: 8 },
        head: { rx: 22 },
        rShoulder: { rx: 44, rz: -6 }
      },
      pos: {
        pelvis: { rx: -6 },
        spine: { rx: -8 },
        chest: { rx: -10 },
        head: { rx: -26 },
        rShoulder: { rx: -58, rz: -14 }
      }
    },
    {
      id: "lean",
      label: "前压气势",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "从容",
      maxLabel: "逼近",
      neg: {
        pelvis: { rx: -8, ty: 0.02 },
        spine: { rx: -6 },
        chest: { rx: -6 },
        head: { rx: 8 },
        lHip: { rx: 10 },
        lKnee: { rx: -10 }
      },
      pos: {
        pelvis: { rx: 10, ry: -10, ty: -0.07 },
        spine: { rx: 8, ry: 4 },
        chest: { rx: 6, ry: 6 },
        head: { rx: -14, ry: 4 },
        lHip: { rx: -22 },
        lKnee: { rx: 22 },
        rHip: { rx: 12 },
        rKnee: { rx: 8 }
      }
    }
  ],

  // ==================== ACTION (12) ====================
  walk: [
    {
      id: "phase",
      label: "步态相位",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "收步过渡",
      maxLabel: "反侧迈步",
      neg: {
        pelvis: { ry: 10, rz: 3, ty: 0.03 },
        spine: { ry: -8, rz: -3 },
        chest: { ry: -10, rz: -2 },
        head: { ry: 8, rz: 2 },
        lShoulder: { rx: 28 },
        lElbow: { rx: 16 },
        rShoulder: { rx: -26 },
        rElbow: { rx: -10 },
        lHip: { rx: -32 },
        lKnee: { rx: 16 },
        lFoot: { rx: -12 },
        rHip: { rx: 28 },
        rKnee: { rx: -6 },
        rFoot: { rx: 10 }
      },
      pos: {
        pelvis: { ry: 20, rz: 6, ty: 0 },
        spine: { ry: -16, rz: -6 },
        chest: { ry: -20, rz: -4 },
        head: { ry: 16, rz: 4 },
        lShoulder: { rx: 60 },
        lElbow: { rx: 18 },
        rShoulder: { rx: -60 },
        rElbow: { rx: -18 },
        lHip: { rx: -56 },
        lKnee: { rx: -14 },
        lFoot: { rx: -28 },
        rHip: { rx: 56 },
        rKnee: { rx: 14 },
        rFoot: { rx: 28 }
      }
    },
    {
      id: "stride",
      label: "步幅快慢",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "散步",
      maxLabel: "大步",
      neg: {
        pelvis: { rx: -2, ry: 5, ty: 0.03 },
        spine: { rx: -2, ry: -4 },
        chest: { rx: -2, ry: -5 },
        lShoulder: { rx: 18 },
        lElbow: { rx: 16 },
        rShoulder: { rx: -16 },
        lHip: { rx: -12 },
        lKnee: { rx: -12 },
        rHip: { rx: 16 },
        rKnee: { rx: -4 }
      },
      pos: {
        pelvis: { rx: 6, ry: -6, ty: -0.04 },
        spine: { rx: 4, ry: 5 },
        chest: { rx: 4, ry: 6 },
        head: { rx: -4 },
        lShoulder: { rx: -20 },
        lElbow: { rx: -24 },
        rShoulder: { rx: 18 },
        rElbow: { rx: -18 },
        lHip: { rx: 12 },
        lKnee: { rx: 14 },
        rHip: { rx: -16 },
        rKnee: { rx: 8 }
      }
    },
    {
      id: "mood",
      label: "神态挺拔",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "低落",
      maxLabel: "昂扬",
      neg: {
        spine: { rx: 10 },
        chest: { rx: 12 },
        head: { rx: 22 },
        lShoulder: { rx: 10, rz: -4 },
        rShoulder: { rx: -10, rz: 4 }
      },
      pos: {
        pelvis: { rx: -4 },
        spine: { rx: -6 },
        chest: { rx: -10 },
        head: { rx: -10 },
        lShoulder: { rx: -8, rz: 4 },
        rShoulder: { rx: 8, rz: -4 }
      }
    }
  ],

  run: [
    {
      id: "phase",
      label: "步态相位",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "腾空切换",
      maxLabel: "反侧冲刺",
      neg: {
        pelvis: { ry: 14, rz: 4, ty: 0.14 },
        spine: { ry: -12, rz: -4 },
        chest: { ry: -16, rz: -3 },
        head: { ry: 14, rz: 2 },
        lShoulder: { rx: 42 },
        rShoulder: { rx: -38 },
        lHip: { rx: -58 },
        lKnee: { rx: 28 },
        rHip: { rx: 48 },
        rKnee: { rx: 14 }
      },
      pos: {
        pelvis: { ry: 28, rz: 8, ty: 0 },
        spine: { ry: -24, rz: -8 },
        chest: { ry: -32, rz: -6 },
        head: { ry: 28, rz: 4 },
        lShoulder: { rx: 104 },
        lElbow: { rx: 14 },
        rShoulder: { rx: -104 },
        rElbow: { rx: -14 },
        lHip: { rx: -104 },
        lKnee: { rx: -26 },
        lFoot: { rx: -40 },
        rHip: { rx: 104 },
        rKnee: { rx: 26 },
        rFoot: { rx: 40 }
      }
    },
    {
      id: "sprint",
      label: "慢跑/冲刺",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "慢跑",
      maxLabel: "极限冲刺",
      neg: {
        pelvis: { rx: -10, ry: 6, ty: 0.05 },
        spine: { rx: -8, ry: -6 },
        chest: { rx: -8, ry: -8 },
        head: { rx: 12, ry: 6 },
        lShoulder: { rx: 26 },
        lElbow: { rx: 20 },
        rShoulder: { rx: -22 },
        rElbow: { rx: 18 },
        lHip: { rx: -18 },
        lKnee: { rx: -28 },
        rHip: { rx: 26 },
        rKnee: { rx: -18 }
      },
      pos: {
        pelvis: { rx: 14, ry: -6, ty: -0.06 },
        spine: { rx: 10, ry: 6 },
        chest: { rx: 8, ry: 8 },
        head: { rx: -14, ry: -6 },
        lShoulder: { rx: -26 },
        lElbow: { rx: -14 },
        rShoulder: { rx: 22 },
        rElbow: { rx: -16 },
        lHip: { rx: 14 },
        lKnee: { rx: 22 },
        rHip: { rx: -24 },
        rKnee: { rx: 18 }
      }
    },
    {
      id: "look",
      label: "视线转向",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "右看",
      maxLabel: "左看",
      pos: {
        chest: { ry: 12 },
        head: { ry: 48, rz: -6 }
      }
    }
  ],

  jump: [
    {
      id: "phase",
      label: "腾空阶段",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "起跳拔起",
      maxLabel: "下落缓冲",
      neg: {
        pelvis: { rx: 16, ty: -0.14 },
        spine: { rx: 12 },
        chest: { rx: 10 },
        head: { rx: -20 },
        lShoulder: { rx: 28, rz: -8 },
        rShoulder: { rx: -66, rz: 10 },
        lHip: { rx: 26 },
        lKnee: { rx: -42 },
        rHip: { rx: 14 },
        rKnee: { rx: -38 }
      },
      pos: {
        pelvis: { rx: 22, ty: -0.16 },
        spine: { rx: 18 },
        chest: { rx: 14 },
        head: { rx: 8 },
        lShoulder: { rx: 46, rz: 18 },
        lElbow: { rx: -24 },
        rShoulder: { rx: -72, rz: -10 },
        lHip: { rx: -10 },
        lKnee: { rx: 24 },
        lFoot: { rx: -30 },
        rHip: { rx: -72 },
        rKnee: { rx: 48 },
        rFoot: { rx: -42 }
      }
    },
    {
      id: "arch",
      label: "反弓舒展",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "团身",
      maxLabel: "大反弓",
      neg: {
        pelvis: { rx: 20 },
        spine: { rx: 20 },
        chest: { rx: 18 },
        head: { rx: 12 },
        lHip: { rx: -26 },
        lKnee: { rx: 32 },
        rHip: { rx: -58 },
        rKnee: { rx: 56 }
      },
      pos: {
        pelvis: { rx: -16 },
        spine: { rx: -16 },
        chest: { rx: -14 },
        head: { rx: -22 },
        lShoulder: { rx: -18, rz: 14 },
        rShoulder: { rx: -140, rz: -10 },
        lHip: { rx: 24 },
        rHip: { rx: 18 }
      }
    },
    {
      id: "altitude",
      label: "离地高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "贴地",
      maxLabel: "高跃",
      neg: { pelvis: { ty: -0.18 } },
      pos: { pelvis: { ty: 0.18 } }
    }
  ],

  punch: [
    {
      id: "phase",
      label: "蓄力/击发",
      min: 0,
      max: 100,
      default: 100,
      minLabel: "收拳蓄力",
      maxLabel: "全力直拳",
      neg: {
        pelvis: { rx: -6, ry: 58, ty: 0.03 },
        spine: { rx: -6, ry: 34, rz: 6 },
        chest: { rx: -6, ry: 42, rz: 6 },
        head: { rx: 4, ry: -96, rz: -6 },
        rShoulder: { rx: 94, ry: 24, rz: -24 },
        rElbow: { rx: -104, ry: -10 },
        lShoulder: { rx: -44, ry: -24, rz: -10 },
        lElbow: { rx: 64, ry: 35 },
        lHip: { rx: 14 },
        lKnee: { rx: -10 },
        rHip: { rx: -12 },
        rKnee: { rx: 16 }
      }
    },
    {
      id: "height",
      label: "击打高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "低腹",
      maxLabel: "高位",
      neg: {
        pelvis: { rx: 8, ty: -0.05 },
        spine: { rx: 8 },
        chest: { rx: 6 },
        head: { rx: 8 },
        rShoulder: { rx: 34 },
        lKnee: { rx: 12 }
      },
      pos: {
        pelvis: { rx: -6, ty: 0.04 },
        spine: { rx: -6 },
        chest: { rx: -8 },
        head: { rx: -14 },
        rShoulder: { rx: -36 }
      }
    }
  ],

  sword: [
    {
      id: "phase",
      label: "斩击进程",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "举剑蓄力",
      maxLabel: "劈斩收势",
      neg: {
        pelvis: { rx: -12, ry: 22, ty: 0.05 },
        spine: { rx: -12, ry: 12 },
        chest: { rx: -12, ry: 16 },
        head: { rx: 4, ry: -28 },
        rShoulder: { rx: -34, ry: 16, rz: 10 },
        rElbow: { rx: -32 },
        lShoulder: { rx: -66, ry: -16, rz: 14 },
        lElbow: { rx: -12 },
        rHip: { rx: 12 },
        rKnee: { rx: -12 }
      },
      pos: {
        pelvis: { rx: 12, ry: -68, rz: 8, ty: -0.06 },
        spine: { rx: 10, ry: -38, rz: -8 },
        chest: { rx: 8, ry: -46, rz: -8 },
        head: { rx: -6, ry: 96, rz: 6 },
        rShoulder: { rx: 94, ry: 52, rz: 36 },
        rElbow: { rx: 24, ry: -20 },
        lShoulder: { rx: 46, ry: -66, rz: 24 },
        lElbow: { rx: 32 },
        rHip: { rx: -14 },
        rKnee: { rx: 14 }
      }
    },
    {
      id: "twoHand",
      label: "单/双手握",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "单手潇洒",
      maxLabel: "双手重斩",
      neg: {
        lShoulder: { rx: 96, ry: -54, rz: 28 },
        lElbow: { rx: 28, ry: 24 }
      },
      pos: {
        lShoulder: { rx: -28, ry: -18, rz: -14 },
        lElbow: { rx: 14, ry: 12 },
        rShoulder: { rz: 14 }
      }
    },
    {
      id: "stance",
      label: "弓步压低",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "高位",
      maxLabel: "极低弓步",
      neg: {
        pelvis: { ty: 0.08 },
        rHip: { rx: 16 },
        rKnee: { rx: -18 },
        lHip: { rx: -10 },
        lKnee: { rx: -10 }
      },
      pos: {
        pelvis: { rx: 8, ty: -0.14 },
        rHip: { rx: -24, rz: -8 },
        rKnee: { rx: 28 },
        lHip: { rx: 12, rz: 8 },
        lKnee: { rx: 10 },
        lFoot: { rx: 14 }
      }
    }
  ],

  kick: [
    {
      id: "height",
      label: "踢腿高度",
      min: 0,
      max: 100,
      default: 75,
      minLabel: "中低蹬",
      maxLabel: "过头踢",
      neg: {
        pelvis: { rx: 14, rz: 6, ty: 0.03 },
        spine: { rx: 8, rz: -5 },
        chest: { rx: 6, rz: -4 },
        head: { rx: -8 },
        rHip: { rx: 46 },
        rKnee: { rx: 8 }
      },
      pos: {
        pelvis: { rx: -12, rz: -8, ty: -0.03 },
        spine: { rx: -6, rz: 6 },
        chest: { rx: -6, rz: 5 },
        head: { rx: 8 },
        rHip: { rx: -18 },
        rKnee: { rx: -8 }
      }
    },
    {
      id: "chamber",
      label: "提膝/蹬出",
      min: 0,
      max: 100,
      default: 100,
      minLabel: "提膝蓄力",
      maxLabel: "全力蹬出",
      neg: {
        pelvis: { rx: 10, ty: 0.02 },
        rHip: { rx: 8 },
        rKnee: { rx: 106 },
        rFoot: { rx: -20 }
      }
    }
  ],

  bowDraw: [
    {
      id: "draw",
      label: "拉弦深度",
      min: 0,
      max: 100,
      default: 85,
      minLabel: "未拉满",
      maxLabel: "满弓极限",
      neg: {
        chest: { ry: 12 },
        rShoulder: { rx: -36, ry: 22, rz: 58 },
        rElbow: { rx: 72, ry: -16 }
      },
      pos: {
        spine: { ry: -6 },
        chest: { rx: -4, ry: -10 },
        head: { ry: 6 },
        rShoulder: { rx: 12, ry: -12, rz: -10 },
        rElbow: { rx: -14 }
      }
    },
    {
      id: "aim",
      label: "瞄准仰俯",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "俯射",
      maxLabel: "仰射",
      neg: {
        spine: { rz: -14 },
        chest: { rz: -14 },
        head: { rx: 16, rz: 8 },
        lShoulder: { rz: -24 },
        rShoulder: { rz: -18 }
      },
      pos: {
        spine: { rz: 16 },
        chest: { rz: 16 },
        head: { rx: -18, rz: -10 },
        lShoulder: { rz: 28 },
        rShoulder: { rz: 22 }
      }
    },
    {
      id: "crouch",
      label: "站射/伏击",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "站射",
      maxLabel: "单膝低射",
      pos: {
        pelvis: { ty: -0.34 },
        lHip: { rx: -72 },
        lKnee: { rx: 74 },
        rHip: { rx: -4 },
        rKnee: { rx: 84 },
        rFoot: { rx: 38 }
      }
    }
  ],

  guard: [
    {
      id: "tightness",
      label: "抱架松紧",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "开放试探",
      maxLabel: "紧缩护头",
      neg: {
        lShoulder: { rx: 26, ry: 18, rz: 14 },
        lElbow: { rx: 36 },
        rShoulder: { rx: 22, ry: -14, rz: -14 },
        rElbow: { rx: 26 }
      },
      pos: {
        spine: { rx: 8 },
        chest: { rx: 8 },
        head: { rx: 12 },
        lShoulder: { rx: -16, ry: -12, rz: -6 },
        lElbow: { rx: -22 },
        rShoulder: { rx: -18, ry: 12, rz: 6 },
        rElbow: { rx: -24 }
      }
    },
    {
      id: "low",
      label: "重心压低",
      min: 0,
      max: 100,
      default: 45,
      minLabel: "高架",
      maxLabel: "扎马低防",
      neg: {
        pelvis: { rx: -6, ty: 0.09 },
        lHip: { rx: 18 },
        lKnee: { rx: -22 },
        rHip: { rx: -8 },
        rKnee: { rx: -16 }
      },
      pos: {
        pelvis: { rx: 8, ty: -0.14 },
        lHip: { rx: -22, rz: 8 },
        lKnee: { rx: 28 },
        rHip: { rx: 10, rz: -8 },
        rKnee: { rx: 24 }
      }
    }
  ],

  landing: [
    {
      id: "impact",
      label: "压低冲击",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "准备起身",
      maxLabel: "重砸贴地",
      neg: {
        pelvis: { rx: -12, ty: 0.14 },
        spine: { rx: -10 },
        chest: { rx: -8 },
        head: { rx: 14 },
        rShoulder: { rx: 18 },
        lHip: { rx: 24 },
        lKnee: { rx: -24 },
        rHip: { rx: 10 },
        rKnee: { rx: -24 }
      },
      pos: {
        pelvis: { rx: 10, ty: -0.08 },
        spine: { rx: 10 },
        chest: { rx: 8 },
        head: { rx: -6 },
        rShoulder: { rx: -10 },
        lShoulder: { rx: 16, rz: 14 },
        lHip: { rx: -14 },
        lKnee: { rx: 18 },
        rKnee: { rx: 14 }
      }
    },
    {
      id: "headUp",
      label: "抬头凝视",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "低头蓄势",
      maxLabel: "霸气仰视",
      neg: {
        head: { rx: 46, ry: -10 }
      },
      pos: {
        chest: { rx: -8 },
        head: { rx: -14, ry: 4 }
      }
    }
  ],

  floatMagic: [
    {
      id: "cast",
      label: "聚能/释放",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "双手聚能",
      maxLabel: "全力施放",
      neg: {
        rShoulder: { rx: 38, ry: 40, rz: 10 },
        rElbow: { rx: -68, ry: -12 },
        lShoulder: { rx: -24, ry: -52, rz: -34 },
        lElbow: { rx: -42, ry: 20 }
      },
      pos: {
        chest: { rx: -6, ry: 10 },
        rShoulder: { rx: -26, ry: -6, rz: -8 },
        rElbow: { rx: 18 },
        lShoulder: { rx: -48, ry: -10, rz: 16 },
        lElbow: { rx: 24 }
      }
    },
    {
      id: "arch",
      label: "悬浮弧度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "微倾",
      maxLabel: "神性反弓",
      neg: {
        pelvis: { rx: 16, rz: -6 },
        spine: { rx: 12, rz: 4 },
        chest: { rx: 12, rz: 4 },
        head: { rx: -10 }
      },
      pos: {
        pelvis: { rx: -16, rz: 6 },
        spine: { rx: -12, rz: -4 },
        chest: { rx: -12, rz: -4 },
        head: { rx: -12 },
        lHip: { rx: 20 },
        rHip: { rx: 14 }
      }
    },
    {
      id: "altitude",
      label: "浮空高度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "低悬",
      maxLabel: "高悬",
      neg: { pelvis: { ty: -0.20 } },
      pos: { pelvis: { ty: 0.16 } }
    }
  ],

  dualPistol: [
    {
      id: "spread",
      label: "齐射/分射",
      min: 0,
      max: 100,
      default: 35,
      minLabel: "集中齐射",
      maxLabel: "双翼分射",
      neg: {
        rShoulder: { ry: 18, rz: 10 },
        lShoulder: { ry: -16, rz: -14 }
      },
      pos: {
        pelvis: { ry: 12 },
        chest: { ry: -8 },
        rShoulder: { rx: 28, ry: -16, rz: -68 },
        lShoulder: { rx: 24, ry: 22, rz: 62 }
      }
    },
    {
      id: "lean",
      label: "推进/后仰",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "前压推进",
      maxLabel: "后仰甩枪",
      neg: {
        pelvis: { rx: 12, ty: -0.06 },
        spine: { rx: 10 },
        chest: { rx: 8 },
        head: { rx: -12 },
        lHip: { rx: -14 },
        lKnee: { rx: 16 }
      },
      pos: {
        pelvis: { rx: -28, ty: -0.06 },
        spine: { rx: -18 },
        chest: { rx: -16 },
        head: { rx: 26 },
        lHip: { rx: 12 },
        lKnee: { rx: 18 },
        rHip: { rx: -8 },
        rKnee: { rx: 22 }
      }
    }
  ],

  throwPitch: [
    {
      id: "phase",
      label: "蓄力/出手",
      min: 0,
      max: 100,
      default: 25,
      minLabel: "极限后拉",
      maxLabel: "挥臂投出",
      neg: {
        pelvis: { ry: -14 },
        spine: { rx: -6, ry: -12 },
        chest: { rx: -6, ry: -14 },
        head: { ry: 12 },
        rShoulder: { rx: 14, ry: 14, rz: -14 }
      },
      pos: {
        pelvis: { rx: 14, ry: 68, rz: -14, ty: -0.05 },
        spine: { rx: 16, ry: 38, rz: 12 },
        chest: { rx: 18, ry: 48, rz: 14 },
        head: { rx: -10, ry: -92, rz: -8 },
        rShoulder: { rx: -48, ry: -26, rz: 92 },
        rElbow: { rx: 82, ry: -14 },
        rHand: { rx: 40 },
        lShoulder: { rx: 88, ry: 22, rz: -26 },
        lElbow: { rx: -48 },
        rHip: { rx: 12 },
        rKnee: { rx: 22 }
      }
    },
    {
      id: "angle",
      label: "出手仰角",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "低平快投",
      maxLabel: "高抛远投",
      neg: {
        spine: { rx: 10 },
        chest: { rx: 10 },
        head: { rx: 10 },
        rShoulder: { rx: 16, rz: 16 }
      },
      pos: {
        spine: { rx: -10 },
        chest: { rx: -12 },
        head: { rx: -18 },
        rShoulder: { rx: -24, rz: -16 }
      }
    }
  ],

  // ==================== FLOOR (8) ====================
  sit: [
    {
      id: "seatH",
      label: "椅面高低",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "矮凳",
      maxLabel: "高脚凳",
      neg: {
        pelvis: { rx: -8, ty: -0.14 },
        spine: { rx: 8 },
        chest: { rx: 6 },
        lHip: { rx: -24 },
        lKnee: { rx: 32 },
        lFoot: { rx: -12 },
        rHip: { rx: -24 },
        rKnee: { rx: 32 },
        rFoot: { rx: -12 }
      },
      pos: {
        pelvis: { rx: 4, ty: 0.16 },
        spine: { rx: -4 },
        lHip: { rx: 22 },
        lKnee: { rx: -16 },
        lFoot: { rx: 22 },
        rHip: { rx: 22 },
        rKnee: { rx: -14 },
        rFoot: { rx: 22 }
      }
    },
    {
      id: "slouch",
      label: "端坐/后靠",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端庄挺直",
      maxLabel: "慵懒后靠",
      neg: {
        pelvis: { rx: 8 },
        spine: { rx: -10 },
        chest: { rx: -10 },
        head: { rx: 4 }
      },
      pos: {
        pelvis: { rx: -22, ty: -0.05 },
        spine: { rx: 6 },
        chest: { rx: 4 },
        head: { rx: 14 },
        lHip: { rx: 24 },
        lKnee: { rx: -20 },
        rHip: { rx: 26 },
        rKnee: { rx: -24 }
      }
    },
    {
      id: "legSpread",
      label: "双腿开合",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "并膝",
      maxLabel: "敞开",
      neg: {
        lHip: { ry: -8, rz: -8 },
        rHip: { ry: 6, rz: 6 }
      },
      pos: {
        lHip: { ry: 18, rz: 18 },
        rHip: { ry: -18, rz: -18 },
        lShoulder: { rz: 8 },
        rShoulder: { rz: -8 }
      }
    }
  ],

  legCrossSit: [
    {
      id: "recline",
      label: "前倾/后靠",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "前倾专注",
      maxLabel: "霸气后靠",
      neg: {
        pelvis: { rx: 16 },
        spine: { rx: 12 },
        chest: { rx: 10 },
        head: { rx: -16 }
      },
      pos: {
        pelvis: { rx: -18, ty: -0.04 },
        spine: { rx: -8 },
        chest: { rx: -8 },
        head: { rx: 12 },
        lHip: { rx: 16 },
        rHip: { rx: 14 }
      }
    },
    {
      id: "chinProp",
      label: "单手托腮",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "放松",
      maxLabel: "托腮思考",
      pos: {
        spine: { rx: 6, rz: -4 },
        chest: { rx: 6, rz: -4 },
        head: { rx: 10, ry: -6, rz: -12 },
        rShoulder: { rx: -44, ry: 40, rz: 4 },
        rElbow: { rx: -70, ry: -46 },
        rHand: { rx: -32 }
      }
    }
  ],

  crouch: [
    {
      id: "depth",
      label: "下蹲深度",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "半蹲",
      maxLabel: "贴地深蹲",
      neg: {
        pelvis: { rx: -10, ty: 0.16 },
        spine: { rx: -10 },
        chest: { rx: -8 },
        head: { rx: 14 },
        lHip: { rx: 32 },
        lKnee: { rx: -34 },
        rHip: { rx: 22 },
        rKnee: { rx: -36 }
      },
      pos: {
        pelvis: { rx: 10, ty: -0.08 },
        spine: { rx: 10 },
        chest: { rx: 8 },
        head: { rx: -8 },
        lHip: { rx: -14 },
        lKnee: { rx: 18 },
        rHip: { rx: -12 },
        rKnee: { rx: 14 }
      }
    },
    {
      id: "handGround",
      label: "撑地/戒备",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "抬臂戒备",
      maxLabel: "前手扶地",
      neg: {
        lShoulder: { rx: -18, ry: -32, rz: 10 },
        lElbow: { rx: -72, ry: 34 },
        lHand: { rx: 45 },
        rShoulder: { rx: -92, ry: 34, rz: 6 },
        rElbow: { rx: -42 }
      },
      pos: {
        lShoulder: { rx: -10, rz: -4 },
        lElbow: { rx: 20 },
        lHand: { rx: -16 }
      }
    }
  ],

  seiza: [
    {
      id: "bow",
      label: "正坐/叩礼",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "端坐",
      maxLabel: "伏地致礼",
      pos: {
        pelvis: { rx: 42, ty: -0.02 },
        spine: { rx: 28 },
        chest: { rx: 22 },
        head: { rx: 16 },
        lShoulder: { rx: -92, ry: -14, rz: 14 },
        lElbow: { rx: -18, ry: -6 },
        lHand: { rx: -62 },
        rShoulder: { rx: -92, ry: 14, rz: -14 },
        rElbow: { rx: -18, ry: 6 },
        rHand: { rx: -62 },
        lHip: { rx: -42 },
        rHip: { rx: -42 }
      }
    },
    {
      id: "look",
      label: "视线转向",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "右看",
      maxLabel: "左看",
      pos: {
        spine: { ry: 8 },
        chest: { ry: 14 },
        head: { ry: 44, rz: -6 }
      }
    }
  ],

  crossLeg: [
    {
      id: "meditate",
      label: "松弛/打坐",
      min: 0,
      max: 100,
      default: 30,
      minLabel: "微驼放松",
      maxLabel: "挺直冥想",
      neg: {
        pelvis: { rx: -8 },
        spine: { rx: 12 },
        chest: { rx: 10 },
        head: { rx: 14, rz: 4 }
      },
      pos: {
        pelvis: { rx: 8, ty: 0.02 },
        spine: { rx: -10 },
        chest: { rx: -10 },
        head: { rx: 2, ry: 4, rz: -2 },
        lShoulder: { rx: -8, ry: 12, rz: 8 },
        lElbow: { rx: 14, ry: -24 },
        lHand: { rx: -24 },
        rShoulder: { rx: -8, ry: -12, rz: -8 },
        rElbow: { rx: 14, ry: 24 },
        rHand: { rx: -24 }
      }
    },
    {
      id: "lean",
      label: "侧倾放松",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "左倾",
      maxLabel: "右倾",
      pos: {
        spine: { rz: 14 },
        chest: { rz: 12 },
        head: { rz: -10 },
        rShoulder: { rx: 22, rz: -34 },
        rElbow: { rx: 12 },
        rHand: { rx: -58 }
      },
      neg: {
        spine: { rz: -14 },
        chest: { rz: -12 },
        head: { rz: 10 },
        lShoulder: { rx: 22, rz: 34 },
        lElbow: { rx: 12 },
        lHand: { rx: -58 }
      }
    }
  ],

  recline: [
    {
      id: "angle",
      label: "起坐/平躺",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "半坐起",
      maxLabel: "懒散后躺",
      neg: {
        pelvis: { rx: 18, ty: 0 },
        spine: { rx: -8 },
        chest: { rx: -6 },
        head: { rx: -8 },
        lShoulder: { rx: -18, rz: -4 },
        lElbow: { rx: 8 },
        lHip: { rx: -18 },
        rHip: { rx: -18 }
      },
      pos: {
        pelvis: { rx: -22, ty: -0.01 },
        spine: { rx: -10 },
        chest: { rx: -8 },
        head: { rx: 4 },
        lShoulder: { rx: 10, rz: 14 },
        lElbow: { rx: -28 },
        lHip: { rx: 20 },
        rHip: { rx: 20 }
      }
    },
    {
      id: "look",
      label: "视线转向",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "右看",
      maxLabel: "左看",
      pos: {
        chest: { ry: 12 },
        head: { ry: 44, rz: -6 }
      }
    }
  ],

  sitBackLean: [
    {
      id: "lean",
      label: "后仰幅度",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "微撑坐",
      maxLabel: "仰望天空",
      neg: {
        pelvis: { rx: 14, ty: 0 },
        spine: { rx: 6 },
        chest: { rx: 4 },
        head: { rx: -4 },
        lShoulder: { rx: -14, rz: -6 },
        lElbow: { rx: 12 },
        rShoulder: { rx: -14, rz: 6 },
        rElbow: { rx: 12 },
        lHip: { rx: -12 },
        rHip: { rx: -14 }
      },
      pos: {
        pelvis: { rx: -16, ty: -0.01 },
        spine: { rx: -10 },
        chest: { rx: -12 },
        head: { rx: -28 },
        lShoulder: { rx: 10, rz: 6 },
        lElbow: { rx: -14 },
        rShoulder: { rx: 10, rz: -6 },
        rElbow: { rx: -14 },
        lHip: { rx: 14 },
        rHip: { rx: 14 }
      }
    },
    {
      id: "legs",
      label: "双腿收展",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "单屈单伸",
      maxLabel: "双腿伸直",
      pos: {
        lHip: { rx: 44, rz: -2 },
        lKnee: { rx: -98 },
        lFoot: { rx: 16 },
        rHip: { rx: 4, rz: 2 }
      }
    }
  ],

  sideLie: [
    {
      id: "propUp",
      label: "撑头/伏躺",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "贴地懒躺",
      maxLabel: "高撑起身",
      neg: {
        pelvis: { rz: -4, ty: 0.05 },
        spine: { rz: -10 },
        chest: { rz: -12 },
        head: { rz: -12 },
        lShoulder: { rx: -105, ry: -55, rz: 90 },
        lElbow: { rx: 130 },
        lHand: { rx: 16 },
        lHip: { rz: 4 },
        rHip: { rz: 4 }
      },
      pos: {
        pelvis: { rz: 8, ty: 0 },
        spine: { rz: 6 },
        chest: { rz: 6 },
        head: { rz: 4 },
        lShoulder: { rx: 41, ry: 7, rz: 24 },
        lElbow: { rx: 128 },
        lHand: { rx: -46 },
        lHip: { rz: -6 },
        rHip: { rz: -6 }
      }
    },
    {
      id: "topLeg",
      label: "上腿收展",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "舒展伸直",
      maxLabel: "曲膝前收",
      neg: {
        rHip: { rx: 46, ry: 12, rz: -12 },
        rKnee: { rx: -66 },
        rFoot: { rx: -10 }
      },
      pos: {
        rHip: { rx: -28, ry: -8, rz: 6 },
        rKnee: { rx: 28 },
        rFoot: { rx: 8 }
      }
    }
  ],

  // ==================== ILLUSTRATION (20) ====================
  curlFloatLook: [
    {
      id: "tuck",
      label: "蜷缩紧度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "舒展漂浮",
      maxLabel: "紧蜷团身",
      neg: {
        pelvis: { rx: -6, ty: 0.06 },
        spine: { rx: -10 },
        chest: { rx: -8 },
        lHip: { rx: 30, rz: -4 },
        lKnee: { rx: -36 },
        rHip: { rx: 32 },
        rKnee: { rx: -40 },
        lShoulder: { rx: -10, rz: 10 },
        rShoulder: { rx: -12, rz: -12 }
      },
      pos: {
        pelvis: { rx: -4, ty: -0.04 },
        spine: { rx: 8 },
        chest: { rx: 6 },
        head: { rx: -4, rz: 4 },
        lHip: { rx: -14, rz: 4 },
        lKnee: { rx: 18 },
        rHip: { rx: -22 },
        rKnee: { rx: 20 },
        lShoulder: { rx: -10, rz: -4, shrug: 6 },
        lElbow: { rx: -18 },
        rShoulder: { rx: -8, rz: 4, shrug: 4 },
        rElbow: { rx: -16 }
      }
    },
    {
      id: "twist",
      label: "扭腰回望",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "平缓侧浮",
      maxLabel: "强拧 S 线",
      neg: {
        pelvis: { ry: 18, rz: 4 },
        spine: { ry: -12, rz: -2 },
        chest: { ry: -14, rz: -2 },
        head: { ry: -18, rz: 4 }
      },
      pos: {
        pelvis: { ry: -10, rz: -4 },
        spine: { ry: 10, rz: 2 },
        chest: { ry: 12, rz: 2 },
        head: { ry: 14, rz: -4 },
        rShoulder: { rx: -6, rz: 4 },
        rElbow: { rx: -14 }
      }
    },
    {
      id: "shrug",
      label: "缩肩脆弱感",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "松弛",
      maxLabel: "缩肩受惊",
      neg: {
        lShoulder: { shrug: -14 },
        rShoulder: { shrug: -12 },
        head: { rx: -8, rz: 6 }
      },
      pos: {
        lShoulder: { shrug: 16 },
        rShoulder: { shrug: 14 },
        chest: { rx: 6 },
        head: { rx: 6, rz: -6 }
      }
    }
  ],

  fetalCurl: [
    {
      id: "tight",
      label: "团身紧度",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "慵懒微蜷",
      maxLabel: "极紧护身",
      neg: {
        spine: { rx: -12 },
        chest: { rx: -10 },
        head: { rx: -10 },
        lHip: { rx: 28 },
        lKnee: { rx: -32 },
        rHip: { rx: 26 },
        rKnee: { rx: -30 },
        lShoulder: { rx: 18, shrug: -4 },
        rShoulder: { rx: 16, shrug: -4 }
      },
      pos: {
        spine: { rx: 10 },
        chest: { rx: 10 },
        head: { rx: 8 },
        lHip: { rx: -10 },
        lKnee: { rx: 12 },
        rHip: { rx: -10 },
        rKnee: { rx: 12 },
        lShoulder: { rx: -6, shrug: 4 },
        rShoulder: { rx: -8, shrug: 4 }
      }
    },
    {
      id: "look",
      label: "抬头望外",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "埋头",
      maxLabel: "抬眼",
      pos: {
        head: { rx: -28, ry: 14, rz: -6 },
        chest: { rx: -8 }
      }
    }
  ],

  zeroGDrift: [
    {
      id: "arch",
      label: "反弓弧度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "平漂",
      maxLabel: "大反弓",
      neg: {
        pelvis: { rx: 18 },
        spine: { rx: 18 },
        chest: { rx: 18 },
        head: { rx: 24 }
      },
      pos: {
        pelvis: { rx: -18 },
        spine: { rx: -14 },
        chest: { rx: -14 },
        head: { rx: -18 },
        lShoulder: { rx: -18, rz: 14 },
        rHip: { rx: 18 }
      }
    },
    {
      id: "drift",
      label: "肢体飘散",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "收拢",
      maxLabel: "大展飘逸",
      neg: {
        lShoulder: { rx: 28, rz: -26 },
        rShoulder: { rx: 20, rz: 28 },
        lHip: { rx: -22, rz: -8 },
        lKnee: { rx: 24 }
      },
      pos: {
        lShoulder: { rx: -20, rz: 24 },
        lElbow: { rx: 18 },
        rShoulder: { rx: -32, rz: -22 },
        rElbow: { rx: 22 },
        lHip: { rx: 18, rz: 10 },
        lKnee: { rx: -32 }
      }
    }
  ],

  fallReach: [
    {
      id: "reach",
      label: "伸手迫近",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "蓄势",
      maxLabel: "全力探手",
      neg: {
        rShoulder: { rx: 28, shrug: -12 },
        rElbow: { rx: -48 },
        chest: { ry: -12 }
      },
      pos: {
        rShoulder: { rx: -22, rz: 8, shrug: 12 },
        rElbow: { rx: 10 },
        chest: { rx: 8, ry: 12 },
        head: { rx: -8 }
      }
    },
    {
      id: "roll",
      label: "翻滚倾角",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "正坠",
      maxLabel: "大侧翻",
      neg: { pelvis: { rx: 16, rz: -18 } },
      pos: { pelvis: { rx: -24, rz: 28 } }
    }
  ],

  upsideHover: [
    {
      id: "invert",
      label: "倒悬角度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "斜翻",
      maxLabel: "垂直倒挂",
      neg: { pelvis: { rx: 36, rz: -14 } },
      pos: { pelvis: { rx: -30, rz: -18 } }
    },
    {
      id: "arms",
      label: "手臂展开",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "环抱",
      maxLabel: "张翼",
      neg: {
        lShoulder: { rx: 46, rz: -22 },
        lElbow: { rx: -48 },
        rShoulder: { rx: -18, rz: 24 },
        rElbow: { rx: -24 }
      },
      pos: {
        lShoulder: { rx: -14, rz: 30 },
        lElbow: { rx: 24 },
        rShoulder: { rx: -28, rz: -28 },
        rElbow: { rx: 42 }
      }
    }
  ],

  startledBack: [
    {
      id: "guard",
      label: "受惊护身",
      min: 0,
      max: 100,
      default: 55,
      minLabel: "轻讶",
      maxLabel: "蜷缩惊惧",
      neg: {
        rShoulder: { rx: 24, shrug: -16 },
        lShoulder: { shrug: -10 },
        rElbow: { rx: 32 },
        rHip: { rx: 22 }
      },
      pos: {
        spine: { rx: 12 },
        chest: { rx: 10 },
        rShoulder: { rx: -16, ry: 12, shrug: 10 },
        rElbow: { rx: -24 },
        lShoulder: { shrug: 10 },
        rHip: { rx: -16 },
        rKnee: { rx: 18 }
      }
    },
    {
      id: "look",
      label: "视线仰角",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "平视",
      maxLabel: "惊恐仰望",
      neg: { head: { rx: 22 } },
      pos: { head: { rx: -24, rz: -8 } }
    }
  ],

  shyTuck: [
    {
      id: "shy",
      label: "害羞缩肩",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "矜持",
      maxLabel: "极度弱气",
      neg: {
        spine: { rx: -6 },
        chest: { rx: -8 },
        head: { rx: -12, rz: -8 },
        lShoulder: { shrug: -18 },
        rShoulder: { shrug: -18 },
        lHip: { ry: 16 },
        rHip: { ry: -16 }
      },
      pos: {
        spine: { rx: 8 },
        chest: { rx: 8 },
        head: { rx: 10, rz: 10 },
        lShoulder: { ry: -10, shrug: 10 },
        rShoulder: { ry: 10, shrug: 10 },
        lHip: { ry: -12 },
        rHip: { ry: 12 }
      }
    },
    {
      id: "hands",
      label: "双手位置",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "垂拉衣角",
      maxLabel: "胸前紧握",
      neg: {
        lShoulder: { rx: 22, ry: 16, rz: 4 },
        lElbow: { rx: 68 },
        rShoulder: { rx: 24, ry: -16, rz: -4 },
        rElbow: { rx: 72 }
      },
      pos: {
        lShoulder: { rx: -22, ry: -10 },
        lElbow: { rx: -20 },
        rShoulder: { rx: -22, ry: 10 },
        rElbow: { rx: -20 }
      }
    }
  ],

  kneelLookUp: [
    {
      id: "pitch",
      label: "仰视幅度",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "微抬眼",
      maxLabel: "仰望高处",
      neg: {
        chest: { rx: 10 },
        head: { rx: 26, rz: -6 }
      },
      pos: {
        spine: { rx: -8 },
        chest: { rx: -10 },
        head: { rx: -22, rz: 6 }
      }
    },
    {
      id: "lean",
      label: "前倾/后坐",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端坐",
      maxLabel: "前倾贴近",
      neg: {
        pelvis: { rx: -14 },
        spine: { rx: -6 }
      },
      pos: {
        pelvis: { rx: 18, ty: 0.04 },
        spine: { rx: 10 },
        chest: { rx: 8 },
        head: { rx: -16 }
      }
    }
  ],

  sideTwistSit: [
    {
      id: "twist",
      label: "拧腰幅度",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "轻侧",
      maxLabel: "极限 S 扭转",
      neg: {
        pelvis: { ry: -18, rz: 6 },
        spine: { ry: 14, rz: -6 },
        chest: { ry: 20, rz: -6 },
        head: { ry: 20, rz: 8 }
      },
      pos: {
        pelvis: { ry: 14, rz: -6 },
        spine: { ry: -12, rz: 6 },
        chest: { ry: -14, rz: 6 },
        head: { ry: -18, rz: -8 }
      }
    },
    {
      id: "lean",
      label: "撑地松弛",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "挺直",
      maxLabel: "斜倚慵懒",
      neg: {
        pelvis: { rx: 8, rz: 8 },
        lShoulder: { rx: -12, rz: -10 }
      },
      pos: {
        pelvis: { rx: -14, rz: -10 },
        lShoulder: { rx: 14, rz: 14 },
        lElbow: { rx: -18 }
      }
    }
  ],

  proneLookBack: [
    {
      id: "twist",
      label: "回眸扭腰",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "微侧看",
      maxLabel: "大回眸",
      neg: {
        spine: { ry: -16 },
        chest: { ry: -24 },
        head: { ry: -32 }
      },
      pos: {
        spine: { rx: -6, ry: 14 },
        chest: { rx: -8, ry: 18 },
        head: { rx: -6, ry: 22 }
      }
    },
    {
      id: "kick",
      label: "翘腿节奏",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "双腿放平",
      maxLabel: "高翘晃脚",
      neg: {
        lKnee: { rx: -82 },
        rKnee: { rx: -48 }
      },
      pos: {
        lKnee: { rx: 22 },
        rKnee: { rx: 52 }
      }
    }
  ],

  wallCurlSit: [
    {
      id: "slouch",
      label: "靠墙懒散",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "坐直",
      maxLabel: "深陷懒散",
      neg: {
        pelvis: { rx: 14 },
        spine: { rx: -10 },
        head: { rx: -10 }
      },
      pos: {
        pelvis: { rx: -16 },
        spine: { rx: 10 },
        chest: { rx: 10 },
        head: { rx: 12, rz: 8 }
      }
    },
    {
      id: "freeLeg",
      label: "伸展腿收放",
      min: 0,
      max: 100,
      default: 20,
      minLabel: "伸直",
      maxLabel: "双膝蜷起",
      neg: {
        rHip: { rx: 10 },
        rKnee: { rx: -22 }
      },
      pos: {
        rHip: { rx: -46 },
        rKnee: { rx: 92 }
      }
    }
  ],

  slumpLounge: [
    {
      id: "slump",
      label: "瘫软程度",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "微靠",
      maxLabel: "彻底瘫倒",
      neg: {
        pelvis: { rx: 20 },
        spine: { rx: -10 },
        chest: { rx: -10 },
        head: { rx: -14 }
      },
      pos: {
        pelvis: { rx: -18 },
        spine: { rx: 8 },
        head: { rx: -14 },
        lShoulder: { rx: 16, rz: 14 }
      }
    },
    {
      id: "legs",
      label: "双腿敞合",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "收拢",
      maxLabel: "大咧敞开",
      neg: {
        lHip: { ry: -14, rz: -14 },
        rHip: { ry: 12, rz: 12 }
      },
      pos: {
        lHip: { ry: 14, rz: 14 },
        rHip: { ry: -14, rz: -14 }
      }
    }
  ],

  highAngleSit: [
    {
      id: "gazeUp",
      label: "抬头仰望",
      min: 0,
      max: 100,
      default: 70,
      minLabel: "斜视",
      maxLabel: "直视正上方",
      neg: {
        head: { rx: 32 },
        chest: { rx: 8 }
      },
      pos: {
        head: { rx: -14 },
        chest: { rx: -12 },
        spine: { rx: -8 }
      }
    },
    {
      id: "knees",
      label: "双膝合拢/敞开",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "并膝乖巧",
      maxLabel: "敞膝洒脱",
      neg: {
        lHip: { ry: -14, rz: -18 },
        rHip: { ry: 16, rz: 18 }
      },
      pos: {
        lHip: { ry: 14, rz: 14 },
        rHip: { ry: -14, rz: -14 }
      }
    }
  ],

  leanInClose: [
    {
      id: "depth",
      label: "前倾逼近",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "微探身",
      maxLabel: "贴脸压迫",
      neg: {
        pelvis: { rx: -16 },
        spine: { rx: -14 },
        chest: { rx: -10 },
        head: { rx: 24 }
      },
      pos: {
        pelvis: { rx: 14, ty: -0.05 },
        spine: { rx: 12 },
        chest: { rx: 10 },
        head: { rx: -14 }
      }
    },
    {
      id: "hands",
      label: "背手/撑膝",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "背手俏皮",
      maxLabel: "双手撑膝",
      pos: {
        lShoulder: { rx: -88, ry: 12, rz: -12 },
        lElbow: { rx: 34, ry: -22 },
        rShoulder: { rx: -88, ry: -12, rz: 12 },
        rElbow: { rx: 34, ry: 22 }
      }
    }
  ],

  reachCamera: [
    {
      id: "extend",
      label: "探手距离",
      min: 0,
      max: 100,
      default: 70,
      minLabel: "微抬手",
      maxLabel: "极近镜头",
      neg: {
        rShoulder: { rx: 36, shrug: -12 },
        rElbow: { rx: -58 },
        pelvis: { rx: -4 }
      },
      pos: {
        pelvis: { rx: 8, ty: -0.04 },
        spine: { rx: 6 },
        rShoulder: { rx: -12, shrug: 14 },
        rElbow: { rx: 8 }
      }
    },
    {
      id: "palm",
      label: "牵手/拦阻",
      min: 0,
      max: 100,
      default: 35,
      minLabel: "掌心向上邀约",
      maxLabel: "掌心向前轻触",
      neg: {
        rElbow: { ry: -32 },
        rHand: { rz: 14 }
      },
      pos: {
        rElbow: { ry: 96 },
        rHand: { rx: 0, rz: -38 }
      }
    }
  ],

  ledgeDangle: [
    {
      id: "swing",
      label: "晃腿相位",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "左高右低",
      maxLabel: "右高左低",
      neg: {
        lKnee: { rx: -14 },
        rKnee: { rx: 14 }
      },
      pos: {
        lHip: { rx: -18 },
        lKnee: { rx: 74 },
        rHip: { rx: 18 },
        rKnee: { rx: -74 }
      }
    },
    {
      id: "lean",
      label: "俯身/仰风",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "前探看下方",
      maxLabel: "后仰吹风",
      neg: {
        pelvis: { rx: 22 },
        spine: { rx: 14 },
        chest: { rx: 10 },
        head: { rx: 18 }
      },
      pos: {
        pelvis: { rx: -18 },
        spine: { rx: -14 },
        chest: { rx: -14 },
        head: { rx: -28 }
      }
    }
  ],

  allFoursLook: [
    {
      id: "arch",
      label: "塌腰/弓背",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "猫式弓背",
      maxLabel: "塌腰曲线",
      neg: {
        pelvis: { rx: 12 },
        spine: { rx: 32 },
        chest: { rx: 26 },
        head: { rx: 14 }
      },
      pos: {
        pelvis: { rx: -10 },
        spine: { rx: -14 },
        chest: { rx: -12 },
        head: { rx: -10 }
      }
    },
    {
      id: "twist",
      label: "回眸角度",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "看前",
      maxLabel: "大回望",
      neg: {
        spine: { ry: -16 },
        chest: { ry: -24 },
        head: { ry: -38 }
      },
      pos: {
        spine: { ry: 12 },
        chest: { ry: 16 },
        head: { ry: 22 }
      }
    }
  ],

  sideArchLie: [
    {
      id: "arch",
      label: "反弓展胸",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "放松",
      maxLabel: "舒展大弧",
      neg: {
        spine: { rx: 14 },
        chest: { rx: 14 }
      },
      pos: {
        spine: { rx: -12, ry: -10 },
        chest: { rx: -14, ry: -12 },
        head: { rx: -10 }
      }
    },
    {
      id: "topLeg",
      label: "上腿高低",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "交叠伸展",
      maxLabel: "高曲膝",
      neg: {
        rHip: { rx: 46 },
        rKnee: { rx: -78 }
      },
      pos: {
        rHip: { rx: -32, rz: -14 },
        rKnee: { rx: 22 }
      }
    }
  ],

  twirlSkirt: [
    {
      id: "spin",
      label: "旋转张力",
      min: 0,
      max: 100,
      default: 60,
      minLabel: "轻转",
      maxLabel: "飞扬大旋",
      neg: {
        spine: { ry: -12 },
        chest: { ry: -18 },
        lShoulder: { rz: -26 },
        rShoulder: { rz: 20 },
        rHip: { rx: 18 },
        rKnee: { rx: -36 }
      },
      pos: {
        pelvis: { ty: 0.06 },
        spine: { ry: 14 },
        chest: { rx: -6, ry: 16 },
        lShoulder: { rx: -14, rz: 24 },
        rShoulder: { rx: -18, rz: -22 },
        rHip: { rx: -22 },
        rKnee: { rx: 26 }
      }
    }
  ],

  runLookBack: [
    {
      id: "turn",
      label: "回望与伸手",
      min: 0,
      max: 100,
      default: 65,
      minLabel: "侧瞥",
      maxLabel: "伸手牵拉",
      neg: {
        chest: { ry: -20 },
        head: { ry: -28 },
        rShoulder: { rx: -24 }
      },
      pos: {
        chest: { ry: 16 },
        head: { ry: 20 },
        rShoulder: { rx: 22, rz: -12 },
        rElbow: { rx: 14 }
      }
    }
  ],

  // ==================== INSTRUMENT / MUSIC (10) ====================
  erhuPlay: [
    {
      id: "bowStroke",
      label: "运弓推拉",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "推弓贴筒",
      maxLabel: "拉弓外展",
      neg: {
        rShoulder: { rx: -2, ry: 44, rz: 12 },
        rElbow: { rx: -10, ry: -6 },
        rHand: { rx: -4, rz: 18 }
      },
      pos: {
        rShoulder: { rx: -14, ry: -28, rz: -18 },
        rElbow: { rx: 24, ry: -14 },
        rHand: { rx: 4, rz: -16 }
      }
    },
    {
      id: "position",
      label: "左手把位",
      min: 0,
      max: 100,
      default: 0,
      minLabel: "第一把位",
      maxLabel: "高把位下移",
      pos: {
        lShoulder: { rx: 14, ry: 4, rz: -4 },
        lElbow: { rx: 24, ry: -4 },
        lHand: { rx: 6, rz: -6 }
      }
    },
    {
      id: "emotion",
      label: "演奏神态",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端庄沉稳",
      maxLabel: "投入微倾",
      neg: {
        pelvis: { rx: -4 },
        spine: { rx: -2 },
        head: { rx: -6, ry: -4, rz: 4 }
      },
      pos: {
        pelvis: { rx: 6 },
        spine: { rx: 6, rz: 6 },
        chest: { rx: 4, rz: 6 },
        head: { rx: 10, ry: 8, rz: -10 }
      }
    }
  ],

  pianoPlay: [
    {
      id: "span",
      label: "音区跨度",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "中音合拢",
      maxLabel: "高低音大跨",
      neg: {
        lShoulder: { ry: -16, rz: -4 },
        lElbow: { rx: -6, ry: -4 },
        rShoulder: { ry: 16, rz: 4 },
        rElbow: { rx: -6, ry: 4 }
      },
      pos: {
        lShoulder: { rx: -2, ry: 14, rz: 22 },
        lElbow: { rx: 4, ry: 6 },
        rShoulder: { rx: -2, ry: -14, rz: -22 },
        rElbow: { rx: 4, ry: -6 }
      }
    },
    {
      id: "passion",
      label: "演奏投入",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端庄静练",
      maxLabel: "陶醉强奏",
      neg: {
        pelvis: { rx: -4 },
        spine: { rx: -4 },
        chest: { rx: -2 },
        head: { rx: -8 }
      },
      pos: {
        pelvis: { rx: 8 },
        spine: { rx: 6, rz: 6 },
        chest: { rx: 6, rz: 6 },
        head: { rx: 10, ry: -10, rz: -12 },
        lShoulder: { shrug: 6 },
        rShoulder: { shrug: 6 }
      }
    }
  ],

  violinPlay: [
    {
      id: "bowStroke",
      label: "运弓推拉",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "弓根推弓",
      maxLabel: "弓尖拉弓",
      neg: {
        rShoulder: { rx: -18, ry: 24, rz: 14 },
        rElbow: { rx: -32, ry: -10 },
        rHand: { rz: 14 }
      },
      pos: {
        rShoulder: { rx: 10, ry: -26, rz: -24 },
        rElbow: { rx: 48, ry: 10 },
        rHand: { rz: -16 }
      }
    },
    {
      id: "stringLvl",
      label: "换弦肘高",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "E 弦低肘",
      maxLabel: "G 弦高肘",
      neg: {
        rShoulder: { rx: 14, rz: 16 },
        rElbow: { rx: -10 }
      },
      pos: {
        rShoulder: { rx: -16, rz: -22 },
        rElbow: { rx: 10 }
      }
    }
  ],

  guzhengPlay: [
    {
      id: "gliss",
      label: "按音/刮奏",
      min: 0,
      max: 100,
      default: 35,
      minLabel: "中音静弹",
      maxLabel: "展袖刮奏",
      neg: {
        lShoulder: { rz: -8 },
        rShoulder: { ry: 6, rz: 6 }
      },
      pos: {
        spine: { rx: 4, ry: -8 },
        chest: { rx: 4, ry: -10 },
        head: { ry: -12, rz: 6 },
        rShoulder: { rx: -12, ry: -20, rz: -24 },
        rElbow: { rx: 16 },
        lShoulder: { rx: -8, rz: 14 }
      }
    }
  ],

  flutePlay: [
    {
      id: "sway",
      label: "吹奏身韵",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "端正静吹",
      maxLabel: "悠扬侧韵",
      neg: {
        spine: { rz: 2 },
        head: { rz: -6 }
      },
      pos: {
        spine: { ry: -8, rz: -8 },
        chest: { ry: -10, rz: -8 },
        head: { rx: -8, rz: 8 }
      }
    }
  ],

  pipaPlay: [
    {
      id: "position",
      label: "左手把位",
      min: 0,
      max: 100,
      default: 20,
      minLabel: "相把位高按",
      maxLabel: "品位下移",
      neg: {
        lShoulder: { rx: -12 },
        lElbow: { rx: -10 }
      },
      pos: {
        lShoulder: { rx: 18, rz: -4 },
        lElbow: { rx: 26 }
      }
    },
    {
      id: "strum",
      label: "轮指/扫弦",
      min: 0,
      max: 100,
      default: 30,
      minLabel: "轻拢慢捻",
      maxLabel: "大幅扫拂",
      neg: {
        rShoulder: { ry: 6 },
        rElbow: { rx: -6 }
      },
      pos: {
        chest: { ry: -8 },
        rShoulder: { rx: -10, ry: -20, rz: -18 },
        rElbow: { rx: 28 }
      }
    }
  ],

  guitarPlay: [
    {
      id: "fret",
      label: "和弦把位",
      min: 0,
      max: 100,
      default: 25,
      minLabel: "低品开放",
      maxLabel: "高品独奏",
      neg: {
        lShoulder: { ry: 10, rz: 10 },
        lElbow: { rx: 18 }
      },
      pos: {
        lShoulder: { rx: -8, ry: -22, rz: -14 },
        lElbow: { rx: -22 }
      }
    },
    {
      id: "strum",
      label: "指弹/扫弦",
      min: 0,
      max: 100,
      default: 35,
      minLabel: "轻柔指弹",
      maxLabel: "大力扫弦",
      neg: {
        rElbow: { rx: -6 }
      },
      pos: {
        rShoulder: { rx: 10, rz: -12 },
        rElbow: { rx: 28 }
      }
    }
  ],

  celloPlay: [
    {
      id: "bowStroke",
      label: "运弓推拉",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "弓根推弓",
      maxLabel: "弓尖拉弓",
      neg: {
        rShoulder: { rx: -10, ry: 28, rz: 16 },
        rElbow: { rx: -24, ry: -8 },
        rHand: { rz: 14 }
      },
      pos: {
        rShoulder: { rx: -6, ry: -26, rz: -22 },
        rElbow: { rx: 32, ry: 6 },
        rHand: { rz: -16 }
      }
    },
    {
      id: "lean",
      label: "深情投入",
      min: 0,
      max: 100,
      default: 30,
      minLabel: "端庄",
      maxLabel: "倾身沉醉",
      neg: {
        spine: { rx: -4 },
        head: { rx: -8, rz: 6 }
      },
      pos: {
        pelvis: { rx: 6 },
        spine: { rx: 8, rz: 6 },
        chest: { rx: 6, rz: 6 },
        head: { rx: 10, ry: 10, rz: -10 }
      }
    }
  ],

  electricGuitar: [
    {
      id: "rock",
      label: "摇滚张力",
      min: 0,
      max: 100,
      default: 50,
      minLabel: "节奏站弹",
      maxLabel: "低腰甩头狂飙",
      neg: {
        pelvis: { rx: -6, ty: 0.06 },
        spine: { rx: -6 },
        head: { rx: -12 },
        lHip: { rx: 16 },
        lKnee: { rx: -18 }
      },
      pos: {
        pelvis: { rx: 12, ry: -12, ty: -0.10 },
        spine: { rx: 10 },
        chest: { rx: 8, rz: -8 },
        head: { rx: 14, rz: -12 },
        lHip: { rx: -22, rz: 10 },
        lKnee: { rx: 28 },
        rShoulder: { rx: 16, rz: -16 },
        rElbow: { rx: 32 }
      }
    }
  ],

  singerMic: [
    {
      id: "emotion",
      label: "演唱情绪",
      min: -100,
      max: 100,
      default: 0,
      minLabel: "浅唱低吟",
      maxLabel: "高音爆发",
      neg: {
        pelvis: { rx: 8 },
        spine: { rx: 12 },
        chest: { rx: 14 },
        head: { rx: 24, rz: -6 },
        lShoulder: { rx: 22, rz: -24 },
        lElbow: { rx: -26 }
      },
      pos: {
        pelvis: { rx: -10 },
        spine: { rx: -10 },
        chest: { rx: -12 },
        head: { rx: -18, rz: 6 },
        lShoulder: { rx: -58, rz: 28 },
        lElbow: { rx: 24 }
      }
    }
  ]
};

export function getPoseControls(poseId) {
  return POSE_CONTROLS[poseId] || null;
}

export function hasPoseControls(poseId) {
  const list = POSE_CONTROLS[poseId];
  return Array.isArray(list) && list.length > 0;
}

export function getDefaultPoseControlValues(poseId) {
  const list = POSE_CONTROLS[poseId];
  const out = {};
  if (!list) return out;
  for (const c of list) {
    out[c.id] = c.default ?? 0;
  }
  return out;
}

export function normalizePoseControlValues(poseId, raw) {
  const list = POSE_CONTROLS[poseId];
  const out = {};
  if (!list) return out;
  const src = raw && typeof raw === "object" ? raw : {};
  for (const c of list) {
    const v = Number(src[c.id]);
    out[c.id] = Number.isFinite(v) ? Math.max(c.min, Math.min(c.max, v)) : (c.default ?? 0);
  }
  return out;
}

export function arePoseControlsAtDefault(poseId, values) {
  const list = POSE_CONTROLS[poseId];
  if (!list) return true;
  for (const c of list) {
    const def = c.default ?? 0;
    const cur = values && Number.isFinite(Number(values[c.id])) ? Number(values[c.id]) : def;
    if (Math.abs(cur - def) > 1e-4) return false;
  }
  return true;
}

/**
 * Evaluate a preset base pose with its active macro control values applied.
 * Always returns a clamped, normalized full pose.
 */
export function evaluatePoseWithControls(basePose, poseId, values) {
  const out = normalizePose(basePose);
  const list = POSE_CONTROLS[poseId];
  if (!list || !values) return out;

  for (const ctrl of list) {
    const defVal = ctrl.default ?? 0;
    const raw = Number(values[ctrl.id]);
    if (!Number.isFinite(raw)) continue;
    const v = Math.max(ctrl.min, Math.min(ctrl.max, raw));
    if (Math.abs(v - defVal) < 1e-6) continue;

    let deltaMap = null;
    let scale = 0;

    if (v > defVal) {
      const span = Math.max(1e-6, ctrl.max - defVal);
      deltaMap = ctrl.pos || null;
      scale = (v - defVal) / span;
    } else {
      const span = Math.max(1e-6, defVal - ctrl.min);
      if (ctrl.neg) {
        deltaMap = ctrl.neg;
        scale = (defVal - v) / span;
      } else if (ctrl.pos) {
        deltaMap = ctrl.pos;
        scale = -((defVal - v) / span);
      }
    }

    if (!deltaMap || Math.abs(scale) < 1e-6) continue;
    for (const def of JOINT_DEFS) {
      const dJoint = deltaMap[def.id];
      if (!dJoint) continue;
      for (const ax of def.axes) {
        const dv = dJoint[ax.key];
        if (typeof dv === "number" && Number.isFinite(dv)) {
          out[def.id][ax.key] += dv * scale;
        }
      }
    }
  }

  return normalizePose(out);
}
