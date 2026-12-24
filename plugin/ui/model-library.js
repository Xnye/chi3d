// chi3d (xnye.chi3d) - Offline External Model Library (workspace.* + store.* index)
// Stores persisted model binaries as chunked blobs in ReveriePaint plugin-private workspace,
// paired with a compact metadata index in store.* so panel reopen never blocks on large reads.

import { bytesToBase64, base64ToUint8Array, utf8ByteLength } from "./utils.js";

export { bytesToBase64 as uint8ArrayToBase64, base64ToUint8Array };

export const LIB_INDEX_KEY = "chi3d_ext_lib_v1";
export const LIB_MAX_ITEMS = 8;
export const LIB_MAX_FILE_BYTES = 20 * 1024 * 1024;   // 20 MiB per persisted model
export const LIB_MAX_TOTAL_BYTES = 80 * 1024 * 1024;  // 80 MiB total library cap
const WORKSPACE_KEY_PREFIX = "chi3d/models/";
const WORKSPACE_CHUNK_BYTES = 1024 * 1024;            // 1 MiB per workspace blob chunk
const WORKSPACE_READ_BYTES = 1024 * 1024;
const STORE_VALUE_SAFE_UTF8_BYTES = 7800;             // Host store.set cap is 8192 UTF-8 bytes

