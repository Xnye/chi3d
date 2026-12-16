// chi3d (xnye.chi3d) - Smart stamping & transparent PNG export pipeline.
// 1. Primary path (ReveriePaint #316 / commit 4aa8ff78):
//    `layers.create` -> `layers.stampImage({ index, x, y, data })` (PNG/WebP <= 2048x2048, <= 16 MiB,
//    no document pixel cap) -> reference layer props -> `tool.select("transform")`
// 2. Legacy host fallback (unknown method: layers.stampImage):
//    - docPixels <= 4,194,304: tiled premultiplied RGBA8 `pixels.write` on the created layer
//    - docPixels > 4,194,304: remove empty layer and gracefully export transparent PNG via `file.save`
// 3. Direct transparent PNG download via `file.save` (or browser download in standalone preview)

export const PIXEL_DOC_MAX = 4 * 1024 * 1024;    // 4,194,304 px (2048x2048 legacy pixels.write cap)
export const PIXEL_REGION_MAX = 1024 * 1024;     // 1,048,576 px (1024x1024)
export const SAFE_TILE_EDGE = 768;               // 589,824 px per tile (fast over WebView bridge)
export const STAMP_IMAGE_MAX_EDGE = 2048;        // Host layers.stampImage max edge (width & height <= 2048)
export const STAMP_IMAGE_MAX_BYTES = 16 * 1024 * 1024; // Host layers.stampImage max encoded bytes (16 MiB)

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

