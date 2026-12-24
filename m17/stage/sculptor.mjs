import { T, group, pi } from './geometry.mjs';
import { GLTFLoader } from '../../m16/vendor/loaders/GLTFLoader.js';
import { clamp, ease } from './sculpt-plan.mjs';

/**
 * Parametric non-stretching Florentine trestle platform:
 *  - Seat slab thickness is ALWAYS EXACTLY 0.075m (top surface = lift, NEVER Y-scaled!)
 *  - Rubber foot pads are ALWAYS EXACTLY 0.020m (bottom = y = 0.000m!)
 *  - Only the 4 vertical legs elongate cleanly to span between pad top & seat underside,
 *    and horizontal crossbars (fixed 0.026m thickness) appear dynamically every 0.38m!
 */
const SEAT_THICK = 0.075;
const PAD_THICK = 0.020;

function makeTelescopicStool() {
  const stool = group(null, 'stool');
  const stoolM = new T.MeshStandardMaterial({ color: '#6f5036', roughness: 0.86, flatShading: true });
  const braceM = new T.MeshStandardMaterial({ color: '#4d3624', roughness: 0.90, flatShading: true });
  const padM = new T.MeshStandardMaterial({ color: '#22201d', roughness: 0.94, flatShading: true });

  const seat = new T.Mesh(new T.CylinderGeometry(0.40, 0.42, SEAT_THICK, 8), stoolM);
  seat.castShadow = seat.receiveShadow = true;
  seat.name = 'stool-seat';
  stool.add(seat);

  const legPos = [[-0.24, -0.20], [0.24, -0.20], [-0.24, 0.20], [0.24, 0.20]];
  const legGeo = new T.CylinderGeometry(0.032, 0.028, 1.0, 6);
  const legs = [];
  const pads = [];
  for (const [lx, lz] of legPos) {
    const leg = new T.Mesh(legGeo, braceM);
    leg.castShadow = true;
    stool.add(leg);
    legs.push({ mesh: leg, lx, lz });

    const pad = new T.Mesh(new T.CylinderGeometry(0.038, 0.042, PAD_THICK, 8), padM);
    pad.position.set(lx, PAD_THICK * 0.5, lz);
    stool.add(pad);
    pads.push(pad);
  }

  // Up to 4 dynamic horizontal rung tiers (fixed 0.026m height — NEVER stretched!)
  const rungTiers = [];
  for (let t = 0; t < 4; t++) {
    const tier = new T.Group();
    const barF = new T.Mesh(new T.BoxGeometry(0.50, 0.026, 0.028), braceM);
    barF.position.set(0, 0, 0.20);
    const barB = barF.clone(); barB.position.z = -0.20;
    const barL = new T.Mesh(new T.BoxGeometry(0.028, 0.026, 0.42), braceM);
    barL.position.set(-0.24, 0, 0);
    const barR = barL.clone(); barR.position.x = 0.24;
    tier.add(barF, barB, barL, barR);
    tier.position.y = 0.25;
    tier.visible = false;
    stool.add(tier);
    rungTiers.push(tier);
  }

  function setLift(lift) {
    const h = Math.max(SEAT_THICK + PAD_THICK + 0.02, lift);
    stool.position.y = 0;
    stool.scale.set(1, 1, 1);
    seat.position.y = h - SEAT_THICK * 0.5;
    const legBot = PAD_THICK;
    const legTop = h - SEAT_THICK;
    const legLen = Math.max(0.01, legTop - legBot);
    const legMid = (legBot + legTop) * 0.5;
    for (const lg of legs) {
      lg.mesh.position.set(lg.lx, legMid, lg.lz);
      lg.mesh.scale.set(1, legLen, 1);
    }
    const maxRungs = Math.min(rungTiers.length, Math.floor((legLen - 0.08) / 0.36));
    for (let i = 0; i < rungTiers.length; i++) {
      const show = i < maxRungs;
      rungTiers[i].visible = show;
      if (show) {
        const frac = (i + 1) / (maxRungs + 1);
        rungTiers[i].position.y = legBot + legLen * frac;
      }
    }
  }

  function getSeatThickness() {
    return SEAT_THICK;
  }

  stool.visible = false;
  stool.userData.setLift = setLift;
  stool.userData.getSeatThickness = getSeatThickness;
  stool.userData.seatMesh = seat;
  return stool;
}

function makeFallbackSculptor() {
  const root = group(null, 'michelangelo-fallback');
  const m = c => new T.MeshStandardMaterial({ color: c, roughness: 0.88, flatShading: true });
  const body = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, 0.9, 7), m('#a67e58'));
  body.position.y = 0.62;
  const head = new T.Mesh(new T.IcosahedronGeometry(0.30, 1), m('#efc7a4'));
  head.position.y = 1.25;
  root.add(body, head);
  return { root, stool: makeTelescopicStool(), source: 'procedural', bones: { head }, rest: null, tools: null, markers: null };
}

function findBone(obj, aliases) {
  let found = null;
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const list = aliases.map(norm);
  obj.traverse(o => {
    if (found || !o.isBone) return;
    const n = norm(o.name);
    if (list.some(a => n === a || n.endsWith(a) || n.includes(a))) found = o;
  });
  return found;
}

function findNode(obj, exactName) {
  let found = null;
  obj.traverse(o => {
    if (found) return;
    if (o.name === exactName) found = o;
  });
  return found;
}

const _e = new T.Euler(0, 0, 0, 'YXZ');
const _q = new T.Quaternion();
const _dw = new T.Quaternion();
const _invP = new T.Quaternion();

function wrapAngle(a) {
  let r = a;
  while (r > pi) r -= pi * 2;
  while (r < -pi) r += pi * 2;
  return r;
}
function shortestAngle(from, to) {
  return wrapAngle(to - from);
}

// Exact coordinate-descent solved coaxial poses for michelangelo_v2.glb (gap = 0.003–0.018m!)
const COAX_L      = { uX: -1.385, uY: -0.541, uZ: -0.337, fX: -0.198 };
const COAX_R      = { uX: -0.524, uY:  1.301, uZ:  0.574, fX: -0.542 };
const COAX_HIGH_L = { uX: -1.638, uY: -0.341, uZ: -0.454, fX: -0.130 };
const COAX_HIGH_R = { uX: -0.850, uY:  1.025, uZ:  0.750, fX: -0.277 };
const COAX_MLOW_L = { uX: -1.027, uY: -0.713, uZ: -0.325, fX:  0.000 };
const COAX_MLOW_R = { uX: -0.534, uY:  0.977, uZ:  0.900, fX: -0.120 };
const COAX_LOW_L  = { uX: -0.746, uY: -0.588, uZ: -0.546, fX:  0.000 };
const COAX_LOW_R  = { uX: -0.378, uY:  1.028, uZ:  1.025, fX: -0.139 };

