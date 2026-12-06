import '@fontsource-variable/space-grotesk/wght.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './style.css';
import { createRenderer, layout } from './renderer.js';
import { createFallback } from './fallback.js';

const paths = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v1"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  compress: '<path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/>',
  sliders: '<path d="M4 5h16M4 12h16M4 19h16"/><path stroke-width="3.5" d="M9 3v4m6 3v4m-5 3v4"/>',
  minus: '<path d="M6 12h12"/>',
  reset: '<path d="M4 4v6h6m-6 0a8 8 0 1 1 1 7"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  pointer: '<path d="m4 3 15 9-7 1-2 7zM12 13l4 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const scenes = [
  { slug: 'flow-state', title: 'Flow State', lines: ['FLOW', 'STATE'], cn: '流态', copy: '有序与混沌之间，粒子在流动的场中寻找短暂的平衡。', accent: '#83f8d8' },
  { slug: 'event-horizon', title: 'Event Horizon', lines: ['EVENT', 'HORIZON'], cn: '视界', copy: '被引力牵引的物质逐渐加速，在越过边界之前盘旋成光。', accent: '#cbb2ff' },
  { slug: 'after-bloom', title: 'After Bloom', lines: ['AFTER', 'BLOOM'], cn: '余绽', copy: '微小的折皱反复展开。每一次生长，都在上一层留下纹路。', accent: '#ffd596' },
];
const defaults = { speed: 1, turbulence: .48, density: .76, glow: .64 };
const $ = id => document.getElementById(id);
const compact = matchMedia('(max-width: 850px)');
const mobile = matchMedia('(max-width: 850px), (pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector('.stage');
const dialog = $('about-dialog');
let canvas = $('art');
let renderer, observer;
let active = 0, weights = [1, 0, 0], transitionStart = weights, transitionAge = 1;
let time = 0, lastFrame = null, frameId = 0, quality = .92, fpsAverage = 0, qualitySamples = 0;
let frameAtReport = 0, lastReport = 0, headroom = 0, slowReports = 0;
let camera = [0, 0], cameraTarget = [0, 0], pointer = [-2, -2], impulse = [0, 0], injection = [0, 0];
let drag = null, toastTimeout, capture = false, lost = false;
let motionOverride = null, fluidUntil = 0, strokeStart = pointer, strokeEnd = pointer;
let titleAnimation;
const settings = { ...defaults };

function label(index) { return String(index + 1).padStart(2, '0'); }
$('scene-list').innerHTML = scenes.map((scene, i) => `
  <button class="scene-card" type="button" data-scene="${i}" aria-pressed="${i === 0}">
    <img src="/${scene.slug}.webp" alt="" width="108" height="74"><span class="card-label"><b>${scene.title}</b><small>${scene.cn}</small></span><span class="card-index mono">${label(i)}</span>
  </button>`).join('');
const sceneCards = [...document.querySelectorAll('.scene-card')];

function select(index) {
  const next = ((index % scenes.length) + scenes.length) % scenes.length;
  const changed = next !== active;
  active = next;
  if (changed) {
    transitionStart = weights;
    transitionAge = 0;
    if (!reduced.matches) {
      canvas.setAttribute('aria-busy', 'true');
      titleAnimation?.cancel();
      titleAnimation = $('exhibit-title').animate([
        { opacity: .22, translate: '0 9px' },
        { opacity: 1, translate: '0 0' },
      ], { duration: 440, easing: 'cubic-bezier(.2,.65,.25,1)' });
    }
  }
  const scene = scenes[active];
  wake();
  document.documentElement.style.setProperty('--accent', scene.accent);
  document.body.dataset.scene = scene.slug;
  $('exhibit-index').textContent = `场景 ${label(active)} / 03`;
  $('exhibit-title').replaceChildren(scene.lines[0], document.createElement('br'), scene.lines[1]);
  $('exhibit-title').classList.toggle('long-title', active === 1);
  $('exhibit-cn').textContent = scene.cn;
  $('exhibit-copy').textContent = scene.copy;
  $('immersive-index').textContent = `${label(active)} / 03`;
  $('immersive-title').textContent = scene.title;
  $('page-number').innerHTML = `${label(active)} <i>/</i> 03`;
  sceneCards.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
}
sceneCards.forEach((button, i) => button.addEventListener('click', () => {
  select(i);
  if (compact.matches && stage.getBoundingClientRect().top < -90) {
    stage.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'start' });
  }
}));
$('previous').addEventListener('click', () => select(active - 1));
$('next').addEventListener('click', () => select(active + 1));
$('immersive-previous').addEventListener('click', () => select(active - 1));
$('immersive-next').addEventListener('click', () => select(active + 1));

