import { useEffect, useRef, useState } from 'react'
import useReducedMotion from '../../hooks/useReducedMotion.js'
import Landscape from '../ui/Landscape.jsx'
import useScene from '../scenery/useScene.js'
import WorldScene from './WorldScene.jsx'

function readAspect() {
  return window.innerWidth / Math.max(window.innerHeight, 1)
}

// The time, checked each minute and whenever the app comes back into view, so
// the sun or moon is where it should be after the phone wakes.
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

function useAspect() {
  const [aspect, setAspect] = useState(readAspect)
  useEffect(() => {
    const update = () => setAspect(readAspect())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return aspect
}

// Classic has no landscape behind its pages, but its home screen shows the
// chosen scenery full screen. Mounted only there, so a scenery picked in
// Settings is read afresh.
function ClassicScenery({ now }) {
  const [scene] = useScene()
  return (
    <div aria-hidden="true" className="world-backdrop is-classic-home">
      <Landscape now={now} scene={scene} />
    </div>
  )
}

// A live wallpaper as a video: silent, looping, never in the way. It rests
// while the app is out of sight, holds still when the device asks for less
// motion, and steps aside (`onFail`) if it will not play, so a broken file
// never leaves a black screen.
function LiveVideo({ src, onFail }) {
  const ref = useRef(null)
  const reduced = useReducedMotion()
  const failRef = useRef(onFail)
  failRef.current = onFail

  useEffect(() => {
    const video = ref.current
    if (!video) return undefined
    video.muted = true // the property, which autoplay rules check
    let retry = null

    function waitForTap() {
      if (retry) return
      retry = () => { stopWaiting(); sync() }
      document.addEventListener('pointerdown', retry, { once: true })
    }
    function stopWaiting() {
      if (retry) document.removeEventListener('pointerdown', retry)
      retry = null
    }
    function sync() {
      if (reduced || document.visibilityState !== 'visible') {
        video.pause()
        return
      }
      // Blocked autoplay (battery saver, for one) waits for the next tap.
      video.play()?.catch((error) => {
        if (error?.name === 'NotAllowedError') waitForTap()
      })
    }

    // Nothing to show after a while: the file or the device is the problem.
    const watchdog = window.setTimeout(() => {
      if (video.readyState < 2) failRef.current?.()
    }, 12_000)
    const fail = () => failRef.current?.()

    sync()
    document.addEventListener('visibilitychange', sync)
    video.addEventListener('error', fail)
    return () => {
      window.clearTimeout(watchdog)
      stopWaiting()
      document.removeEventListener('visibilitychange', sync)
      video.removeEventListener('error', fail)
    }
  }, [src, reduced])

  return (
    <video
      autoPlay={!reduced}
      className="world-picture"
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      loop
      muted
      playsInline
      preload="auto"
      ref={ref}
      src={src}
    />
  )
}

// A GIF or animated WebP. With reduced motion it is drawn once to a still.
function LiveImage({ src, onFail }) {
  const reduced = useReducedMotion()
  const [still, setStill] = useState(null)

  useEffect(() => {
    if (!reduced) return undefined
    let active = true
    let made = null
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d').drawImage(image, 0, 0)
      canvas.toBlob((blob) => {
        if (!blob) return
        made = URL.createObjectURL(blob)
        if (active) setStill(made)
        else URL.revokeObjectURL(made)
      })
    }
    image.src = src
    return () => {
      active = false
      setStill(null)
      if (made) URL.revokeObjectURL(made)
    }
  }, [src, reduced])

  if (reduced && !still) return null
  return <img alt="" className="world-picture" decoding="async" onError={onFail} src={reduced ? still : src} />
}

// The landscape fixed behind the whole app. Switching worlds crossfades the
// old scene out over the new one, the one moment of motion in the theme.
// The owner's own picture, when set, replaces the scene in every world; a
// live wallpaper (`kind` 'video', or a moving image when `live`) the same.
export default function WorldBackdrop({ world, picture = null, kind = 'image', live = false, onLiveFail, home = false }) {
  const [shown, setShown] = useState(world)
  const [leaving, setLeaving] = useState(null)
  const now = useMinuteClock()
  const aspect = useAspect()

  if (world !== shown) {
    setLeaving(shown)
    setShown(world)
  }

  useEffect(() => {
    if (!leaving) return undefined
    const timer = window.setTimeout(() => setLeaving(null), 900)
    return () => window.clearTimeout(timer)
  }, [leaving])

  if (picture) {
    return (
      <div aria-hidden="true" className="world-backdrop has-picture">
        {kind === 'video'
          ? <LiveVideo key={picture} onFail={onLiveFail} src={picture} />
          : live
            ? <LiveImage key={picture} onFail={onLiveFail} src={picture} />
            : <img alt="" className="world-picture" decoding="async" key={picture} src={picture} />}
        <span className="world-scrim" />
      </div>
    )
  }

  if (world === 'classic' && !leaving) return home ? <ClassicScenery now={now} /> : null
  return (
    <div aria-hidden="true" className="world-backdrop">
      {world !== 'classic' && <WorldScene aspect={aspect} key={world} now={now} world={world} />}
      {leaving && leaving !== 'classic' && <WorldScene aspect={aspect} className="is-leaving" key={`leaving-${leaving}`} now={now} world={leaving} />}
      <span className="world-scrim" />
    </div>
  )
}
