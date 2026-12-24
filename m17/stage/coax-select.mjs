// Shared pure selector for the verified coaxial hammer + chisel pose table.
// Imported by sculptor.mjs at runtime and by offline mapping checks (single source of truth).
// Default parameters (prevL=null, yawSearch=false, baseRect=null) preserve legacy offline behavior bit-for-bit.

function wrapPi(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

// three.js rotateY(th) applied to XZ vector (x, z): (x*cos + z*sin, -x*sin + z*cos)
function rotXZ(x, z, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return [x * c + z * s, -x * s + z * c];
}

// Local footprint box (relative to sculptor anchor, in anchor local XZ) of floor-touching support:
//  - stool: the 4 legs/pads stand on the floor (seat can overhang the plinth above its top)
//  - non-stool: both feet + toes forward along anchor local +Z
export function footSpecFor(isStool) {
  return isStool
    ? { cx: 0, cz: 0, hx: 0.24, hz: 0.20 }
    : { cx: 0, cz: 0.14, hx: 0.19, hz: 0.22 };
}

// 2D OBB overlap via Separating Axis Theorem. Returns minimal push [px, pz] (in parent local XZ)
// to apply to (ax, az) so the support footprint box clears baseRect expanded by pad.
// baseRect: { cx, cz, hx, hz, angle } in the same parent local XZ frame.
export function baseFootMtv(ax, az, yaw, footSpec, baseRect, pad = 0.035) {
  if (!baseRect) return [0, 0];
  const bAngle = baseRect.angle || 0;
  const [ox, oz] = rotXZ(footSpec.cx, footSpec.cz, yaw);
  const fcx = ax + ox, fcz = az + oz;
  const dx = baseRect.cx - fcx, dz = baseRect.cz - fcz;

  const fux = Math.cos(yaw), fuz = -Math.sin(yaw); // rotXZ(1,0,yaw)
  const fvx = Math.sin(yaw), fvz = Math.cos(yaw);  // rotXZ(0,1,yaw)
  const bux = Math.cos(bAngle), buz = -Math.sin(bAngle);
  const bvx = Math.sin(bAngle), bvz = Math.cos(bAngle);

  const axes = [
    [fux, fuz],
    [fvx, fvz],
    [bux, buz],
    [bvx, bvz],
  ];
  const bhx = (baseRect.hx || 0) + pad, bhz = (baseRect.hz || 0) + pad;

  let minOv = Infinity, bestPx = 0, bestPz = 0;
  for (const [ux, uz] of axes) {
    const d = dx * ux + dz * uz;
    const rF = footSpec.hx * Math.abs(ux * fux + uz * fuz) + footSpec.hz * Math.abs(ux * fvx + uz * fvz);
    const rB = bhx * Math.abs(ux * bux + uz * buz) + bhz * Math.abs(ux * bvx + uz * bvz);
    const ov = rF + rB - Math.abs(d);
    if (ov <= 0) return [0, 0];
    if (ov < minOv) {
      minOv = ov;
      const sgn = d >= 0 ? -1 : 1;
      bestPx = sgn * ux * (ov + 0.0005);
      bestPz = sgn * uz * (ov + 0.0005);
    }
  }
  return [bestPx, bestPz];
}

// Exact forbidden region in anchor XZ for foot OBB vs plinth OBB (pad-expanded):
// Minkowski sum of two convex rectangles is the intersection of the 8 half-planes from the union of both rectangles' normals.
function anchorForbiddenHalfPlanes(yaw, footSpec, baseRect, pad) {
  const bA = baseRect.angle || 0;
  const bux = Math.cos(bA), buz = -Math.sin(bA), bvx = Math.sin(bA), bvz = Math.cos(bA);
  const fux = Math.cos(yaw), fuz = -Math.sin(yaw), fvx = Math.sin(yaw), fvz = Math.cos(yaw);
  const [ox, oz] = rotXZ(footSpec.cx || 0, footSpec.cz || 0, yaw);
  const cx = (baseRect.cx || 0) - ox, cz = (baseRect.cz || 0) - oz;
  const bhx = (baseRect.hx || 0) + pad, bhz = (baseRect.hz || 0) + pad;
  const fhx = footSpec.hx || 0.2, fhz = footSpec.hz || 0.2;
  const norms = [
    [bux, buz], [-bux, -buz], [bvx, bvz], [-bvx, -bvz],
    [fux, fuz], [-fux, -fuz], [fvx, fvz], [-fvx, -fvz],
  ];
  return norms.map(([nx, nz]) => {
    const hB = bhx * Math.abs(nx * bux + nz * buz) + bhz * Math.abs(nx * bvx + nz * bvz);
    const hF = fhx * Math.abs(nx * fux + nz * fuz) + fhz * Math.abs(nx * fvx + nz * fvz);
    return [nx, nz, nx * cx + nz * cz + hB + hF];
  });
}

// Cyrus-Beck exact segment clipping against intersection of half-planes (forbidden octagon).
function segBlockedPoly(x0, z0, x1, z1, hps) {
  const dx = x1 - x0, dz = z1 - z0;
  let t0 = 0, t1 = 1;
  for (let i = 0; i < hps.length; i++) {
    const h = hps[i];
    const num = h[2] - (h[0] * x0 + h[1] * z0); // inside half-plane iff num + t*den >= 0
    const den = h[0] * dx + h[1] * dz;
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return false; // whole line outside this half-plane
    } else {
      const tHit = -num / den;
      if (den > 0) t0 = Math.max(t0, tHit);
      else t1 = Math.min(t1, tHit);
      if (t0 > t1) return false;
    }
  }
  return true;
}

