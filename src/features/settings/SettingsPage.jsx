import { useEffect } from 'react'
import { BellRing, Moon, Palette, Settings, Sun, Timer, UserRound } from 'lucide-react'
import { useLocation, useOutletContext } from 'react-router-dom'
import SceneGrid from '../../components/scenery/SceneGrid.jsx'
import useScene from '../../components/scenery/useScene.js'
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
  const { theme, setTheme, onSignOut } = useOutletContext()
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
            <span className="settings-label">Theme</span>
            <div className="segmented" role="radiogroup" aria-label="Color theme">
              <button aria-checked={theme === 'light'} onClick={() => setTheme('light')} role="radio" type="button"><Sun size={15} /> Light</button>
              <button aria-checked={theme === 'dark'} onClick={() => setTheme('dark')} role="radio" type="button"><Moon size={15} /> Dark</button>
            </div>
            <span className="settings-label">Scenery</span>
            <SceneGrid onChoose={setScene} scene={scene} />
            <p className="settings-note">Used on Home, the focus timer, and sign-in. The sun and moon follow your local time.</p>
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
