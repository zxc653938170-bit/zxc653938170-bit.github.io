import { T, group, disposeTree, getMarbleTextures } from './geometry.mjs';
import { GLTFLoader } from '../../m16/vendor/loaders/GLTFLoader.js';
import { clamp, ease } from './sculpt-plan.mjs';

/**
 * Loads the real user-supplied Tripo .glb from ../m16/models/<TYPE>.glb (reuses existing assets!).
 * Two-stage reveal animation:
 *  - p 0.00..0.36: Pure white Carrara marble statue of the REAL target character (silhouette goosebumps!)
 *  - p 0.36..1.00: Warm-gold chisel ring sweeps bottom-to-top, peeling white marble to restore full matte color!
 */
async function fetchHeroGlbWithRetry(url, signal, { retries = 2, timeoutMs = 28000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw signal.reason;
    const abort = new AbortController();
    const stop = () => abort.abort();
    const timer = setTimeout(stop, timeoutMs);
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const r = await fetch(url, { signal: abort.signal, cache: 'default' });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const expectedLen = Number(r.headers.get('content-length') || 0);
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength < 20) throw Error('模型文件不完整');
      if (expectedLen > 0 && bytes.byteLength < expectedLen) throw Error('模型下载被截断');
      const head = new DataView(bytes);
      if (head.getUint32(0, true) !== 0x46546c67 || head.getUint32(4, true) !== 2) throw Error('需要二进制 glTF 2.0');
      return bytes;
    } catch (err) {
      if (signal?.aborted) throw signal.reason;
      lastErr = err;
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }
  throw lastErr || Error('模型加载超时');
}

