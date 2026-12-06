export default function GoalLinkSelect({ goals, value, onChange, className = 'field-wide' }) {
  if (!goals.length) return null

  return (
    <label className={className}>
      <span>Linked goal (optional)</span>
      <select onChange={(event) => onChange(event.target.value)} value={value ?? ''}>
        <option value="">No linked goal</option>
        {goals.map((goal) => (
          <option key={goal.id} value={goal.id}>
            {goal.title}{goal.status !== 'active' ? ` · ${goal.status}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
