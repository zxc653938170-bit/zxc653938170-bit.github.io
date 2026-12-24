import { T, group, pi, getSoftDustTexture } from './geometry.mjs';

/**
 * Pooled faceted marble chips & soft radial stone-dust puffs (Sprite-based, zero hard icosahedron edges!).
 * Supports BOTH forward bursting on chisel impact AND reverse rewind into the stone notch on Undo!
 */
export function makeStoneParticles(parent) {
  const grp = group(parent, 'stone-particles');
  const chipGeo = new T.DodecahedronGeometry(0.024, 0);
  const dustTex = getSoftDustTexture();

  const chipCount = 60;
  const puffCount = 26;
  const chips = [];
  const puffs = [];

  for (let i = 0; i < chipCount; i++) {
    const mat = new T.MeshStandardMaterial({
      color: i % 5 === 0 ? '#e6dfd4' : '#f4f2ec',
      roughness: 0.88,
      metalness: 0,
      flatShading: true,
    });
    const m = new T.Mesh(chipGeo, mat);
    m.castShadow = true;
    m.visible = false;
    grp.add(m);
    chips.push({
      m,
      origin: new T.Vector3(),
      vel: new T.Vector3(),
      spin: new T.Vector3(),
      size: 0.60 + (i % 5) * 0.22,
      active: false,
      age: 0,
      life: 0.85,
    });
  }

  for (let i = 0; i < puffCount; i++) {
    const mat = new T.SpriteMaterial({
      map: dustTex,
      color: '#f7f3eb',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      rotation: (i * 1.37) % (pi * 2),
    });
    const m = new T.Sprite(mat);
    m.visible = false;
    grp.add(m);
    puffs.push({
      m,
      origin: new T.Vector3(),
      vel: new T.Vector3(),
      rotSpeed: (i % 2 ? 1 : -1) * (0.28 + (i % 4) * 0.14),
      baseScale: 0.18 + (i % 3) * 0.04,
      active: false,
      age: 0,
      life: 0.78,
    });
  }

  let mode = 'idle'; // 'forward' | 'rewind' | 'idle'
  let lastBurst = { origin: new T.Vector3(0, 2, 0.5), count: 14, power: 0.7 };
  let rewindAge = 0;
  const rewindDur = 0.65;

  function burst(originVec, count = 12, power = 0.75, goldTint = false, dustOnly = false) {
    mode = 'forward';
    lastBurst = { origin: originVec.clone(), count, power };
    const n = dustOnly ? 0 : Math.min(chipCount, count);
    const outDir = new T.Vector3(originVec.x * 0.45, 0.25, Math.max(0.4, originVec.z)).normalize();
    for (let i = 0; i < chipCount; i++) {
      const ch = chips[i];
      if (i >= n) { ch.active = false; ch.m.visible = false; continue; }
      const ang = (i / n) * pi * 2 + Math.random() * 0.55;
      const spd = (1.05 + Math.random() * 2.0) * (0.65 + power * 0.55);
      ch.origin.copy(originVec);
      ch.vel.set(
        outDir.x * 0.85 + Math.cos(ang) * spd * 0.62,
        0.95 + Math.random() * 1.8 * (0.6 + power * 0.45),
        outDir.z * 0.85 + Math.sin(ang) * spd * 0.62
      );
      ch.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      ch.size = (0.52 + Math.random() * 0.72) * (0.72 + power * 0.42);
      ch.age = 0;
      ch.life = 0.75 + Math.random() * 0.35;
      ch.active = true;
      ch.m.visible = true;
      ch.m.material.color.set(goldTint && i % 3 === 0 ? '#e5be73' : i % 4 === 0 ? '#e2dcd2' : '#f6f4ef');
    }

    const pn = Math.min(puffCount, Math.max(5, Math.round(count * 0.65)));
    for (let i = 0; i < puffCount; i++) {
      const pf = puffs[i];
      if (i >= pn) { pf.active = false; pf.m.visible = false; continue; }
      const ang = (i / pn) * pi * 2 + Math.random() * 0.4;
      pf.origin.copy(originVec);
      pf.vel.set(Math.cos(ang) * 0.42, 0.38 + Math.random() * 0.62, Math.sin(ang) * 0.42 + 0.25);
      pf.baseScale = 0.17 + Math.random() * 0.08;
      pf.age = 0;
      pf.life = 0.68 + Math.random() * 0.28;
      pf.active = true;
      pf.m.visible = true;
      pf.m.material.rotation = Math.random() * pi * 2;
      pf.m.material.color.set(goldTint && i % 2 === 0 ? '#f0d8a3' : i % 3 === 0 ? '#eee7da' : '#f8f5ee');
    }
  }

  function rewind(originVec) {
    mode = 'rewind';
    rewindAge = 0;
    const target = originVec ? originVec.clone() : lastBurst.origin.clone();
    const n = Math.min(chipCount, 18);
    for (let i = 0; i < chipCount; i++) {
      const ch = chips[i];
      if (i >= n) { ch.active = false; ch.m.visible = false; continue; }
      const ang = (i / n) * pi * 2 + 0.3;
      const dist = 0.85 + (i % 4) * 0.28;
      ch.origin.copy(target);
      ch.vel.set(Math.cos(ang) * dist, -0.45 + (i % 5) * 0.28, Math.sin(ang) * dist + 0.3);
      ch.spin.set(6, -8, 5);
      ch.size = 0.58 + (i % 4) * 0.16;
      ch.active = true;
      ch.m.visible = true;
      ch.m.material.color.set('#f2eee7');
    }
    for (const pf of puffs) { pf.active = false; pf.m.visible = false; }
  }

  function clearAll() {
    mode = 'idle';
    for (const ch of chips) { ch.active = false; ch.m.visible = false; }
    for (const pf of puffs) { pf.active = false; pf.m.visible = false; }
  }

  function update(dt) {
    if (mode === 'rewind') {
      rewindAge += dt;
      const t = Math.min(1, rewindAge / rewindDur);
      const pull = 1 - t * t; // flies quickly back into the exact stone notch!
      for (const ch of chips) {
        if (!ch.active) continue;
        ch.m.position.set(
          ch.origin.x + ch.vel.x * pull,
          Math.max(0.015, ch.origin.y + ch.vel.y * pull + Math.sin(t * pi) * 0.25),
          ch.origin.z + ch.vel.z * pull
        );
        ch.m.rotation.set(ch.spin.x * pull, ch.spin.y * pull, ch.spin.z * pull);
        ch.m.scale.setScalar(ch.size * (0.2 + 0.8 * Math.sin(t * pi * 0.85)));
      }
      if (t >= 1) {
        mode = 'idle';
        for (const ch of chips) { ch.active = false; ch.m.visible = false; }
      }
      return;
    }

    let any = false;
    for (const ch of chips) {
      if (!ch.active) continue;
      ch.age += dt;
      const t = ch.age / ch.life;
      if (t >= 1) { ch.active = false; ch.m.visible = false; continue; }
      any = true;
      const x = ch.origin.x + ch.vel.x * ch.age;
      let y = ch.origin.y + ch.vel.y * ch.age - 3.6 * ch.age * ch.age;
      const z = ch.origin.z + ch.vel.z * ch.age;
      if (y < 0.015) y = 0.015 + Math.abs(y - 0.015) * 0.22;
      ch.m.position.set(x, y, z);
      ch.m.rotation.set(ch.spin.x * ch.age, ch.spin.y * ch.age, ch.spin.z * ch.age);
      ch.m.scale.setScalar(ch.size * (1 - t * 0.55));
    }
    for (const pf of puffs) {
      if (!pf.active) continue;
      pf.age += dt;
      const t = pf.age / pf.life;
      if (t >= 1) { pf.active = false; pf.m.visible = false; continue; }
      any = true;
      pf.m.position.set(
        pf.origin.x + pf.vel.x * pf.age,
        pf.origin.y + pf.vel.y * pf.age,
        pf.origin.z + pf.vel.z * pf.age
      );
      const sz = Math.min(0.42, pf.baseScale + t * 0.26);
      pf.m.scale.set(sz, sz, 1);
      pf.m.material.rotation += pf.rotSpeed * dt;
      pf.m.material.opacity = (1 - t) * (1 - t * 0.45) * 0.48;
    }
    if (!any && mode === 'forward') mode = 'idle';
  }

  return { grp, burst, rewind, clearAll, update };
}
