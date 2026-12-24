// chi3d (xnye.chi3d) - Real-time FK-projected articulated pose silhouette SVG icons.
// Uses the exact same joint hierarchy, h65 bone proportions, and XYZ Euler convention
// as mannequin.js / scene.js so every icon faithfully matches the 3D mannequin pose.

const DEG2RAD = Math.PI / 180;

// Calibrated h65 skeleton offsets matching mannequin.js PROPORTION_ANCHORS["h65"]
const SK = {
  pH: 0.146,
  torsoH: 0.412,
  waistH: 0.412 * 0.36,
  chestH: 0.412 * 0.64,
  neckH: 0.068,
  pelvisHalfW: 0.098,
  waistHalfW: 0.092,
  chestHalfW: 0.144,
  shoulderX: 0.172,
  hipX: 0.087,
  hipDrop: 0.050,
  armUpper: 0.254,
  armLower: 0.226,
  handLen: 0.132,
  thighLen: 0.370,
  shinLen: 0.360,
  footFwd: 0.172,
  footBack: 0.044,
  footDrop: 0.046,
  headCenterY: 0.068 * 0.88 + 0.112,
  headRadius: 0.116
};

// Curated camera angles (yawDeg around +Y, pitchDeg elevation) for maximum silhouette clarity.
// yaw=0 faces +Z front; positive yaw orbits toward char-left (+X); negative yaw toward char-right (-X).
const POSE_VIEW_OVERRIDES = {
  // Daily
  stand: { yaw: -22, pitch: 5 },
  apose: { yaw: 0, pitch: 3 },
  tpose: { yaw: 0, pitch: 3 },
  hiprest: { yaw: -16, pitch: 5 },
  lookback: { yaw: -128, pitch: 7 },
  armsCrossed: { yaw: -22, pitch: 6 },
  wave: { yaw: -16, pitch: 4 },
  think: { yaw: -54, pitch: 6 },
  stretch: { yaw: -40, pitch: 5 },
  bow: { yaw: -74, pitch: 6 },
  handsBehind: { yaw: 112, pitch: 7 },
  pointForward: { yaw: -62, pitch: 6 },
  leanWall: { yaw: -64, pitch: 5 },
  salute: { yaw: -20, pitch: 5 },
  peacePose: { yaw: -18, pitch: 4 },
  handsInPocket: { yaw: -18, pitch: 5 },
  pray: { yaw: -68, pitch: 6 },
  cheerBoth: { yaw: 0, pitch: 4 },
  phoneHold: { yaw: -68, pitch: 6 },
  catwalk: { yaw: -28, pitch: 5 },
  carryHug: { yaw: -68, pitch: 6 },

  // Action (stronger profile angles expose stride, kick, punch, and arcs)
  walk: { yaw: -68, pitch: 5 },
  run: { yaw: -72, pitch: 6 },
  jump: { yaw: -52, pitch: 6, ground: "air" },
  punch: { yaw: -66, pitch: 7 },
  sword: { yaw: -42, pitch: 8 },
  kick: { yaw: -82, pitch: 5 },
  bowDraw: { yaw: -82, pitch: 5 },
  guard: { yaw: -56, pitch: 6 },
  landing: { yaw: -56, pitch: 10, ground: "line" },
  dashSlide: { yaw: -66, pitch: 8, ground: "line" },
  uppercut: { yaw: -44, pitch: 6 },
  backflipArc: { yaw: -78, pitch: 4, ground: "air" },
  spinKick: { yaw: -22, pitch: 5 },
  sneak: { yaw: -70, pitch: 6, ground: "line" },
  floatMagic: { yaw: -54, pitch: 8, ground: "air" },
  dualPistol: { yaw: -66, pitch: 6 },
  spearThrust: { yaw: -62, pitch: 6 },
  greatSword: { yaw: -24, pitch: 5 },
  balletArabesque: { yaw: -76, pitch: 5 },
  sprintStart: { yaw: -78, pitch: 6, ground: "line" },
  airFall: { yaw: -56, pitch: 10, ground: "air" },
  throwPitch: { yaw: -58, pitch: 6 },
  wallJump: { yaw: -64, pitch: 8, ground: "air" },

  // Floor (side/3-quarter view makes seated/kneeling/lying silhouettes unmistakable)
  sit: { yaw: -66, pitch: 8, ground: "line" },
  crouch: { yaw: -68, pitch: 8, ground: "line" },
  seiza: { yaw: -70, pitch: 8, ground: "line" },
  crossLeg: { yaw: -22, pitch: 12, ground: "line" },
  kneelOne: { yaw: -66, pitch: 7, ground: "line" },
  recline: { yaw: -68, pitch: 10, ground: "line" },
  hugKnees: { yaw: -72, pitch: 9, ground: "line" },
  sideSit: { yaw: -32, pitch: 12, ground: "line" },
  proneChin: { yaw: -72, pitch: 12, ground: "line" },
  legCrossSit: { yaw: -58, pitch: 9, ground: "line" },
  wSit: { yaw: -18, pitch: 12, ground: "line" },
  sitBackLean: { yaw: -74, pitch: 8, ground: "line" },
  deepSquat: { yaw: -66, pitch: 8, ground: "line" },
  lieBack: { yaw: -80, pitch: 16, ground: "line" },
  sideLie: { yaw: -12, pitch: 16, ground: "line" },
  allFours: { yaw: -78, pitch: 10, ground: "line" },

  // Illustration (curated dramatic angles for silhouette clarity)
  curlFloatLook: { yaw: 36, pitch: 18, ground: "air" },
  fetalCurl: { yaw: -52, pitch: 24, ground: "line" },
  zeroGDrift: { yaw: -58, pitch: 14, ground: "air" },
  fallReach: { yaw: -44, pitch: 18, ground: "air" },
  upsideHover: { yaw: -52, pitch: 10, ground: "air" },
  startledBack: { yaw: -46, pitch: 14, ground: "line" },
  shyTuck: { yaw: -22, pitch: 8 },
  kneelLookUp: { yaw: -52, pitch: 14, ground: "line" },
  sideTwistSit: { yaw: -48, pitch: 14, ground: "line" },
  proneLookBack: { yaw: 64, pitch: 16, ground: "line" },
  wallCurlSit: { yaw: -64, pitch: 10, ground: "line" },
  slumpLounge: { yaw: -68, pitch: 12, ground: "line" },
  highAngleSit: { yaw: -44, pitch: 22, ground: "line" },
  leanInClose: { yaw: -64, pitch: 8 },
  reachCamera: { yaw: -58, pitch: 6 },
  ledgeDangle: { yaw: -64, pitch: 8, ground: "air" },
  allFoursLook: { yaw: 68, pitch: 14, ground: "line" },
  sideArchLie: { yaw: 14, pitch: 20, ground: "line" },
  twirlSkirt: { yaw: -132, pitch: 8 },
  runLookBack: { yaw: -130, pitch: 8 },

  // Music / Instruments
  erhuPlay: { yaw: -36, pitch: 10, ground: "line" },
  pianoPlay: { yaw: -66, pitch: 12, ground: "line" },
  violinPlay: { yaw: 28, pitch: 6 },
  guzhengPlay: { yaw: -56, pitch: 14, ground: "line" },
  flutePlay: { yaw: -22, pitch: 6 },
  pipaPlay: { yaw: -32, pitch: 10, ground: "line" },
  guitarPlay: { yaw: 34, pitch: 10, ground: "line" },
  celloPlay: { yaw: -34, pitch: 10, ground: "line" },
  electricGuitar: { yaw: 32, pitch: 6 },
  singerMic: { yaw: -36, pitch: 6 },

  // Portrait (14)
  coatDrape: { yaw: -24, pitch: 5 },
  hairTuck: { yaw: 24, pitch: 5 },
  glassesPush: { yaw: -22, pitch: 5 },
  shushFinger: { yaw: 18, pitch: 5 },
  hatBrim: { yaw: -28, pitch: 5 },
  collarPull: { yaw: 24, pitch: 5 },
  fingerChin: { yaw: -22, pitch: 5 },
  handHeart: { yaw: -12, pitch: 4 },
  skirtHold: { yaw: -22, pitch: 5 },
  armBehindHead: { yaw: 22, pitch: 5 },
  crossedAnkle: { yaw: -20, pitch: 5 },
  capeSweep: { yaw: -32, pitch: 6 },
  prayerChest: { yaw: 22, pitch: 6 },
  umbrellaHold: { yaw: -32, pitch: 5 },

  // Dance (10)
  balletPasse: { yaw: -24, pitch: 5 },
  balletPlie: { yaw: -16, pitch: 6 },
  classicalFan: { yaw: -30, pitch: 5 },
  ribbonTwirl: { yaw: -54, pitch: 6 },
  idolWink: { yaw: -18, pitch: 5 },
  hiphopFreeze: { yaw: -26, pitch: 6, ground: "line" },
  tangoDip: { yaw: -58, pitch: 5 },
  modernReach: { yaw: -42, pitch: 8, ground: "line" },
  stageBow: { yaw: -44, pitch: 6 },
  spinLeap: { yaw: -74, pitch: 4, ground: "air" },

  // Illust (+16)
  windowLean: { yaw: -48, pitch: 8 },
  deskSleep: { yaw: -58, pitch: 12, ground: "line" },
  railingBack: { yaw: -54, pitch: 6 },
  tiptoePeek: { yaw: -58, pitch: 6 },
  coverFace: { yaw: -20, pitch: 6 },
  handReachBack: { yaw: -136, pitch: 6 },
  skyGaze: { yaw: -46, pitch: 5 },
  angelSpread: { yaw: 16, pitch: 6, ground: "air" },
  floatingSit: { yaw: -30, pitch: 10, ground: "air" },
  mirrorTouch: { yaw: -58, pitch: 6 },
  hairBlow: { yaw: -38, pitch: 5 },
  crouchPeek: { yaw: -28, pitch: 12, ground: "line" },
  dramaticKneel: { yaw: -54, pitch: 10, ground: "line" },
  reclineThrone: { yaw: -32, pitch: 8, ground: "line" },
  broomRide: { yaw: -56, pitch: 8, ground: "air" },
  waterFloat: { yaw: 18, pitch: 26, ground: "air" },

  // Action (+10)
  iaidoDraw: { yaw: -40, pitch: 6 },
  overheadSmash: { yaw: -44, pitch: 6 },
  dualBlades: { yaw: -36, pitch: 6 },
  roundhouseKick: { yaw: -24, pitch: 5 },
  flyingKick: { yaw: -56, pitch: 6, ground: "air" },
  sniperKneel: { yaw: -54, pitch: 8, ground: "line" },
  magicCastTwo: { yaw: -44, pitch: 6 },
  shieldBash: { yaw: -42, pitch: 6 },
  parkourVault: { yaw: -52, pitch: 8, ground: "air" },
  dodgeRoll: { yaw: -66, pitch: 6 },

  // Floor (+10)
  sitChairSide: { yaw: -34, pitch: 10, ground: "line" },
  sitReadBook: { yaw: -56, pitch: 10, ground: "line" },
  sitTieShoe: { yaw: -64, pitch: 10, ground: "line" },
  floorStretch: { yaw: -74, pitch: 10, ground: "line" },
  proneRead: { yaw: -64, pitch: 14, ground: "line" },
  sofaLounge: { yaw: 36, pitch: 12, ground: "line" },
  kneelSitSide: { yaw: -32, pitch: 12, ground: "line" },
  sitHugOneKnee: { yaw: -56, pitch: 10, ground: "line" },
  fallenBack: { yaw: -44, pitch: 14, ground: "line" },
  napCurl: { yaw: 24, pitch: 22, ground: "line" },

  // Curated rkgk & Relaxed Full-Body (+18)
  napeScratch: { yaw: 26, pitch: 5 },
  oneEyePeek: { yaw: -22, pitch: 5 },
  blockCamera: { yaw: -58, pitch: 6 },
  chinOnShoulder: { yaw: -28, pitch: 5 },
  selfiePose: { yaw: -32, pitch: 8 },
  galPeace: { yaw: -28, pitch: 6 },
  headHoldStress: { yaw: -24, pitch: 6 },
  foreheadSigh: { yaw: 24, pitch: 5 },
  rubEyeSleepy: { yaw: -22, pitch: 5 },
  fingerGunCam: { yaw: -54, pitch: 6 },
  beckonCome: { yaw: -46, pitch: 5 },
  tableElbowChin: { yaw: -44, pitch: 10, ground: "line" },
  pronePhone: { yaw: -64, pitch: 14, ground: "line" },
  slouchWalk: { yaw: -62, pitch: 5 },
  cornerHuddle: { yaw: -48, pitch: 12, ground: "line" },
  overShoulderGlance: { yaw: -18, pitch: 5 },
  sitChinPalm: { yaw: 34, pitch: 10, ground: "line" },
  lookDownContempt: { yaw: -22, pitch: 4 }
};

