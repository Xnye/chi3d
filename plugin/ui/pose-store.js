// chi3d (xnye.chi3d) - UTF-8 Safe Store Helpers & Per-Slot Custom Pose Persistence
// Splits custom poses across per-slot store keys (`chi3d_pose_s_<id>`) + compact index
// (`chi3d_poses_idx_v2`), expanding capacity from 6 -> 24 slots while staying well under
// ReveriePaint's 8 KiB UTF-8 per-value limit. Auto-migrates legacy `chi3d_poses_v1`.

import { utf8ByteLength } from "./utils.js";

export const STATE_KEY = "chi3d_state_v1";
export const LEGACY_CUSTOM_POSES_KEY = "chi3d_poses_v1";
export const CUSTOM_POSES_INDEX_KEY = "chi3d_poses_idx_v2";
export const CUSTOM_POSE_SLOT_PREFIX = "chi3d_pose_s_";
export const FAVORITE_POSES_KEY = "chi3d_pose_favs_v1";
export const MAX_CUSTOM_POSES = 24;
export const STORE_VALUE_MAX_UTF8_BYTES = 7800; // Host hard limit is 8192 UTF-8 bytes

function logStoreWarn(msg, err) {
  try {
    if (typeof window !== "undefined" && window.reverie && typeof window.reverie.log === "function") {
      window.reverie.log("warn", `[chi3d:store] ${msg}${err ? ": " + String(err) : ""}`);
    }
  } catch (_) {}
}

export async function storeGetJson(hostInvoke, key) {
  const res = await hostInvoke("store.get", { key });
  if (!res || !res.ok || !res.value || typeof res.value.value !== "string" || !res.value.value) {
    return null;
  }
  try {
    return JSON.parse(res.value.value);
  } catch (err) {
    logStoreWarn(`JSON parse failed for ${key}`, err);
    return null;
  }
}

export async function storeSetJson(hostInvoke, key, obj) {
  try {
    const text = JSON.stringify(obj);
    const byteLen = utf8ByteLength(text);
    if (byteLen > STORE_VALUE_MAX_UTF8_BYTES) {
      logStoreWarn(`store.set value too large for ${key}: ${byteLen} UTF-8 bytes`);
      return { ok: false, error: "storage_limit_exceeded", bytes: byteLen };
    }
    const res = await hostInvoke("store.set", { key, value: text });
    if (!res || !res.ok) {
      logStoreWarn(`store.set failed for ${key}`, res && res.error);
      return { ok: false, error: (res && res.error) || "store_set_failed" };
    }
    return { ok: true, bytes: byteLen };
  } catch (err) {
    logStoreWarn(`storeSetJson exception for ${key}`, err);
    return { ok: false, error: String(err) };
  }
}

/** Synchronous best-effort flush for `pagehide` / `visibilitychange` (prevents losing recent edits). */
export function storeSetJsonSync(key, obj) {
  if (typeof window === "undefined" || !window.reverie || typeof window.reverie.invoke !== "function") {
    return false;
  }
  try {
    const text = JSON.stringify(obj);
    if (utf8ByteLength(text) > STORE_VALUE_MAX_UTF8_BYTES) return false;
    const raw = window.reverie.invoke("store.set", { key, value: text });
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Boolean(parsed && parsed.ok);
  } catch (_) {
    return false;
  }
}

function slotKey(id) {
  const safeId = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return CUSTOM_POSE_SLOT_PREFIX + safeId;
}

export function makeUniquePoseName(existingSlots, base = "自定义动作") {
  const used = new Set((existingSlots || []).map((s) => String(s && s.name ? s.name : "").trim()));
  let idx = 1;
  while (idx <= 999) {
    const cand = `${base} #${idx}`;
    if (!used.has(cand)) return cand;
    idx++;
  }
  return `${base} #${Date.now().toString().slice(-4)}`;
}

/**
 * Load all custom pose slots (up to 24). Automatically migrates legacy `chi3d_poses_v1`
 * into split per-slot storage on first load.
 */
