import { SculptStage } from './stage/stage.mjs?v=20261226-m17v17';
import { StoneSound } from './stage/StoneSound.js';
import { plan, phase, strikePower, GRUMPY_LINES, TECHNIQUES, STAGE_RANGES } from './stage/sculpt-plan.mjs';

const $ = id => document.getElementById(id);
const S = window.PortraitScales, P = window.PortraitProfiles, N = S.items.length;
const params = new URL(location.href).searchParams;
const storage = {
  read(k) { try { return localStorage.getItem('street-portrait:m17:' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('street-portrait:m17:' + k, v); } catch { /* session only */ } },
};

let seed = params.get('seed') || storage.read('seed');
if (!seed) {
  seed = crypto.getRandomValues(new Uint32Array(1))[0].toString(16);
  storage.set('seed', seed);
}

let answers = [];
try {
  const saved = JSON.parse(storage.read('answers'));
  if (Array.isArray(saved) && saved.length === N) {
    for (const v of saved) { if (!S.valid(v)) break; answers.push(v); }
  }
} catch { /* ignore corrupt draft */ }

const savedCursor = Number(storage.read('cursor') ?? -1);
let cursor = Number.isInteger(savedCursor) && savedCursor >= 0 && savedCursor <= answers.length ? savedCursor : answers.length;
let result = null, index = 0, scoreCalls = 0, actions = 0, undoCount = 0, submitting = false, ready = false;
let bubbleTimer = 0;

// Candidate-only serialization. Each accepted answer keeps an immutable
// snapshot so rapid keys are rendered in order instead of replacing a live hit.
const carvingQueue = [];
let carvingBusy = false;
let revealPending = false;
let carvingGeneration = 0;

function cancelCarvingQueue() {
  if (!carvingBusy && !carvingQueue.length && !revealPending) return;
  const canceledReveal = revealPending;
  carvingGeneration++;
  carvingQueue.length = 0;
  carvingBusy = false;
  revealPending = false;
  // triggerCarve's instant path replaces pendingHitCb and leaves the rig in a
  // stable idle pose. No callback is supplied, so this cannot add a stone hit.
  stage.sculptor.triggerCarve(stage.action || plan[0], 0, 1, null, true);
  if (canceledReveal && !submitting && !result) {
    const button = $('revealButton');
    button.hidden = cursor !== N || answers.length !== N || !answers.every(S.valid);
    button.disabled = false;
    button.textContent = '等待揭晓';
  }
}

function drainCarveQueue() {
  if (carvingBusy) return;
  const job = carvingQueue.shift();
  if (!job) {
    if (revealPending) {
      revealPending = false;
      revealNow();
    }
    return;
  }
  carvingBusy = true;
  const generation = carvingGeneration;
  const waitForToolEnd = () => {
    if (generation !== carvingGeneration) return;
    if (stage.sculptor.getState().state === 'carve') {
      requestAnimationFrame(waitForToolEnd);
      return;
    }
    carvingBusy = false;
    drainCarveQueue();
  };
  stage.sculpt(job.values, {
    step: job.step,
    value: job.value,
    done: () => {
      if (generation !== carvingGeneration) return;
      waitForToolEnd();
    },
  });
}


const sound = new StoneSound();
const tints = { NT: '#6f5585', NF: '#3a6f59', SJ: '#396584', SP: '#945b22' };
const stage = new SculptStage($('sculptCanvas'), seed, updateBubblePos);

// Build 6-technique HUD rail & 6-segment progress bar
const TECH_RANGES = STAGE_RANGES;
const techChips = TECHNIQUES.map(t => {
  const el = document.createElement('span');
  el.className = 'tech-chip';
  el.textContent = t.label;
  el.title = `${t.tool}（第 ${t.range} 题）：${t.desc}`;
  $('techRail').append(el);
  return el;
});
const segBars = TECHNIQUES.map(() => {
  const seg = document.createElement('div');
  seg.className = 'seg';
  const fill = document.createElement('i');
  seg.append(fill);
  $('segTrack').append(seg);
  return fill;
});

function syncTechProgress(n) {
  const curIdx = n <= 0 ? 0 : n >= N ? 5 : TECH_RANGES.findIndex(([lo, hi]) => n <= hi);
  TECH_RANGES.forEach(([lo, hi], i) => {
    const p = Math.max(0, Math.min(1, (n - lo) / (hi - lo)));
    segBars[i].style.width = p * 100 + '%';
    techChips[i].classList.toggle('done', n >= hi && (i !== curIdx || n === N));
    techChips[i].classList.toggle('active', i === curIdx && n < N);
  });
}

function save() {
  storage.set('answers', JSON.stringify(Array.from({ length: N }, (_, i) => answers[i] ?? null)));
  storage.set('cursor', String(cursor));
}
function audio(fn, ...args) { try { sound[fn](...args); } catch { /* muted */ } }
function setSound() {
  $('sound').setAttribute('aria-pressed', String(!sound.muted));
  $('sound').querySelector('span').textContent = sound.muted ? '石声关' : '石声开';
}
$('sound').onclick = () => { sound.toggleMute(); setSound(); if (!sound.muted) audio('playChisel', 0.65, 1); };
setSound();

function updateBubblePos(pt) {
  const b = $('sculptorBubble');
  if (b.hidden || !pt.visible) return;
  const cw = $('sculptCanvas').clientWidth || 1;
  const ch = $('sculptCanvas').clientHeight || 1;
  // Nudge bubble outward away from statue centerline & keep clear of top header
  const sideShift = pt.x < cw * 0.48 ? -88 : 88;
  b.style.left = Math.max(134, Math.min(cw - 134, pt.x + sideShift)) + 'px';
  b.style.top = Math.max(132, Math.min(ch - 102, pt.y - 8)) + 'px';
}

function showBubble(text, grumpy = false, ms = 2400) {
  const b = $('sculptorBubble');
  b.textContent = text;
  b.classList.toggle('is-grumpy', grumpy);
  b.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => { b.hidden = true; }, ms);
}