// Smooth tangent-orbit detour controller for one convex plinth around the exact station target (adX, adZ).
// - Straight line unobstructed (exact foot-OBB Minkowski octagon): steer straight to exact (adX, adZ), never offset goal.
// - Blocked: lock orbit direction (hysteresis until goal changes >0.35m) and follow circle-tangent + radial-correction field.
//   Polar angle advances strictly monotonically => cannot deadlock or oscillate direction; peels off straight as soon as goal is visible.
export function planBaseDetour(nx, nz, adX, adZ, yaw, footSpec, baseRect, pad = 0.04, mem = null) {
  if (!baseRect) { if (mem) { mem.dir = 0; mem.goal = null; } return [adX, adZ]; }
  const hps = anchorForbiddenHalfPlanes(yaw, footSpec, baseRect, pad);
  if (!segBlockedPoly(nx, nz, adX, adZ, hps)) {
    if (mem) { mem.dir = 0; mem.goal = null; }
    return [adX, adZ];
  }

  const cx = baseRect.cx || 0, cz = baseRect.cz || 0;
  const vx = nx - cx, vz = nz - cz;
  const dP = Math.hypot(vx, vz) || 1e-6;
  const rOff = Math.hypot(footSpec.cx || 0, footSpec.cz || 0);
  const rFoot = Math.hypot(footSpec.hx || 0.2, footSpec.hz || 0.2);
  // Orbit radius mathematically outside base support (corner norm) + foot envelope for all yaw values.
  const R = Math.hypot(baseRect.hx || 0.8, baseRect.hz || 0.8) + rOff + rFoot + pad + 0.06;

  let dir = mem && mem.dir ? mem.dir : 0;
  const goalMoved = !mem || !mem.goal || Math.hypot(mem.goal[0] - adX, mem.goal[1] - adZ) > 0.35;
  if (!dir || goalMoved) {
    let da = Math.atan2(adZ - cz, adX - cx) - Math.atan2(vz, vx);
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    dir = da >= 0 ? 1 : -1;
    if (mem) { mem.dir = dir; mem.goal = [adX, adZ]; }
  }

  const aP = Math.atan2(vz, vx);
  const tx = -Math.sin(aP) * dir, tz = Math.cos(aP) * dir;
  const rx = vx / dP, rz = vz / dP;
  const rErr = Math.max(-2.0, Math.min(2.0, (R - dP) * 2.2));
  let vxT = tx + rx * rErr, vzT = tz + rz * rErr;
  const vl = Math.hypot(vxT, vzT) || 1;
  const look = 0.65;
  return [nx + (vxT / vl) * look, nz + (vzT / vl) * look];
}

