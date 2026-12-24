(function (root) {
  'use strict';

  const PAPER = ['#dac6a2', '#e1d6bd', '#d0d8c9', '#e8d5c4', '#d1dce0'];
  const INK = '#46534c';
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const hashSeed = value => {
    let h = 2166136261;
    for (const ch of String(value)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a += 0x6D2B79F5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pathPolygon(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function paper(ctx, pts, options = {}) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
    const colors = options.colors || ['#f7f0df', '#e8dcc4', '#d8c9ad'];
    pathPolygon(ctx, pts);
    if (options.shadow !== false) {
      ctx.save();
      ctx.shadowColor = 'rgba(48,55,49,.19)';
      ctx.shadowBlur = options.shadowBlur || 13;
      ctx.shadowOffsetX = options.shadowX || 5;
      ctx.shadowOffsetY = options.shadowY || 9;
      ctx.fillStyle = 'rgba(77,72,60,.25)';
      ctx.fill();
      ctx.restore();
      pathPolygon(ctx, pts);
    }
    const gradient = ctx.createLinearGradient(x, y, x + w * .9, y + h);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(.58, colors[1]);
    gradient.addColorStop(1, colors[2]);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = options.lineWidth || 2;
    ctx.strokeStyle = options.stroke || 'rgba(91,76,55,.28)';
    ctx.stroke();
    if (options.facet) {
      pathPolygon(ctx, [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]]);
      ctx.fillStyle = 'rgba(255,255,255,.24)';
      ctx.fill();
    }
  }

  function crease(ctx, points, weight = 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.lineWidth = 5 * weight;
    ctx.strokeStyle = 'rgba(111,91,62,.16)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(points[0][0] - 1, points[0][1] - 2);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0] - 1, points[i][1] - 2);
    ctx.lineWidth = 1.6 * weight;
    ctx.strokeStyle = 'rgba(255,252,239,.9)';
    ctx.stroke();
    ctx.restore();
  }

  function background(ctx, random) {
    const bg = ctx.createLinearGradient(0, 0, 1000, 1000);
    bg.addColorStop(0, '#f3eedf');
    bg.addColorStop(.52, '#e9e2d1');
    bg.addColorStop(1, '#dcd4c2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1000, 1000);
    const halo = ctx.createRadialGradient(520, 385, 80, 520, 500, 625);
    halo.addColorStop(0, 'rgba(255,255,255,.67)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 1000, 1000);
    ctx.strokeStyle = 'rgba(103,95,77,.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(35, 35, 930, 930, 28);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.62)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(45, 45, 910, 910, 23);
    ctx.stroke();

    // A repeatable, restrained paper tooth. It depends on the work seed only.
    for (let i = 0; i < 430; i++) {
      const x = 70 + random() * 860;
      const y = 70 + random() * 860;
      const length = 2 + random() * 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y + (random() - .5) * 1.4);
      ctx.strokeStyle = `rgba(117,101,76,${.022 + random() * .035})`;
      ctx.lineWidth = .7;
      ctx.stroke();
    }
  }

  function basePerson(ctx, prefixCount) {
    // The anonymous paper figure is assembled in answer order. No atlas crop,
    // personality-specific face, clothing or prop appears before the reveal.
    ctx.save();
    // Q1 torso. Each following answer introduces only its mapped body piece.
    if (prefixCount >= 1) {
      paper(ctx, [[420,286],[465,256],[535,256],[580,286],[608,500],[572,620],[500,646],[428,620],[392,500]], {colors:['#f8efdc','#e7dac2','#ccb99b']});
      crease(ctx, [[500,278],[500,388],[500,510],[500,610]], .65);
    }
    if (prefixCount >= 2)
      paper(ctx, [[425,576],[500,590],[575,576],[584,645],[551,676],[500,659],[448,676],[416,645]], {colors:['#f9f2e3','#e8dcc7','#d0c0a6']});
    if (prefixCount >= 3)
      paper(ctx, [[435,615],[493,612],[490,838],[470,858],[426,846],[414,712]], {colors:['#f8f1e3','#e5dbc7','#cfc1a7']});
    if (prefixCount >= 4)
      paper(ctx, [[507,612],[565,615],[586,712],[574,846],[530,858],[510,838]], {colors:['#f2e8d6','#ddd1bc','#c7b89e']});
    if (prefixCount >= 5)
      paper(ctx, [[410,302],[438,286],[455,424],[424,517],[395,491],[387,392]], {colors:['#f0e5d1','#d9c7aa','#bfae92']});
    if (prefixCount >= 6)
      paper(ctx, [[562,286],[590,302],[613,392],[605,491],[576,517],[545,424]], {colors:['#fff6e6','#eadfc9','#cbb89d']});
    if (prefixCount >= 7)
      paper(ctx, [[442,155],[473,128],[526,132],[558,163],[565,211],[544,252],[500,270],[455,251],[435,209]], {colors:['#fbf3e5','#e7dac5','#cbb89e'], shadowBlur:14});
    if (prefixCount >= 8) {
      paper(ctx, [[470,242],[530,242],[540,303],[500,326],[460,303]], {colors:['#faf2df','#e8dbc4','#c9b79a'], shadowBlur:8});
      crease(ctx, [[500,270],[500,300],[500,326]], .48);
    }
    if (prefixCount >= 9) {
      paper(ctx, [[416,487],[441,492],[439,544],[421,563],[402,551],[401,519]], {colors:['#f7eedc','#e3d5bd','#c9b89b'], shadowBlur:7});
      paper(ctx, [[559,492],[584,487],[599,519],[598,551],[579,563],[561,544]], {colors:['#f4ead6','#dfd0b6','#c6b294'], shadowBlur:7});
    }
    if (prefixCount >= 10) {
      ctx.fillStyle = 'rgba(63,59,49,.14)';
      ctx.beginPath();
      ctx.ellipse(500, 898, 192, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      paper(ctx, [[429,842],[481,842],[484,876],[472,895],[417,894],[409,882]], {colors:['#efe6d4','#ddd1b9','#c9b99c'], shadowBlur:8});
      paper(ctx, [[519,842],[571,842],[591,882],[578,895],[526,894],[516,876]], {colors:['#f2e9d8','#ded2ba','#c8b99f'], shadowBlur:8});
      crease(ctx, [[500,623],[500,713],[500,842]], .55);
    }
    ctx.restore();
  }

  function foldFacet(ctx, art, answer, inherited, index) {
    const d = answer - 3;
    const signed = d * art.polarity * art.amplitude;
    const x = art.x + inherited * 3.2 + signed * 1.7;
    const y = art.y + inherited * 1.4;
    const angle = ((index % 4) - 1.5) * .12 + signed * .052 + inherited * .035;
    const length = 28 + (index % 3) * 8 + Math.abs(signed) * 2.2;
    const width = 13 + (index % 2) * 5 + Math.abs(signed) * 1.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const tint = index % 3;
    const base = [
      ['#fff8e9','#eadfc9','#c7b493'],
      ['#fbf1df','#e6d8c0','#c6b79c'],
      ['#f4ead7','#dfd1b9','#bfae91']
    ][tint];
    paper(ctx, [[-length,-width*.55],[length*.76,-width],[length,width*.55],[-length*.7,width]], {colors:base, shadowBlur:5, shadowX:2, shadowY:3, lineWidth:1});
    crease(ctx, [[-length*.78,0],[0,-signed*1.35],[length*.82,width*.08]], .47);
    // One named facet fold per mapped structural answer; no random shard cloud.
    ctx.beginPath();
    ctx.moveTo(-length*.3,-width*.45);
    ctx.lineTo(length*.15,0);
    ctx.lineTo(-length*.3,width*.46);
    ctx.closePath();
    ctx.fillStyle = 'rgba(122,101,70,.13)';
    ctx.fill();
    ctx.restore();
  }

  function colorFacet(ctx, art, answer, inherited, index) {
    const d = answer - 3;
    const signed = d * art.polarity * art.amplitude;
    const center = art.x + inherited * 3.2;
    const x = center + signed * 2.2;
    const y = art.y + inherited * 1.4;
    const angle = ((index % 3) - 1) * .15 + signed * .035;
    const size = 19 + (index % 4) * 2;
    const color = PAPER[clamp(2 + signed, 0, PAPER.length - 1)];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const lighter = PAPER[clamp(2 + signed, 0, PAPER.length - 1)];
    paper(ctx, [[-size,-size*.47],[size*.82,-size],[size, size*.38],[-size*.62,size*.76]], {
      colors:[lighter,color,'#9c876b'], shadowBlur:4, shadowX:2, shadowY:3, lineWidth:.9
    });
    crease(ctx, [[-size*.7,-size*.25],[0, signed * 1.5],[size*.72,size*.23]], .38);
    ctx.restore();
  }

  function abstractPaperForm(ctx, count, answers, inheritedByQuestion) {
    if (count < 41) return;
    const featureCount = Math.min(10, count - 40);
    const x = 682, y = 514;
    const panels = [
      [[x,y],[x-34,y-6],[x-65,y-27],[x-26,y-19]],
      [[x,y],[x-24,y-22],[x-17,y-58],[x+2,y-28]],
      [[x,y],[x+3,y-30],[x+37,y-56],[x+25,y-17]],
      [[x,y],[x+29,y-18],[x+68,y-16],[x+34,y+1]],
      [[x,y],[x+32,y+4],[x+47,y+38],[x+16,y+19]],
      [[x,y],[x+12,y+25],[x-8,y+58],[x-9,y+25]],
      [[x,y],[x-12,y+24],[x-49,y+40],[x-19,y+10]],
      [[x,y],[x-25,y+7],[x-66,y-4],[x-24,y-8]],
      [[x-1,y-3],[x-21,y-7],[x-9,y+14],[x+4,y+25]],
      [[x+2,y-7],[x+24,y-8],[x+12,y+14],[x-4,y+25]]
    ];
    for (let i = 0; i < featureCount; i++) {
      const q = 41 + i;
      const answer = answers[q - 1];
      if (!answer) break;
      const art = root.M16ArtMap.items[q - 1];
      const signed = (answer - 3) * art.polarity * art.amplitude;
      const bias = inheritedByQuestion[q - 1] || 0;
      const cx = panels[i].reduce((sum, point) => sum + point[0] - x, 0) / panels[i].length;
      const cy = panels[i].reduce((sum, point) => sum + point[1] - y, 0) / panels[i].length;
      const rotation = ((i % 3) - 1) * .08 + signed * .026;
      const scale = 1 + signed * .018;
      const cos = Math.cos(rotation), sin = Math.sin(rotation);
      const pts = panels[i].map(([px,py]) => {
        const dx = (px - cx) * scale, dy = (py - cy) * scale;
        return [art.x + dx * cos - dy * sin + bias * 1.2,
          art.y + dx * sin + dy * cos + bias * .7];
      });
      paper(ctx, pts, {
        colors: i % 2 ? ['#fff8e8','#ebdfc8','#c7b493'] : ['#f8efdc','#e0d2b8','#bba98c'],
        shadowBlur:5, shadowX:3, shadowY:4, lineWidth:1.1
      });
      crease(ctx, [pts[0], pts[2]], .42);
    }
  }

  function draw(canvas, answers, seed, activeQuestion = null) {
    const ctx = canvas.getContext('2d');
    const data = Array.from(answers || []).slice(0, 82);
    while (data.length < 82) data.push(null);
    const answered = data.reduce((n, a) => n + (Number.isInteger(a) ? 1 : 0), 0);
    const limit = data.findIndex(v => !Number.isInteger(v));
    const prefixCount = limit < 0 ? 82 : limit;
    const random = rng(hashSeed(seed));
    ctx.clearRect(0, 0, 1000, 1000);
    background(ctx, random);

    if (prefixCount > 0) {
      const sumBefore = [];
      let total = 0;
      for (let i = 0; i < prefixCount; i++) {
        const value = Number.isInteger(data[i]) ? data[i] : 3;
        total += (value - 3) * (root.M16ArtMap.items[i]?.polarity || 1);
        sumBefore[i] = clamp(total / Math.max(4, Math.sqrt(i + 1)), -2, 2);
      }
      basePerson(ctx, prefixCount);

      for (let i = 0; i < Math.min(prefixCount, 50); i++) {
        const answer = data[i];
        const art = root.M16ArtMap.items[i];
        if (!Number.isInteger(answer)) continue;
        foldFacet(ctx, art, answer, i ? sumBefore[i - 1] : 0, i);
        const signed = (answer - 3) * art.polarity * art.amplitude;
        const x = art.x + (i ? sumBefore[i - 1] : 0) * 3.2 + signed * 1.7;
        const y = art.y + (i ? sumBefore[i - 1] : 0) * 1.4;
        const theta = ((i % 4) - 1.5) * .12 + signed * .052 + (i ? sumBefore[i - 1] : 0) * .035;
        const half = 22 + (i % 3) * 5 + Math.abs(signed) * 1.1;
        crease(ctx, [[x - Math.cos(theta)*half,y - Math.sin(theta)*half],[x,y + signed * .32],[x + Math.cos(theta)*half,y + Math.sin(theta)*half]], .48);
      }
      abstractPaperForm(ctx, prefixCount, data, sumBefore);
      for (let i = 50; i < prefixCount; i++) {
        const answer = data[i];
        if (!Number.isInteger(answer)) continue;
        colorFacet(ctx, root.M16ArtMap.items[i], answer, i ? sumBefore[i - 1] : 0, i);
      }
    }

    if (Number.isInteger(activeQuestion) && activeQuestion >= 0 && activeQuestion < 82 && data[activeQuestion] != null) {
      const art = root.M16ArtMap.items[activeQuestion];
      ctx.beginPath();
      ctx.arc(art.x, art.y, 36, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(69,101,81,.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4,7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return {answered, prefixCount};
  }

  // Animate one answer as a paper fold. The renderer stays deterministic, while
  // the transition gives every answer its own visible fold, crease and shard
  // motion. A new transition can cancel the old one safely.
  function drawTransition(canvas, fromAnswers, toAnswers, seed, activeQuestion = null, options = {}) {
    const width = canvas.width;
    const height = canvas.height;
    const fromCanvas = document.createElement('canvas');
    const toCanvas = document.createElement('canvas');
    fromCanvas.width = toCanvas.width = width;
    fromCanvas.height = toCanvas.height = height;
    draw(fromCanvas, fromAnswers, seed, activeQuestion);
    draw(toCanvas, toAnswers, seed, activeQuestion);

    const duration = Math.max(320, Number(options.duration) || 820);
    const started = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 3);
    const rows = 8;
    const cols = 8;
    let frame = 0;
    let cancelled = false;
    let resolveTransition;
    const promise = new Promise(resolve => { resolveTransition = resolve; });
    const finish = value => {
      if (cancelled && value !== false) return;
      if (frame) cancelAnimationFrame(frame);
      resolveTransition(value);
    };
    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      resolveTransition(false);
    };

    const drawShard = (ctx, x, y, size, angle, alpha, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(89,75,53,.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-size, size * .25);
      ctx.lineTo(size * .72, -size * .64);
      ctx.lineTo(size, size * .5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const tick = now => {
      if (cancelled) return;
      const raw = clamp((now - started) / duration, 0, 1);
      const progress = ease(raw);
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(fromCanvas, 0, 0);

      const cellW = width / cols;
      const cellH = height / rows;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const points = (row + col) % 2 === 0
            ? [[col * cellW, row * cellH], [(col + 1) * cellW, row * cellH], [(col + 1) * cellW, (row + 1) * cellH]]
            : [[col * cellW, row * cellH], [(col + 1) * cellW, (row + 1) * cellH], [col * cellW, (row + 1) * cellH]];
          const cx = (points[0][0] + points[1][0] + points[2][0]) / 3;
          const cy = (points[0][1] + points[1][1] + points[2][1]) / 3;
          const delay = (((row * 17 + col * 29 + row * col * 5) % 43) / 43) * .34;
          const local = clamp((raw - delay) / (1 - delay), 0, 1);
          if (local <= 0) continue;
          const opened = ease(local);
          const flip = (row + col) % 2 ? -1 : 1;
          const lift = (1 - opened) * 22 * flip;
          const scale = .08 + opened * .92;
          const angle = flip * (1 - opened) * .72;
          ctx.save();
          ctx.translate(cx, cy + lift);
          ctx.rotate(angle);
          ctx.scale(scale, scale);
          ctx.translate(-cx, -cy);
          ctx.beginPath();
          ctx.moveTo(points[0][0], points[0][1]);
          ctx.lineTo(points[1][0], points[1][1]);
          ctx.lineTo(points[2][0], points[2][1]);
          ctx.closePath();
          ctx.clip();
          ctx.globalAlpha = opened;
          ctx.shadowColor = `rgba(49,43,33,${.22 * (1 - opened)})`;
          ctx.shadowBlur = 18 * (1 - opened);
          ctx.drawImage(toCanvas, 0, 0);
          ctx.restore();
          if (opened > .24 && opened < .96) {
            ctx.save();
            ctx.globalAlpha = (1 - opened) * .34;
            ctx.strokeStyle = '#fffaf0';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(points[0][0], points[0][1]);
            ctx.lineTo(points[1][0], points[1][1]);
            ctx.lineTo(points[2][0], points[2][1]);
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // A restrained shard ring gives the transition the same paper-in-motion
      // language as the reference stage without introducing random results.
      const shardAlpha = Math.sin(Math.PI * raw) * .8;
      const shardSeed = hashSeed(`${seed}:fold:${String(toAnswers || []).slice(0, 120)}`);
      const shardRandom = rng(shardSeed);
      for (let i = 0; i < 10; i++) {
        const angle = shardRandom() * Math.PI * 2;
        const radius = 260 + shardRandom() * 235;
        drawShard(ctx, 500 + Math.cos(angle) * radius * (1 - raw * .22), 510 + Math.sin(angle) * radius * .72,
          10 + shardRandom() * 18, angle + raw * 2.4, shardAlpha * (.3 + shardRandom() * .5),
          i % 3 === 0 ? '#c99862' : i % 3 === 1 ? '#d8e0db' : '#ece6d6');
      }

      if (raw < 1) frame = requestAnimationFrame(tick);
      else {
        draw(canvas, toAnswers, seed, activeQuestion);
        finish(true);
      }
    };
    frame = requestAnimationFrame(tick);
    return {promise, cancel};
  }

  const api = {draw, drawTransition, PAPER, hashSeed};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.M16PaperEngine = api;
})(globalThis);
