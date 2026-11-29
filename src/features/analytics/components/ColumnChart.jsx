const shortDay = new Intl.DateTimeFormat('en', { weekday: 'narrow' })
const fullDay = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' })

// Single-series daily columns. Each column is focusable so its value is
// reachable by hover, keyboard, and screen reader; a table view backs it up.
export default function ColumnChart({ points, unit, caption }) {
  const max = Math.max(...points.map((point) => point.value), 0)
  const peakKey = max > 0 ? points.find((point) => point.value === max).key : null

  return (
    <figure className="column-chart">
      <div className="column-chart-plot" role="list" aria-label={caption}>
        {points.map((point, index) => {
          const label = `${fullDay.format(point.date)}: ${point.value} ${point.value === 1 ? unit.replace(/s$/, '') : unit}`
          const edge = index < 2 ? ' tip-start' : index > points.length - 3 ? ' tip-end' : ''
          return (
            <div className={`column-chart-slot${edge}`} key={point.key} role="listitem" tabIndex={0} aria-label={label}>
              <div className="column-chart-track">
                <div className="column-chart-bar" style={{ height: max ? `${(point.value / max) * 100}%` : 0 }}>
                  {point.key === peakKey && <span className="column-chart-value">{point.value}</span>}
                </div>
              </div>
              <span className="column-chart-day" aria-hidden="true">{shortDay.format(point.date)}</span>
              <span className="column-chart-tip" aria-hidden="true">{label}</span>
            </div>
          )
        })}
      </div>
      <details className="chart-table">
        <summary>View as table</summary>
        <table>
          <caption className="sr-only">{caption}</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">{unit}</th></tr></thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}><th scope="row">{fullDay.format(point.date)}</th><td>{point.value}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