const ICON_TEMPLATE_CACHE = new Map();
let nextMaskSeq = 1;

// ---- Minimal affine transform helpers matching Three.js Euler XYZ ----

function makeIdentity() {
  return {
    m00: 1, m01: 0, m02: 0,
    m10: 0, m11: 1, m12: 0,
    m20: 0, m21: 0, m22: 1,
    tx: 0, ty: 0, tz: 0
  };
}

// Local XYZ Euler matrix: R = Rx(rx) * Ry(ry) * Rz(rz) (exact match to Three.js rotation.order = "XYZ")
function mulLocalTransform(parent, ox, oy, oz, jointVals) {
  const rx = ((jointVals && jointVals.rx) || 0) * DEG2RAD;
  const ry = ((jointVals && jointVals.ry) || 0) * DEG2RAD;
  const rz = ((jointVals && jointVals.rz) || 0) * DEG2RAD;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const a00 = cy * cz;
  const a01 = -cy * sz;
  const a02 = sy;
  const a10 = sx * sy * cz + cx * sz;
  const a11 = -sx * sy * sz + cx * cz;
  const a12 = -sx * cy;
  const a20 = -cx * sy * cz + sx * sz;
  const a21 = cx * sy * sz + sx * cz;
  const a22 = cx * cy;

  return {
    m00: parent.m00 * a00 + parent.m01 * a10 + parent.m02 * a20,
    m01: parent.m00 * a01 + parent.m01 * a11 + parent.m02 * a21,
    m02: parent.m00 * a02 + parent.m01 * a12 + parent.m02 * a22,
    m10: parent.m10 * a00 + parent.m11 * a10 + parent.m12 * a20,
    m11: parent.m10 * a01 + parent.m11 * a11 + parent.m12 * a21,
    m12: parent.m10 * a02 + parent.m11 * a12 + parent.m12 * a22,
    m20: parent.m20 * a00 + parent.m21 * a10 + parent.m22 * a20,
    m21: parent.m20 * a01 + parent.m21 * a11 + parent.m22 * a21,
    m22: parent.m20 * a02 + parent.m21 * a12 + parent.m22 * a22,
    tx: parent.m00 * ox + parent.m01 * oy + parent.m02 * oz + parent.tx,
    ty: parent.m10 * ox + parent.m11 * oy + parent.m12 * oz + parent.ty,
    tz: parent.m20 * ox + parent.m21 * oy + parent.m22 * oz + parent.tz
  };
}