const formats = {
  speed: value => `${value.toFixed(2)}×`,
  turbulence: value => value.toFixed(2),
  density: value => `${Math.round(value * 100)}%`,
  glow: value => `${Math.round(value * 100)}%`,
};
function updateParameter(name) {
  const input = $(name);
  const value = input.valueAsNumber;
  settings[name] = value;
  wake();
  const text = formats[name](value);
  input.setAttribute('aria-valuetext', text);
  $(`${name}-value`).textContent = text;
  input.style.setProperty('--fill', `${(value - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100}%`);
}
for (const name of Object.keys(defaults)) {
  $(name).addEventListener('input', () => updateParameter(name));
  updateParameter(name);
}

function showToast(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { $('toast').textContent = ''; }, 2300);
}
$('reset').addEventListener('click', () => {
  for (const [name, value] of Object.entries(defaults)) {
    $(name).value = value;
    updateParameter(name);
  }
  camera = [0, 0];
  cameraTarget = [0, 0];
  injection = [0, 0];
  impulse = [0, 0];
  renderer?.reset();
  fluidUntil = 0;
  wake();
  showToast('参数已重置');
});
$('export').addEventListener('click', () => {
  if (capture || lost) return;
  capture = true;
  $('export').disabled = true;
  wake();
});
function exportFrame() {
  const filename = `liminal-${scenes[active].slug}-${Date.now()}.png`;
  capture = false;
  canvas.toBlob(blob => {
    $('export').disabled = false;
    if (!blob) { showToast('无法导出画面'); return; }
    const url = URL.createObjectURL(blob);
    const download = document.createElement('a');
    download.download = filename;
    download.href = url;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 20_000);
    showToast('PNG 已导出');
  }, 'image/png');
}

function showControls(open, focus = false) {
  $('controls').hidden = !open;
  $('show-controls').hidden = open;
  $('show-controls').setAttribute('aria-expanded', String(open));
  $('show-controls').setAttribute('aria-controls', 'controls');
  if (focus) $(open ? 'hide-controls' : 'show-controls').focus({ preventScroll: true });
}
showControls(!compact.matches);
compact.addEventListener('change', () => showControls(!compact.matches));
mobile.addEventListener('change', resize);
$('show-controls').addEventListener('click', () => showControls(true, true));
$('hide-controls').addEventListener('click', () => showControls(false, true));
$('about').addEventListener('click', () => dialog.showModal());
$('close-about').addEventListener('click', () => dialog.close());
$('return').addEventListener('click', () => dialog.close());

const exit = document.createElement('button');
exit.className = 'icon-text exit-immersive';
exit.innerHTML = `${icon('compress')} 退出全屏`;
exit.hidden = true;
stage.append(exit);
let immersive = false;
function setImmersive(on) {
  immersive = on;
  document.body.classList.toggle('immersive', on);
  exit.hidden = !on;
  $('immersive-nav').hidden = !on;
  resize();
  (on ? exit : $('fullscreen')).focus({ preventScroll: true });
}
async function toggleFullscreen() {
  if (immersive) {
    if (document.fullscreenElement) await document.exitFullscreen();
    setImmersive(false);
    return;
  }
  setImmersive(true);
  try { await document.documentElement.requestFullscreen?.(); } catch { /* In-page immersive mode remains available. */ }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && immersive) setImmersive(false);
});
$('fullscreen').addEventListener('click', toggleFullscreen);
exit.addEventListener('click', toggleFullscreen);

function motionEnabled() {
  return motionOverride ?? !reduced.matches;
}
function updatePauseButtons() {
  const moving = motionEnabled();
  for (const id of ['pause', 'immersive-pause']) {
    $(id).ariaLabel = moving ? '暂停动画' : '继续动画';
    $(id).firstElementChild.innerHTML = icon(moving ? 'pause' : 'play');
  }
}
function togglePause() {
  motionOverride = !motionEnabled();
  lastFrame = null;
  updatePauseButtons();
  wake();
}
$('pause').addEventListener('click', togglePause);
$('immersive-pause').addEventListener('click', togglePause);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || dialog.open || event.target instanceof HTMLInputElement) return;
  if (event.key.toLowerCase() === 'f' || (event.key === 'Escape' && immersive)) {
    if (!event.repeat) toggleFullscreen();
  } else if (event.key.toLowerCase() === 'p') {
    if (!event.repeat) togglePause();
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    select(active + (event.key === 'ArrowRight' ? 1 : -1));
  }
});

function getPointer(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX - rect.left) / rect.width, 1 - (event.clientY - rect.top) / rect.height];
}
function attachPointers() {
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = getPointer(event);
    strokeStart = pointer;
    strokeEnd = pointer;
    drag = event.pointerId;
    canvas.setPointerCapture(drag);
    injection = [.035, .05];
    wake();
  });
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    const next = getPointer(event);
    if (!reduced.matches) cameraTarget = [(next[0] - .5) * .55, (.5 - next[1]) * .43];
    if (event.pointerId === drag) {
      if (!Math.hypot(...injection)) strokeStart = pointer;
      const delta = next.map((n, i) => Math.max(-.48, Math.min(.48, (n - pointer[i]) * 5.3)));
      injection = delta.map((d, i) => Math.max(-.64, Math.min(.64, injection[i] + d)));
      impulse = delta;
      strokeEnd = next;
      wake();
    }
    pointer = next;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (event.pointerId === drag) drag = null;
    });
  }
  canvas.addEventListener('pointerleave', () => { if (drag === null) cameraTarget = [0, 0]; });
}

