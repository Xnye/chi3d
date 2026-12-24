// chi3d (xnye.chi3d) - Offline external 3D model importer
// Supports .glb / .gltf / .vrm (0.x & 1.0) / .obj / MMD .pmx / unencrypted YSM & Bedrock .geo.json / .zip packs.
// Normalizes imported geometry onto ground y = 0 and extracts humanoid bones (preferring VRM metadata).

import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { OBJLoader } from "./vendor/OBJLoader.js";
import { base64ToArrayBuffer } from "./utils.js";
import {
  parsePmxBuffer,
  parseBedrockGeoJson,
  parseZipModelBuffer
} from "./extra-loaders.js";

export { base64ToArrayBuffer };

const BONE_MATCHERS = [
  { id: "hips", label: "骨盆 / 重心", re: /^(hips?|pelvis|mixamorig:?hips|j_bip_c_hips|センター|グルーブ|下半身|center|groove|lower_?body|waist|allbody|root)$/i },
  { id: "spine", label: "腰腹", re: /^(spine|mixamorig:?spine|j_bip_c_spine|上半身|upper_?body|body|torso)$/i },
  { id: "chest", label: "胸腔", re: /^(chest|upper_?chest|spine1|spine2|mixamorig:?spine2|j_bip_c_chest|j_bip_c_upperchest|上半身2|upper_?body2)$/i },
  { id: "neck", label: "颈部", re: /^(neck|mixamorig:?neck|j_bip_c_neck|首)$/i },
  { id: "head", label: "头部", re: /^(head|mixamorig:?head|j_bip_c_head|頭|头)$/i },
  { id: "lShoulder", label: "左上臂", re: /^(left_?upper_?arm|upper_?arm_?l|l_?upperarm|mixamorig:?leftarm|j_bip_l_upperarm|左腕|arm_?l|left_?arm|leftarm)$/i },
  { id: "lElbow", label: "左前臂", re: /^(left_?lower_?arm|lower_?arm_?l|forearm_?l|l_?forearm|mixamorig:?leftforearm|j_bip_l_lowerarm|左ひじ|elbow_?l|left_?forearm|leftforearm)$/i },
  { id: "lHand", label: "左手", re: /^(left_?hand|hand_?l|l_?hand|mixamorig:?lefthand|j_bip_l_hand|左手首|wrist_?l|lefthand)$/i },
  { id: "rShoulder", label: "右上臂", re: /^(right_?upper_?arm|upper_?arm_?r|r_?upperarm|mixamorig:?rightarm|j_bip_r_upperarm|右腕|arm_?r|right_?arm|rightarm)$/i },
  { id: "rElbow", label: "右前臂", re: /^(right_?lower_?arm|lower_?arm_?r|forearm_?r|r_?forearm|mixamorig:?rightforearm|j_bip_r_lowerarm|右ひじ|elbow_?r|right_?forearm|rightforearm)$/i },
  { id: "rHand", label: "右手", re: /^(right_?hand|hand_?r|r_?hand|mixamorig:?righthand|j_bip_r_hand|右手首|wrist_?r|righthand)$/i },
  { id: "lHip", label: "左大腿", re: /^(left_?upper_?leg|upper_?leg_?l|thigh_?l|l_?thigh|mixamorig:?leftupleg|j_bip_l_upperleg|左足|leg_?l|left_?leg|leftleg)$/i },
  { id: "lKnee", label: "左小腿", re: /^(left_?lower_?leg|lower_?leg_?l|calf_?l|shin_?l|l_?calf|mixamorig:?leftleg|j_bip_l_lowerleg|左ひざ|knee_?l|left_?shin|leftshin)$/i },
  { id: "lFoot", label: "左脚", re: /^(left_?foot|foot_?l|l_?foot|mixamorig:?leftfoot|j_bip_l_foot|左足首|ankle_?l|leftfoot)$/i },
  { id: "rHip", label: "右大腿", re: /^(right_?upper_?leg|upper_?leg_?r|thigh_?r|r_?thigh|mixamorig:?rightupleg|j_bip_r_upperleg|右足|leg_?r|right_?leg|rightleg)$/i },
  { id: "rKnee", label: "右小腿", re: /^(right_?lower_?leg|lower_?leg_?r|calf_?r|shin_?r|r_?calf|mixamorig:?rightleg|j_bip_r_lowerleg|右ひざ|knee_?r|right_?shin|rightshin)$/i },
  { id: "rFoot", label: "右脚", re: /^(right_?foot|foot_?r|r_?foot|mixamorig:?rightfoot|j_bip_r_foot|右足首|ankle_?r|rightfoot)$/i }
];

