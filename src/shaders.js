export const quad = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const fragment = (body) => `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
${body}`;

export const field = fragment(`
uniform sampler2D velocity, pressure, divergence;
uniform vec2 texel, point, strokeStart, impulse;
uniform float dt, turbulence, aspect;
uniform int pass;
void main() {
  vec2 dx = vec2(texel.x, 0.), dy = vec2(0., texel.y);
  vec2 v = texture(velocity, uv).xy;
  if (pass == 0) {
    vec2 metric = vec2(aspect, 1.);
    vec2 segment = (point - strokeStart) * metric;
    vec2 delta = (uv - strokeStart) * metric;
    float along = clamp(dot(delta, segment) / max(dot(segment, segment), .00001), 0., 1.);
    vec2 offset = delta - along * segment;
    float brush = exp(-dot(offset, offset) * 225.) * mix(.49, 1., along);
    vec2 spin = vec2(-offset.y, offset.x / aspect);
    vec2 advected = texture(velocity, uv - v * dt).xy;
    color = vec4(advected * exp(-dt * 1.65) + (impulse + spin * length(impulse) * (2. + 9. * turbulence)) * brush, 0., 1.);
  } else if (pass == 1) {
    float div = texture(velocity, uv + dx).x - texture(velocity, uv - dx).x
              + texture(velocity, uv + dy).y - texture(velocity, uv - dy).y;
    color = vec4(div * .5, 0., 0., 1.);
  } else {
    float l = texture(pressure, uv - dx).x, r = texture(pressure, uv + dx).x;
    float b = texture(pressure, uv - dy).x, t = texture(pressure, uv + dy).x;
    // Account for the different physical cell widths in landscape and portrait.
    float horizontal = 1. / (aspect * aspect);
    if (pass == 2) {
      float projected = ((l + r) * horizontal + b + t - texture(divergence, uv).x) / (2. * horizontal + 2.);
      color = vec4(projected, 0., 0., 1.);
    } else {
      vec2 gradient = .5 * vec2((r - l) * horizontal, t - b);
      float edge = min(min(uv.x, uv.y), min(1.-uv.x, 1.-uv.y));
      color = vec4((v - gradient) * smoothstep(0., .025, edge), 0., 1.);
    }
  }
}`);

export const sculpture = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 parameter;
uniform float time, aspect, scale, turbulence, pixelRatio;
uniform vec3 sceneWeights;
uniform vec2 center, camera, pointer, impulse;
uniform sampler2D velocity;
uniform int mode;
uniform bool movingFluid;
out float brightness, tint;
const float TAU = 6.28318530718;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }

vec3 surface(int scene, vec2 param) {
  float u = param.x * TAU, v = param.y * TAU;
  float t = time;
  vec3 p;
  if (scene == 0) {
    // A toroidal sheet folds around a traveling internal wave.
    u += .065 * sin(v * 3. - t * .35) + .045 * sin(v * 7. + u * 5.);
    float ripple = sin(5. * u + 3. * v - .50 * t) * .030
                 + sin(8. * u - 5. * v + .61 * t) * .012;
    float tube = .40 + .147 * sin(u * 3. + t * .32) + .085 * cos(u * 2. - .30);
    float major = 1.00 + .126 * cos(3. * u - t * .24);
    float r = major + (tube + ripple * (1. + turbulence)) * cos(v);
    p = vec3(r * cos(u), r * sin(u) * .89, (tube + ripple) * sin(v)
             + .32 * sin(u * 2. + .43) + .17 * cos(3. * u - t * .31));
    p.yz = rot(.57) * p.yz;
    p.xy = rot(-.43) * p.xy;
  } else if (scene == 1) {
    // Differential rotation twists an accretion disk into a spiral.
    float f = param.y;
    float theta = u + 5.3 * pow(f, .74) + t * (.10 + .13 * (1. - f));
    float r = .24 + 1.36 * pow(f, 1.05) + .095 * sin(theta * 3. - f * 14.) * f;
    p = vec3(cos(theta) * r, sin(theta) * r, .16 * sin(3. * theta + f * 8. - t * .31) * f);
    p.z += .16 * exp(-f * 10.) * sin(u * 2. + t);
    p.yz = rot(.79) * p.yz;
    p.xy = rot(.33) * p.xy;
  } else {
    // A phyllotactic surface opens into eight pleated lobes.
    float f = param.y, a = u + f * 1.43;
    float petal = .5 + .5 * cos(8. * a - 2.5 * f + .25 * t);
    float r = f * (1.08 + .42 * pow(petal, 2.2));
    p = vec3(r * cos(a), r * sin(a), .65 * f * f * petal - .27 * sin(4. * f)
             + .11 * sin(a * 16. - 7. * f + .7 * t) * f);
    p.yz = rot(.59) * p.yz;
    p.xy = rot(-.15) * p.xy;
  }
  float wave = sin(7. * p.x + 3. * p.z - t) * sin(5. * p.y + t * .7);
  return p + normalize(p + .001) * wave * turbulence * .036;
}