function caption(n, mode = 'normal') {
  const a = plan[n - 1];
  const preview = mode === 'preview', back = mode === 'back';
  $('artCount').textContent = n + ' / ' + N;
  const badge = $('badge');
  badge.textContent = back ? '回退' : n === N ? '落成' : a?.verb || '开荒';
  badge.classList.toggle('grumpy', back);
  badge.classList.toggle('polish', !back && (a?.technique === 'polish' || n === N));
  $('caption').textContent = back
    ? '已退回第 ' + (n + 1) + ' 题 · 石屑复原'
    : n === N
      ? '纯白雕像已落成，缓缓旋转中'
      : (preview ? '预览 · ' : '') + (a?.name || '整块卡拉拉大理石，准备落第一凿');
  syncTechProgress(n);
}

function choices(q) {
  if (q.scale === 'IPIP') {
    return [['很不符合', ''], ['不太符合', ''], ['说不清', ''], ['比较符合', ''], ['非常符合', '']];
  }
  return [['明显偏 A', '重凿倾向'], ['略偏 A', '稳凿倾向'], ['两边接近', '轻修居中'], ['略偏 B', '稳凿倾向'], ['明显偏 B', '重凿倾向']];
}

function impactCopy(q, val, qIdx) {
  if (cursor === N) return '六步技法已完成，点击「等待揭晓」褪去石壳显形对应角色。';
  const stepObj = plan[Math.min(qIdx, N - 1)];
  const sp = val ? ' · ' + strikePower(val).label : '';
  if (q.scale === 'OEJTS') {
    const axisMap = ['胸肩开合与站姿幅度', '仰角视线与披风动势', '刀法棱角锐度与倒角', '基座规整度与重心偏斜'];
    return `${stepObj.name} · 影响${axisMap[q.axis]}${sp}`;
  }
  const traitMap = ['展台聚光氛围', '石色冷暖底调', '基座线条规整度', '石表打磨光滑度', '整体光泽层次'];
  return `${stepObj.name} · 影响${traitMap[q.axis]}${sp}`;
}

function syncAnchorHighlight(val) {
  const wrap = $('pairAnchors');
  if (wrap.hidden) return;
  const left = wrap.querySelector('[data-side="left"]');
  const right = wrap.querySelector('[data-side="right"]');
  left.classList.toggle('active', val === 1 || val === 2);
  right.classList.toggle('active', val === 4 || val === 5);
}

const controls = Array.from({ length: 5 }, (_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'choice';
  b.dataset.value = i + 1;
  const key = document.createElement('i');
  key.textContent = i + 1;
  b.append(key, document.createElement('span'), document.createElement('small'));
  b.onclick = () => choose(i + 1);
  b.onpointerenter = () => {
    const q = Math.min(cursor, N - 1);
    syncAnchorHighlight(i + 1);
    $('impactHint').textContent = impactCopy(S.items[q], i + 1, q);
  };
  b.onpointerleave = () => {
    const q = Math.min(cursor, N - 1);
    syncAnchorHighlight(answers[q] ?? null);
    $('impactHint').textContent = impactCopy(S.items[q], answers[q] ?? null, q);
  };
  b.onfocus = b.onpointerenter;
  b.onblur = b.onpointerleave;
  $('choiceRow').append(b);
  return b;
});

