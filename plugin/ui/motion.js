// chi3d (xnye.chi3d) - Lean GPU-Composited Interruptible 2D UI Motion Controller
// Strictly compositor-only (transform / opacity via WAAPI FLIP), batched read/write rAF,
// shared ResizeObserver, zero forced reflows, and minimal GPU layer count.

const REDUCED_MOTION =
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const EASE_EXPO = "cubic-bezier(0.08, 0.94, 0.16, 1)";
const EASE_SNAPPY = "cubic-bezier(0.1, 0.96, 0.2, 1)";
const SUPPORTS_WAAPI =
  typeof Element !== "undefined" && typeof Element.prototype.animate === "function";

const activeAnims = new WeakMap();
const activeGroupAnims = new Map();

function playAnim(el, keyframes, options, groupKey = null) {
  if (!el || REDUCED_MOTION || !SUPPORTS_WAAPI) return null;

  const prev = activeAnims.get(el);
  if (prev) {
    try { prev.cancel(); } catch (_) {}
  }

  const anim = el.animate(keyframes, {
    easing: EASE_EXPO,
    fill: "backwards",
    ...options
  });
  activeAnims.set(el, anim);

  if (groupKey) {
    let set = activeGroupAnims.get(groupKey);
    if (!set) {
      set = new Set();
      activeGroupAnims.set(groupKey, set);
    }
    set.add(anim);
    const cleanup = () => {
      if (activeAnims.get(el) === anim) activeAnims.delete(el);
      set.delete(anim);
    };
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  } else {
    const cleanup = () => {
      if (activeAnims.get(el) === anim) activeAnims.delete(el);
    };
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  }

  return anim;
}

function cancelGroup(groupKey) {
  const set = activeGroupAnims.get(groupKey);
  if (!set || set.size === 0) return;
  for (const anim of Array.from(set)) {
    try { anim.cancel(); } catch (_) {}
  }
  set.clear();
}

// ============================================================
// 1. GPU-ONLY FLIP SLIDING GLIDER PILLS (Batched Read -> Write)
// ============================================================

// Declarative glider auto-discovery: every [data-glider] container shares one controller
const gliderControllers = [];
const containerToGlider = new WeakMap();
const dirtyGliders = new Set();
let gliderFlushRaf = 0;

function sameRect(a, b) {
  if (!a || !b) return false;
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.w - b.w) < 0.5 &&
    Math.abs(a.h - b.h) < 0.5
  );
}

function scheduleGliderSync(ctrl, animate) {
  if (!ctrl) return;
  if (animate) ctrl.pendingAnimate = true;
  dirtyGliders.add(ctrl);
  if (!gliderFlushRaf) {
    gliderFlushRaf = requestAnimationFrame(flushDirtyGliders);
  }
}

function syncGlidersIn(rootEl, animate = false) {
  for (let i = 0; i < gliderControllers.length; i++) {
    const ctrl = gliderControllers[i];
    if (!rootEl || rootEl.contains(ctrl.container)) {
      scheduleGliderSync(ctrl, animate);
    }
  }
}

function isLayoutSuspended() {
  const cl = document.body.classList;
  return cl.contains("window-resizing") || cl.contains("host-collapsed");
}

