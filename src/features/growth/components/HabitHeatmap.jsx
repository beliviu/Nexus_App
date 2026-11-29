import { CalendarCheck } from 'lucide-react'
import Card from '../../../components/ui/Card.jsx'
import { habitHeatmap } from '../../analytics/metrics.js'

const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' })
const rowLabels = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

function level(cell) {
  if (cell.future) return 'future'
  if (cell.done === 0) return '0'
  if (cell.ratio >= 1) return '4'
  if (cell.ratio > 2 / 3) return '3'
  if (cell.ratio > 1 / 3) return '2'
  return '1'
}

export default function HabitHeatmap({ habits, logs }) {
  const weeks = habitHeatmap(habits, logs)
  const activeDays = weeks.flat().filter((cell) => !cell.future && cell.done > 0).length

  return (
    <Card className="module-card">
      <div className="card-heading">
        <h2><CalendarCheck size={18} /> Consistency</h2>
        <span className="muted-label">Last 12 weeks</span>
      </div>
      <div className="heatmap" role="img" aria-label={`Habits completed on ${activeDays} of the last 12 weeks’ days`}>
        <div className="heatmap-rows">
          {rowLabels.map((label, index) => <span key={index}>{label}</span>)}
        </div>
        <div className="heatmap-grid">
          {weeks.map((week) => (
            <div className="heatmap-week" key={week[0].key}>
              {week.map((cell) => (
                <span
                  className={`heatmap-cell level-${level(cell)}`}
                  key={cell.key}
                  title={cell.future ? undefined : `${dayLabel.format(cell.date)}: ${cell.done} of ${habits.length} habits`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="heatmap-footer">
        <span>{activeDays} active days</span>
        <span className="heatmap-legend" aria-hidden="true">
          Less
          {['0', '1', '2', '3', '4'].map((value) => <span className={`heatmap-cell level-${value}`} key={value} />)}
          More
        </span>
      </div>
    </Card>
  )
}
