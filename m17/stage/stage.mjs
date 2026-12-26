import { T, group, disposeTree, pi, getSoftDustTexture } from './geometry.mjs';
import { makeSculpture } from './sculpture.mjs?v=20261226-m17v17';
import { makeSculptor } from './sculptor.mjs?v=20261226-m17v17';
import { makeStoneParticles } from './particles.mjs';
import { loadModel } from './model.mjs?v=20261226-m17v17';
import { plan, imprint, ease, clamp, strikePower } from './sculpt-plan.mjs';
import { computeSculptStyle } from './sculpt-style.mjs';

function detectMobileDevice() {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth <= 760 || /Mobi|Android|iPhone|iPad|iPod|MicroMessenger/i.test(ua);
}

function setupStudio(scene, { isMobile = false } = {}) {
  // Florentine Pietra Serena museum spotlight rig (makes pure white Carrara marble GLOW!)
  const hemi = new T.HemisphereLight(0xf6f8fb, 0x3b3833, 0.88);
  scene.add(hemi);

  const key = new T.DirectionalLight(0xfff4e0, 1.92);
  key.position.set(3.8, 7.6, 4.6);
  key.castShadow = true;
  const shadowRes = isMobile ? 512 : 1024;
  key.shadow.mapSize.set(shadowRes, shadowRes);
  Object.assign(key.shadow.camera, { near: 0.5, far: 22, left: -4.6, right: 4.6, top: 5.5, bottom: -3.5 });
  key.shadow.bias = -0.00035;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3.5;
  key.target.position.set(-0.1, 1.5, 0);
  scene.add(key, key.target);

  const rim = new T.DirectionalLight(0xd9e6ff, 1.85);
  rim.position.set(-3.4, 4.8, -5.2);
  scene.add(rim);

  const fill = new T.DirectionalLight(0xeef2f7, 0.72);
  fill.position.set(-4.0, 1.6, 3.6);
  scene.add(fill);

  // Subtle architectural stone floor shadow catcher + dark honed basalt museum plinth turntable
  const floor = new T.Mesh(new T.PlaneGeometry(42, 42), new T.ShadowMaterial({ color: 0x0b0d0f, opacity: 0.48 }));
  floor.rotation.x = -pi / 2;
  floor.receiveShadow = true;
  floor.position.y = -0.09;
  scene.add(floor);

  const mat = new T.Mesh(
    new T.CylinderGeometry(2.34, 2.44, 0.088, 64),
    new T.MeshStandardMaterial({ color: '#262b2e', roughness: 0.76, metalness: 0.14 })
  );
  mat.position.y = -0.044;
  mat.receiveShadow = true;
  mat.castShadow = true;
  scene.add(mat);

  // Fine inlaid bronze compass rings on turntable disc (museum caliper detail!)
  for (const [r, w, y, c] of [
    [2.24, 0.011, 0.001, '#8c6943'],
    [1.96, 0.005, 0.001, '#585d60'],
    [1.46, 0.005, 0.001, '#484d50'],
    [2.52, 0.006, -0.086, '#505659'],
  ]) {
    const ring = new T.Mesh(new T.RingGeometry(r, r + w, 96), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }));
    ring.rotation.x = -pi / 2;
    ring.position.y = y;
    scene.add(ring);
  }

  return { hemi, key, rim, fill };
}