function flushDirtyGliders() {
  gliderFlushRaf = 0;
  if (dirtyGliders.size === 0) return;
  if (isLayoutSuspended()) return;

  const batch = Array.from(dirtyGliders);
  dirtyGliders.clear();

  const motionReady = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;

  // PHASE 1: Pure DOM reads (zero interleaved writes -> zero forced reflows)
  const plans = [];
  for (let i = 0; i < batch.length; i++) {
    const ctrl = batch[i];
    const animate = ctrl.pendingAnimate;
    ctrl.pendingAnimate = false;

    const { container } = ctrl;
    const cw = container.offsetWidth;
    const ch = container.offsetHeight;
    if (cw === 0 || ch === 0) {
      ctrl.wasHidden = true;
      continue;
    }

    const active = container.querySelector(":scope > button.active");
    const existingGlider = container.querySelector(":scope > .seg-glider");

    // Capture live mid-flight visual rect if a WAAPI animation is currently running
    let liveRect = ctrl.midFlightRect;
    ctrl.midFlightRect = null;
    if (!liveRect && existingGlider && activeAnims.has(existingGlider)) {
      const cBox = container.getBoundingClientRect();
      const gBox = existingGlider.getBoundingClientRect();
      if (gBox.width > 0 && gBox.height > 0) {
        liveRect = {
          x: gBox.left - cBox.left - container.clientLeft + container.scrollLeft,
          y: gBox.top - cBox.top - container.clientTop + container.scrollTop,
          w: gBox.width,
          h: gBox.height
        };
      }
    }

    if (!active || active.offsetWidth === 0) {
      plans.push({ ctrl, existingGlider, active: null, nextRect: null, liveRect: null, animate });
      continue;
    }

    const nextRect = {
      x: active.offsetLeft,
      y: active.offsetTop,
      w: active.offsetWidth,
      h: active.offsetHeight
    };
    plans.push({ ctrl, existingGlider, active, nextRect, liveRect, animate });
  }

  // PHASE 2: Pure DOM writes + GPU-composited FLIP WAAPI animations
  for (let i = 0; i < plans.length; i++) {
    const { ctrl, existingGlider, nextRect, liveRect, animate } = plans[i];
    const { container } = ctrl;

    let glider = existingGlider;
    if (!glider) {
      glider = document.createElement("span");
      glider.className = "seg-glider";
      glider.setAttribute("aria-hidden", "true");
      ctrl.isInternalMutation = true;
      container.prepend(glider);
      ctrl.isInternalMutation = false;
    }

    if (!nextRect) {
      const prevAnim = activeAnims.get(glider);
      if (prevAnim) {
        try { prevAnim.cancel(); } catch (_) {}
      }
      glider.style.setProperty("--go", "0");
      ctrl.hadActive = false;
      continue;
    }

    const startRect = liveRect || ctrl.lastRect;
    const rectUnchanged = !!existingGlider && ctrl.hadActive && !ctrl.wasHidden && !liveRect && sameRect(ctrl.lastRect, nextRect);
    if (rectUnchanged) {
      continue;
    }

    const shouldGlide =
      animate &&
      motionReady &&
      SUPPORTS_WAAPI &&
      !ctrl.wasHidden &&
      ctrl.hadActive &&
      !!startRect &&
      !sameRect(startRect, nextRect);

    // Apply exact resting layout box once (zero layout animation during flight)
    glider.style.setProperty("--gx", `${nextRect.x}px`);
    glider.style.setProperty("--gy", `${nextRect.y}px`);
    glider.style.setProperty("--gw", `${nextRect.w}px`);
    glider.style.setProperty("--gh", `${nextRect.h}px`);
    glider.style.removeProperty("--go");

    if (shouldGlide) {
      const sx = nextRect.w > 0 ? startRect.w / nextRect.w : 1;
      const sy = nextRect.h > 0 ? startRect.h / nextRect.h : 1;
      playAnim(
        glider,
        [
          { transform: `translate3d(${startRect.x}px, ${startRect.y}px, 0) scale(${sx}, ${sy})` },
          { transform: `translate3d(${nextRect.x}px, ${nextRect.y}px, 0) scale(1, 1)` }
        ],
        { duration: 340, easing: EASE_EXPO, fill: "none" }
      );
    } else if (!ctrl.hadActive && animate && motionReady && SUPPORTS_WAAPI && !ctrl.wasHidden) {
      playAnim(
        glider,
        [
          { opacity: 0, transform: `translate3d(${nextRect.x}px, ${nextRect.y}px, 0) scale(0.88)` },
          { opacity: 1, transform: `translate3d(${nextRect.x}px, ${nextRect.y}px, 0) scale(1)` }
        ],
        { duration: 240, easing: EASE_EXPO, fill: "none" }
      );
    } else {
      const prevAnim = activeAnims.get(glider);
      if (prevAnim) {
        try { prevAnim.cancel(); } catch (_) {}
      }
    }

    ctrl.lastRect = nextRect;
    ctrl.wasHidden = false;
    ctrl.hadActive = true;
  }
}

const sharedResizeObserver =
  typeof ResizeObserver === "function"
    ? new ResizeObserver((entries) => {
        if (isLayoutSuspended()) return;
        for (let i = 0; i < entries.length; i++) {
          const ctrl = containerToGlider.get(entries[i].target);
          if (ctrl) scheduleGliderSync(ctrl, false);
        }
      })
    : null;

function attachGlider(container) {
  if (!container) return;
  container.classList.add("has-glider");

  const ctrl = {
    container,
    lastRect: null,
    midFlightRect: null,
    wasHidden: true,
    hadActive: false,
    isInternalMutation: false,
    pendingAnimate: false
  };

  // Capture live mid-flight rect before click handler may rebuild innerHTML
  container.addEventListener(
    "click",
    () => {
      const g = container.querySelector(":scope > .seg-glider");
      if (!g || !activeAnims.has(g)) return;
      const cBox = container.getBoundingClientRect();
      const gBox = g.getBoundingClientRect();
      if (gBox.width > 0 && gBox.height > 0) {
        ctrl.midFlightRect = {
          x: gBox.left - cBox.left - container.clientLeft + container.scrollLeft,
          y: gBox.top - cBox.top - container.clientTop + container.scrollTop,
          w: gBox.width,
          h: gBox.height
        };
      }
    },
    true
  );

  container.addEventListener("click", () => {
    scheduleGliderSync(ctrl, true);
  });

  const mo = new MutationObserver((mutations) => {
    if (ctrl.isInternalMutation) return;
    for (let i = 0; i < mutations.length; i++) {
      const t = mutations[i].target;
      if (t && t.classList && t.classList.contains("seg-glider")) continue;
      scheduleGliderSync(ctrl, true);
      return;
    }
  });

  mo.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"]
  });

  containerToGlider.set(container, ctrl);
  if (sharedResizeObserver) {
    sharedResizeObserver.observe(container);
  }

  gliderControllers.push(ctrl);
  scheduleGliderSync(ctrl, false);
}

function initGliders() {
  document.querySelectorAll("[data-glider]").forEach((container) => {
    attachGlider(container);
  });
}

