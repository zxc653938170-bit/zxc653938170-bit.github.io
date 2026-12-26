import { T, group, getMarbleTextures, getQuarryGuideVertTexture, getQuarryGuideFullTexture, getClawBumpTexture, getSoftDustTexture } from './geometry.mjs';
import { GLTFLoader } from '../../m16/vendor/loaders/GLTFLoader.js';
import { plan, STAGE_RANGES, clamp, ease } from './sculpt-plan.mjs';

const REGION_IDS = {
  all: 0,
  hair: 1,
  head_mass: 2,
  neck: 3,
  torso_front: 4,
  torso_mid: 5,
  arm_l: 6,
  arm_r: 7,
  hands: 8,
  back_up: 9,
  back_low: 10,
  robe_low: 11,
  legs: 12,
  plinth: 13,
};
const REGION_COUNT = 14;

function buildStageRegionSchedules() {
  const byStage = { 3: [], 4: [], 5: [], 6: [] };
  for (const s of plan) {
    if (s.stage >= 3 && s.stage <= 6) {
      byStage[s.stage].push({
        step: s.step,
        rid: REGION_IDS[s.morphRegion] ?? 0,
      });
    }
  }
  return byStage;
}

/**
 * Authentic 6-stage marble sculpting assembly (v2):
 *  - ZERO floating shellCoreFront billboard: Q1–Q2 1:2 (512x1024) guide lines are world-projected
 *    directly onto the front outer quarry slabs, so markings fly away chunk-by-chunk as Q3–Q14 chip!
 *  - Non-overlapping outer/inner quarry partitions (zero coplanar Z-fighting).
 *  - 7 brass pointing pins raycast-snapped directly onto coarse_blockout surface + smooth Q29–Q30 fade.
 *  - Per-vertex feathered normal smoothness transition (eliminates abrupt Q42->Q43 flatShading snap).
 *  - MeshPhysicalMaterial clearcoat porcelain Carrara polish driven by aPolish + studio PMREM IBL.
 */