function wake() {
  if (!frameId && renderer && !lost && !document.hidden) frameId = requestAnimationFrame(animate);
}

function resize() {
  const { clientWidth: width, clientHeight: height } = stage;
  const maxRatio = mobile.matches ? 1.35 : 1.65;
  const budget = mobile.matches ? 1050000 : 2940000;
  const ratio = Math.min(devicePixelRatio || 1, maxRatio, Math.sqrt(budget / (width * height))) * quality;
  renderer?.resize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
  wake();
}

function reportPerformance(now, elapsed, interactive) {
  if (!lastReport) lastReport = now;
  if (elapsed && elapsed < 2000) fpsAverage = fpsAverage * .91 + Math.min(elapsed, 120) * .09;
  frameAtReport++;
  const period = now - lastReport;
  if (period < 1000) return;
  $('fps').textContent = `${Math.round(frameAtReport * 1000 / period)} FPS`;
  frameAtReport = 0;
  lastReport = now;
  slowReports = fpsAverage > 26 ? slowReports + 1 : 0;
  headroom = !interactive && fpsAverage < 18.3 ? headroom + 1 : 0;
  if (slowReports >= 2 && quality > .58) {
    quality = Math.max(.58, quality - .12);
  } else if (headroom >= 6 && quality < .94) {
    quality = Math.min(.94, quality + .06);
  } else {
    return;
  }
  headroom = 0;
  slowReports = 0;
  resize();
}

function animate(now) {
  frameId = 0;
  const elapsed = lastFrame === null ? 16.7 : now - lastFrame;
  const dt = Math.min(.055, elapsed / 1000);
  lastFrame = now;
  const moving = motionEnabled();
  if (Math.hypot(...injection) > .001) fluidUntil = now + 2600;
  if (fluidUntil && now >= fluidUntil) {
    renderer.reset();
    impulse = [0, 0];
    fluidUntil = 0;
  }

  time += moving ? dt * settings.speed : 0;
  transitionAge = reduced.matches ? 1 : Math.min(1, transitionAge + Math.min(elapsed, 85) / 690);
  const t = transitionAge * transitionAge * (3 - 2 * transitionAge);
  weights = transitionStart.map((value, i) => value * (1 - t) + (i === active ? t : 0));
  if (moving) camera = camera.map((value, i) => value + (cameraTarget[i] - value) * (1 - Math.exp(-dt * 4.4)));
  impulse = impulse.map(value => value * Math.exp(-dt * 5.1));
  const { clientWidth: width, clientHeight: height } = stage;
  if (!width || !height) return;
  renderer.render({
    ...settings, ...layout(width, height, immersive), time, dt, quality,
    aspect: width / height, ratio: canvas.width / width,
    weights, camera, pointer, impulse, injection, strokeStart, strokeEnd,
  });
  injection = [0, 0];
  if (transitionAge === 1 && canvas.hasAttribute('aria-busy')) canvas.removeAttribute('aria-busy');
  if (capture) exportFrame();

  if (moving) {
    reportPerformance(now, elapsed, Boolean(fluidUntil));
  } else {
    const status = motionOverride === false ? '已暂停' : '静态';
    if ($('fps').textContent !== status) $('fps').textContent = status;
    frameAtReport = 0;
    lastReport = 0;
  }
  if (moving || fluidUntil || transitionAge < 1) wake();
  else lastFrame = null;
}
function stop() {
  cancelAnimationFrame(frameId);
  frameId = 0;
  lastFrame = null;
  frameAtReport = 0;
  lastReport = 0;
}
function start() {
  stop();
  wake();
}

function init() {
  try {
    renderer = createRenderer(canvas, mobile.matches);
  } catch (error) {
    console.warn('WebGL initialisation failed:', error.message);
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
  }
  renderer ??= createFallback(canvas);
  stage.dataset.renderer = renderer.type;
  $('renderer-info').textContent = renderer.type;
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    stop();
    capture = false;
    $('export').disabled = true;
    $('render-mode').textContent = '渲染已暂停';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    observer?.disconnect();
    renderer = null;
    lost = false;
    $('export').disabled = false;
    $('render-mode').textContent = 'LIVE RENDER';
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    init();
  });
  attachPointers();
  observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  start();
}
document.addEventListener('visibilitychange', start);
reduced.addEventListener('change', () => {
  if (reduced.matches) titleAnimation?.cancel();
  updatePauseButtons();
  wake();
});
updatePauseButtons();
select(0);
init();