// ============================================================
// 2. OVERLAY OPEN / CLOSE STATE BRIDGES
// ============================================================

function initOverlayBridges() {
  const jointBar = document.getElementById("hudJointBar");
  const jointName = document.getElementById("hudJointName");
  const jointDot = jointBar ? jointBar.querySelector(".joint-dot") : null;
  if (jointBar) {
    let wasOpen = false;
    const syncJointBar = () => {
      const open = jointBar.style.display !== "none";
      jointBar.classList.toggle("is-open", open);
      wasOpen = open;
    };
    const moBar = new MutationObserver(syncJointBar);
    moBar.observe(jointBar, { attributes: true, attributeFilter: ["style"] });
    syncJointBar();

    if (jointName) {
      let lastName = jointName.textContent;
      const moName = new MutationObserver(() => {
        const nextName = jointName.textContent;
        if (wasOpen && nextName && nextName !== lastName) {
          if (jointDot) {
            playAnim(
              jointDot,
              [
                { transform: "scale(0.65)" },
                { transform: "scale(1.38)", offset: 0.3 },
                { transform: "scale(1)" }
              ],
              { duration: 320, easing: EASE_EXPO }
            );
          }
          playAnim(
            jointName,
            [
              { opacity: 0.4, transform: "translate3d(6px, 0, 0)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)" }
            ],
            { duration: 240, easing: EASE_EXPO }
          );
        }
        lastName = nextName;
      });
      moName.observe(jointName, { childList: true, characterData: true, subtree: true });
    }
  }

  // Pose Morph Tray: slide-in reveal, title/badge switch & slider grid cascade
  const morphTray = document.getElementById("poseMorphTray");
  const morphTitle = document.getElementById("poseMorphTitle");
  const morphCount = document.getElementById("poseMorphCount");
  const morphGrid = document.getElementById("poseMorphGrid");
  if (morphTray) {
    let wasMorphOpen = morphTray.style.display !== "none";
    let morphJustOpenedAt = -999;
    const moMorphVis = new MutationObserver(() => {
      const open = morphTray.style.display !== "none";
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      if (ready && !wasMorphOpen && open) {
        morphJustOpenedAt = performance.now();
        const isCollapsed = morphTray.classList.contains("collapsed");
        if (isCollapsed) {
          playAnim(
            morphTray,
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: 200, easing: EASE_EXPO, fill: "none" }
          );
        } else {
          playAnim(
            morphTray,
            [
              { opacity: 0, transform: "translate3d(0, 14px, 0)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)" }
            ],
            { duration: 260, easing: EASE_EXPO, fill: "none" }
          );
          if (morphGrid) {
            playAnim(
              morphGrid,
              [
                { opacity: 0, transform: "translate3d(0, 6px, 0)" },
                { opacity: 1, transform: "translate3d(0, 0, 0)" }
              ],
              { duration: 240, delay: 25, easing: EASE_EXPO, fill: "backwards" },
              "morph-grid"
            );
          }
        }
      }
      wasMorphOpen = open;
    });
    moMorphVis.observe(morphTray, { attributes: true, attributeFilter: ["style"] });

    if (morphTitle) {
      let lastTitle = morphTitle.textContent || "";
      const moMorphTitle = new MutationObserver(() => {
        const nextTitle = morphTitle.textContent || "";
        const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
        if (ready && wasMorphOpen && (performance.now() - morphJustOpenedAt > 30) && nextTitle && nextTitle !== lastTitle) {
          playAnim(
            morphTitle,
            [
              { opacity: 0.35, transform: "translate3d(6px, 0, 0)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)" }
            ],
            { duration: 220, easing: EASE_EXPO }
          );
        }
        lastTitle = nextTitle;
      });
      moMorphTitle.observe(morphTitle, { childList: true, characterData: true, subtree: true });
    }

    if (morphCount) {
      let lastCount = morphCount.textContent || "";
      const moMorphCount = new MutationObserver(() => {
        const nextCount = morphCount.textContent || "";
        const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
        if (ready && wasMorphOpen && (performance.now() - morphJustOpenedAt > 30) && nextCount && nextCount !== lastCount) {
          playAnim(
            morphCount,
            [
              { transform: "scale(0.72)" },
              { transform: "scale(1.2)", offset: 0.32 },
              { transform: "scale(1)" }
            ],
            { duration: 280, easing: EASE_EXPO }
          );
        }
        lastCount = nextCount;
      });
      moMorphCount.observe(morphCount, { childList: true, characterData: true, subtree: true });
    }

    if (morphGrid) {
      const moMorphGrid = new MutationObserver(() => {
        const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
        if (ready && wasMorphOpen && (performance.now() - morphJustOpenedAt > 30) && !morphTray.classList.contains("collapsed")) {
          runHorizontalCascade([{ el: morphGrid, tier: 0 }], 1, "morph-grid");
        }
      });
      moMorphGrid.observe(morphGrid, { childList: true });
    }
  }
}

// ============================================================
// 3. LEAN INTERRUPTIBLE HORIZONTAL CASCADES (Low Layer Count)
// ============================================================