$('pairAnchors').querySelectorAll('.anchor-card').forEach(card => {
  card.onclick = () => {
    if (submitting || result) return;
    choose(card.dataset.side === 'left' ? 1 : 5);
  };
});

function render() {
  const q = Math.min(cursor, N - 1), a = S.items[q], complete = cursor === N;
  const stepObj = plan[q];
  const tech = TECHNIQUES.find(t => t.id === stepObj.technique) || TECHNIQUES[0];
  const isPair = a.scale !== 'IPIP';
  $('resumeCard').hidden = true;
  $('quiz').hidden = false;
  $('resultPanel').hidden = true;
  $('progressLabel').textContent = '第 ' + (q + 1) + ' / ' + N + ' 题';
  $('actionTag').textContent = complete ? '纯白雕像已成' : tech.tool;
  $('techNote').textContent = complete ? '点击「等待揭晓」即可展开你的专属角色雕像。' : tech.desc;
  $('questionText').textContent = a.text;
  $('pairAnchors').hidden = !isPair;
  $('choiceRow').classList.toggle('is-scale', true);
  if (isPair) {
    $('anchorLeft').textContent = a.left;
    $('anchorRight').textContent = a.right;
    $('pairAnchors').querySelector('[data-side="left"]').setAttribute('aria-label', '直接选择 1，明显偏 A：' + a.left);
    $('pairAnchors').querySelector('[data-side="right"]').setAttribute('aria-label', '直接选择 5，明显偏 B：' + a.right);
    syncAnchorHighlight(answers[q] ?? null);
  }
  const opts = choices(a);
  controls.forEach((b, i) => {
    b.children[1].textContent = opts[i][0];
    b.children[2].textContent = opts[i][1];
    b.setAttribute('aria-pressed', String(answers[q] === i + 1));
    b.disabled = submitting;
  });
  $('impactHint').textContent = impactCopy(a, answers[q] ?? null, q);
  const picker = $('questionPicker');
  picker.replaceChildren(...Array.from({ length: Math.min(answers.length + 1, N) }, (_, i) =>
    new Option('第 ' + (i + 1) + ' 题' + (i < answers.length ? ' · 已雕' : ''), i, false, q === i)));
  $('previousButton').disabled = cursor === 0;
  $('nextButton').hidden = cursor >= answers.length;
  $('revealButton').hidden = !complete;
  $('revealButton').disabled = submitting;
  $('revealButton').textContent = submitting ? '石壳开启中…' : '等待揭晓';
  $('keyHint').hidden = complete || cursor < answers.length;
  $('workshop').disabled = submitting;
  $('workshop').textContent = '工坊预览';
}

function clearResult() {
  result = null; ready = false; submitting = false;
  $('warning').hidden = true;
  for (const id of ['resultHeading', 'title', 'intro', 'family', 'resultLabel', 'reportTitle', 'reportBody', 'axes', 'typeList']) $(id).replaceChildren();
  $('resultPanel').hidden = true;
  $('candidateNav').hidden = true;
  $('report').close();
}

function go(n, instant = false) {
  if (!Number.isInteger(n) || n < 0 || n > answers.length) return;
  cancelCarvingQueue();
  const back = n < cursor || !!result;
  if (result || submitting) { stage.yaw = 0; clearResult(); }
  cursor = n; save(); render(); caption(n, back ? 'back' : 'normal');
  stage.sculpt(answers.slice(0, cursor), { instant, isUndo: back && !instant });
  if (!instant) {
    if (back) {
      undoCount++;
      const line = undoCount % 4 === 0
        ? `第 ${undoCount} 次反悔咯，石块都要叹气啦`
        : GRUMPY_LINES[(undoCount - 1) % GRUMPY_LINES.length];
      showBubble(line, true, 2400);
      audio('playUndoGrumpy');
    } else {
      audio('playChisel', 0.6, 1);
    }
  }
}

