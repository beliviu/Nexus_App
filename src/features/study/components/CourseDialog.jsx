import { useState } from 'react'
import { Check } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import { courseColors, limits } from '../utils/studyConstants.js'
import { toneClass } from './studyFormat.js'
import useAutoFocus from './useAutoFocus.js'

const colorNames = {
  lavender: 'Lavender',
  sage: 'Sage',
  blue: 'Blue',
  rose: 'Rose',
  amber: 'Amber',
  slate: 'Slate',
}

function ColorPicker({ value, onChange }) {
  function handleKey(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = courseColors.indexOf(value)
    const next = courseColors[(index + step + courseColors.length) % courseColors.length]
    onChange(next)
    event.currentTarget.querySelector(`[data-color="${next}"]`)?.focus()
  }

  return (
    <div aria-label="Colour" className="study-swatches" onKeyDown={handleKey} role="radiogroup">
      {courseColors.map((color) => (
        <button
          aria-checked={value === color}
          aria-label={colorNames[color]}
          className={`study-swatch ${toneClass(color)}`}
          data-color={color}
          key={color}
          onClick={() => onChange(color)}
          role="radio"
          tabIndex={value === color ? 0 : -1}
          title={colorNames[color]}
          type="button"
        >
          {value === color && <Check size={15} strokeWidth={2.5} aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

// Create a course, or edit one when `course` is given.
export default function CourseDialog({ course = null, onSave, onClose }) {
  const focusRef = useAutoFocus()
  const [title, setTitle] = useState(course?.title ?? '')
  const [description, setDescription] = useState(course?.description ?? '')
  const [color, setColor] = useState(course?.color ?? 'lavender')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Give the course a name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSave({ title: title.trim(), description: description.trim(), color, archived: course?.archived ?? false })
      onClose()
    } catch (saveError) {
      setError(saveError.message)
      setBusy(false)
    }
  }

  return (
    <BottomSheet onClose={onClose} title={course ? 'Edit course' : 'New course'}>
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>Name</span>
          <input
            ref={focusRef}
            maxLength={limits.courseTitle}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Akuntansi Dasar"
            value={title}
          />
        </label>
        <label className="field-wide">
          <span>Description <small className="study-optional">optional</small></span>
          <textarea
            maxLength={limits.description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What this course is about, in a sentence."
            rows={2}
            value={description}
          />
        </label>
        <div className="field-wide study-field">
          <span className="study-field-label">Colour</span>
          <ColorPicker onChange={setColor} value={color} />
        </div>
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={busy} type="submit">
            {busy ? 'Saving…' : course ? 'Save changes' : 'Create course'}
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}