// Right-hand single-tool solved reaches (charcoal / rasp / polish — centered at X≈0!)
const RH_MID    = { uX: -1.443, uY: 0.832, uZ: 0.720, fX: 0.000 };
const RH_HIGH   = { uX: -1.462, uY: 0.945, uZ: 0.567, fX: 0.000 };
const RH_CROUCH = { uX: -0.678, uY: 0.833, uZ: 0.592, fX: 0.000 };

function lerpPose(a, b, t) {
  return {
    uX: a.uX + (b.uX - a.uX) * t,
    uY: a.uY + (b.uY - a.uY) * t,
    uZ: a.uZ + (b.uZ - a.uZ) * t,
    fX: a.fX + (b.fX - a.fX) * t,
  };
}

/**
 * 3-tier height reach solver (built directly on solved michelangelo_v2.glb kinematics):
 *  - High (targetY > 1.72): telescopic platform + smooth blend toward COAX_HIGH -> hits up to 3.55m cleanly
 *  - Mid  (0.95..1.72)    : flat standing + smooth blend COAX_MID <-> COAX_HIGH
 *  - Low  (targetY < 0.95): deepened grounded crouch (bootMinY=+0.009m) + COAX_LOW <-> COAX_MLOW
 */
function solveReachProfile(targetY, allowWork) {
  if (!allowWork) {
    return {
      wantsCrouch: false,
      wantsStool: false,
      targetRootY: 0,
      armPitch: 0,
      rShiftZ: 0,
      lowBlend: 0,
      highBlend: 0,
      baseL: COAX_L,
      baseR: COAX_R,
      tipLocalY: 1.22,
      reachZ: 0.68,
    };
  }
  if (targetY < 0.95) {
    const lowBlend = clamp((targetY - 0.54) / 0.24);
    const baseL = lerpPose(COAX_LOW_L, COAX_MLOW_L, lowBlend);
    const baseR = lerpPose(COAX_LOW_R, COAX_MLOW_R, lowBlend);
    return {
      wantsCrouch: true,
      wantsStool: false,
      targetRootY: 0,
      armPitch: 0,
      rShiftZ: 0,
      lowBlend,
      highBlend: 0,
      baseL,
      baseR,
      tipLocalY: 0.58 + lowBlend * 0.18,
      reachZ: 0.60,
    };
  }
  if (targetY <= 1.56) {
    const highBlend = clamp((targetY - 1.22) / 0.24);
    const baseL = lerpPose(COAX_L, COAX_HIGH_L, highBlend);
    const baseR = lerpPose(COAX_R, COAX_HIGH_R, highBlend);
    return {
      wantsCrouch: false,
      wantsStool: false,
      targetRootY: 0,
      armPitch: 0,
      rShiftZ: 0,
      lowBlend: 0,
      highBlend,
      baseL,
      baseR,
      tipLocalY: 1.22 + highBlend * 0.21,
      reachZ: 0.68 - highBlend * 0.10,
    };
  }
  // Elevated reach on non-stretching telescopic platform (constant 0.075m seat!)
  const stoolLift = clamp(targetY - 1.43, 0.22, 1.98);
  return {
    wantsCrouch: false,
    wantsStool: true,
    targetRootY: stoolLift,
    armPitch: 0,
    rShiftZ: 0,
    lowBlend: 0,
    highBlend: 1,
    baseL: COAX_HIGH_L,
    baseR: COAX_HIGH_R,
    tipLocalY: 1.43,
    reachZ: 0.56,
  };
}

/**
 * Authentic 6-stage marble sculptor controller (v2 clean 17-bone rig + 7 standalone swappable tools!).
 */
