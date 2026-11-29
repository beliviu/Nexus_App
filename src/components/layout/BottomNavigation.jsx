import { BarChart3, CalendarDays, CircleCheck, LayoutDashboard, MessageCircle } from 'lucide-react'
import { NavLink } from 'react-router-dom'

export default function BottomNavigation() {
  return (
    <nav className="bottom-navigation" aria-label="Mobile navigation">
      <NavLink to="/" end className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
        <LayoutDashboard size={19} />
        <span>Home</span>
      </NavLink>
      <NavLink to="/planner" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
        <CalendarDays size={19} />
        <span>Planner</span>
      </NavLink>
      <NavLink to="/growth" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
        <CircleCheck size={19} />
        <span>Growth</span>
      </NavLink>
      <NavLink to="/assistant" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
        <MessageCircle size={19} />
        <span>Assistant</span>
      </NavLink>
      <NavLink to="/analytics" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
        <BarChart3 size={19} />
        <span>Analytics</span>
      </NavLink>
    </nav>
  )
}
