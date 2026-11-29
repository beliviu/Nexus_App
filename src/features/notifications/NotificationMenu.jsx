import { useEffect, useRef, useState } from 'react'
import { Bell, BellRing } from 'lucide-react'
import ReminderSettings from './ReminderSettings.jsx'
import { Link, useLocation } from 'react-router-dom'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import { buildNotifications } from './buildNotifications.js'

export default function NotificationMenu() {
  const productivity = useProductivity()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [configuring, setConfiguring] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const containerRef = useRef(null)
  const items = buildNotifications(productivity, now)

  // Reminders depend on the clock, so recheck while the app stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => setOpen(false), [location.key])

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (!containerRef.current.contains(event.target)) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div className="notification-menu" ref={containerRef}>
      <button
        aria-expanded={open}
        aria-label={items.length ? `Notifications, ${items.length} items` : 'Notifications'}
        className="icon-button notification-button"
        onClick={() => {
          setNow(new Date())
          setOpen((current) => !current)
        }}
        type="button"
      >
        <Bell size={18} />
        {items.length > 0 && <span className="notification-dot" />}
      </button>
      {open && (
        <div className="notification-panel">
          <strong className="notification-heading">Today</strong>
          {items.length === 0 && <p className="empty-copy">Nothing needs your attention.</p>}
          {items.map((item) => (
            <Link className="notification-item" key={item.id} onClick={() => setOpen(false)} to={item.to}>
              <strong>{item.title}</strong>
              <small>{item.detail}</small>
            </Link>
          ))}
          <button className="notification-settings" onClick={() => { setOpen(false); setConfiguring(true) }} type="button">
            <BellRing size={14} /> Phone reminders
          </button>
        </div>
      )}
      {configuring && <ReminderSettings onClose={() => setConfiguring(false)} />}
    </div>
  )
}
