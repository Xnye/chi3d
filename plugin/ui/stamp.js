// chi3d (xnye.chi3d) - Smart stamping, Studio Multi-Pass layer-group stamping & transparent PNG export.
// 1. Primary path (ReveriePaint #316 / commit 4aa8ff78):
//    `layers.create` -> `layers.stampImage({ index, x, y, data })` (PNG/WebP <= 2048x2048, <= 16 MiB,
//    no document pixel cap) -> reference layer props -> `tool.select("transform")`
// 2. Studio Multi-Pass path:
//    Renders separated passes (Ground Shadow [multiply], Base Clay [normal], Cel Shadow [multiply],
//    Rim Highlight [screen], Sobel Ink [multiply]), stamps each onto its own layer, applies blend modes
//    via `layers.setBlendMode`, and groups them via `layers.group`!
// 3. Legacy host fallback (unknown method: layers.stampImage):
//    - docPixels <= 4,194,304: tiled premultiplied RGBA8 `pixels.write`
//    - docPixels > 4,194,304: remove empty layer and gracefully export transparent PNG via `file.save`

import { bytesToBase64 } from "./utils.js";

export { bytesToBase64 };

export const PIXEL_DOC_MAX = 4 * 1024 * 1024;    // 4,194,304 px (2048x2048 legacy pixels.write cap)
export const PIXEL_REGION_MAX = 1024 * 1024;     // 1,048,576 px (1024x1024)
export const SAFE_TILE_EDGE = 768;               // 589,824 px per tile (fast over WebView bridge)
export const STAMP_IMAGE_MAX_EDGE = 2048;        // Host layers.stampImage max edge (width & height <= 2048)
export const STAMP_IMAGE_MAX_BYTES = 16 * 1024 * 1024; // Host layers.stampImage max encoded bytes (16 MiB)

export const MULTI_PASS_DEFS = [
  { id: "groundShadow", label: "地面投影", blendMode: "multiply", defaultOpacity: 0.65, colorLabel: 6 },
  { id: "base", label: "素模基底", blendMode: "normal", defaultOpacity: null, colorLabel: null },
  { id: "shadow", label: "阴影层", blendMode: "multiply", defaultOpacity: 0.78, colorLabel: 5 },
  { id: "rim", label: "轮廓高光", blendMode: "screen", defaultOpacity: 0.85, colorLabel: 3 },
  { id: "lineart", label: "结构线稿", blendMode: "multiply", defaultOpacity: 0.96, colorLabel: 1 }
];

let stampImageSupported = null; // null = untested, true/false = cached per WebView lifecycle

export function isUnknownMethodError(err) {
  return typeof err === "string" && /unknown method/i.test(err);
}

function isPermissionError(err) {
  return typeof err === "string" && /(permission|denied|unauthorized|forbidden)/i.test(err);
}

export function getStampImageSupport() {
  return stampImageSupported;
}

export function resetStampImageSupportCache() {
  stampImageSupported = null;
}

// Convert a sub-tile of top-down straight RGBA8 into premultiplied RGBA8 (strictly rgb <= a)
export function straightRgbaToPremulTile(rgba, fullW, tx, ty, tw, th) {
  const out = new Uint8Array(tw * th * 4);
  let hasPixels = false;
  let dst = 0;
  for (let row = 0; row < th; row++) {
    let src = ((ty + row) * fullW + tx) * 4;
    for (let col = 0; col < tw; col++) {
      const a = rgba[src + 3];
      if (a === 0) {
        out[dst] = 0;
        out[dst + 1] = 0;
        out[dst + 2] = 0;
        out[dst + 3] = 0;
      } else if (a === 255) {
        hasPixels = true;
        out[dst] = rgba[src];
        out[dst + 1] = rgba[src + 1];
        out[dst + 2] = rgba[src + 2];
        out[dst + 3] = 255;
      } else {
        hasPixels = true;
        let r = Math.round((rgba[src] * a) / 255);
        let g = Math.round((rgba[src + 1] * a) / 255);
        let b = Math.round((rgba[src + 2] * a) / 255);
        if (r > a) r = a;
        if (g > a) g = a;
        if (b > a) b = a;
        out[dst] = r;
        out[dst + 1] = g;
        out[dst + 2] = b;
        out[dst + 3] = a;
      }
      src += 4;
      dst += 4;
    }
  }
  return { bytes: out, hasPixels };
}

