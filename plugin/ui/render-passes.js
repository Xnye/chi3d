// chi3d (xnye.chi3d) v1.0.0 - Studio rendering helpers:
// - Procedural softbox PMREM studio environment (IBL, zero external assets)
// - Procedural 256x256 MatCap generator (Plaster / Terracotta / Porcelain / Normal RGB)
// - Position-welded smooth normal generator (prevents inverted-hull outline cracks on hard edges)
// - WebGL2 MSAA WebGLRenderTarget offscreen capture (zero viewport flash, no preserveDrawingBuffer)
// - Screen-space Sobel (Depth + Normal) edge extraction & Studio Multi-Pass render export

import * as THREE from "./vendor/three.module.min.js";
import { DQS_VERTEX_PARS, patchMaterialForDqs } from "./human.js";

export const MATCAP_PRESETS = [
  { id: "plaster", name: "棚拍石膏", short: "石膏", dot: "radial-gradient(circle at 34% 30%, #fffdf8, #d8d0c4 56%, #7d7770)" },
  { id: "terracotta", name: "温润陶土", short: "陶土", dot: "radial-gradient(circle at 34% 30%, #f5cbb8, #c7836c 56%, #683b2e)" },
  { id: "porcelain", name: "高光瓷釉", short: "瓷釉", dot: "radial-gradient(circle at 34% 30%, #ffffff, #d7e3ee 48%, #5e7288)" },
  { id: "normal", name: "法线色谱", short: "法线", dot: "conic-gradient(from 45deg, #ff88aa, #88ffcc, #88aaff, #ff88aa)" }
];

export const MATCAP_PRESET_MAP = Object.create(null);
for (const m of MATCAP_PRESETS) MATCAP_PRESET_MAP[m.id] = m;

/**
 * Generate a 256x256 procedural MatCap texture completely offline.
 */
