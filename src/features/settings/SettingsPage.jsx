import { useEffect, useState } from 'react'
import { BellRing, Check, MessageCircle, Moon, Palette, Settings, Sun, Timer, UserRound } from 'lucide-react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { ScreenHeader, ScreenPage, ScreenPanel, ScreenTabs, ScrollArea, useTabsId } from '../../components/layout/OneScreen.jsx'
import SceneGrid from '../../components/scenery/SceneGrid.jsx'
import useScene from '../../components/scenery/useScene.js'
import WallpaperControls from '../../components/world/WallpaperControls.jsx'
import WorldScene from '../../components/world/WorldScene.jsx'
import { pickNote, worlds } from '../../components/world/worlds.js'
import useMediaQuery from '../../hooks/useMediaQuery.js'
import AccountPanel from './AccountPanel.jsx'
import ReminderPanel from './ReminderPanel.jsx'
import TimerPanel from './TimerPanel.jsx'
import WhatsAppPanel from './WhatsAppPanel.jsx'

const sections = [
  { id: 'appearance', label: 'Appearance', short: 'Look', icon: Palette, note: 'World, theme and scenery' },
  { id: 'focus', label: 'Focus timer', short: 'Focus', icon: Timer, note: 'Lengths, sounds and alerts' },
  { id: 'reminders', label: 'Phone reminders', short: 'Reminders', icon: BellRing, note: 'Push alerts and Core insights' },
  { id: 'whatsapp', label: 'WhatsApp', short: 'WhatsApp', icon: MessageCircle, note: 'Capture by chat or voice note' },
  { id: 'account', label: 'Account', short: 'Account', icon: UserRound, note: 'Name, password and sign out' },
]

// Anchors inside a section that may not be rendered yet (Reminders shows
// its insight options only where push works).
const anchorSections = { 'core-insights': 'reminders' }

export default function SettingsPage() {
  const { theme, setTheme, world, setWorld, chooseWorld = setWorld, wallpaper, onSignOut } = useOutletContext()
  const [scene, setScene] = useScene()
  const location = useLocation()
  const [section, setSection] = useState('appearance')
  const tabsId = useTabsId('settings')
  // The menu stands on the left on wide screens and runs across on phones.
  const wide = useMediaQuery('(min-width: 700px)')

  // Links such as /settings#reminders open that section; an anchor inside a
  // section (#core-insights) opens its section and scrolls to it.
  useEffect(() => {
    const hash = location.hash.slice(1)
    if (!hash) return
    const direct = sections.find((item) => item.id === hash)
    const owner = direct?.id
      ?? document.getElementById(hash)?.closest('[role="tabpanel"]')?.dataset.section
      ?? anchorSections[hash]
    if (!owner) return
    setSection(owner)
    if (!direct) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }), 0)
  }, [location.key])

  const panels = {
    appearance: (
      <>
        <span className="settings-label">World</span>
        {wallpaper?.hasWallpaper && (
          <p className="settings-note">{pickNote(wallpaper)}</p>
        )}
        <div className="world-grid" role="radiogroup" aria-label="World">
          {worlds.map((item) => (
            <button aria-checked={world === item.id} className="world-option" key={item.id} onClick={() => chooseWorld(item.id)} role="radio" type="button">
              <span className={`world-preview${item.id === 'classic' ? ' is-classic' : ''}`}>
                {item.id !== 'classic' && <WorldScene world={item.id} />}
              </span>
              <span className="world-option-name">{item.label}{world === item.id && <Check size={14} />}</span>
            </button>
          ))}
        </div>
        <span className="settings-label">Classic theme</span>
        <div className="segmented" role="radiogroup" aria-label="Classic color theme">
          <button aria-checked={world === 'classic' && theme === 'light'} onClick={() => { setTheme('light'); setWorld('classic') }} role="radio" type="button"><Sun size={15} /> Light</button>
          <button aria-checked={world === 'classic' && theme === 'dark'} onClick={() => { setTheme('dark'); setWorld('classic') }} role="radio" type="button"><Moon size={15} /> Dark</button>
        </div>
        <p className="settings-note">Each world paints its own landscape behind every page. Classic keeps the plain look in light or dark.</p>
        {wallpaper && (
          <>
            <span className="settings-label">Your own wallpaper</span>
            <WallpaperControls wallpaper={wallpaper} />
            <p className="settings-note">A picture fills the backdrop of every page in every world, on all your devices. A live wallpaper shows in its place on this device only. Both keep the colours of the world you have now.</p>
          </>
        )}
        <span className="settings-label">Scenery</span>
        <SceneGrid onChoose={setScene} scene={scene} />
        <p className="settings-note">Used on the Classic Home, the focus timer, and sign-in. The sun and moon follow your local time.</p>
      </>
    ),
    focus: <TimerPanel />,
    reminders: <ReminderPanel />,
    whatsapp: <WhatsAppPanel />,
    account: <AccountPanel onSignOut={onSignOut} />,
  }

  return (
    <ScreenPage className="settings-page">
      <ScreenHeader
        eyebrow="Settings"
        icon={<Settings size={14} />}
        subtitle="Everything you can change lives here."
        title="Make it yours"
      />
      <div className="screen-body settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <ScreenTabs
            className="settings-menu"
            idBase={tabsId}
            label="Settings sections"
            onChange={setSection}
            orientation={wide ? 'vertical' : 'horizontal'}
            tabs={sections.map(({ id, label, short, icon: Icon, note }) => ({
              id,
              icon: <Icon size={17} />,
              label: wide ? <>{label}<small className="settings-menu-note">{note}</small></> : short,
            }))}
            value={section}
          />
        </nav>
        <section className="screen-card settings-content">
          {sections.map(({ id, label, icon: Icon }) => (
            <ScreenPanel className="settings-section" data-section={id} id={id} idBase={tabsId} key={id} value={section}>
              <ScrollArea className="settings-scroll is-capped">
                <div className="card-heading"><h2 id={id}><Icon size={18} /> {label}</h2></div>
                {panels[id]}
              </ScrollArea>
            </ScreenPanel>
          ))}
        </section>
      </div>
    </ScreenPage>
  )
}