const BONE_MATCHER_BY_ID = Object.fromEntries(BONE_MATCHERS.map((m) => [m.id, m]));

// Map official VRM 0.x & VRM 1.0 humanoid bone keys directly to chi3d joint IDs
const VRM_HUMANOID_TO_ID = {
  hips: "hips",
  spine: "spine",
  chest: "chest",
  upperChest: "chest",
  neck: "neck",
  head: "head",
  leftUpperArm: "lShoulder",
  leftLowerArm: "lElbow",
  leftHand: "lHand",
  rightUpperArm: "rShoulder",
  rightLowerArm: "rElbow",
  rightHand: "rHand",
  leftUpperLeg: "lHip",
  leftLowerLeg: "lKnee",
  leftFoot: "lFoot",
  rightUpperLeg: "rHip",
  rightLowerLeg: "rKnee",
  rightFoot: "rFoot"
};

function classifyBone(boneName, altName = "") {
  const candidates = [String(boneName || "").trim(), String(altName || "").trim()].filter(Boolean);
  if (candidates.length === 0) return null;
  for (const clean of candidates) {
    for (const m of BONE_MATCHERS) {
      if (m.re.test(clean)) return m;
    }
  }
  const clean = candidates[0];
  const low = clean.toLowerCase();
  if (low.includes("finger") || low.includes("thumb") || low.includes("index") || low.includes("middle") || low.includes("ring") || low.includes("pinky") || low.includes("toe") || low.includes("eye") || low.includes("hair") || low.includes("skirt") || clean.includes("指") || clean.includes("目") || clean.includes("髪") || clean.includes("スカート") || clean.includes("先") || clean.includes("ＩＫ") || low.includes("ik")) {
    return null;
  }
  if (low.includes("hip") || low.includes("pelvis") || low.includes("waist")) return BONE_MATCHERS[0];
  if (low.includes("upperchest") || low.includes("chest")) return BONE_MATCHERS[2];
  if (low.includes("spine") || low === "body") return BONE_MATCHERS[1];
  if (low.includes("neck")) return BONE_MATCHERS[3];
  if (low.includes("head")) return BONE_MATCHERS[4];
  const isLeft = /(^|[._\-\s])(l|left)([._\-\s]|$)/i.test(clean) || low.includes("left") || clean.startsWith("左");
  const isRight = /(^|[._\-\s])(r|right)([._\-\s]|$)/i.test(clean) || low.includes("right") || clean.startsWith("右");
  if (isLeft && (low.includes("upperarm") || low.includes("shoulder") || low.includes("arm"))) return BONE_MATCHERS[5];
  if (isLeft && (low.includes("lowerarm") || low.includes("forearm") || low.includes("elbow"))) return BONE_MATCHERS[6];
  if (isLeft && (low.includes("hand") || low.includes("wrist"))) return BONE_MATCHERS[7];
  if (isRight && (low.includes("upperarm") || low.includes("shoulder") || low.includes("arm"))) return BONE_MATCHERS[8];
  if (isRight && (low.includes("lowerarm") || low.includes("forearm") || low.includes("elbow"))) return BONE_MATCHERS[9];
  if (isRight && (low.includes("hand") || low.includes("wrist"))) return BONE_MATCHERS[10];
  if (isLeft && (low.includes("upleg") || low.includes("upperleg") || low.includes("thigh") || low.includes("leg"))) return BONE_MATCHERS[11];
  if (isLeft && (low.includes("lowerleg") || low.includes("calf") || low.includes("shin") || low.includes("knee"))) return BONE_MATCHERS[12];
  if (isLeft && (low.includes("foot") || low.includes("ankle"))) return BONE_MATCHERS[13];
  if (isRight && (low.includes("upleg") || low.includes("upperleg") || low.includes("thigh") || low.includes("leg"))) return BONE_MATCHERS[14];
  if (isRight && (low.includes("lowerleg") || low.includes("calf") || low.includes("shin") || low.includes("knee"))) return BONE_MATCHERS[15];
  if (isRight && (low.includes("foot") || low.includes("ankle"))) return BONE_MATCHERS[16];
  return null;
}

