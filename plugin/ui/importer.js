// chi3d (xnye.chi3d) - Offline external 3D model importer (.glb / .vrm / .obj).
// Normalizes imported geometry onto ground y = 0 and extracts humanoid bones when present.

import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { OBJLoader } from "./vendor/OBJLoader.js";

const BONE_MATCHERS = [
  { id: "hips", label: "骨盆 / 重心", re: /^(hips?|pelvis|mixamorig:?hips|j_bip_c_hips)$/i },
  { id: "spine", label: "腰腹", re: /^(spine|mixamorig:?spine|j_bip_c_spine)$/i },
  { id: "chest", label: "胸腔", re: /^(chest|upper_?chest|spine1|spine2|mixamorig:?spine2|j_bip_c_chest|j_bip_c_upperchest)$/i },
  { id: "neck", label: "颈部", re: /^(neck|mixamorig:?neck|j_bip_c_neck)$/i },
  { id: "head", label: "头部", re: /^(head|mixamorig:?head|j_bip_c_head)$/i },
  { id: "lShoulder", label: "左上臂", re: /^(left_?upper_?arm|upper_?arm_?l|l_?upperarm|mixamorig:?leftarm|j_bip_l_upperarm)$/i },
  { id: "lElbow", label: "左前臂", re: /^(left_?lower_?arm|lower_?arm_?l|forearm_?l|l_?forearm|mixamorig:?leftforearm|j_bip_l_lowerarm)$/i },
  { id: "lHand", label: "左手", re: /^(left_?hand|hand_?l|l_?hand|mixamorig:?lefthand|j_bip_l_hand)$/i },
  { id: "rShoulder", label: "右上臂", re: /^(right_?upper_?arm|upper_?arm_?r|r_?upperarm|mixamorig:?rightarm|j_bip_r_upperarm)$/i },
  { id: "rElbow", label: "右前臂", re: /^(right_?lower_?arm|lower_?arm_?r|forearm_?r|r_?forearm|mixamorig:?rightforearm|j_bip_r_lowerarm)$/i },
  { id: "rHand", label: "右手", re: /^(right_?hand|hand_?r|r_?hand|mixamorig:?righthand|j_bip_r_hand)$/i },
  { id: "lHip", label: "左大腿", re: /^(left_?upper_?leg|upper_?leg_?l|thigh_?l|l_?thigh|mixamorig:?leftupleg|j_bip_l_upperleg)$/i },
  { id: "lKnee", label: "左小腿", re: /^(left_?lower_?leg|lower_?leg_?l|calf_?l|shin_?l|l_?calf|mixamorig:?leftleg|j_bip_l_lowerleg)$/i },
  { id: "lFoot", label: "左脚", re: /^(left_?foot|foot_?l|l_?foot|mixamorig:?leftfoot|j_bip_l_foot)$/i },
  { id: "rHip", label: "右大腿", re: /^(right_?upper_?leg|upper_?leg_?r|thigh_?r|r_?thigh|mixamorig:?rightupleg|j_bip_r_upperleg)$/i },
  { id: "rKnee", label: "右小腿", re: /^(right_?lower_?leg|lower_?leg_?r|calf_?r|shin_?r|r_?calf|mixamorig:?rightleg|j_bip_r_lowerleg)$/i },
  { id: "rFoot", label: "右脚", re: /^(right_?foot|foot_?r|r_?foot|mixamorig:?rightfoot|j_bip_r_foot)$/i }
];

