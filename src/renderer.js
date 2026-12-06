import * as shaders from './shaders.js';

export const palette = [
  [[.055, .41, .36], [.49, 1, .85]],
  [[.275, .11, .55], [.79, .64, 1]],
  [[.55, .22, .043], [1, .79, .41]],
];

export function layout(w, h, centered) {
  const aspect = w / h;
  if (centered) return { center: [0, 0], scale: Math.min(.54, aspect * .53) };
  if (w <= 720) return { center: [-.045, .28], scale: Math.min(.44, aspect * .50) };
  return { center: [.072, .025], scale: Math.min(.60, aspect * .25) };
}

function createProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  const compiled = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  compiled.forEach(shader => gl.deleteShader(shader));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

  const locations = new Map();
  return {
    program,
    use() { gl.useProgram(program); return this; },
    set(name, value, type = '1f') {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      const args = Array.isArray(value) ? value : [value];
      gl[`uniform${type}`](locations.get(name), ...args);
      return this;
    },
  };
}

function makeTarget(gl, width, height, float = false, linear = true) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('WebGL framebuffer unavailable');
  }
  return { texture, framebuffer, width, height };
}

function createMesh(gl, values) {
  const vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, count: values.length / 2 };
}

function wireCoordinates(columns, rings) {
  const values = [];
  for (let u = 0; u < columns; u++) {
    for (let v = 0; v < rings; v++) {
      values.push(u / columns, v / rings, (u + 1) / columns, v / rings);
      if (u % 2 === 0) values.push(u / columns, v / rings, u / columns, (v + 1) / rings);
    }
  }
  return values;
}

function randomCoordinates(count, seed) {
  const values = new Float32Array(count * 2);
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values[i] = seed / 4294967296;
  }
  return values;
}

function mixColor(a, b, t) {
  return a.map((component, i) => component + (b[i] - component) * t);
}