function xf(t, x, y, z) {
  return [
    t.m00 * x + t.m01 * y + t.m02 * z + t.tx,
    t.m10 * x + t.m11 * y + t.m12 * z + t.ty,
    t.m20 * x + t.m21 * y + t.m22 * z + t.tz
  ];
}

function computeShrugOffset(sideSign, shrugVal) {
  const s = Number(shrugVal) || 0;
  if (s >= 0) {
    const t = s / 35;
    return [-sideSign * 0.012 * t, 0.036 * t, 0.014 * t];
  }
  const t = -s / 20;
  return [sideSign * 0.004 * t, -0.016 * t, -0.004 * t];
}

function solvePoseSkeleton(pose) {
  const p = pose || {};
  const pelvis = mulLocalTransform(makeIdentity(), 0, 0, 0, p.pelvis);
  const spine = mulLocalTransform(pelvis, 0, SK.pH * 0.34, 0, p.spine);
  const chest = mulLocalTransform(spine, 0, SK.waistH * 0.94, 0, p.chest);
  const head = mulLocalTransform(chest, 0, SK.chestH * 1.02, -0.002, p.head);

  const lsOff = computeShrugOffset(1, p.lShoulder && p.lShoulder.shrug);
  const lShoulder = mulLocalTransform(
    chest,
    SK.shoulderX + lsOff[0],
    SK.chestH * 0.82 + lsOff[1],
    -0.002 + lsOff[2],
    p.lShoulder
  );
  const lElbow = mulLocalTransform(lShoulder, 0, -SK.armUpper, 0, p.lElbow);
  const lHand = mulLocalTransform(lElbow, 0, -SK.armLower, 0, p.lHand);

  const rsOff = computeShrugOffset(-1, p.rShoulder && p.rShoulder.shrug);
  const rShoulder = mulLocalTransform(
    chest,
    -SK.shoulderX + rsOff[0],
    SK.chestH * 0.82 + rsOff[1],
    -0.002 + rsOff[2],
    p.rShoulder
  );
  const rElbow = mulLocalTransform(rShoulder, 0, -SK.armUpper, 0, p.rElbow);
  const rHand = mulLocalTransform(rElbow, 0, -SK.armLower, 0, p.rHand);

  const lHip = mulLocalTransform(pelvis, SK.hipX, -SK.hipDrop, 0, p.lHip);
  const lKnee = mulLocalTransform(lHip, 0, -SK.thighLen, 0, p.lKnee);
  const lFoot = mulLocalTransform(lKnee, 0, -SK.shinLen, 0, p.lFoot);

  const rHip = mulLocalTransform(pelvis, -SK.hipX, -SK.hipDrop, 0, p.rHip);
  const rKnee = mulLocalTransform(rHip, 0, -SK.thighLen, 0, p.rKnee);
  const rFoot = mulLocalTransform(rKnee, 0, -SK.shinLen, 0, p.rFoot);

  return {
    pelvisCtr: xf(pelvis, 0, 0, 0),
    pelvisL: xf(pelvis, SK.pelvisHalfW, -0.015, 0),
    pelvisR: xf(pelvis, -SK.pelvisHalfW, -0.015, 0),
    waistL: xf(spine, SK.waistHalfW, SK.waistH * 0.48, 0),
    waistR: xf(spine, -SK.waistHalfW, SK.waistH * 0.48, 0),
    chestL: xf(chest, SK.chestHalfW, SK.chestH * 0.82, 0),
    chestR: xf(chest, -SK.chestHalfW, SK.chestH * 0.82, 0),
    chestCtr: xf(chest, 0, SK.chestH * 0.56, 0),
    neckBase: xf(chest, 0, SK.chestH * 0.96, -0.002),
    headCtr: xf(head, 0, SK.headCenterY, 0.010),
    headFront: xf(head, 0, SK.headCenterY - 0.012, 0.095),
    lSh: xf(lShoulder, 0, 0, 0),
    lEl: xf(lElbow, 0, 0, 0),
    lHa: xf(lHand, 0, 0, 0),
    lTip: xf(lHand, 0, -SK.handLen, 0),
    rSh: xf(rShoulder, 0, 0, 0),
    rEl: xf(rElbow, 0, 0, 0),
    rHa: xf(rHand, 0, 0, 0),
    rTip: xf(rHand, 0, -SK.handLen, 0),
    lHi: xf(lHip, 0, 0, 0),
    lKn: xf(lKnee, 0, 0, 0),
    lFo: xf(lFoot, 0, 0, 0),
    lHeel: xf(lFoot, 0, -SK.footDrop, -SK.footBack),
    lToe: xf(lFoot, 0, -SK.footDrop, SK.footFwd),
    rHi: xf(rHip, 0, 0, 0),
    rKn: xf(rKnee, 0, 0, 0),
    rFo: xf(rFoot, 0, 0, 0),
    rHeel: xf(rFoot, 0, -SK.footDrop, -SK.footBack),
    rToe: xf(rFoot, 0, -SK.footDrop, SK.footFwd)
  };
}

