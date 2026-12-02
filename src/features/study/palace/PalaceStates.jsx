import { Component } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, Landmark, MonitorX, Network, RotateCcw } from 'lucide-react'

// Asks the browser for WebGL once, then hands the test context back at once
// so it does not count against the phone's small context budget.
export function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

export function PalaceLoading({ label = 'Raising your Mind Palace…' }) {
  return (
    <div aria-busy="true" className="palace-state is-loading" role="status">
      <span className="palace-loading-art" aria-hidden="true"><i /><i /><i /></span>
      <p>{label}</p>
    </div>
  )
}

export function PalaceFailed({ message, onRetry }) {
  return (
    <div className="palace-state" role="alert">
      <span className="palace-state-icon is-warn"><CloudOff aria-hidden="true" size={24} /></span>
      <h2>The Mind Palace could not load</h2>
      <p>{message}</p>
      <button className="primary-button" onClick={onRetry} type="button">Try again</button>
    </div>
  )
}

export function PalaceEmpty() {
  return (
    <div className="palace-state">
      <span className="palace-state-icon"><Landmark aria-hidden="true" size={26} /></span>
      <h2>Your world is still an open field</h2>
      <p>Every course becomes a building here, its topics become rooms and its concepts and notes fill them. Create a course to raise the first one.</p>
      <Link className="primary-button" to="/study">Create a course</Link>
    </div>
  )
}

// No WebGL, or the 3D view crashed: the same knowledge lives in the Tree.
export function PalaceNo3D({ reason, onRetry }) {
  return (
    <div className="palace-state" role="alert">
      <span className="palace-state-icon is-warn"><MonitorX aria-hidden="true" size={24} /></span>
      <h2>3D isn’t available here</h2>
      <p>{reason}</p>
      <div className="palace-state-actions">
        {onRetry && (
          <button className="secondary-button" onClick={onRetry} type="button">
            <RotateCcw aria-hidden="true" size={16} />Try again
          </button>
        )}
        <Link className="primary-button" to="/study/tree">
          <Network aria-hidden="true" size={16} />Open the Knowledge Tree
        </Link>
      </div>
    </div>
  )
}

export function PalaceLost({ onReload }) {
  return (
    <div className="palace-state is-over" role="alert">
      <span className="palace-state-icon is-warn"><MonitorX aria-hidden="true" size={24} /></span>
      <h2>The 3D view was paused</h2>
      <p>Your device needed the graphics memory back. Nothing is lost.</p>
      <div className="palace-state-actions">
        <Link className="secondary-button" to="/study/tree">Knowledge Tree</Link>
        <button className="primary-button" onClick={onReload} type="button">
          <RotateCcw aria-hidden="true" size={16} />Reload the view
        </button>
      </div>
    </div>
  )
}

// Catches a failed chunk download (offline) or a crash inside the 3D scene.
export class CanvasBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.warn('Mind Palace 3D view failed:', error?.message ?? error)
  }

  render() {
    if (this.state.failed) {
      return (
        <PalaceNo3D
          onRetry={() => {
            this.setState({ failed: false })
            this.props.onRetry?.()
          }}
          reason="The 3D view could not start, maybe because the connection dropped. Your concepts are all in the Knowledge Tree."
        />
      )
    }
    return this.props.children
  }
}
