import {
  BarChart3,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Home,
  MessageCircle,
  Sprout,
  Wallet,
} from 'lucide-react'

export const navigationItems = [
  { label: 'Home', icon: Home, to: '/' },
  { label: 'Planner', icon: CalendarDays, to: '/planner' },
  { label: 'Growth', icon: Sprout, to: '/growth' },
  { label: 'Knowledge', icon: BookOpen, to: '/knowledge' },
  { label: 'Study', icon: GraduationCap, to: '/study' },
  { label: 'Finance', icon: Wallet, to: '/finance' },
  { label: 'Assistant', icon: MessageCircle, to: '/assistant' },
  { label: 'Analytics', icon: BarChart3, to: '/analytics' },
]

// The dashboard sits under the home screen, so Home stays lit there.
export function isNavActive(to, pathname, isActive) {
  return isActive || (to === '/' && pathname === '/dashboard')
}

export function getPageName(pathname) {
  if (pathname === '/settings') return 'Settings'
  if (pathname === '/dashboard') return 'Dashboard'
  if (pathname.startsWith('/study')) return 'Study'
  return navigationItems.find((item) => item.to === pathname)?.label ?? 'Home'
}