function choose(value) {
  if (submitting || result || cursor >= N || !S.valid(value) || document.querySelector('dialog[open]')) return;
  const q = cursor, step = q + 1;
  answers[q] = value;
  cursor = step; actions++; save(); render(); caption(cursor);
  carvingQueue.push({ values: answers.slice(0, step), step, value });
  drainCarveQueue();
  const sp = strikePower(value);
  const tech = plan[q].technique;
  if (plan[q].action?.startsWith('mark_') || tech === 'rasp' || tech === 'polish') audio('playPolish');
  else audio('playChisel', sp.power, sp.taps);

  if (step === 1) showBubble('炭笔定线，先绘中轴与比例框！', false, 2100);
  else if (step === 15) showBubble('铜钉就位，全尊错落剥壳出大粗胚！', false, 2200);
  else if (step === 29) showBubble('换齿凿交叉排痕，头身四肢同步收形～', false, 2200);
  else if (step === 43) showBubble('平凿切平大面，过渡柔和法线！', false, 2200);
  else if (step === 57) showBubble('大形落定！按衣袍→四肢→发冠→面容精修', false, 2200);
  else if (step === 70) showBubble('开始逐区水磨抛光，拭出纯白石泽！', false, 2200);
  else if (step === 82) showBubble('纯白雕像完工！点击“等待揭晓”吧～', false, 3800);

  if (!stage.reduce.matches) {
    $('questionText').animate([{ opacity: 0.52, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 190 });
  }
}

$('previousButton').onclick = () => go(cursor - 1);
$('nextButton').onclick = () => go(answers.length);
$('questionPicker').onchange = e => go(Number(e.target.value));
$('edit').onclick = () => { go(N - 1); controls[answers[N - 1] - 1]?.focus({ preventScroll: true }); };
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing || document.querySelector('dialog[open]') || result || submitting || !$('resumeCard').hidden || ['SELECT', 'INPUT'].includes(e.target.tagName)) return;
  if (/^[1-5]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key)); }
  if (e.key === 'Backspace' && cursor > 0) { e.preventDefault(); go(cursor - 1); }
});

function axes() {
  $('axes').replaceChildren();
  result.levels.forEach((l, i) => {
    const row = document.createElement('div'), a = S.axes[i];
    row.className = 'axis';
    row.title = a[4] + ' · ' + l.strength;
    const marker = document.createElement('div');
    marker.style.setProperty('--x', l.pos + '%');
    for (const k of [0, 1]) {
      const label = document.createElement(l.letter === a[k] ? 'b' : 'span');
      label.textContent = k ? a[k + 2] + ' ' + a[k] : a[k] + ' ' + a[k + 2];
      row.append(label);
      if (k === 0) row.append(marker);
    }
    $('axes').append(row);
  });
}

function report() {
  const p = P[result.candidates[index]];
  $('reportTitle').textContent = p.name + ' · ' + p.code;
  const body = $('reportBody');
  body.replaceChildren();
  for (const [label, copy] of [
    ['你的优势', p.asset],
    ['容易忽略的地方', p.risk],
    ['可以试试', p.tryIt],
    ['五项特质与石雕映射', '后 50 题独立计分（10–50 分），不混入四字母倾向，但决定了石雕的聚光、石色冷暖、基座规整度与打磨光泽。'],
  ]) {
    const title = document.createElement('h3'), text = document.createElement('p');
    title.textContent = label; text.textContent = copy; body.append(title, text);
  }
  result.traits.forEach((trait, i) => {
    const r = document.createElement('div'), g = document.createElement('progress');
    r.className = 'trait';
    r.title = S.factors[i][1];
    g.value = trait.raw; g.max = 50;
    r.append(S.factors[i][0], g, trait.raw + ' / 50');
    body.append(r);
  });
  $('report').showModal();
}
$('details').onclick = report;

function present(type, info) {
  const p = P[type], total = result.candidates.length;
  ready = true; submitting = false;
  $('quiz').hidden = true;
  $('resultPanel').hidden = false;
  $('resultPanel').style.setProperty('--theme', tints[p.family]);
  $('badge').textContent = '成形';
  $('badge').classList.remove('grumpy', 'polish');
  $('caption').textContent = type + ' · ' + p.name + (info.source === 'procedural' ? ' · 内置雕像' : '');
  $('resultLabel').textContent = total === 1 ? '你的雕塑人格' : '结果并列 · ' + (index + 1) + ' / ' + total + ' 种可能';
  $('family').textContent = window.PortraitFamilies.find(f => f.key === p.family).name;
  $('resultHeading').textContent = type + ' · ' + p.name;
  $('title').textContent = p.title;
  $('intro').textContent = p.intro;
  $('candidateNav').hidden = total === 1;
  $('typeList').replaceChildren(...result.candidates.map((id, i) => new Option(id + ' · ' + P[id].name, i, false, index === i)));
  $('workshop').disabled = false;
  $('workshop').textContent = '视角回正';
  axes();
  syncTechProgress(N);
  showBubble('大功告成！这就是你的雕像啦！', false, 2800);
  $('resultHeading').focus({ preventScroll: true });
}

