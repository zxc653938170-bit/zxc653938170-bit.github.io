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

  // Up to 6 dynamic horizontal rung tiers (fixed 0.026m height — NEVER stretched!)
  const rungTiers = [];
  for (let t = 0; t < 6; t++) {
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

// Exact v3b centerline diagonal-chisel (33-40° downward!) + right-side overhead-chop poses!
// Stout chibi chisel (len 0.386m) + compact Italian mallet (r=0.0365, len=0.086m)
// ALL 4 tiers: gap=0.000m, dot=0.927, pt.x≈0, hr.x<=-0.080, elR.x<=-0.200, beard>=0.299m,
// RAISED peak: mcY_rel=+0.431..+0.458m, mcX=-0.555..-0.577m, beard>=0.564m!
const COAX_L             = { cY: 0.227, cZ: 0.000, uX: -0.865, uY: -0.295, uZ: -0.773, fX: -0.234, hX:  0.477, hY: 0.794, hZ:  0.835 };
const COAX_R             = { cY: 0.000, cZ: 0.001, uX: -0.445, uY:  1.800, uZ: -0.397, fX: -0.433, hX:  0.073, hY: 1.059, hZ:  0.143, chY: -0.350 };
const COAX_RAISED_R      = { cY: 0.017, cZ: 0.181, uX: -1.426, uY:  1.039, uZ: -1.100, fX: -0.343, hX: -0.152, hY: 0.300, hZ: -0.606, chY: -0.350 };

const COAX_HIGH_L        = COAX_L;
const COAX_HIGH_R        = COAX_R;
const COAX_HIGH_RAISED_R = COAX_RAISED_R;

const COAX_MLOW_L        = COAX_L;
const COAX_MLOW_R        = { cY: 0.000, cZ: 0.001, uX: -0.445, uY:  1.800, uZ: -0.397, fX: -0.433, hX:  0.073, hY: 1.059, hZ:  0.143, chY: -0.245 };
const COAX_MLOW_RAISED_R = { cY: 0.017, cZ: 0.181, uX: -1.426, uY:  1.039, uZ: -1.100, fX: -0.343, hX: -0.152, hY: 0.300, hZ: -0.606, chY: -0.245 };

const COAX_LOW_L         = COAX_MLOW_L;
const COAX_LOW_R         = COAX_MLOW_R;
const COAX_LOW_RAISED_R  = COAX_MLOW_RAISED_R;

// Right-hand single-tool solved reaches for v3b (charcoal / rasp / polish — centered at X=0.000!)
const RH_MID    = { uX: -1.089, uY: 0.261, uZ: 0.496, fX: -0.317 };
const RH_HIGH   = { uX: -1.205, uY: 0.400, uZ: 0.285, fX: -0.204 };
const RH_CROUCH = { uX: -1.022, uY: 0.325, uZ: 0.308, fX: -0.005 };

function easeInCubic(t) { return t * t * t; }
function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

function lerpPose(a, b, t) {
  return {
    cY: (a.cY || 0) + ((b.cY || 0) - (a.cY || 0)) * t,
    cZ: (a.cZ || 0) + ((b.cZ || 0) - (a.cZ || 0)) * t,
    uX: a.uX + (b.uX - a.uX) * t,
    uY: a.uY + (b.uY - a.uY) * t,
    uZ: a.uZ + (b.uZ - a.uZ) * t,
    fX: a.fX + (b.fX - a.fX) * t,
    hX: (a.hX || 0) + ((b.hX || 0) - (a.hX || 0)) * t,
    hY: (a.hY || 0) + ((b.hY || 0) - (a.hY || 0)) * t,
    hZ: (a.hZ || 0) + ((b.hZ || 0) - (a.hZ || 0)) * t,
    chY: (a.chY || 0) + ((b.chY || 0) - (a.chY || 0)) * t,
  };
}

/**
 * 3-tier height reach solver (built directly on solved michelangelo_v2.glb kinematics):
 *  - High (targetY > 1.72): telescopic platform + smooth blend toward COAX_HIGH -> hits up to 3.55m cleanly
 *  - Mid  (0.95..1.72)    : flat standing + smooth blend COAX_MID <-> COAX_HIGH
 *  - Low  (targetY < 0.95): deepened grounded crouch (bootMinY=+0.009m) + COAX_LOW <-> COAX_MLOW
 */
// Exact v5 (2-bone IK + pole-target stone-carving strike) Blender-baked metrics (1.96m scaled)
const V4_STAND_TIP_Y = 0.668;
const V4_STAND_REACH_Z = 0.670;
const V4_STAND_HAT_FRONT_Z = 0.500;
const V4_CROUCH_TIP_Y = 0.490;
const V4_CROUCH_REACH_Z = 0.647;
const V4_CROUCH_HAT_FRONT_Z = 0.493;

function solveReachProfile(targetY, allowWork, isSingleR = false) {
  const standTipY = isSingleR ? 1.04 : V4_STAND_TIP_Y;
  const standReachZ = isSingleR ? 0.64 : V4_STAND_REACH_Z;
  const crouchTipY = isSingleR ? 0.86 : V4_CROUCH_TIP_Y;
  const crouchReachZ = isSingleR ? 0.64 : V4_CROUCH_REACH_Z;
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
      baseRRaised: COAX_RAISED_R,
      tipLocalY: standTipY,
      reachZ: standReachZ,
    };
  }
  const lowThresh = isSingleR ? 0.88 : 0.72;
  const hiThresh = isSingleR ? 1.15 : 0.96;
  if (targetY < lowThresh) {
    const lowBlend = clamp((targetY - 0.30) / Math.max(0.10, lowThresh - 0.30));
    const baseL = lerpPose(COAX_LOW_L, COAX_MLOW_L, lowBlend);
    const baseR = lerpPose(COAX_LOW_R, COAX_MLOW_R, lowBlend);
    const baseRRaised = lerpPose(COAX_LOW_RAISED_R, COAX_MLOW_RAISED_R, lowBlend);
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
      baseRRaised,
      tipLocalY: crouchTipY,
      reachZ: crouchReachZ,
    };
  }
  if (targetY <= hiThresh) {
    const highBlend = clamp((targetY - (lowThresh + 0.02)) / Math.max(0.08, hiThresh - lowThresh - 0.04));
    const baseL = lerpPose(COAX_L, COAX_HIGH_L, highBlend);
    const baseR = lerpPose(COAX_R, COAX_HIGH_R, highBlend);
    const baseRRaised = lerpPose(COAX_RAISED_R, COAX_HIGH_RAISED_R, highBlend);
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
      baseRRaised,
      tipLocalY: standTipY,
      reachZ: standReachZ,
    };
  }
  // Elevated reach on non-stretching telescopic platform (constant 0.075m seat!)
  const stoolLift = clamp(targetY - standTipY, 0.22, 2.86);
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
    baseRRaised: COAX_HIGH_RAISED_R,
    tipLocalY: standTipY,
    reachZ: standReachZ,
  };
}

