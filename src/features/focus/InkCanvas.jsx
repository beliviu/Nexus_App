import { useEffect, useRef } from 'react'
import {
  advance,
  appearance,
  createParticle,
  glassRadius,
  maxParticles,
  palettes,
  seedParticles,
  targetCount,
} from './inkSimulation.js'

const frameInterval = 1000 / 40

function makeSprite(color) {
  const sprite = document.createElement('canvas')
  sprite.width = 64
  sprite.height = 64
  const context = sprite.getContext('2d')
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, color)
  gradient.addColorStop(0.3, `${color}d9`)
  gradient.addColorStop(0.65, `${color}40`)
  gradient.addColorStop(1, `${color}00`)
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return sprite
}

function shouldBeClear(view) {
  return view.mode === 'focus' && view.status === 'idle'
}

// How much ink a fresh view should show for the current session state.
function initialParticles(view, time) {
  if (view.mode === 'focus' && view.progress > 0) {
    return seedParticles(targetCount(view.progress), view.progress * view.focusSeconds, time)
  }
  if (view.mode !== 'focus' && (view.progress > 0 || view.inkLeft)) {
    return seedParticles(maxParticles, view.focusSeconds, time)
  }
  return []
}

export default function InkCanvas({ mode, status, progress, focusSeconds, color, inkLeft }) {
  const canvasRef = useRef(null)
  const viewRef = useRef(null)
  viewRef.current = { mode, status, progress, focusSeconds, inkLeft }
  const colorRef = useRef(color)
  colorRef.current = color

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let sprites = {}
    let simTime = Math.random() * 500
    let particles = initialParticles(viewRef.current, simTime)
    let speed = 0
    let clearing = 1
    let last = performance.now()
    let lastDraw = 0
    let frame

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75)
      const size = Math.round(canvas.clientWidth * ratio)
      if (size && canvas.width !== size) {
        canvas.width = size
        canvas.height = size
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    function spritesFor(name) {
      if (!sprites[name]) sprites = { [name]: (palettes[name] ?? palettes.emerald).map(makeSprite) }
      return sprites[name]
    }

    function tick(now) {
      frame = requestAnimationFrame(tick)
      if (now - lastDraw < frameInterval) return
      lastDraw = now
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      const view = viewRef.current

      // Running ink drifts; paused or finished ink slows to a gentle stop.
      const running = view.status === 'running'
      const goal = running ? (view.mode === 'focus' ? 1 : 0.45) : 0
      speed += (goal - speed) * Math.min(1, dt * 0.7)
      if (reducedMotion) speed = Math.min(speed, 0.15)

      // A new session starts in clear water.
      if (shouldBeClear(view)) {
        clearing = Math.max(0, clearing - dt / 1.2)
        if (clearing === 0) particles = []
      } else {
        if (clearing === 0) particles = []
        clearing = 1
      }

      if (view.mode === 'focus' && running) {
        const wanted = targetCount(view.progress)
        for (let added = 0; particles.length < wanted && added < 6; added += 1) particles.push(createParticle(simTime))
      }

      const moved = dt * speed
      if (moved > 0) {
        simTime += moved
        for (const particle of particles) advance(particle, moved, simTime)
      }

      // During a break the water clears as the break goes on.
      const fade = (view.mode === 'focus' ? 1 : 1 - view.progress) * clearing
      const size = canvas.width
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, size, size)
      if (!particles.length || fade <= 0) return

      const tones = spritesFor(colorRef.current)
      context.save()
      context.beginPath()
      context.arc(size / 2, size / 2, glassRadius * size, 0, Math.PI * 2)
      context.clip()
      for (const particle of particles) {
        const { radius, alpha } = appearance(particle)
        const angle = Math.atan2(particle.lastY, particle.lastX)
        const stretch = 1 + Math.min(3.2, Math.hypot(particle.lastX, particle.lastY) * 70)
        const cos = Math.cos(angle) * size
        const sin = Math.sin(angle) * size
        context.setTransform(cos * stretch, sin * stretch, -sin, cos, particle.x * size, particle.y * size)
        context.globalAlpha = Math.min(1, alpha * fade)
        context.drawImage(tones[particle.tone], -radius, -radius, radius * 2, radius * 2)
      }
      context.restore()
      context.globalAlpha = 1
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  return <canvas aria-hidden="true" className="ink-canvas" ref={canvasRef} />
}