export function createMatcapTexture(presetId = "plaster") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;

  // Lighting vectors for studio clay / porcelain matcaps
  const key = new THREE.Vector3(0.45, 0.62, 0.64).normalize();
  const fill = new THREE.Vector3(-0.68, 0.20, 0.50).normalize();
  const rim = new THREE.Vector3(-0.55, 0.55, -0.62).normalize();
  const view = new THREE.Vector3(0, 0, 1);
  const halfVec = key.clone().add(view).normalize();

  for (let y = 0; y < size; y++) {
    const ny = -(y + 0.5 - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const r2 = nx * nx + ny * ny;
      const nz = r2 >= 1 ? 0 : Math.sqrt(Math.max(0, 1 - r2));
      const invLen = r2 >= 1 ? 1 / Math.sqrt(r2) : 1;
      const vx = nx * invLen;
      const vy = ny * invLen;
      const vz = nz;

      let r = 0.8, g = 0.8, b = 0.8;
      if (presetId === "normal") {
        r = vx * 0.5 + 0.5;
        g = vy * 0.5 + 0.5;
        b = vz * 0.5 + 0.5;
      } else {
        const ndl = Math.max(0, vx * key.x + vy * key.y + vz * key.z);
        const ndf = Math.max(0, vx * fill.x + vy * fill.y + vz * fill.z);
        const ndr = Math.max(0, vx * rim.x + vy * rim.y + vz * rim.z);
        const ndh = Math.max(0, vx * halfVec.x + vy * halfVec.y + vz * halfVec.z);
        const fres = Math.pow(1 - Math.max(0, vz), 2.6);
        const hemi = vy * 0.5 + 0.5;

        if (presetId === "terracotta") {
          const amb = 0.24 + 0.12 * hemi;
          const diff = amb + ndl * 0.68 + ndf * 0.16;
          const spec = Math.pow(ndh, 22) * 0.18;
          const rimL = fres * (0.20 + 0.80 * ndr) * 0.34;
          r = diff * 0.88 + spec * 1.0 + rimL * 0.95;
          g = diff * 0.55 + spec * 0.86 + rimL * 0.72;
          b = diff * 0.44 + spec * 0.78 + rimL * 0.62;
        } else if (presetId === "porcelain") {
          const amb = 0.22 + 0.14 * hemi;
          const diff = amb + ndl * 0.66 + ndf * 0.20;
          const spec = Math.pow(ndh, 64) * 0.68 + Math.pow(ndh, 14) * 0.14;
          const rimL = fres * (0.25 + 0.75 * ndr) * 0.44;
          r = diff * 0.84 + spec * 1.0 + rimL * 0.80;
          g = diff * 0.89 + spec * 1.0 + rimL * 0.90;
          b = diff * 0.96 + spec * 1.0 + rimL * 1.0;
        } else {
          // plaster
          const amb = 0.26 + 0.14 * hemi;
          const diff = amb + ndl * 0.64 + ndf * 0.18;
          const spec = Math.pow(ndh, 18) * 0.12;
          const rimL = fres * (0.22 + 0.78 * ndr) * 0.32;
          r = diff * 0.94 + spec + rimL * 0.86;
          g = diff * 0.91 + spec + rimL * 0.90;
          b = diff * 0.86 + spec + rimL * 0.96;
        }
      }

      const i4 = (y * size + x) * 4;
      data[i4] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[i4 + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[i4 + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[i4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generate a lightweight procedural studio softbox PMREM environment map (zero HDR files).
 */
export function createProceduralStudioEnv(renderer) {
  if (!renderer || typeof THREE.PMREMGenerator !== "function") {
    return { envMap: null, dispose() {} };
  }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x28303b);

    const geos = [];
    const mats = [];
    const addPanel = (w, h, pos, rot, colorHex, intensity = 1) => {
      const g = new THREE.PlaneGeometry(w, h);
      const c = new THREE.Color(colorHex).multiplyScalar(intensity);
      const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(mesh);
      geos.push(g);
      mats.push(m);
    };

    // Overhead warm softbox + cool side fill + subtle ground bounce
    addPanel(10, 10, [0, 8, 0], [Math.PI * 0.5, 0, 0], 0xfff8ef, 1.35);
    addPanel(7, 6, [7, 3.5, 5], [0, -Math.PI * 0.35, 0], 0xfff0dc, 1.45);
    addPanel(8, 6, [-8, 2.5, -2], [0, Math.PI * 0.45, 0], 0x9fc2e6, 0.95);
    addPanel(12, 12, [0, -6, 0], [-Math.PI * 0.5, 0, 0], 0x525d6c, 0.55);

    const rt = pmrem.fromScene(envScene, 0.04, 0.1, 40);
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    pmrem.dispose();
    return {
      envMap: rt.texture,
      dispose() {
        rt.dispose();
      }
    };
  } catch (_) {
    return { envMap: null, dispose() {} };
  }
}

/**
 * Compute position-welded smooth vertex normals into `smoothNormal` attribute so inverted-hull
 * outlines never crack along hard edges (cylinder, cone, cube, refbox, planar meshes).
 */
export function attachWeldedSmoothNormals(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  if (geo.attributes.smoothNormal) return geo;

  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const count = pos.count;

  const map = new Map();
  const keys = new Array(count);
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    keys[i] = key;
    let acc = map.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      map.set(key, acc);
    }
    acc[0] += norm.getX(i);
    acc[1] += norm.getY(i);
    acc[2] += norm.getZ(i);
  }

  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const acc = map.get(keys[i]);
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    out[i * 3] = acc[0] / len;
    out[i * 3 + 1] = acc[1] / len;
    out[i * 3 + 2] = acc[2] / len;
  }
  geo.setAttribute("smoothNormal", new THREE.BufferAttribute(out, 3));
  return geo;
}

/**
 * Create a transparent ground shadow-catcher plane (`THREE.ShadowMaterial`).
 */