export function makeSculptor(parent, onAmbientTap, getPinLocal = null) {
  const anchor = group(parent, 'sculptor-anchor', 1.12, 0, 1.28);
  let orbitAngle = 0.72;
  let targetAngle = 0.72;
  let orbitRadius = 1.54;
  let targetRadius = 1.54;
  let walkPhase = 0;

  let rig = makeFallbackSculptor();
  anchor.add(rig.stool);
  anchor.add(rig.root);

  function captureRestSpace(wrap, bones) {
    wrap.updateMatrixWorld(true);
    const wrapWQ = wrap.getWorldQuaternion(new T.Quaternion());
    const invWrapQ = wrapWQ.clone().invert();
    const rest = new Map();
    for (const b of Object.values(bones)) {
      if (!b) continue;
      const pWQ = b.parent ? b.parent.getWorldQuaternion(new T.Quaternion()) : new T.Quaternion();
      const bWQ = b.getWorldQuaternion(new T.Quaternion());
      const pToWrap = invWrapQ.clone().multiply(pWQ);
      rest.set(b, {
        localQ: b.quaternion.clone(),
        pToWrap,
        invPToWrap: pToWrap.clone().invert(),
        bToWrap: invWrapQ.clone().multiply(bWQ),
      });
    }
    return rest;
  }

  function poseBone(bone, rx, ry, rz) {
    if (!bone || !rig.rest?.has(bone)) return;
    const r = rig.rest.get(bone);
    _e.set(rx, ry, rz, 'YXZ');
    _dw.setFromEuler(_e);
    _invP.copy(r.invPToWrap).multiply(_dw).multiply(r.pToWrap);
    _q.copy(_invP).multiply(r.localQ);
    bone.quaternion.copy(_q);
  }

  let state = 'idleOrbit'; // 'idleOrbit' | 'carve' | 'undoGrumpy' | 'waitReveal' | 'celebrate'
  let technique = 'pitch';
  let actionVariant = 'mark_vert';
  let stateAge = 0;
  let carveAge = 0;
  let arrivedCarve = false;
  let clock = 0;
  let targetY = 2.35;
  let targetImpact = [0, 2.35, 0.80];
  let targetPinId = null;
  let sculptProgress = 0;
  let radiusOffset = 0;
  let crouching = false;
  let strikeAmt = 0.7;
  let strikeTaps = 1;
  let tapFired = [false, false];
  let pendingHitCb = null;
  let celebrateFromStool = false;
  let lookAtCam = 0;
  let undoStartLook = 0;
  let ambientCooldown = 0.9;
  let idlePauseTimer = 0;
  let idleStopIdx = 0;
  const IDLE_STOPS = [-1.04, -0.74, 0.74, 1.04];

  function computeTargetRadius(n, rOff = 0, withStool = false, impX = targetImpact[0], impZ = targetImpact[2], tY = targetY) {
    const stoneR = Math.hypot(impX || 0, impZ || 0);
    const isSingleR = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz' || technique === 'rasp' || technique === 'polish';
    // Exact reach derived from solved tip Z distances (0.45..0.57 single-R, 0.56..0.68 coaxial)!
    const reach = isSingleR
      ? (tY < 0.95 ? 0.44 : withStool ? 0.40 : 0.46)
      : (tY < 0.95 ? 0.54 : withStool ? 0.50 : 0.58);
    const plinthClearMin = n < 14
      ? (withStool ? 1.38 : 1.24)
      : n < 28
        ? (withStool ? 1.22 : 1.10)
        : (withStool ? 0.98 : 0.88);
    return clamp(Math.max(plinthClearMin, stoneR + reach + (rOff || 0) * 0.2), 0.86, 1.80);
  }

  function resolveOrbitAngle(act) {
    if (act && typeof act.orbitAngle === 'number' && Number.isFinite(act.orbitAngle)) {
      const a = wrapAngle(act.orbitAngle);
      // A literal zero is reserved for a square-on front approach. The side
      // fallback below remains in place for near-center nonzero angles.
      if (Math.abs(a) < 0.0001) return 0;
      return Math.abs(a) < 0.62 ? (Math.sign(a || orbitAngle || 1) * 0.68) : a;
    }
    const ix = act?.impact?.[0] ?? act?.x ?? 0;
    const iz = act?.impact?.[2] ?? act?.z ?? 0.5;
    if (Math.abs(ix) < 0.16 && iz >= 0) return (orbitAngle >= 0 ? 1 : -1) * 0.74;
    let ang = Math.atan2(ix * 1.15, Math.max(0.24, Math.abs(iz)) * 0.88);
    if (Math.abs(ang) < 0.62) ang = Math.sign(ix || orbitAngle || -1) * 0.68;
    return wrapAngle(ang);
  }

  function setSculptProgress(n, rOff = radiusOffset) {
    sculptProgress = n;
    radiusOffset = rOff || 0;
    const rp = solveReachProfile(targetY, n < 82 && state !== 'waitReveal' && state !== 'celebrate');
    targetRadius = computeTargetRadius(n, radiusOffset, rp.wantsStool);
  }

  function getContactTargetLocal() {
    const pin = targetPinId ? getPinLocal?.(targetPinId) : null;
    return pin || targetImpact;
  }

  function getContactTargetWorld() {
    const target = getContactTargetLocal();
    return parent.localToWorld(new T.Vector3(target[0], target[1], target[2]));
  }

  function getHitTipWorld() {
    return targetPinId ? getContactTargetWorld() : getChiselTipWorld();
  }

  function getActiveToolNames() {
    if (state === 'waitReveal' || state === 'celebrate') {
      return { r: 'none', l: 'none' };
    }
    const isMark = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz';
    if (isMark) return { r: 'charcoal', l: 'none' };
    if (technique === 'rasp') return { r: 'rasp', l: 'none' };
    if (technique === 'polish') return { r: 'polish', l: 'none' };
    if (technique === 'claw') return { r: 'mallet', l: 'chisel_claw' };
    if (technique === 'flat') return { r: 'mallet', l: 'chisel_flat' };
    return { r: 'mallet', l: 'chisel_point' };
  }

  function syncActiveTools() {
    const t = rig.tools;
    if (!t) return;
    const { r, l } = getActiveToolNames();
    if (t.mallet) t.mallet.visible = (r === 'mallet');
    if (t.charcoal) t.charcoal.visible = (r === 'charcoal');
    if (t.rasp) t.rasp.visible = (r === 'rasp');
    if (t.polish) t.polish.visible = (r === 'polish');
    if (t.chiselPoint) t.chiselPoint.visible = (l === 'chisel_point');
    if (t.chiselClaw) t.chiselClaw.visible = (l === 'chisel_claw');
    if (t.chiselFlat) t.chiselFlat.visible = (l === 'chisel_flat');
  }

  function getActiveTipMarker() {
    const m = rig.markers;
    if (!m) return null;
    const { r, l } = getActiveToolNames();
    if (r === 'charcoal') return m.charcoalTip || null;
    if (r === 'rasp') return m.raspTip || null;
    if (r === 'polish') return m.polishTip || null;
    if (l === 'chisel_claw') return m.clawTip || null;
    if (l === 'chisel_flat') return m.flatTip || null;
    if (l === 'chisel_point') return m.pointTip || null;
    return m.malletFace || null;
  }

  function getActiveButtMarker() {
    const m = rig.markers;
    if (!m) return null;
    const { l } = getActiveToolNames();
    if (l === 'chisel_claw') return m.clawButt || null;
    if (l === 'chisel_flat') return m.flatButt || null;
    if (l === 'chisel_point') return m.pointButt || null;
    return null;
  }

  function getChiselTipWorld(out = new T.Vector3()) {
    const mk = getActiveTipMarker();
    if (mk) return mk.getWorldPosition(out);
    return anchor.getWorldPosition(out).add(new T.Vector3(0, 1.3, 0));
  }

  function getToolGap() {
    const mf = rig.markers?.malletFace;
    const cb = getActiveButtMarker();
    if (!mf || !cb) return null;
    return Number(mf.getWorldPosition(new T.Vector3()).distanceTo(cb.getWorldPosition(new T.Vector3())).toFixed(3));
  }

  function applyStoolAndCrouch(instant = false, dt = 0.016, isWalking = false) {
    const activeWork = state === 'carve' || state === 'idleOrbit';
    const notEnding = state !== 'waitReveal' && state !== 'celebrate';
    const rp = solveReachProfile(targetY, activeWork && notEnding);
    crouching = rp.wantsCrouch;
    if (notEnding) {
      targetRadius = computeTargetRadius(sculptProgress, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY);
    }

    const groundPad = (!rp.wantsStool && notEnding)
      ? (crouching ? 0.022 : (isWalking ? 0.010 : (state === 'undoGrumpy' ? 0.008 : 0.004)))
      : 0;
    const targetRootY = rp.wantsStool ? rp.targetRootY : groundPad;

    if (instant) {
      rig.root.position.y = targetRootY;
    } else {
      const liftSpeed = targetRootY <= 0.03 ? 11.0 : 7.5;
      const nextY = rig.root.position.y + (targetRootY - rig.root.position.y) * Math.min(1, dt * liftSpeed);
      rig.root.position.y = Math.abs(nextY - targetRootY) < 0.008 ? targetRootY : nextY;
    }

    const lift = rig.root.position.y;
    const showStool = lift > 0.12;
    rig.stool.visible = showStool;
    if (showStool) {
      rig.stool.userData.setLift(lift);
    }
    return { rp, targetRootY };
  }

  async function tryLoadCustomGLB(url = new URL('../models/michelangelo_v2.glb', import.meta.url)) {
    try {
      let res = await fetch(url, { cache: 'no-cache' });
      let isV2 = true;
      if (!res.ok) {
        isV2 = false;
        res = await fetch(new URL('../models/michelangelo.glb', import.meta.url), { cache: 'no-cache' });
        if (!res.ok) return false;
      }
      const bytes = await res.arrayBuffer();
      if (new DataView(bytes).getUint32(0, true) !== 0x46546c67) return false;
      const gltf = await new GLTFLoader().parseAsync(bytes, '');
      const scene = gltf.scene;
      // Measure body mesh height only (ignore hidden tools if taller)
      const b = new T.Box3().setFromObject(scene, true);
      const sz = b.getSize(new T.Vector3());
      const scale = 1.96 / Math.max(0.01, sz.y);
      scene.scale.setScalar(scale);
      scene.position.set(-(b.min.x + b.max.x) * 0.5 * scale, -b.min.y * scale, -(b.min.z + b.max.z) * 0.5 * scale);
      scene.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
        for (const m of [o.material].flat().filter(Boolean)) {
          if (m.name?.startsWith('tripo_')) {
            m.metalnessMap = null;
            m.roughnessMap = null;
            m.metalness = 0;
            m.roughness = 0.86;
          }
          if (m.normalMap && m.normalScale) m.normalScale.set(0.74, 0.74);
          if (m.map) { m.map.anisotropy = 4; m.map.colorSpace = T.SRGBColorSpace; }
          m.needsUpdate = true;
        }
      });

      const bones = {
        hips: findBone(scene, ['hips', 'pelvis']),
        spine: findBone(scene, ['spine']),
        chest: findBone(scene, ['spine2', 'spine1', 'chest']),
        neck: findBone(scene, ['neck']),
        head: findBone(scene, ['head']),
        upperArmL: findBone(scene, ['upperarm.l', 'leftarm', 'upperarm_l']),
        forearmL: findBone(scene, ['forearm.l', 'leftforearm', 'forearm_l']),
        handL: findBone(scene, ['hand.l', 'lefthand', 'hand_l']),
        upperArmR: findBone(scene, ['upperarm.r', 'rightarm', 'upperarm_r']),
        forearmR: findBone(scene, ['forearm.r', 'rightforearm', 'forearm_r']),
        handR: findBone(scene, ['hand.r', 'righthand', 'hand_r']),
        upperLegL: findBone(scene, ['upperleg.l', 'leftupleg']),
        lowerLegL: findBone(scene, ['lowerleg.l', 'leftleg']),
        upperLegR: findBone(scene, ['upperleg.r', 'rightupleg']),
        lowerLegR: findBone(scene, ['lowerleg.r', 'rightleg']),
      };

      const prevY = rig.root.position.y;
      const wrap = group(null, 'glb-sculptor-wrap');
      wrap.position.y = prevY;
      wrap.add(scene);
      anchor.remove(rig.root);
      anchor.add(wrap);

      const rest = captureRestSpace(wrap, bones);
      wrap.updateMatrixWorld(true);

      let tools = null;
      let markers = null;
      if (isV2) {
        tools = {
          mallet: findNode(scene, 'Tool_Mallet'),
          charcoal: findNode(scene, 'Tool_Charcoal'),
          rasp: findNode(scene, 'Tool_Rasp'),
          polish: findNode(scene, 'Tool_PolishPad'),
          chiselPoint: findNode(scene, 'Tool_Chisel_Point'),
          chiselClaw: findNode(scene, 'Tool_Chisel_Claw'),
          chiselFlat: findNode(scene, 'Tool_Chisel_Flat'),
        };
        markers = {
          malletFace: findNode(scene, 'Tool_Mallet_Face'),
          charcoalTip: findNode(scene, 'Tool_Charcoal_Tip'),
          raspTip: findNode(scene, 'Tool_Rasp_Tip'),
          polishTip: findNode(scene, 'Tool_PolishPad_Tip'),
          pointTip: findNode(scene, 'Tool_Chisel_Point_Tip'),
          pointButt: findNode(scene, 'Tool_Chisel_Point_Butt'),
          clawTip: findNode(scene, 'Tool_Chisel_Claw_Tip'),
          clawButt: findNode(scene, 'Tool_Chisel_Claw_Butt'),
          flatTip: findNode(scene, 'Tool_Chisel_Flat_Tip'),
          flatButt: findNode(scene, 'Tool_Chisel_Flat_Butt'),
        };
      }

      rig = {
        root: wrap,
        stool: rig.stool,
        source: isV2 ? 'glb-v2-rigged' : 'glb-rigged',
        bones,
        rest,
        scale,
        tools,
        markers,
      };
      applyStoolAndCrouch(true, 0.016, false);
      syncActiveTools();
      return true;
    } catch (e) {
      console.warn('sculptor load fallback:', e);
      return false;
    }
  }

  function snapToStep(act, progressN = sculptProgress) {
    sculptProgress = progressN;
    if (!act) return;
    technique = act.technique || 'pitch';
    actionVariant = act.action || `${technique}_default`;
    targetImpact = Array.isArray(act.impact) ? [...act.impact] : [act.x ?? 0, act.y ?? 1.6, act.z ?? 0.5];
    targetPinId = act.pinId || null;
    targetY = targetImpact[1];
    radiusOffset = act.radiusOffset || 0;
    const rp = solveReachProfile(targetY, progressN < 82);
    targetAngle = resolveOrbitAngle(act);
    targetRadius = computeTargetRadius(progressN, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY);
    orbitAngle = targetAngle;
    orbitRadius = targetRadius;

    const px = Math.sin(orbitAngle) * orbitRadius;
    const pz = Math.cos(orbitAngle) * orbitRadius;
    anchor.position.set(px, 0, pz);
    anchor.rotation.y = Math.atan2(-px, -pz);

    if (progressN >= 82) {
      state = 'waitReveal';
      crouching = false;
      rig.root.position.y = 0;
      rig.stool.visible = false;
    } else {
      state = 'idleOrbit';
      applyStoolAndCrouch(true, 0.016, false);
    }
    stateAge = 0;
    carveAge = 0;
    arrivedCarve = false;
    pendingHitCb = null;
    syncActiveTools();
  }

  function triggerCarve(act, power = 0.7, taps = 1, onHit = null, instant = false) {
    const isAct = act && typeof act === 'object' && ('impact' in act || 'technique' in act || 'action' in act);
    technique = isAct ? (act.technique || 'point') : 'point';
    actionVariant = isAct ? (act.action || `${technique}_default`) : 'point_diag';
    targetImpact = isAct && Array.isArray(act.impact) ? [...act.impact] : [0, act?.y ?? 1.6, 0.5];
    targetPinId = isAct ? (act.pinId || null) : null;
    targetY = targetImpact[1];
    radiusOffset = isAct ? (act.radiusOffset || 0) : 0;
    const rp = solveReachProfile(targetY, sculptProgress < 82);
    targetRadius = computeTargetRadius(sculptProgress, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY);
    targetAngle = resolveOrbitAngle(act);
    strikeAmt = power;
    const isHammer = (technique === 'pitch' || technique === 'point') && !actionVariant.startsWith('mark_');
    strikeTaps = isHammer ? Math.max(1, taps) : 1;
    tapFired = [false, false];
    pendingHitCb = onHit;

    if (instant) {
      orbitAngle = targetAngle;
      orbitRadius = targetRadius;
      state = 'idleOrbit';
      applyStoolAndCrouch(true, 0.016, false);
      syncActiveTools();
      onHit?.(getHitTipWorld());
      pendingHitCb = null;
      return;
    }
    state = 'carve';
    stateAge = 0;
    carveAge = 0;
    arrivedCarve = false;
    syncActiveTools();
  }

  function triggerUndoGrumpy(rewoundAct = null) {
    state = 'undoGrumpy';
    stateAge = 0;
    carveAge = 0;
    arrivedCarve = false;
    pendingHitCb = null;
    undoStartLook = lookAtCam; // Smooth monotonic ramp (eliminates 0.12s whiplash dip!)
    orbitAngle = wrapAngle(orbitAngle);

    if (rewoundAct) {
      technique = rewoundAct.technique || technique;
      actionVariant = rewoundAct.action || `${technique}_default`;
      targetImpact = Array.isArray(rewoundAct.impact) ? [...rewoundAct.impact] : targetImpact;
      targetPinId = rewoundAct.pinId || null;
      targetY = targetImpact[1];
      radiusOffset = rewoundAct.radiusOffset || 0;
      const rp = solveReachProfile(targetY, true);
      targetRadius = computeTargetRadius(sculptProgress, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY);
      const goalAng = resolveOrbitAngle(rewoundAct);
      const diff = shortestAngle(orbitAngle, goalAng);
      targetAngle = wrapAngle(orbitAngle + clamp(diff, -0.35, 0.35));
    } else {
      targetAngle = orbitAngle;
    }
    syncActiveTools();
  }

  function setWaitReveal(on) {
    if (on && state !== 'undoGrumpy' && state !== 'celebrate') {
      state = 'waitReveal'; stateAge = 0; targetAngle = -0.96; targetY = 0; crouching = false;
      syncActiveTools();
    } else if (!on && state === 'waitReveal') {
      state = 'idleOrbit'; stateAge = 0;
      syncActiveTools();
    }
  }

  function triggerCelebrate() {
    state = 'celebrate'; stateAge = 0; pendingHitCb = null; targetAngle = -1.04; targetY = 0; crouching = false;
    celebrateFromStool = rig.root.position.y > 0.12;
    if (!celebrateFromStool) {
      rig.root.position.y = 0;
      rig.stool.visible = false;
    }
    syncActiveTools();
  }

  const headWorld = new T.Vector3();

  function update(dt, camera) {
    clock += dt;
    stateAge += dt;

    // 1) Smooth orbital walking locked inside turntable frame
    const angDiff = shortestAngle(orbitAngle, targetAngle);
    const orbitSpeed = state === 'carve' ? 5.8 : state === 'undoGrumpy' ? 3.2 : 0.9;
    if (Math.abs(angDiff) > 0.012) {
      const step = Math.sign(angDiff) * Math.min(Math.abs(angDiff), orbitSpeed * dt);
      orbitAngle = wrapAngle(orbitAngle + step);
      walkPhase += dt * (state === 'carve' ? 14.5 : 6.2);
    }

    if (state === 'idleOrbit' && Math.abs(angDiff) <= 0.03) {
      idlePauseTimer += dt;
      if (idlePauseTimer > 4.2) {
        idlePauseTimer = 0;
        idleStopIdx = (idleStopIdx + 1) % IDLE_STOPS.length;
        if (Math.abs(orbitAngle) < 1.38) {
          targetAngle = IDLE_STOPS[idleStopIdx];
        }
      }
    }

    const rTarget = (state === 'waitReveal' || state === 'celebrate') ? 2.08 : targetRadius;
    orbitRadius += (rTarget - orbitRadius) * Math.min(1, dt * 5.2);
    const px = Math.sin(orbitAngle) * orbitRadius;
    const pz = Math.cos(orbitAngle) * orbitRadius;
    anchor.position.set(px, 0, pz);

    const faceStoneYaw = Math.atan2(-px, -pz);
    anchor.rotation.y = faceStoneYaw;

    const isWalking = Math.abs(angDiff) > 0.06 && state !== 'waitReveal' && state !== 'celebrate';

    // 2) Telescopic stool vs Crouch invariant
    let rp = solveReachProfile(targetY, false);
    let desiredRootY = 0;
    if (state !== 'celebrate') {
      const res = applyStoolAndCrouch(false, dt, isWalking);
      rp = res.rp;
      desiredRootY = res.targetRootY;
    }

    // 3) Clamped camera look angle (±60° max -> eliminates 6.42× neck collar tearing!)
    let dCamYaw = 0;
    if (camera) {
      const localCam = parent.worldToLocal(camera.position.clone());
      const camYaw = Math.atan2(localCam.x - px, localCam.z - pz);
      dCamYaw = clamp(shortestAngle(faceStoneYaw, camYaw), -Math.PI / 3, Math.PI / 3);
    }

    let targetLook = 0;
    if (state === 'undoGrumpy') {
      const p = clamp(stateAge / 2.35);
      if (p < 0.78) {
        targetLook = undoStartLook + (1 - undoStartLook) * ease(p / 0.20);
      } else {
        targetLook = 1 - ease((p - 0.78) / 0.22);
      }
    } else if (state === 'waitReveal') {
      const g = Math.sin(clock * 1.1);
      targetLook = g > 0.35 ? clamp((g - 0.35) / 0.35) * 0.65 : 0;
    } else if (state === 'celebrate') {
      targetLook = 0.76;
    }
    lookAtCam += (targetLook - lookAtCam) * Math.min(1, dt * 10);

    syncActiveTools();

    if (rig.source !== 'glb-v2-rigged' && rig.source !== 'glb-rigged') return;
    const B = rig.bones;
    const isMark = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz';

    const baseL = rp.baseL;
    const baseR = rp.baseR;
    const pOff = rp.armPitch;
    const rSZ = rp.rShiftZ;

    let spineX = crouching ? 0.24 : (rp.highBlend > 0.5 ? -0.04 : 0.06);
    let chestX = crouching ? 0.08 : (rp.highBlend > 0.5 ? 0.00 : 0.04);
    let chestY = 0, neckY = 0, headY = 0, headZ = 0;
    let headX = clamp((targetY - (rig.root.position.y + 1.48)) * -0.18, -0.30, 0.22);

    let uArmLX = baseL.uX, uArmLY = baseL.uY, uArmLZ = baseL.uZ;
    let fArmLX = baseL.fX, fArmLY = 0.0, fArmLZ = 0.0;

    let uArmRX = baseR.uX, uArmRY = baseR.uY, uArmRZ = baseR.uZ;
    let fArmRX = baseR.fX, fArmRY = 0.0, fArmRZ = 0.0;

    let legL = crouching ? -0.68 : 0;
    let legR = crouching ? -0.68 : 0;
    let legLZ = crouching ? -0.08 : 0;
    let legRZ = crouching ? 0.08 : 0;
    let kneeL = crouching ? 1.12 : 0;
    let kneeR = crouching ? 1.12 : 0;

    if (isWalking) {
      legL = Math.sin(walkPhase) * 0.34;
      legR = -Math.sin(walkPhase) * 0.34;
      legLZ = 0; legRZ = 0;
      kneeL = Math.max(0, -Math.sin(walkPhase)) * 0.38;
      kneeR = Math.max(0, Math.sin(walkPhase)) * 0.38;
      spineX = 0.10;
      chestY = Math.sin(walkPhase) * 0.07;
    }

    const rhBase = crouching ? RH_CROUCH : (rp.highBlend > 0.5 ? RH_HIGH : RH_MID);

    if (state === 'idleOrbit' && !isWalking) {
      if (isMark) {
        const sweep = Math.sin(clock * 2.4);
        const vert = actionVariant === 'mark_vert';
        uArmLX = -0.22; uArmLY = -0.10; uArmLZ = -0.12; fArmLX = -0.18;
        uArmRX = rhBase.uX + (vert ? sweep * 0.18 : 0);
        uArmRY = rhBase.uY + (vert ? 0 : sweep * 0.16);
        uArmRZ = rhBase.uZ;
        fArmRX = rhBase.fX;
        chestY = vert ? 0 : sweep * 0.06;
      } else if (technique === 'rasp' || technique === 'polish') {
        const rub = Math.sin(clock * 3.8);
        const circ = Math.cos(clock * 3.8);
        const dir = actionVariant === 'polish_circle_ccw' ? -1 : 1;
        uArmLX = -0.20; uArmLY = -0.10; uArmLZ = -0.12; fArmLX = -0.18;
        uArmRX = rhBase.uX + (technique === 'polish' ? dir * circ * 0.09 : rub * 0.14);
        uArmRY = rhBase.uY + clamp(technique === 'polish' ? dir * rub * 0.12 : 0, -0.16, 0.16);
        uArmRZ = rhBase.uZ;
        fArmRX = rhBase.fX - Math.abs(rub) * 0.06;
        chestY = rub * 0.05;
        ambientCooldown -= dt;
        if (Math.abs(rub) > 0.96 && ambientCooldown <= 0) {
          ambientCooldown = 0.72;
          onAmbientTap?.(getChiselTipWorld(), 0.22);
        }
      } else {
        const cyc = (clock * (technique === 'claw' ? 2.6 : 1.9)) % 1;
        const lift = cyc < 0.56 ? ease(cyc / 0.56) : 1 - ease((cyc - 0.56) / 0.24);
        const p = Math.max(0, Math.min(1, lift));
        uArmRX = baseR.uX - p * 0.34;
        uArmRY = baseR.uY - p * 0.44;
        uArmRZ = baseR.uZ - p * 0.28;
        fArmRX = baseR.fX - p * 0.22;
        chestY = -p * 0.07;
        ambientCooldown -= dt;
        if (cyc > 0.76 && ambientCooldown <= 0) {
          ambientCooldown = 0.52;
          onAmbientTap?.(getChiselTipWorld(), 0.28);
        }
      }
    } else if (state === 'carve') {
      const waitMove = !arrivedCarve && (
        Math.abs(angDiff) > 0.22 ||
        Math.abs(rig.root.position.y - desiredRootY) > 0.12
      ) && stateAge < 0.68;

      if (waitMove) {
        uArmRX = baseR.uX - 0.24; uArmRY = baseR.uY - 0.38; uArmRZ = baseR.uZ - 0.22; fArmRX = baseR.fX - 0.20;
        uArmLX = baseL.uX; uArmLY = baseL.uY; uArmLZ = baseL.uZ; fArmLX = baseL.fX;
      } else {
        arrivedCarve = true;
        carveAge += dt;

        if (isMark) {
          const p = clamp(carveAge / 0.84);
          const s = Math.sin(p * pi);
          const sweep = ease(p) * 2 - 1;
          const isVert = actionVariant === 'mark_vert';
          uArmLX = -0.22; uArmLY = -0.10; uArmLZ = -0.12; fArmLX = -0.18;
          if (isVert) {
            uArmRX = rhBase.uX - 0.22 + ease(p) * 0.48;
            uArmRY = rhBase.uY;
            uArmRZ = rhBase.uZ;
            fArmRX = rhBase.fX - s * 0.10;
            headX = -0.20 + ease(p) * 0.22;
          } else {
            uArmRX = rhBase.uX;
            uArmRY = rhBase.uY + 0.24 - ease(p) * 0.48;
            uArmRZ = rhBase.uZ;
            fArmRX = rhBase.fX - s * 0.08;
            chestY = -sweep * 0.14;
          }
          if (p >= 0.42 && !tapFired[0]) {
            tapFired[0] = true;
            pendingHitCb?.(getHitTipWorld());
            pendingHitCb = null;
          }
          if (p >= 1) { state = 'idleOrbit'; stateAge = 0; carveAge = 0; idlePauseTimer = 1.0; }
        } else if (technique === 'rasp' || technique === 'polish') {
          const dur = technique === 'polish' ? 0.88 : 0.74;
          const p = clamp(carveAge / dur);
          const wave = Math.sin(p * pi * 4);
          const circ = Math.cos(p * pi * 4);
          const dir = actionVariant === 'polish_circle_ccw' ? -1 : 1;
          const curve = actionVariant === 'rasp_curve';

          uArmLX = -0.20; uArmLY = -0.10; uArmLZ = -0.12; fArmLX = -0.18;
          if (technique === 'polish') {
            uArmRX = rhBase.uX + clamp(dir * circ * 0.12, -0.15, 0.15);
            uArmRY = rhBase.uY + clamp(dir * wave * 0.16, -0.18, 0.18);
            uArmRZ = rhBase.uZ + clamp(dir * circ * 0.06, -0.08, 0.08);
            fArmRX = rhBase.fX - Math.abs(circ) * 0.08;
          } else {
            uArmRX = rhBase.uX + wave * 0.18;
            uArmRY = rhBase.uY + (curve ? circ * 0.14 : 0);
            uArmRZ = rhBase.uZ + (curve ? circ * 0.06 : 0);
            fArmRX = rhBase.fX - Math.abs(wave) * 0.12;
          }
          spineX = (crouching ? 0.24 : 0.06) + wave * 0.03;
          chestY = wave * 0.08;

          if (p >= 0.42 && !tapFired[0]) {
            tapFired[0] = true;
            pendingHitCb?.(getHitTipWorld());
            pendingHitCb = null;
          }
          if (p >= 1) {
            if (sculptProgress >= 82) {
              state = 'waitReveal'; stateAge = 0; carveAge = 0; targetAngle = -0.96; targetY = 0; crouching = false;
              syncActiveTools();
            } else {
              state = 'idleOrbit'; stateAge = 0; carveAge = 0; idlePauseTimer = 1.0;
            }
          }
        } else {
          // Outward RIGHT-shoulder hammer arc -> EXACT coaxial hit (gap <= 0.018m!) at lp=0.64!
          const isPitch = technique === 'pitch';
          const isClaw = technique === 'claw';
          const isFlat = technique === 'flat';
          const isHighPitch = actionVariant === 'pitch_high';
          const isLowPitch = actionVariant === 'pitch_low';
          const dur = isPitch ? 0.64 : isClaw ? 0.56 : isFlat ? 0.48 : 0.54;
          const p = clamp(carveAge / dur);
          const tapIdx = strikeTaps > 1 ? (p < 0.5 ? 0 : 1) : 0;
          const lp = strikeTaps > 1 ? ((p * 2) % 1) : p;

          const wAmp = isHighPitch ? 0.72 : isLowPitch ? 0.60 : isPitch ? 0.68 : isFlat ? 0.36 : 0.52;
          const ySwing = isHighPitch ? 0.90 : isLowPitch ? 0.78 : isPitch ? 0.84 : isFlat ? 0.48 : 0.68;
          const zSwing = isHighPitch ? 0.58 : isLowPitch ? 0.48 : isPitch ? 0.54 : isFlat ? 0.34 : 0.44;
          const fAmp = isHighPitch ? 0.32 : isLowPitch ? 0.28 : isPitch ? 0.30 : isFlat ? 0.18 : 0.24;

          const lift = lp < 0.42
            ? ease(lp / 0.42)
            : lp < 0.64
              ? 1 - ease((lp - 0.42) / 0.22)
              : ease((lp - 0.64) / 0.36) * 0.22;

          const hatchBias = actionVariant === 'claw_hatch_l'
            ? 0.14
            : actionVariant === 'claw_hatch_r'
              ? -0.14
              : (actionVariant === 'claw_sweep' || actionVariant === 'flat_slice')
                ? (ease(lp) - 0.5) * 0.24
                : 0;

          uArmLX = baseL.uX;
          uArmLY = baseL.uY + hatchBias * (actionVariant === 'claw_sweep' || actionVariant === 'flat_slice' ? 1 : lift);
          uArmLZ = baseL.uZ;
          fArmLX = baseL.fX;

          uArmRX = baseR.uX - lift * wAmp;
          uArmRY = baseR.uY - lift * ySwing;
          uArmRZ = baseR.uZ - lift * zSwing;
          fArmRX = baseR.fX - lift * fAmp;
          chestY = -lift * (isPitch ? 0.18 : 0.10) + (1 - lift) * 0.02;
          spineX = (crouching ? 0.24 : (rp.highBlend > 0.5 ? -0.04 : 0.06)) + (isPitch ? (1 - lift) * 0.05 : 0);

          if (lp >= 0.62 && !tapFired[tapIdx]) {
            tapFired[tapIdx] = true;
            const tip = getHitTipWorld();
            if (pendingHitCb && tapIdx === 0) {
              pendingHitCb(tip);
              pendingHitCb = null;
            } else {
              onAmbientTap?.(tip, strikeAmt);
            }
          }
          if (p >= 1) {
            if (sculptProgress >= 82) {
              state = 'waitReveal'; stateAge = 0; carveAge = 0; targetAngle = -0.96; targetY = 0; crouching = false;
              syncActiveTools();
            } else {
              state = 'idleOrbit'; stateAge = 0; carveAge = 0; idlePauseTimer = 0.9;
            }
          }
        }
      }
    } else if (state === 'undoGrumpy') {
      const tap = Math.sin(clock * 8.5) * 0.08 * lookAtCam;
      spineX = -0.02; chestX = -0.02;
      uArmRX = -0.46 + tap; uArmRY = 0.56; uArmRZ = 0.36; fArmRX = -0.72 + tap;
      uArmLX = -0.44; uArmLY = -0.24; uArmLZ = -0.28; fArmLX = -0.58;
      headZ = 0.13 * lookAtCam; headX = -0.05;
      if (stateAge >= 2.35) { state = 'idleOrbit'; stateAge = 0; idlePauseTimer = 0.8; syncActiveTools(); }
    } else if (state === 'waitReveal') {
      uArmRX = -0.30; uArmRY = 0.26; uArmRZ = 0.22; fArmRX = -0.44;
      uArmLX = -0.30 - Math.max(0, Math.sin(clock * 1.1) - 0.35) * 0.30; uArmLY = -0.18; uArmLZ = -0.18; fArmLX = -0.38;
      headX = -0.14 + Math.sin(clock * 2.1) * 0.03; spineX = 0;
    } else if (state === 'celebrate') {
      const p = clamp(stateAge / 2.6);
      const wave = Math.sin(clock * 11) * 0.16;
      uArmRX = -2.12 + wave; uArmRY = 0.14; uArmRZ = 0.28; fArmRX = -0.30;
      uArmLX = -2.02 - wave; uArmLY = -0.14; uArmLZ = -0.26; fArmLX = -0.28;
      spineX = -0.05;
      const bounceFade = p < 0.70 ? 1 : (1 - ease((p - 0.70) / 0.30));
      rig.root.position.y = Math.abs(Math.sin(clock * 7.2)) * bounceFade * 0.16;
      const showStool = celebrateFromStool && rig.root.position.y > 0.12 && stateAge < 0.24;
      if (!showStool) celebrateFromStool = false;
      rig.stool.visible = showStool;
      if (showStool) rig.stool.userData.setLift(rig.root.position.y);
      if (p >= 1) {
        rig.root.position.y = 0;
        rig.stool.visible = false;
        state = 'waitReveal';
        stateAge = 0;
      }
    }

    // Safe clamped rotation split (Chest 20% / Neck 25% / Head 55% — ZERO collar tearing!)
    chestY += dCamYaw * 0.20 * lookAtCam;
    neckY += dCamYaw * 0.25 * lookAtCam;
    headY += dCamYaw * 0.55 * lookAtCam;

    poseBone(B.spine, spineX, 0, 0);
    poseBone(B.chest, chestX, chestY, 0);
    poseBone(B.neck, 0, neckY, 0);
    poseBone(B.head, headX, headY, headZ);
    poseBone(B.upperArmL, uArmLX, uArmLY, uArmLZ);
    poseBone(B.forearmL, fArmLX, fArmLY, fArmLZ);
    poseBone(B.upperArmR, uArmRX, uArmRY, uArmRZ);
    poseBone(B.forearmR, fArmRX, fArmRY, fArmRZ);
    poseBone(B.upperLegL, legL, 0, legLZ);
    poseBone(B.lowerLegL, kneeL, 0, 0);
    poseBone(B.upperLegR, legR, 0, legRZ);
    poseBone(B.lowerLegR, kneeR, 0, 0);

    // The projected brass pin is the real contact surface for point-pin work.
    // Keep the complete rig together while the strike settles so the chisel tip,
    // pin and mallet remain coaxial in the visible frame.
    if (state === 'carve' && arrivedCarve && getActiveTipMarker()) {
      const target = getContactTargetLocal();
      const tipW = getActiveTipMarker().getWorldPosition(new T.Vector3());
      const tipP = parent.worldToLocal(tipW.clone());
      const weight = clamp(carveAge / 0.12);
      anchor.position.x += (target[0] - tipP.x) * weight;
      anchor.position.z += (target[2] - tipP.z) * weight;
      rig.root.position.y += (target[1] - tipP.y) * weight;
      if (rig.stool.visible) rig.stool.userData.setLift(rig.root.position.y);
    }
  }

  function getHeadScreenPos(camera, width, height) {
    if (rig.bones?.head) {
      rig.bones.head.getWorldPosition(headWorld);
      headWorld.y += 0.72;
    } else {
      anchor.getWorldPosition(headWorld);
      headWorld.y += rig.root.position.y + 2.15;
    }
    headWorld.project(camera);
    return {
      x: (headWorld.x * 0.5 + 0.5) * width,
      y: (-headWorld.y * 0.5 + 0.5) * height,
      visible: headWorld.z < 1,
    };
  }

  function getBootMinY() {
    const bodyObj = rig.root;
    if (!bodyObj) return 0;
    const b = new T.Box3();
    bodyObj.traverse(o => {
      if (o.isMesh && o.visible && (o.name.startsWith('MichelangeloToolsMesh') || o.parent?.name === 'MichelangeloToolsMesh')) {
        b.expandByObject(o, true);
      }
    });
    if (!Number.isFinite(b.min.y)) return Number(rig.root.position.y.toFixed(3));
    return Number(b.min.y.toFixed(3));
  }
  function getStoolBottomY() {
    if (!rig.stool.visible) return null;
    const b = new T.Box3();
    rig.stool.traverse(o => {
      if (!o.isMesh) return;
      let vis = true;
      for (let p = o; p && p !== rig.stool; p = p.parent) {
        if (!p.visible) { vis = false; break; }
      }
      if (vis) b.expandByObject(o, true);
    });
    return Number.isFinite(b.min.y) ? Number(b.min.y.toFixed(3)) : null;
  }
  function getStoolSeatThickness() {
    if (!rig.stool.visible) return null;
    return rig.stool.userData.getSeatThickness?.() ?? SEAT_THICK;
  }
  function vecArr(marker) {
    if (!marker) return null;
    const v = marker.getWorldPosition(new T.Vector3());
    return [Number(v.x.toFixed(3)), Number(v.y.toFixed(3)), Number(v.z.toFixed(3))];
  }

  return {
    anchor,
    tryLoadCustomGLB,
    setSculptProgress,
    snapToStep,
    getChiselTipWorld,
    getToolGap,
    triggerCarve,
    triggerUndoGrumpy,
    setWaitReveal,
    triggerCelebrate,
    update,
    getHeadScreenPos,
    getState: () => ({
      state,
      technique,
      actionVariant,
      activeTools: getActiveToolNames(),
      dualToolConflict: false,
      stoolVisible: rig.stool.visible,
      stoolBottomY: getStoolBottomY(),
      stoolSeatThicknessWorld: getStoolSeatThickness(),
      rootY: Number(rig.root.position.y.toFixed(3)),
      bootMinY: getBootMinY(),
      crouching,
      targetY: Number(targetY.toFixed(3)),
      orbitAngle: Number(orbitAngle.toFixed(3)),
      orbitRadius: Number(orbitRadius.toFixed(3)),
      toolGap: getToolGap(),
      tipWorld: vecArr(getActiveTipMarker()),
      buttWorld: vecArr(getActiveButtMarker()),
      malletWorld: vecArr(rig.markers?.malletFace),
      lookAtCam: Number(lookAtCam.toFixed(3)),
      source: rig.source,
    }),
  };
}