function runHorizontalCascade(items, dirSign = 1, groupKey = "pane") {
  if (REDUCED_MOTION || !SUPPORTS_WAAPI || !items || items.length === 0) return;

  cancelGroup(groupKey);

  const offsetPx = dirSign >= 0 ? 12 : -12;
  const keyframes = [
    { opacity: 0, transform: `translate3d(${offsetPx}px, 0, 0)` },
    { opacity: 1, transform: "translate3d(0, 0, 0)" }
  ];

  for (let i = 0; i < items.length; i++) {
    const { el, tier } = items[i];
    if (!el) continue;
    const clampedTier = Math.min(3, Math.max(0, tier));
    playAnim(
      el,
      keyframes,
      {
        duration: 220,
        delay: clampedTier * 20,
        easing: EASE_EXPO,
        fill: "backwards"
      },
      groupKey
    );
  }
}

function collectPaneTiers(pane) {
  if (!pane) return [];
  const items = [];
  const id = pane.id;

  if (id === "pane-model") {
    const mGrid = pane.querySelector(".model-grid");
    const cfgSec = pane.querySelector("#mannequinConfigSection");
    const clothCfg = pane.querySelector("#clothConfigSection");
    const primCfg = pane.querySelector("#primitiveConfigSection");
    const extCfg = pane.querySelector("#externalModelSection");
    if (mGrid) items.push({ el: mGrid, tier: 0 });
    if (cfgSec && cfgSec.style.display !== "none") {
      items.push({ el: cfgSec, tier: 1 });
    }
    if (clothCfg && clothCfg.style.display !== "none") {
      items.push({ el: clothCfg, tier: 1 });
    }
    if (primCfg && primCfg.style.display !== "none") {
      items.push({ el: primCfg, tier: 1 });
    }
    if (extCfg && extCfg.style.display !== "none") {
      items.push({ el: extCfg, tier: 1 });
    }
    return items;
  }

  if (id === "pane-light") {
    const bar = pane.querySelector(".sheet-bar");
    if (bar) items.push({ el: bar, tier: 0 });
    const activeSub = pane.querySelector("#renderBody > .render-sub-pane.active");
    if (activeSub) {
      items.push(...collectRenderSubTiers(activeSub, 1));
    }
    return items;
  }

  if (id === "pane-stamp") {
    const bar = pane.querySelector(".sheet-bar");
    const body = pane.querySelector(".stamp-body");
    const footer = pane.querySelector(".stamp-footer");
    if (bar) items.push({ el: bar, tier: 0 });
    if (body) items.push({ el: body, tier: 1 });
    if (footer) items.push({ el: footer, tier: 2 });
    return items;
  }

  if (id === "pane-pose") {
    const bar = pane.querySelector(".sheet-bar");
    if (bar) items.push({ el: bar, tier: 0 });
    const empty = pane.querySelector("#poseNonMannequinHint");
    if (empty && empty.style.display !== "none") {
      items.push({ el: empty, tier: 1 });
      return items;
    }
    const ext = pane.querySelector("#poseExternalSection");
    if (ext && ext.style.display !== "none") {
      items.push({ el: ext, tier: 1 });
      return items;
    }
    const activeSub = pane.querySelector("#poseMannequinSection > .sub-pane.active");
    if (activeSub) {
      items.push(...collectSubPaneTiers(activeSub, 1));
    }
    return items;
  }

  if (pane.classList.contains("sub-pane")) {
    return collectSubPaneTiers(pane, 0);
  }

  if (pane.classList.contains("cloth-sub-pane")) {
    return collectClothSubTiers(pane, 0);
  }

  if (pane.classList.contains("render-sub-pane")) {
    return collectRenderSubTiers(pane, 0);
  }

  return [{ el: pane, tier: 0 }];
}

function collectRenderSubTiers(renderSub, baseTier = 0) {
  const items = [];
  if (!renderSub) return items;
  if (renderSub.id === "renderSub-style") {
    const modeRow = renderSub.querySelector(":scope > .inline-cfg-row");
    const celPanel = renderSub.querySelector("#celConfigPanel");
    const modeCard = renderSub.querySelector("#renderModeCard");
    if (modeRow) items.push({ el: modeRow, tier: baseTier });
    if (celPanel && celPanel.style.display !== "none") {
      items.push({ el: celPanel, tier: baseTier + 1 });
    } else if (modeCard && modeCard.style.display !== "none") {
      items.push({ el: modeCard, tier: baseTier + 1 });
    }
  } else if (renderSub.id === "renderSub-light") {
    const topGrid = renderSub.querySelector(".light-top-grid");
    const sliders = renderSub.querySelector(".light-sliders-grid");
    if (topGrid) items.push({ el: topGrid, tier: baseTier });
    if (sliders) items.push({ el: sliders, tier: baseTier + 1 });
  } else if (renderSub.id === "renderSub-lens") {
    const lens = renderSub.querySelector(".lens-block");
    const presets = renderSub.querySelector(".lens-presets-block");
    const hint = renderSub.querySelector(".lens-hint-row");
    if (lens) items.push({ el: lens, tier: baseTier });
    if (presets) items.push({ el: presets, tier: baseTier + 1 });
    if (hint) items.push({ el: hint, tier: baseTier + 2 });
  } else {
    items.push({ el: renderSub, tier: baseTier });
  }
  return items;
}