function buildStudioEnv(renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  envScene.background = new T.Color('#1f2428');
  const box = (w, h, color, pos, rot) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color, side: T.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    if (rot) m.rotation.z = rot;
    envScene.add(m);
  };
  // Museum gallery softbox panels for crisp Carrara porcelain clearcoat reflections
  box(9, 6, '#fff6e8', [5, 7, 6]);
  box(8, 5, '#dbe9ff', [-6, 4.5, -5]);
  box(6, 7, '#f2ede4', [-7, 2.5, 4]);
  box(10, 4, '#fff1d9', [0, 9, 0]);
  const floorBounce = new T.Mesh(
    new T.PlaneGeometry(20, 20),
    new T.MeshBasicMaterial({ color: '#3b352d', side: T.DoubleSide })
  );
  floorBounce.rotation.x = -pi / 2;
  floorBounce.position.y = -4;
  envScene.add(floorBounce);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function makeDustMotes(scene) {
  const count = 30;
  const pos = new Float32Array(count * 3);
  const seedData = [];
  for (let i = 0; i < count; i++) {
    const x = Math.sin(i * 12.9898) * 2.8;
    const y = 0.55 + ((i * 0.6180339) % 1) * 3.6;
    const z = Math.cos(i * 7.31) * 2.1;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    seedData.push([x, y, z, 0.35 + (i % 5) * 0.14, i * 0.9]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const mat = new T.PointsMaterial({ color: '#f9f6ef', map: getSoftDustTexture(), size: 0.095, transparent: true, opacity: 0.36, depthWrite: false });
  const pts = new T.Points(geo, mat);
  scene.add(pts);
  let t = 0;
  return {
    update(dt, progress) {
      t += dt;
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const [bx, by, bz, spd, ph] = seedData[i];
        arr[i * 3] = bx + Math.sin(t * spd + ph) * 0.18;
        arr[i * 3 + 1] = 0.4 + ((by + t * 0.06 * spd) % 3.8);
        arr[i * 3 + 2] = bz + Math.cos(t * spd * 0.8 + ph) * 0.14;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.28 + 0.22 * clamp(progress);
    },
  };
}

export class SculptStage {
  constructor(canvas, seed, onBubblePos) {
    this.canvas = canvas;
    this.seed = seed;
    this.onBubblePos = onBubblePos || (() => {});
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, 0.1, 60);

    this.isMobile = detectMobileDevice();
    const powerPref = this.isMobile ? 'default' : 'high-performance';
    const gl = canvas.getContext('webgl2', { antialias: !this.isMobile, alpha: true, powerPreference: powerPref });
    this.renderer = new T.WebGLRenderer({
      canvas,
      context: gl || undefined,
      alpha: true,
      antialias: !this.isMobile,
      powerPreference: powerPref,
    });
    this.isWebGL2 = !!this.renderer.capabilities.isWebGL2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isWebGL2 ? T.PCFSoftShadowMap : T.PCFShadowMap;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.localClippingEnabled = this.isWebGL2;
    this.renderer.setClearColor(0, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.isMobile ? 1.35 : 1.8));

    this.lights = setupStudio(this.scene, { isMobile: this.isMobile });
    if (this.isWebGL2) {
      try {
        this.scene.environment = buildStudioEnv(this.renderer);
        this.scene.environmentIntensity = this.isMobile ? 0.55 : 0.65;
      } catch (e) {
        console.warn('PMREM env fallback:', e?.message);
      }
    }

    // Handle mobile WebGL context loss (e.g. iOS Safari memory pressure / background tab)
    this._onContextLost = (e) => {
      e.preventDefault();
      this.running = false;
      cancelAnimationFrame(this.raf);
      this._setStageNotice('设备显存紧张，正在尝试恢复 3D 画面…');
    };
    this._onContextRestored = () => {
      this._setStageNotice('');
      if (!this.running) {
        this.running = true;
        this.lastTime = performance.now();
        this.resize();
        this.loop(performance.now());
      }
    };
    canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    this.dustMotes = makeDustMotes(this.scene);
    this.quarryKeyCol = new T.Color('#f6f8fc');
    this.galleryKeyCol = new T.Color('#fff0d6');
    this.turntable = group(this.scene, 'turntable');
    this.sculpture = makeSculpture(this.turntable);
    this.heroGroup = group(this.turntable, 'hero', 0, 0.300, 0);
    this.particles = makeStoneParticles(this.turntable);
    // Ambient continuous light-tap dust puffs straight from the active tool tip!
    this.sculptor = makeSculptor(this.turntable, (tipWorld, power = 0.25) => {
      if (this.n >= 82 || this.avatar || this.reduce.matches) return;
      if (this.action?.action?.startsWith('mark_')) return;
      const localTip = this.turntable.worldToLocal(tipWorld.clone());
      const tech = this.action?.technique;
      const soft = tech === 'flat' || tech === 'rasp' || tech === 'polish' || tech === 'mark';
      this.particles.burst(localTip, power > 0.5 ? 10 : 4, Math.max(0.32, power * 0.65), tech === 'polish', soft);
    }, pinId => this.sculpture.getPinLocal(pinId), (angle, y, yLo, yHi) => this.sculpture.measureSurfaceStandOff(angle, y, yLo, yHi));

    // Detect legacy WebGL1 GPUs where 41-bone skinning may exceed vertex uniform limits
    const glCtx = this.renderer.getContext();
    const maxVertUniforms = glCtx ? glCtx.getParameter(glCtx.MAX_VERTEX_UNIFORM_VECTORS) : 256;
    const hasFloatTex = this.isWebGL2 || !!this.renderer.extensions.get('OES_texture_float');
    this.preferLowBoneRig = !hasFloatTex && maxVertUniforms < 180;

    // Load Michelangelo FIRST on mobile (visible at Q0!), then progressive statue in background.
    this._assetLoadOpts = {
      isMobile: this.isMobile,
      isWebGL2: this.isWebGL2,
      preferLowBoneRig: this.preferLowBoneRig,
    };
    this._statueLoadedOk = false;
    this._sculptorLoadedOk = false;
    this.assetsReady = this._loadAllAssets();

    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    this.n = 0;
    this.targetN = 0;
    this.marks = [0];
    this.style = computeSculptStyle([]);
    this.yaw = 0;
    this.autoInspectYaw = 0;
    this.userDragging = false;
    this.autoSpin = 0;
    this.pulse = 0;
    this.opening = 0;
    this.avatar = null;
    this.action = null;
    this.anim = null; // { start, ms, fromN, toN, beforeMarks, afterMarks, onDone, revealPrev }
    this.serial = 0;
    this.frames = 0;
    this.lastTime = performance.now();
    this.running = true;

    this.observe = new ResizeObserver(() => this.resize());
    this.observe.observe(canvas);
    this.bindPointer();
    this.resize();
    this.loop(performance.now());
  }

  bindPointer() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, yaw: this.yaw };
      this.userDragging = true;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      this.yaw = drag.yaw + (e.clientX - drag.x) * 2 * pi / Math.max(240, c.clientWidth * 0.85);
    });
    for (const t of ['lostpointercapture', 'pointerup', 'pointercancel']) c.addEventListener(t, () => { drag = null; this.userDragging = false; });
    c.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return;
      e.preventDefault();
      this.yaw = e.key === 'Home' ? 0 : this.yaw + (e.key === 'ArrowLeft' ? -1 : 1) * pi / 12;
    });
    c.addEventListener('dblclick', () => { this.yaw = 0; });
  }

  async _loadAllAssets() {
    const loadOpts = this._assetLoadOpts;
    const slowTimer = setTimeout(() => {
      if (!this._sculptorLoadedOk) {
        this._setStageNotice('3D 工匠加载中，弱网环境下请稍候…');
      }
    }, 1200);

    try {
      if (this.isMobile) {
        // Mobile first paint priority: Michelangelo (1.55MB, visible immediately at Q0!) BEFORE statue (3.07MB, hidden inside stone block at Q0-Q13!)
        if (!this._sculptorLoadedOk) {
          this._sculptorLoadedOk = await this.sculptor.tryLoadCustomGLB(undefined, loadOpts);
          if (this._sculptorLoadedOk) {
            clearTimeout(slowTimer);
            this._setStageNotice('');
          }
          this.renderFrame(0);
        }
        if (!this._statueLoadedOk) {
          this._statueLoadedOk = await this.sculpture.loadAssets(loadOpts);
          this.renderFrame(0);
        }
      } else {
        const [statueOk, sculptorOk] = await Promise.all([
          this._statueLoadedOk ? Promise.resolve(true) : this.sculpture.loadAssets(loadOpts),
          this._sculptorLoadedOk ? Promise.resolve(true) : this.sculptor.tryLoadCustomGLB(undefined, loadOpts),
        ]);
        this._statueLoadedOk = statueOk;
        this._sculptorLoadedOk = sculptorOk;
      }
    } finally {
      clearTimeout(slowTimer);
    }

    if (!this._sculptorLoadedOk) {
      this._setStageNotice('工匠模型加载受限（已切换简化外观）', { retryable: true });
    } else if (!this._statueLoadedOk) {
      this._setStageNotice('石雕细模加载受限', { retryable: true });
    } else {
      this._setStageNotice('');
    }
    this.renderFrame(0);
    return this._statueLoadedOk && this._sculptorLoadedOk;
  }

  _setStageNotice(msg, { retryable = false } = {}) {
    const el = typeof document !== 'undefined' ? document.getElementById('warning') : null;
    if (!el) return;
    if (!msg) {
      if (el.dataset.stageNotice === '1') {
        el.hidden = true;
        el.innerHTML = '';
        delete el.dataset.stageNotice;
      }
      return;
    }
    el.dataset.stageNotice = '1';
    el.textContent = '';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (retryable) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'retry-btn';
      btn.textContent = '点击重试';
      btn.onclick = () => {
        btn.disabled = true;
        this._setStageNotice('正在重试加载 3D 模型…');
        this.assetsReady = this._loadAllAssets();
      };
      el.appendChild(btn);
    }
    el.hidden = false;
  }

  resize() {
    const w = Math.max(this.canvas.clientWidth, 1);
    const h = Math.max(this.canvas.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderFrame(0);
  }

  removeModel() {
    if (this.avatar) disposeTree(this.avatar);
    this.avatar = null;
    this.opening = 0;
    this.heroGroup.visible = false;
  }

  sculpt(values, { instant = false, step, value = 3, isUndo = false, done } = {}) {
    this.serial++;
    this.controller?.abort();
    this.controller = null;
    this.removeModel();

    const n = values.length;
    const fromN = this.n;
    const beforeMarks = this.marks;
    const afterMarks = imprint(values, this.seed);
    this.style = computeSculptStyle(values);
    const actIndex = instant
      ? (n === 0 ? 0 : Math.max(0, Math.min(81, Math.round(n) - 1)))
      : Math.max(0, Math.min(81, (step || Math.max(n, Math.ceil(fromN))) - 1));
    const act = plan[actIndex] || plan[0];
    const prevAction = this.action;
    this.action = act;
    this.targetN = n;

    // Update studio spotlight intensity from IPIP Extraversion
    this.lights.key.intensity = 1.88 * this.style.spotlight;

    const sp = strikePower(value);

    if (n === 82) {
      this.sculptor.setWaitReveal(true);
    } else {
      this.sculptor.setWaitReveal(false);
    }

    if (instant) {
      this.anim = null;
      this.n = n;
      this.marks = afterMarks;
      this.pulse = 0;
      this.particles.clearAll();
      this.sculptor.setSculptProgress(n, act.radiusOffset || 0);
      this.sculptor.snapToStep(act, n);
      this.renderFrame(0);
      done?.();
      return;
    }

    if (isUndo) {
      const rewoundAct = n > 0 ? plan[Math.min(81, Math.round(n) - 1)] : plan[0];
      this.action = rewoundAct;
      this.sculptor.setSculptProgress(n, rewoundAct.radiusOffset || 0);
      this.sculptor.triggerUndoGrumpy(rewoundAct);
      const rewindPt = Array.isArray(prevAction?.impact)
        ? new T.Vector3(prevAction.impact[0], prevAction.impact[1], prevAction.impact[2])
        : this.turntable.worldToLocal(this.sculptor.getChiselTipWorld());
      this.particles.rewind(rewindPt);
      this.anim = {
        type: 'sculpt',
        start: performance.now(),
        ms: this.reduce.matches ? 10 : Math.abs(n - fromN) > 1.2 ? 620 : 460,
        fromN,
        toN: n,
        beforeMarks,
        afterMarks,
        onDone: done,
      };
    } else {
      // Clear lingering chips from prior step, then wait for impact before breaking the stone!
      this.particles.clearAll();
      this.sculptor.setSculptProgress(n, act.radiusOffset || 0);
      const startBreak = (tipWorld) => {
        const localTip = this.turntable.worldToLocal(tipWorld.clone());
        const isMarkAct = !!act.action?.startsWith('mark_');
        const soft = act.technique === 'flat' || act.technique === 'rasp' || act.technique === 'polish' || act.technique === 'mark' || isMarkAct;
        if (isMarkAct && Array.isArray(act.impact)) {
          this.particles.burst(new T.Vector3(act.impact[0], act.impact[1], act.impact[2]), 6, 0.28, false, true);
        } else if (!isMarkAct) {
          this.particles.burst(localTip, soft ? Math.min(8, sp.chips) : sp.chips, sp.power, act.technique === 'polish', soft);
        }
        const isBlockStage = act.technique === 'pitch' || act.technique === 'point';
        this.anim = {
          type: 'sculpt',
          start: performance.now(),
          ms: this.reduce.matches ? 10 : Math.abs(n - fromN) > 1.2 ? 520 : (isBlockStage ? 300 : 400),
          fromN,
          toN: n,
          beforeMarks,
          afterMarks,
          onDone: done,
        };
      };
      this.sculptor.triggerCarve(act, sp.power, sp.taps, startBreak, this.reduce.matches);
    }
  }

  async reveal(type, accentColor, onReady) {
    this.serial++;
    const epoch = this.serial;
    this.controller?.abort();
    this.controller = new AbortController();
    const signal = this.controller.signal;
    const previous = this.avatar;

    let avatar;
    try {
      avatar = await loadModel(type, signal, accentColor, { isMobile: this.isMobile, isWebGL2: this.isWebGL2 });
    } catch (e) {
      if (signal.aborted) return;
      throw e;
    }
    if (epoch !== this.serial) { disposeTree(avatar); return; }
    if (previous) disposeTree(previous);

    this.heroGroup.add(avatar);
    this.heroGroup.visible = true;
    this.avatar = avatar;
    this.yaw = 0;
    this.n = 82;
    this.sculptor.triggerCelebrate();
    if (!this.reduce.matches) {
      this.particles.burst(new T.Vector3(0, 0.55, -0.35), 40, 1.0, true);
    }

    this.anim = {
      type: 'reveal',
      start: performance.now(),
      ms: this.reduce.matches ? 10 : previous ? 680 : 1450,
      fromOpening: previous ? 0.34 : 0,
      onDone: () => onReady(avatar.userData),
    };
  }

  renderFrame(dt) {
    const now = performance.now();
    // Advance active transitions
    if (this.anim) {
      const t = this.anim.ms <= 10 ? 1 : clamp((now - this.anim.start) / this.anim.ms);
      const k = ease(t);
      if (this.anim.type === 'sculpt') {
        this.n = this.anim.fromN + (this.anim.toN - this.anim.fromN) * k;
        this.pulse = t >= 1 ? 0 : Math.sin(pi * t);
        const len = Math.max(this.anim.beforeMarks.length, this.anim.afterMarks.length);
        this.marks = t >= 1
          ? this.anim.afterMarks
          : Array.from({ length: len }, (_, i) => {
              const a = this.anim.beforeMarks[i] ?? this.anim.afterMarks[i] ?? 0;
              const b = this.anim.afterMarks[i] ?? a;
              return a + (b - a) * k;
            });
      } else if (this.anim.type === 'reveal') {
        this.opening = this.anim.fromOpening + (1 - this.anim.fromOpening) * k;
      }
      if (t >= 1) {
        const cb = this.anim.onDone;
        this.anim = null;
        cb?.();
      }
    }

    // Auto-inspect turntable yaw for rear-side sculpting steps so the carved face stays clearly visible!
    const waitingAt82 = this.n >= 81.9 && !this.avatar && !this.reduce.matches;
    let targetInspect = 0;
    if (!waitingAt82 && !this.avatar && this.action && !this.userDragging) {
      const oa = this.action.orbitAngle || 0;
      if (Math.abs(oa) > 1.45) {
        // Rotate turntable so the rear work area swings toward front-3/4 camera
        targetInspect = -Math.sign(oa) * Math.min(2.15, Math.abs(oa) - 0.58);
      }
    }
    this.autoInspectYaw += (targetInspect - this.autoInspectYaw) * Math.min(1, dt * 3.8);

    if (waitingAt82) {
      this.autoSpin += dt * 0.42;
    } else if (this.avatar) {
      this.autoSpin *= Math.max(0, 1 - dt * 5);
    } else {
      this.autoSpin *= Math.max(0, 1 - dt * 6);
    }

    this.turntable.rotation.y = this.yaw + this.autoInspectYaw + this.autoSpin;

    // Progressive gallery lighting mood (cool quarry morning -> warm museum showcase!)
    const moodP = clamp(this.n / 82);
    this.lights.key.color.copy(this.quarryKeyCol).lerp(this.galleryKeyCol, moodP);
    this.lights.rim.intensity = 1.32 + moodP * 0.36 + (waitingAt82 ? 0.14 : 0);

    // Camera framing: frames BOTH monolith/statue & Michelangelo while clearing mobile top header & bottom HUD
    const aspect = Math.max(0.4, this.camera.aspect);
    const short = this.canvas.clientHeight < 480;
    const mobilePortraitStage = this.isMobile && aspect < 1.30;
    const narrowPortrait = aspect < 0.95 && !short && !mobilePortraitStage;
    const showingHero = !!this.avatar;
    const scState = mobilePortraitStage && !showingHero ? this.sculptor?.getState?.() : null;
    const hasTallStool = !!(scState && scState.stoolVisible && scState.rootY > 1.0);
    const zoomK = waitingAt82 ? 0.94 : 1.0;
    const focusX = mobilePortraitStage
      ? (showingHero ? 0.0 : -0.18)
      : (showingHero ? -0.18 : -0.38);
    // Higher focusY shifts the tall model DOWN away from the top header buttons; generous spanH clears BOTH header & bottom HUD!
    const ultraShortMobile = mobilePortraitStage && this.canvas.clientHeight <= 310;
    const focusY = mobilePortraitStage
      ? ((showingHero ? 1.98 : (hasTallStool ? 2.28 : 2.02)) - (ultraShortMobile ? 0.34 : 0))
      : (short ? 1.82 : narrowPortrait ? 1.94 : 1.88);
    const spanH = (mobilePortraitStage
      ? ((showingHero ? 7.85 : (hasTallStool ? 9.10 : 8.20)) * (ultraShortMobile ? 1.08 : 1))
      : (short ? 5.65 : narrowPortrait ? 6.12 : 5.62)) * zoomK;
    const spanW = (mobilePortraitStage
      ? (showingHero ? 5.6 : 7.2)
      : (showingHero ? 5.2 : 6.55)) * zoomK;
    const span = Math.max(spanW / aspect, spanH);
    const dist = span / (2 * Math.tan(this.camera.fov * pi / 360));
    const elev = 0.24;
    this.camera.position.set(focusX + 0.15, focusY + Math.sin(elev) * dist, Math.cos(elev) * dist);
    this.camera.lookAt(focusX, focusY - 0.15, 0);

    // Update anonymous marble sculpture vs real target character reveal
    this.sculpture.setSculptureVisible(!showingHero);
    this.sculpture.update(this.n, this.marks, this.action, this.pulse, this.style);
    if (showingHero) {
      this.heroGroup.visible = true;
      this.avatar.userData.setRevealProgress?.(this.opening);
    } else {
      this.heroGroup.visible = false;
    }

    // Update particles, drifting marble dust motes & rigged mini Michelangelo
    this.particles.update(dt);
    this.dustMotes.update(dt, moodP);
    this.sculptor.update(dt, this.camera, this.turntable.rotation.y, this.yaw + targetInspect);

    // Project Michelangelo head position for the comic speech bubble overlay
    const bubblePt = this.sculptor.getHeadScreenPos(this.camera, this.canvas.clientWidth, this.canvas.clientHeight);
    this.onBubblePos(bubblePt);

    this.renderer.render(this.scene, this.camera);
    this.frames++;
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.renderFrame(dt);
    this.raf = requestAnimationFrame(t => this.loop(t));
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.observe.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
  }

  summary() {
    return {
      step: this.n,
      frames: this.frames,
      animating: !!this.anim,
      waitingSpin: this.n >= 81.9 && !this.avatar,
      autoSpin: Number(this.autoSpin.toFixed(3)),
      sculptor: this.sculptor.getState(),
      sculpt: this.sculpture.getSculptDebug(),
      statues: this.sculpture.getAssetsState(),
      opening: Number(this.opening.toFixed(3)),
      role: this.avatar?.visible ? this.avatar.userData : null,
      hasModel: !!this.avatar,
      style: this.style,
    };
  }
}
