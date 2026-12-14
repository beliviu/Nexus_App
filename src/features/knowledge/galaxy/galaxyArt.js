import { CanvasTexture, SRGBColorSpace } from 'three'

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
  vAlpha = 0.22 + 0.5 * aTint;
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
  vec3 color = mix(vec3(1.0, 0.99, 0.97), vec3(0.62, 0.84, 1.0), smoothstep(0.0, 0.3, t));
  color = mix(color, vec3(0.42, 0.5, 0.98), smoothstep(0.3, 1.0, t));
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
  vec3 color = mix(vec3(0.55, 0.74, 1.0), vec3(1.0), clamp(ring, 0.0, 1.0));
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