async function extractVrmHumanoidBones(gltf) {
  const parser = gltf && gltf.parser;
  const exts = parser && parser.json && parser.json.extensions;
  if (!exts) return { isVrm0: false, isVrm1: false, vrmBones: null };

  const vrm0 = exts.VRM && exts.VRM.humanoid && Array.isArray(exts.VRM.humanoid.humanBones)
    ? exts.VRM.humanoid.humanBones
    : null;
  const vrm1 = exts.VRMC_vrm && exts.VRMC_vrm.humanoid && exts.VRMC_vrm.humanoid.humanBones
    ? exts.VRMC_vrm.humanoid.humanBones
    : null;

  const isVrm0 = Boolean(exts.VRM);
  const isVrm1 = Boolean(exts.VRMC_vrm);
  const vrmBones = new Map();

  if (vrm1 && typeof parser.getDependency === "function") {
    for (const [vrmKey, entry] of Object.entries(vrm1)) {
      const targetId = VRM_HUMANOID_TO_ID[vrmKey];
      if (!targetId || !entry || typeof entry.node !== "number") continue;
      // Prefer "chest" over "upperChest" only if not yet mapped (or prefer upperChest if chest absent)
      if (vrmBones.has(targetId) && vrmKey === "upperChest") continue;
      try {
        const node = await parser.getDependency("node", entry.node);
        if (node) vrmBones.set(targetId, node);
      } catch (_) {}
    }
  } else if (vrm0 && typeof parser.getDependency === "function") {
    for (const entry of vrm0) {
      if (!entry || typeof entry.bone !== "string" || typeof entry.node !== "number") continue;
      const targetId = VRM_HUMANOID_TO_ID[entry.bone];
      if (!targetId) continue;
      if (vrmBones.has(targetId) && entry.bone === "upperChest") continue;
      try {
        const node = await parser.getDependency("node", entry.node);
        if (node) vrmBones.set(targetId, node);
      } catch (_) {}
    }
  }

  return { isVrm0, isVrm1, vrmBones: vrmBones.size > 0 ? vrmBones : null };
}

async function parseCoreFormat(fileName, arrayBuffer) {
  const lower = String(fileName || "").toLowerCase();
  if (lower.endsWith(".ysm")) {
    throw new Error("加密 .ysm 为版权保护格式，不支持直接解密；请导入未加密 YSM 模型包 .zip（含 ysm.json / models/main.json）或 .geo.json");
  }
  if (lower.endsWith(".obj")) {
    const text = new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer));
    const loader = new OBJLoader();
    return { scene: loader.parse(text), format: "OBJ" };
  }
  if (lower.endsWith(".glb") || lower.endsWith(".vrm") || lower.endsWith(".gltf")) {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(arrayBuffer, "");
    let scene = gltf.scene || (gltf.scenes && gltf.scenes[0]) || null;
    const { isVrm0, isVrm1, vrmBones } = await extractVrmHumanoidBones(gltf);
    // VRM 0.x models face -Z while Three.js / VRM 1.0 face +Z; wrap & rotate 180° around Y
    if (scene && isVrm0 && !isVrm1) {
      const orient = new THREE.Group();
      orient.name = "VRM0Orient";
      orient.rotation.y = Math.PI;
      orient.add(scene);
      scene = orient;
    }
    const fmt = (lower.endsWith(".vrm") || isVrm0 || isVrm1)
      ? (isVrm1 ? "VRM1" : "VRM")
      : (lower.endsWith(".gltf") ? "GLTF" : "GLB");
    return { scene, format: fmt, vrmBones };
  }
  if (lower.endsWith(".pmx")) {
    return await parsePmxBuffer(arrayBuffer, null);
  }
  if (lower.endsWith(".json")) {
    const text = new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer));
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {
      throw new Error("JSON 解析失败");
    }
    return parseBedrockGeoJson(json, null);
  }
  if (lower.endsWith(".zip")) {
    return await parseZipModelBuffer(arrayBuffer, parseCoreFormat);
  }
  throw new Error("支持 .glb / .gltf / .vrm / .obj / MMD .pmx / YSM .geo.json / .zip");
}