function classifyBone(boneName) {
  const clean = String(boneName || "").trim();
  if (!clean) return null;
  for (const m of BONE_MATCHERS) {
    if (m.re.test(clean)) return m;
  }
  const low = clean.toLowerCase();
  if (low.includes("finger") || low.includes("thumb") || low.includes("index") || low.includes("middle") || low.includes("ring") || low.includes("pinky") || low.includes("toe") || low.includes("eye") || low.includes("hair") || low.includes("skirt")) {
    return null;
  }
  if (low.includes("hip") || low.includes("pelvis")) return BONE_MATCHERS[0];
  if (low.includes("upperchest") || low.includes("chest")) return BONE_MATCHERS[2];
  if (low.includes("spine")) return BONE_MATCHERS[1];
  if (low.includes("neck")) return BONE_MATCHERS[3];
  if (low.includes("head")) return BONE_MATCHERS[4];
  const isLeft = /(^|[._\-\s])(l|left)([._\-\s]|$)/i.test(clean) || low.includes("left");
  const isRight = /(^|[._\-\s])(r|right)([._\-\s]|$)/i.test(clean) || low.includes("right");
  if (isLeft && (low.includes("upperarm") || low.includes("shoulder"))) return BONE_MATCHERS[5];
  if (isLeft && (low.includes("lowerarm") || low.includes("forearm") || low.includes("elbow"))) return BONE_MATCHERS[6];
  if (isLeft && (low.includes("hand") || low.includes("wrist"))) return BONE_MATCHERS[7];
  if (isRight && (low.includes("upperarm") || low.includes("shoulder"))) return BONE_MATCHERS[8];
  if (isRight && (low.includes("lowerarm") || low.includes("forearm") || low.includes("elbow"))) return BONE_MATCHERS[9];
  if (isRight && (low.includes("hand") || low.includes("wrist"))) return BONE_MATCHERS[10];
  if (isLeft && (low.includes("upleg") || low.includes("upperleg") || low.includes("thigh"))) return BONE_MATCHERS[11];
  if (isLeft && (low.includes("lowerleg") || low.includes("calf") || low.includes("shin") || low.includes("knee"))) return BONE_MATCHERS[12];
  if (isLeft && (low.includes("foot") || low.includes("ankle"))) return BONE_MATCHERS[13];
  if (isRight && (low.includes("upleg") || low.includes("upperleg") || low.includes("thigh"))) return BONE_MATCHERS[14];
  if (isRight && (low.includes("lowerleg") || low.includes("calf") || low.includes("shin") || low.includes("knee"))) return BONE_MATCHERS[15];
  if (isRight && (low.includes("foot") || low.includes("ankle"))) return BONE_MATCHERS[16];
  return null;
}

export function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function parseExternalModelBuffer(fileName, arrayBuffer) {
  const lower = String(fileName || "").toLowerCase();
  let loadedScene = null;

  if (lower.endsWith(".obj")) {
    const text = new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer));
    const loader = new OBJLoader();
    loadedScene = loader.parse(text);
  } else if (lower.endsWith(".glb") || lower.endsWith(".vrm") || lower.endsWith(".gltf")) {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(arrayBuffer, "");
    loadedScene = gltf.scene || (gltf.scenes && gltf.scenes[0]) || null;
  } else {
    throw new Error("仅支持 .glb / .vrm / .obj 格式");
  }

  if (!loadedScene) {
    throw new Error("模型中未包含可渲染场景");
  }

  // Wrap inside normalized container rooted at y = 0
  const wrapper = new THREE.Group();
  wrapper.add(loadedScene);

  // Preserve original materials & count meshes
  let meshCount = 0;
  let hasTextures = false;
  loadedScene.traverse((node) => {
    if (node.isMesh) {
      meshCount++;
      node.userData.origMaterial = node.material;
      node.userData.partRole = "body";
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

  // Extract articulated bones (prefer mapped humanoid bones, fallback to all bones)
  const seenIds = new Set();
  const mappedBones = [];
  const rawBones = [];
  loadedScene.traverse((node) => {
    if (!node.isBone) return;
    rawBones.push(node);
    const match = classifyBone(node.name);
    if (match && !seenIds.has(match.id)) {
      seenIds.add(match.id);
      mappedBones.push({
        id: match.id,
        label: match.label,
        bone: node,
        baseRot: { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z },
        offsetDeg: { rx: 0, ry: 0, rz: 0 }
      });
    }
  });

  const joints = mappedBones.length > 0
    ? mappedBones
    : rawBones.slice(0, 16).map((b, i) => ({
        id: "bone_" + i,
        label: b.name || `骨骼 #${i + 1}`,
        bone: b,
        baseRot: { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z },
        offsetDeg: { rx: 0, ry: 0, rz: 0 }
      }));

  return {
    root: wrapper,
    fileName,
    meshCount,
    hasTextures,
    joints
  };
}