export async function loadModel(type, signal, accentColor = '#b07b48', { isMobile = false, isWebGL2 = true } = {}) {
  if (!/^[IE][NS][FT][JP]$/.test(type)) throw Error('未知类型');
  const wrap = group(null, type);
  const url = new URL('../../m16/models/' + type + '.glb', import.meta.url);
  let obj, source = 'glb', bounds;
  try {
    let bytes = await fetchHeroGlbWithRetry(url, signal, {
      retries: isMobile ? 2 : 1,
      timeoutMs: isMobile ? 28000 : 18000,
    });
    if (signal.aborted) throw signal.reason;
    obj = (await new GLTFLoader().parseAsync(bytes, '')).scene;
    bytes = null;
    bounds = new T.Box3().setFromObject(obj, true);
    const size = bounds.getSize(new T.Vector3());
    if (!Number.isFinite(size.length()) || Math.min(size.x, size.y, size.z) < 0.001) throw Error('无效模型');
    obj.traverse(o => { if (o.isLight || o.isCamera) o.visible = false; });
  } catch (error) {
    if (obj) disposeTree(obj);
    if (signal.aborted) throw signal.reason;
    console.warn('回退内置模型', type, error.message);
    source = 'procedural';
    const { makeRole } = await import('../../m16/stage/roles.mjs');
    obj = makeRole(type);
    bounds = new T.Box3().setFromObject(obj, true);
  }
  if (signal.aborted) { disposeTree(obj); throw signal.reason; }

  const center = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3());
  const scale = Math.min(3.48 / size.y, 3.72 / Math.hypot(size.x, size.z));
  const stand = group(wrap, 'alignment');
  stand.scale.setScalar(scale);
  stand.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  stand.add(obj);

  const realMats = [];
  let tris = 0;
  obj.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    tris += (o.geometry.index || o.geometry.attributes.position).count / 3;
    for (const m of [o.material].flat().filter(Boolean)) {
      if (source === 'glb') {
        m.metalnessMap = null;
        m.roughnessMap = null;
        m.metalness = 0.0;
        m.roughness = 0.88;
        if (m.normalMap && m.normalScale) m.normalScale.set(0.72, 0.72);
        if (m.map) { m.map.anisotropy = isMobile ? 2 : 4; m.map.colorSpace = T.SRGBColorSpace; }
        m.needsUpdate = true;
      }
      realMats.push(m);
    }
  });

  // Synchronized polished Carrara marble clone for seamless stone-to-life reveal!
  const { map, bumpMap } = getMarbleTextures();
  const worldBaseY = 0.300;
  const maxH = size.y * scale;
  const bottomClip = new T.Plane(new T.Vector3(0, -1, 0), worldBaseY); // painted keeps y <= clipY
  const topClip = new T.Plane(new T.Vector3(0, 1, 0), -worldBaseY);    // marble keeps y >= clipY

  const useClipReveal = isWebGL2;
  const marbleShellMat = isMobile
    ? new T.MeshStandardMaterial({
        color: '#f7f3ec',
        map,
        bumpMap,
        bumpScale: 0.008,
        roughness: 0.26,
        metalness: 0.02,
        clippingPlanes: useClipReveal ? [topClip] : null,
      })
    : new T.MeshPhysicalMaterial({
        color: '#f7f3ec',
        map,
        bumpMap,
        bumpScale: 0.008,
        roughness: 0.20,
        metalness: 0.02,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        flatShading: false,
        clippingPlanes: useClipReveal ? [topClip] : null,
      });
  const shellStand = group(wrap, 'marble-shell');
  shellStand.scale.copy(stand.scale);
  shellStand.position.copy(stand.position);
  if (useClipReveal) {
    const shellObj = obj.clone(true);
    shellObj.traverse(o => {
      if (o.isMesh) {
        o.material = marbleShellMat;
        o.castShadow = o.receiveShadow = true;
      }
    });
    shellStand.add(shellObj);
  }
  shellStand.visible = false;

  const goldCol = new T.Color(accentColor).lerp(new T.Color('#f0c878'), 0.58);
  const ringMat = new T.MeshBasicMaterial({
    color: goldCol,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const ringHaloMat = new T.MeshBasicMaterial({
    color: goldCol,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const heroFootR = Math.max(0.45, Math.hypot(size.x, size.z) * scale * 0.44);
  const scanRingGroup = new T.Group();
  const scanRing = new T.Mesh(new T.TorusGeometry(heroFootR, 0.016, 10, 56), ringMat);
  scanRing.rotation.x = Math.PI / 2;
  const scanHalo = new T.Mesh(new T.TorusGeometry(heroFootR, 0.056, 10, 56), ringHaloMat);
  scanHalo.rotation.x = Math.PI / 2;
  scanRingGroup.add(scanRing, scanHalo);
  scanRingGroup.visible = false;
  wrap.add(scanRingGroup);

  /** Body-hugging silhouette radius profile (ankles -> waist -> shoulders -> neck -> crown). */
  function ringRadiusAt(hNorm) {
    if (hNorm < 0.16) return 0.90 + hNorm * 0.40;
    if (hNorm < 0.58) return 0.96 + Math.sin(((hNorm - 0.16) / 0.42) * Math.PI) * 0.16;
    if (hNorm < 0.76) return 0.92 - ((hNorm - 0.58) / 0.18) * 0.22;
    return Math.max(0.48, 0.70 - ((hNorm - 0.76) / 0.24) * 0.20);
  }

  function setRevealProgress(p) {
    const t = clamp(p);
    if (!useClipReveal) {
      // Lightweight single-mesh reveal for WebGL1 fallback (no clippingPlanes, no duplicate geometry in VRAM)
      shellStand.visible = false;
      const w = clamp((t - 0.18) / 0.74);
      const localY = -0.04 + ease(w) * (maxH + 0.06);
      scanRingGroup.visible = t < 0.96 && localY <= maxH * 0.94;
      scanRingGroup.position.y = Math.max(0.02, Math.min(maxH * 0.94, localY));
      const hNorm = clamp(localY / Math.max(0.01, maxH));
      const rScale = ringRadiusAt(hNorm);
      const edgeFade = Math.sin(Math.PI * clamp(w / 0.96));
      scanRingGroup.scale.set(rScale, 1, rScale);
      ringMat.opacity = 0.72 * edgeFade;
      ringHaloMat.opacity = 0.26 * edgeFade;
      return;
    }
    if (t >= 0.999) {
      shellStand.visible = false;
      scanRingGroup.visible = false;
      for (const m of realMats) {
        if (m.clippingPlanes) { m.clippingPlanes = null; m.needsUpdate = true; }
      }
      return;
    }
    // 0.00..0.22: brief pure white Carrara marble silhouette hold (goosebump anticipation!)
    if (t < 0.22) {
      const k = -0.15;
      bottomClip.constant = worldBaseY + k;
      topClip.constant = -(worldBaseY + k);
      for (const m of realMats) {
        if (!m.clippingPlanes) { m.clippingPlanes = [bottomClip]; m.needsUpdate = true; }
      }
      shellStand.visible = true;
      scanRingGroup.visible = true;
      const u = t / 0.22;
      scanRingGroup.position.y = 0.08 + ease(u) * 0.14;
      scanRingGroup.scale.setScalar(0.82 + 0.16 * Math.sin(Math.PI * u));
      ringMat.opacity = 0.58 * Math.sin(Math.PI * u);
      ringHaloMat.opacity = 0.24 * Math.sin(Math.PI * u);
      return;
    }
    // 0.22..0.92: smooth golden transition sweeps upward, fading before crown so NO halo floats over hair!
    const w = clamp((t - 0.22) / 0.70);
    const easedW = ease(w);
    const localY = -0.04 + easedW * (maxH + 0.06);
    const clipY = worldBaseY + localY;
    bottomClip.constant = clipY;
    topClip.constant = -clipY;
    for (const m of realMats) {
      if (!m.clippingPlanes) { m.clippingPlanes = [bottomClip]; m.needsUpdate = true; }
    }
    const showRing = w < 0.96 && localY <= maxH * 0.94;
    shellStand.visible = w < 0.99;
    scanRingGroup.visible = showRing;
    scanRingGroup.position.y = Math.max(0.02, Math.min(maxH * 0.94, localY));
    const hNorm = clamp(localY / Math.max(0.01, maxH));
    const rScale = ringRadiusAt(hNorm);
    const edgeFade = Math.sin(Math.PI * clamp(w / 0.96));
    const faceFade = (hNorm > 0.68 && hNorm < 0.90) ? 0.58 : 1.0;
    const crownFade = hNorm > 0.84 ? Math.max(0, 1 - (hNorm - 0.84) / 0.10) : 1.0;
    scanRingGroup.scale.set(rScale, 1, rScale);
    ringMat.opacity = 0.72 * edgeFade * faceFade * crownFade;
    ringHaloMat.opacity = 0.26 * edgeFade * faceFade * crownFade;
  }

  wrap.userData = {
    type,
    source,
    triangles: Math.round(tris),
    size: size.clone().multiplyScalar(scale).toArray(),
    setRevealProgress,
  };
  return wrap;
}