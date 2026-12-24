import { T, group, pi } from './geometry.mjs';
import { GLTFLoader } from '../../m16/vendor/loaders/GLTFLoader.js';
import { clamp, ease } from './sculpt-plan.mjs';
import { COAX_TABLE } from './coax-table.mjs';
import { selectCoaxEntry, baseFootMtv, footSpecFor, planBaseDetour } from './coax-select.mjs';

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
    fY: (a.fY || 0) + ((b.fY || 0) - (a.fY || 0)) * t,
    fZ: (a.fZ || 0) + ((b.fZ || 0) - (a.fZ || 0)) * t,
  };
}

// Sample 9-DOF right arm curve row array (rows are [lift, r0..r8]) at lift in [0,1]
function sampleCoaxR(entry, lift) {
  const rows = entry.r;
  const l = clamp(lift, rows[0][0], rows[rows.length - 1][0]);
  for (let i = 0; i < rows.length - 1; i++) {
    if (l <= rows[i + 1][0]) {
      const span = Math.max(1e-6, rows[i + 1][0] - rows[i][0]);
      const t = clamp((l - rows[i][0]) / span, 0, 1);
      const out = new Array(9);
      for (let k = 0; k < 9; k++) out[k] = rows[i][k + 1] + (rows[i + 1][k + 1] - rows[i][k + 1]) * t;
      return out;
    }
  }
  return rows[rows.length - 1].slice(1);
}

// Pure coax pose vector (length 33):
// [spineX, chestX, chestY, neckY, headX, headY, headZ,
//  l0..l8 (9), r0..r8 (9), lg0..lg7 (legL,kneeL,footL,legLZ, legR,kneeR,footR,legRZ)]
function coaxPoseVec(entry, lift) {
  const l = entry.l, r = sampleCoaxR(entry, lift), g = entry.lg;
  return [
    entry.sp[0], entry.sp[1], 0, 0, 0, 0, 0,
    l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8],
    r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8],
    g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7],
  ];
}