function createFluid(gl, program, size, iterations, bind, target, draw) {
  const texel = [1 / size, 1 / size];
  const smooth = Boolean(gl.getExtension('OES_texture_float_linear'));
  let read = makeTarget(gl, size, size, true, smooth);
  let write = makeTarget(gl, size, size, true, smooth);
  let pressure = makeTarget(gl, size, size, true, false);
  let nextPressure = makeTarget(gl, size, size, true, false);
  const divergence = makeTarget(gl, size, size, true, false);
  let remaining = 0;
  return {
    get texture() { return read; },
    get active() { return remaining > 0; },
    clear() {
      for (const buffer of [read, write, pressure, nextPressure, divergence]) {
        target(buffer);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      remaining = 0;
    },
    step(state) {
      const { dt, aspect, pointer, injection, turbulence } = state;
      if (Math.hypot(...injection) > .001) remaining = 2.5;
      if (remaining <= 0 || dt <= 0) return;
      remaining -= dt;
      if (remaining <= 0) {
        this.clear();
        return;
      }
      program.use().set('velocity', 0, '1i').set('pressure', 1, '1i').set('divergence', 2, '1i')
        .set('texel', texel, '2f').set('point', pointer, '2f').set('impulse', injection, '2f')
        .set('aspect', aspect).set('dt', dt).set('turbulence', turbulence);
      bind(2, null);
      bind(1, null);
      bind(0, read);
      target(write);
      program.set('pass', 0, '1i');
      draw();
      [read, write] = [write, read];
      bind(0, read);
      target(divergence);
      program.set('pass', 1, '1i');
      draw();

      bind(2, divergence);
      program.set('pass', 2, '1i');
      for (let i = 0; i < iterations; i++) {
        bind(1, pressure);
        target(nextPressure);
        draw();
        [pressure, nextPressure] = [nextPressure, pressure];
      }
      bind(1, pressure);
      target(write);
      program.set('pass', 3, '1i');
      draw();
      [read, write] = [write, read];
    },
  };
}

export function createRenderer(canvas, mobile) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: mobile ? 'low-power' : 'high-performance' });
  if (!gl) return null;
  const vertex = shaders.sculpture.replace('in vec2 parameter;', 'layout(location = 0) in vec2 parameter;');
  const artwork = createProgram(gl, vertex, shaders.light);
  const blur = createProgram(gl, shaders.quad, shaders.blur);
  const composite = createProgram(gl, shaders.quad, shaders.composite);
  const lines = createMesh(gl, wireCoordinates(mobile ? 154 : 208, mobile ? 49 : 68));
  const lightLines = createMesh(gl, wireCoordinates(mobile ? 116 : 148, mobile ? 37 : 48));
  const points = createMesh(gl, randomCoordinates(mobile ? 11500 : 28900, 7179));
  const stars = createMesh(gl, randomCoordinates(mobile ? 450 : 1250, 2001));
  const quad = gl.createVertexArray();
  let image, bloomA, bloomB;

  function bind(unit, buffer) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, buffer?.texture ?? null);
  }
  function target(buffer) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer?.framebuffer ?? null);
    gl.viewport(0, 0, buffer?.width ?? canvas.width, buffer?.height ?? canvas.height);
  }
  function drawQuad() {
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const fluid = gl.getExtension('EXT_color_buffer_float')
    ? createFluid(gl, createProgram(gl, shaders.quad, shaders.field), mobile ? 64 : 128, mobile ? 6 : 12, bind, target, drawQuad)
    : null;
  const empty = fluid ? null : makeTarget(gl, 1, 1);
  gl.clearColor(0, 0, 0, 1);
  gl.blendFunc(gl.ONE, gl.ONE);
  function resize(width, height) {
    if (image && width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    for (const buffer of [image, bloomA, bloomB]) {
      if (!buffer) continue;
      gl.deleteFramebuffer(buffer.framebuffer);
      gl.deleteTexture(buffer.texture);
    }
    image = makeTarget(gl, width, height);
    const bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
    bloomA = makeTarget(gl, bw, bh);
    bloomB = makeTarget(gl, bw, bh);
  }
  return {
    type: fluid ? 'GPU / WEBGL 2' : 'GPU / PARTICLES',
    resize,
    reset() { fluid?.clear(); },
    render(state) {
      const { time, aspect, scale, center, camera, pointer, impulse, ratio, from, to, morph, turbulence, density, glow, quality } = state;
      const lowColor = mixColor(palette[from][0], palette[to][0], morph);
      const highColor = mixColor(palette[from][1], palette[to][1], morph);
      fluid?.step(state);
      const flow = fluid?.texture ?? empty;
      const moving = Number(fluid?.active ?? false);
      target(image);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      bind(0, flow);
      artwork.use().set('velocity', 0, '1i').set('movingFluid', moving, '1i').set('time', time).set('aspect', aspect).set('scale', scale)
        .set('center', center, '2f').set('camera', camera, '2f').set('pointer', pointer, '2f').set('impulse', impulse, '2f')
        .set('pixelRatio', ratio).set('fromScene', from, '1i').set('toScene', to, '1i').set('morph', morph)
        .set('lowColor', lowColor, '3f').set('highColor', highColor, '3f').set('turbulence', turbulence);
      artwork.set('mode', 2, '1i');
      gl.bindVertexArray(stars.vao);
      gl.drawArrays(gl.POINTS, 0, stars.count);
      artwork.set('mode', 0, '1i');
      const wire = quality < .76 ? lightLines : lines;
      gl.bindVertexArray(wire.vao);
      gl.drawArrays(gl.LINES, 0, wire.count);
      artwork.set('mode', 1, '1i');
      gl.bindVertexArray(points.vao);
      gl.drawArrays(gl.POINTS, 0, Math.floor(points.count * density * (quality < .76 ? .72 : 1)));
      gl.disable(gl.BLEND);

      blur.use().set('image', 0, '1i');
      target(bloomA);
      bind(0, image);
      blur.set('direction', [.68 / bloomA.width, 0], '2f');
      drawQuad();
      target(bloomB);
      bind(0, bloomA);
      blur.set('direction', [0, .68 / bloomA.height], '2f');
      drawQuad();

      target(null);
      bind(0, image);
      bind(1, bloomB);
      bind(2, flow);
      composite.use().set('image', 0, '1i').set('bloom', 1, '1i').set('velocity', 2, '1i')
        .set('movingFluid', moving, '1i').set('center', center, '2f').set('aspect', aspect).set('glow', glow).set('time', time).set('lowColor', lowColor, '3f');
      drawQuad();
    },
  };
}
