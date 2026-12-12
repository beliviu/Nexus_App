import { Flag } from 'lucide-react'

// A walking trail for one goal: the walker stands at the progress, with a
// flag at the end. With onChange it doubles as the progress slider (the
// range input sits invisibly on top, so keyboards and screen readers get a
// real slider).
export default function TrailPath({ title, progress, complete = false, onChange }) {
  return (
    <div className={`trail-path${complete ? ' is-complete' : ''}${onChange ? ' is-adjustable' : ''}`} role={onChange ? undefined : 'img'} aria-label={onChange ? undefined : `${title}: ${progress}% of the way`}>
      <span className="trail-done" style={{ width: `${progress}%` }} />
      {[25, 50, 75].map((mark) => (
        <span className={`trail-mark${progress >= mark ? ' is-passed' : ''}`} key={mark} style={{ left: `${mark}%` }} />
      ))}
      <span className="trail-walker" style={{ left: `${progress}%` }} />
      <Flag className="trail-flag" size={16} />
      {onChange && (
        <input
          aria-label={`Progress for ${title}`}
          className="trail-range"
          max="100"
          min="0"
          onChange={(event) => onChange(Number(event.target.value))}
          type="range"
          value={progress}
        />
      )}
    </div>
  )
}
