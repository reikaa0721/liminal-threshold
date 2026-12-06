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
const mobile = matchMedia('(max-width: 720px), (pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector('.stage');
const dialog = $('about-dialog');
let canvas = $('art');
let renderer, observer;
let active = 0, from = 0, to = 0, progress = 1;
let time = 0, lastFrame = null, frameId = 0, quality = .92, fpsAverage = 0, qualitySamples = 0;
let frameAtReport = 0, lastReport = 0;
let camera = [0, 0], cameraTarget = [0, 0], pointer = [-2, -2], impulse = [0, 0], injection = [0, 0];
let drag = null, toastTimeout, capture = false, lost = false;
let dirty = true, fluidUntil = 0;
const settings = { ...defaults };

function label(index) { return String(index + 1).padStart(2, '0'); }
$('scene-list').innerHTML = scenes.map((scene, i) => `
  <button class="scene-card" type="button" data-scene="${i}" aria-pressed="${i === 0}">
    <img src="/${scene.slug}.webp" alt="" width="108" height="74"><span class="card-label"><b>${scene.title}</b><small>${scene.cn}</small></span><span class="card-index mono">${label(i)}</span>
  </button>`).join('');
const sceneCards = [...document.querySelectorAll('.scene-card')];

function select(index) {
  active = ((index % scenes.length) + scenes.length) % scenes.length;
  const scene = scenes[active];
  dirty = true;
  document.documentElement.style.setProperty('--accent', scene.accent);
  document.body.dataset.scene = scene.slug;
  $('exhibit-index').textContent = `场景 ${label(active)} / 03`;
  $('exhibit-title').replaceChildren(scene.lines[0], document.createElement('br'), scene.lines[1]);
  $('exhibit-title').classList.toggle('long-title', active === 1);
  $('exhibit-cn').textContent = scene.cn;
  $('exhibit-copy').textContent = scene.copy;
  $('page-number').innerHTML = `${label(active)} <i>/</i> 03`;
  sceneCards.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
}
sceneCards.forEach((button, i) => button.addEventListener('click', () => select(i)));
$('previous').addEventListener('click', () => select(active - 1));
$('next').addEventListener('click', () => select(active + 1));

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
  dirty = true;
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
  dirty = true;
  fluidUntil = 0;
  showToast('参数已重置');
});
$('export').addEventListener('click', () => {
  if (capture || lost) return;
  capture = true;
  $('export').disabled = true;
});
function exportFrame() {
  const filename = `liminal-${scenes[to].slug}-${Date.now()}.png`;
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
  if (focus) $(open ? 'hide-controls' : 'show-controls').focus();
}
showControls(!mobile.matches);
mobile.addEventListener('change', () => showControls(!mobile.matches));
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
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || dialog.open || event.target instanceof HTMLInputElement) return;
  if (event.key.toLowerCase() === 'f' || (event.key === 'Escape' && immersive)) {
    if (!event.repeat) toggleFullscreen();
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
    drag = event.pointerId;
    canvas.setPointerCapture(drag);
    injection = [.035, .05];
  });
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    const next = getPointer(event);
    if (!reduced.matches) cameraTarget = [(next[0] - .5) * .55, (.5 - next[1]) * .43];
    if (event.pointerId === drag) {
      const delta = next.map((n, i) => Math.max(-.48, Math.min(.48, (n - pointer[i]) * 5.3)));
      injection = delta.map((d, i) => Math.max(-.64, Math.min(.64, injection[i] + d)));
      impulse = delta;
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

function resize() {
  const { width, height } = stage.getBoundingClientRect();
  dirty = true;
  const ratio = Math.min(devicePixelRatio || 1, mobile.matches ? 1.35 : 1.65) * quality;
  renderer?.resize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
}
function animate(now) {
  frameId = requestAnimationFrame(animate);
  const elapsed = lastFrame === null ? 0 : now - lastFrame;
  const dt = Math.min(.037, elapsed / 1000);
  lastFrame = now;
  const motion = reduced.matches ? 0 : 1;
  if (Math.hypot(...injection) > .001) fluidUntil = now + 2600;
  if (!motion && fluidUntil && now > fluidUntil) {
    renderer.reset();
    impulse = [0, 0];
    fluidUntil = 0;
    dirty = true;
  }
  if (!motion && !dirty && !capture && now > fluidUntil) {
    $('fps').textContent = '静态';
    lastReport = 0;
    frameAtReport = 0;
    return;
  }
  dirty = false;
  time += dt * settings.speed * motion;
  if (progress === 1 && active !== to) {
    from = to;
    to = active;
    progress = motion ? 0 : 1;
  }
  progress = Math.min(1, progress + dt * 1.55);
  const morph = progress * progress * (3 - 2 * progress);
  camera = camera.map((v, i) => v + (cameraTarget[i] * motion - v) * (1 - Math.exp(-dt * 4.4)));
  impulse = impulse.map(value => value * Math.exp(-dt * 5.1));
  const { clientWidth: width, clientHeight: height } = stage;
  if (!width || !height) return;
  renderer.render({
    ...settings, ...layout(width, height, immersive), time, dt, quality,
    aspect: width / height, ratio: canvas.width / width,
    from, to, morph, camera, pointer, impulse, injection,
  });
  injection = [0, 0];
  if (capture) exportFrame();

  if (elapsed && elapsed < 1000) {
    fpsAverage = fpsAverage * .94 + Math.min(elapsed, 90) * .06;
    qualitySamples++;
  }
  frameAtReport++;
  if (now - lastReport > 1100) {
    $('fps').textContent = lastReport ? `${Math.round(frameAtReport * 1000 / (now - lastReport))} FPS` : '— FPS';
    frameAtReport = 0;
    lastReport = now;
    if (qualitySamples > 15 && fpsAverage > 24 && quality > .60 && !reduced.matches) {
      quality = Math.max(.60, quality - .12);
      qualitySamples = 0;
      resize();
    }
  }
}
function stop() {
  cancelAnimationFrame(frameId);
  lastFrame = null;
  frameAtReport = 0;
  lastReport = 0;
}
function start() {
  stop();
  if (!document.hidden && !lost && renderer) frameId = requestAnimationFrame(animate);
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
  if (reduced.matches) progress = 1;
  dirty = true;
});
select(0);
init();