function makeProjector(yawDeg, pitchDeg) {
  const yaw = yawDeg * DEG2RAD;
  const pitch = pitchDeg * DEG2RAD;
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);

  const fx = sy * cp, fy = sp, fz = cy * cp;
  const rx = cy, ry = 0, rz = -sy;
  const ux = -sy * sp, uy = cp, uz = -cy * sp;

  return (pt) => ({
    x: pt[0] * rx + pt[1] * ry + pt[2] * rz,
    y: -(pt[0] * ux + pt[1] * uy + pt[2] * uz),
    z: pt[0] * fx + pt[1] * fy + pt[2] * fz
  });
}

function pickBestViewForUnknownPose(pose) {
  const sk = solvePoseSkeleton(pose);
  const candidates = [-26, -66, 26, 66];
  let bestYaw = -28;
  let bestScore = -1;
  const pts = [sk.lEl, sk.lTip, sk.rEl, sk.rTip, sk.lKn, sk.lFo, sk.rKn, sk.rFo, sk.headCtr, sk.pelvisCtr];

  for (const yaw of candidates) {
    const proj = makeProjector(yaw, 6);
    const pp = pts.map(proj);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const q of pp) {
      if (q.x < minX) minX = q.x;
      if (q.x > maxX) maxX = q.x;
      if (q.y < minY) minY = q.y;
      if (q.y > maxY) maxY = q.y;
    }
    const spreadX = maxX - minX;
    const spreadY = maxY - minY;
    const lTip = pp[1], rTip = pp[3], lKn = pp[4], rKn = pp[6], lFo = pp[5], rFo = pp[7];
    const sep = Math.hypot(lTip.x - rTip.x, lTip.y - rTip.y) * 0.35
      + Math.hypot(lKn.x - rKn.x, lKn.y - rKn.y) * 0.45
      + Math.hypot(lFo.x - rFo.x, lFo.y - rFo.y) * 0.4;
    const score = spreadX * 0.7 + spreadY * 0.25 + sep;
    if (score > bestScore) {
      bestScore = score;
      bestYaw = yaw;
    }
  }
  return { yaw: bestYaw, pitch: 6, ground: null };
}

