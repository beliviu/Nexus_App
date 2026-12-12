import { useEffect } from 'react'
import { BellRing, Check, Moon, Palette, Settings, Sun, Timer, UserRound } from 'lucide-react'
import { useLocation, useOutletContext } from 'react-router-dom'
import SceneGrid from '../../components/scenery/SceneGrid.jsx'
import useScene from '../../components/scenery/useScene.js'
import WorldScene from '../../components/world/WorldScene.jsx'
import { worlds } from '../../components/world/worlds.js'
import Card from '../../components/ui/Card.jsx'
import AccountPanel from './AccountPanel.jsx'
import ReminderPanel from './ReminderPanel.jsx'
import TimerPanel from './TimerPanel.jsx'

function Section({ id, icon: Icon, title, children }) {
  return (
    <div className="settings-section" id={id}>
      <Card className="module-card">
        <div className="card-heading"><h2><Icon size={18} /> {title}</h2></div>
        {children}
      </Card>
    </div>
  )
}

export default function SettingsPage() {
  const { theme, setTheme, world, setWorld, onSignOut } = useOutletContext()
  const [scene, setScene] = useScene()
  const location = useLocation()

  // Links such as /settings#reminders jump straight to that section; a plain
  // visit starts at the top instead of keeping the previous page's scroll.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
    else window.scrollTo(0, 0)
  }, [location.key])

  return (
    <div className="module-page">
      <div className="module-heading">
        <div>
          <span className="eyebrow"><Settings size={14} /> Settings</span>
          <h1>Make it yours</h1>
          <p>Everything you can change lives here.</p>
        </div>
      </div>

      <div className="module-grid">
        <div className="module-column">
          <Section icon={Palette} id="appearance" title="Appearance">
            <span className="settings-label">World</span>
            <div className="world-grid" role="radiogroup" aria-label="World">
              {worlds.map((item) => (
                <button aria-checked={world === item.id} className="world-option" key={item.id} onClick={() => setWorld(item.id)} role="radio" type="button">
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
            <span className="settings-label">Scenery</span>
            <SceneGrid onChoose={setScene} scene={scene} />
            <p className="settings-note">Used on the Classic Home, the focus timer, and sign-in. The sun and moon follow your local time.</p>
          </Section>
          <Section icon={UserRound} id="account" title="Account">
            <AccountPanel onSignOut={onSignOut} />
          </Section>
        </div>
        <div className="module-column">
          <Section icon={Timer} id="focus" title="Focus timer">
            <TimerPanel />
          </Section>
          <Section icon={BellRing} id="reminders" title="Phone reminders">
            <ReminderPanel />
          </Section>
        </div>
      </div>
    </div>
  )
}