/**
 * Authentic 6-stage marble sculptor controller (v2 clean 17-bone rig + 7 standalone swappable tools!).
 */
export function makeSculptor(parent, onAmbientTap, getPinLocal = null, getSurfaceStandOff = null) {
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

  function poseHandWithTwist(handBone, tw1, tw2, rx, ry, rz) {
    // Distribute 35% of wrist rotation smoothly across Tripo ForearmTwist01/02 so wrist skin never pinches!
    if (tw1 && tw2) {
      poseBone(tw1, rx * 0.15, ry * 0.15, rz * 0.15);
      poseBone(tw2, rx * 0.20, ry * 0.20, rz * 0.20);
      poseBone(handBone, rx * 0.65, ry * 0.65, rz * 0.65);
    } else if (tw1) {
      poseBone(tw1, rx * 0.30, ry * 0.30, rz * 0.30);
      poseBone(handBone, rx * 0.70, ry * 0.70, rz * 0.70);
    } else {
      poseBone(handBone, rx, ry, rz);
    }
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

  let lastStandOffKey = '';
  let lastStandOff = { tipSurfaceR: null, bodyObstacleR: null };
  let lastMinSafeR = 0.90;

  function queryStandOff(n, ang, tY, bootY) {
    if (!getSurfaceStandOff) return { tipSurfaceR: null, bodyObstacleR: null };
    const key = `${n}|${ang.toFixed(2)}|${tY.toFixed(2)}|${bootY.toFixed(2)}`;
    if (key === lastStandOffKey) return lastStandOff;
    const so = getSurfaceStandOff(ang, tY, bootY, bootY + 1.96) || { tipSurfaceR: null, bodyObstacleR: null };
    lastStandOffKey = key;
    lastStandOff = so;
    return so;
  }

  function computeTargetRadius(n, rOff = 0, withStool = false, impX = targetImpact[0], impZ = targetImpact[2], tY = targetY, ang = targetAngle) {
    const stoneR = Math.hypot(impX || 0, impZ || 0);
    const isSingleR = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz' || technique === 'rasp' || technique === 'polish';
    const isLow = tY < (isSingleR ? 0.88 : 0.72);
    const standReach = isSingleR ? 0.64 : (isLow ? V4_CROUCH_REACH_Z : V4_STAND_REACH_Z);
    const hatFront = isLow ? V4_CROUCH_HAT_FRONT_Z : V4_STAND_HAT_FRONT_Z;
    const bodyClearMargin = hatFront + 0.14;
    const estBootY = withStool ? Math.max(0.22, tY - (isSingleR ? 1.04 : V4_STAND_TIP_Y)) : 0;
    const so = queryStandOff(n, ang, tY, estBootY);

    const rTip = (so.tipSurfaceR != null ? so.tipSurfaceR : stoneR) + standReach;
    const rBody = (so.bodyObstacleR != null ? so.bodyObstacleR + bodyClearMargin : 0);
    const plinthClearMin = n < 14
      ? (withStool ? 1.44 : 1.32)
      : n < 28
        ? (withStool ? 1.24 : 1.12)
        : (withStool ? 1.02 : 0.90);
    lastMinSafeR = Math.max(rBody, (so.tipSurfaceR != null ? so.tipSurfaceR : stoneR) + standReach - 0.04, 0.90);
    return clamp(Math.max(plinthClearMin, rTip, rBody) + (rOff || 0) * 0.15, 0.90, 2.35);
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
    const activeWork = state === 'carve' || state === 'idleOrbit' || state === 'undoGrumpy';
    const notEnding = state !== 'waitReveal' && state !== 'celebrate';
    const isSingleR = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz' || technique === 'rasp' || technique === 'polish';
    const rp = solveReachProfile(targetY, activeWork && notEnding, isSingleR);
    crouching = rp.wantsCrouch;
    if (notEnding) {
      targetRadius = computeTargetRadius(sculptProgress, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY, targetAngle);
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

  // Snapshot bone quaternions BEFORE additive yaw overlay so Three.js PropertyMixer
  // skipping constant tracks can NEVER accumulate rotation across frames!
  const overlayPreQ = new Map();

  function restoreYawOverlay() {
    for (const [b, q] of overlayPreQ.entries()) {
      b.quaternion.copy(q);
    }
    overlayPreQ.clear();
  }

  function addYawOverlay(bone, yawDelta) {
    if (!bone || !rig.rest?.has(bone) || Math.abs(yawDelta) < 1e-4) return;
    if (!overlayPreQ.has(bone)) overlayPreQ.set(bone, bone.quaternion.clone());
    const r = rig.rest.get(bone);
    _e.set(0, yawDelta, 0, 'YXZ');
    _dw.setFromEuler(_e);
    _invP.copy(r.invPToWrap).multiply(_dw).multiply(r.pToWrap);
    bone.quaternion.premultiply(_invP);
  }

  function strikeTimeFromLp(lp, dur) {
    // Baked clips (40f @ 30fps = 1.333s): f0=Ready, f14=Raised, f24=Impact, f29=Bounce, f40=Ready
    const tRaised = (14 / 40) * dur;
    const tImpact = (24 / 40) * dur;
    if (lp <= 0.44) {
      return (lp / 0.44) * tRaised;
    } else if (lp <= 0.62) {
      return tRaised + ((lp - 0.44) / 0.18) * (tImpact - tRaised);
    } else {
      return tImpact + ((lp - 0.62) / 0.38) * (dur - tImpact);
    }
  }

  function playMixerClip(clipName, timeSec) {
    if (!rig.mixer || !rig.actions) return false;
    const target = rig.actions[clipName];
    if (!target) return false;
    for (const [nm, act] of Object.entries(rig.actions)) {
      if (nm === clipName) {
        act.enabled = true;
        act.paused = true;
        act.setEffectiveWeight(1);
        const d = act.getClip().duration || 1;
        act.time = clamp(timeSec, 0, Math.max(0, d - 1e-4));
      } else {
        act.setEffectiveWeight(0);
      }
    }
    rig.mixer.update(0);
    return true;
  }

  async function fetchGlbWithRetry(targetUrl, { retries = 2, timeoutMs = 25000 } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
        const res = await fetch(targetUrl, { signal: ac.signal, cache: 'default' });
        if (!res.ok) throw Error('HTTP ' + res.status);
        const expectedLen = Number(res.headers.get('content-length') || 0);
        const bytes = await res.arrayBuffer();
        if (bytes.byteLength < 20) throw Error('GLB 文件不完整');
        if (expectedLen > 0 && bytes.byteLength < expectedLen) throw Error('GLB 下载被截断');
        if (new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw Error('无效 GLB');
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

  async function tryLoadCustomGLB(
    url = new URL('../models/michelangelo_v4.glb', import.meta.url),
    { isMobile = false } = {}
  ) {
    try {
      const candidates = [
        ['v4', url],
        ['v2', new URL('../models/michelangelo_v2.glb', import.meta.url)],
        ['v1', new URL('../models/michelangelo.glb', import.meta.url)],
      ];
      let bytes = null;
      let rigVer = 'v4';
      for (const [ver, candUrl] of candidates) {
        try {
          bytes = await fetchGlbWithRetry(candUrl, { retries: isMobile ? 2 : 1, timeoutMs: isMobile ? 26000 : 18000 });
          rigVer = ver;
          break;
        } catch (err) {
          console.warn('sculptor candidate failed:', ver, err?.message);
        }
      }
      if (!bytes) return false;
      const gltf = await new GLTFLoader().parseAsync(bytes, '');
      bytes = null;
      const scene = gltf.scene;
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
          if (m.map) { m.map.anisotropy = isMobile ? 2 : 4; m.map.colorSpace = T.SRGBColorSpace; }
          m.needsUpdate = true;
        }
      });

      const bones = {
        hips: findBone(scene, ['pelvis', 'hips', 'hip']),
        waist: findBone(scene, ['waist']),
        spine: findBone(scene, ['spine01', 'spine']),
        chest: findBone(scene, ['spine02', 'spine1', 'chest']),
        neck: findBone(scene, ['necktwist01', 'neck']),
        neck2: findBone(scene, ['necktwist02']),
        head: findBone(scene, ['head']),
        clavicleL: findBone(scene, ['lclavicle', 'claviclel']),
        upperArmL: findBone(scene, ['lupperarm', 'upperarm.l', 'leftarm', 'upperarm_l']),
        forearmL: findBone(scene, ['lforearm', 'forearm.l', 'leftforearm', 'forearm_l']),
        forearmTwistL1: findBone(scene, ['lforearmtwist01']),
        forearmTwistL2: findBone(scene, ['lforearmtwist02']),
        handL: findBone(scene, ['lhand', 'hand.l', 'lefthand', 'hand_l']),
        clavicleR: findBone(scene, ['rclavicle', 'clavicler']),
        upperArmR: findBone(scene, ['rupperarm', 'upperarm.r', 'rightarm', 'upperarm_r']),
        forearmR: findBone(scene, ['rforearm', 'forearm.r', 'rightforearm', 'forearm_r']),
        forearmTwistR1: findBone(scene, ['rforearmtwist01']),
        forearmTwistR2: findBone(scene, ['rforearmtwist02']),
        handR: findBone(scene, ['rhand', 'hand.r', 'righthand', 'hand_r']),
        upperLegL: findBone(scene, ['lthigh', 'upperleg.l', 'leftupleg']),
        lowerLegL: findBone(scene, ['lcalf', 'lowerleg.l', 'leftleg']),
        upperLegR: findBone(scene, ['rthigh', 'upperleg.r', 'rightupleg']),
        lowerLegR: findBone(scene, ['rcalf', 'lowerleg.r', 'rightleg']),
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
      let mixer = null;
      let actions = null;
      if (rigVer === 'v4' || rigVer === 'v3' || rigVer === 'v2') {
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
          malletCenter: findNode(scene, 'Tool_Mallet_Center'),
          malletDir: findNode(scene, 'Tool_Mallet_Dir'),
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
      if (rigVer === 'v4' && Array.isArray(gltf.animations) && gltf.animations.length > 0) {
        mixer = new T.AnimationMixer(scene);
        actions = {};
        for (const clip of gltf.animations) {
          const act = mixer.clipAction(clip);
          act.enabled = true;
          act.paused = true;
          act.setEffectiveWeight(0);
          act.play();
          actions[clip.name] = act;
        }
      }

      overlayPreQ.clear();
      rig = {
        root: wrap,
        stool: rig.stool,
        source: rigVer === 'v4' ? 'glb-v4-rigged' : rigVer === 'v3' ? 'glb-v3-rigged' : rigVer === 'v2' ? 'glb-v2-rigged' : 'glb-rigged',
        bones,
        rest,
        scale,
        tools,
        markers,
        mixer,
        actions,
      };
      if (rig.mixer && rig.actions?.ChiselStrike_Stand) {
        playMixerClip('ChiselStrike_Stand', 0);
      }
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
    const rp = solveReachProfile(targetY, progressN < 82, actionVariant === 'mark_vert' || actionVariant === 'mark_horiz' || technique === 'rasp' || technique === 'polish');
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
    idlePauseTimer = 0;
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
    const rp = solveReachProfile(targetY, sculptProgress < 82, actionVariant === 'mark_vert' || actionVariant === 'mark_horiz' || technique === 'rasp' || technique === 'polish');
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
    idlePauseTimer = 0;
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
      targetRadius = computeTargetRadius(sculptProgress, radiusOffset, rp.wantsStool, targetImpact[0], targetImpact[2], targetY, orbitAngle);
      targetAngle = orbitAngle; // Feet stay firmly planted while twisting waist to look back at user!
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

    // 3) Smooth waist-to-head camera look-back angle (up to ±122°, distributed cleanly across 6 joints!)
    let dCamYaw = 0;
    if (camera) {
      const localCam = parent.worldToLocal(camera.position.clone());
      const camYaw = Math.atan2(localCam.x - px, localCam.z - pz);
      dCamYaw = clamp(shortestAngle(faceStoneYaw, camYaw), -Math.PI * 0.68, Math.PI * 0.68);
    }

    let targetLook = 0;
    if (state === 'undoGrumpy') {
      // Smooth ramp up (0..0.35s) -> hold look-back (0.35..1.80s) -> ease back (1.80..2.35s)
      if (stateAge < 0.35) {
        targetLook = undoStartLook + (1 - undoStartLook) * ease(stateAge / 0.35);
      } else if (stateAge < 1.80) {
        targetLook = 1;
      } else {
        targetLook = 1 - ease(clamp((stateAge - 1.80) / 0.55));
      }
    } else if (state === 'waitReveal') {
      const g = Math.sin(clock * 1.1);
      targetLook = g > 0.35 ? clamp((g - 0.35) / 0.35) * 0.65 : 0;
    } else if (state === 'celebrate') {
      targetLook = 0.76;
    }
    lookAtCam += (targetLook - lookAtCam) * Math.min(1, dt * 10);

    syncActiveTools();

    // ======================================================================
    // v4 Blender-Baked AnimationClip Path (100% WYSIWYG parity with Cycles!)
    // ======================================================================
    if (rig.source === 'glb-v4-rigged' && rig.mixer && rig.actions) {
      const B = rig.bones;
      const isMark = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz';
      const strikeClipName = crouching ? 'ChiselStrike_Crouch' : 'ChiselStrike_Stand';
      const strikeDur = rig.actions[strikeClipName]?.getClip().duration || (40 / 30);

      let chosenClip = strikeClipName;
      let chosenTime = 0;

      if (state === 'celebrate') {
        const p = clamp(stateAge / 2.6);
        const cdur = rig.actions.Celebrate?.getClip().duration || 1.2;
        chosenClip = 'Celebrate';
        chosenTime = (stateAge % cdur);
        const bounceFade = p < 0.70 ? 1 : (1 - ease((p - 0.70) / 0.30));
        rig.root.position.y = Math.abs(Math.sin(clock * 7.2)) * bounceFade * 0.14;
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
      } else if (state === 'waitReveal') {
        const wdur = rig.actions.Wait_Reveal?.getClip().duration || (40 / 30);
        chosenClip = 'Wait_Reveal';
        chosenTime = clock % wdur;
      } else if (state === 'undoGrumpy') {
        const udur = rig.actions.Undo_Grumpy?.getClip().duration || (48 / 30);
        chosenClip = 'Undo_Grumpy';
        chosenTime = clamp(stateAge, 0, Math.max(0, udur - 1e-4)); // One-shot clean undo clip!
        if (stateAge >= 2.35) {
          state = 'idleOrbit'; stateAge = 0; idlePauseTimer = 0.8;
          syncActiveTools();
        }
      } else if (isWalking) {
        const wldur = rig.actions.Walk_Cycle?.getClip().duration || (24 / 30);
        chosenClip = 'Walk_Cycle';
        chosenTime = ((Math.abs(walkPhase) / (pi * 2)) % 1) * wldur;
      } else if (state === 'idleOrbit') {
        if (isMark) {
          chosenClip = actionVariant === 'mark_vert' ? 'Mark_Vert' : 'Mark_Horiz';
          const d = rig.actions[chosenClip]?.getClip().duration || 1.0;
          chosenTime = (0.5 - 0.5 * Math.cos(clock * 2.2)) * d;
        } else if (technique === 'rasp') {
          chosenClip = 'Rasp_Rub';
          const d = rig.actions[chosenClip]?.getClip().duration || 0.8;
          chosenTime = (clock * 1.15) % d;
          ambientCooldown -= dt;
          if (Math.abs(Math.sin(clock * 3.8)) > 0.96 && ambientCooldown <= 0) {
            ambientCooldown = 0.72;
            onAmbientTap?.(getChiselTipWorld(), 0.22);
          }
        } else if (technique === 'polish') {
          chosenClip = 'Polish_Circle';
          const d = rig.actions[chosenClip]?.getClip().duration || 0.8;
          chosenTime = (clock * 1.1) % d;
          ambientCooldown -= dt;
          if (Math.abs(Math.sin(clock * 3.8)) > 0.96 && ambientCooldown <= 0) {
            ambientCooldown = 0.72;
            onAmbientTap?.(getChiselTipWorld(), 0.22);
          }
        } else {
          chosenClip = strikeClipName;
          const cyc = (clock * (technique === 'claw' ? 1.55 : 1.25)) % 1;
          chosenTime = strikeTimeFromLp(cyc, strikeDur);
          ambientCooldown -= dt;
          if (cyc >= 0.615 && ambientCooldown <= 0) {
            ambientCooldown = 0.56;
            onAmbientTap?.(getChiselTipWorld(), 0.28);
          }
        }
      } else if (state === 'carve') {
        const waitMove = !arrivedCarve && (
          Math.abs(angDiff) > 0.22 ||
          Math.abs(rig.root.position.y - desiredRootY) > 0.12
        ) && stateAge < 0.68;

        if (waitMove) {
          chosenClip = isWalking ? 'Walk_Cycle' : strikeClipName;
          chosenTime = isWalking ? (((Math.abs(walkPhase) / (pi * 2)) % 1) * (rig.actions.Walk_Cycle?.getClip().duration || 0.8)) : 0;
        } else {
          arrivedCarve = true;
          carveAge += dt;

          if (isMark) {
            const p = clamp(carveAge / 0.84);
            chosenClip = actionVariant === 'mark_vert' ? 'Mark_Vert' : 'Mark_Horiz';
            const d = rig.actions[chosenClip]?.getClip().duration || 1.0;
            chosenTime = p * d;
            if (p >= 0.42 && !tapFired[0]) {
              tapFired[0] = true;
              pendingHitCb?.(getHitTipWorld());
              pendingHitCb = null;
            }
            if (p >= 1) { state = 'idleOrbit'; stateAge = 0; carveAge = 0; idlePauseTimer = 1.0; }
          } else if (technique === 'rasp' || technique === 'polish') {
            const dur = technique === 'polish' ? 0.88 : 0.74;
            const p = clamp(carveAge / dur);
            chosenClip = technique === 'polish' ? 'Polish_Circle' : 'Rasp_Rub';
            const d = rig.actions[chosenClip]?.getClip().duration || 0.8;
            chosenTime = ((p * 2) % 1) * d;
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
            const isPitch = technique === 'pitch';
            const isClaw = technique === 'claw';
            const isFlat = technique === 'flat';
            const dur = isPitch ? 0.68 : isClaw ? 0.58 : isFlat ? 0.50 : 0.60;
            const p = clamp(carveAge / dur);
            const tapIdx = strikeTaps > 1 ? (p < 0.5 ? 0 : 1) : 0;
            const lp = strikeTaps > 1 ? ((p * 2) % 1) : p;
            chosenClip = strikeClipName;
            chosenTime = strikeTimeFromLp(lp, strikeDur);

            if (lp >= 0.615 && !tapFired[tapIdx]) {
              tapFired[tapIdx] = true;
              playMixerClip(chosenClip, chosenTime);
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
      }

      restoreYawOverlay();
      playMixerClip(chosenClip, chosenTime);

      // Zero-accumulation 6-joint waist-to-head twist look-back (扭腰回头看用户)!
      if (lookAtCam > 0.001 && Math.abs(dCamYaw) > 0.001) {
        const totalYaw = dCamYaw * lookAtCam;
        addYawOverlay(B.waist, clamp(totalYaw * 0.20, -0.42, 0.42));
        addYawOverlay(B.spine, clamp(totalYaw * 0.18, -0.38, 0.38));
        addYawOverlay(B.chest, clamp(totalYaw * 0.20, -0.42, 0.42));
        addYawOverlay(B.neck,  clamp(totalYaw * 0.12, -0.28, 0.28));
        addYawOverlay(B.neck2, clamp(totalYaw * 0.10, -0.24, 0.24));
        addYawOverlay(B.head,  clamp(totalYaw * 0.20, -0.45, 0.45));
      }

      // Ground chisel/tool tip gently onto active stone/pin target during carve — NEVER pull body inside stone!
      if (state === 'carve' && arrivedCarve && getActiveTipMarker()) {
        const target = getContactTargetLocal();
        const tipW = getActiveTipMarker().getWorldPosition(new T.Vector3());
        const tipP = parent.worldToLocal(tipW.clone());
        const weight = clamp(carveAge / 0.12);
        let dx = (target[0] - tipP.x) * weight;
        let dz = (target[2] - tipP.z) * weight;
        const dLen = Math.hypot(dx, dz);
        if (dLen > 0.25) {
          dx *= 0.25 / dLen;
          dz *= 0.25 / dLen;
        }
        let nextX = anchor.position.x + dx;
        let nextZ = anchor.position.z + dz;
        const nextR = Math.hypot(nextX, nextZ);
        const minR = Math.max(lastMinSafeR || 0.90, 0.90);
        if (nextR < minR) {
          const ux = nextR > 1e-4 ? nextX / nextR : Math.sin(orbitAngle);
          const uz = nextR > 1e-4 ? nextZ / nextR : Math.cos(orbitAngle);
          nextX = ux * minR;
          nextZ = uz * minR;
        }
        anchor.position.x = nextX;
        anchor.position.z = nextZ;
        const minY = rig.stool.visible ? 0.12 : 0.004;
        rig.root.position.y = Math.max(minY, rig.root.position.y + (target[1] - tipP.y) * weight);
        if (rig.stool.visible) rig.stool.userData.setLift(rig.root.position.y);
      }
      return;
    }

    if (rig.source !== 'glb-v3-rigged' && rig.source !== 'glb-v2-rigged' && rig.source !== 'glb-rigged') return;
    const B = rig.bones;
    const isMark = actionVariant === 'mark_vert' || actionVariant === 'mark_horiz';

    const baseL = rp.baseL;
    const baseR = rp.baseR;
    const baseRRaised = rp.baseRRaised || baseR;
    const rReady = lerpPose(baseR, baseRRaised, 0.42);
    const pOff = rp.armPitch;
    const rSZ = rp.rShiftZ;

    const workChestY = (!isMark && technique !== 'rasp' && technique !== 'polish' && !isWalking && (state === 'idleOrbit' || state === 'carve'))
      ? (baseR.chY || 0)
      : 0;
    let spineX = crouching ? 0.24 : (rp.highBlend > 0.5 ? -0.04 : 0.06);
    let chestX = crouching ? 0.08 : (rp.highBlend > 0.5 ? 0.00 : 0.04);
    let chestY = workChestY, neckY = -workChestY * 0.45, headY = -workChestY * 0.55, headZ = 0;
    let headX = clamp((targetY - (rig.root.position.y + 1.48)) * -0.18, -0.30, 0.22);

    let cArmLY = baseL.cY || 0, cArmLZ = baseL.cZ || 0;
    let uArmLX = baseL.uX, uArmLY = baseL.uY, uArmLZ = baseL.uZ;
    let fArmLX = baseL.fX, fArmLY = 0.0, fArmLZ = 0.0;
    let hArmLX = baseL.hX || 0, hArmLY = baseL.hY || 0, hArmLZ = baseL.hZ || 0;

    let cArmRY = rReady.cY || 0, cArmRZ = rReady.cZ || 0;
    let uArmRX = rReady.uX, uArmRY = rReady.uY, uArmRZ = rReady.uZ;
    let fArmRX = rReady.fX, fArmRY = 0.0, fArmRZ = 0.0;
    let hArmRX = rReady.hX || 0, hArmRY = rReady.hY || 0, hArmRZ = rReady.hZ || 0;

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
        // Gentle rhythmic overhead tap cycle: READY(0.42) -> 0.62 -> easeInCubic -> IMPACT(0.0) -> READY(0.42)
        const cyc = (clock * (technique === 'claw' ? 2.1 : 1.55)) % 1;
        let strikeT = 0.42;
        if (cyc < 0.48) {
          strikeT = 0.42 + easeOutQuad(cyc / 0.48) * 0.20;
        } else if (cyc < 0.68) {
          strikeT = 0.62 * (1 - easeInCubic((cyc - 0.48) / 0.20));
        } else {
          strikeT = easeOutQuad((cyc - 0.68) / 0.32) * 0.42;
        }
        const rPose = lerpPose(baseR, baseRRaised, strikeT);
        cArmRY = rPose.cY || 0; cArmRZ = rPose.cZ || 0;
        uArmRX = rPose.uX; uArmRY = rPose.uY; uArmRZ = rPose.uZ;
        fArmRX = rPose.fX;
        hArmRX = rPose.hX || 0; hArmRY = rPose.hY || 0; hArmRZ = rPose.hZ || 0;
        chestY = workChestY - strikeT * 0.06;
        ambientCooldown -= dt;
        if (cyc > 0.66 && ambientCooldown <= 0) {
          ambientCooldown = 0.56;
          onAmbientTap?.(getChiselTipWorld(), 0.28);
        }
      }
    } else if (state === 'carve') {
      const waitMove = !arrivedCarve && (
        Math.abs(angDiff) > 0.22 ||
        Math.abs(rig.root.position.y - desiredRootY) > 0.12
      ) && stateAge < 0.68;

      if (waitMove) {
        cArmRY = rReady.cY || 0; cArmRZ = rReady.cZ || 0;
        uArmRX = rReady.uX; uArmRY = rReady.uY; uArmRZ = rReady.uZ; fArmRX = rReady.fX;
        hArmRX = rReady.hX || 0; hArmRY = rReady.hY || 0; hArmRZ = rReady.hZ || 0;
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
          // 4-phase choreographed overhead strike: READY(0.42) -> RAISED(1.0) -> easeInCubic -> IMPACT(0.0) -> rebound -> READY!
          const isPitch = technique === 'pitch';
          const isClaw = technique === 'claw';
          const isFlat = technique === 'flat';
          const dur = isPitch ? 0.68 : isClaw ? 0.58 : isFlat ? 0.50 : 0.60;
          const p = clamp(carveAge / dur);
          const tapIdx = strikeTaps > 1 ? (p < 0.5 ? 0 : 1) : 0;
          const lp = strikeTaps > 1 ? ((p * 2) % 1) : p;

          const raiseScale = isPitch ? 1.0 : isClaw ? 0.72 : isFlat ? 0.52 : 0.85;
          let strikeT = 0.42;
          if (lp < 0.12) {
            strikeT = 0.42 + easeOutQuad(lp / 0.12) * 0.10;
          } else if (lp < 0.44) {
            strikeT = 0.52 + easeOutQuad((lp - 0.12) / 0.32) * (raiseScale - 0.52);
          } else if (lp < 0.62) {
            strikeT = raiseScale * (1 - easeInCubic((lp - 0.44) / 0.18));
          } else if (lp < 0.80) {
            strikeT = easeOutQuad((lp - 0.62) / 0.18) * (0.38 * raiseScale);
          } else {
            const reb = 0.38 * raiseScale;
            strikeT = reb + ease((lp - 0.80) / 0.20) * (0.42 - reb);
          }

          const hatchBias = actionVariant === 'claw_hatch_l'
            ? 0.08
            : actionVariant === 'claw_hatch_r'
              ? -0.08
              : (actionVariant === 'claw_sweep' || actionVariant === 'flat_slice')
                ? (ease(lp) - 0.5) * 0.12
                : 0;

          cArmLY = baseL.cY || 0; cArmLZ = baseL.cZ || 0;
          uArmLX = baseL.uX;
          uArmLY = baseL.uY + hatchBias * (actionVariant === 'claw_sweep' || actionVariant === 'flat_slice' ? 1 : strikeT);
          uArmLZ = baseL.uZ;
          fArmLX = baseL.fX;
          hArmLX = baseL.hX || 0; hArmLY = baseL.hY || 0; hArmLZ = baseL.hZ || 0;

          const rPose = lerpPose(baseR, baseRRaised, strikeT);
          cArmRY = rPose.cY || 0; cArmRZ = rPose.cZ || 0;
          uArmRX = rPose.uX; uArmRY = rPose.uY; uArmRZ = rPose.uZ;
          fArmRX = rPose.fX;
          hArmRX = rPose.hX || 0; hArmRY = rPose.hY || 0; hArmRZ = rPose.hZ || 0;
          chestY = workChestY - strikeT * (isPitch ? 0.10 : 0.06) + (1 - strikeT) * 0.01;
          spineX = (crouching ? 0.24 : (rp.highBlend > 0.5 ? -0.04 : 0.06)) + (isPitch ? (1 - strikeT) * 0.04 : 0);

          if (lp >= 0.61 && !tapFired[tapIdx]) {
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
    if (isMark || technique === 'rasp' || technique === 'polish' || state === 'undoGrumpy' || state === 'waitReveal' || state === 'celebrate') {
      cArmLY = 0; cArmLZ = 0; cArmRY = 0; cArmRZ = 0;
      hArmLX = 0; hArmLY = 0; hArmLZ = 0;
      hArmRX = 0; hArmRY = 0; hArmRZ = 0;
    }
    poseBone(B.clavicleL, 0, cArmLY, cArmLZ);
    poseBone(B.upperArmL, uArmLX, uArmLY, uArmLZ);
    poseBone(B.forearmL, fArmLX, fArmLY, fArmLZ);
    poseHandWithTwist(B.handL, B.forearmTwistL1, B.forearmTwistL2, hArmLX, hArmLY, hArmLZ);
    poseBone(B.clavicleR, 0, cArmRY, cArmRZ);
    poseBone(B.upperArmR, uArmRX, uArmRY, uArmRZ);
    poseBone(B.forearmR, fArmRX, fArmRY, fArmRZ);
    poseHandWithTwist(B.handR, B.forearmTwistR1, B.forearmTwistR2, hArmRX, hArmRY, hArmRZ);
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
      const minY = rig.stool.visible ? 0.12 : 0.004;
      rig.root.position.y = Math.max(minY, rig.root.position.y + (target[1] - tipP.y) * weight);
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
      if (!o.isMesh || !o.visible) return;
      const nm = o.name || '';
      const pnm = o.parent?.name || '';
      const isBodyV2 = nm.startsWith('MichelangeloToolsMesh') || pnm === 'MichelangeloToolsMesh';
      const isBodyV3 = nm.startsWith('MichelangeloV3Body') || pnm === 'MichelangeloV3Body' || (!nm.startsWith('Tool_') && !nm.startsWith('stool') && !pnm.startsWith('Tool_'));
      if ((rig.source === 'glb-v4-rigged' || rig.source === 'glb-v3-rigged') ? isBodyV3 : isBodyV2) {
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
      malletCenterWorld: vecArr(rig.markers?.malletCenter),
      malletDirWorld: vecArr(rig.markers?.malletDir),
      handLWorld: vecArr(rig.bones?.handL),
      handRWorld: vecArr(rig.bones?.handR),
      elbowRWorld: vecArr(rig.bones?.forearmR),
      headWorld: vecArr(rig.bones?.head),
      lookAtCam: Number(lookAtCam.toFixed(3)),
      source: rig.source,
      animations: rig.actions ? Object.keys(rig.actions) : [],
    }),
  };
}
