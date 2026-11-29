import { Check, Sprout } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { getLocalDateKey } from '../../../lib/dateUtils.js'
import { streakForHabit } from '../../analytics/metrics.js'

const stages = [
  { min: 7, label: 'Blooming' },
  { min: 3, label: 'Growing' },
  { min: 1, label: 'Sprouting' },
  { min: 0, label: 'Seed' },
]

function stageFor(streak) {
  return 3 - stages.findIndex((stage) => streak >= stage.min)
}

function Leaf({ x, y, angle, size = 1 }) {
  return <ellipse cx={x} cy={y} fill="var(--leaf)" rx={9 * size} ry={4.2 * size} transform={`rotate(${angle} ${x} ${y})`} />
}

function Plant({ stage }) {
  const stemTop = [62, 50, 36, 24][stage]
  return (
    <svg aria-hidden="true" className="plant" viewBox="0 0 80 100">
      {stage === 0 && <ellipse cx="40" cy="64" fill="var(--seed)" rx="4.5" ry="3" />}
      {stage > 0 && <path d={`M40 66 C 40 58, 41 ${stemTop + 8}, 40 ${stemTop}`} fill="none" stroke="var(--stem)" strokeLinecap="round" strokeWidth="2.4" />}
      {stage >= 1 && <><Leaf angle={-30} x={34} y={stemTop + 3} size={0.8} /><Leaf angle={30} x={46} y={stemTop + 3} size={0.8} /></>}
      {stage >= 2 && <><Leaf angle={-20} x={32} y={stemTop + 16} /><Leaf angle={20} x={48} y={stemTop + 20} /></>}
      {stage >= 3 && (
        <g>
          {[0, 72, 144, 216, 288].map((angle) => (
            <ellipse cx="40" cy={stemTop - 8} fill="var(--petal)" key={angle} rx="5" ry="8" transform={`rotate(${angle} 40 ${stemTop})`} />
          ))}
          <circle cx="40" cy={stemTop} fill="var(--bloom-center)" r="4.5" />
        </g>
      )}
      <rect fill="var(--pot-rim)" height="8" rx="3" width="48" x="16" y="66" />
      <path d="M19 74 L61 74 L56 97 L24 97 Z" fill="var(--pot)" />
    </svg>
  )
}

export default function HabitGarden({ habits, logs }) {
  const today = getLocalDateKey()

  return (
    <Card className="module-card garden-card">
      <div className="card-heading">
        <h2><Sprout size={18} /> Habit garden</h2>
        <span className="muted-label">Each streak helps a plant grow</span>
      </div>
      {habits.length === 0 ? (
        <p className="empty-copy">Plant your first habit below.</p>
      ) : (
        <div className="garden">
          {habits.map((habit) => {
            const streak = streakForHabit(habit.id, logs)
            const stage = stageFor(streak)
            const doneToday = logs.some((log) => log.habit_id === habit.id && log.log_date === today && log.completed)
            return (
              <div className={`garden-plot${doneToday ? ' is-watered' : ''}`} key={habit.id}>
                <Plant stage={stage} />
                <strong>{habit.title}</strong>
                <span>{stages[3 - stage].label} · {streak} {streak === 1 ? 'day' : 'days'}</span>
                {doneToday && <span className="garden-watered"><Check size={11} strokeWidth={2.6} /> Watered today</span>}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
