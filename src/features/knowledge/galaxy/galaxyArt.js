import { CanvasTexture, NoColorSpace, SRGBColorSpace } from 'three'

// The look of the galaxy: small shaders and textures painted on a canvas once.
// Nothing is downloaded, and every colour is written in plain sRGB, so a star
// shows exactly the hex its group was given.

export function rgbOf(hex) {
  const value = Number.parseInt(String(hex).replace('#', ''), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

export function fractionOf(text) {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return (hash >>> 0) / 4294967296
}

// ---------- Stars ----------
// aEmphasis: 0 normal, 1 faded, 2 lit (a match, a neighbour, under the pointer), 3 chosen.
// aFresh: 1 for a star changed since the last visit; it burns warm gold.

export const starVertex = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;
attribute float aEmphasis;
attribute float aFresh;
uniform float uTime;
uniform float uScale;
uniform float uDpr;
varying vec3 vColor;
varying float vAlpha;
varying float vFresh;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float twinkle = 0.8 + 0.2 * sin(uTime * (0.9 + aPhase) + aPhase * 6.2831);
  float grow = (aEmphasis > 2.5 ? 1.9 : aEmphasis > 1.5 ? 1.35 : 1.0) * (1.0 + aFresh * 0.18);
  // Far away a star is a few pixels of white core; a new one keeps enough
  // size and warmth to still read as gold.
  gl_PointSize = clamp(aSize * 2.1 * grow * uScale / -mv.z, (4.5 + aFresh * 3.5) * uDpr, 96.0 * uDpr);
  vColor = mix(aColor, vec3(1.0, 0.74, 0.36), aFresh * 0.9);
  vFresh = aFresh;
  float faded = aEmphasis > 0.5 && aEmphasis < 1.5 ? 0.2 : 1.0;
  vAlpha = faded * (aEmphasis > 1.5 ? 1.0 : twinkle);
  gl_Position = projectionMatrix * mv;
}
`

export const starFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vFresh;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float core = exp(-d * 30.0);
  float glow = exp(-d * 5.5) * (0.55 + vFresh * 0.35);
  float flare = (exp(-abs(p.x) * 34.0) + exp(-abs(p.y) * 34.0)) * exp(-d * 2.5) * 0.22;
  float alpha = (core + glow + flare) * vAlpha;
  vec3 hot = mix(vec3(1.0), vec3(1.0, 0.88, 0.66), vFresh);
  gl_FragColor = vec4(mix(vColor, hot, clamp(core * 1.3, 0.0, 1.0)), alpha);
}
`

// ---------- The sky behind everything ----------
// Background stars drawn at a fixed pixel size, as stars this far away would
// be. uPointer nudges the near shell more than the far one (aDepth), so a
// moving mouse gives a little depth on a desktop.

export const skyVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
attribute float aDepth;
uniform float uDpr;
uniform vec2 uPointer;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xy += uPointer * (1.0 - aDepth) * -mv.z * 0.012;
  gl_PointSize = aSize * uDpr;
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}
`

export const skyFragment = /* glsl */ `
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, exp(-d * 4.0));
}
`

// ---------- Planets: one per group, at the heart of its system ----------
// One instanced draw for every planet. Each samples its own row of a painted
// atlas (aRow), turns slowly (aSpin), is lit from the core at the origin and
// has a thin atmosphere at its rim in the group's colour.

export const planetVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aRow;
attribute float aSpin;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vCenter;
varying vec3 vColor;
varying float vRow;
varying float vSpin;
void main() {
  mat4 place = modelMatrix * instanceMatrix;
  vec4 world = place * vec4(position, 1.0);
  vCenter = (place * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vNormal = normalize(world.xyz - vCenter);
  vWorld = world.xyz;
  vUv = uv;
  vColor = aColor;
  vRow = aRow;
  vSpin = aSpin;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const planetFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uRows;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vCenter;
varying vec3 vColor;
varying float vRow;
varying float vSpin;
void main() {
  float u = fract(vUv.x + uTime * vSpin);
  float v = (vRow + clamp(vUv.y, 0.02, 0.98)) / uRows;
  float tone = texture2D(uMap, vec2(u, v)).r;
  vec3 light = normalize(-vCenter);
  float facing = dot(vNormal, light);
  float day = smoothstep(-0.12, 0.9, facing);
  vec3 eye = normalize(cameraPosition - vWorld);
  float rim = pow(1.0 - max(dot(vNormal, eye), 0.0), 2.6);
  // The group's colour carries the whole surface; the painted tone only
  // shades it, so the planet still reads as Notes blue or Habits green.
  vec3 surface = vColor * mix(0.32, 1.12, tone) + vec3(0.1) * tone;
  vec3 air = mix(vColor, vec3(1.0), 0.45);
  // The core is the key light; a soft fill from the viewer keeps the night
  // side a deep tone of the planet's colour instead of a black hole of its own.
  float fill = max(dot(vNormal, eye), 0.0);
  vec3 color = surface * (0.06 + 0.9 * day + 0.5 * fill) + air * rim * (0.35 + 0.65 * day);
  gl_FragColor = vec4(color, 1.0);
}
`