// Utility for bottom-left straight RGBA (e.g. raw WebGL readPixels) -> top-down premultiplied RGBA8
export function flipYAndPremultiply(bottomUpRgba, width, height) {
  const out = new Uint8Array(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcRowStart = (height - 1 - y) * rowBytes;
    const dstRowStart = y * rowBytes;
    for (let x = 0; x < rowBytes; x += 4) {
      const si = srcRowStart + x;
      const di = dstRowStart + x;
      const a = bottomUpRgba[si + 3];
      if (a === 0) {
        out[di] = 0;
        out[di + 1] = 0;
        out[di + 2] = 0;
        out[di + 3] = 0;
      } else if (a === 255) {
        out[di] = bottomUpRgba[si];
        out[di + 1] = bottomUpRgba[si + 1];
        out[di + 2] = bottomUpRgba[si + 2];
        out[di + 3] = 255;
      } else {
        out[di] = Math.min(a, Math.round((bottomUpRgba[si] * a) / 255));
        out[di + 1] = Math.min(a, Math.round((bottomUpRgba[si + 1] * a) / 255));
        out[di + 2] = Math.min(a, Math.round((bottomUpRgba[si + 2] * a) / 255));
        out[di + 3] = a;
      }
    }
  }
  return out;
}

// Compute centered stamp rect on the canvas preserving the 3D viewport aspect ratio.
export function computeStampRect(docW, docH, viewportAspect, maxEdge = 1536) {
  const safeAspect = Math.max(0.4, Math.min(2.5, Number(viewportAspect) || 1));
  const cappedEdge = Math.max(1, Math.min(STAMP_IMAGE_MAX_EDGE, Math.round(Number(maxEdge) || 1536)));
  const targetMaxW = Math.max(1, Math.min(docW, Math.max(64, Math.round(docW * 0.84)), cappedEdge));
  const targetMaxH = Math.max(1, Math.min(docH, Math.max(64, Math.round(docH * 0.84)), cappedEdge));

  let w = targetMaxW;
  let h = Math.round(w / safeAspect);
  if (h > targetMaxH) {
    h = targetMaxH;
    w = Math.round(h * safeAspect);
  }
  w = Math.max(1, Math.min(docW, STAMP_IMAGE_MAX_EDGE, w));
  h = Math.max(1, Math.min(docH, STAMP_IMAGE_MAX_EDGE, h));
  const x = Math.max(0, Math.floor((docW - w) / 2));
  const y = Math.max(0, Math.floor((docH - h) / 2));
  return { x, y, width: w, height: h };
}

export function computeExportSize(viewportAspect, longEdge = 1536) {
  const safeAspect = Math.max(0.4, Math.min(2.5, Number(viewportAspect) || 1));
  const edge = Math.max(512, Math.min(STAMP_IMAGE_MAX_EDGE, Math.round(Number(longEdge) || 1536)));
  if (safeAspect >= 1) {
    return { width: edge, height: Math.max(256, Math.round(edge / safeAspect)) };
  }
  return { width: Math.max(256, Math.round(edge * safeAspect)), height: edge };
}

function stripDataUrlPrefix(dataUrl) {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

async function canvasToMimeBase64Async(canvas, mime, quality) {
  if (canvas && typeof canvas.toBlob === "function") {
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
      if (blob && blob.size > 0 && typeof blob.arrayBuffer === "function") {
        const buf = await blob.arrayBuffer();
        return bytesToBase64(new Uint8Array(buf));
      }
    } catch (_) {
      // Fall through to synchronous toDataURL
    }
  }
  const url = canvas.toDataURL(mime, quality);
  if (mime === "image/webp" && !url.startsWith("data:image/webp;base64,")) {
    return null;
  }
  return stripDataUrlPrefix(url);
}

async function canvasToPngBase64Async(canvas) {
  return await canvasToMimeBase64Async(canvas, "image/png");
}

// Async non-blocking encode (falls back to WebP only if PNG ever exceeds 16 MiB)
async function encodeStampImageBase64Async(canvas) {
  const pngBase64 = await canvasToPngBase64Async(canvas);
  const approxBytes = Math.ceil((pngBase64.length * 3) / 4);
  if (approxBytes <= STAMP_IMAGE_MAX_BYTES) {
    return pngBase64;
  }
  const webpBase64 = await canvasToMimeBase64Async(canvas, "image/webp", 0.92);
  return webpBase64 || pngBase64;
}

