import { Component } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, LibraryBig, MonitorX, RotateCcw } from 'lucide-react'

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

export function LibraryLoading({ label = 'Opening the Grand Library…' }) {
  return (
    <div aria-busy="true" className="library-state is-loading" role="status">
      <span className="library-loading-art" aria-hidden="true"><i /><i /><i /><i /></span>
      <p>{label}</p>
    </div>
  )
}

export function LibraryFailed({ message, onRetry }) {
  return (
    <div className="library-state" role="alert">
      <span className="library-state-icon is-warn"><CloudOff aria-hidden="true" size={24} /></span>
      <h2>The library could not load</h2>
      <p>{message}</p>
      <button className="primary-button" onClick={onRetry} type="button">Try again</button>
    </div>
  )
}

// Inside, before the first course exists.
export function LibraryNoShelves() {
  return (
    <div className="library-card library-notice">
      <span className="library-state-icon"><LibraryBig aria-hidden="true" size={24} /></span>
      <div>
        <h2>The shelves are still empty</h2>
        <p>Every course becomes a bookshelf here, and every note a book on it. Create a course to fill the first shelf.</p>
        <Link className="primary-button" to="/study">Create a course</Link>
      </div>
    </div>
  )
}

export function LibraryLost({ onReload }) {
  return (
    <div className="library-state is-over" role="alert">
      <span className="library-state-icon is-warn"><MonitorX aria-hidden="true" size={24} /></span>
      <h2>The 3D view was paused</h2>
      <p>Your device needed the graphics memory back. Nothing is lost, and the lists below still work.</p>
      <button className="primary-button" onClick={onReload} type="button">
        <RotateCcw aria-hidden="true" size={16} />Reload the view
      </button>
    </div>
  )
}

// Catches a failed chunk download (offline) or a crash inside the 3D scene,
// and shows the plain library instead.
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
      return this.props.fallback({
        retry: () => {
          this.setState({ failed: false })
          this.props.onRetry?.()
        },
      })
    }
    return this.props.children
  }
}