// Rings round some planets: bands of dust, lit a little, seen through.
export const planetRingVertex = /* glsl */ `
attribute vec3 aColor;
varying vec2 vPoint;
varying vec3 vColor;
void main() {
  vPoint = position.xz;
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

export const planetRingFragment = /* glsl */ `
uniform float uInner;
uniform float uOuter;
varying vec2 vPoint;
varying vec3 vColor;
void main() {
  float t = (length(vPoint) - uInner) / (uOuter - uInner);
  if (t < 0.0 || t > 1.0) discard;
  float bands = 0.55 + 0.25 * sin(t * 38.0) + 0.2 * sin(t * 91.0 + 1.3);
  float edge = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.82, t);
  float gap = 1.0 - 0.8 * exp(-pow((t - 0.62) / 0.035, 2.0));
  gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.5) * 0.85, bands * edge * gap * 0.42);
}
`

// A soft glow round each planet, so even a planet a few pixels wide reads
// from across the galaxy.
export const planetHaloVertex = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
uniform float uScale;
uniform float uDpr;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / -mv.z, 14.0 * uDpr, 420.0 * uDpr);
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}
`

export const planetHaloFragment = /* glsl */ `
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, exp(-d * 5.0) * 0.34);
}
`

// ---------- Shooting stars ----------
// One streak at a time. uStart and uDir place it; uAge runs 0 to 1 over its
// short life. aLag spreads the points of the trail behind the head.

export const shootingVertex = /* glsl */ `
attribute float aLag;
uniform vec3 uStart;
uniform vec3 uDir;
uniform float uAge;
uniform float uDpr;
varying float vAlpha;
void main() {
  float travel = uAge - aLag * 0.16;
  vec4 mv = modelViewMatrix * vec4(uStart + uDir * travel, 1.0);
  float life = smoothstep(0.0, 0.12, uAge) * smoothstep(1.0, 0.7, uAge);
  float fade = 1.0 - aLag;
  gl_PointSize = mix(0.8, 2.6, fade) * uDpr;
  vAlpha = life * fade * fade * step(0.0, travel) * step(uAge, 1.0);
  gl_Position = projectionMatrix * mv;
}
`

export const shootingFragment = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), exp(-d * 3.0) * vAlpha);
}
`

// ---------- Discovery: a gold ripple round each new star, once ----------

export const rippleVertex = /* glsl */ `
attribute float aDelay;
attribute float aSize;
uniform float uTime;
uniform float uScale;
uniform float uDpr;
varying float vT;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vT = (uTime - aDelay) / 1.6;
  float grow = mix(1.0, 5.5, clamp(vT, 0.0, 1.0));
  gl_PointSize = clamp((aSize * 1.6 + 0.8) * grow * uScale / -mv.z, 6.0 * uDpr, 260.0 * uDpr);
  gl_Position = projectionMatrix * mv;
}
`

export const rippleFragment = /* glsl */ `
varying float vT;
void main() {
  if (vT < 0.0 || vT > 1.0) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float ring = exp(-pow((r - 0.82) / 0.07, 2.0));
  float fill = exp(-r * r * 6.0) * 0.35 * (1.0 - vT);
  gl_FragColor = vec4(1.0, 0.8, 0.45, (ring + fill) * (1.0 - vT) * 0.9);
}
`

// ---------- Beads of light along the links ----------
// One point per link, sliding from one end to the other and fading in and
// out at the stars. aLit marks links of the chosen star; uFocus dims the rest.

export const beadVertex = /* glsl */ `
attribute vec3 aTo;
attribute vec3 aColor;
attribute vec2 aRun;
attribute float aLit;
uniform float uTime;
uniform float uScale;
uniform float uDpr;
uniform float uFocus;
uniform float uQuiet;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float t = fract(aRun.x + uTime * aRun.y);
  vec4 mv = modelViewMatrix * vec4(mix(position, aTo, t), 1.0);
  float lit = mix(1.0, mix(0.18, 1.6, aLit), uFocus);
  gl_PointSize = clamp(0.42 * (1.0 + aLit * uFocus * 0.5) * uScale / -mv.z, 1.6 * uDpr, 9.0 * uDpr);
  vColor = mix(aColor, vec3(1.0), 0.45);
  vAlpha = sin(t * 3.14159) * 0.75 * lit * mix(1.0, 0.25, uQuiet);
  gl_Position = projectionMatrix * mv;
}
`

export const beadFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, (exp(-d * 9.0) + exp(-d * 3.0) * 0.3) * vAlpha);
}
`

