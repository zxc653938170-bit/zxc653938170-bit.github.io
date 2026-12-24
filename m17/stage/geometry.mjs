import * as T from '../../m16/vendor/three.module.min.js';
export { T };
export const pi = Math.PI;
export const V = (...a) => new T.Vector3(...a);

export function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

export function disposeTree(g) {
  const owned = new Set();
  g?.traverse(o => {
    if (o.geometry) owned.add(o.geometry);
    for (const m of [o.material].flat().filter(Boolean)) {
      if (m.userData?.shared) continue;
      owned.add(m);
      for (const val of Object.values(m)) {
        if (val?.isTexture && !val.userData?.shared) owned.add(val);
      }
    }
  });
  for (const x of owned) {
    if (x.isTexture) x.image?.close?.();
    x.dispose();
  }
  g?.removeFromParent();
}

let cachedMarble = null;
/** Generates seamless procedural Carrara marble veining albedo + chisel bump textures. */
export function getMarbleTextures() {
  if (cachedMarble) return cachedMarble;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f2ee';
  ctx.fillRect(0, 0, size, size);

  const clouds = [
    [90, 120, 180, 'rgba(205,210,216,0.22)'],
    [340, 220, 210, 'rgba(218,214,205,0.24)'],
    [220, 410, 190, 'rgba(196,202,210,0.18)'],
    [450, 90, 140, 'rgba(212,208,200,0.20)'],
  ];
  for (const [x, y, r, col] of clouds) {
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(243,242,238,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  let s = 4219;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let v = 0; v < 14; v++) {
    ctx.beginPath();
    let x = rnd() * size;
    let y = -20;
    ctx.moveTo(x, y);
    const width = 0.8 + rnd() * 2.8;
    const alpha = 0.08 + rnd() * 0.16;
    while (y < size + 40) {
      x += (rnd() - 0.38) * 34;
      y += 22 + rnd() * 26;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = v % 3 === 0 ? `rgba(130,136,144,${alpha})` : `rgba(164,168,174,${alpha * 0.85})`;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  const b = document.createElement('canvas');
  b.width = b.height = 256;
  const bctx = b.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const w = 6 + rnd() * 18;
    const h = 1.5 + rnd() * 3.5;
    const shade = 104 + Math.floor(rnd() * 48);
    bctx.save();
    bctx.translate(x, y);
    bctx.rotate((rnd() - 0.5) * 0.65);
    bctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bctx.fillRect(-w / 2, -h / 2, w, h);
    bctx.restore();
  }

  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.userData.shared = true;

  const bumpMap = new T.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.userData.shared = true;

  cachedMarble = { map, bumpMap };
  return cachedMarble;
}

let cachedDust = null;
/** Soft radial Carrara stone-powder cloud texture (zero hard circular edge). */
export function getSoftDustTexture() {
  if (cachedDust) return cachedDust;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, size * 0.04, cx, cx, size * 0.48);
  g.addColorStop(0.0, 'rgba(248,245,238,0.68)');
  g.addColorStop(0.45, 'rgba(244,240,232,0.34)');
  g.addColorStop(0.75, 'rgba(238,233,224,0.10)');
  g.addColorStop(1.0, 'rgba(238,233,224,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  let s = 8191;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.4;
    const d = size * (0.14 + rnd() * 0.16);
    const px = cx + Math.cos(a) * d;
    const py = cx + Math.sin(a) * d;
    const pr = size * (0.12 + rnd() * 0.08);
    const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, 'rgba(250,247,240,0.22)');
    pg.addColorStop(1, 'rgba(250,247,240,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.userData.shared = true;
  cachedDust = tex;
  return tex;
}

let cachedClaw = null;
/** Cross-hatched gradine (claw-chisel) stone bump texture for whole-body rough & intermediate carving. */
export function getClawBumpTexture() {
  if (cachedClaw) return cachedClaw;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let s = 1337;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(pass ? -0.58 : 0.58);
    for (let y = -220; y < 220; y += 6) {
      for (let x = -220; x < 220; x += 26) {
        const shade = 78 + Math.floor(rnd() * 98);
        ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.65)`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 17 + rnd() * 8, y + (rnd() - 0.5) * 1.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.userData.shared = true;
  cachedClaw = tex;
  return tex;
}

function drawVerticalGuideBase(ctx, w, h) {
  const base = getMarbleTextures().map.image;
  ctx.drawImage(base, 0, 0, w, h);

  // Subtle vertical plumb centerline (中轴垂线) — true 1:2 aspect ratio (zero stretching!)
  ctx.strokeStyle = 'rgba(138,88,52,0.72)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 28);
  ctx.lineTo(w * 0.5, h - 28);
  ctx.stroke();

  // Sanguine charcoal silhouette outer frame (true proportional circle/oval head!)
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(148,96,56,0.52)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.19, w * 0.18, w * 0.21, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(w * 0.24, h * 0.30, w * 0.52, h * 0.60);

  // Outer vertical framing rails
  ctx.strokeStyle = 'rgba(92,82,72,0.42)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.moveTo(w * 0.13, 34); ctx.lineTo(w * 0.13, h - 34);
  ctx.moveTo(w * 0.87, 34); ctx.lineTo(w * 0.87, h - 34);
  ctx.stroke();
  ctx.setLineDash([]);
}

let cachedGuideVert = null;
/** Q1 quarry face guide: 512x1024 true 1:2 aspect vertical plumb centerline + silhouette frame. */
export function getQuarryGuideVertTexture() {
  if (cachedGuideVert) return cachedGuideVert;
  const w = 512, h = 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawVerticalGuideBase(ctx, w, h);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.userData.shared = true;
  cachedGuideVert = tex;
  return tex;
}

let cachedGuideFull = null;
/** Q2+ quarry face guide: 512x1024 true 1:2 aspect vertical plumb + horizontal canon lines. */
export function getQuarryGuideFullTexture() {
  if (cachedGuideFull) return cachedGuideFull;
  const w = 512, h = 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawVerticalGuideBase(ctx, w, h);

  // Horizontal proportion canon ticks (头顶 / 下颌 / 肩线 / 腰线 / 膝线 / 基座线)
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(116,74,46,0.62)';
  ctx.lineWidth = 2.6;
  const canons = [
    [0.08, '头顶'],
    [0.295, '下颌'],
    [0.405, '肩线'],
    [0.56, '腰线'],
    [0.76, '膝线'],
    [0.91, '基座'],
  ];
  ctx.font = '700 22px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillStyle = 'rgba(104,64,38,0.78)';
  ctx.textBaseline = 'bottom';
  for (const [frac, label] of canons) {
    const y = h * frac;
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(w - 34, y);
    ctx.stroke();
    ctx.fillText(label, 38, y - 5);
  }
  ctx.setLineDash([]);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.userData.shared = true;
  cachedGuideFull = tex;
  return tex;
}

/** Alias kept for compatibility. */
export function getQuarryGuideTexture() {
  return getQuarryGuideFullTexture();
}
