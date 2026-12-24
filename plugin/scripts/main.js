// chi3d (xnye.chi3d) v1.0.0 - QuickJS host entrypoint
// Opens the sandboxed Three.js WebView studio panel and supports quick + stylus hold-peek actions.

var PANEL_ID = "studio";
var STATE_KEY = "chi3d_state_v1";
var WORKSHOP_BOUNDS = { width: 340, height: 480 };
var REF_BOUNDS = { width: 220, height: 260 };
var STORE_SAFE_UTF8_BYTES = 7800;

var peekWasOpen = false;
var peekWasCollapsed = false;

function utf8ByteLen(str) {
  var bytes = 0;
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

function resolveModeBounds(saved, mode) {
  var isRef = mode === "reference";
  var def = isRef ? REF_BOUNDS : WORKSHOP_BOUNDS;
  var src = saved && (isRef ? saved.refBounds : saved.workshopBounds);
  var minW = isRef ? 150 : 280;
  var maxW = isRef ? 480 : 560;
  var minH = isRef ? 160 : 360;
  var maxH = isRef ? 580 : 640;
  var w = src && typeof src.width === "number" ? src.width : def.width;
  var h = src && typeof src.height === "number" ? src.height : def.height;
  return {
    width: Math.round(Math.max(minW, Math.min(maxW, w))),
    height: Math.round(Math.max(minH, Math.min(maxH, h)))
  };
}

function callHost(method, args) {
  try {
    var raw = host.invoke(method, args || {});
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (e) {
    host.log("[chi3d] host invoke error:", method, String(e));
    return { ok: false, error: String(e) };
  }
}

function readSavedState() {
  var res = callHost("store.get", { key: STATE_KEY });
  if (!res.ok || !res.value || typeof res.value.value !== "string" || !res.value.value) {
    return null;
  }
  try {
    return JSON.parse(res.value.value);
  } catch (_) {
    return null;
  }
}

function writeSavedState(state) {
  try {
    var text = JSON.stringify(state);
    if (utf8ByteLen(text) > STORE_SAFE_UTF8_BYTES) return false;
    var res = callHost("store.set", { key: STATE_KEY, value: text });
    return !!(res && res.ok);
  } catch (_) {
    return false;
  }
}

function setCompactStatus(mode) {
  callHost("panel.setStatus", {
    id: PANEL_ID,
    text: "chi3d",
    subText: mode === "reference" ? "参考" : "3D",
    color: "#7299B8"
  });
}

function openStudioWithMode(mode, saved) {
  var target = resolveModeBounds(saved, mode);
  var res = callHost("panel.open", {
    id: PANEL_ID,
    width: target.width,
    height: target.height,
    collapsed: false
  });
  if (!res.ok) {
    callHost("ui.toast", { message: "chi3d 面板打开失败: " + (res.error || "unknown") });
    return { ok: false, error: res.error || "panel.open failed" };
  }
  setCompactStatus(mode);
  return { ok: true, mode: mode };
}

function actionOpenStudio() {
  var saved = readSavedState();
  var mode = saved && saved.uiMode === "reference" ? "reference" : "workshop";
  return openStudioWithMode(mode, saved);
}

function actionToggleRefMode() {
  var saved = readSavedState() || {};
  var nextMode = saved.uiMode === "reference" ? "workshop" : "reference";
  saved.uiMode = nextMode;
  writeSavedState(saved);

  var boundsRes = callHost("panel.getBounds", { id: PANEL_ID });
  var target = resolveModeBounds(saved, nextMode);
  if (boundsRes.ok && boundsRes.value && boundsRes.value.open) {
    callHost("panel.setBounds", {
      id: PANEL_ID,
      width: target.width,
      height: target.height,
      collapsed: false,
      persist: true
    });
    setCompactStatus(nextMode);
    callHost("ui.toast", {
      message: nextMode === "reference" ? "chi3d：已切换为纯参考小窗" : "chi3d：已展开摆拍工坊"
    });
    return { ok: true, mode: nextMode };
  }
  return openStudioWithMode(nextMode, saved);
}

// Stylus side-button / shortcut Hold-to-Peek: opens compact reference at cursor, hides on release
function actionPeekRefStart() {
  var saved = readSavedState();
  var boundsRes = callHost("panel.getBounds", { id: PANEL_ID });
  peekWasOpen = !!(boundsRes.ok && boundsRes.value && boundsRes.value.open);
  peekWasCollapsed = !!(boundsRes.ok && boundsRes.value && boundsRes.value.collapsed);
  var target = resolveModeBounds(saved, "reference");

  var res = callHost("panel.open", {
    id: PANEL_ID,
    anchor: "cursor",
    width: target.width,
    height: target.height,
    collapsed: false,
    persist: false
  });
  if (res.ok) {
    setCompactStatus("reference");
  }
  return { ok: !!res.ok, peeking: true };
}

function actionPeekRefEnd() {
  if (!peekWasOpen) {
    callHost("panel.close", { id: PANEL_ID });
  } else if (peekWasCollapsed) {
    callHost("panel.setBounds", { id: PANEL_ID, collapsed: true, persist: false });
  }
  return { ok: true, peeking: false };
}

function main() {
  return actionOpenStudio();
}