export function makeSculpture(parent) {
  const { map, bumpMap } = getMarbleTextures();
  const guideVertMap = getQuarryGuideVertTexture();
  const guideFullMap = getQuarryGuideFullTexture();
  const clawBump = getClawBumpTexture();
  const root = group(parent, 'sculpture');
  const stageSchedules = buildStageRegionSchedules();

  // Dynamic 512x1024 (exact 1:2 aspect!) guide canvas shared via world-space front projection shader
  const GW = 512, GH = 1024;
  const guideCanvas = document.createElement('canvas');
  guideCanvas.width = GW; guideCanvas.height = GH;
  const guideCtx = guideCanvas.getContext('2d');
  guideCtx.drawImage(map.image, 0, 0, GW, GH);
  const guideDynTex = new T.CanvasTexture(guideCanvas);
  guideDynTex.colorSpace = T.SRGBColorSpace;
  let lastGuideDrawN = -1;
  const guideStrength = { value: 0.0 };

  function updateProgressiveGuideCanvas(n) {
    if (Math.abs(n - lastGuideDrawN) < 0.015) return;
    lastGuideDrawN = n;
    guideCtx.drawImage(map.image, 0, 0, GW, GH);
    if (n > 0.02) {
      const p1 = clamp(n);
      guideCtx.save();
      guideCtx.beginPath();
      guideCtx.rect(0, 0, GW, GH * ease(p1));
      guideCtx.clip();
      guideCtx.drawImage(guideVertMap.image, 0, 0, GW, GH);
      guideCtx.restore();
    }
    if (n > 1.02) {
      const p2 = clamp(n - 1);
      guideCtx.save();
      guideCtx.beginPath();
      guideCtx.rect(0, 0, GW * ease(p2), GH);
      guideCtx.clip();
      guideCtx.drawImage(guideFullMap.image, 0, 0, GW, GH);
      guideCtx.restore();
    }
    guideDynTex.needsUpdate = true;
  }

  // World-locked front guide projection in sculpture-local coordinates (handles turntable rotation!)
  const sculpInvMat = new T.Matrix4();
  function installFrontGuideProjectionLocal(m) {
    m.customProgramCacheKey = () => 'm17-quarry-front-guide-v3';
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uGuideTex = { value: guideDynTex };
      shader.uniforms.uGuideMix = guideStrength;
      shader.uniforms.uSculpInv = { value: sculpInvMat };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform mat4 uSculpInv;\nvarying vec3 vSculpPos;\nvarying vec3 vSculpNrm;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvec4 wp_g = uSculpInv * modelMatrix * vec4(transformed, 1.0);\nvSculpPos = wp_g.xyz;\nvSculpNrm = normalize(mat3(uSculpInv) * (mat3(modelMatrix) * objectNormal));'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uGuideTex;\nuniform float uGuideMix;\nvarying vec3 vSculpPos;\nvarying vec3 vSculpNrm;'
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          if (uGuideMix > 0.01 && vSculpNrm.z > 0.72) {
            float gu = (vSculpPos.x + 0.90) / 1.80;
            float gv = (vSculpPos.y - 0.34) / 3.56;
            if (gu >= 0.0 && gu <= 1.0 && gv >= 0.0 && gv <= 1.0) {
              vec3 gCol = texture2D(uGuideTex, vec2(gu, gv)).rgb;
              diffuseColor.rgb = mix(diffuseColor.rgb, gCol, uGuideMix);
            }
          }`
        );
    };
  }

  const roughBlockMat = new T.MeshStandardMaterial({
    color: '#ebe6dc',
    map,
    bumpMap: clawBump,
    bumpScale: 0.045,
    roughness: 0.93,
    metalness: 0.0,
    flatShading: true,
  });
  const chunkMat = new T.MeshStandardMaterial({
    color: '#e7e2d8',
    map,
    bumpMap,
    bumpScale: 0.038,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  installFrontGuideProjectionLocal(chunkMat);

  const plinthMat = new T.MeshPhysicalMaterial({
    color: '#e2ddd3',
    map,
    bumpMap,
    bumpScale: 0.014,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.48,
    clearcoatRoughness: 0.22,
    flatShading: false,
  });

  function part(p, geo, mat, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }

  // ---- Stepped octagonal plinth shown under revealed MBTI hero (EXACT top y = 0.300m!) ----
  const revealPlinth = group(root, 'reveal-plinth');
  part(revealPlinth, new T.CylinderGeometry(1.18, 1.24, 0.07, 8), plinthMat, 0, 0.035, 0);
  part(revealPlinth, new T.CylinderGeometry(0.98, 1.12, 0.24, 8), plinthMat, 0, 0.145, 0);
  part(revealPlinth, new T.CylinderGeometry(0.92, 0.97, 0.06, 8), plinthMat, 0, 0.270, 0);
  part(revealPlinth, new T.BoxGeometry(0.58, 0.10, 0.05), plinthMat, 0, 0.145, 1.00);
  revealPlinth.visible = false;

  // ---- Stage 1 Monolith (Q1–Q14): 12 non-overlapping outer pitching slabs across ALL 4 sides ----
  // Front faces lie cleanly at z = +0.80 so guide lines sit right ON the real stone!
  const blockGroup = group(root, 'monolith');
  const monolithBase = part(blockGroup, new T.BoxGeometry(2.04, 0.34, 1.60), roughBlockMat, 0, 0.17, 0);

  // [x, y, z, w, h, d, ox, oy, oz, step, shellId] — strict disjoint partition with 0.004m air seam
  const outerPitchDefs = [
    // Top tier (y: 2.66..3.94, h=1.28) — Q3–Q6
    [-0.505, 3.30,  0.40, 1.00, 1.28, 0.79, -1.18,  0.96,  0.52,  3, 'pitch_01'],
    [ 0.505, 3.30,  0.40, 1.00, 1.28, 0.79,  1.18,  0.96,  0.52,  4, 'pitch_02'],
    [-0.505, 3.30, -0.40, 1.00, 1.28, 0.79, -1.12,  0.92, -0.82,  5, 'pitch_03'],
    [ 0.505, 3.30, -0.40, 1.00, 1.28, 0.79,  1.12,  0.92, -0.82,  6, 'pitch_04'],
    // Mid tier flanks (y: 1.38..2.65, h=1.27) — Q7–Q10 (NO overlap with back tier!)
    [-0.89,  2.015,  0.14, 0.24, 1.27, 1.30, -1.36,  0.34,  0.22,  7, 'pitch_05'],
    [ 0.89,  2.015,  0.14, 0.24, 1.27, 1.30,  1.36,  0.34,  0.22,  8, 'pitch_06'],
    [-0.505, 2.015, -0.66, 1.00, 1.27, 0.28, -0.96,  0.26, -1.18,  9, 'pitch_07'],
    [ 0.505, 2.015, -0.66, 1.00, 1.27, 0.28,  0.96,  0.26, -1.18, 10, 'pitch_08'],
    // Lower tier (y: 0.35..1.37, h=1.02) — Q11–Q14
    [-0.505, 0.86,  0.40, 1.00, 1.02, 0.79, -1.14,  0.22,  0.84, 11, 'pitch_09'],
    [ 0.505, 0.86,  0.40, 1.00, 1.02, 0.79,  1.14,  0.22,  0.84, 12, 'pitch_10'],
    [-0.505, 0.86, -0.40, 1.00, 1.02, 0.79, -1.04,  0.22, -0.92, 13, 'pitch_11'],
    [ 0.505, 0.86, -0.40, 1.00, 1.02, 0.79,  1.04,  0.22, -0.92, 14, 'pitch_12'],
  ];
  const pitchChunks = outerPitchDefs.map(([x, y, z, w, h, d, ox, oy, oz, step, shellId]) => ({
    mesh: part(blockGroup, new T.BoxGeometry(w, h, d), chunkMat, x, y, z),
    base: new T.Vector3(x, y, z),
    out: new T.Vector3(ox, oy, oz),
    step,
    shellId,
  }));

  // ---- Stage 2 Multi-Zone Inner Quarry Shell (Q15–Q28): inset cleanly, ZERO coplanar overlap! ----
  // Front-mid chest face sits flush at z = +0.795 during Stage 1 so Q1-Q2 guide lines read seamlessly!
  const shellGroup = group(root, 'quarry-shell');
  const shellDefs = [
    [ 0.00, 3.68,  0.00, 1.62, 0.44, 1.38,  0.00,  1.24,  0.26, 15, 'shell_01'], // crown cap
    [-0.64, 2.38,  0.22, 0.48, 0.96, 0.94, -1.32,  0.52,  0.42, 16, 'shell_02'], // L-shoulder
    [ 0.64, 2.38,  0.22, 0.48, 0.96, 0.94,  1.32,  0.52,  0.42, 17, 'shell_03'], // R-shoulder
    [ 0.39, 0.92,  0.39, 0.78, 1.00, 0.81,  1.16,  0.18,  0.86, 18, 'shell_04'], // R-leg/skirt (closes center slit & covers coarse lip)
    [-0.39, 0.92,  0.39, 0.78, 1.00, 0.81, -1.16,  0.18,  0.86, 19, 'shell_05'], // L-leg/skirt
    [ 0.00, 2.015, 0.56, 1.52, 1.26, 0.47,  0.00,  0.44,  1.28, 20, 'shell_06'], // torso front (seamlessly fills Stage 1 front!)
    [ 0.00, 3.04,  0.06, 1.32, 0.88, 0.92,  0.00,  0.76,  0.64, 21, 'shell_07'], // head enclosure (covers coarse_blockout!)
    [-0.72, 1.72, -0.06, 0.36, 1.18, 0.70, -1.30,  0.32, -0.38, 22, 'shell_08'], // arm L side
    [ 0.72, 1.72, -0.06, 0.36, 1.18, 0.70,  1.30,  0.32, -0.38, 23, 'shell_09'], // arm R side
    [-0.42, 2.74, -0.50, 0.80, 1.22, 0.44, -0.96,  0.56, -1.06, 24, 'shell_10'], // rear upper L
    [ 0.42, 2.74, -0.50, 0.80, 1.22, 0.44,  0.96,  0.56, -1.06, 25, 'shell_11'], // rear upper R
    [-0.42, 1.28, -0.50, 0.80, 1.44, 0.44, -0.92,  0.18, -1.08, 26, 'shell_12'], // rear lower L
    [ 0.42, 1.28, -0.50, 0.80, 1.44, 0.44,  0.92,  0.18, -1.08, 27, 'shell_13'], // rear lower R
    [ 0.00, 0.24,  0.00, 1.72, 0.26, 1.56,  0.00,  0.10,  0.92, 28, 'shell_14'], // plinth skirt release
  ];
  const shellChunks = shellDefs.map(([x, y, z, w, h, d, ox, oy, oz, step, shellId]) => ({
    mesh: part(shellGroup, new T.BoxGeometry(w, h, d), chunkMat, x, y, z),
    base: new T.Vector3(x, y, z),
    out: new T.Vector3(ox, oy, oz),
    step,
    shellId,
  }));

  // ---- 7 Brass Pointing-Machine Benchmark Pins (raycast-snapped to exact coarse_blockout surface!) ----
  const pinsGroup = group(root, 'pointing-pins');
  const pinMat = new T.MeshStandardMaterial({ color: '#d8a45c', roughness: 0.28, metalness: 0.84 });
  const pinGeo = new T.SphereGeometry(0.044, 14, 12);
  const pinDefs = [
    { pinId: 'pin_crown',      appearStep: 15, origin: [ 0.00, 3.66, 0.90], dir: [0, -0.18, -1], fallback: [ 0.00, 3.58, 0.56] },
    { pinId: 'pin_shoulder_l', appearStep: 16, origin: [-0.52, 2.26, 0.95], dir: [0,  0.00, -1], fallback: [-0.52, 2.26, 0.34] },
    { pinId: 'pin_shoulder_r', appearStep: 17, origin: [ 0.52, 2.26, 0.95], dir: [0,  0.00, -1], fallback: [ 0.52, 2.26, 0.34] },
    { pinId: 'pin_knees',      appearStep: 18, origin: [ 0.00, 0.86, 0.95], dir: [0,  0.00, -1], fallback: [ 0.00, 0.86, 0.42] },
    { pinId: 'pin_chest',      appearStep: 20, origin: [ 0.00, 2.04, 0.95], dir: [0,  0.00, -1], fallback: [ 0.00, 2.04, 0.46] },
    { pinId: 'pin_chin',       appearStep: 21, origin: [ 0.00, 2.86, 0.95], dir: [0,  0.00, -1], fallback: [ 0.00, 2.86, 0.52] },
    { pinId: 'pin_plinth',     appearStep: 28, origin: [ 0.00, 0.28, 1.05], dir: [0,  0.00, -1], fallback: [ 0.00, 0.28, 0.72] },
  ];
  const pins = pinDefs.map(def => {
    const mesh = new T.Mesh(pinGeo, pinMat);
    mesh.position.set(...def.fallback);
    mesh.visible = false;
    pinsGroup.add(mesh);
    return { ...def, mesh };
  });

  // ---- Progressive Vertex-Morphed Statue + Receding Quarry Backing Matrix ----
  const statueGroup = group(root, 'statue-holder');
  const morphHolder = group(statueGroup, 'morph-statue');
  const backMatrixGroup = group(statueGroup, 'backing-matrix');
  const backMain = part(backMatrixGroup, new T.BoxGeometry(1.62, 3.52, 0.42), roughBlockMat, 0, 1.88, -0.78);
  const backWingL = part(backMatrixGroup, new T.BoxGeometry(0.36, 3.00, 0.42), roughBlockMat, -0.74, 1.66, -0.72);
  const backWingR = part(backMatrixGroup, new T.BoxGeometry(0.36, 3.00, 0.42), roughBlockMat,  0.74, 1.66, -0.72);
  backMatrixGroup.visible = false;

  // Ambient polish dust veil
  const dustTex = getSoftDustTexture();
  const mistMat = new T.MeshBasicMaterial({ map: dustTex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
  const polishVeil = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), mistMat);
  polishVeil.rotation.x = -Math.PI / 2;
  polishVeil.position.y = 0.08;
  polishVeil.visible = false;
  statueGroup.add(polishVeil);

  const progressiveEntries = [];
  const morphMats = [];
  let roughLoaded = false;
  let refinedLoaded = false;
  let lastAppliedN = -999;
  let heroHidden = false;
  let lastDebug = {
    stage: 1,
    morphCoarse: 1,
    morphMid: 0,
    morphFine: 0,
    activeShellCount: 26,
    activePinCount: 0,
    avgPolish: 0,
    avgDetail: 0,
    guideLevel: 0,
    shellCoreFrontVisible: false,
  };

  const localP = new Float32Array(REGION_COUNT);
  const localCnt = new Float32Array(REGION_COUNT);
  const regW3 = new Float32Array(REGION_COUNT);
  const regW4 = new Float32Array(REGION_COUNT);
  const regW5 = new Float32Array(REGION_COUNT);
  const regPolish = new Float32Array(REGION_COUNT);

  const rawTint = new T.Color('#ded9cf');
  const coolWhite = new T.Color('#e6e8ec');
  const warmWhite = new T.Color('#f0e8da');
  const stoneTint = new T.Color();
  const toneTint = new T.Color();
  const STATUE_H = 3.84;

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function classifyVertexRegionFeathered(xN, yNorm, zN) {
    const bands = [
      { hi: 0.105, loR: REGION_IDS.plinth, hiR: REGION_IDS.legs },
      { hi: 0.215, loR: REGION_IDS.legs, hiR: zN < -0.10 ? REGION_IDS.back_low : REGION_IDS.robe_low },
      { hi: 0.305, loR: zN < -0.10 ? REGION_IDS.back_low : REGION_IDS.robe_low, hiR: (Math.abs(xN) > 0.42 && zN >= -0.18) ? REGION_IDS.hands : (zN < -0.10 ? REGION_IDS.back_low : REGION_IDS.torso_mid) },
      { hi: 0.395, loR: (Math.abs(xN) > 0.42 && zN >= -0.18) ? REGION_IDS.hands : (zN < -0.10 ? REGION_IDS.back_low : REGION_IDS.torso_mid), hiR: xN < -0.42 ? REGION_IDS.arm_l : (xN > 0.42 ? REGION_IDS.arm_r : (zN < -0.08 ? REGION_IDS.back_low : REGION_IDS.torso_mid)) },
      { hi: 0.485, loR: xN < -0.42 ? REGION_IDS.arm_l : (xN > 0.42 ? REGION_IDS.arm_r : (zN < -0.08 ? REGION_IDS.back_low : REGION_IDS.torso_mid)), hiR: xN < -0.42 ? REGION_IDS.arm_l : (xN > 0.42 ? REGION_IDS.arm_r : (zN < -0.08 ? REGION_IDS.back_up : REGION_IDS.torso_front)) },
      { hi: 0.615, loR: xN < -0.42 ? REGION_IDS.arm_l : (xN > 0.42 ? REGION_IDS.arm_r : (zN < -0.08 ? REGION_IDS.back_up : REGION_IDS.torso_front)), hiR: REGION_IDS.neck },
      { hi: 0.695, loR: REGION_IDS.neck, hiR: REGION_IDS.head_mass },
      { hi: 0.875, loR: REGION_IDS.head_mass, hiR: REGION_IDS.hair },
    ];
    const halfFeather = 0.055;
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i];
      if (yNorm < b.hi - halfFeather) return [b.loR, b.loR, 0];
      if (yNorm <= b.hi + halfFeather) {
        return [b.loR, b.hiR, smoothstep(b.hi - halfFeather, b.hi + halfFeather, yNorm)];
      }
    }
    return [REGION_IDS.hair, REGION_IDS.hair, 0];
  }

  /**
   * Smooth faceted-to-smooth normal crossfade + true gallery porcelain Carrara polish!
   * Eliminates abrupt Q42->Q43 flatShading snap and gives Stage 6 crisp clearcoat sheen.
   */
  function installDetailPolishShader(m, { isWebGL2 = true } = {}) {
    if (!isWebGL2) return; // Skip dFdx/dFdy injection on WebGL1 mobile browsers to prevent invisible mesh shader compile failure
    m.customProgramCacheKey = () => 'm17-progressive-marble-v8';
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aPolish;\nattribute float aDetail;\nvarying float vPolish;\nvarying float vDetail;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvPolish = aPolish;\nvDetail = aDetail;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vPolish;\nvarying float vDetail;'
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
          float facetMix = 1.0 - smoothstep(0.22, 0.60, vDetail);
          if (facetMix > 0.001) {
            vec3 flatN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
            normal = normalize(mix(normal, flatN, facetMix * 0.88));
          }`
        )
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.84, 0.82, 0.78), diffuseColor.rgb, 0.22 + vDetail * 0.78);\ndiffuseColor.rgb *= (1.0 + vPolish * 0.08);'
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, vPolish);'
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat = mix(0.0, 0.94, vPolish);
            material.clearcoatRoughness = mix(0.55, 0.08, vPolish);
          #endif`
        );
    };
  }

  function normalizeTripletArray(arr) {
    for (let i = 0; i < arr.length; i += 3) {
      const len = Math.hypot(arr[i], arr[i + 1], arr[i + 2]) || 1;
      arr[i] /= len; arr[i + 1] /= len; arr[i + 2] /= len;
    }
  }

  function visChainPin(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  // Solid, non-shrinking stone surfaces currently exposed along each pin's drill axis (origin -> dir).
  // Includes outer monolith chunks, inner quarry-shell chunks and the progressive statue so pins never sit buried inside blocks.
  function collectSolidPinTargets() {
    const out = [];
    const pushSolid = (grp) => {
      if (!grp || !visChainPin(grp)) return;
      grp.traverse(o => {
        if (!o.isMesh || !visChainPin(o)) return;
        if (o.scale.x < 0.85) return; // skip flying/shrinking peel debris well into flight; keep just-starting solid shells
        out.push(o);
      });
    };
    pushSolid(blockGroup);
    pushSolid(shellGroup);
    if (refinedLoaded && morphHolder.visible && visChainPin(morphHolder)) {
      for (const e of progressiveEntries) if (e.mesh && visChainPin(e.mesh)) out.push(e.mesh);
    }
    return out;
  }

  function computePinSurfaceTarget(pin, stoneMeshes, rc) {
    const originW = root.localToWorld(new T.Vector3(...pin.origin));
    const dirW = new T.Vector3(...pin.dir).normalize().transformDirection(root.matrixWorld);
    rc.set(originW, dirW);
    rc.near = 0; rc.far = 2.5;
    const hits = stoneMeshes.length ? rc.intersectObjects(stoneMeshes, false) : [];
    const dirL = new T.Vector3(...pin.dir).normalize();
    if (hits.length > 0) {
      const hit = hits[0];
      const hitLocal = root.worldToLocal(hit.point.clone());
      const nLocal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(root.matrixWorld.clone().invert()).normalize()
        : dirL.clone().negate();
      if (nLocal.dot(dirL) > 0) nLocal.negate();
      return hitLocal.addScaledVector(nLocal, 0.022);
    }
    return new T.Vector3(...pin.fallback);
  }

  let lastPinOuterN = -999;
  function projectPinsOntoStatue() {
    root.updateMatrixWorld(true);
    blockGroup.updateMatrixWorld(true);
    shellGroup.updateMatrixWorld(true);
    morphHolder.updateMatrixWorld(true);
    const stoneMeshes = collectSolidPinTargets();
    const rc = new T.Raycaster();
    for (const pin of pins) {
      pin.targetPos = computePinSurfaceTarget(pin, stoneMeshes, rc);
      pin.mesh.position.copy(pin.targetPos);
      pin.hasSeated = false; // re-seat on first actual appearance step, then lock
    }
  }

  function getPinLocal(pinId) {
    const pin = pins.find(p => p.pinId === pinId);
    if (!pin) return null;
    const world = pin.mesh.getWorldPosition(new T.Vector3());
    const local = parent.worldToLocal(world);
    return [local.x, local.y, local.z];
  }

async function fetchGlbWithRetry(url, { retries = 2, timeoutMs = 25000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ac.signal, cache: 'default' });
      if (!res.ok) throw Error('HTTP ' + res.status);
      const expectedLen = Number(res.headers.get('content-length') || 0);
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < 20) throw Error('GLB 文件不完整');
      if (expectedLen > 0 && bytes.byteLength < expectedLen) throw Error('GLB 下载被截断');
      const dv = new DataView(bytes);
      if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) throw Error('无效 glTF 2.0');
      return bytes;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || Error('GLB 下载失败');
}

  async function loadAssets({ isMobile = false, isWebGL2 = true } = {}) {
    try {
      const candidates = [
        new URL('../models/statue-progressive_v2.glb', import.meta.url),
        new URL('../models/statue-progressive.glb', import.meta.url),
      ];
      let bytes = null;
      let lastErr = null;
      for (const url of candidates) {
        try {
          bytes = await fetchGlbWithRetry(url, { retries: isMobile ? 2 : 1, timeoutMs: isMobile ? 28000 : 18000 });
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!bytes) throw lastErr || Error('雕塑模型下载失败');
      const gltf = await new GLTFLoader().parseAsync(bytes, '');
      bytes = null;
      const obj = gltf.scene;
      const b = new T.Box3().setFromObject(obj, true);
      const sz = b.getSize(new T.Vector3());
      const ct = b.getCenter(new T.Vector3());
      const scale = STATUE_H / Math.max(0.01, sz.y);
      obj.scale.setScalar(scale);
      obj.position.set(-ct.x * scale, -b.min.y * scale, -ct.z * scale);

      obj.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        const g = o.geometry.clone();
        const posAttr = g.attributes.position;
        const nrmAttr = g.attributes.normal;
        const vCount = posAttr.count;
        const posBasis = new Float32Array(posAttr.array);
        const nrmBasis = new Float32Array(nrmAttr.array);
        normalizeTripletArray(nrmBasis);

        let posCoarse, posMid, posFine, nrmCoarse, nrmMid, nrmFine;
        const mPos = g.morphAttributes?.position;
        const mNrm = g.morphAttributes?.normal;
        if (mPos && mPos.length >= 3) {
          const isRel = !!g.morphTargetsRelative;
          const buildPos = (attr) => {
            const out = new Float32Array(posBasis.length);
            const src = attr.array;
            for (let i = 0; i < out.length; i++) out[i] = isRel ? posBasis[i] + src[i] : src[i];
            return out;
          };
          const buildNrm = (attr) => {
            const out = new Float32Array(nrmBasis.length);
            if (!attr) { out.set(nrmBasis); return out; }
            const src = attr.array;
            for (let i = 0; i < out.length; i++) out[i] = isRel ? nrmBasis[i] + src[i] : src[i];
            normalizeTripletArray(out);
            return out;
          };
          posCoarse = buildPos(mPos[0]);
          posMid    = buildPos(mPos[1]);
          posFine   = buildPos(mPos[2]);
          nrmCoarse = buildNrm(mNrm?.[0]);
          nrmMid    = buildNrm(mNrm?.[1]);
          nrmFine   = buildNrm(mNrm?.[2]);
        } else {
          posCoarse = new Float32Array(posBasis);
          posMid = new Float32Array(posBasis);
          posFine = new Float32Array(posBasis);
          nrmCoarse = new Float32Array(nrmBasis);
          nrmMid = new Float32Array(nrmBasis);
          nrmFine = new Float32Array(nrmBasis);
        }

        g.morphAttributes = {};
        g.morphTargetsRelative = false;
        o.morphTargetInfluences = undefined;
        o.morphTargetDictionary = undefined;

        const regionIds = new Uint8Array(vCount);
        const regionIdsB = new Uint8Array(vCount);
        const regionMix = new Float32Array(vCount);
        const halfX = Math.max(0.001, sz.x * 0.5);
        const halfZ = Math.max(0.001, sz.z * 0.5);
        const spanY = Math.max(0.001, sz.y);
        for (let i = 0; i < vCount; i++) {
          const i3 = i * 3;
          const xN = (posBasis[i3] - ct.x) / halfX;
          const yNorm = clamp((posBasis[i3 + 1] - b.min.y) / spanY);
          const zN = (posBasis[i3 + 2] - ct.z) / halfZ;
          const [ra, rb, mx] = classifyVertexRegionFeathered(xN, yNorm, zN);
          regionIds[i] = ra;
          regionIdsB[i] = rb;
          regionMix[i] = mx;
        }

        const polishAttr = new T.Float32BufferAttribute(new Float32Array(vCount), 1);
        const detailAttr = new T.Float32BufferAttribute(new Float32Array(vCount), 1);
        g.setAttribute('aPolish', polishAttr);
        g.setAttribute('aDetail', detailAttr);

        posAttr.array.set(posCoarse);
        nrmAttr.array.set(nrmCoarse);
        posAttr.needsUpdate = true;
        nrmAttr.needsUpdate = true;
        g.computeBoundingBox();
        g.computeBoundingSphere();

        o.geometry = g;
        progressiveEntries.push({
          mesh: o,
          geometry: g,
          vCount,
          posAttr,
          nrmAttr,
          polishAttr,
          detailAttr,
          posBasis,
          posCoarse,
          posMid,
          posFine,
          nrmBasis,
          nrmCoarse,
          nrmMid,
          nrmFine,
          regionIds,
          regionIdsB,
          regionMix,
        });

        const srcMat = [o.material].flat().filter(Boolean)[0];
        const phys = isWebGL2
          ? new T.MeshPhysicalMaterial({
              color: '#e5dfd5',
              map: srcMat?.map || map,
              normalMap: srcMat?.normalMap || null,
              normalScale: new T.Vector2(0.0, 0.0),
              bumpMap: clawBump,
              bumpScale: 0.044,
              roughness: 0.92,
              metalness: 0.02,
              clearcoat: isMobile ? 0.0 : 0.01,
              clearcoatRoughness: 0.12,
              envMapIntensity: isMobile ? 0.55 : 0.65,
              flatShading: false, // smooth-to-faceted crossfade happens seamlessly per-region in shader!
            })
          : new T.MeshStandardMaterial({
              color: '#e5dfd5',
              map: srcMat?.map || map,
              bumpMap: clawBump,
              bumpScale: 0.036,
              roughness: 0.88,
              metalness: 0.02,
            });
        if (phys.map) { phys.map.anisotropy = isMobile ? 2 : 4; phys.map.colorSpace = T.SRGBColorSpace; }
        installDetailPolishShader(phys, { isWebGL2 });
        o.material = phys;
        morphMats.push(phys);
      });

      morphHolder.add(obj);
      roughLoaded = true;
      refinedLoaded = true;
      lastAppliedN = -999;
      projectPinsOntoStatue();
      return true;
    } catch (e) {
      console.warn('雕塑模型加载异常:', e.message);
      return false;
    }
  }

  function fillLocalProgress(stageNum, n) {
    localP.fill(0);
    localCnt.fill(0);
    const list = stageSchedules[stageNum];
    let allDone = 0;
    let allCnt = 0;
    for (let i = 0; i < list.length; i++) {
      const { step, rid } = list[i];
      const p = clamp(n - (step - 1));
      if (rid === 0) {
        allDone += p;
        allCnt++;
      } else {
        localP[rid] += p;
        localCnt[rid] += 1;
      }
    }
    const allAvg = allCnt > 0 ? allDone / allCnt : 0;
    for (let r = 1; r < REGION_COUNT; r++) {
      if (localCnt[r] > 0) {
        localP[r] = clamp(Math.max(localP[r] / localCnt[r], allAvg));
      } else {
        localP[r] = allAvg;
      }
    }
    localP[0] = allAvg;
  }

  function applyProgressiveGeometry(n) {
    if (!progressiveEntries.length) return;
    if (Math.abs(n - lastAppliedN) <= 0.015) return;
    lastAppliedN = n;

    const g3 = clamp((n - 28) / 14);
    const g4 = clamp((n - 42) / 14);
    const g5 = clamp((n - 56) / 13);
    const g6 = clamp((n - 69) / 13);

    fillLocalProgress(3, n);
    for (let r = 0; r < REGION_COUNT; r++) regW3[r] = n >= 42 ? 1 : (n <= 28 ? 0 : clamp(0.55 * g3 + 0.45 * localP[r]));
    fillLocalProgress(4, n);
    for (let r = 0; r < REGION_COUNT; r++) regW4[r] = n >= 56 ? 1 : (n <= 42 ? 0 : clamp(0.55 * g4 + 0.45 * localP[r]));
    fillLocalProgress(5, n);
    for (let r = 0; r < REGION_COUNT; r++) regW5[r] = n >= 69 ? 1 : (n <= 56 ? 0 : clamp(0.50 * g5 + 0.50 * localP[r]));
    fillLocalProgress(6, n);
    // Start polishing smoothly RIGHT on Q70 (n=69->70)!
    for (let r = 0; r < REGION_COUNT; r++) regPolish[r] = n >= 82 ? 1 : (n <= 69 ? 0 : clamp(0.40 * g6 + 0.60 * localP[r]));

    let sumPolish = 0;
    let sumDetail = 0;
    let totalVerts = 0;

    for (let eIdx = 0; eIdx < progressiveEntries.length; eIdx++) {
      const e = progressiveEntries[eIdx];
      const posOut = e.posAttr.array;
      const nrmOut = e.nrmAttr.array;
      const polOut = e.polishAttr.array;
      const detOut = e.detailAttr.array;
      const { vCount, regionIds, regionIdsB, regionMix, posCoarse, posMid, posFine, posBasis, nrmCoarse, nrmMid, nrmFine, nrmBasis } = e;

      for (let i = 0; i < vCount; i++) {
        const ra = regionIds[i];
        const rb = regionIdsB[i];
        const mx = regionMix[i];
        const i3 = i * 3;
        let ax, ay, az, bx, by, bz, anx, any, anz, bnx, bny, bnz, w, detail, pol;

        if (n < 28) {
          posOut[i3] = posCoarse[i3];
          posOut[i3 + 1] = posCoarse[i3 + 1];
          posOut[i3 + 2] = posCoarse[i3 + 2];
          nrmOut[i3] = nrmCoarse[i3];
          nrmOut[i3 + 1] = nrmCoarse[i3 + 1];
          nrmOut[i3 + 2] = nrmCoarse[i3 + 2];
          detOut[i] = 0;
          polOut[i] = 0;
          continue;
        } else if (n < 42) {
          w = regW3[ra] * (1 - mx) + regW3[rb] * mx;
          ax = posCoarse[i3]; ay = posCoarse[i3 + 1]; az = posCoarse[i3 + 2];
          bx = posMid[i3];    by = posMid[i3 + 1];    bz = posMid[i3 + 2];
          anx = nrmCoarse[i3]; any = nrmCoarse[i3 + 1]; anz = nrmCoarse[i3 + 2];
          bnx = nrmMid[i3];    bny = nrmMid[i3 + 1];    bnz = nrmMid[i3 + 2];
          detail = 0.35 * w;
          pol = 0;
        } else if (n < 56) {
          w = regW4[ra] * (1 - mx) + regW4[rb] * mx;
          ax = posMid[i3];  ay = posMid[i3 + 1];  az = posMid[i3 + 2];
          bx = posFine[i3]; by = posFine[i3 + 1]; bz = posFine[i3 + 2];
          anx = nrmMid[i3];  any = nrmMid[i3 + 1];  anz = nrmMid[i3 + 2];
          bnx = nrmFine[i3]; bny = nrmFine[i3 + 1]; bnz = nrmFine[i3 + 2];
          detail = 0.35 + 0.30 * w;
          pol = 0;
        } else if (n < 69) {
          w = regW5[ra] * (1 - mx) + regW5[rb] * mx;
          ax = posFine[i3];  ay = posFine[i3 + 1];  az = posFine[i3 + 2];
          bx = posBasis[i3]; by = posBasis[i3 + 1]; bz = posBasis[i3 + 2];
          anx = nrmFine[i3];  any = nrmFine[i3 + 1];  anz = nrmFine[i3 + 2];
          bnx = nrmBasis[i3]; bny = nrmBasis[i3 + 1]; bnz = nrmBasis[i3 + 2];
          detail = 0.65 + 0.35 * w;
          pol = 0;
        } else {
          posOut[i3] = posBasis[i3];
          posOut[i3 + 1] = posBasis[i3 + 1];
          posOut[i3 + 2] = posBasis[i3 + 2];
          nrmOut[i3] = nrmBasis[i3];
          nrmOut[i3 + 1] = nrmBasis[i3 + 1];
          nrmOut[i3 + 2] = nrmBasis[i3 + 2];
          detOut[i] = 1;
          pol = regPolish[ra] * (1 - mx) + regPolish[rb] * mx;
          polOut[i] = pol;
          sumDetail += 1;
          sumPolish += pol;
          continue;
        }

        const iw = 1 - w;
        posOut[i3] = ax * iw + bx * w;
        posOut[i3 + 1] = ay * iw + by * w;
        posOut[i3 + 2] = az * iw + bz * w;
        let nx = anx * iw + bnx * w;
        let ny = any * iw + bny * w;
        let nz = anz * iw + bnz * w;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nrmOut[i3] = nx / nLen;
        nrmOut[i3 + 1] = ny / nLen;
        nrmOut[i3 + 2] = nz / nLen;
        detOut[i] = detail;
        polOut[i] = pol;
        sumDetail += detail;
        sumPolish += pol;
      }

      totalVerts += vCount;
      e.posAttr.needsUpdate = true;
      e.nrmAttr.needsUpdate = true;
      e.polishAttr.needsUpdate = true;
      e.detailAttr.needsUpdate = true;
    }

    const avgDetail = totalVerts > 0 ? sumDetail / totalVerts : 0;
    const avgPolish = totalVerts > 0 ? sumPolish / totalVerts : 0;

    lastDebug.morphCoarse = Number((n < 28 ? 1 : n < 42 ? (1 - g3) : 0).toFixed(3));
    lastDebug.morphMid    = Number((n < 28 ? 0 : n < 42 ? g3 : n < 56 ? (1 - g4) : 0).toFixed(3));
    lastDebug.morphFine   = Number((n < 42 ? 0 : n < 56 ? g4 : n < 69 ? (1 - g5) : 0).toFixed(3));
    lastDebug.avgDetail   = Number(avgDetail.toFixed(3));
    lastDebug.avgPolish   = Number(avgPolish.toFixed(3));
  }

  function animateSlabList(list, n) {
    let active = 0;
    for (let i = 0; i < list.length; i++) {
      const ch = list[i];
      const p = clamp((n - (ch.step - 1)) / 0.96);
      if (p >= 1) {
        ch.mesh.visible = false;
      } else {
        active++;
        ch.mesh.visible = true;
        const e = ease(p);
        ch.mesh.position.copy(ch.base).addScaledVector(ch.out, e * 1.32);
        ch.mesh.rotation.set(e * 0.50, e * 0.80, e * 0.36);
        ch.mesh.scale.setScalar(Math.max(0.01, 1 - e * 0.94));
      }
    }
    return active;
  }

  function stageOf(n) {
    for (let i = 0; i < STAGE_RANGES.length; i++) {
      if (n < STAGE_RANGES[i][1]) return i + 1;
    }
    return 6;
  }

  function update(n, marks, action, pulse, style) {
    if (heroHidden) {
      blockGroup.visible = false;
      shellGroup.visible = false;
      pinsGroup.visible = false;
      statueGroup.visible = false;
      revealPlinth.visible = true;
      revealPlinth.rotation.y = style.plinthTwist * 0.32;
      return;
    }
    revealPlinth.visible = false;
    statueGroup.visible = true;

    // Update inverse matrix for turntable-locked front guide projection
    root.updateMatrixWorld(true);
    sculpInvMat.copy(root.matrixWorld).invert();

    // Update Q1–Q2 projected guide texture directly ON the real monolith front faces!
    const guideLevel = n < 0.05 ? 0 : n < 1.5 ? 1 : 2;
    if (n > 0.01 && n < 20.5) {
      updateProgressiveGuideCanvas(n);
      guideStrength.value = n < 14 ? 0.96 : Math.max(0, 0.96 * (1 - ease((n - 14) / 6.0)));
    } else {
      guideStrength.value = 0.0;
    }

    // ---- 1) Stage 1 & 2 outer blocks + inner quarry shell ----
    blockGroup.visible = n < 24;
    monolithBase.visible = n < 24;
    const activePitch = blockGroup.visible ? animateSlabList(pitchChunks, n) : 0;

    shellGroup.visible = n < 28.1;
    const activeInner = shellGroup.visible ? animateSlabList(shellChunks, n) : 0;

    // ---- 2) 7 Brass pointing-machine pins (raycast-seated, smooth Q28..Q30.5 fade out!) ----
    const pinFadeOut = n < 30.0 ? 1.0 : Math.max(0, 1 - ease((n - 30.0) / 2.5));
    pinsGroup.visible = n >= 14.0 && pinFadeOut > 0.02;
    let activePins = 0;
    if (pinsGroup.visible) {
      morphHolder.visible = refinedLoaded && n >= 14;
      blockGroup.updateMatrixWorld(true);
      shellGroup.updateMatrixWorld(true);
      morphHolder.updateMatrixWorld(true);
      // Benchmark pins stay FIXED once seated: seat each pin once on the outermost solid stone face at its
      // appearance step, then lock its position until hidden. Never chase flying/peeling shells mid-strike.
      const needTargets = pins.some(p => (n >= p.appearStep - 1.0) && !p.hasSeated);
      const stoneMeshes = needTargets ? collectSolidPinTargets() : null;
      const pinRc = needTargets ? new T.Raycaster() : null;
      lastPinOuterN = n;
      for (let i = 0; i < pins.length; i++) {
        const pin = pins[i];
        // Each pin is fully present before its own strike step begins (step k runs n from k-1 to k).
        const show = n >= pin.appearStep - 1.0;
        pin.mesh.visible = show;
        if (show) {
          pin.mesh.scale.setScalar(Math.max(0.01, pinFadeOut));
          if (!pin.hasSeated) {
            pin.targetPos = computePinSurfaceTarget(pin, stoneMeshes || collectSolidPinTargets(), pinRc || new T.Raycaster());
            pin.mesh.position.copy(pin.targetPos);
            pin.hasSeated = true;
          }
          activePins++;
        } else {
          pin.hasSeated = false;
        }
      }
    }

    // ---- 3) Progressive vertex-morphed statue + backing matrix ----
    morphHolder.visible = refinedLoaded && n >= 14;
    if (refinedLoaded) applyProgressiveGeometry(n);

    const backP = 1 - ease((n - 15) / 14);
    backMatrixGroup.visible = refinedLoaded && n >= 14 && backP > 0.02;
    if (backMatrixGroup.visible) {
      backMain.scale.set(0.68 + backP * 0.32, 0.92 + backP * 0.08, 0.36 + backP * 0.64);
      backMain.position.z = -0.68 - backP * 0.20;
      backWingL.scale.set(backP, 0.85 + backP * 0.15, 0.4 + backP * 0.6);
      backWingR.scale.set(backP, 0.85 + backP * 0.15, 0.4 + backP * 0.6);
      backWingL.position.x = -0.44 - backP * 0.36;
      backWingR.position.x =  0.44 + backP * 0.36;
    }

    // ---- 4) Surface craft progression ----
    const clawP = ease((n - 28) / 14);
    const fineP = ease((n - 42) / 14);
    const raspP = ease((n - 56) / 13);
    const polishP = ease((n - 69) / 13);

    stoneTint.copy(coolWhite).lerp(warmWhite, style.warmth);
    toneTint.copy(rawTint).lerp(stoneTint, ease((n - 28) / 41));
    roughBlockMat.color.copy(toneTint).multiplyScalar(0.95);
    chunkMat.color.copy(toneTint).multiplyScalar(0.93);
    plinthMat.color.copy(stoneTint).multiplyScalar(0.90);

    const ns = n < 28
      ? 0.0
      : n < 42
        ? 0.24 * clawP
        : n < 56
          ? 0.24 + 0.28 * fineP
          : n < 69
            ? 0.52 + 0.44 * raspP
            : 0.96;

    for (let i = 0; i < morphMats.length; i++) {
      const m = morphMats[i];
      m.color.copy(toneTint).multiplyScalar(0.93 + polishP * 0.06);
      m.roughness = clamp(0.92 - clawP * 0.04 - fineP * 0.08 - raspP * 0.16 - polishP * 0.20, 0.32, 0.94);
      m.metalness = 0.01 + polishP * 0.04;
      m.envMapIntensity = 0.48 + polishP * 0.88;
      m.bumpScale = n < 28 ? 0.044 : n < 42 ? 0.044 - clawP * 0.016 : n < 69 ? Math.max(0, 0.028 * (1 - ease((n - 42) / 22))) : 0;
      if (m.normalScale) m.normalScale.set(ns, ns);
    }

    polishVeil.visible = n >= 56 && n < 82;
    if (polishVeil.visible) {
      mistMat.opacity = 0.18 + 0.10 * Math.sin(n * 0.9);
      polishVeil.rotation.z = n * 0.18;
    }

    // ---- 5) Subtle OEJTS posture response ----
    const postP = ease((n - 14) / 18);
    statueGroup.rotation.y = style.plinthTwist * 0.52 * postP;
    statueGroup.rotation.x = -style.headTilt * 0.14 * postP;
    statueGroup.scale.set(
      1 + (style.chestBroad - 1) * 0.38 * postP,
      1,
      1 + (style.chestBroad - 1) * 0.22 * postP
    );

    if (pulse > 0.01 && n < 56) {
      const dir = action?.step % 2 ? 1 : -1;
      statueGroup.rotation.z = dir * 0.008 * pulse;
    } else {
      statueGroup.rotation.z = 0;
    }

    lastDebug.stage = stageOf(n);
    lastDebug.activeShellCount = activePitch + activeInner;
    lastDebug.activePinCount = activePins;
    lastDebug.guideLevel = guideLevel;
    lastDebug.shellCoreFrontVisible = false;
  }

  const _soRaycaster = new T.Raycaster();
  const _soOrig = new T.Vector3();
  const _soDir = new T.Vector3();
  const _soHitL = new T.Vector3();
  const _soInvParent = new T.Matrix4();

  function collectVisibleSolidMeshes(out) {
    const roots = [blockGroup, shellGroup, backMatrixGroup, morphHolder];
    for (const grp of roots) {
      if (!grp || !grp.visible) continue;
      grp.traverse(o => {
        if (!o.isMesh || !o.visible || o === polishVeil) return;
        let p = o.parent;
        while (p && p !== grp) {
          if (!p.visible) return;
          p = p.parent;
        }
        out.push(o);
      });
    }
  }

  /**
   * Cast horizontal rays inward from r = 3.2m along dirXZ(angle) against all visible
   * stone blocks, shells, backing matrix & morphed statue meshes.
   * Returns { tipSurfaceR, bodyObstacleR } in turntable (parent) local radial coords.
   */
  function measureSurfaceStandOff(angle, targetY, bodyMinY = 0, bodyMaxY = 1.96) {
    parent.updateMatrixWorld(true);
    const meshes = [];
    collectVisibleSolidMeshes(meshes);
    if (!meshes.length) return { tipSurfaceR: null, bodyObstacleR: null };

    const sx = Math.sin(angle);
    const cz = Math.cos(angle);
    const tx = cz;
    const tz = -sx;
    _soInvParent.copy(parent.matrixWorld).invert();

    const castOne = (y, lat) => {
      const ox = sx * 3.2 + tx * lat;
      const oz = cz * 3.2 + tz * lat;
      _soOrig.set(ox, y, oz).applyMatrix4(parent.matrixWorld);
      _soDir.set(-sx, 0, -cz).transformDirection(parent.matrixWorld).normalize();
      _soRaycaster.set(_soOrig, _soDir);
      _soRaycaster.near = 0.01;
      _soRaycaster.far = 3.4;
      const hits = _soRaycaster.intersectObjects(meshes, false);
      if (!hits.length) return null;
      _soHitL.copy(hits[0].point).applyMatrix4(_soInvParent);
      return _soHitL.x * sx + _soHitL.z * cz;
    };

    let tipSurfaceR = null;
    for (const lat of [-0.10, 0, 0.10]) {
      const r = castOne(targetY, lat);
      if (r != null && (tipSurfaceR == null || r > tipSurfaceR)) tipSurfaceR = r;
    }

    let bodyObstacleR = null;
    const yLo = Math.max(0.08, bodyMinY + 0.12);
    const yHi = Math.max(yLo + 0.2, bodyMaxY + 0.08);
    for (let i = 0; i < 5; i++) {
      const y = yLo + (yHi - yLo) * (i / 4);
      for (const lat of [-0.30, 0, 0.30]) {
        const r = castOne(y, lat);
        if (r != null && (bodyObstacleR == null || r > bodyObstacleR)) bodyObstacleR = r;
      }
    }
    return { tipSurfaceR, bodyObstacleR };
  }

  return {
    root,
    blockGroup,
    statueGroup,
    revealPlinth,
    loadAssets,
    update,
    setSculptureVisible(v) {
      heroHidden = !v;
      blockGroup.visible = v;
      shellGroup.visible = v;
      pinsGroup.visible = v;
      statueGroup.visible = v;
      revealPlinth.visible = !v;
    },
    getAssetsState: () => ({ roughLoaded, refinedLoaded }),
    getSculptDebug: () => ({ ...lastDebug }),
    getPinLocal,
    measureSurfaceStandOff,
  };
}