export function selectCoaxEntry({ table, wantsStool, targetY, targetXZ, pinCenter, px, pz, psi, prevL = null, yawSearch = false, baseRect = null, camXZ = null, camPos = null, bodyMap = null }) {
  if (!Array.isArray(table) || !table.length) return null;
  const cosP = Math.cos(psi), sinP = Math.sin(psi);
  const desX = pinCenter ? pinCenter[0] : (targetXZ ? targetXZ[0] : 0);
  const desZ = pinCenter ? pinCenter[2] : (targetXZ ? targetXZ[1] : 0.6);
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const hasPrevL = Array.isArray(prevL) && prevL.length >= 9;
  const lPenOf = (c) => {
    if (!hasPrevL || !Array.isArray(c.l)) return 0;
    let s = 0;
    for (let k = 0; k < 9; k++) { const d = c.l[k] - prevL[k]; s += d * d; }
    return Math.sqrt(s) * 0.06;
  };

  // Ideal elevation prior by target height (shared heuristic)
  const idealElevFor = (yr) => (yr < 0.4 ? -40 : yr < 0.75 ? -28 : yr < 1.15 ? -8 : 8);
  const selPad = (baseRect && baseRect.selPad != null) ? baseRect.selPad : 0.055;
  // 3D sightline occlusion test against the sculptor's own torso & oversized Q-head cylinders (turntable-local).
  // Priority: target pin visible > chisel tip visible > shaft/butt visible > mallet head visible.
  // Also penalize pointing the chisel axis straight into the camera (foreshortening hides coaxiality).
  const camP = camPos ? camPos : (camXZ ? [camXZ[0], 2.3, camXZ[1]] : null);
  // Exact analytic segment-vs-finite-cylinder overlap: returns max penetration depth (0 = clear line of sight).
  const occDepth = (px0, py0, pz0, cx, cz, R, y0, y1) => {
    const dx = px0 - camP[0], dz = pz0 - camP[2], dy = py0 - camP[1];
    const ox = camP[0] - cx, oz = camP[2] - cz;
    const a = dx * dx + dz * dz;
    if (a < 1e-12) return (ox * ox + oz * oz < R * R && camP[1] > y0 && camP[1] < y1) ? R - Math.hypot(ox, oz) : 0;
    const b = 2 * (ox * dx + oz * dz);
    const c = ox * ox + oz * oz - R * R;
    const disc = b * b - 4 * a * c;
    if (disc <= 0) return 0;
    const sq = Math.sqrt(disc);
    let tLo = (-b - sq) / (2 * a), tHi = (-b + sq) / (2 * a);
    if (Math.abs(dy) < 1e-9) {
      if (camP[1] <= y0 || camP[1] >= y1) return 0;
    } else {
      const ta = (y0 - camP[1]) / dy, tb = (y1 - camP[1]) / dy;
      const ty0 = Math.min(ta, tb), ty1 = Math.max(ta, tb);
      if (ty0 > tLo) tLo = ty0;
      if (ty1 < tHi) tHi = ty1;
    }
    if (tLo < 0) tLo = 0;
    if (tHi > 0.995) tHi = 0.995;
    if (tLo >= tHi) return 0;
    let tc = -b / (2 * a);
    if (tc < tLo) tc = tLo; else if (tc > tHi) tc = tHi;
    const dmin = Math.hypot(ox + dx * tc, oz + dz * tc);
    return Math.max(0, R - dmin);
  };
  const sightPenFor = (Ax, Az, soleY, gx, gy, gz, ux, uy, uz, th, pinArr, uhx, uhz, bd, wrapY) => {
    if (!camP) return 0;
    let cols;
    if (bd) {
      // Exact bone-anchored cylinders from per-entry rig calibration (rig.root at y=0, anchor local):
      // [cx, cz, R, y0, y1] in turntable-local frame. Bends/leans shift head & chest forward automatically.
      const pyA = wrapY + bd.py, syA = wrapY + bd.sy, cyA = wrapY + bd.cy, hyA = wrapY + bd.hy;
      const [px1, pz1] = rotXZ(bd.px, bd.pz, th);
      const [sx1, sz1] = rotXZ(bd.sx, bd.sz, th);
      const [cx1, cz1] = rotXZ(bd.cx, bd.cz, th);
      const [hx1, hz1] = rotXZ(bd.hx, bd.hz, th);
      cols = [
        [Ax + px1, Az + pz1, 0.20, soleY + 0.18, pyA + 0.06],
        [Ax + sx1, Az + sz1, 0.21, Math.min(pyA, syA), syA + 0.08],
        [Ax + cx1, Az + cz1, 0.23, Math.min(syA, cyA), cyA + 0.15],
        [Ax + hx1, Az + hz1, 0.30, Math.min(cyA + 0.06, hyA - 0.10), hyA + 0.26],
      ];
    } else {
      const tR = 0.24, tY0 = soleY + 0.20, tY1 = soleY + 1.16;
      const hR = 0.30, hY0 = soleY + 1.06, hY1 = soleY + 1.50;
      let hx = gx - Ax, hz = gz - Az;
      const hl = Math.hypot(hx, hz);
      if (hl > 1e-4) { hx = (hx / hl) * 0.14; hz = (hz / hl) * 0.14; } else { hx = 0; hz = 0; }
      cols = [
        [Ax, Az, tR, tY0, tY1],
        [Ax, Az, hR, hY0, hY1],
        [Ax + hx, Az + hz, hR, hY0, hY1],
      ];
    }
    const penAt = (x, y, z) => {
      let m = 0;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        const v = occDepth(x, y, z, c[0], c[1], c[2], c[3], c[4]);
        if (v > m) m = v;
      }
      return m;
    };
    let pen = 0;
    if (pinArr) {
      const pPen = penAt(pinArr[0], pinArr[1], pinArr[2]);
      if (pPen > 0) pen += 8.0 + pPen * 80;
    }
    // P0 tip, P1 shaft mid (-0.20u), P2 butt (-0.47u), P3 mallet head (-0.54u), P3b head upper check
    const p0Pen = penAt(gx, gy, gz);
    if (p0Pen > 0) pen += 6.0 + p0Pen * 60;
    const x1 = gx - ux * 0.20, y1 = gy - uy * 0.20, z1 = gz - uz * 0.20;
    const p1Pen = penAt(x1, y1, z1);
    if (p1Pen > 0) pen += 4.0 + p1Pen * 45;
    const x2 = gx - ux * 0.47, y2 = gy - uy * 0.47, z2 = gz - uz * 0.47;
    const p2Pen = penAt(x2, y2, z2);
    if (p2Pen > 0) pen += 4.0 + p2Pen * 45;
    const x3 = gx - ux * 0.54, y3 = gy - uy * 0.54, z3 = gz - uz * 0.54;
    const p3Pen = Math.max(penAt(x3, y3, z3), penAt(x3, y3 + 0.10, z3) * 0.8);
    if (p3Pen > 0) pen += 3.0 + p3Pen * 40;

    let forePen = 0;
    const vx = gx - camP[0], vz = gz - camP[2];
    const vl = Math.hypot(vx, vz);
    const ul = uhx !== undefined && uhz !== undefined ? Math.hypot(uhx, uhz) : Math.hypot(ux, uz);
    const uxh = uhx !== undefined ? uhx : ux, uzh = uhz !== undefined ? uhz : uz;
    if (ul > 0.12 && vl > 1e-4) {
      const alignCos = Math.abs((uxh * vx + uzh * vz) / (ul * vl));
      forePen = alignCos * alignCos * 2.2;
    }
    return pen + forePen;
  };

  if (wantsStool) {
    const candidates = [];
    for (const c of table) {
      const h0 = c.h0 !== undefined ? c.h0 : (c.tip[1] - c.fr);
      const uY = c.u ? c.u[1] : 0.3;
      const desTipY = pinCenter ? (pinCenter[1] - uY * 0.047) : targetY;
      const hStar = desTipY - h0;
      if (hStar < 0.20 || hStar > 2.40) continue;
      const tx = c.tip[0], tz = c.tip[2];
      const tipTx = px + tx * cosP + tz * sinP;
      const tipTz = pz - tx * sinP + tz * cosP;
      const ax = desX - tipTx, az = desZ - tipTz;
      const needXZ = Math.hypot(ax, az);
      const elev = Math.asin(clampN(uY, -1, 1)) * 180 / Math.PI;
      const elevPen = Math.max(0, elev - 28) * 0.012 + Math.max(0, -elev - 30) * 0.006;
      const prefH = clampN(targetY - 1.43, 0.24, 2.20);
      const stoolPen = Math.abs(hStar - prefH) * 0.14;
      const score = needXZ + elevPen + stoolPen + Math.max(0, needXZ - 0.32) * 1.6 + lPenOf(c);
      candidates.push({ c, score, need: { alignX: ax, alignZ: az, alignY: 0, alignXZ: needXZ, hStar } });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => a.score - b.score);
    if (!yawSearch) return { entry: candidates[0].c, need: candidates[0].need };

    // Joint (entry, yaw) search using exact placement identity A = G - rotY(theta)*tipLocal
    // with exact SAT support-footprint clearance against the plinth base.
    let best = null, bestScore = Infinity, bestYaw = psi, bestNeed = null;
    const footSpec = footSpecFor(true);
    const scanTop = candidates.slice(0, 90);
    for (const cand of scanTop) {
      const c = cand.c;
      const tx = c.tip[0], tz = c.tip[2];
      let cBestS = Infinity, cBestY = psi;
      for (let i = -42; i <= 42; i++) {
        const th = psi + i * 0.075;
        const ct = Math.cos(th), st = Math.sin(th);
        const tipRx = tx * ct + tz * st, tipRz = -tx * st + tz * ct;
        const uxL = c.u ? c.u[0] : 0, uyL = c.u ? c.u[1] : 0, uzL = c.u ? c.u[2] : 1;
        const ul = Math.hypot(uxL, uyL, uzL) || 1;
        const uhx = uxL * ct + uzL * st, uhz = -uxL * st + uzL * ct;
        let gx, gz;
        if (pinCenter) {
          const R_eff = 0.047;
          gx = pinCenter[0] - (uhx / ul) * R_eff;
          gz = pinCenter[2] - (uhz / ul) * R_eff;
        } else {
          gx = desX;
          gz = desZ;
        }
        const Ax = gx - tipRx, Az = gz - tipRz;
        const off = Math.hypot(Ax - px, Az - pz);
        let basePen = 0;
        if (baseRect) {
          const [mx, mz] = baseFootMtv(Ax, Az, th, footSpec, baseRect, selPad);
          const m = Math.hypot(mx, mz);
          if (m > 1e-6) basePen = 8.0 + m * 60;
        }
        const faceA = Math.atan2(gx - Ax, gz - Az);
        const turn = Math.abs(wrapPi(th - faceA));
        const gyTip = pinCenter ? (pinCenter[1] - (uyL / ul) * 0.047) : targetY;
        const wrapYVal = gyTip - c.tip[1];
        const soleY = wrapYVal + (c.fr !== undefined ? c.fr : 0);
        const s = off * 0.45 + basePen + turn * 0.06
          + sightPenFor(Ax, Az, soleY, gx, gyTip, gz, uhx / ul, uyL / ul, uhz / ul, th, pinCenter, uhx, uhz, bodyMap ? bodyMap.get(c) : null, wrapYVal)
          + cand.score * 0.25;
        if (s < cBestS) { cBestS = s; cBestY = th; }
      }
      if (cBestS < bestScore) {
        bestScore = cBestS;
        best = c;
        bestYaw = cBestY;
        bestNeed = { alignX: 0, alignZ: 0, alignY: 0, alignXZ: 0, hStar: cand.need.hStar };
      }
    }
    if (!best) return { entry: candidates[0].c, need: candidates[0].need };
    return { entry: best, need: bestNeed, yaw: bestYaw };
  }

  // Non-stool candidates filtered by tip height near target Y
  const yRef = pinCenter ? pinCenter[1] : targetY;
  const tiers = pinCenter ? [0.014, 0.024, 0.034] : [0.014, 0.025, 0.045];
  let filtered = [];
  for (const tol of tiers) {
    filtered = table.filter(c => Math.abs(c.y - yRef) <= tol);
    if (filtered.length >= 3) break;
    if (filtered.length && tol === tiers[tiers.length - 1]) break;
  }
  if (!filtered.length) {
    filtered = [...table].sort((a, b) => Math.abs(a.y - yRef) - Math.abs(b.y - yRef)).slice(0, 20);
  }
  let best = null, bestScore = Infinity, bestNeed = null, bestYaw = null;
  const footSpecNS = footSpecFor(false);
  for (const c of filtered) {
    const tx = c.tip[0], tz = c.tip[2];
    const tipTx = px + tx * cosP + tz * sinP;
    const tipTz = pz - tx * sinP + tz * cosP;
    const ax = desX - tipTx, az = desZ - tipTz;
    const needXZ = Math.hypot(ax, az);
    const dyErr = Math.abs(c.y - yRef);
    const uY = c.u ? c.u[1] : 0;
    const elev = Math.asin(clampN(uY, -1, 1)) * 180 / Math.PI;
    const idealElev = idealElevFor(yRef);
    const elevPen = Math.abs(elev - idealElev) * 0.004 + Math.max(0, elev - 36) * 0.02;
    const score = needXZ + dyErr * 5.0 + elevPen + (needXZ > 0.30 ? (needXZ - 0.30) * 1.5 : 0) + lPenOf(c);
    if (!yawSearch) {
      if (score < bestScore) {
        bestScore = score; best = c;
        bestNeed = { alignX: ax, alignZ: az, alignY: 0, alignXZ: needXZ, hStar: c.ry };
      }
      continue;
    }
    // Joint (entry, theta) search: exact placement A = G(theta) - rotY(theta)*tipLocal must keep feet clear of base
    let cBestS = Infinity, cBestY = psi, cBestG = null;
    for (let i = -42; i <= 42; i++) {
      const th = psi + i * 0.075;
      const ct = Math.cos(th), st = Math.sin(th);
      const tipRx = tx * ct + tz * st, tipRz = -tx * st + tz * ct;
      const uxL = c.u ? c.u[0] : 0, uyL = c.u ? c.u[1] : 0, uzL = c.u ? c.u[2] : 1;
      const ul3 = Math.hypot(uxL, uyL, uzL) || 1;
      const uhx = uxL * ct + uzL * st, uhz = -uxL * st + uzL * ct;
      const uhl = Math.hypot(uhx, uhz);
      let gx, gz;
      if (pinCenter) {
        const R_eff = 0.047;
        const dy = clampN(c.y - pinCenter[1], -0.80 * R_eff, 0.80 * R_eff);
        const rXZ = Math.sqrt(Math.max(1e-6, R_eff * R_eff - dy * dy));
        let outX, outZ;
        if (uhl > 0.12) { outX = -uhx / uhl; outZ = -uhz / uhl; }
        else { const l2 = Math.hypot(px - pinCenter[0], pz - pinCenter[2]) || 1; outX = (px - pinCenter[0]) / l2; outZ = (pz - pinCenter[2]) / l2; }
        gx = pinCenter[0] + outX * rXZ;
        gz = pinCenter[2] + outZ * rXZ;
      } else {
        const ul2 = uhl || 1;
        gx = desX - (uhx / ul2) * 0.012;
        gz = desZ - (uhz / ul2) * 0.012;
      }
      const Ax = gx - tipRx, Az = gz - tipRz;
      const off = Math.hypot(Ax - px, Az - pz);
      let basePen = 0;
      if (baseRect) {
        const [mx, mz] = baseFootMtv(Ax, Az, th, footSpecNS, baseRect, selPad);
        const m = Math.hypot(mx, mz);
        if (m > 1e-6) basePen = 8.0 + m * 70;
      }
      const faceA = Math.atan2(gx - Ax, gz - Az);
      const turn = Math.abs(wrapPi(th - faceA));
      const gyTip = pinCenter ? (pinCenter[1] + clampN(c.y - pinCenter[1], -0.8 * 0.047, 0.8 * 0.047)) : c.y;
      const s = off * 0.40 + basePen + turn * 0.06
        + sightPenFor(Ax, Az, 0.004, gx, gyTip, gz, uhx / ul3, uyL / ul3, uhz / ul3, th, pinCenter, uhx, uhz, bodyMap ? bodyMap.get(c) : null, c.ry)
        + dyErr * (pinCenter ? 4.0 : 10.0) + elevPen * 0.5 + lPenOf(c) * 1.2;
      if (s < cBestS) { cBestS = s; cBestY = th; cBestG = { gx, gz }; }
    }
    const cScore = cBestS;
    if (cScore < bestScore) {
      bestScore = cScore;
      best = c;
      bestYaw = cBestY;
      bestNeed = { alignX: cBestG.gx - (tx * Math.cos(cBestY) + tz * Math.sin(cBestY)) - px, alignZ: cBestG.gz - (-tx * Math.sin(cBestY) + tz * Math.cos(cBestY)) - pz, alignY: 0, alignXZ: 0, hStar: c.ry, gx: cBestG.gx, gz: cBestG.gz };
    }
  }
  return best ? { entry: best, need: bestNeed, yaw: bestYaw } : null;
}