export async function loadCustomPoses(hostInvoke) {
  const idx = await storeGetJson(hostInvoke, CUSTOM_POSES_INDEX_KEY);
  if (Array.isArray(idx)) {
    const out = [];
    for (const meta of idx.slice(0, MAX_CUSTOM_POSES)) {
      if (!meta || typeof meta.id !== "string" || !meta.id) continue;
      const slotData = await storeGetJson(hostInvoke, slotKey(meta.id));
      if (slotData && slotData.pose && typeof slotData.pose === "object") {
        out.push({
          id: meta.id,
          name: String(meta.name || slotData.name || "自定义动作").slice(0, 32),
          pose: slotData.pose,
          ext: slotData.ext || null,
          at: Number(meta.at) || Number(slotData.at) || 0
        });
      }
    }
    return out;
  }

  // Migrate legacy single-key array `chi3d_poses_v1`
  const legacy = await storeGetJson(hostInvoke, LEGACY_CUSTOM_POSES_KEY);
  if (!Array.isArray(legacy) || legacy.length === 0) return [];

  const migrated = [];
  const nextIndex = [];
  for (const raw of legacy.slice(0, MAX_CUSTOM_POSES)) {
    if (!raw || !raw.pose || typeof raw.pose !== "object") continue;
    const id = typeof raw.id === "string" && raw.id ? raw.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) : ("u_" + Math.random().toString(36).slice(2, 8));
    const name = String(raw.name || makeUniquePoseName(migrated)).slice(0, 32);
    const slot = { id, name, pose: raw.pose, ext: raw.ext || null, at: Date.now() };
    const r = await storeSetJson(hostInvoke, slotKey(id), slot);
    if (r.ok) {
      migrated.push(slot);
      nextIndex.push({ id, name, at: slot.at });
    }
  }
  if (nextIndex.length > 0) {
    const idxRes = await storeSetJson(hostInvoke, CUSTOM_POSES_INDEX_KEY, nextIndex);
    if (idxRes.ok) {
      try { await hostInvoke("store.delete", { key: LEGACY_CUSTOM_POSES_KEY }); } catch (_) {}
    }
  }
  return migrated;
}

export async function saveCustomPoseSlot(hostInvoke, slot, allSlots) {
  if (!slot || !slot.id) return { ok: false, error: "invalid_slot" };
  const cleanSlot = {
    id: String(slot.id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32),
    name: String(slot.name || "自定义动作").trim().slice(0, 32) || "自定义动作",
    pose: slot.pose,
    ext: slot.ext || null,
    at: Number(slot.at) || Date.now()
  };

  const slotRes = await storeSetJson(hostInvoke, slotKey(cleanSlot.id), cleanSlot);
  if (!slotRes.ok) return slotRes;

  const list = Array.isArray(allSlots) ? allSlots : [];
  const compactIndex = list.slice(0, MAX_CUSTOM_POSES).map((s) => ({
    id: s.id,
    name: String(s.name || "自定义动作").slice(0, 32),
    at: Number(s.at) || 0
  }));
  const idxRes = await storeSetJson(hostInvoke, CUSTOM_POSES_INDEX_KEY, compactIndex);
  return idxRes;
}

export async function deleteCustomPoseSlot(hostInvoke, slotId, remainingSlots) {
  try {
    await hostInvoke("store.delete", { key: slotKey(slotId) });
  } catch (err) {
    logStoreWarn(`delete slot ${slotId} failed`, err);
  }
  const compactIndex = (Array.isArray(remainingSlots) ? remainingSlots : [])
    .slice(0, MAX_CUSTOM_POSES)
    .map((s) => ({
      id: s.id,
      name: String(s.name || "自定义动作").slice(0, 32),
      at: Number(s.at) || 0
    }));
  return await storeSetJson(hostInvoke, CUSTOM_POSES_INDEX_KEY, compactIndex);
}

export async function loadFavoritePoseIds(hostInvoke) {
  const arr = await storeGetJson(hostInvoke, FAVORITE_POSES_KEY);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x) => typeof x === "string" && x.length > 0).slice(0, 128);
}

export async function saveFavoritePoseIds(hostInvoke, ids) {
  const unique = Array.from(new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === "string" && x.length > 0))).slice(0, 128);
  return await storeSetJson(hostInvoke, FAVORITE_POSES_KEY, unique);
}