function collectClothSubTiers(clothSub, baseTier = 0) {
  const items = [];
  if (!clothSub) return items;
  if (clothSub.id === "clothSub-presets") {
    const grid = clothSub.querySelector("#clothPresetGrid");
    const sliders = clothSub.querySelector("#clothShapeSliders");
    if (grid) items.push({ el: grid, tier: baseTier });
    if (sliders) items.push({ el: sliders, tier: baseTier + 1 });
  } else if (clothSub.id === "clothSub-obstacles") {
    const rows = clothSub.querySelectorAll(":scope > .cloth-obs-row");
    let tier = baseTier;
    rows.forEach((r) => items.push({ el: r, tier: tier++ }));
    const sliders = clothSub.querySelector("#clothObsSliders");
    if (sliders) items.push({ el: sliders, tier: Math.min(3, tier) });
  } else if (clothSub.id === "clothSub-wind") {
    const sliders = clothSub.querySelector("#clothWindSliders");
    if (sliders) items.push({ el: sliders, tier: baseTier });
  } else {
    items.push({ el: clothSub, tier: baseTier });
  }
  return items;
}

function collectSubPaneTiers(subPane, baseTier = 0) {
  const items = [];
  if (subPane.id === "poseSub-presets") {
    const cats = subPane.querySelector(".pose-filter-row") || subPane.querySelector("#poseCatStrip");
    const grid = subPane.querySelector("#posePresetGrid");
    const morph = subPane.querySelector("#poseMorphTray");
    if (cats) items.push({ el: cats, tier: baseTier });
    if (grid) items.push({ el: grid, tier: baseTier + 1 });
    if (morph && morph.style.display !== "none") items.push({ el: morph, tier: baseTier + 2 });
  } else if (subPane.id === "poseSub-extremities") {
    const ctrl = subPane.querySelector(".ext-ctrl-row");
    const cats = subPane.querySelector("#extCatStrip");
    const grid = subPane.querySelector("#extPresetGrid");
    let tier = baseTier;
    if (ctrl && ctrl.style.display !== "none") items.push({ el: ctrl, tier: tier++ });
    if (cats) items.push({ el: cats, tier: tier++ });
    if (grid) items.push({ el: grid, tier: tier });
  } else if (subPane.id === "poseSub-joints") {
    const mapCol = subPane.querySelector(".body-map-col");
    const ctrlCol = subPane.querySelector(".joint-ctrl-col");
    if (mapCol) items.push({ el: mapCol, tier: baseTier });
    if (ctrlCol) items.push({ el: ctrlCol, tier: baseTier + 1 });
  } else if (subPane.id === "poseSub-saved") {
    const head = subPane.querySelector(".saved-head");
    const list = subPane.querySelector("#customPoseList");
    if (head) items.push({ el: head, tier: baseTier });
    if (list) items.push({ el: list, tier: baseTier + 1 });
  } else if (subPane.id === "poseSub-cloth") {
    const activeClothSub = subPane.querySelector(":scope > .cloth-sub-pane.active");
    if (activeClothSub) {
      items.push(...collectClothSubTiers(activeClothSub, baseTier));
    } else {
      items.push({ el: subPane, tier: baseTier });
    }
  } else {
    items.push({ el: subPane, tier: baseTier });
  }
  return items;
}

function initDirectionalGroup(container, paneSelector, groupKey, trackDrawerCollapse = false) {
  if (!container) return;
  const panes = Array.from(container.querySelectorAll(`:scope > ${paneSelector}`));
  if (panes.length === 0) return;

  let prevIndex = panes.findIndex((p) => p.classList.contains("active"));
  let wasCollapsed = trackDrawerCollapse && document.body.classList.contains("drawer-collapsed");

  if (trackDrawerCollapse) {
    const bodyMo = new MutationObserver(() => {
      const nowCollapsed = document.body.classList.contains("drawer-collapsed");
      if (!wasCollapsed && nowCollapsed) {
        cancelGroup(groupKey);
      } else if (wasCollapsed && !nowCollapsed) {
        const activePane = panes.find((p) => p.classList.contains("active"));
        if (activePane) {
          // Defer glider sync past frame 0 so drawer slide launch stays 100% layout-free
          requestAnimationFrame(() => {
            requestAnimationFrame(() => syncGlidersIn(activePane, false));
          });
        }
      }
      wasCollapsed = nowCollapsed;
    });
    bodyMo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }

  const mo = new MutationObserver(() => {
    const nextIndex = panes.findIndex((p) => p.classList.contains("active"));
    if (nextIndex === -1 || nextIndex === prevIndex) return;

    const targetPane = panes[nextIndex];
    if (document.body.classList.contains("motion-ready") && !REDUCED_MOTION) {
      const dirSign = prevIndex === -1 || nextIndex > prevIndex ? 1 : -1;
      runHorizontalCascade(collectPaneTiers(targetPane), dirSign, groupKey);
    }

    prevIndex = nextIndex;
    syncGlidersIn(targetPane, false);
  });

  for (const pane of panes) {
    mo.observe(pane, { attributes: true, attributeFilter: ["class"] });
  }
}