function logWarn(msg, err) {
  try {
    if (typeof window !== "undefined" && window.reverie && typeof window.reverie.log === "function") {
      window.reverie.log("warn", `[chi3d:library] ${msg}${err ? ": " + String(err) : ""}`);
    }
  } catch (_) {}
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  const mb = n / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2).replace(/\.00$/, "")} MB`;
}

export function isWorkspaceAvailable() {
  return Boolean(typeof window !== "undefined" && window.reverie && typeof window.reverie.invokeAsync === "function");
}

function makeChunkKey(id, index) {
  return `${WORKSPACE_KEY_PREFIX}${id}_c${index}.bin`;
}

function generateLibId() {
  const ts = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0xffff).toString(36).padStart(3, "0");
  return `m_${ts}_${rand}`;
}

function normalizeLibItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && /^[a-zA-Z0-9_-]{3,40}$/.test(raw.id) ? raw.id : null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 120) : null;
  const chunks = Number(raw.chunks);
  const size = Number(raw.size);
  if (!id || !name || !Number.isInteger(chunks) || chunks < 1 || chunks > 64) return null;
  if (!Number.isFinite(size) || size <= 0) return null;
  return {
    id,
    name,
    format: typeof raw.format === "string" && raw.format ? raw.format.slice(0, 12) : "3D",
    size: Math.round(size),
    meshes: Math.max(0, Math.round(Number(raw.meshes) || 0)),
    joints: Math.max(0, Math.round(Number(raw.joints) || 0)),
    tex: Boolean(raw.tex),
    chunks,
    at: Number.isFinite(Number(raw.at)) ? Math.round(Number(raw.at)) : 0
  };
}

export function getLibraryTotalBytes(items) {
  if (!Array.isArray(items)) return 0;
  let sum = 0;
  for (const it of items) sum += Number(it.size) || 0;
  return sum;
}

export async function loadLibraryIndex(hostInvoke) {
  const res = await hostInvoke("store.get", { key: LIB_INDEX_KEY });
  if (!res || !res.ok || !res.value || typeof res.value.value !== "string" || !res.value.value) {
    return [];
  }
  try {
    const parsed = JSON.parse(res.value.value);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeLibItem).filter(Boolean).slice(0, LIB_MAX_ITEMS);
  } catch (err) {
    logWarn("failed to parse library index", err);
    return [];
  }
}

export async function saveLibraryIndex(hostInvoke, items) {
  const clean = (Array.isArray(items) ? items : []).map(normalizeLibItem).filter(Boolean).slice(0, LIB_MAX_ITEMS);
  const text = JSON.stringify(clean);
  if (utf8ByteLength(text) > STORE_VALUE_SAFE_UTF8_BYTES) {
    return { ok: false, error: "模型库索引超出容量上限" };
  }
  const res = await hostInvoke("store.set", { key: LIB_INDEX_KEY, value: text });
  if (!res || !res.ok) {
    return { ok: false, error: (res && res.error) || "保存索引失败" };
  }
  return { ok: true, items: clean };
}

async function deleteChunksBestEffort(hostInvoke, keys) {
  for (const key of keys) {
    try {
      await hostInvoke("workspace.delete", { key });
    } catch (err) {
      logWarn(`delete chunk ${key} failed`, err);
    }
  }
}

export async function saveModelToLibrary(
  hostInvoke,
  { fileName, arrayBuffer, format, meshCount, jointCount, hasTextures },
  existingItems,
  onProgress
) {
  if (!isWorkspaceAvailable()) {
    return { ok: false, error: "当前环境不支持本地存库（已临时打开）" };
  }
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength === 0) {
    return { ok: false, error: "模型数据为空" };
  }
  const byteLength = arrayBuffer.byteLength;
  if (byteLength > LIB_MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `超过单文件 ${formatBytes(LIB_MAX_FILE_BYTES)} 入库上限（${formatBytes(byteLength)}），仅可临时打开`
    };
  }

  const current = Array.isArray(existingItems) ? existingItems.slice() : [];
  const dupIdx = current.findIndex((it) => it.name === fileName && it.size === byteLength);
  const replacedItem = dupIdx >= 0 ? current[dupIdx] : null;
  const remaining = dupIdx >= 0 ? current.filter((_, i) => i !== dupIdx) : current;

  if (remaining.length >= LIB_MAX_ITEMS) {
    return { ok: false, error: `模型库已满（最多 ${LIB_MAX_ITEMS} 个），请先删除旧模型` };
  }
  const nextTotal = getLibraryTotalBytes(remaining) + byteLength;
  if (nextTotal > LIB_MAX_TOTAL_BYTES) {
    return {
      ok: false,
      error: `超出模型库总容量上限（${formatBytes(LIB_MAX_TOTAL_BYTES)}），请先清理空间`
    };
  }

  const id = generateLibId();
  const bytes = new Uint8Array(arrayBuffer);
  const totalChunks = Math.max(1, Math.ceil(byteLength / WORKSPACE_CHUNK_BYTES));
  const writtenKeys = [];

  for (let i = 0; i < totalChunks; i++) {
    if (typeof onProgress === "function") onProgress(i, totalChunks);
    const start = i * WORKSPACE_CHUNK_BYTES;
    const slice = bytes.subarray(start, Math.min(start + WORKSPACE_CHUNK_BYTES, byteLength));
    const key = makeChunkKey(id, i);
    const b64 = bytesToBase64(slice);
    const putRes = await hostInvoke("workspace.put", { key, data: b64 });
    if (!putRes || !putRes.ok) {
      await deleteChunksBestEffort(hostInvoke, writtenKeys);
      const rawErr = (putRes && putRes.error) || "写入工作区失败";
      return {
        ok: false,
        error: rawErr.includes("permission") ? "缺少工作区权限，请重新启用插件授权" : `存库失败：${rawErr}`
      };
    }
    writtenKeys.push(key);
  }
  if (typeof onProgress === "function") onProgress(totalChunks, totalChunks);

  const newItem = {
    id,
    name: String(fileName || "model.glb").trim().slice(0, 120),
    format: String(format || "3D").slice(0, 12),
    size: byteLength,
    meshes: Math.max(0, Math.round(Number(meshCount) || 0)),
    joints: Math.max(0, Math.round(Number(jointCount) || 0)),
    tex: Boolean(hasTextures),
    chunks: totalChunks,
    at: Date.now()
  };

  const nextItems = [newItem, ...remaining];
  const idxRes = await saveLibraryIndex(hostInvoke, nextItems);
  if (!idxRes.ok) {
    await deleteChunksBestEffort(hostInvoke, writtenKeys);
    return { ok: false, error: idxRes.error };
  }

  if (replacedItem) {
    const oldKeys = [];
    for (let i = 0; i < replacedItem.chunks; i++) {
      oldKeys.push(makeChunkKey(replacedItem.id, i));
    }
    await deleteChunksBestEffort(hostInvoke, oldKeys);
  }

  return { ok: true, item: newItem, items: idxRes.items, replaced: Boolean(replacedItem) };
}

export async function readModelFromLibrary(hostInvoke, item, onProgress) {
  if (!isWorkspaceAvailable()) {
    return { ok: false, error: "当前环境不支持读取本地模型库" };
  }
  if (!item || !item.id || !item.chunks) {
    return { ok: false, error: "模型索引条目无效" };
  }

  const parts = [];
  let totalRead = 0;

  for (let i = 0; i < item.chunks; i++) {
    if (typeof onProgress === "function") onProgress(i, item.chunks);
    const key = makeChunkKey(item.id, i);
    let offset = 0;
    let guard = 0;
    while (guard < 256) {
      guard++;
      const res = await hostInvoke("workspace.get", {
        key,
        offset,
        maxBytes: WORKSPACE_READ_BYTES
      });
      if (!res || !res.ok || !res.value || typeof res.value.data !== "string") {
        return { ok: false, error: (res && res.error) || "本地模型文件已缺失" };
      }
      const chunkBytes = res.value.data ? base64ToUint8Array(res.value.data) : new Uint8Array(0);
      if (chunkBytes.length > 0) {
        parts.push(chunkBytes);
        totalRead += chunkBytes.length;
        offset += chunkBytes.length;
      }
      if (res.value.eof === true || chunkBytes.length === 0) {
        break;
      }
      if (typeof res.value.totalBytes === "number" && offset >= res.value.totalBytes) {
        break;
      }
    }
  }
  if (typeof onProgress === "function") onProgress(item.chunks, item.chunks);

  if (totalRead === 0) {
    return { ok: false, error: "本地模型数据为空" };
  }

  const merged = new Uint8Array(totalRead);
  let pos = 0;
  for (const p of parts) {
    merged.set(p, pos);
    pos += p.length;
  }
  return { ok: true, buffer: merged.buffer };
}

export async function deleteModelFromLibrary(hostInvoke, itemId, existingItems) {
  const current = Array.isArray(existingItems) ? existingItems : [];
  const target = current.find((it) => it.id === itemId);
  const next = current.filter((it) => it.id !== itemId);

  const idxRes = await saveLibraryIndex(hostInvoke, next);
  if (target && isWorkspaceAvailable()) {
    const keys = [];
    for (let i = 0; i < target.chunks; i++) {
      keys.push(makeChunkKey(target.id, i));
    }
    await deleteChunksBestEffort(hostInvoke, keys);
  }
  return { ok: idxRes.ok, items: idxRes.ok ? idxRes.items : next, removed: target || null };
}

export async function clearModelLibrary(hostInvoke, existingItems) {
  const keys = new Set();
  for (const it of Array.isArray(existingItems) ? existingItems : []) {
    for (let i = 0; i < (it.chunks || 0); i++) {
      keys.add(makeChunkKey(it.id, i));
    }
  }
  if (isWorkspaceAvailable()) {
    try {
      const listRes = await hostInvoke("workspace.list", {});
      const list = extractWorkspaceKeyList(listRes);
      for (const k of list) {
        if (k.startsWith(WORKSPACE_KEY_PREFIX)) keys.add(k);
      }
    } catch (err) {
      logWarn("workspace.list failed during clear", err);
    }
    await deleteChunksBestEffort(hostInvoke, Array.from(keys));
  }
  const idxRes = await saveLibraryIndex(hostInvoke, []);
  return { ok: idxRes.ok, items: [] };
}

function extractWorkspaceKeyList(listRes) {
  if (!listRes || !listRes.ok || !listRes.value) return [];
  const val = listRes.value;
  const arr = Array.isArray(val.items) ? val.items : (Array.isArray(val.keys) ? val.keys : (Array.isArray(val) ? val : []));
  const out = [];
  for (const entry of arr) {
    if (typeof entry === "string") out.push(entry);
    else if (entry && typeof entry.key === "string") out.push(entry.key);
  }
  return out;
}

export async function reconcileLibraryOrphans(hostInvoke, existingItems) {
  if (!isWorkspaceAvailable()) return;
  try {
    const listRes = await hostInvoke("workspace.list", {});
    const allKeys = extractWorkspaceKeyList(listRes);
    if (allKeys.length === 0) return;
    const valid = new Set();
    for (const it of Array.isArray(existingItems) ? existingItems : []) {
      for (let i = 0; i < (it.chunks || 0); i++) {
        valid.add(makeChunkKey(it.id, i));
      }
    }
    const orphans = allKeys.filter((k) => k.startsWith(WORKSPACE_KEY_PREFIX) && !valid.has(k));
    if (orphans.length > 0) {
      await deleteChunksBestEffort(hostInvoke, orphans);
    }
  } catch (err) {
    logWarn("reconcileLibraryOrphans failed", err);
  }
}