// ---------- Comets ----------
// Each comet is a row of points along its ellipse: aLag 0 is the head, 1 the
// far end of the tail, which thins and fades behind it. The same orbits as
// cometOrbits() in galaxyInsights.js. aShape: major, minor, tail length, tilt.
// aTurn: spin about the vertical, speed, phase.

export const cometVertex = /* glsl */ `
attribute vec4 aShape;
attribute vec3 aTurn;
attribute float aLag;
uniform float uTime;
uniform float uScale;
uniform float uDpr;
varying float vAlpha;
varying float vHead;
void main() {
  float angle = aTurn.z + uTime * aTurn.y - aLag * aShape.z;
  float x = cos(angle) * aShape.x;
  float z = sin(angle) * aShape.y;
  vec3 tilted = vec3(x, z * sin(aShape.w), z * cos(aShape.w));
  float c = cos(aTurn.x);
  float s = sin(aTurn.x);
  vec3 world = vec3(tilted.x * c - tilted.z * s, tilted.y, tilted.x * s + tilted.z * c);
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  float fade = 1.0 - aLag;
  gl_PointSize = clamp(mix(0.25, 1.5, fade * fade) * uScale / -mv.z, 1.0 * uDpr, 14.0 * uDpr);
  vAlpha = fade * fade * 0.7;
  vHead = 1.0 - step(0.001, aLag);
  gl_Position = projectionMatrix * mv;
}
`

export const cometFragment = /* glsl */ `
varying float vAlpha;
varying float vHead;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float glow = exp(-d * 4.0) * 0.6 + exp(-d * 22.0) * vHead * 1.4;
  gl_FragColor = vec4(mix(vec3(0.62, 0.78, 1.0), vec3(1.0), vHead), glow * vAlpha);
}
`

// ---------- Moons: a note's headings orbiting its star ----------
// The same orbit as moonPoint() in galaxyInsights.js. aOrbit: radius, speed,
// phase, tilt. aLit: 1 for the moons of the chosen star.

export const moonVertex = /* glsl */ `
attribute vec4 aOrbit;
attribute vec3 aColor;
attribute float aLit;
uniform float uTime;
uniform float uScale;
uniform float uDpr;
uniform float uFocus;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float angle = aOrbit.z + uTime * aOrbit.y;
  float z = sin(angle) * aOrbit.x;
  vec3 world = position + vec3(cos(angle) * aOrbit.x, z * sin(aOrbit.w), z * cos(aOrbit.w));
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  float lit = mix(0.55, mix(0.2, 1.0, aLit), uFocus);
  gl_PointSize = clamp((0.38 + aLit * uFocus * 0.3) * uScale / -mv.z, 1.5 * uDpr, 12.0 * uDpr);
  vColor = mix(aColor, vec3(0.9, 0.94, 1.0), 0.6);
  vAlpha = lit;
  gl_Position = projectionMatrix * mv;
}
`

export const moonFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, (exp(-d * 7.0) + exp(-d * 2.5) * 0.25) * vAlpha);
}
`

// ---------- Background dust ----------

export const dustVertex = /* glsl */ `
attribute float aSize;
attribute float aTint;
uniform float uScale;
uniform float uDpr;
uniform vec3 uInner;
uniform vec3 uOuter;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * 0.2 * uScale / -mv.z, 1.0 * uDpr, 4.0 * uDpr);
  vColor = mix(uOuter, uInner, aTint);
  vAlpha = 0.1 + 0.32 * aTint;
  gl_Position = projectionMatrix * mv;
}
`

export const dustFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, exp(-d * 3.5) * vAlpha);
}
`