function initDirectionalPanes() {
  initDirectionalGroup(document.getElementById("inspectorSheet"), ".sheet-pane", "main-pane", true);
  initDirectionalGroup(document.getElementById("poseMannequinSection"), ".sub-pane", "pose-sub", false);
  initDirectionalGroup(document.getElementById("poseSub-cloth"), ".cloth-sub-pane", "cloth-sub", false);
  initDirectionalGroup(document.getElementById("renderBody"), ".render-sub-pane", "render-sub", false);
}

// ============================================================
// 4. CATEGORY GRID & JOINT SLIDER REVEALS (Container-Level)
// ============================================================

function initListReveals() {
  const poseGrid = document.getElementById("posePresetGrid");
  const catStrip = document.getElementById("poseCatStrip");

  let lastCatIdx = 0;
  let catDirSign = 1;

  const getActiveIndex = (wrap, selector) => {
    if (!wrap) return 0;
    const btns = wrap.querySelectorAll(`:scope > ${selector}`);
    for (let i = 0; i < btns.length; i++) {
      if (btns[i].classList.contains("active")) return i;
    }
    return 0;
  };

  if (catStrip) {
    lastCatIdx = getActiveIndex(catStrip, ".tab-btn");
    const moCat = new MutationObserver(() => {
      const nextIdx = getActiveIndex(catStrip, ".tab-btn");
      if (nextIdx !== lastCatIdx) {
        catDirSign = nextIdx > lastCatIdx ? 1 : -1;
        lastCatIdx = nextIdx;
      }
    });
    moCat.observe(catStrip, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  if (poseGrid) {
    let lastRenderKey = poseGrid.dataset.renderKey || "";
    let lastFirstText = poseGrid.firstElementChild ? poseGrid.firstElementChild.textContent : "";

    const moGrid = new MutationObserver(() => {
      const renderKey = poseGrid.dataset.renderKey || "";
      const firstText = poseGrid.firstElementChild ? poseGrid.firstElementChild.textContent : "";
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;

      // Ignore trailing progressive chunks belonging to the same category render
      const keyChanged = renderKey ? renderKey !== lastRenderKey : firstText !== lastFirstText;
      if (ready && poseGrid.children.length > 0 && keyChanged) {
        runHorizontalCascade([{ el: poseGrid, tier: 0 }], catDirSign, "pose-grid");
      }

      if (renderKey) lastRenderKey = renderKey;
      lastFirstText = firstText;
    });

    moGrid.observe(poseGrid, { childList: true });
  }

  // Hand / Foot Extremities grid
  const extGrid = document.getElementById("extPresetGrid");
  const extCatStrip = document.getElementById("extCatStrip");
  const extPartSeg = document.getElementById("extPartSeg");

  let lastExtPartIdx = 0;
  let lastExtCatIdx = 0;
  let extDirSign = 1;
  let extPartSwitched = false;

  if (extPartSeg) {
    lastExtPartIdx = getActiveIndex(extPartSeg, ".seg-btn");
    const moExtPart = new MutationObserver(() => {
      const nextIdx = getActiveIndex(extPartSeg, ".seg-btn");
      if (nextIdx !== lastExtPartIdx) {
        extDirSign = nextIdx > lastExtPartIdx ? 1 : -1;
        lastExtPartIdx = nextIdx;
        extPartSwitched = true;
      }
    });
    moExtPart.observe(extPartSeg, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  if (extCatStrip) {
    lastExtCatIdx = getActiveIndex(extCatStrip, ".tab-btn");
    const moExtCat = new MutationObserver(() => {
      const nextIdx = getActiveIndex(extCatStrip, ".tab-btn");
      if (nextIdx !== lastExtCatIdx) {
        if (!extPartSwitched) {
          extDirSign = nextIdx > lastExtCatIdx ? 1 : -1;
        }
        lastExtCatIdx = nextIdx;
      }
    });
    moExtCat.observe(extCatStrip, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  if (extGrid) {
    let lastCount = extGrid.children.length;
    let lastFirstText = extGrid.firstElementChild ? extGrid.firstElementChild.textContent : "";

    const moExtGrid = new MutationObserver(() => {
      const count = extGrid.children.length;
      const firstText = extGrid.firstElementChild ? extGrid.firstElementChild.textContent : "";
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      const extPane = document.getElementById("poseSub-extremities");
      const visible = extPane && extPane.classList.contains("active");

      if (ready && visible && (count !== lastCount || firstText !== lastFirstText)) {
        const items = [];
        let tier = 0;
        if (extPartSwitched && extCatStrip) items.push({ el: extCatStrip, tier: tier++ });
        items.push({ el: extGrid, tier });
        runHorizontalCascade(items, extDirSign, "ext-grid");
      }

      extPartSwitched = false;
      lastCount = count;
      lastFirstText = firstText;
    });

    moExtGrid.observe(extGrid, { childList: true });
  }

  // Model selector switches (directional cascade on revealed config section + glider sync)
  const modelGrid = document.getElementById("modelGrid");
  if (modelGrid) {
    let lastModelIdx = getActiveIndex(modelGrid, "button");
    const moModel = new MutationObserver(() => {
      const nextModelIdx = getActiveIndex(modelGrid, "button");
      const modelChanged = nextModelIdx !== lastModelIdx;
      const dirSign = nextModelIdx >= lastModelIdx ? 1 : -1;
      lastModelIdx = nextModelIdx;

      const modelPane = document.getElementById("pane-model");
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      const paneVisible = modelPane && modelPane.classList.contains("active");

      const cfgSec = document.getElementById("mannequinConfigSection");
      const clothCfg = document.getElementById("clothConfigSection");
      const primCfg = document.getElementById("primitiveConfigSection");
      const extCfg = document.getElementById("externalModelSection");

      let activeSection = null;
      if (cfgSec && cfgSec.style.display !== "none") {
        activeSection = cfgSec;
        syncGlidersIn(cfgSec, false);
      } else if (clothCfg && clothCfg.style.display !== "none") {
        activeSection = clothCfg;
        syncGlidersIn(clothCfg, false);
      } else if (primCfg && primCfg.style.display !== "none") {
        activeSection = primCfg;
        syncGlidersIn(primCfg, false);
      } else if (extCfg && extCfg.style.display !== "none") {
        activeSection = extCfg;
        syncGlidersIn(extCfg, false);
      }

      if (ready && paneVisible && modelChanged && activeSection) {
        runHorizontalCascade([{ el: activeSection, tier: 0 }], dirSign, "model-cfg");
      }

      const clothHead = document.getElementById("clothPoseHead");
      if (clothHead && clothHead.style.display !== "none") {
        syncGlidersIn(clothHead, false);
      }
      const clothSub = document.getElementById("poseSub-cloth");
      if (clothSub && clothSub.classList.contains("active")) {
        syncGlidersIn(clothSub, false);
      }
    });
    moModel.observe(modelGrid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  // Primitive shape switcher micro-reveal on hint card
  const primShapeGrid = document.getElementById("primitiveShapeGrid");
  if (primShapeGrid) {
    let lastPrimIdx = getActiveIndex(primShapeGrid, ".seg-btn");
    const moPrim = new MutationObserver(() => {
      const nextIdx = getActiveIndex(primShapeGrid, ".seg-btn");
      if (nextIdx === lastPrimIdx) return;
      const dirSign = nextIdx > lastPrimIdx ? 1 : -1;
      lastPrimIdx = nextIdx;
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      const card = document.getElementById("primitiveHintCard");
      const pane = document.getElementById("pane-model");
      if (ready && card && pane && pane.classList.contains("active")) {
        runHorizontalCascade([{ el: card, tier: 0 }], dirSign, "prim-card");
      }
    });
    moPrim.observe(primShapeGrid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  // Stamp mode switcher ("导出画布" <-> "下载 PNG") directional body & CTA reveal
  const stampModeSeg = document.getElementById("stampModeSeg");
  if (stampModeSeg) {
    let lastStampModeIdx = getActiveIndex(stampModeSeg, ".seg-btn");
    const moStampMode = new MutationObserver(() => {
      const nextIdx = getActiveIndex(stampModeSeg, ".seg-btn");
      if (nextIdx === lastStampModeIdx) return;
      const dirSign = nextIdx > lastStampModeIdx ? 1 : -1;
      lastStampModeIdx = nextIdx;
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      const stampPane = document.getElementById("pane-stamp");
      if (!stampPane || !stampPane.classList.contains("active")) return;
      const body = document.getElementById("stampSettingsBody");
      const label = document.getElementById("primaryStampLabel");
      if (ready && body) {
        runHorizontalCascade([{ el: body, tier: 0 }], dirSign, "stamp-mode");
      }
      if (ready && label) {
        playAnim(
          label,
          [
            { opacity: 0.35, transform: `translate3d(${dirSign * 8}px, 0, 0)` },
            { opacity: 1, transform: "translate3d(0, 0, 0)" }
          ],
          { duration: 220, easing: EASE_EXPO }
        );
      }
      if (body) syncGlidersIn(body, false);
    });
    moStampMode.observe(stampModeSeg, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  // Cloth dynamic slider label micro-reveals on preset / obstacle switch
  const observeLabelSlide = (elId) => {
    const el = document.getElementById(elId);
    if (!el) return;
    let lastTxt = el.textContent || "";
    const mo = new MutationObserver(() => {
      const cur = el.textContent || "";
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      if (ready && cur && cur !== lastTxt) {
        playAnim(
          el,
          [
            { opacity: 0.35, transform: "translate3d(6px, 0, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" }
          ],
          { duration: 220, easing: EASE_EXPO }
        );
      }
      lastTxt = cur;
    });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
  };
  observeLabelSlide("lblClothP1");
  observeLabelSlide("lblClothP2");
  observeLabelSlide("lblClothInnerParam");

  // Joint sliders sweep cleanly as a single container unit when switching joint
  const jointSliders = document.getElementById("jointSliders");
  const jointLabel = document.getElementById("selectedJointLabel");
  if (jointSliders && jointLabel) {
    let lastJointLabel = jointLabel.textContent || "";
    const moSliders = new MutationObserver(() => {
      const curLabel = jointLabel.textContent || "";
      const ready = document.body.classList.contains("motion-ready") && !REDUCED_MOTION;
      if (ready && curLabel !== lastJointLabel) {
        runHorizontalCascade([{ el: jointSliders, tier: 0 }], 1, "joint-sliders");
      }
      lastJointLabel = curLabel;
    });
    moSliders.observe(jointSliders, { childList: true });
  }
}

// ============================================================
// 5. INTERRUPTIBLE ONE-SHOT ACTION ICON MICRO-ANIMATIONS
// ============================================================

function initActionMicroAnimations() {
  const bindIconAnim = (id, keyframes, duration = 420) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      if (el.disabled) return;
      const target = el.querySelector(".ic") || el;
      playAnim(target, keyframes, { duration, easing: EASE_EXPO });
    });
  };

  const spinCcw = [{ transform: "rotate(0deg)" }, { transform: "rotate(-360deg)" }];
  const spinCw = [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }];
  const diceRoll = [
    { transform: "rotate(0deg) scale(1)" },
    { transform: "rotate(-24deg) scale(0.86)", offset: 0.25 },
    { transform: "rotate(180deg) scale(1)" }
  ];
  const mirrorFlip = [
    { transform: "scaleX(1)" },
    { transform: "scaleX(-1.1)", offset: 0.28 },
    { transform: "scaleX(1)" }
  ];
  const undoKick = [
    { transform: "translate3d(0, 0, 0) rotate(0deg)" },
    { transform: "translate3d(-3px, 0, 0) rotate(-22deg)", offset: 0.28 },
    { transform: "translate3d(0, 0, 0) rotate(0deg)" }
  ];
  const lockSnap = [
    { transform: "scale(0.8) translate3d(0, -2px, 0)" },
    { transform: "scale(1) translate3d(0, 0, 0)" }
  ];

  bindIconAnim("btnResetCam", spinCcw, 440);
  bindIconAnim("btnResetPose", spinCcw, 440);
  bindIconAnim("btnResetDetailPose", spinCcw, 440);
  bindIconAnim("btnHudResetJoint", spinCcw, 440);
  bindIconAnim("btnRefreshDoc", spinCw, 440);
  bindIconAnim("btnRandomPose", diceRoll, 420);
  bindIconAnim("btnMirrorPose", mirrorFlip, 400);
  bindIconAnim("btnUndoPose", undoKick, 340);
  bindIconAnim("btnLockView", lockSnap, 320);
  bindIconAnim("btnOverlaysMenu", lockSnap, 280);
  bindIconAnim("btnHudHelp", lockSnap, 280);
  bindIconAnim("btnClothReset", spinCcw, 440);
  bindIconAnim("btnClothGust", diceRoll, 420);
  bindIconAnim("btnToggleClothFreeze", lockSnap, 320);

  const btnResetMorph = document.getElementById("btnResetPoseMorph");
  if (btnResetMorph) {
    btnResetMorph.addEventListener("click", () => {
      if (btnResetMorph.disabled) return;
      playAnim(
        btnResetMorph,
        [
          { transform: "scale(0.86)" },
          { transform: "scale(1.06)", offset: 0.35 },
          { transform: "scale(1)" }
        ],
        { duration: 260, easing: EASE_EXPO }
      );
      const grid = document.getElementById("poseMorphGrid");
      if (grid) {
        playAnim(
          grid,
          [
            { opacity: 0.65, transform: "scale(0.985)" },
            { opacity: 1, transform: "scale(1)" }
          ],
          { duration: 260, easing: EASE_EXPO },
          "morph-grid"
        );
      }
    });
  }

  const angles = document.getElementById("cameraAngles");
  if (angles) {
    angles.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      const ic = btn.querySelector(".ic");
      if (ic) {
        playAnim(
          ic,
          [{ transform: "scale(0.82)" }, { transform: "scale(1)" }],
          { duration: 260, easing: EASE_SNAPPY }
        );
      }
    });
  }
}

// ============================================================
// 6. BOOTSTRAP
// ============================================================

function bootMotion() {
  initGliders();
  initOverlayBridges();
  initDirectionalPanes();
  initListReveals();
  initActionMicroAnimations();

  window.addEventListener("chi3d-resize-end", () => {
    syncGlidersIn(null, false);
  });

  requestAnimationFrame(() => {
    syncGlidersIn(null, false);
    requestAnimationFrame(() => {
      document.body.classList.add("motion-ready");
      if (!REDUCED_MOTION && SUPPORTS_WAAPI) {
        const hudTl = document.querySelector(".hud-tl");
        const hudTr = document.querySelector(".hud-tr-stack");
        if (hudTl) {
          playAnim(hudTl, [{ opacity: 0, transform: "translate3d(0, -10px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" }], { duration: 360 });
        }
        if (hudTr) {
          playAnim(hudTr, [{ opacity: 0, transform: "translate3d(0, -10px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" }], { duration: 360, delay: 20 });
        }
      }
      setTimeout(() => {
        syncGlidersIn(null, false);
      }, 120);
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootMotion, { once: true });
} else {
  bootMotion();
}