async function show(i) {
  const count = result.candidates.length;
  index = (i + count) % count;
  const type = result.candidates[index];
  submitting = true; ready = false;
  clearTimeout(bubbleTimer);
  $('sculptorBubble').hidden = true;
  $('warning').hidden = true;
  $('badge').textContent = '揭晓';
  $('caption').textContent = '石壳褪去，真身显形…';
  $('workshop').disabled = true;
  for (const id of ['prevType', 'nextType', 'typeList', 'details']) $(id).disabled = true;
  try {
    await stage.reveal(type, tints[P[type].family], info => {
      for (const id of ['prevType', 'nextType', 'typeList', 'details']) $(id).disabled = false;
      present(type, info);
    });
  } catch (error) {
    console.error(error);
    go(N, true);
    $('warning').textContent = '角色模型暂时无法打开。进度已保留，请再点一次“等待揭晓”。';
    $('warning').hidden = false;
  }
}

function revealNow() {
  if (submitting || result || cursor !== N || answers.length !== N || !answers.every(S.valid)) return;
  result = S.score(answers.slice());
  scoreCalls++;
  submitting = true;
  render();
  audio('playReveal');
  show(0);
}

$('revealButton').onclick = () => {
  if (submitting || result || cursor !== N || answers.length !== N || !answers.every(S.valid)) return;
  if (carvingBusy || carvingQueue.length) {
    revealPending = true;
    $('revealButton').disabled = true;
    $('revealButton').textContent = '雕刻收尾中…';
    return;
  }
  revealNow();
};
$('prevType').onclick = () => show(index - 1);
$('nextType').onclick = () => show(index + 1);
$('typeList').onchange = e => show(Number(e.target.value));

function preview(n, instant) {
  cancelCarvingQueue();
  $('scrub').value = n;
  $('studioState').textContent = n + ' / ' + N + ' · ' + phase(n) + (plan[n - 1] ? ' · ' + plan[n - 1].name : '');
  stage.sculpt(Array.from({ length: n }, (_, i) => answers[i] ?? 3), { instant });
  caption(n, 'preview');
}
$('workshop').onclick = () => {
  if (result) { stage.yaw = 0; return; }
  $('studio').showModal();
  preview(cursor, true);
};
$('studio').onclose = () => {
  cancelCarvingQueue();
  stage.sculpt(answers.slice(0, cursor), { instant: true });
  caption(cursor);
};
$('scrub').oninput = e => preview(+e.target.value, true);
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => preview(+b.dataset.step, false));

function confirmReset() {
  $('confirmReset').returnValue = 'cancel';
  $('confirmReset').showModal();
}
$('restart').onclick = confirmReset;
$('clear').onclick = () => { $('studio').close(); confirmReset(); };
$('confirmReset').onclose = () => {
  if ($('confirmReset').returnValue !== 'reset') return;
  answers = []; undoCount = 0; stage.yaw = 0;
  go(0, true); caption(0);
};

function startFresh() {
  cancelCarvingQueue();
  answers = []; undoCount = 0; cursor = 0; stage.yaw = 0;
  save(); render(); caption(0);
  stage.sculpt([], { instant: true });
  showBubble('一块新原石准备好了，先来楔劈开荒！', false, 2400);
}
$('freshStartBtn').onclick = startFresh;
$('continueBtn').onclick = () => {
  render(); caption(cursor);
  stage.sculpt(answers.slice(0, cursor), { instant: true });
  if (cursor === N) showBubble('纯白雕塑正等着你点“等待揭晓”呢！', false, 3000);
};

if (answers.length > 0 && !params.has('test')) {
  $('quiz').hidden = true;
  $('resumeCard').hidden = false;
  $('resumeCount').textContent = answers.length + ' / ' + N;
  caption(cursor);
  stage.sculpt(answers.slice(0, cursor), { instant: true });
} else {
  render();
  caption(cursor);
  stage.sculpt(answers.slice(0, cursor), { instant: true });
}

if (params.has('test')) {
  window.__M17Test = {
    get state() {
      return {
        cursor,
        answers: [...answers],
        ready,
        submitting,
        scoreCalls,
        actions,
        undoCount,
        bubble: $('sculptorBubble').hidden ? null : $('sculptorBubble').textContent,
        resumeVisible: !$('resumeCard').hidden,
        view: stage.summary(),
        types: result?.candidates || [],
      };
    },
  };
}
