import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, RotateCw } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useStudy } from '../hooks/StudyContext.jsx'
import useNoteEditor from '../hooks/useNoteEditor.js'
import AfterWritingBar from '../components/AfterWritingBar.jsx'
import SaveStatus from '../components/SaveStatus.jsx'
import { documentToPlainText } from '../utils/noteText.js'
import { limits } from '../utils/studyConstants.js'

const NoteEditor = lazy(() => import('../editor/NoteEditor.jsx'))

function StudioFrame({ back, status, lastSavedAt, children }) {
  return (
    <article className="study-studio">
      <div className="study-studio-top">
        {back}
        {status && <SaveStatus lastSavedAt={lastSavedAt} status={status} />}
      </div>
      {children}
    </article>
  )
}

const homeLink = <Link className="study-back" to="/study"><ArrowLeft size={16} aria-hidden="true" /> Study</Link>

function EditorPlaceholder() {
  return (
    <div className="study-editor-loading" aria-hidden="true">
      <span /><span /><span />
    </div>
  )
}

function TitleField({ value, onChange, onEnter }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const field = ref.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight}px`
  }, [value])
  return (
    <textarea
      aria-label="Note title"
      className="study-title"
      maxLength={limits.noteTitle}
      onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          onEnter()
        }
      }}
      placeholder="Untitled note"
      ref={ref}
      rows={1}
      value={value}
    />
  )
}

function StudioBody({ note, status, error, lastSavedAt, change, flush, overwrite, reloadFromServer }) {
  const { courses } = useStudy()
  const course = courses.find((item) => item.id === note.course_id)
  const [title, setTitle] = useState(note.title ?? '')
  const titleRef = useRef(title)
  const changeRef = useRef(change)
  changeRef.current = change
  const editorRef = useRef(null)

  const handleBody = useCallback((json) => {
    changeRef.current({ title: titleRef.current, body: json, plain_text: documentToPlainText(json) })
  }, [])
  const handleReady = useCallback((editor) => { editorRef.current = editor }, [])

  function handleTitle(value) {
    titleRef.current = value
    setTitle(value)
    change({ title: value })
  }

  const back = (
    <Link className="study-back" to={course ? `/study/course/${course.id}` : '/study'}>
      <ArrowLeft size={16} aria-hidden="true" /> {course?.title ?? 'Study'}
    </Link>
  )

  return (
    <StudioFrame back={back} lastSavedAt={lastSavedAt} status={status}>
      {status === 'conflict' && (
        <div className="study-notice is-warn" role="alert">
          <p><strong>This note was saved on another device first.</strong> Nothing has been overwritten yet. Load the latest version (your edits here since then are dropped), or keep your version and replace the other one.</p>
          <div className="study-notice-actions">
            <button className="secondary-button" onClick={reloadFromServer} type="button">Load the latest</button>
            <button className="primary-button" onClick={overwrite} type="button">Keep my version</button>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div className="study-notice is-warn" role="alert">
          <p><strong>Could not save.</strong> {error} Your writing is still here and will be saved again as you type.</p>
          <div className="study-notice-actions">
            <button className="secondary-button" onClick={flush} type="button"><RotateCw size={15} /> Try again</button>
          </div>
        </div>
      )}

      <TitleField onChange={handleTitle} onEnter={() => editorRef.current?.commands.focus('start')} value={title} />

      <Suspense fallback={<EditorPlaceholder />}>
        <NoteEditor
          courseId={note.course_id}
          initialBody={note.body}
          noteId={note.id}
          onChange={handleBody}
          onReady={handleReady}
        />
      </Suspense>

      <AfterWritingBar note={note} title={title} />
    </StudioFrame>
  )
}

export default function KnowledgeStudioPage() {
  const { noteId } = useParams()
  const editor = useNoteEditor(noteId)
  const { note, status, error, reloadFromServer } = editor

  if (status === 'missing') {
    return (
      <StudioFrame back={homeLink}>
        <div className="study-missing">
          <h1>This note isn’t here</h1>
          <p>It may have been deleted, or the link points to a note from another account.</p>
          <Link className="secondary-button" to="/study"><ArrowLeft size={16} /> Back to Study</Link>
        </div>
      </StudioFrame>
    )
  }

  if (!note && status === 'error') {
    return (
      <StudioFrame back={homeLink}>
        <div className="study-missing">
          <h1>Could not open this note</h1>
          <p>{error}</p>
          <button className="secondary-button" onClick={reloadFromServer} type="button"><RotateCw size={16} /> Try again</button>
        </div>
      </StudioFrame>
    )
  }

  if (!note || status === 'loading') {
    return (
      <StudioFrame back={homeLink} status="loading">
        <p className="study-studio-loading" role="status">Opening note…</p>
        <EditorPlaceholder />
      </StudioFrame>
    )
  }

  return <StudioBody key={note.id} {...editor} />
}