void main() {
  vec3 p;
  float seed = hash(float(gl_VertexID) + 4.);
  if (mode == 2) {
    p = vec3(parameter * 2. - 1., seed * 2. - 1.);
    p.xy *= vec2(max(aspect, 1.) * 2.2, 1.7);
    p.x += .07 * sin(time * .19 + seed * TAU);
    p.y += .07 * cos(time * .20 + seed * TAU);
  } else {
    p = vec3(0.);
    if (sceneWeights.x > 0.) p += surface(0, parameter) * sceneWeights.x;
    if (sceneWeights.y > 0.) p += surface(1, parameter) * sceneWeights.y;
    if (sceneWeights.z > 0.) p += surface(2, parameter) * sceneWeights.z;
    if (mode == 1) {
      float spread = pow(seed, 3.) * .205;
      p += vec3(sin(seed * 834. + time), cos(seed * 631. + time * .8), sin(seed * 435.)) * spread;
    }
  }
  p.xz = rot(camera.x + .13 * sin(time * .28)) * p.xz;
  p.yz = rot(camera.y + .10 * cos(time * .33)) * p.yz;
  float perspective = 4.6 / (4.6 - p.z);
  vec2 screen = p.xy * vec2(scale / aspect, scale) * perspective + center;
  vec2 pos = screen * .5 + .5;
  vec2 flow = movingFluid ? texture(velocity, clamp(pos, 0., 1.)).xy : vec2(0.);
  vec2 distanceToPointer = (pos - pointer) * vec2(aspect, 1.);
  float brush = exp(-dot(distanceToPointer, distanceToPointer) * 34.);
  screen += flow * (1.00 + turbulence * 1.4) + impulse * brush * .12;
  gl_Position = vec4(screen, 0., 1.);
  float light = .5 + .5 * sin(3.4 * p.x - 2.6 * p.y + 1.17 * p.z - time * .58);
  float rim = smoothstep(-.65, .9, p.z);
  brightness = (.22 + .49 * light * light + .44 * rim) * (1. + brush * length(flow) * 6.);
  tint = .18 + .43 * rim + .29 * light;
  float shear = .5 + .5 * cos(parameter.x * 3. * TAU + parameter.y * 19. - time * .54);
  float arms = .59 + .63 * pow(shear, 3.) + .31 * exp(-parameter.y * 9.);
  brightness *= mix(1., arms, sceneWeights.y);
  brightness *= mix(1., .83 + .36 * smoothstep(.09, .94, parameter.y), sceneWeights.z);
  if (mode == 2) brightness = .09 + pow(seed, 3.) * .61;
  gl_PointSize = pixelRatio * (mode == 2 ? .8 + pow(seed, 10.) * 2.1 : 1.1 + pow(seed, 9.) * 2.15) * perspective;
}`;

export const light = `#version 300 es
precision highp float;
precision highp int;
in float brightness, tint;
uniform vec3 lowColor, highColor;
uniform int mode;
out vec4 color;
void main() {
  float intensity = mode == 0 ? .36 : .88;
  if (mode != 0) {
    float d = length(gl_PointCoord - .5) * 2.;
    intensity *= 1. - smoothstep(.12, 1., d);
  }
  color = vec4(mix(lowColor, highColor, tint) * intensity * brightness, 1.);
}`;

export const blur = fragment(`
uniform sampler2D image;
uniform vec2 direction;
void main() {
  vec3 c = texture(image, uv).rgb * .227027;
  c += (texture(image, uv + direction * 1.384615).rgb + texture(image, uv - direction * 1.384615).rgb) * .316216;
  c += (texture(image, uv + direction * 3.230769).rgb + texture(image, uv - direction * 3.230769).rgb) * .070270;
  color = vec4(c, 1.);
}`);

export const composite = fragment(`
uniform sampler2D image, bloom, velocity;
uniform vec2 center;
uniform float aspect, glow, time, pixelRatio;
uniform vec2 bloomTexel;
uniform bool movingFluid, wideBloom;
uniform vec3 lowColor;
float grid(vec2 p) {
  vec2 distanceToLine = abs(fract(p - .5) - .5) / max(fwidth(p), vec2(.0001));
  return 1. - min(min(distanceToLine.x, distanceToLine.y), 1.);
}
float random(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  vec2 p = (uv - .5 - center * .5) * vec2(aspect, 1.);
  float radius = length(p);
  float halo = exp(-dot(p, p) * 5.4);
  vec3 base = vec3(.023, .034, .038) + lowColor * (.035 * halo);
  float screenGrid = grid(gl_FragCoord.xy / (48. * pixelRatio));
  base += vec3(.013, .023, .024) * screenGrid * (.36 + .64 * halo);
  float floorHeight = max(.41 - uv.y, .001);
  vec2 ground = vec2(p.x / floorHeight, .42 / floorHeight);
  float floorGrid = grid(ground * 2.1) * smoothstep(.0, .23, floorHeight);
  base += lowColor * floorGrid * .047 * exp(-abs(p.x) * 1.45);
  float rings = grid(vec2(radius * 14.4, .5)) * halo * .009;
  base += lowColor * rings;
  vec3 fieldLight = vec3(0.);
  if (movingFluid) fieldLight = lowColor * min(.16, length(texture(velocity, uv).xy) * 1.1) * glow;
  vec3 art = texture(image, uv).rgb;
  vec3 haze = texture(bloom, uv).rgb;
  vec3 exposure = art * .98 + haze * (.34 + glow * 1.58);
  if (wideBloom && glow > .01) {
    vec2 flare = vec2(3.4, 1.4) * bloomTexel;
    vec3 scatter = texture(bloom, uv - vec2(flare.x, 0.)).rgb + texture(bloom, uv + vec2(flare.x, 0.)).rgb
                 + texture(bloom, uv - vec2(0., flare.y)).rgb + texture(bloom, uv + vec2(0., flare.y)).rgb;
    exposure += scatter * (.17 * glow);
  }
  vec3 lit = 1. - exp(-exposure);
  base += lit + fieldLight;
  float vignette = exp(-.60 * dot((uv - .5) * vec2(1.3, 1.), (uv - .5) * vec2(1.3, 1.)));
  float grain = (random(gl_FragCoord.xy + floor(time * 20.)) - .5) * .022;
  color = vec4(max(vec3(0.), base * vignette + grain), 1.);
}`);