export async function parseExternalModelBuffer(fileName, arrayBuffer) {
  const parsedRes = await parseCoreFormat(fileName, arrayBuffer);
  const loadedScene = parsedRes && parsedRes.scene ? parsedRes.scene : null;
  const format = (parsedRes && parsedRes.format) || "3D";
  const vrmBones = parsedRes && parsedRes.vrmBones ? parsedRes.vrmBones : null;

  if (!loadedScene) {
    throw new Error("模型中未包含可渲染场景");
  }

  // Wrap inside normalized container rooted at y = 0
  const wrapper = new THREE.Group();
  wrapper.add(loadedScene);
  if (loadedScene.userData && typeof loadedScene.userData.applyBoneAppend === "function") {
    wrapper.userData.applyBoneAppend = loadedScene.userData.applyBoneAppend;
  }

  // Preserve original materials & count meshes
  let meshCount = 0;
  let hasTextures = false;
  loadedScene.traverse((node) => {
    if (node.isMesh) {
      meshCount++;
      node.userData.origMaterial = node.material;
      node.userData.partRole = "body";
      if (node.isSkinnedMesh) node.frustumCulled = false;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (m && m.map) hasTextures = true;
      }
      if (node.geometry && !node.geometry.attributes.normal) {
        node.geometry.computeVertexNormals();
      }
    }
  });

  if (meshCount === 0) {
    throw new Error("未在模型中检测到网格体");
  }

  // Normalize scale and rest bottom center on origin
  loadedScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(loadedScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const targetHeight = size.y >= maxDim * 0.55 ? 1.62 : 1.35;
  const refDim = size.y >= maxDim * 0.55 ? Math.max(size.y, 0.001) : maxDim;
  const scale = targetHeight / refDim;

  loadedScene.scale.multiplyScalar(scale);
  loadedScene.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(loadedScene);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  loadedScene.position.x -= scaledCenter.x;
  loadedScene.position.z -= scaledCenter.z;
  loadedScene.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  // Extract articulated bones:
  // 1) Official VRM 0.x / 1.0 humanoid bindings (exact, 100% reliable)
  // 2) Regex-classified humanoid bones
  // 3) Fallback to first 16 raw bones
  const seenIds = new Set();
  const mappedBones = [];
  if (vrmBones) {
    for (const m of BONE_MATCHERS) {
      const node = vrmBones.get(m.id);
      if (node && !seenIds.has(m.id)) {
        seenIds.add(m.id);
        mappedBones.push({
          id: m.id,
          label: m.label,
          bone: node,
          baseQuat: node.quaternion.clone(),
          baseRot: { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z },
          offsetDeg: { rx: 0, ry: 0, rz: 0 }
        });
      }
    }
  }

  const rawBones = [];
  loadedScene.traverse((node) => {
    if (!node.isBone) return;
    rawBones.push(node);
    const match = classifyBone(node.name, node.userData && node.userData.nameEn);
    if (match && !seenIds.has(match.id)) {
      seenIds.add(match.id);
      mappedBones.push({
        id: match.id,
        label: match.label,
        bone: node,
        baseQuat: node.quaternion.clone(),
        baseRot: { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z },
        offsetDeg: { rx: 0, ry: 0, rz: 0 }
      });
    }
  });

  // Keep consistent anatomical ordering when mixing VRM + regex matches
  const orderIdx = new Map(BONE_MATCHERS.map((m, i) => [m.id, i]));
  mappedBones.sort((a, b) => (orderIdx.get(a.id) ?? 99) - (orderIdx.get(b.id) ?? 99));

  const joints = mappedBones.length > 0
    ? mappedBones
    : rawBones.slice(0, 16).map((b, i) => ({
        id: "bone_" + i,
        label: b.name || `骨骼 #${i + 1}`,
        bone: b,
        baseQuat: b.quaternion.clone(),
        baseRot: { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z },
        offsetDeg: { rx: 0, ry: 0, rz: 0 }
      }));

  return {
    root: wrapper,
    fileName,
    format,
    meshCount,
    hasTextures,
    joints
  };
}
