import { CloudOff } from 'lucide-react'
import useOnline from '../../hooks/useOnline.js'

// A quiet note while the device has no connection. In the top bar it sits in
// the free space between the brand and the actions; on Home it floats where
// nothing else is.
export default function OfflinePill({ floating = false }) {
  const online = useOnline()
  if (online) return null
  return (
    <p className={`offline-pill${floating ? ' is-floating' : ''}`} role="status">
      <CloudOff aria-hidden="true" size={13} />
      <span className="offline-pill-text">Offline<span className="offline-pill-more"> — showing saved data</span></span>
    </p>
  )
}
