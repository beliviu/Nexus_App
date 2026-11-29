// Ink drifting in water, in coordinates where the bowl spans 0..1.
// A slowly changing, divergence-free flow (the curl of a stream function)
// carries each ink particle, so plumes swirl instead of fading in place.

export const maxParticles = 900
export const glassRadius = 0.455
export const waterTop = 0.17

export const palettes = {
  emerald: ['#0d3a2c', '#1d5c45', '#082519'],
  navy: ['#13234a', '#26407a', '#0b1533'],
  black: ['#17181b', '#2e3036', '#09090b'],
}

const flowStrength = 0.004
const step = 0.002

function stream(u, w, t) {
  return Math.sin(u * 5.1 + t * 0.13) * Math.cos(w * 4.3 - t * 0.11)
    + 0.6 * Math.sin((u + w) * 7.3 - t * 0.17)
    + 0.35 * Math.cos(u * 11.7 - w * 9.1 + t * 0.23)
}

export function flow(u, w, t) {
  const alongW = (stream(u, w + step, t) - stream(u, w - step, t)) / (2 * step)
  const alongU = (stream(u + step, w, t) - stream(u - step, w, t)) / (2 * step)
  return [alongW * flowStrength, -alongU * flowStrength]
}

// A short burst on start, then ink keeps arriving as the session runs.
export function targetCount(progress) {
  return progress <= 0 ? 0 : Math.round(maxParticles * (0.12 + 0.88 * Math.min(1, progress)))
}

export function createParticle(time, random = Math.random) {
  return {
    x: 0.5 + (random() - 0.5) * 0.05 + Math.sin(time * 0.05) * 0.07,
    y: waterTop + 0.015,
    vx: (random() - 0.5) * 0.04,
    vy: 0.12 + random() * 0.12,
    lastX: 0,
    lastY: 1,
    age: 0,
    r0: 0.004 + random() * 0.006,
    rMax: 0.018 + random() * 0.03,
    alpha0: 0.24 + random() * 0.12,
    tone: Math.floor(random() * 3),
  }
}

export function advance(particle, dt, time, random = Math.random) {
  const p = particle
  const [fx, fy] = flow(p.x, p.y, time)
  // The plunge of the falling drop slows quickly; ink sinks a little.
  const settle = Math.exp(-dt / 1.6)
  p.vx *= settle
  p.vy *= settle
  const sink = 0.01 * Math.exp(-p.age / 25) + 0.0015
  const jitter = 0.008
  p.lastX = fx + p.vx + (random() - 0.5) * jitter
  p.lastY = fy + p.vy + sink + (random() - 0.5) * jitter
  p.x += p.lastX * dt
  p.y += p.lastY * dt

  const ox = p.x - 0.5
  const oy = p.y - 0.5
  const distance = Math.hypot(ox, oy)
  const limit = glassRadius - 0.018
  if (distance > limit) {
    p.x = 0.5 + (ox / distance) * limit
    p.y = 0.5 + (oy / distance) * limit
    p.vx *= -0.3
    p.vy *= -0.3
  }
  if (p.y < waterTop + 0.01) {
    p.y = waterTop + 0.01
    p.vy = Math.abs(p.vy) * 0.3
  }
  p.age += dt
}

// Older ink spreads wider and thinner, keeping roughly the same amount.
export function appearance(p) {
  const radius = p.r0 + (p.rMax - p.r0) * (1 - Math.exp(-p.age / 55))
  return { radius, alpha: p.alpha0 * (p.r0 / radius) ** 0.7 }
}

// Rebuilds a plausible bowl after a reload or when the view opens mid-session.
export function seedParticles(count, elapsedSeconds, time, random = Math.random) {
  const particles = []
  for (let index = 0; index < count; index += 1) {
    const age = elapsedSeconds * (1 - index / Math.max(1, count))
    const born = time - age
    const particle = createParticle(born, random)
    const simulated = Math.min(age, 50)
    const dt = 0.25
    for (let elapsed = 0; elapsed < simulated; elapsed += dt) advance(particle, dt, born + elapsed, random)
    particle.age = age
    particles.push(particle)
  }
  return particles
}
