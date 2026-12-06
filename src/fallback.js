import { sceneColor } from './renderer.js';

export function createFallback(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const count = 3600;
  const data = Array.from({ length: count }, (_, i) => [
    i * 2.39996323, (i * .61803399) % 1,
  ]);
  function position(scene, a, n, time) {
    if (scene === 0) {
      const v = n * Math.PI * 2;
      const r = 1 + (.34 + .13 * Math.sin(a * 3 + time)) * Math.cos(v);
      return [r * Math.cos(a), r * Math.sin(a) * .79 + .22 * Math.sin(v)];
    }
    if (scene === 1) {
      const theta = a + n * 5 + time * (.1 + .25 * (1 - n));
      return [n * 1.55 * Math.cos(theta), n * 1.04 * Math.sin(theta)];
    }
    const theta = a + n * 1.43;
    const radius = n * (1.07 + .46 * Math.pow(.5 + .5 * Math.cos(8 * theta - 2.5 * n + time * .4), 2));
    return [radius * Math.cos(theta), radius * Math.sin(theta) * .87];
  }
  return {
    type: 'CANVAS 2D',
    resize(w, h) { canvas.width = w; canvas.height = h; },
    reset() {},
    render({ weights, center, scale, pointer, impulse, camera, time, density, glow, turbulence }) {
      const w = canvas.width, h = canvas.height;
      const cx = (center[0] * .5 + .5) * w, cy = (.5 - center[1] * .5) * h;
      ctx.fillStyle = '#080e10';
      ctx.fillRect(0, 0, w, h);
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * .52);
      const tone = sceneColor(weights, 1).map(c => Math.round(c * 255)).join(',');
      halo.addColorStop(0, `rgba(${tone},${.045 + .07 * glow})`);
      halo.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#63897816';
      ctx.beginPath();
      for (let x = w % 42 / 2; x < w; x += 42) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = h % 42 / 2; y < h; y += 42) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.fillStyle = `rgba(${tone},${.43 + glow * .32})`;
      const angle = -.26 + Math.sin(time * .3) * .11 + camera[0] * .22;
      const c = Math.cos(angle), s = Math.sin(angle);
      const project = (a, n) => {
        let x = 0, y = 0;
        for (let scene = 0; scene < weights.length; scene++) {
          if (!weights[scene]) continue;
          const [sx, sy] = position(scene, a, n, time);
          x += sx * weights[scene];
          y += sy * weights[scene];
        }
        const px = cx + (x * c - y * s) * h * scale * .5;
        const py = cy + (x * s + y * c) * h * scale * .5 + 3 * turbulence * Math.sin(a * 3 + time);
        const dx = px / w - pointer[0], dy = 1 - py / h - pointer[1];
        const weight = Math.exp(-45 * (dx * dx + dy * dy));
        return [px + impulse[0] * w * weight * .14, py - impulse[1] * h * weight * .14];
      };
      ctx.strokeStyle = `rgba(${tone},${.095 + .11 * glow})`;
      ctx.beginPath();
      for (let j = 1; j <= 29; j++) {
        const n = j / 30;
        ctx.moveTo(...project(0, n));
        for (let i = 1; i <= 150; i++) {
          ctx.lineTo(...project(i / 150 * Math.PI * 2, n));
        }
      }
      ctx.stroke();
      for (let i = 0; i < count * density; i++) {
        const [x, y] = project(...data[i]);
        const size = i % 29 === 0 ? 2.2 : 1.36;
        ctx.fillRect(x, y, size, size);
      }
    },
  };
}
