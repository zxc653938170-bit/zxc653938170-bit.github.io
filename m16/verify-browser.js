async (page) => {
  const baseUrl = 'http://127.0.0.1:4173/m16/index.html?seed=m16-verification&test=1';
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(baseUrl.replace('&test=1', ''));
  await page.locator('#landing-title').waitFor();
  const landingChecks = {
    heroImageLoaded: await page.locator('.landing-art img').evaluate(image => image.complete && image.naturalWidth > 0),
    desktopNoHorizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  };
  await page.screenshot({ path: 'output/m1-6/desktop-homepage-restyled.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  landingChecks.mobileNoHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await page.screenshot({ path: 'output/m1-6/mobile-homepage-390x844.png', fullPage: false });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(baseUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#questionText').waitFor();

  const check = { viewport: '1440x960 desktop, 390x844 mobile', checkpoints: [], assertions: { landing: landingChecks } };
  const appState = () => page.evaluate(() => ({
    question: window.__M16Test.question,
    answered: window.__M16Test.answers.filter(value => Number.isInteger(value)).length,
    scoreCalls: window.__M16Test.scoreCalls,
    resultVisible: window.__M16Test.resultVisible,
    label: document.querySelector('#progressLabel').textContent
  }));
  const choose = async value => {
    await page.locator(`#choiceRow button[data-value="${value}"]`).click();
  };
  const next = async () => page.locator('#nextButton').click();
  const save = async name => page.screenshot({ path: `output/m1-6/${name}.png`, fullPage: true });
  const saveViewport = async name => page.screenshot({ path: `output/m1-6/${name}.png`, fullPage: false });

  await save('desktop-q01');
  const blank = await page.locator('#paperCanvas').evaluate(node => node.toDataURL('image/png'));
  await choose(5);
  const firstAnswer = await page.locator('#paperCanvas').evaluate(node => node.toDataURL('image/png'));
  check.assertions.firstAnswerChangesCanvas = blank !== firstAnswer;
  await page.waitForTimeout(950);
  check.assertions.threeDFoldStageVisible = await page.evaluate(() => window.__M16Test.fold3dReady && window.__M16Test.fold3dVisible);
  await save('desktop-q01-answered');
  check.checkpoints.push(await appState());
  await next();

  for (let q = 2; q <= 32; q++) {
    await choose((q * 7) % 5 + 1);
    if (q === 32) {
      await save('desktop-q32');
      check.checkpoints.push(await appState());
      await page.setViewportSize({ width: 390, height: 844 });
      await saveViewport('mobile-q32-390x844');
      check.assertions.mobileNoHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      check.assertions.mobileCanvasAndQuestionVisible = await page.evaluate(() => {
        const canvas = document.querySelector('#paperCanvas').getBoundingClientRect();
        const question = document.querySelector('#questionCard').getBoundingClientRect();
        return canvas.top < innerHeight && canvas.bottom > 0 && question.top < innerHeight && question.bottom > 0;
      });
      await page.setViewportSize({ width: 1440, height: 960 });
    }
    if (q < 32) await next();
  }
  await next();
  for (let q = 33; q <= 41; q++) {
    await choose((q * 7) % 5 + 1);
    if (q === 41) {
      await save('desktop-q41');
      check.checkpoints.push(await appState());
    }
    if (q < 41) await next();
  }
  await next();
  for (let q = 42; q <= 81; q++) {
    await choose((q * 7) % 5 + 1);
    if (q === 81) {
      await save('desktop-q81');
      check.checkpoints.push(await appState());
    }
    if (q < 81) await next();
  }
  await next();

  const at82Unanswered = await appState();
  await save('desktop-q82-unanswered');
  await page.locator('#choiceRow button[data-value="4"]').click();
  const at82Answered = await appState();
  check.checkpoints.push(at82Unanswered, at82Answered);
  check.assertions.noResultBeforeFinalSubmit = at82Unanswered.question === 82 && at82Unanswered.answered === 81 && at82Unanswered.scoreCalls === 0 && !at82Unanswered.resultVisible;
  check.assertions.noResultAfterLastChoiceBeforeSubmit = at82Answered.answered === 82 && at82Answered.scoreCalls === 0 && !at82Answered.resultVisible;
  check.assertions.everyAnswerTriggersFoldAnimation = await page.evaluate(() => window.__M16Test.foldAnimationCount >= 82);
  check.assertions.finalStepButtonVisible = await page.locator('#revealButton').isVisible();
  await save('desktop-q82-ready-to-submit');
  const canvasBeforeReveal = await page.locator('#paperCanvas').evaluate(node => node.toDataURL('image/png'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#revealButton').click();
  await page.waitForFunction(() => window.__M16Test.resultVisible && window.__M16Test.scoreCalls === 1);
  await page.waitForFunction(() => [...document.querySelectorAll('#resultItems img')].length > 0 && [...document.querySelectorAll('#resultItems img')].every(img => img.complete && img.naturalWidth > 0));
  await page.waitForFunction(() => window.__M16Test.heroPortraitRevealed);
  check.assertions.resultOnlyAfterSubmit = (await appState()).resultVisible && (await appState()).scoreCalls === 1;
  check.assertions.revealedRoleCount = await page.locator('#resultItems .profile-card').count();
  check.assertions.revealedHeading = await page.locator('#resultHeading').textContent();
  const canvasAfterReveal = await page.locator('#paperCanvas').evaluate(node => node.toDataURL('image/png'));
  check.assertions.finalCharacterInMainCanvas = await page.evaluate(() => window.__M16Test.heroPortraitRevealed && document.querySelector('#art-title').textContent.includes('纸艺成像'));
  check.assertions.mainCanvasChangesToFinalPortrait = canvasBeforeReveal !== canvasAfterReveal;
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'output/m1-6/mobile-result-390x844.png', fullPage: false });
  const mobileRevealLayout = await page.evaluate(() => {
    const canvas = document.querySelector('#paperCanvas').getBoundingClientRect();
    const result = document.querySelector('#resultPanel').getBoundingClientRect();
    const quiz = document.querySelector('.quiz').getBoundingClientRect();
    return {
      artworkAndResultVisible: canvas.top >= 0 && canvas.bottom <= innerHeight && result.top < innerHeight,
      resultDoesNotOverlapQuiz: result.bottom <= quiz.top + 1,
      noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth
    };
  });
  check.assertions.mobileRevealArtworkAndResultVisible = mobileRevealLayout.artworkAndResultVisible;
  check.assertions.mobileResultDoesNotOverlapQuiz = mobileRevealLayout.resultDoesNotOverlapQuiz;
  check.assertions.mobileRevealNoHorizontalOverflow = mobileRevealLayout.noHorizontalOverflow;
  await page.setViewportSize({ width: 1440, height: 960 });
  await save('desktop-q82-revealed');
  await page.locator('#resultPanel').scrollIntoViewIfNeeded();
  await saveViewport('desktop-result-viewport');

  const renderChecks = await page.evaluate(async () => {
    await document.fonts.ready;
    const api = window.__M16Test;
    const blankAnswers = Array(82).fill(3);
    const neutral = api.signatureFrom(blankAnswers);
    const unchanged = api.signatureFrom(blankAnswers);
    const perQuestionFailures = [];
    for (let i = 0; i < 82; i++) {
      const changed = blankAnswers.slice();
      changed[i] = 5;
      if (api.signatureFrom(changed) === neutral) perQuestionFailures.push(i + 1);
    }
    const allA = Array(82).fill(1);
    const allD = Array(82).fill(5);
    const mixed = Array.from({ length: 82 }, (_, i) => (i * 7) % 5 + 1);
    const a = api.signatureFrom(allA);
    const allASame = a === api.signatureFrom(allA);
    api.renderFrom(allA, -1);
    const sameCanvasA = document.querySelector('#paperCanvas').toDataURL('image/png');
    api.renderFrom(allA, -1);
    const sameCanvasB = document.querySelector('#paperCanvas').toDataURL('image/png');
    const d = api.signatureFrom(allD);
    const m = api.signatureFrom(mixed);
    const original = api.answers;
    const oldAnswerImage = api.signatureFrom(original);
    const revised = original.slice();
    revised[0] = revised[0] === 1 ? 5 : 1;
    const revisedImage = api.signatureFrom(revised);
    return {
      perQuestionFailures,
      neutralReplaySame: unchanged === neutral,
      allAReplaySame: allASame,
      sameCanvasReplaySame: sameCanvasA === sameCanvasB,
      sameSequenceSameSeedReplaysExactly: unchanged === neutral && allASame && sameCanvasA === sameCanvasB,
      allAVsDHaveDifferentArtwork: a !== d,
      mixedDiffersFromBoth: m !== a && m !== d,
      changingQuestion1ChangesLaterArtwork: oldAnswerImage !== revisedImage,
      allA, allD, mixed
    };
  });
  check.assertions.everyQuestionHasCanvasDelta = renderChecks.perQuestionFailures.length === 0;
  check.assertions.perQuestionFailures = renderChecks.perQuestionFailures;
  check.assertions.neutralReplaySame = renderChecks.neutralReplaySame;
  check.assertions.allAReplaySame = renderChecks.allAReplaySame;
  check.assertions.sameCanvasReplaySame = renderChecks.sameCanvasReplaySame;
  check.assertions.sameSequenceSameSeedReplaysExactly = renderChecks.sameSequenceSameSeedReplaysExactly;
  check.assertions.allAVsDHaveDifferentArtwork = renderChecks.allAVsDHaveDifferentArtwork;
  check.assertions.mixedDiffersFromBoth = renderChecks.mixedDiffersFromBoth;
  check.assertions.changingQuestion1ChangesLaterArtwork = renderChecks.changingQuestion1ChangesLaterArtwork;
  await page.evaluate(answers => window.__M16Test.renderFrom(answers, -1), renderChecks.allA);
  await page.locator('#paperCanvas').screenshot({ path: 'output/m1-6/canvas-all-a.png' });
  await page.evaluate(answers => window.__M16Test.renderFrom(answers, -1), renderChecks.allD);
  await page.locator('#paperCanvas').screenshot({ path: 'output/m1-6/canvas-all-d.png' });
  await page.evaluate(answers => window.__M16Test.renderFrom(answers, -1), renderChecks.mixed);
  await page.locator('#paperCanvas').screenshot({ path: 'output/m1-6/canvas-mixed.png' });

  const resultWasVisible = (await appState()).resultVisible;
  await page.locator('#questionPicker').selectOption('0');
  const beforeEdit = await appState();
  await page.locator('#paperCanvas').screenshot({ path: 'output/m1-6/canvas-before-answer-edit.png' });
  const previousChoice = await page.locator('#choiceRow button[aria-pressed="true"]').getAttribute('data-value');
  const revisedChoice = previousChoice === '1' ? '5' : '1';
  await page.locator(`#choiceRow button[data-value="${revisedChoice}"]`).click();
  const afterEdit = await appState();
  await page.locator('#paperCanvas').screenshot({ path: 'output/m1-6/canvas-after-answer-edit.png' });
  check.assertions.editHidesPriorResult = resultWasVisible && !afterEdit.resultVisible;
  await page.locator('#questionPicker').selectOption('81');
  await page.locator('#revealButton').click();
  await page.waitForFunction(() => window.__M16Test.resultVisible && window.__M16Test.scoreCalls === 2);
  check.assertions.editedAnswerCanBeResubmitted = await page.evaluate(() => window.__M16Test.scoreCalls === 2 && window.__M16Test.resultVisible);
  check.assertions.question82SubmitRecalculatesOnce = check.assertions.editedAnswerCanBeResubmitted;

  // Exercise each exact type through the same persisted-answer and submit path used by the page.
  const typeOrder = await page.evaluate(() => window.PortraitProfilesOrder.slice());
  const typeRuns = [];
  for (const code of typeOrder) {
    const scenario = await page.evaluate(code => {
      const scales = window.PortraitScales;
      const wanted = Array.from(code);
      const answers = Array(82).fill(3);
      scales.items.forEach((item, index) => {
        if (item.scale !== 'OEJTS') return;
        const wantsPositive = wanted[item.axis] === scales.axes[item.axis][1];
        answers[index] = item.key === (wantsPositive ? 1 : -1) ? 5 : 1;
      });
      return {answers, scored: scales.score(answers)};
    }, code);
    const exactScore = scenario.scored.candidates.length === 1 && scenario.scored.candidates[0] === code;
    await page.evaluate(answers => localStorage.setItem('street-portrait:m16:answers', JSON.stringify(answers)), scenario.answers);
    await page.reload();
    await page.locator('#revealButton').waitFor({state: 'visible'});
    const beforeSubmit = await page.evaluate(() => ({
      scoreCalls: window.__M16Test.scoreCalls,
      resultVisible: window.__M16Test.resultVisible,
      answered: window.__M16Test.answers.filter(Number.isInteger).length
    }));
    await page.locator('#revealButton').click();
    await page.waitForFunction(() => window.__M16Test.heroPortraitRevealed && window.__M16Test.resultVisible);
    await page.waitForFunction(() => {
      const image = document.querySelector('#resultItems img');
      return image && image.complete && image.naturalWidth === 360;
    });
    const actual = await page.evaluate(async expectedCode => {
      const card = document.querySelector('#resultItems .profile-card');
      const cardImage = card && card.querySelector('img');
      const order = window.PortraitProfilesOrder;
      const sprite = new Image();
      sprite.src = new URL(expectedCode === 'INFP'
        ? '../assets/infp-portrait-fixed.png'
        : '../assets/mbti-16-fullbody-flow-nano-banana-3.jpg', location.href).href;
      await sprite.decode();
      const tile = document.createElement('canvas');
      tile.width = tile.height = 360;
      if (expectedCode === 'INFP') {
        tile.getContext('2d').drawImage(sprite, 0, 0, sprite.naturalWidth, sprite.naturalHeight, 0, 0, 360, 360);
      } else {
        const index = order.indexOf(expectedCode);
        tile.getContext('2d').drawImage(sprite, (index % 4) * 512, Math.floor(index / 4) * 512, 512, 512, 0, 0, 360, 360);
      }
      const expectedCanvas = document.createElement('canvas');
      expectedCanvas.width = expectedCanvas.height = 1000;
      const expectedContext = expectedCanvas.getContext('2d');
      const gradient = expectedContext.createLinearGradient(0, 0, 1000, 1000);
      gradient.addColorStop(0, '#f8f5eb');
      gradient.addColorStop(1, '#e9e1d0');
      expectedContext.fillStyle = gradient;
      expectedContext.fillRect(0, 0, 1000, 1000);
      expectedContext.fillStyle = 'rgba(255,255,255,.42)';
      expectedContext.fillRect(26, 26, 948, 948);
      expectedContext.strokeStyle = 'rgba(87,80,62,.19)';
      expectedContext.lineWidth = 2;
      expectedContext.strokeRect(26, 26, 948, 948);
      expectedContext.strokeStyle = 'rgba(255,255,255,.82)';
      expectedContext.lineWidth = 2;
      expectedContext.strokeRect(36, 36, 928, 928);
      expectedContext.save();
      expectedContext.globalCompositeOperation = 'multiply';
      expectedContext.drawImage(tile, 62, 62, 876, 876);
      expectedContext.restore();
      expectedContext.strokeStyle = 'rgba(105,91,65,.12)';
      expectedContext.lineWidth = 1;
      expectedContext.strokeRect(48, 48, 904, 904);
      const renderedCanvas = document.querySelector('#paperCanvas').toDataURL('image/png');
      const pixels = document.querySelector('#paperCanvas').getContext('2d').getImageData(0, 0, 1000, 1000).data;
      let hash = 2166136261;
      for (let i = 0; i < pixels.length; i += 64) hash = Math.imul(hash ^ pixels[i], 16777619);
      return {
        heading: document.querySelector('#resultHeading').textContent,
        type: card && card.querySelector('.profile-type').textContent,
        alt: cardImage && cardImage.alt,
        imageLoaded: !!cardImage && cardImage.complete && cardImage.naturalWidth === 360,
        cardUsesExactPortraitTile: !!cardImage && cardImage.src === tile.toDataURL('image/png'),
        mainCanvasMatchesResultPortrait: renderedCanvas === expectedCanvas.toDataURL('image/png'),
        heroRevealed: window.__M16Test.heroPortraitRevealed,
        canvasHash: (hash >>> 0).toString(16)
      };
    }, code);
    const row = {
      code,
      exactScore,
      beforeSubmitCorrect: beforeSubmit.answered === 82 && beforeSubmit.scoreCalls === 0 && !beforeSubmit.resultVisible,
      headingCorrect: actual.heading.includes(code),
      cardTypeCorrect: actual.type === code,
      characterAltPresent: actual.alt.length > 0,
      imageLoaded: actual.imageLoaded,
      exactPortraitTile: actual.cardUsesExactPortraitTile,
      mainCanvasMatchesCardPortrait: actual.mainCanvasMatchesResultPortrait,
      heroPortraitRevealed: actual.heroRevealed,
      canvasHash: actual.canvasHash
    };
    typeRuns.push(row);
    check.assertions[`resultPortrait_${code}`] = Object.entries(row).filter(([key]) => key !== 'code' && key !== 'canvasHash').every(([, value]) => value === true);
    await page.locator('#paperCanvas').screenshot({path: `output/m1-6/result-${code}.png`});
  }
  check.assertions.all16TypesHaveUniqueCanvasPortraits = new Set(typeRuns.map(row => row.canvasHash)).size === 16;
  check.assertions.all16TypesPassExactResultAndPortraitMapping = typeRuns.every(row =>
    row.exactScore && row.beforeSubmitCorrect && row.headingCorrect && row.cardTypeCorrect &&
    row.characterAltPresent && row.imageLoaded && row.exactPortraitTile && row.mainCanvasMatchesCardPortrait && row.heroPortraitRevealed
  );
  check.resultsByType = typeRuns;

  // Change every E/I answer after revealing INFJ, then submit again and expect ENFJ.
  const backtrackScenario = await page.evaluate(() => {
    const scales = window.PortraitScales;
    const code = 'INFJ';
    const wanted = Array.from(code);
    const answers = Array(82).fill(3);
    scales.items.forEach((item, index) => {
      if (item.scale !== 'OEJTS') return;
      const wantsPositive = wanted[item.axis] === scales.axes[item.axis][1];
      answers[index] = item.key === (wantsPositive ? 1 : -1) ? 5 : 1;
    });
    return {answers, indices: scales.items.map((item, index) => item.scale === 'OEJTS' && item.axis === 0 ? index : -1).filter(index => index >= 0)};
  });
  await page.evaluate(answers => localStorage.setItem('street-portrait:m16:answers', JSON.stringify(answers)), backtrackScenario.answers);
  await page.reload();
  await page.locator('#revealButton').click();
  await page.waitForFunction(() => window.__M16Test.heroPortraitRevealed);
  check.assertions.backtrackStartsFromINFJ = (await page.locator('#resultHeading').textContent()).includes('INFJ');
  await page.locator('#previousButton').click();
  check.assertions.previousQuestionHidesOldResult = await page.evaluate(() => window.__M16Test.question === 81 && !window.__M16Test.resultVisible);
  for (const index of backtrackScenario.indices) {
    await page.locator('#questionPicker').selectOption(String(index));
    const prior = backtrackScenario.answers[index];
    await page.locator(`#choiceRow button[data-value="${prior === 1 ? 5 : 1}"]`).click();
  }
  check.assertions.editedAxisHidesOldResult = !(await page.evaluate(() => window.__M16Test.resultVisible));
  await page.locator('#questionPicker').selectOption('81');
  await page.setViewportSize({width: 390, height: 844});
  await page.locator('#revealButton').click();
  await page.waitForFunction(() => window.__M16Test.heroPortraitRevealed && window.__M16Test.scoreCalls === 2);
  check.assertions.editedAnswersRecalculateToENFJ = (await page.locator('#resultHeading').textContent()).includes('ENFJ');
  check.assertions.mobileEditedResultNoHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  check.assertions.mobileEditedResultCanvasAndResultVisible = await page.evaluate(() => {
    const canvas = document.querySelector('#paperCanvas').getBoundingClientRect();
    const result = document.querySelector('#resultPanel').getBoundingClientRect();
    return canvas.top >= 0 && canvas.bottom <= innerHeight && result.top < innerHeight;
  });
  await page.screenshot({path: 'output/m1-6/mobile-result-after-backtrack-390x844.png', fullPage: false});
  return check;
}