// ---------- The core: a black hole with a cool, glowing disk ----------

const noise = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`

export const diskVertex = /* glsl */ `
varying vec2 vPoint;
void main() {
  vPoint = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const diskFragment = /* glsl */ `
uniform float uTime;
uniform float uInner;
uniform float uOuter;
varying vec2 vPoint;
${noise}
void main() {
  float r = length(vPoint);
  float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
  // Inner rings turn faster, as matter does near a black hole.
  float turn = atan(vPoint.y, vPoint.x) + uTime * 0.32 / (0.25 + t);
  vec2 q = vec2(cos(turn), sin(turn)) * (1.5 + t * 5.0);
  float bands = noise(q * 1.6 + t * 9.0) * 0.6 + noise(q * 4.2 - t * 17.0) * 0.4;
  float falloff = pow(1.0 - t, 1.7) * smoothstep(0.0, 0.05, t);
  float beam = 0.78 + 0.3 * sin(atan(vPoint.y, vPoint.x));
  float intensity = falloff * (0.5 + 0.85 * bands) * beam;
  vec3 color = mix(vec3(1.0, 0.98, 0.95), vec3(0.78, 0.86, 0.96), smoothstep(0.0, 0.3, t));
  color = mix(color, vec3(0.42, 0.5, 0.62), smoothstep(0.3, 1.0, t));
  gl_FragColor = vec4(color, clamp(intensity * 1.5, 0.0, 1.0));
}
`

export const haloVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Always faces the camera: the thin photon ring, the far side of the disk
// bent over and under the hole, and a soft halo.
export const haloFragment = /* glsl */ `
uniform float uTime;
uniform float uReach;
uniform float uHorizon;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * uReach;
  float r = length(p);
  float ring = exp(-pow((r - uHorizon * 1.08) / 0.11, 2.0)) * 1.15;
  float side = pow(abs(p.y) / max(r, 0.001), 1.4);
  float arc = exp(-pow((r - uHorizon * 1.5) / (uHorizon * 0.42), 2.0)) * side * (0.5 + 0.08 * sin(uTime * 0.7));
  float halo = exp(-r / uHorizon * 0.55) * 0.3;
  float alpha = clamp(ring + arc + halo, 0.0, 1.0) * smoothstep(uReach, uReach * 0.7, r);
  vec3 color = mix(vec3(0.72, 0.8, 0.92), vec3(1.0), clamp(ring, 0.0, 1.0));
  gl_FragColor = vec4(color, alpha);
}
`

// ---------- Painted textures ----------

function paint(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  draw(canvas.getContext('2d'), size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

// A round, soft glow.
export function glowTexture() {
  return paint(128, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)')
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.08)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  })
}

// A cloud of overlapping soft blobs, the same every time.
export function cloudTexture() {
  return paint(256, (context, size) => {
    let seed = 7
    const next = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    context.globalCompositeOperation = 'lighter'
    for (let index = 0; index < 34; index++) {
      const angle = next() * Math.PI * 2
      const distance = next() * size * 0.26
      const x = size / 2 + Math.cos(angle) * distance
      const y = size / 2 + Math.sin(angle) * distance * 0.8
      const radius = size * (0.08 + next() * 0.2)
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
      gradient.addColorStop(0, `rgba(255,255,255,${0.05 + next() * 0.07})`)
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      context.fillStyle = gradient
      context.fillRect(0, 0, size, size)
    }
  })
}

// A thin ring, for the chosen star and for notes marked urgent.
export function ringTexture() {
  return paint(128, (context, size) => {
    context.strokeStyle = 'rgba(255,255,255,0.95)'
    context.lineWidth = size * 0.035
    context.beginPath()
    context.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2)
    context.stroke()
    context.strokeStyle = 'rgba(255,255,255,0.25)'
    context.lineWidth = size * 0.1
    context.beginPath()
    context.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2)
    context.stroke()
  })
}

