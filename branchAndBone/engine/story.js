document.documentElement.classList.add('js');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// the card nearest the middle of the screen is "active"
// Pinned stages (NGL molecules, the ETC, picture tableaux) are created when their scene nears the screen; each step's data-view steers the camera
function nglFor(el) {
  if (el._ngl) return el._ngl;
  const cfg = JSON.parse(el.dataset.ngl);                       // kind: etc -> the electron-transport-chain scene
  // (a top-level class is not a window property, so ask with typeof) anything else is a molecule
  const scenes = {etc: typeof EtcScene !== 'undefined' && EtcScene, tableau: typeof TableauScene !== 'undefined' && TableauScene,
                  parts: typeof PartsScene !== 'undefined' && PartsScene};
  return el._ngl = new (scenes[cfg.kind] || NglScene)(el, cfg);
}
const stacked = matchMedia('(max-width: 1099px)');   // narrow screens: molecule on top, cards scroll beneath it
function makeStepObserver(rootMargin) {
  return new IntersectionObserver(entries => entries.forEach(e => {
    e.target.classList.toggle('is-active', e.isIntersecting);
    const stageEl = e.target.closest('.scene')?.querySelector('.ngl-stage');
    if (e.isIntersecting && e.target.dataset.view && stageEl && typeof NglScene !== 'undefined') {
      nglFor(stageEl).apply(JSON.parse(e.target.dataset.view), reduce);
    }
  }), {rootMargin});
}
const stepObserver = makeStepObserver('-35% 0px -35% 0px');
document.querySelectorAll('.scene:not(.has-ngl):not(.stepper) .step').forEach(el => stepObserver.observe(el));

// Scenes with a molecule. When stacked, the active band starts just below the pinned molecule,
// so a card sliding up beneath it stops counting as the current one.
let nglStepObserver;
function watchNglSteps() {
  const steps = document.querySelectorAll('.has-ngl:not(.stepper) .step');
  if (!steps.length) return;
  nglStepObserver?.disconnect();
  const top = stacked.matches ? Math.round(innerHeight * 0.5) + 40 : Math.round(innerHeight * 0.35);
  const bottom = Math.round(innerHeight * (stacked.matches ? 0.15 : 0.35));
  nglStepObserver = makeStepObserver(`-${top}px 0px -${bottom}px 0px`);
  steps.forEach(el => nglStepObserver.observe(el));
}
watchNglSteps();
stacked.addEventListener('change', watchNglSteps);
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(watchNglSteps, 200); });
// Scenes with `mode: stepper`: Back / Next buttons (and the arrow keys) step through the cards; scrolling does not
document.querySelectorAll('.scene.stepper').forEach(sec => {
  const cards = [...sec.querySelectorAll('.step')], dots = [...sec.querySelectorAll('.controls .dot')];
  const prev = sec.querySelector('.controls .prev'), next = sec.querySelector('.controls .next');
  const stageEl = sec.querySelector('.ngl-stage');
  let at = 0;
  function show(n, push = true) {
    at = Math.max(0, Math.min(cards.length - 1, n));
    cards.forEach((c, k) => c.classList.toggle('is-active', k === at));
    dots.forEach((d, k) => { d.classList.toggle('on', k === at); k === at ? d.setAttribute('aria-current', 'step') : d.removeAttribute('aria-current'); });
    prev.disabled = at === 0;
    next.disabled = at === cards.length - 1;
    const view = cards[at].dataset.view;
    if (push && view && stageEl && typeof NglScene !== 'undefined') nglFor(stageEl).apply(JSON.parse(view), reduce);
  }
  show(0, false);
  prev.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => show(at + 1));
  dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
  sec.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') show(at + 1); else if (e.key === 'ArrowLeft') show(at - 1); else return;
    e.preventDefault();
  });
  // the first step is shown when the scene is near the screen (the stage is built then too)
  new IntersectionObserver((es, obs) => { if (es.some(e => e.isIntersecting)) { show(at); obs.disconnect(); } },
                           {rootMargin: '50% 0px'}).observe(sec);
});
const stageObserver = new IntersectionObserver((entries, obs) => entries.forEach(e => {
  if (e.isIntersecting) { nglFor(e.target); obs.unobserve(e.target); }
}), {rootMargin: '100% 0px'});
if (typeof NglScene !== 'undefined') document.querySelectorAll('.ngl-stage').forEach(el => stageObserver.observe(el));

// background videos play only while their scene is on screen, and not at all if motion is reduced
const videoObserver = new IntersectionObserver(entries => entries.forEach(e => {
  const v = e.target;
  if (e.isIntersecting && !reduce) v.play()?.catch(() => {}); else v.pause();
}), {threshold: 0.25});
document.querySelectorAll('video:not([controls])').forEach(v => videoObserver.observe(v));

// videos with their own controls belong to the reader: never start them, but pause them when scrolled away
const controlledObserver = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) e.target.pause();
}), {threshold: 0});
document.querySelectorAll('video[controls]').forEach(v => controlledObserver.observe(v));

// "Back" on a background page: when the reader came from this site, return to exactly where they were;
// otherwise the link itself goes to the scene that links here.
document.querySelector('.tabs .back')?.addEventListener('click', e => {
  try {
    if (history.length > 1 && new URL(document.referrer).origin === location.origin) { e.preventDefault(); history.back(); }
  } catch (err) { /* no usable referrer: follow the link */ }
});

// Ken Burns: slow zoom toward a point of the photo while it is on screen (see img.kb in story.css).
// The point is given in % of the photo, but transform-origin works on the <img> box, which can be larger than the
// photo (margins, with fit: contain) or smaller (cropped, with cover), so work out where the photo really is.
document.querySelectorAll('img.kb').forEach(img => {
  const raw = JSON.parse(img.dataset.kb || '{}'), cfg = typeof raw === 'object' ? raw : {};
  const {x = 50, y = 50} = cfg;
  if (cfg.zoom) img.style.setProperty('--kb-zoom', cfg.zoom);
  if (cfg.seconds) img.style.setProperty('--kb-s', cfg.seconds + 's');
  const aim = () => {
    if (!img.naturalWidth) return;
    const bw = img.clientWidth, bh = img.clientHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    const fit = img.classList.contains('fit-contain') ? Math.min : Math.max;
    const s = fit(bw / nw, bh / nh), pw = nw * s, ph = nh * s;              // the photo as drawn
    img.style.setProperty('--kb-ox', ((bw - pw) / 2 + pw * x / 100) + 'px');
    img.style.setProperty('--kb-oy', ((bh - ph) / 2 + ph * y / 100) + 'px');
  };
  img.addEventListener('load', aim);
  new ResizeObserver(aim).observe(img);
  aim();
  // watch the frame, not the photo: the photo outgrows the screen as it zooms, which would look like leaving it
  if (!reduce) new IntersectionObserver(([e]) => img.classList.toggle('kb-play', e.isIntersecting), {threshold: .6}).observe(img.parentElement);
});