function makeSuggestedPngName(modelLabel) {
  const safe = String(modelLabel || "ref").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "ref";
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `chi3d_${safe}_${stamp}.png`;
}

async function callHostAsync(method, args) {
  if (typeof window === "undefined" || !window.reverie || typeof window.reverie.invokeAsync !== "function") {
    return { ok: false, error: "host bridge unavailable (preview mode)" };
  }
  try {
    const res = await window.reverie.invokeAsync(method, args || {});
    return res || { ok: false, error: "empty host response" };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

export async function probeStampImageSupport(force = false) {
  if (!force && stampImageSupported !== null) {
    return stampImageSupported;
  }
  if (typeof window === "undefined" || !window.reverie || typeof window.reverie.invokeAsync !== "function") {
    return null;
  }
  const res = await callHostAsync("layers.stampImage", { x: "probe" });
  if (res.ok) {
    stampImageSupported = true;
  } else if (isUnknownMethodError(res.error)) {
    stampImageSupported = false;
  } else if (isPermissionError(res.error)) {
    return stampImageSupported;
  } else if (typeof res.error === "string" && !/host bridge unavailable/i.test(res.error)) {
    stampImageSupported = true;
  }
  return stampImageSupported;
}

export async function queryDocumentStatus(options = {}) {
  const forceProbe = !!(options && options.forceProbe);
  const res = await callHostAsync("document.info", {});
  if (!res.ok || !res.value) {
    return {
      ok: false,
      error: res.error || "无法读取画布信息",
      width: 0,
      height: 0,
      pixels: 0,
      canPixelWrite: false,
      stampImageSupported: null,
      canDirectWrite: false
    };
  }
  const w = Number(res.value.width) || 0;
  const h = Number(res.value.height) || 0;
  const pixels = w * h;
  const hasStampImage = await probeStampImageSupport(forceProbe);
  const canPixelWrite = pixels > 0 && pixels <= PIXEL_DOC_MAX;
  return {
    ok: true,
    width: w,
    height: h,
    pixels,
    name: res.value.name || "",
    layerCount: res.value.layerCount || 0,
    canPixelWrite,
    stampImageSupported: hasStampImage,
    canDirectWrite: pixels > 0 && (hasStampImage !== false || canPixelWrite)
  };
}

export async function exportTransparentPng({
  scene,
  viewportAspect,
  zoomMul = 1.0,
  exportLongEdge,
  includeGrid,
  sobelInk = false,
  modelId,
  onProgress
}) {
  const { width, height } = computeExportSize(viewportAspect, exportLongEdge || 1536);
  if (onProgress) onProgress(`正在离屏渲染 ${width}×${height} 透明 PNG...`);

  const offscreen = scene.captureTransparentCanvas(width, height, !!includeGrid, {
    zoomMul,
    sobelInk: !!sobelInk
  });
  const pngBase64 = await canvasToPngBase64Async(offscreen);
  const suggestedName = makeSuggestedPngName(modelId);

  if (typeof window === "undefined" || !window.reverie || typeof window.reverie.invokeAsync !== "function") {
    const a = document.createElement("a");
    a.href = "data:image/png;base64," + pngBase64;
    a.download = suggestedName;
    a.click();
    return { ok: true, mode: "browserDownload", width, height, name: suggestedName };
  }

  if (onProgress) onProgress("正在拉起系统保存窗口...");
  const saveRes = await callHostAsync("file.save", {
    name: suggestedName,
    mimeType: "image/png",
    data: pngBase64
  });
  if (!saveRes.ok || !saveRes.value) {
    return { ok: false, error: saveRes.error || "file.save 失败" };
  }

  return {
    ok: true,
    mode: "pngExport",
    jobId: saveRes.value.jobId,
    name: saveRes.value.name || suggestedName,
    width,
    height
  };
}

export function pollFileSaveStatus(jobId, onSettled) {
  if (!jobId) return () => {};
  let attempts = 0;
  let stopped = false;
  const maxAttempts = 120; // ~72s max gentle polling
  const timer = setInterval(async () => {
    if (stopped) {
      clearInterval(timer);
      return;
    }
    attempts++;
    const res = await callHostAsync("file.read", { jobId });
    if (stopped) return;
    if (!res.ok || !res.value) {
      if (attempts >= maxAttempts) {
        stopped = true;
        clearInterval(timer);
        await callHostAsync("file.cancel", { jobId });
        if (onSettled) onSettled("timeout", "保存等待超时");
      }
      return;
    }
    const state = res.value.state;
    if (state === "done" || state === "cancelled" || state === "error" || state === "timeout") {
      stopped = true;
      clearInterval(timer);
      if (onSettled) onSettled(state, res.value.error || null);
    } else if (attempts >= maxAttempts) {
      stopped = true;
      clearInterval(timer);
      await callHostAsync("file.cancel", { jobId });
      if (onSettled) onSettled("timeout", "保存等待超时");
    }
  }, 600);

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

async function applyLayerStyle(layerIndex, safeOpacity, safeColorLabel, blendMode = "normal") {
  // Best-effort reference styling; never fail after pixels already landed
  if (blendMode && blendMode !== "normal") {
    await callHostAsync("layers.setBlendMode", { index: layerIndex, mode: blendMode });
  }
  if (safeOpacity < 0.999) {
    await callHostAsync("layers.setOpacity", { index: layerIndex, opacity: safeOpacity });
  }
  if (safeColorLabel > 0) {
    await callHostAsync("layers.setColorLabel", { index: layerIndex, label: safeColorLabel });
  }
}

async function cleanupEmptyLayer(layerIndex) {
  if (typeof layerIndex !== "number" || layerIndex < 0) return;
  await callHostAsync("layers.remove", { index: layerIndex });
}

async function writeCanvasToLayer({ canvas, layerIndex, rect, docCanPixelWrite, onProgress }) {
  if (stampImageSupported !== false) {
    const stampBase64 = await encodeStampImageBase64Async(canvas);
    const stampRes = await callHostAsync("layers.stampImage", {
      index: layerIndex,
      x: rect.x,
      y: rect.y,
      data: stampBase64
    });
    if (stampRes.ok) {
      stampImageSupported = true;
      return {
        ok: true,
        mode: "stampImage",
        layerIndex: stampRes.value && typeof stampRes.value.index === "number" ? stampRes.value.index : layerIndex,
        width: (stampRes.value && stampRes.value.width) || rect.width,
        height: (stampRes.value && stampRes.value.height) || rect.height
      };
    }
    if (isUnknownMethodError(stampRes.error)) {
      stampImageSupported = false;
    } else {
      return { ok: false, error: stampRes.error || "layers.stampImage 失败" };
    }
  }

  if (!docCanPixelWrite) {
    return { ok: false, legacyTooLarge: true, error: "当前宿主不支持 >4M 直写" };
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, rect.width, rect.height).data;
  const cols = Math.ceil(rect.width / SAFE_TILE_EDGE);
  const rows = Math.ceil(rect.height / SAFE_TILE_EDGE);
  const totalTiles = cols * rows;
  let tilesProcessed = 0;
  let tilesWritten = 0;

  for (let ty = 0; ty < rect.height; ty += SAFE_TILE_EDGE) {
    const th = Math.min(SAFE_TILE_EDGE, rect.height - ty);
    for (let tx = 0; tx < rect.width; tx += SAFE_TILE_EDGE) {
      const tw = Math.min(SAFE_TILE_EDGE, rect.width - tx);
      tilesProcessed++;

      const tile = straightRgbaToPremulTile(imgData, rect.width, tx, ty, tw, th);
      if (!tile.hasPixels) continue;

      if (onProgress) onProgress(`正在写入像素块 (${tilesProcessed}/${totalTiles})...`);
      const b64 = bytesToBase64(tile.bytes);
      const writeRes = await callHostAsync("pixels.write", {
        index: layerIndex,
        x: rect.x + tx,
        y: rect.y + ty,
        width: tw,
        height: th,
        data: b64
      });
      if (!writeRes.ok) {
        return {
          ok: false,
          tilesWritten,
          error: `pixels.write 失败 (${tx},${ty}): ${writeRes.error || "unknown"}`
        };
      }
      tilesWritten++;
    }
  }
  return { ok: true, mode: "pixelsWrite", layerIndex, tilesWritten, width: rect.width, height: rect.height };
}

export async function executeSmartStamp({
  scene,
  viewportAspect,
  zoomMul = 1.0,
  layerName,
  opacity,
  colorLabel,
  autoTransform,
  includeGrid,
  sobelInk = false,
  exportLongEdge,
  modelId,
  panelId = "studio",
  onProgress
}) {
  const doc = await queryDocumentStatus();
  if (!doc.ok) {
    return { ok: false, error: doc.error || "无法读取当前画布信息" };
  }

  const safeLayerName = (String(layerName || "").trim() || "3D参考图层").slice(0, 48);
  const safeOpacity = Math.max(0.05, Math.min(1, Number(opacity) || 0.75));
  const safeColorLabel = Math.max(0, Math.min(8, Math.round(Number(colorLabel) || 0)));

  // Fast path: older host without `layers.stampImage` AND canvas > 4M px -> transparent PNG fallback
  if (!doc.canPixelWrite && stampImageSupported === false) {
    const res = await exportTransparentPng({
      scene,
      viewportAspect,
      zoomMul,
      exportLongEdge,
      includeGrid,
      sobelInk,
      modelId,
      onProgress
    });
    if (res.ok) res.fallbackReason = "legacy_host_4m";
    return res;
  }

  const rect = computeStampRect(doc.width, doc.height, viewportAspect, exportLongEdge || 1536);

  if (onProgress) onProgress(`正在离屏渲染 ${rect.width}×${rect.height}...`);
  const offscreen = scene.captureTransparentCanvas(rect.width, rect.height, !!includeGrid, {
    zoomMul,
    sobelInk: !!sobelInk
  });

  if (onProgress) onProgress("正在新建参考图层...");
  const createRes = await callHostAsync("layers.create", { name: safeLayerName });
  if (!createRes.ok || !createRes.value || typeof createRes.value.index !== "number") {
    return { ok: false, error: createRes.error || "layers.create 失败" };
  }
  const layerIndex = createRes.value.index;

  if (onProgress) onProgress("正在合成参考图层...");
  const writeRes = await writeCanvasToLayer({
    canvas: offscreen,
    layerIndex,
    rect,
    docCanPixelWrite: doc.canPixelWrite,
    onProgress
  });

  if (!writeRes.ok) {
    if (writeRes.legacyTooLarge) {
      await cleanupEmptyLayer(layerIndex);
      const pngBase64 = await canvasToPngBase64Async(offscreen);
      const suggestedName = makeSuggestedPngName(modelId);
      if (onProgress) onProgress("当前宿主不支持 >4M 直写，正在保存透明 PNG...");
      const saveRes = await callHostAsync("file.save", {
        name: suggestedName,
        mimeType: "image/png",
        data: pngBase64
      });
      if (!saveRes.ok || !saveRes.value) {
        return { ok: false, error: saveRes.error || "file.save 失败" };
      }
      return {
        ok: true,
        mode: "pngExport",
        fallbackReason: "legacy_host_4m",
        jobId: saveRes.value.jobId,
        name: saveRes.value.name || suggestedName,
        width: rect.width,
        height: rect.height
      };
    }
    if (!writeRes.tilesWritten) await cleanupEmptyLayer(layerIndex);
    return { ok: false, error: writeRes.error };
  }

  await applyLayerStyle(writeRes.layerIndex, safeOpacity, safeColorLabel, "normal");
  await finalizePostStamp(autoTransform, panelId, "chi3d 已落图，可用原生变换框摆位");
  return writeRes;
}

/**
 * Studio Multi-Pass Layer-Group Stamping (REVP Native):
 * Renders separated passes (Ground Shadow, Base Clay, Cel Shadow, Rim Highlight, Sobel Ink),
 * stamps each into its own layer with proper Blend Mode & Opacity, and groups them via `layers.group`.
 */
export async function executeMultiPassStamp({
  scene,
  viewportAspect,
  zoomMul = 1.0,
  layerName,
  opacity,
  colorLabel,
  autoTransform,
  includeGrid,
  exportLongEdge,
  passes = ["groundShadow", "base", "shadow", "rim", "lineart"],
  panelId = "studio",
  onProgress
}) {
  const doc = await queryDocumentStatus();
  if (!doc.ok) {
    return { ok: false, error: doc.error || "无法读取当前画布信息" };
  }
  if (!doc.canDirectWrite) {
    return { ok: false, error: "当前画布或宿主版本不支持多通道图层直写，请切换单层或导出透明 PNG" };
  }

  const activeSet = new Set(Array.isArray(passes) && passes.length > 0 ? passes : ["base", "lineart"]);
  const orderedDefs = MULTI_PASS_DEFS.filter((d) => activeSet.has(d.id));
  if (orderedDefs.length === 0) {
    return { ok: false, error: "请至少勾选一个输出通道" };
  }

  const safeGroupName = (String(layerName || "").trim() || "3D参考组").slice(0, 36);
  const safeBaseOpacity = Math.max(0.05, Math.min(1, Number(opacity) || 0.85));
  const safeBaseColor = Math.max(0, Math.min(8, Math.round(Number(colorLabel) || 0)));
  const rect = computeStampRect(doc.width, doc.height, viewportAspect, exportLongEdge || 1536);

  if (onProgress) onProgress(`正在离屏渲染 ${orderedDefs.length} 个通道 (${rect.width}×${rect.height})...`);
  const renderedMap = scene.captureMultiPassCanvases(rect.width, rect.height, !!includeGrid, {
    zoomMul,
    passes: orderedDefs.map((d) => d.id)
  });

  const createdIndices = [];
  for (let i = 0; i < orderedDefs.length; i++) {
    const def = orderedDefs[i];
    const passCanvas = renderedMap && renderedMap[def.id];
    if (!passCanvas) continue;

    if (onProgress) onProgress(`正在写入通道 ${i + 1}/${orderedDefs.length}：${def.label}...`);
    const createRes = await callHostAsync("layers.create", {
      name: `${safeGroupName}_${def.label}`.slice(0, 48)
    });
    if (!createRes.ok || !createRes.value || typeof createRes.value.index !== "number") {
      return { ok: false, error: createRes.error || `新建 ${def.label} 图层失败` };
    }
    const layerIdx = createRes.value.index;

    const writeRes = await writeCanvasToLayer({
      canvas: passCanvas,
      layerIndex: layerIdx,
      rect,
      docCanPixelWrite: doc.canPixelWrite,
      onProgress
    });
    if (!writeRes.ok) {
      await cleanupEmptyLayer(layerIdx);
      return { ok: false, error: `${def.label} 写入失败：${writeRes.error}` };
    }

    const passOpacity = def.defaultOpacity !== null ? def.defaultOpacity : safeBaseOpacity;
    const passColor = def.colorLabel !== null ? def.colorLabel : safeBaseColor;
    await applyLayerStyle(writeRes.layerIndex, passOpacity, passColor, def.blendMode);
    createdIndices.push(writeRes.layerIndex);
  }

  if (createdIndices.length === 0) {
    return { ok: false, error: "未生成有效通道图像" };
  }

  let grouped = false;
  if (createdIndices.length > 1) {
    if (onProgress) onProgress("正在打组整理多通道图层...");
    const grpRes = await callHostAsync("layers.group", {
      indices: createdIndices,
      name: safeGroupName
    });
    grouped = Boolean(grpRes && grpRes.ok);
  }

  await finalizePostStamp(
    autoTransform,
    panelId,
    grouped
      ? `chi3d 已生成「${safeGroupName}」${createdIndices.length} 通道图层组`
      : `chi3d 已写入 ${createdIndices.length} 个分通道参考图层`
  );

  return {
    ok: true,
    mode: "multiPass",
    layerIndices: createdIndices,
    passCount: createdIndices.length,
    grouped,
    width: rect.width,
    height: rect.height
  };
}

async function finalizePostStamp(autoTransform, panelId, toastMessage) {
  if (autoTransform) {
    await callHostAsync("tool.select", { tool: "transform" });
    await callHostAsync("ui.toast", { message: toastMessage });
    const collapseRes = await callHostAsync("panel.setBounds", { id: panelId, collapsed: true });
    if (!collapseRes.ok && typeof window !== "undefined" && window.reverie && typeof window.reverie.closePanel === "function") {
      window.reverie.closePanel();
    }
  } else {
    await callHostAsync("ui.toast", { message: toastMessage || "chi3d 已写入新参考图层" });
  }
}