// ---------- The planets' surfaces ----------
// One row per planet, painted in grey (colour comes from the group in the
// shader). Every pattern repeats exactly across the width, so the turning
// planet has no seam.

const ROW_W = 256
const ROW_H = 128

function wave(x, y, seed, octaves) {
  let total = 0
  let amp = 1
  let sum = 0
  for (let octave = 0; octave < octaves; octave++) {
    const k = 1 + octave * 2
    const a = seed * 17.3 + octave * 3.1
    total += amp * Math.sin(2 * Math.PI * k * x + Math.sin(y * (5 + octave * 4) + a) * 1.4 + a)
      * Math.cos(y * (3 + octave * 6) + a * 0.7)
    sum += amp
    amp *= 0.55
  }
  return total / sum
}

function paintRow(context, row, look) {
  const image = context.createImageData(ROW_W, ROW_H)
  const { kind, seed } = look
  for (let py = 0; py < ROW_H; py++) {
    const y = py / ROW_H
    const lat = (y - 0.5) * Math.PI
    for (let px = 0; px < ROW_W; px++) {
      const x = px / ROW_W
      let tone
      if (kind === 'gas' || kind === 'storm') {
        const swirl = wave(x, y * 6, seed, 3) * (kind === 'storm' ? 0.5 : 0.25)
        tone = 0.5 + 0.28 * Math.sin(y * (kind === 'storm' ? 22 : 34) + swirl * 3 + seed * 9) + 0.18 * wave(x, y * 14, seed + 1, 2)
      } else if (kind === 'rock') {
        tone = 0.46 + 0.3 * wave(x, y * 4, seed, 4) + 0.12 * wave(x * 1, y * 16, seed + 2, 2)
      } else {
        tone = 0.72 + 0.12 * wave(x, y * 3, seed, 3) + 0.25 * Math.pow(Math.abs(Math.sin(lat)), 6)
      }
      const at = (py * ROW_W + px) * 4
      const value = Math.max(0, Math.min(255, tone * 255))
      image.data[at] = value
      image.data[at + 1] = value
      image.data[at + 2] = value
      image.data[at + 3] = 255
    }
  }
  context.putImageData(image, 0, (look.rows - 1 - row) * ROW_H)
  // Craters on rocky worlds, and one great storm on the stormy ones, drawn
  // three times across so they wrap round the seam.
  let state = Math.floor(seed * 2147483646) + 1
  const next = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  const top = (look.rows - 1 - row) * ROW_H
  const spots = kind === 'rock' ? 26 : kind === 'storm' ? 1 : 0
  for (let index = 0; index < spots; index++) {
    const x = next() * ROW_W
    const y = top + ROW_H * (0.2 + next() * 0.6)
    const radius = kind === 'storm' ? 12 : 2 + Math.pow(next(), 2) * 9
    ;[-ROW_W, 0, ROW_W].forEach((shift) => {
      const gradient = context.createRadialGradient(x + shift, y, 0, x + shift, y, radius)
      if (kind === 'storm') {
        gradient.addColorStop(0, 'rgba(255,255,255,0.75)')
        gradient.addColorStop(0.6, 'rgba(200,200,200,0.35)')
        gradient.addColorStop(1, 'rgba(255,255,255,0)')
      } else {
        gradient.addColorStop(0, 'rgba(0,0,0,0.45)')
        gradient.addColorStop(0.75, 'rgba(0,0,0,0.2)')
        gradient.addColorStop(0.9, 'rgba(255,255,255,0.25)')
        gradient.addColorStop(1, 'rgba(255,255,255,0)')
      }
      context.save()
      context.beginPath()
      context.rect(0, top, ROW_W, ROW_H)
      context.clip()
      context.fillStyle = gradient
      context.fillRect(x + shift - radius, y - radius, radius * 2, radius * 2)
      context.restore()
    })
  }
}

// looks: [{ kind, seed }] in planet order; row 0 is the first planet.
export function planetAtlas(looks) {
  const rows = Math.max(1, looks.length)
  const canvas = document.createElement('canvas')
  canvas.width = ROW_W
  canvas.height = ROW_H * rows
  const context = canvas.getContext('2d')
  looks.forEach((look, row) => paintRow(context, row, { ...look, rows }))
  const texture = new CanvasTexture(canvas)
  // The atlas holds tones, not colours.
  texture.colorSpace = NoColorSpace
  return texture
}