function fmt(n) {
  return (Math.round(n * 100) / 100).toString();
}

function avgZ(...pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += pts[i].z;
  return s / pts.length;
}

function buildPoseIconTemplate(pose, poseId) {
  const sk = solvePoseSkeleton(pose);
  const view = (poseId && POSE_VIEW_OVERRIDES[poseId]) || pickBestViewForUnknownPose(pose);
  const proj = makeProjector(view.yaw, view.pitch);

  const p = {};
  for (const key of Object.keys(sk)) {
    p[key] = proj(sk[key]);
  }

  const boundKeys = [
    "headCtr", "neckBase", "chestL", "chestR", "pelvisL", "pelvisR",
    "lSh", "lEl", "lHa", "lTip", "rSh", "rEl", "rHa", "rTip",
    "lHi", "lKn", "lFo", "lHeel", "lToe", "rHi", "rKn", "rFo", "rHeel", "rToe"
  ];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const k of boundKeys) {
    const q = p[k];
    if (q.x < minX) minX = q.x;
    if (q.x > maxX) maxX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.y > maxY) maxY = q.y;
  }
  const headR = SK.headRadius;
  if (p.headCtr.x - headR < minX) minX = p.headCtr.x - headR;
  if (p.headCtr.x + headR > maxX) maxX = p.headCtr.x + headR;
  if (p.headCtr.y - headR < minY) minY = p.headCtr.y - headR;
  if (p.headCtr.y + headR > maxY) maxY = p.headCtr.y + headR;

  const padWorld = 0.085;
  minX -= padWorld;
  maxX += padWorld;
  minY -= padWorld;
  maxY += padWorld;

  const w = Math.max(0.45, maxX - minX);
  const h = Math.max(0.45, maxY - minY);
  const groundMode = view.ground || null;

  const size = 36;
  const padPx = 2.4;
  const bottomReserve = groundMode === "air" ? 4.4 : (groundMode === "line" ? 3.2 : 0);
  const availW = size - padPx * 2;
  const availH = size - padPx * 2 - bottomReserve;
  const scale = Math.min(availW / w, availH / h);

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const ox = size * 0.5;
  const oy = padPx + availH * 0.5;

  const map = (pt) => ({
    x: ox + (pt.x - cx) * scale,
    y: oy + (pt.y - cy) * scale,
    z: pt.z
  });

  const m = {};
  for (const key of Object.keys(p)) {
    m[key] = map(p[key]);
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const swThigh = clamp(0.122 * scale, 2.5, 3.8);
  const swShin = clamp(0.098 * scale, 2.1, 3.1);
  const swFoot = clamp(0.082 * scale, 1.85, 2.7);
  const swUArm = clamp(0.092 * scale, 2.0, 2.9);
  const swFArm = clamp(0.080 * scale, 1.8, 2.55);
  const swNeck = clamp(0.082 * scale, 1.75, 2.55);
  const swTorsoEdge = clamp(0.098 * scale, 2.9, 4.0);
  const headRPx = clamp(SK.headRadius * scale, 2.7, 4.25);
  const cutGap = 1.15;

  const torsoZ = avgZ(p.chestCtr, p.pelvisCtr);
  const dimThresh = 0.035;
  const farOp = "0.42";

  const lArmZ = avgZ(p.lSh, p.lEl, p.lHa);
  const rArmZ = avgZ(p.rSh, p.rEl, p.rHa);
  const lLegZ = avgZ(p.lHi, p.lKn, p.lFo);
  const rLegZ = avgZ(p.rHi, p.rKn, p.rFo);

  const armIsFar = (side) => {
    const z = side === "l" ? lArmZ : rArmZ;
    const otherZ = side === "l" ? rArmZ : lArmZ;
    return z < torsoZ - dimThresh || (otherZ - z > 0.14);
  };
  const legIsFar = (side) => {
    const z = side === "l" ? lLegZ : rLegZ;
    const otherZ = side === "l" ? rLegZ : lLegZ;
    return z < torsoZ - dimThresh || (otherZ - z > 0.14);
  };

  const drawSeg = (a, b, sw, color, op) =>
    `<line x1="${fmt(a.x)}" y1="${fmt(a.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}" stroke="${color}" stroke-width="${fmt(sw)}" stroke-linecap="round"${op ? ` opacity="${op}"` : ""}/>`;

  const drawPoly = (a, b, c, sw, color, op) =>
    `<polyline points="${fmt(a.x)},${fmt(a.y)} ${fmt(b.x)},${fmt(b.y)} ${fmt(c.x)},${fmt(c.y)}" fill="none" stroke="${color}" stroke-width="${fmt(sw)}" stroke-linecap="round" stroke-linejoin="round"${op ? ` opacity="${op}"` : ""}/>`;

  // Collect delicate alpha-mask cutouts ONLY for foreground forearms/hands genuinely in front of AND overlapping chest/head in 2D.
  // Checking 2D AABB overlap eliminates ~80% of unused <defs><mask> compositor layers across the pose grid.
  const torsoCutShapes = [];
  const headCutShapes = [];

  const torsoMinX = Math.min(m.chestL.x, m.chestR.x, m.pelvisL.x, m.pelvisR.x) - swTorsoEdge * 0.6;
  const torsoMaxX = Math.max(m.chestL.x, m.chestR.x, m.pelvisL.x, m.pelvisR.x) + swTorsoEdge * 0.6;
  const torsoMinY = Math.min(m.chestL.y, m.chestR.y, m.pelvisL.y, m.pelvisR.y, m.neckBase.y, m.headCtr.y) - swTorsoEdge * 0.6;
  const torsoMaxY = Math.max(m.chestL.y, m.chestR.y, m.pelvisL.y, m.pelvisR.y) + swTorsoEdge * 0.6;

  const headShiftX = (m.headFront.x - m.headCtr.x) * 0.18;
  const headShiftY = (m.headFront.y - m.headCtr.y) * 0.18;
  const headCx = m.headCtr.x + headShiftX;
  const headCy = m.headCtr.y + headShiftY;
  const headRx = headRPx * 0.94;
  const headRy = headRPx * 1.04;

  const boxOverlap = (ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) =>
    ax0 <= bx1 && ax1 >= bx0 && ay0 <= by1 && ay1 >= by0;

  const cutPad = (swFArm + cutGap) * 0.55;
  for (const s of ["l", "r"]) {
    if (armIsFar(s)) continue;
    const el = m[s + "El"], ha = m[s + "Ha"], tip = m[s + "Tip"];
    const fZ = avgZ(p[s + "El"], p[s + "Ha"], p[s + "Tip"]) + 0.005;
    const fMinX = Math.min(el.x, ha.x, tip.x) - cutPad;
    const fMaxX = Math.max(el.x, ha.x, tip.x) + cutPad;
    const fMinY = Math.min(el.y, ha.y, tip.y) - cutPad;
    const fMaxY = Math.max(el.y, ha.y, tip.y) + cutPad;
    if (fZ > torsoZ + 0.055 && boxOverlap(fMinX, fMinY, fMaxX, fMaxY, torsoMinX, torsoMinY, torsoMaxX, torsoMaxY)) {
      torsoCutShapes.push(drawPoly(el, ha, tip, swFArm + cutGap, "#000", null));
    }
    if (fZ > p.headCtr.z + 0.04 && boxOverlap(fMinX, fMinY, fMaxX, fMaxY, headCx - headRx, headCy - headRy, headCx + headRx, headCy + headRy)) {
      headCutShapes.push(drawPoly(el, ha, tip, swFArm + cutGap, "#000", null));
    }
  }

  let defsInner = "";
  let torsoMaskAttr = "";
  let headMaskAttr = "";
  if (torsoCutShapes.length > 0) {
    defsInner += `<mask id="__MT__"><rect x="0" y="0" width="${size}" height="${size}" fill="#fff"/>${torsoCutShapes.join("")}</mask>`;
    torsoMaskAttr = ` mask="url(#__MT__)"`;
  }
  if (headCutShapes.length > 0) {
    defsInner += `<mask id="__MH__"><rect x="0" y="0" width="${size}" height="${size}" fill="#fff"/>${headCutShapes.join("")}</mask>`;
    headMaskAttr = ` mask="url(#__MH__)"`;
  }

  const items = [];

  // Torso anatomical quad (minimum thickness preserved cleanly in profile view)
  const torsoPts = `${fmt(m.chestL.x)},${fmt(m.chestL.y)} ${fmt(m.chestR.x)},${fmt(m.chestR.y)} ${fmt(m.pelvisR.x)},${fmt(m.pelvisR.y)} ${fmt(m.pelvisL.x)},${fmt(m.pelvisL.y)}`;
  items.push({
    z: torsoZ,
    svg:
      `<g${torsoMaskAttr}>` +
      `<polygon points="${torsoPts}" fill="currentColor" stroke="currentColor" stroke-width="${fmt(swTorsoEdge)}" stroke-linejoin="round"/>` +
      drawSeg(m.neckBase, m.headCtr, swNeck, "currentColor", null) +
      `</g>`
  });

  // Head ellipse with slight forward offset to convey facing direction
  items.push({
    z: p.headCtr.z + 0.015,
    svg: `<ellipse cx="${fmt(headCx)}" cy="${fmt(headCy)}" rx="${fmt(headRx)}" ry="${fmt(headRy)}" fill="currentColor"${headMaskAttr}/>`
  });

  // Left & Right Arms (upper arm and forearm+hand sorted independently for crossed-arm fidelity)
  for (const s of ["l", "r"]) {
    const sh = m[s + "Sh"], el = m[s + "El"], ha = m[s + "Ha"], tip = m[s + "Tip"];
    const pSh = p[s + "Sh"], pEl = p[s + "El"], pHa = p[s + "Ha"], pTip = p[s + "Tip"];
    const op = armIsFar(s) ? farOp : null;
    items.push({
      z: avgZ(pSh, pEl),
      svg: drawSeg(sh, el, swUArm, "currentColor", op)
    });
    items.push({
      z: avgZ(pEl, pHa, pTip) + 0.005,
      svg: drawPoly(el, ha, tip, swFArm, "currentColor", op)
    });
  }

  // Left & Right Legs (thigh and shin+foot sorted independently)
  for (const s of ["l", "r"]) {
    const hi = m[s + "Hi"], kn = m[s + "Kn"], fo = m[s + "Fo"], heel = m[s + "Heel"], toe = m[s + "Toe"];
    const pHi = p[s + "Hi"], pKn = p[s + "Kn"], pFo = p[s + "Fo"], pToe = p[s + "Toe"];
    const op = legIsFar(s) ? farOp : null;
    items.push({
      z: avgZ(pHi, pKn),
      svg: drawSeg(hi, kn, swThigh, "currentColor", op)
    });
    items.push({
      z: avgZ(pKn, pFo),
      svg: drawSeg(kn, fo, swShin, "currentColor", op)
    });
    items.push({
      z: avgZ(pFo, pToe) + 0.004,
      svg: drawSeg(heel, toe, swFoot, "currentColor", op)
    });
  }

  items.sort((a, b) => a.z - b.z);

  let groundSvg = "";
  if (groundMode === "air") {
    const gy = size - 2.6;
    groundSvg = `<ellipse cx="${fmt(size * 0.5)}" cy="${fmt(gy)}" rx="8.2" ry="1.4" fill="currentColor" opacity="0.22"/>`;
  } else if (groundMode === "line") {
    const gy = Math.min(size - 1.5, oy + (maxY - cy) * scale + 0.45);
    groundSvg = `<line x1="5.5" y1="${fmt(gy)}" x2="30.5" y2="${fmt(gy)}" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" opacity="0.24"/>`;
  }

  const defsSvg = defsInner ? `<defs>${defsInner}</defs>` : "";
  return {
    template:
      `<svg class="pose-ic" viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">` +
      defsSvg +
      groundSvg +
      items.map((it) => it.svg).join("") +
      `</svg>`,
    hasMask: defsInner.length > 0
  };
}

/**
 * Generate a clean, depth-sorted, theme-adaptive SVG pose icon string (viewBox 0 0 36 36).
 * Uses `currentColor` and alpha masks so dark/light/hover/active states adapt automatically.
 */
export function buildPoseIconSvg(pose, poseId = null) {
  let entry = poseId ? ICON_TEMPLATE_CACHE.get(poseId) : null;
  if (!entry) {
    entry = buildPoseIconTemplate(pose, poseId);
    if (poseId) {
      ICON_TEMPLATE_CACHE.set(poseId, entry);
    }
  }
  if (!entry.hasMask) return entry.template;
  const seq = nextMaskSeq++;
  return entry.template
    .replace(/__MT__/g, `pimt${seq}`)
    .replace(/__MH__/g, `pimh${seq}`);
}