export function bytesToBase64(bytes) {
  const chunkSize = 16384;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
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
// Respects both the document bounds and the host `layers.stampImage` 2048x2048 edge cap.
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

function canvasToPngBase64(canvas) {
  return stripDataUrlPrefix(canvas.toDataURL("image/png"));
}

// Encode transparent canvas as raw Base64 PNG (falls back to WebP only if PNG ever exceeds 16 MiB)
function encodeStampImageBase64(canvas) {
  const pngBase64 = canvasToPngBase64(canvas);
  const approxBytes = Math.ceil((pngBase64.length * 3) / 4);
  if (approxBytes <= STAMP_IMAGE_MAX_BYTES) {
    return pngBase64;
  }
  const webpUrl = canvas.toDataURL("image/webp", 0.92);
  if (webpUrl.startsWith("data:image/webp;base64,")) {
    return stripDataUrlPrefix(webpUrl);
  }
  return pngBase64;
}

function makeSuggestedPngName(modelLabel) {
  const safe = String(modelLabel || "ref").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "ref";
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `chi3d_${safe}_${stamp}.png`;
}

async function callHostAsync(method, args) {
  if (!window.reverie || typeof window.reverie.invokeAsync !== "function") {
    return { ok: false, error: "host bridge unavailable (preview mode)" };
  }
  try {
    const res = await window.reverie.invokeAsync(method, args || {});
    return res || { ok: false, error: "empty host response" };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

// Side-effect-free probe for `layers.stampImage` (ReveriePaint #316 / commit 4aa8ff78).
// Passing `{ x: "probe" }` fails argument validation BEFORE any engine/layer/bitmap work on hosts
// that support it ("x must be a number"), and fails method lookup ("unknown method") on older hosts.
export async function probeStampImageSupport(force = false) {
  if (!force && stampImageSupported !== null) {
    return stampImageSupported;
  }
  if (!window.reverie || typeof window.reverie.invokeAsync !== "function") {
    return null;
  }
  const res = await callHostAsync("layers.stampImage", { x: "probe" });
  if (res.ok) {
    stampImageSupported = true;
  } else if (isUnknownMethodError(res.error)) {
    stampImageSupported = false;
  } else if (isPermissionError(res.error)) {
    // Keep null so we don't misclassify a transient permission denial as missing API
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

export async function exportTransparentPng({ scene, viewportAspect, exportLongEdge, includeGrid, modelId, onProgress }) {
  const { width, height } = computeExportSize(viewportAspect, exportLongEdge || 1536);
  if (onProgress) onProgress(`正在离屏渲染 ${width}×${height} 透明 PNG...`);

  const offscreen = scene.captureTransparentCanvas(width, height, !!includeGrid);
  const pngBase64 = canvasToPngBase64(offscreen);
  const suggestedName = makeSuggestedPngName(modelId);

  if (!window.reverie || typeof window.reverie.invokeAsync !== "function") {
    // Browser preview fallback: trigger local download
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

export async function pollFileSaveStatus(jobId, onSettled) {
  if (!jobId) return;
  let attempts = 0;
  const maxAttempts = 120; // ~72s max gentle polling
  const timer = setInterval(async () => {
    attempts++;
    const res = await callHostAsync("file.read", { jobId });
    if (!res.ok || !res.value) {
      if (attempts >= maxAttempts) clearInterval(timer);
      return;
    }
    const state = res.value.state;
    if (state === "done" || state === "cancelled" || state === "error" || state === "timeout") {
      clearInterval(timer);
      if (onSettled) onSettled(state, res.value.error || null);
    } else if (attempts >= maxAttempts) {
      clearInterval(timer);
    }
  }, 600);
}

async function applyLayerStyle(layerIndex, safeOpacity, safeColorLabel) {
  // Best-effort reference styling; never fail after pixels already landed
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

export async function executeSmartStamp({
  scene,
  viewportAspect,
  layerName,
  opacity,
  colorLabel,
  autoTransform,
  includeGrid,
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
      exportLongEdge,
      includeGrid,
      modelId,
      onProgress
    });
    if (res.ok) res.fallbackReason = "legacy_host_4m";
    return res;
  }

  // Compute centered stamp rect (width & height strictly <= 2048, intersecting canvas)
  const rect = computeStampRect(doc.width, doc.height, viewportAspect, exportLongEdge || 1536);

  if (onProgress) onProgress(`正在离屏渲染 ${rect.width}×${rect.height}...`);
  const offscreen = scene.captureTransparentCanvas(rect.width, rect.height, !!includeGrid);

  // Create fresh editable raster layer first (layers.stampImage composites onto an existing layer)
  if (onProgress) onProgress("正在新建参考图层...");
  const createRes = await callHostAsync("layers.create", { name: safeLayerName });
  if (!createRes.ok || !createRes.value || typeof createRes.value.index !== "number") {
    return { ok: false, error: createRes.error || "layers.create 失败" };
  }
  const layerIndex = createRes.value.index;

  let cachedStampBase64 = null;

  // ---- Branch 1: Primary `layers.stampImage` (ReveriePaint #316, no 4M document pixel cap) ----
  if (stampImageSupported !== false) {
    cachedStampBase64 = encodeStampImageBase64(offscreen);
    if (onProgress) onProgress("正在合成图层 (stampImage)...");
    const stampRes = await callHostAsync("layers.stampImage", {
      index: layerIndex,
      x: rect.x,
      y: rect.y,
      data: cachedStampBase64
    });

    if (stampRes.ok) {
      stampImageSupported = true;
      await applyLayerStyle(layerIndex, safeOpacity, safeColorLabel);
      await finalizePostStamp(autoTransform, panelId, "chi3d 已落图，可用原生变换框摆位");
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
      await cleanupEmptyLayer(layerIndex);
      return { ok: false, error: stampRes.error || "layers.stampImage 失败" };
    }
  }

  // ---- Branch 2: Legacy host (> 4M px canvas) -> remove empty layer & save transparent PNG ----
  if (!doc.canPixelWrite) {
    await cleanupEmptyLayer(layerIndex);
    const pngBase64 = canvasToPngBase64(offscreen);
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

  // ---- Branch 3: Legacy host (<= 4M px canvas) -> tiled premultiplied RGBA8 `pixels.write` ----
  const ctx = offscreen.getContext("2d", { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, rect.width, rect.height).data;

  // Tile write (each tile <= 768x768 = 589,824 px <= 1,048,576 limit), skipping empty transparent tiles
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

      if (onProgress) {
        onProgress(`正在写入像素块 (${tilesProcessed}/${totalTiles})...`);
      }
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
        if (tilesWritten === 0) await cleanupEmptyLayer(layerIndex);
        return {
          ok: false,
          error: `pixels.write 失败 (${tx},${ty}): ${writeRes.error || "unknown"}`
        };
      }
      tilesWritten++;
    }
  }

  await applyLayerStyle(layerIndex, safeOpacity, safeColorLabel);
  await finalizePostStamp(autoTransform, panelId, "chi3d 已落图，可用原生变换框摆位");

  return {
    ok: true,
    mode: "pixelsWrite",
    layerIndex,
    tilesWritten,
    width: rect.width,
    height: rect.height
  };
}

async function finalizePostStamp(autoTransform, panelId, toastMessage) {
  if (autoTransform) {
    await callHostAsync("tool.select", { tool: "transform" });
    await callHostAsync("ui.toast", { message: toastMessage });
    // Collapse panel smoothly so user sees the transform handles immediately
    const collapseRes = await callHostAsync("panel.setBounds", { id: panelId, collapsed: true });
    if (!collapseRes.ok && window.reverie && typeof window.reverie.closePanel === "function") {
      window.reverie.closePanel();
    }
  } else {
    await callHostAsync("ui.toast", { message: "chi3d 已写入新参考图层" });
  }
}