function lerpVec(a, b, t) {
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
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
    return getChiselTipWorld();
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

  // ---- Coaxial hammer + chisel control (static verified table + continuous surface servo) ----
  // Left arm holds a verified coaxial chisel posture; right arm follows the verified swing curve
  // so the strike face stays coaxial with the chisel shaft and behind the butt (never intersecting it).
  let coaxBlend = 0;
  let coaxEntry = null;
  let coaxNeed = null;
  let coaxJobKey = '';
  let coaxSwitchT = 1;
  let coaxPrevArr = null;
  let lastCoaxArr = null;
  let coaxStoolH = null;
  let coaxPrevStoolH = null;
  let coaxIsStool = false;
  let coaxLegW = 1;
  let coaxBodyMap = null;
  let coaxPinMesh = null;
  let coaxDetourMem = { dir: 0, goal: null };
  let coaxPinMeshForId = null;
  let coaxLastBoundsN = -999;
  let coaxLiftSmooth = 0.75;
  let coaxLiftCurrent = 0.75;
  let coaxCarveStartLift = null;
  let idleCoaxPhase = 0;
  let idleTapArmed = true;
  let alignOX = 0, alignOZ = 0;
  let needInstantAlign = true;
  let curCoaxYaw = null;
  let wrapYCur = null;
  let coaxPsi = null;
  let frameCoaxTick = 0;
  let coaxRayFrame = -999;
  let lastCoaxSurfaceT = null;
  let lastCoaxHitDir = null;
  let coaxPlaceReady = false;
  const isVisChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const _raycaster = new T.Raycaster();
  _raycaster.near = 0;
  _raycaster.far = 0.62;

  function curveHammerLift(lp) {
    // C1 closed swing curve: lift(0)=0.75, peak 1 at lp=0.40, exact 0 at contact lp=0.62, back to 0.75 at lp=1
    if (lp < 0.40) return 0.75 + 0.25 * ease(clamp(lp / 0.40, 0, 1));
    if (lp < 0.62) return 1 - ease(clamp((lp - 0.40) / 0.22, 0, 1));
    return ease(clamp((lp - 0.62) / 0.38, 0, 1)) * 0.75;
  }

  function idleCoaxLift(phase) {
    // C1 smooth loop starting at 0.75 with zero slope (matches curveHammerLift(1)), dip to 0.015 inside strict window
    return 0.015 + 0.735 * (0.5 + 0.5 * Math.cos(phase * Math.PI * 2));
  }

  function hasChiselMalletRig() {
    const t = getActiveToolNames();
    return (rig.source === 'glb-v2-rigged' || rig.source === 'glb-rigged')
      && rig.tools?.mallet && rig.markers?.malletFace
      && getActiveTipMarker() && getActiveButtMarker()
      && t.r === 'mallet';
  }

  // Collect currently visible stone / statue meshes for contact raycasting.
  // Excludes brass pins (handled analytically as spheres), reveal plinth, veils, and flying slabs
  // that have started breaking away (scale < 0.995) so the chisel never chases debris.
  function collectContactTargets(sculptRoot) {
    const targets = [];
    if (!sculptRoot) return targets;
    const monolith = sculptRoot.getObjectByName('monolith');
    const shell = sculptRoot.getObjectByName('quarry-shell');
    const visit = (o, inSlabs) => {
      if (!o.visible) return;
      if (o.name === 'pointing-pins' || o.name === 'reveal-plinth') return;
      const slabsHere = inSlabs || o === monolith || o === shell;
      if (o.isMesh) {
        const isVeil = o.geometry?.type === 'PlaneGeometry' || o.name === 'polishVeil';
        if (!isVeil && !(slabsHere && o.scale.x < 0.995)) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          targets.push(o);
        }
      }
      for (const c of o.children) visit(c, slabsHere);
    };
    visit(sculptRoot, false);
    return targets;
  }

  // Near-end axial ray along the chisel shaft: starts inside the mallet-head-free zone (behind butt,
  // ahead of chisel tip by 42cm so origin is 5.2cm behind chisel tip along -u) and probes 0.62m along u.
  function findStoneContactPoint(tipW, uW, sculptRoot, targets) {
    if (!sculptRoot || !targets.length) return null;
    sculptRoot.updateMatrixWorld(true);
    _raycaster.near = 0;
    _raycaster.far = 0.62;
    _raycaster.set(tipW.clone().addScaledVector(uW, -0.42), uW);
    const hits = _raycaster.intersectObjects(targets, false);
    return hits.length ? hits[0].point.clone() : null;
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
        footL: findBone(scene, ['foot.l', 'leftfoot', 'foot_l']),
        footR: findBone(scene, ['foot.r', 'rightfoot', 'foot_r']),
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
    alignOX = 0; alignOZ = 0;
    coaxEntry = null; coaxNeed = null; coaxJobKey = ''; coaxPrevArr = null; lastCoaxArr = null;
    coaxSwitchT = 1; coaxStoolH = null; coaxPinMesh = null; coaxPinMeshForId = null;
    coaxBlend = 0; coaxLiftCurrent = 0.75;
    curCoaxYaw = null; wrapYCur = null; lastCoaxSurfaceT = null; lastCoaxHitDir = null; coaxPlaceReady = false; coaxRayFrame = -999; coaxPsi = null;
    needInstantAlign = true;
    idleCoaxPhase = 0;
    idleTapArmed = true;
    coaxCarveStartLift = null;
    coaxLiftSmooth = 0.75;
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

    coaxCarveStartLift = null;
    if (instant) {
      orbitAngle = targetAngle;
      orbitRadius = targetRadius;
      state = 'idleOrbit';
      applyStoolAndCrouch(true, 0.016, false);
      needInstantAlign = true;
      syncActiveTools();
      // Defer hit callback one tick? Keep original synchronous behavior for reduced-motion tests.
      onHit?.(getHitTipWorld());
      pendingHitCb = null;
      return;
    }
    state = 'carve';
    stateAge = 0;
    carveAge = 0;
    arrivedCarve = false;
    coaxPlaceReady = false;
    syncActiveTools();
  }

  function triggerUndoGrumpy(rewoundAct = null) {
    state = 'undoGrumpy';
    stateAge = 0;
    carveAge = 0;
    arrivedCarve = false;
    pendingHitCb = null;
    coaxCarveStartLift = null;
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

  function update(dt, camera, ttYawCur, ttYawGoal = null) {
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

    const coaxWanted = hasChiselMalletRig()
      && (state === 'carve' || state === 'idleOrbit')
      && sculptProgress < 82
      && actionVariant !== 'mark_vert' && actionVariant !== 'mark_horiz'
      && technique !== 'rasp' && technique !== 'polish'
      && COAX_TABLE.length > 0;

    if (state === 'idleOrbit' && Math.abs(angDiff) <= 0.03 && !coaxWanted) {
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

    // Coaxial hammer + chisel control (shared continuous lift across waitMove / carve / idleOrbit)
    const coaxOK = coaxWanted;
    const curCoaxJobKey = [
      rp.wantsStool ? 1 : 0, targetPinId || '', targetAngle.toFixed(3),
      targetY.toFixed(3), (targetImpact[0] || 0).toFixed(3), (targetImpact[2] || 0).toFixed(3),
    ].join('|');
    const coaxJobFresh = (curCoaxJobKey === coaxJobKey);
    let fireStrike = false, fireIdleTap = false;
    coaxLiftCurrent = coaxLiftSmooth;

    if (state === 'idleOrbit' && (!isWalking || coaxOK)) {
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
      } else if (coaxOK) {
        const idleReady = coaxPlaceReady && coaxJobFresh && Math.abs(angDiff) <= 0.10 && coaxSwitchT >= 0.999;
        if (idleReady) {
          idleCoaxPhase = (idleCoaxPhase + dt * 0.58) % 1;
          const liftVal = idleCoaxLift(idleCoaxPhase);
          coaxLiftSmooth = liftVal;
          coaxLiftCurrent = liftVal;
          if (!isWalking) {
            if (idleCoaxPhase > 0.46 && idleCoaxPhase < 0.54 && idleTapArmed && idlePauseTimer > 0.25 && ambientCooldown <= 0) {
              idleTapArmed = false;
              ambientCooldown = 0.5;
              fireIdleTap = true;
            }
            if (idleCoaxPhase < 0.40 || idleCoaxPhase > 0.60) idleTapArmed = true;
            ambientCooldown -= dt;
          }
        } else {
          coaxLiftSmooth += (0.75 - coaxLiftSmooth) * Math.min(1, dt * 10);
          coaxLiftCurrent = coaxLiftSmooth;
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
      const coaxReadyNow = coaxPlaceReady && coaxJobFresh && Math.abs(angDiff) <= 0.12 && coaxSwitchT >= 0.999 && coaxBlend > 0.98;
      const waitMove = !arrivedCarve && (coaxOK
        ? (!coaxReadyNow && stateAge < 2.8)
        : ((Math.abs(angDiff) > 0.22 || Math.abs(rig.root.position.y - desiredRootY) > 0.12) && stateAge < 0.68));

      if (waitMove) {
        if (coaxOK) {
          coaxLiftSmooth += (0.75 - coaxLiftSmooth) * Math.min(1, dt * 10);
          coaxLiftCurrent = coaxLiftSmooth;
        } else {
          uArmRX = baseR.uX - 0.24; uArmRY = baseR.uY - 0.38; uArmRZ = baseR.uZ - 0.22; fArmRX = baseR.fX - 0.20;
          uArmLX = baseL.uX; uArmLY = baseL.uY; uArmLZ = baseL.uZ; fArmLX = baseL.fX;
        }
      } else {
        if (!arrivedCarve) coaxCarveStartLift = coaxLiftSmooth;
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

          if (coaxOK) {
            // Continuous coaxial swing: curve starts/ends at 0.75, hits exact lift=0 at lp=0.62 (tap trigger)
            const rawLift = curveHammerLift(lp);
            const blendT = coaxCarveStartLift == null ? 1 : ease(clamp(carveAge / 0.12, 0, 1));
            const liftVal = coaxCarveStartLift == null ? rawLift : coaxCarveStartLift + (rawLift - coaxCarveStartLift) * blendT;
            coaxLiftSmooth = liftVal;
            coaxLiftCurrent = liftVal;

            if (lp >= 0.62 && !tapFired[tapIdx]) {
              tapFired[tapIdx] = true;
              fireStrike = { tapIdx };
            }
            if (p >= 1) {
              idleCoaxPhase = 0;
              idleTapArmed = true;
              if (sculptProgress >= 82) {
                state = 'waitReveal'; stateAge = 0; carveAge = 0; targetAngle = -0.96; targetY = 0; crouching = false;
                syncActiveTools();
              } else {
                state = 'idleOrbit'; stateAge = 0; carveAge = 0; idlePauseTimer = 0.9;
              }
            }
          } else {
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
              fireStrike = { tapIdx };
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

    const ncRootY = desiredRootY;
    const ncStoolVis = !!(rp.wantsStool && desiredRootY > 0.12);
    const ncArr = [
      spineX, chestX, chestY, neckY, headX, headY, headZ,
      uArmLX, uArmLY, uArmLZ, fArmLX, fArmLY, fArmLZ, 0, 0, 0,
      uArmRX, uArmRY, uArmRZ, fArmRX, fArmRY, fArmRZ, 0, 0, 0,
      legL, kneeL, 0, legLZ, legR, kneeR, 0, legRZ,
    ];

    const coaxTargetBlend = (coaxOK && (state === 'carve' || state === 'idleOrbit')) ? 1 : 0;
    coaxBlend = needInstantAlign ? coaxTargetBlend : coaxBlend + (coaxTargetBlend - coaxBlend) * Math.min(1, dt * 16);
    if (Math.abs(coaxTargetBlend - coaxBlend) < 0.002) coaxBlend = coaxTargetBlend;
    coaxSwitchT = needInstantAlign ? 1 : Math.min(1, coaxSwitchT + dt * 6.5);

    // Plinth base OBB in parent (turntable) local XZ for exact shared footprint clearance (selection + runtime)
    const baseRectT = (() => {
      const sc = parent.getObjectByName('sculpture');
      const mo = sc ? sc.getObjectByName('monolith') : null;
      const bm = mo ? mo.children.find(ch => ch.isMesh && ch.geometry?.parameters?.width > 2.0) : null;
      if (!bm || !isVisChain(bm) || !bm.geometry) return null;
      if (!bm.geometry.boundingBox) bm.geometry.computeBoundingBox();
      const bb = bm.geometry.boundingBox;
      const cxL = (bb.min.x + bb.max.x) * 0.5, czL = (bb.min.z + bb.max.z) * 0.5;
      parent.updateMatrixWorld(true);
      const pC = parent.worldToLocal(bm.localToWorld(new T.Vector3(cxL, bb.max.y, czL)));
      const pX = parent.worldToLocal(bm.localToWorld(new T.Vector3(bb.max.x, bb.max.y, czL)));
      const pZ = parent.worldToLocal(bm.localToWorld(new T.Vector3(cxL, bb.max.y, bb.max.z)));
      const vx = pX.x - pC.x, vzX = pX.z - pC.z, vz = pZ.z - pC.z, vxZ = pZ.x - pC.x;
      return {
        cx: pC.x, cz: pC.z,
        hx: Math.hypot(vx, vzX),
        hz: Math.hypot(vxZ, vz),
        angle: Math.atan2(-vzX, vx),
      };
    })();

    // Station-level table selection (jobKey excludes state / sculptProgress / targetRadius so strikes never switch poses)
    if (coaxTargetBlend > 0) {
      const cPx = Math.sin(targetAngle) * targetRadius;
      const cPz = Math.cos(targetAngle) * targetRadius;
      const pinC = targetPinId ? (getPinLocal?.(targetPinId) || null) : null;
      const desX0 = pinC ? pinC[0] : (targetImpact[0] || 0);
      const desZ0 = pinC ? pinC[2] : (targetImpact[2] || 0.5);
      const cPsi = Math.atan2(desX0 - cPx, desZ0 - cPz);
      const jobKey = curCoaxJobKey;
      if (jobKey !== coaxJobKey || !coaxEntry) {
        if (!coaxBodyMap && B) {
          // One-time exact rig calibration of spine-chain bone positions in anchor local space (rig.root.y = 0).
          // Lets yaw-search score true torso/head occlusion per candidate posture instead of assuming an upright torso.
          coaxBodyMap = new Map();
          const svX = anchor.position.x, svZ = anchor.position.z, svRY = anchor.rotation.y, svRootY = rig.root.position.y;
          anchor.position.set(0, 0, 0); anchor.rotation.set(0, 0, 0);
          for (const ce of COAX_TABLE) {
            const co = coaxPoseVec(ce, 0);
            rig.root.position.y = 0;
            poseBone(B.spine, co[0], 0, 0); poseBone(B.chest, co[1], co[2], 0);
            poseBone(B.neck, 0, co[3], 0); poseBone(B.head, co[4], co[5], co[6]);
            poseBone(B.upperArmL, co[7], co[8], co[9]); poseBone(B.forearmL, co[10], co[11], co[12]); poseBone(B.handL, co[13], co[14], co[15]);
            poseBone(B.upperArmR, co[16], co[17], co[18]); poseBone(B.forearmR, co[19], co[20], co[21]); poseBone(B.handR, co[22], co[23], co[24]);
            poseBone(B.upperLegL, co[25], 0, co[28]); poseBone(B.lowerLegL, co[26], 0, 0); poseBone(B.footL, co[27], 0, 0);
            poseBone(B.upperLegR, co[29], 0, co[32]); poseBone(B.lowerLegR, co[30], 0, 0); poseBone(B.footR, co[31], 0, 0);
            anchor.updateMatrixWorld(true);
            const bp = (bn, fb) => anchor.worldToLocal((bn || fb).getWorldPosition(new T.Vector3()));
            const ph = bp(B.head, B.chest), pc = bp(B.chest, B.spine), ps = bp(B.spine, B.chest), pp = bp(B.hips, B.spine);
            coaxBodyMap.set(ce, { hx: ph.x, hy: ph.y, hz: ph.z, cx: pc.x, cy: pc.y, cz: pc.z, sx: ps.x, sy: ps.y, sz: ps.z, px: pp.x, py: pp.y, pz: pp.z });
          }
          anchor.position.set(svX, 0, svZ); anchor.rotation.set(0, svRY, 0); rig.root.position.y = svRootY;
          parent.updateMatrixWorld(true);
        }
        let camPosL = null;
        if (camera) {
          const camW = camera.getWorldPosition(new T.Vector3());
          if (ttYawGoal != null) {
            // Camera position in turntable-local frame after turntable settles to its goal yaw.
            // parent is turntable (origin, pure Y rotation); pin/targetImpact/baseRect local coords are turntable-invariant.
            const cg = Math.cos(ttYawGoal), sg = Math.sin(ttYawGoal);
            camPosL = [camW.x * cg - camW.z * sg, camW.y, camW.x * sg + camW.z * cg];
          } else {
            const cl = parent.worldToLocal(camW);
            camPosL = [cl.x, cl.y, cl.z];
          }
        }
        const sel = selectCoaxEntry({
          table: COAX_TABLE, wantsStool: rp.wantsStool, targetY,
          targetXZ: [targetImpact[0], targetImpact[2]], pinCenter: pinC,
          px: cPx, pz: cPz, psi: cPsi,
          prevL: lastCoaxArr ? lastCoaxArr.slice(7, 16) : (coaxEntry ? coaxEntry.l : null),
          yawSearch: true, baseRect: baseRectT,
          camXZ: camPosL ? [camPosL[0], camPosL[2]] : null,
          camPos: camPosL,
          bodyMap: coaxBodyMap,
        });
        if (sel) {
          if (coaxEntry && coaxBlend > 0.02) {
            coaxPrevArr = lastCoaxArr ? lastCoaxArr.slice() : coaxPoseVec(coaxEntry, coaxLiftCurrent);
            coaxSwitchT = needInstantAlign ? 1 : 0;
          } else {
            coaxPrevArr = null;
            coaxSwitchT = 1;
          }
          coaxEntry = sel.entry;
          coaxNeed = sel.need;
          coaxJobKey = jobKey;
          coaxPsi = sel.yaw != null ? sel.yaw : cPsi;
          coaxIsStool = rp.wantsStool;
          if (coaxIsStool && needInstantAlign) coaxStoolH = clamp(sel.need.hStar, 0.22, 2.38);
          if (needInstantAlign && coaxPsi != null) { curCoaxYaw = coaxPsi; anchor.rotation.y = curCoaxYaw; }
          coaxPinMesh = null; coaxPinMeshForId = null;
          coaxLastBoundsN = -999; lastCoaxSurfaceT = null; lastCoaxHitDir = null; coaxRayFrame = -999;
          coaxPlaceReady = false;
        }
      }
    }

    let mixCoaxArr = null;
    if (coaxEntry) {
      const curC = coaxPoseVec(coaxEntry, coaxLiftCurrent);
      mixCoaxArr = (coaxPrevArr && coaxSwitchT < 1) ? lerpVec(coaxPrevArr, curC, ease(coaxSwitchT)) : curC;
    }
    lastCoaxArr = mixCoaxArr ? mixCoaxArr.slice() : null;
    coaxLegW = 1; // table lg legs are solved for exact support-plane contact; never dilute with walking legs
    const out = (mixCoaxArr && coaxBlend > 0.0001) ? lerpVec(ncArr, mixCoaxArr, coaxBlend) : ncArr;

    poseBone(B.spine, out[0], 0, 0);
    poseBone(B.chest, out[1], out[2], 0);
    poseBone(B.neck, 0, out[3], 0);
    poseBone(B.head, out[4], out[5], out[6]);
    poseBone(B.upperArmL, out[7], out[8], out[9]);
    poseBone(B.forearmL, out[10], out[11], out[12]);
    poseBone(B.handL, out[13], out[14], out[15]);
    poseBone(B.upperArmR, out[16], out[17], out[18]);
    poseBone(B.forearmR, out[19], out[20], out[21]);
    poseBone(B.handR, out[22], out[23], out[24]);
    poseBone(B.upperLegL, out[25], 0, out[28]);
    poseBone(B.lowerLegL, out[26], 0, 0);
    poseBone(B.footL, out[27], 0, 0);
    poseBone(B.upperLegR, out[29], 0, out[32]);
    poseBone(B.lowerLegR, out[30], 0, 0);
    poseBone(B.footR, out[31], 0, 0);

    // Surface/pin placement: closed-loop on chisel tip in parent (turntable) local space.
    // Table uses left arm (l, fixed per entry) to hold chisel in Socket_HandL, right arm (r, lift-driven) to swing mallet.
    // So for a given coaxEntry, chisel local pose is fixed; support height is set ONLY by wrapY (rig.root.position.y).
    const stepWrapToTarget = (targetYv, rate = 2.2, gain = 9) => {
      if (wrapYCur == null || needInstantAlign) { wrapYCur = targetYv; return wrapYCur; }
      const maxStepWrap = Math.max(0.003, dt * rate);
      const stepW = clamp((targetYv - wrapYCur) * Math.min(1, dt * gain), -maxStepWrap, maxStepWrap);
      const nextW = wrapYCur + stepW;
      wrapYCur = Math.abs(targetYv - nextW) < 0.0004 ? targetYv : nextW;
      return wrapYCur;
    };

    const tipMk = getActiveTipMarker();
    const buttMk = getActiveButtMarker();
    const coaxStateLive = !!(coaxEntry && coaxBlend > 0.01 && (state === 'carve' || state === 'idleOrbit'));
    if (coaxStateLive && tipMk && buttMk && coaxEntry) {
      const sculptRoot = parent.getObjectByName('sculpture');

      const pinCL = targetPinId ? getPinLocal?.(targetPinId) : null;
      if (targetPinId && (coaxPinMeshForId !== targetPinId || !coaxPinMesh || !coaxPinMesh.parent)) {
        coaxPinMesh = null;
        coaxPinMeshForId = targetPinId;
        const pinsGroup = parent.getObjectByName('pointing-pins');
        if (pinsGroup && pinCL) {
          let bestD = 0.08;
          for (const m of pinsGroup.children) {
            if (!m.isMesh) continue;
            const ml = parent.worldToLocal(m.getWorldPosition(new T.Vector3()));
            const d = Math.hypot(ml.x - pinCL[0], ml.y - pinCL[1], ml.z - pinCL[2]);
            if (d < bestD) { bestD = d; coaxPinMesh = m; }
          }
        }
      }
      const pinsGroupNow = coaxPinMesh ? coaxPinMesh.parent : null;
      const pinVisChain = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const pinActive = !!(targetPinId && coaxPinMesh && pinsGroupNow && pinVisChain(coaxPinMesh) && coaxPinMesh.scale.x > 0.25);

      // Lock pin goal for pin steps (position from live mesh or getPinLocal fallback), stone goal otherwise
      let pinCT = null, pinRL = 0.044;
      if (targetPinId && (coaxPinMesh || pinCL)) {
        if (coaxPinMesh) {
          pinCT = parent.worldToLocal(coaxPinMesh.getWorldPosition(new T.Vector3()));
          const ws = coaxPinMesh.getWorldScale(new T.Vector3()).x;
          const ps = parent.getWorldScale(new T.Vector3()).x || 1;
          pinRL = 0.044 * (ws / ps);
        } else {
          pinCT = new T.Vector3(pinCL[0], pinCL[1], pinCL[2]);
        }
      }
      const usePinTarget = !!(pinCT && pinCT.lengthSq() > 1e-6);

      const cPx = Math.sin(targetAngle) * targetRadius, cPz = Math.cos(targetAngle) * targetRadius;
      const yawPsi = coaxPsi != null ? coaxPsi : Math.atan2((usePinTarget ? pinCT.x : targetImpact[0]) - cPx, (usePinTarget ? pinCT.z : targetImpact[2]) - cPz);
      const upAxis = new T.Vector3(0, 1, 0);
      const uDirFixed = new T.Vector3(coaxEntry.u[0], coaxEntry.u[1], coaxEntry.u[2]).normalize().applyAxisAngle(upAxis, yawPsi);

      // 1) Fixed external goal desTipT (never references instantaneous tipT -> zero self-reference)
      let desTipT = null;
      if (usePinTarget) {
        const R_eff = pinRL + 0.0015;
        if (coaxIsStool) {
          desTipT = pinCT.clone().addScaledVector(uDirFixed, -R_eff);
        } else {
          // Non-stool wrapY holds entry.ry so steady tip height = entry.y. Touch pin sphere on chisel-side outer surface.
          let ox = -uDirFixed.x, oz = -uDirFixed.z;
          const uhl = Math.hypot(ox, oz);
          if (uhl > 0.12) { ox /= uhl; oz /= uhl; }
          else { const l2 = Math.hypot(cPx - pinCT.x, cPz - pinCT.z) || 1; ox = (cPx - pinCT.x) / l2; oz = (cPz - pinCT.z) / l2; }
          const dy = clamp(coaxEntry.y - pinCT.y, -0.80 * R_eff, 0.80 * R_eff);
          const rXZ = Math.sqrt(Math.max(1e-6, R_eff * R_eff - dy * dy));
          desTipT = new T.Vector3(pinCT.x + ox * rXZ, pinCT.y + dy, pinCT.z + oz * rXZ);
        }
      } else {
        // Non-pin stone target: fixed external desTipT at exact y0 whose forward ray along uDirFixed hits real stone at ~12mm.
        // Computed once per job (cached in lastCoaxSurfaceT), so desTipT never drifts or self-references instantaneous tipT.
        const y0 = coaxIsStool ? (targetImpact[1] ?? targetY) : coaxEntry.y;
        if (!lastCoaxSurfaceT || Math.abs(sculptProgress - coaxLastBoundsN) > 0.45) {
          const targets = collectContactTargets(sculptRoot);
          coaxLastBoundsN = sculptProgress;
          coaxRayFrame = frameCoaxTick;
          parent.updateMatrixWorld(true);
          if (sculptRoot) sculptRoot.updateMatrixWorld(true);
          let uxH = uDirFixed.x, uzH = uDirFixed.z;
          const ulH = Math.hypot(uxH, uzH);
          if (ulH < 1e-4) { uxH = 0; uzH = -1; } else { uxH /= ulH; uzH /= ulH; }
          const pxH = -uzH, pzH = uxH;
          const ctY = Math.cos(yawPsi), stY = Math.sin(yawPsi);
          const tipRxE = coaxEntry.tip[0] * ctY + coaxEntry.tip[2] * stY;
          const tipRzE = -coaxEntry.tip[0] * stY + coaxEntry.tip[2] * ctY;
          const footSpecP = footSpecFor(coaxIsStool);
          const sFine = [0, -0.04, 0.04, -0.08, 0.08, -0.13, 0.13, -0.19, 0.19, -0.26, 0.26, -0.34, 0.34, -0.42, 0.42];
          const rFine = [0.0, 0.025, 0.055, 0.1, 0.15, 0.22, 0.3, 0.4, 0.52];
          // Temporarily force DoubleSide so FrontSide box inner walls are never invisible to raycasts (sync-only, restored in finally).
          const uniqMats = [];
          for (const m of targets) {
            const list = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of list) if (mat && !uniqMats.includes(mat)) uniqMats.push(mat);
          }
          const savedSides = uniqMats.map(mat => mat.side);
          uniqMats.forEach(mat => { mat.side = T.DoubleSide; });
          const backProbe = 0.45;
          const scanTip = (maxGap, earlyExit) => {
            let best = null, bestS = Infinity;
            try {
              for (let si = 0; si < sFine.length; si++) {
                const sOff = sFine[si];
                const bx = targetImpact[0] + pxH * sOff, bz = targetImpact[2] + pzH * sOff;
                for (let ri = 0; ri < rFine.length; ri++) {
                  const rBack = rFine[ri];
                  const txC = bx - uxH * rBack, tzC = bz - uzH * rBack;
                  // Raycaster intersects in WORLD space: convert parent-local start & tip to world explicitly.
                  // First crossing hf[0] must lie at/after tip (shaft clear, tip not inside stone) AND be a front-facing outer surface
                  // (face normal opposes ray dir, excluding far-wall exit hits from inside a solid block).
                  const tipL = new T.Vector3(txC, y0, tzC);
                  const tipW = parent.localToWorld(tipL.clone());
                  const startW = parent.localToWorld(new T.Vector3(txC - uDirFixed.x * backProbe, y0 - uDirFixed.y * backProbe, tzC - uDirFixed.z * backProbe));
                  const dirW = tipW.clone().sub(startW).normalize();
                  const distSL = startW.distanceTo(tipW);
                  if (distSL < 1e-5) continue;
                  const localPerWorld = backProbe / distSL;
                  _raycaster.near = 0; _raycaster.far = (backProbe + maxGap) / localPerWorld;
                  _raycaster.set(startW, dirW);
                  const hf = targets.length ? _raycaster.intersectObjects(targets, false) : [];
                  if (!hf.length) continue;
                  const h0 = hf[0];
                  if (h0.distance < distSL - 0.001) continue;
                  if (h0.face) {
                    const nW = h0.face.normal.clone().transformDirection(h0.object.matrixWorld);
                    if (nW.dot(dirW) > -0.05) continue;
                  }
                  const gap = Math.max(0, h0.distance - distSL) * localPerWorld;
                  if (gap < 0.002 || gap > maxGap) continue;
                  let baseP = 0;
                  if (baseRectT) {
                    const [mx, mz] = baseFootMtv(txC - tipRxE, tzC - tipRzE, yawPsi, footSpecP, baseRectT, 0.045);
                    baseP = Math.hypot(mx, mz) * 90;
                  }
                  const sc = Math.abs(gap - 0.012) * 30 + Math.abs(sOff) * 0.5 + rBack * 0.2 + baseP;
                  if (sc >= bestS) continue;
                  // 6-axis inside-volume vote on tipW (same criterion as external verifier): rejects overlapping-block pockets
                  // where hf[0] is a neighbour slab face 6mm ahead but tip still sits inside an enclosing monolith/shell block.
                  let insideVotes = 0, checked = 0;
                  _raycaster.near = 0.0005; _raycaster.far = 3.0;
                  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
                  for (let ai = 0; ai < 6; ai++) {
                    const dv = new T.Vector3(axes[ai][0], axes[ai][1], axes[ai][2]);
                    _raycaster.set(tipW, dv);
                    const hi = _raycaster.intersectObjects(targets, false);
                    if (!hi.length || !hi[0].face) continue;
                    checked++;
                    const nWI = hi[0].face.normal.clone().transformDirection(hi[0].object.matrixWorld);
                    if (nWI.dot(dv) > 0) insideVotes++;
                  }
                  if (checked >= 4 && insideVotes >= 4) continue;
                  bestS = sc; best = tipL;
                  if (earlyExit && baseP < 1e-6 && gap >= 0.006 && gap <= 0.024) return best;
                }
              }
              return best;
            } finally {
              uniqMats.forEach((mat, i) => { mat.side = savedSides[i]; });
            }
          };
          let bestTip = targets.length ? scanTip(0.06, true) : null;
          if (!bestTip && targets.length) bestTip = scanTip(0.12, false);
          lastCoaxSurfaceT = bestTip || new T.Vector3(targetImpact[0], y0, targetImpact[2]);
          lastCoaxHitDir = uDirFixed.clone();
        }
        desTipT = lastCoaxSurfaceT.clone();
      }
      if (!desTipT) desTipT = new T.Vector3(targetImpact[0], coaxIsStool ? (targetImpact[1] ?? coaxEntry.y) : coaxEntry.y, targetImpact[2]);

      // 2) Yaw -> fixed station azimuth psi (fixed external goal -> shortest-angle convergence, zero limit cycle)
      if (curCoaxYaw == null) curCoaxYaw = yawPsi;
      curCoaxYaw = needInstantAlign
        ? yawPsi
        : wrapAngle(curCoaxYaw + shortestAngle(curCoaxYaw, yawPsi) * Math.min(1, dt * 14));

      // 3) Support height: exact identity seatTop = wrapY + fr (sole on seat), non-stool wrapY = entry.ry (sole at 0.004)
      rig.root.position.y = wrapYCur != null ? wrapYCur : rig.root.position.y;
      anchor.rotation.set(0, curCoaxYaw, 0);
      let wrapY, stShow, seatH = null, wrapDes = null;
      if (coaxIsStool) {
        wrapDes = clamp(desTipT.y - coaxEntry.tip[1], 0.22 - coaxEntry.fr, 2.38 - coaxEntry.fr);
        wrapY = stepWrapToTarget(wrapDes, 2.2, 11);
        seatH = wrapY + coaxEntry.fr;
        stShow = seatH > 0.2;
        coaxStoolH = seatH;
      } else {
        wrapDes = coaxEntry.ry;
        wrapY = stepWrapToTarget(wrapDes, 3.2, 14);
        const curSeatH = wrapY - wrapDes + 0.004; // exact sole height during descent from a higher stool step
        stShow = curSeatH > 0.13;
        seatH = stShow ? curSeatH : null;
      }

      rig.root.position.y = wrapY;
      rig.stool.visible = stShow;
      if (stShow && seatH != null) rig.stool.userData.setLift(seatH);
      parent.updateMatrixWorld(true);
      rig.root.updateMatrixWorld(true);
      if (stShow) rig.stool.updateMatrixWorld(true);

      // 4) Exact anchor XZ placement: tipInAnchor XZ is invariant to anchor translation/rotation,
      // so A_des = desTipT - rotY(curCoaxYaw)*tipInAnchor is exact on every frame (transit and steady state).
      anchor.position.set(px + alignOX, 0, pz + alignOZ);
      parent.updateMatrixWorld(true);
      anchor.updateMatrixWorld(true);
      const tipNowW = tipMk.getWorldPosition(new T.Vector3());
      const tipInA = anchor.worldToLocal(tipNowW.clone());
      const lx = tipInA.x, lz = tipInA.z;
      const cy = Math.cos(curCoaxYaw), sy = Math.sin(curCoaxYaw);
      const adX = desTipT.x - (lx * cy + lz * sy);
      const adZ = desTipT.z - (-lx * sy + lz * cy);
      let nx = anchor.position.x, nz = anchor.position.z;
      const kA = needInstantAlign ? 1 : Math.min(1, dt * 14);
      const maxStepA = needInstantAlign ? 999 : Math.max(0.01, dt * 4.2);
      // Smooth tangent-orbit detour around plinth; goal position is never offset, straight line resumes as soon as visible.
      // Orbit direction lock resets automatically when job target changes (>0.35m) or after arrival (goal visible).
      let goalX = adX, goalZ = adZ;
      if (needInstantAlign) {
        coaxDetourMem.dir = 0;
        coaxDetourMem.goal = null;
      } else if (baseRectT) {
        [goalX, goalZ] = planBaseDetour(nx, nz, adX, adZ, curCoaxYaw, footSpecFor(stShow), baseRectT, 0.04, coaxDetourMem);
      }
      let sx = (goalX - nx) * kA, sz = (goalZ - nz) * kA;
      const sLen = Math.hypot(sx, sz);
      if (sLen > maxStepA) { sx *= maxStepA / sLen; sz *= maxStepA / sLen; }
      nx += sx; nz += sz;

      // Plinth footprint protection (same OBB SAT model as coax-select; selPad 0.055 > runtime pad 0.035 so zero push at steady state)
      if (baseRectT) {
        const [mx, mz] = baseFootMtv(nx, nz, curCoaxYaw, footSpecFor(stShow), baseRectT, 0.035);
        nx += mx; nz += mz;
      }

      anchor.position.set(nx, 0, nz);
      alignOX = nx - px; alignOZ = nz - pz;
      parent.updateMatrixWorld(true);
      rig.root.updateMatrixWorld(true);
      let tipT = parent.worldToLocal(tipMk.getWorldPosition(new T.Vector3()));

      // Post-placement footprint check (unpadded base OBB vs support footprint box)
      let footInBaseGeom = false;
      if (baseRectT) {
        const [cmx, cmz] = baseFootMtv(nx, nz, curCoaxYaw, footSpecFor(stShow), baseRectT, 0);
        footInBaseGeom = (cmx !== 0 || cmz !== 0);
      }

      const servoErrNow = tipT.distanceTo(desTipT);
      const yawErrNow = Math.abs(shortestAngle(curCoaxYaw, yawPsi));
      const wrapErrNow = wrapDes == null ? 0 : Math.abs(wrapY - wrapDes);
      coaxPlaceReady = servoErrNow < 0.012 && wrapErrNow < 0.015 && yawErrNow < 0.05 && !footInBaseGeom;

      frameCoaxTick++;
      anchor.userData.coaxDebug = {
        live: true,
        y: coaxEntry.y, h0: coaxEntry.h0, lift: +coaxLiftCurrent.toFixed(3), blend: +coaxBlend.toFixed(3), swT: +coaxSwitchT.toFixed(3),
        align: [+alignOX.toFixed(4), seatH == null ? null : +seatH.toFixed(4), +alignOZ.toFixed(4)],
        pinActive, usePinTarget, isStool: coaxIsStool, supportY: +(stShow && seatH != null ? seatH : 0.004).toFixed(4),
        entryY: +tipT.y.toFixed(4), footInBaseGeom, wrapY: +rig.root.position.y.toFixed(4), stShow,
        tipT: [+tipT.x.toFixed(4), +tipT.y.toFixed(4), +tipT.z.toFixed(4)],
        desTipT: [+desTipT.x.toFixed(4), +desTipT.y.toFixed(4), +desTipT.z.toFixed(4)],
        pinCT: pinCT ? [+pinCT.x.toFixed(4), +pinCT.y.toFixed(4), +pinCT.z.toFixed(4)] : null,
        yaw: +anchor.rotation.y.toFixed(4), legW: 1, ready: coaxPlaceReady,
      };
    } else {
      const decay = needInstantAlign ? 1 : Math.min(1, dt * 6);
      alignOX += (0 - alignOX) * decay;
      alignOZ += (0 - alignOZ) * decay;
      if (Math.abs(alignOX) < 0.0005 && Math.abs(alignOZ) < 0.0005) { alignOX = 0; alignOZ = 0; }
      anchor.position.set(px + alignOX, 0, pz + alignOZ);
      if (curCoaxYaw != null) {
        const faceYaw = Math.atan2(-px, -pz);
        const ny = wrapAngle(curCoaxYaw + shortestAngle(curCoaxYaw, faceYaw) * Math.min(1, dt * 8));
        anchor.rotation.y = ny;
        curCoaxYaw = Math.abs(shortestAngle(ny, faceYaw)) < 0.015 ? null : ny;
      } else {
        anchor.rotation.y = faceStoneYaw;
      }
      // Original pin/single-tool settle alignment for non-hammer tools (faded out by coaxBlend)
      if (state === 'carve' && arrivedCarve && getActiveTipMarker()) {
        const target = getContactTargetLocal();
        const tipW = getActiveTipMarker().getWorldPosition(new T.Vector3());
        const tipP = parent.worldToLocal(tipW.clone());
        const weight = clamp(carveAge / 0.12) * (1 - coaxBlend);
        anchor.position.x += (target[0] - tipP.x) * weight;
        anchor.position.z += (target[2] - tipP.z) * weight;
        rig.root.position.y += (target[1] - tipP.y) * weight;
      }
      if (rig.stool.visible && rig.root.position.y > 0.12) rig.stool.userData.setLift(rig.root.position.y);
      rig.root.updateMatrixWorld(true);
      wrapYCur = rig.root.position.y;
      coaxStoolH = null;
      coaxPlaceReady = false;
      anchor.userData.coaxDebug = { live: false, blend: +coaxBlend.toFixed(3), lift: +coaxLiftCurrent.toFixed(3), footInBaseGeom: false };
    }
    needInstantAlign = false;

    // Fire deferred strike / ambient tap callbacks AFTER alignment so particles burst at the real contact point
    if (fireStrike) {
      const tip = getHitTipWorld();
      if (pendingHitCb && fireStrike.tapIdx === 0) {
        const cb = pendingHitCb;
        pendingHitCb = null;
        cb(tip);
      } else {
        onAmbientTap?.(tip, strikeAmt);
      }
    }
    if (fireIdleTap) {
      onAmbientTap?.(getChiselTipWorld(), 0.18);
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