export function createGroundShadowCatcher() {
  const geo = new THREE.PlaneGeometry(5.5, 5.5);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShadowMaterial({
    color: 0x0a111a,
    opacity: 0.30,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.0012;
  mesh.receiveShadow = true;
  mesh.name = "chi3d_ground_shadow_catcher";
  return {
    mesh,
    setLightTheme(isLight) {
      mat.opacity = isLight ? 0.24 : 0.34;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    }
  };
}

/**
 * Normal+Depth ShaderMaterial for Screen-Space Sobel edge extraction (supports regular, SkinnedMesh, and GPU-DQS).
 */
function createNormalDepthMaterial(dqsUniforms = null) {
  const isDqs = Boolean(dqsUniforms);
  const uniforms = {
    uCamNear: { value: 0.05 },
    uCamFar: { value: 80.0 }
  };
  if (isDqs) {
    uniforms.uDqR = dqsUniforms.uDqR;
    uniforms.uDqD = dqsUniforms.uDqD;
  }
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      #include <common>
      ${isDqs ? DQS_VERTEX_PARS : "#include <skinning_pars_vertex>"}
      varying vec3 vViewNorm;
      varying float vLinDepth;
      uniform float uCamNear;
      uniform float uCamFar;
      void main() {
        vec3 objectNormal = vec3(normal);
        vec3 transformed = vec3(position);
        ${isDqs
          ? "chi3dEvalDqs(position, normal, transformed, objectNormal);"
          : "#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>"}
        vViewNorm = normalize(normalMatrix * objectNormal);
        vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
        vLinDepth = clamp((-mvPos.z - uCamNear) / max(uCamFar - uCamNear, 0.001), 0.0, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vViewNorm;
      varying float vLinDepth;
      void main() {
        vec3 n = normalize(vViewNorm);
        if (!gl_FrontFacing) n = -n;
        // Pack view-space normal into RGB and linear depth into Alpha (0 = background, >0 = surface)
        float d = max(0.01, 1.0 - vLinDepth);
        gl_FragColor = vec4(n * 0.5 + 0.5, d);
      }
    `,
    side: THREE.DoubleSide
  });
}

/**
 * Full-screen post-process helper:
 * - Blits MSAA color RenderTarget to readable RGBA8 RenderTarget
 * - Optionally composites Screen-Space Sobel (Depth + Normal) ink lines onto color OR outputs pure transparent lineart!
 */
export class OffscreenPassComposer {
  constructor() {
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quadGeo = new THREE.PlaneGeometry(2, 2);

    this._blitMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tNormDepth: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
        uInkColor: { value: new THREE.Color(0x1f2836) },
        uEdgeStrength: { value: 0.0 }, // 0 = pure blit, >0 = overlay Sobel edges
        uLineArtOnly: { value: 0.0 },  // 1 = pure ink lines on transparent alpha
        uShadowOnly: { value: 0.0 },   // 1 = extract shadow multiply pass
        uRimOnly: { value: 0.0 }       // 1 = extract rim highlight screen pass
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tColor;
        uniform sampler2D tNormDepth;
        uniform vec2 uTexelSize;
        uniform vec3 uInkColor;
        uniform float uEdgeStrength;
        uniform float uLineArtOnly;
        uniform float uShadowOnly;
        uniform float uRimOnly;
        varying vec2 vUv;

        float computeSobelEdge(vec2 uv) {
          vec2 t = uTexelSize * 1.15;
          vec4 tl = texture2D(tNormDepth, uv + vec2(-t.x,  t.y));
          vec4 tc = texture2D(tNormDepth, uv + vec2( 0.0,  t.y));
          vec4 tr = texture2D(tNormDepth, uv + vec2( t.x,  t.y));
          vec4 ml = texture2D(tNormDepth, uv + vec2(-t.x,  0.0));
          vec4 mc = texture2D(tNormDepth, uv);
          vec4 mr = texture2D(tNormDepth, uv + vec2( t.x,  0.0));
          vec4 bl = texture2D(tNormDepth, uv + vec2(-t.x, -t.y));
          vec4 bc = texture2D(tNormDepth, uv + vec2( 0.0, -t.y));
          vec4 br = texture2D(tNormDepth, uv + vec2( t.x, -t.y));

          // Silhouette alpha discontinuity
          float aGx = -tl.a - 2.0 * ml.a - bl.a + tr.a + 2.0 * mr.a + br.a;
          float aGy = -tl.a - 2.0 * tc.a - tr.a + bl.a + 2.0 * bc.a + br.a;
          float depthEdge = sqrt(aGx * aGx + aGy * aGy);

          // Normal discontinuity (captures nose bridge, collarbones, fingers, cloth folds!)
          vec3 nGx = -tl.rgb - 2.0 * ml.rgb - bl.rgb + tr.rgb + 2.0 * mr.rgb + br.rgb;
          vec3 nGy = -tl.rgb - 2.0 * tc.rgb - tr.rgb + bl.rgb + 2.0 * bc.rgb + br.rgb;
          float normEdge = sqrt(dot(nGx, nGx) + dot(nGy, nGy));

          float silMask = smoothstep(0.055, 0.16, depthEdge);
          float innerMask = mc.a > 0.005 ? smoothstep(0.42, 0.92, normEdge) * 0.88 : 0.0;
          return clamp(max(silMask, innerMask), 0.0, 1.0);
        }

        vec3 linearToSrgb(vec3 c) {
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), c));
        }

        void main() {
          vec4 col = texture2D(tColor, vUv);
          vec3 inkSrgb = linearToSrgb(clamp(uInkColor, 0.0, 1.0));

          if (uLineArtOnly > 0.5) {
            float e = computeSobelEdge(vUv) * clamp(uEdgeStrength, 0.35, 1.5);
            float a = clamp(e, 0.0, 1.0);
            gl_FragColor = vec4(inkSrgb, a);
            return;
          }

          // Unpremultiply linear color -> sRGB straight alpha for 2D Canvas ImageData
          float a = clamp(col.a, 0.0, 1.0);
          vec3 straightLin = a > 1e-4 ? clamp(col.rgb / a, 0.0, 1.0) : vec3(0.0);
          vec3 srgb = linearToSrgb(straightLin);

          if (uEdgeStrength > 0.01) {
            float e = computeSobelEdge(vUv) * clamp(uEdgeStrength, 0.0, 1.25);
            float outA = max(a, e);
            vec3 rgb = mix(srgb, inkSrgb, e);
            gl_FragColor = vec4(rgb, outA);
            return;
          }

          gl_FragColor = vec4(srgb, a);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });

    this._quadScene = new THREE.Scene();
    this._quadMesh = new THREE.Mesh(this._quadGeo, this._blitMat);
    this._quadScene.add(this._quadMesh);

    this._normalDepthStd = createNormalDepthMaterial(null);
    this._normalDepthDqsCache = new WeakMap();
  }

  _getNormalDepthMatFor(node) {
    const dqsU = node.userData && node.userData.dqsUniforms;
    if (!dqsU) return this._normalDepthStd;
    let m = this._normalDepthDqsCache.get(dqsU);
    if (!m) {
      m = createNormalDepthMaterial(dqsU);
      this._normalDepthDqsCache.set(dqsU, m);
    }
    return m;
  }

  /**
   * Read a non-MSAA WebGLRenderTarget directly into a top-down 2D Canvas.
   */
  _readTargetToCanvas(renderer, rt, w, h) {
    const pixels = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
    const outCanvas = document.createElement("canvas");
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.createImageData(w, h);
    const dst = imgData.data;
    const rowBytes = w * 4;
    // Flip WebGL bottom-up rows to Canvas top-down
    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * rowBytes;
      const dstRow = y * rowBytes;
      dst.set(pixels.subarray(srcRow, srcRow + rowBytes), dstRow);
    }
    ctx.putImageData(imgData, 0, 0);
    return outCanvas;
  }

  /**
   * Render `scene` into a WebGL2 MSAA RenderTarget (zero live-canvas resize flash!)
   * and optionally overlay crisp Screen-Space Sobel edges or output pure Line Art.
   */
  captureCanvas(renderer, scene, camera, w, h, opts = {}) {
    const isWebGL2 = Boolean(renderer.capabilities && renderer.capabilities.isWebGL2);
    const samples = isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 4) : 0;
    const needSobel = Boolean(opts.sobelInk || opts.lineArtOnly);

    const colorRT = new THREE.WebGLRenderTarget(w, h, {
      samples,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true
    });
    const resolveRT = (samples > 0 || needSobel)
      ? new THREE.WebGLRenderTarget(w, h, {
          samples: 0,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: false
        })
      : null;

    let normDepthRT = null;
    const savedMats = [];
    const prevRT = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;

    try {
      // 1. Main color render pass (skip if lineArtOnly)
      if (!opts.lineArtOnly) {
        renderer.setRenderTarget(colorRT);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
        renderer.render(scene, camera);
      }

      // 2. Optional Normal+Depth pass for Screen-Space Sobel edges
      if (needSobel) {
        normDepthRT = new THREE.WebGLRenderTarget(w, h, {
          samples: 0,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: true
        });
        this._normalDepthStd.uniforms.uCamNear.value = camera.near;
        this._normalDepthStd.uniforms.uCamFar.value = camera.far;

        scene.traverse((n) => {
          if (!n.isMesh || !n.visible) return;
          if (n.userData && (n.userData.isWireOverlay || n.userData.isCelOutline)) {
            savedMats.push([n, n.material, n.visible]);
            n.visible = false;
            return;
          }
          if (n.name === "chi3d_ground_shadow_catcher") {
            savedMats.push([n, n.material, n.visible]);
            n.visible = false;
            return;
          }
          const ndMat = this._getNormalDepthMatFor(n);
          ndMat.uniforms.uCamNear.value = camera.near;
          ndMat.uniforms.uCamFar.value = camera.far;
          savedMats.push([n, n.material, n.visible]);
          n.material = ndMat;
        });

        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(normDepthRT);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
        renderer.render(scene, camera);

        for (let i = 0; i < savedMats.length; i++) {
          const [n, m, v] = savedMats[i];
          n.material = m;
          n.visible = v;
        }
        savedMats.length = 0;
        renderer.toneMapping = prevTone;
      }

      // 3. Blit / Sobel resolve into readable non-MSAA RenderTarget
      if (resolveRT) {
        const u = this._blitMat.uniforms;
        u.tColor.value = colorRT.texture;
        u.tNormDepth.value = normDepthRT ? normDepthRT.texture : null;
        u.uTexelSize.value.set(1 / w, 1 / h);
        u.uInkColor.value.setHex(opts.inkColorHex ?? 0x1e2736);
        u.uEdgeStrength.value = needSobel ? (Number(opts.edgeStrength) || 0.92) : 0.0;
        u.uLineArtOnly.value = opts.lineArtOnly ? 1.0 : 0.0;

        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(resolveRT);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, false, false);
        renderer.render(this._quadScene, this._quadCam);
        renderer.toneMapping = prevTone;

        return this._readTargetToCanvas(renderer, resolveRT, w, h);
      }

      return this._readTargetToCanvas(renderer, colorRT, w, h);
    } finally {
      for (let i = 0; i < savedMats.length; i++) {
        const [n, m, v] = savedMats[i];
        n.material = m;
        n.visible = v;
      }
      renderer.toneMapping = prevTone;
      renderer.setRenderTarget(prevRT);
      colorRT.dispose();
      if (resolveRT) resolveRT.dispose();
      if (normDepthRT) normDepthRT.dispose();
    }
  }

  dispose() {
    this._quadGeo.dispose();
    this._blitMat.dispose();
    this._normalDepthStd.dispose();
  }
}
