async function animateTitle() {
  const word = document.querySelector('.hero-word');
  const lettering = word.querySelector('.hero-word-text');
  const canvas = word.querySelector('canvas');
  const toggle = document.querySelector('.hero-motion');
  const context = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  const maskContext = mask.getContext('2d');
  if (!context || !maskContext || !window.ResizeObserver || !window.IntersectionObserver) return;

  const flag = new Image();
  flag.src = new URL('./assets/bandiera.webp', import.meta.url);
  try {
    await Promise.all([flag.decode(), document.fonts?.ready]);
  } catch {
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const text = lettering.textContent;
  let paused = false;
  let onScreen = false;
  let animation = 0;
  let lastPaint = 0;
  let seconds = 0;

  function drawFlag() {
    const { width, height } = canvas;
    const step = Math.max(1, Math.ceil(width / 76));
    const sourceWidth = flag.naturalWidth;
    const sourceHeight = flag.naturalHeight;

    context.clearRect(0, 0, width, height);
    for (let x = 0; x < width; x += step) {
      const slice = Math.min(step, width - x);
      const position = x / width;
      const wave = position * 11 - seconds * 1.4;
      const ripple = position * 20 + seconds * .8;
      const fold = Math.sin(wave) * .065 + Math.sin(ripple) * .025;
      const sourceX = sourceWidth * (.06 + position * .88 + Math.sin(wave) * .015);
      const sourceY = sourceHeight * (.22 + fold);
      context.drawImage(flag, sourceX, sourceY, slice / width * sourceWidth * .91, sourceHeight * .57,
        x, 0, slice, height);

      const light = Math.cos(wave) * .12 + Math.cos(ripple) * .03;
      context.fillStyle = light >= 0 ? `rgba(240,225,255,${light})` : `rgba(12,9,38,${-light})`;
      context.fillRect(x, 0, slice, height);
    }

    context.globalCompositeOperation = 'destination-in';
    context.drawImage(mask, 0, 0);
    context.globalCompositeOperation = 'source-over';
  }

  function resize() {
    const { width, height } = lettering.getBoundingClientRect();
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = mask.width = Math.ceil(width * density);
    canvas.height = mask.height = Math.ceil(height * density);

    const font = getComputedStyle(lettering);
    maskContext.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    if ('letterSpacing' in maskContext) maskContext.letterSpacing = font.letterSpacing;
    const metrics = maskContext.measureText(text);
    const glyphWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
    const squeeze = (width - 2) / glyphWidth;
    const baseline = (height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    maskContext.setTransform(density * squeeze, 0, 0, density, density * (1 + metrics.actualBoundingBoxLeft * squeeze), 0);
    maskContext.fillText(text, 0, baseline);
    drawFlag();
  }

  function tick(now) {
    if (now - lastPaint >= 1000 / 30) {
      if (lastPaint) seconds += Math.min(now - lastPaint, 80) / 1000;
      drawFlag();
      lastPaint = now;
    }
    animation = requestAnimationFrame(tick);
  }

  function update() {
    const motionAllowed = !reducedMotion.matches;
    const playing = motionAllowed && !paused && onScreen && !document.hidden;
    word.classList.toggle('wave-ready', motionAllowed);
    toggle.hidden = !motionAllowed;
    toggle.toggleAttribute('data-paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Riprendi il movimento della bandiera' : 'Metti in pausa la bandiera');

    if (playing && !animation) {
      lastPaint = 0;
      animation = requestAnimationFrame(tick);
    } else if (!playing && animation) {
      cancelAnimationFrame(animation);
      animation = 0;
    }
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  reducedMotion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new ResizeObserver(resize).observe(lettering);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    update();
  }).observe(word);
  resize();
  update();
}

animateTitle();
