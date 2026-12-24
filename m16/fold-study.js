(() => {
  const questions = [
    { text: "面对一张空白纸，我更愿意先搭出整体轮廓。", piece: "torso", label: "躯干" },
    { text: "我倾向先把结构折稳，再慢慢补上细节。", piece: "legLeft", label: "左侧折面" },
    { text: "我喜欢每一部分都有清楚、分明的边界。", piece: "legRight", label: "右侧折面" },
    { text: "遇到变化时，我愿意顺着新的方向调整。", piece: "arms", label: "两侧折翼" },
    { text: "我会在细节里添入一点自己的色彩。", piece: "coat", label: "衣褶" },
    { text: "完成一件事时，我希望它仍然保留真实的自己。", piece: "head", label: "头部" },
  ];

  const tones = [
    { face: "#d6ded2", side: "#96a596", warm: "#c2d0c0", cool: "#acbac2" },
    { face: "#d7dfd5", side: "#9baa9b", warm: "#c9d4c6", cool: "#a9bbc0" },
    { face: "#e7ddc8", side: "#b6a78b", warm: "#decda9", cool: "#c8d4cb" },
    { face: "#dec9b5", side: "#ad8d73", warm: "#d7b58f", cool: "#b7c7c1" },
    { face: "#dfc9b8", side: "#aa8772", warm: "#d6ae92", cool: "#b6c9c3" },
  ];
  const angles = [-44, -27, 0, 27, 44];
  const nodes = {
    step: document.querySelector("#stepLabel"), saved: document.querySelector("#savedLabel"),
    progress: document.querySelector("#progressFill"), number: document.querySelector("#questionNumber"),
    question: document.querySelector("#questionText"), answers: document.querySelector("#answers"),
    back: document.querySelector("#backButton"), next: document.querySelector("#nextButton"),
    caption: document.querySelector("#artCaption"), count: document.querySelector("#foldCount"),
    motion: document.querySelector("#motionCaption"), restart: document.querySelector("#restartButton"),
    svg: document.querySelector("#paperFigure"),
  };
  const pieces = new Map([...nodes.svg.querySelectorAll(".fold-piece")].map(el => [el.dataset.piece, el]));
  const answers = Array(questions.length).fill(null);
  let current = 0;
  let complete = false;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hex = rgbValues => `#${rgbValues.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("")}`;
  function mix(a, b, t) {
    const aa = rgb(a), bb = rgb(b);
    return hex(aa.map((v, i) => v * (1 - t) + bb[i] * t));
  }

  function derive(index, value, prefix) {
    const previousBias = prefix.slice(0, index).reduce((sum, item) => sum + (item == null ? 0 : item - 3), 0);
    const direction = value - 3;
    const coupled = clamp(direction + Math.sign(previousBias) * Math.min(1.5, Math.abs(previousBias) * .35), -2.8, 2.8);
    const tone = tones[value - 1];
    return {
      angle: angles[value - 1] + coupled * 5,
      tilt: ((index % 2) ? -1 : 1) * (Math.abs(direction) * 5 + Math.min(10, Math.abs(previousBias) * 1.7)),
      lift: 6 + Math.abs(direction) * 3 + Math.min(9, Math.abs(previousBias) * 1.2),
      tone: mix(tone.face, value < 3 ? "#8d9b94" : "#b06d50", Math.min(.22, Math.abs(direction) * .045)),
      side: tone.side,
      facet: tone.warm,
      facetDark: tone.cool,
      fold: 1 + index * .1 + Math.abs(direction) * .18,
      direction,
    };
  }

  function paint() {
    const visibleCount = complete ? questions.length : current + (answers[current] == null ? 0 : 1);
    const committedCount = answers.slice(0, visibleCount).filter(v => v != null).length;
    nodes.step.textContent = complete ? "体验完成 · 共 6 步" : `第 ${current + 1} 步 · 共 6 步`;
    nodes.saved.textContent = `${committedCount} 处已落折`;
    nodes.progress.style.width = `${complete ? 100 : (visibleCount / questions.length) * 100}%`;
    nodes.number.textContent = complete ? "六步完成" : `问题 ${String(current + 1).padStart(2, "0")}`;
    nodes.question.textContent = complete ? "六次选择，留在同一位纸艺旅人的折面里。" : questions[current].text;
    nodes.answers.replaceChildren();

    if (!complete) {
      for (let value = 1; value <= 5; value++) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "answer-button";
        button.textContent = String(value);
        button.setAttribute("aria-label", `${value}，${value === 1 ? "不太像我" : value === 5 ? "很像我" : "中间程度"}`);
        button.setAttribute("aria-pressed", String(answers[current] === value));
        button.addEventListener("click", () => {
          answers[current] = value;
          renderArt();
          paint();
        });
        nodes.answers.append(button);
      }
    } else {
      const summary = document.createElement("p");
      summary.className = "completion-note";
      summary.textContent = "这是一件由六次选择共同完成的纸艺练习。";
      nodes.answers.append(summary);
    }

    nodes.back.disabled = current === 0;
    nodes.next.disabled = !complete && answers[current] == null;
    nodes.back.textContent = complete ? "← 回看作品" : "← 上一步";
    nodes.next.textContent = complete ? "重新体验 ↻" : current === questions.length - 1 ? "完成纸作 →" : "折下一片 →";
    nodes.caption.textContent = complete
      ? "六片折面已合拢，可以回看并拆开任一步。"
      : current === 0 ? "纸面仍平展，选择后折起第一片。" : `第 ${current} 片已经折入，${questions[current].label}等待你的选择。`;
    nodes.count.textContent = `${visibleCount} / ${questions.length}`;
    nodes.motion.textContent = complete ? "回到任一步，折面会随答案展开" : "改选后，后续折面按当前答案重算";
  }

  function renderArt() {
    const visibleCount = complete ? questions.length : current + (answers[current] == null ? 0 : 1);
    const prefix = answers.slice(0, visibleCount);
    pieces.forEach(piece => {
      piece.classList.remove("is-folded");
      piece.style.removeProperty("--tone");
      piece.style.removeProperty("--side");
      piece.style.removeProperty("--facet");
      piece.style.removeProperty("--facet-dark");
      piece.style.removeProperty("--fold-angle");
      piece.style.removeProperty("--fold-tilt");
      piece.style.removeProperty("--fold-lift");
      piece.style.removeProperty("--fold-shadow");
    });
    for (let i = 0; i < visibleCount; i++) {
      const value = prefix[i];
      if (value == null) continue;
      const item = questions[i];
      const state = derive(i, value, prefix);
      const piece = pieces.get(item.piece);
      piece.style.setProperty("--tone", state.tone);
      piece.style.setProperty("--side", state.side);
      piece.style.setProperty("--facet", state.facet);
      piece.style.setProperty("--facet-dark", state.facetDark);
      piece.style.setProperty("--fold-angle", `${state.angle}deg`);
      piece.style.setProperty("--fold-tilt", `${state.tilt}deg`);
      piece.style.setProperty("--fold-lift", `${state.lift}px`);
      piece.style.setProperty("--fold-shadow", `${.14 + state.fold * .025}`);
      piece.classList.add("is-folded");
      piece.dataset.answer = String(value);
      piece.dataset.foldAngle = state.angle.toFixed(3);
    }
    nodes.svg.dataset.state = JSON.stringify({ current, complete, answers: prefix });
  }

  function forward() {
    if (complete) { reset(); return; }
    if (answers[current] == null) return;
    if (current === questions.length - 1) {
      complete = true;
    } else {
      current++;
    }
    renderArt();
    paint();
  }
  function backward() {
    if (complete) complete = false;
    else current = Math.max(0, current - 1);
    renderArt();
    paint();
  }
  function reset() {
    answers.fill(null);
    current = 0;
    complete = false;
    renderArt();
    paint();
  }

  nodes.next.addEventListener("click", forward);
  nodes.back.addEventListener("click", backward);
  nodes.restart.addEventListener("click", reset);
  window.__FoldStudy = {
    answers,
    setAnswer(index, value) { answers[index] = value; current = index; complete = false; renderArt(); paint(); },
    advance: forward,
    back: backward,
    reset,
    getState: () => ({ current, complete, answers: [...answers], signature: nodes.svg.dataset.state }),
    signatureFor(values) {
      return JSON.stringify(values.map((value, index) => derive(index, value, values).angle.toFixed(3)));
    },
  };
  renderArt();
  paint();
})();
