import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ListChecks, RotateCw, Sparkles } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ScrollArea } from '../../../components/layout/OneScreen.jsx'
import { useStudy } from '../hooks/StudyContext.jsx'
import useNoteEditor from '../hooks/useNoteEditor.js'
import useNoteQuiz from '../hooks/useNoteQuiz.js'
import useNoteSummary from '../hooks/useNoteSummary.js'
import AfterWritingBar from '../components/AfterWritingBar.jsx'
import NoteSummarySheet from '../components/NoteSummarySheet.jsx'
import QuizMakerSheet from '../components/QuizMakerSheet.jsx'
import { bodyHasSummary, withSummary } from '../utils/noteSummary.js'
import { canvasToPlainText } from '../canvas/canvasText.js'
import { isCanvasBody } from '../canvas/canvasModel.js'
import SaveStatus from '../components/SaveStatus.jsx'
import { bodyToPlainText, documentToPlainText } from '../utils/noteText.js'
import { limits } from '../utils/studyConstants.js'

const NoteEditor = lazy(() => import('../editor/NoteEditor.jsx'))
const CanvasEditor = lazy(() => import('../canvas/CanvasEditor.jsx'))

function StudioFrame({ back, status, lastSavedAt, actions = null, wide = false, children }) {
  return (
    <article className="study-studio">
      <div className="study-studio-top">
        {back}
        <span className="study-studio-tools">
          {actions}
          {status && <SaveStatus lastSavedAt={lastSavedAt} status={status} />}
        </span>
      </div>
      {wide ? (
        // A Free page is a sheet that pans and zooms by itself, so it takes the whole width.
        <div className="study-canvas-wrap">{children}</div>
      ) : (
        /* Only the paper scrolls; the bar above and the sticky toolbar stay put. */
        <ScrollArea className="study-paper">
          <div className="study-paper-inner">{children}</div>
        </ScrollArea>
      )}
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
  const canvasRef = useRef(null)

  // A Free page keeps its blocks in `body`; its search text is the blocks in reading order.
  const [isCanvas] = useState(() => isCanvasBody(note.body))
  const handleBody = useCallback((json) => {
    changeRef.current({ title: titleRef.current, body: json, plain_text: documentToPlainText(json) })
  }, [])
  const handleCanvas = useCallback((body) => {
    changeRef.current({ title: titleRef.current, body, plain_text: canvasToPlainText(body) })
  }, [])
  const handleReady = useCallback((editor) => { editorRef.current = editor }, [])
  const handleCanvasReady = useCallback((api) => { canvasRef.current = api }, [])

  // "Summarise": the session lives here so closing the sheet keeps a result.
  const summary = useNoteSummary(note.id)
  const [summaryOpen, setSummaryOpen] = useState(false)
  // "Make questions": the same pattern, so kept drafts survive closing the sheet.
  const quiz = useNoteQuiz(note.id)
  const [quizOpen, setQuizOpen] = useState(false)
  const plainLength = useMemo(() => bodyToPlainText(note.body).trim().length, [note.body])

  // The summary goes into the live editor, so the normal autosave stores it
  // (never written behind the open editor's back); then saved right away.
  async function applySummary(result) {
    if (isCanvas) {
      const api = canvasRef.current
      if (!api) throw new Error('The page is not ready yet. Try again in a moment.')
      api.applySummary(result)
      await flush()
      return
    }
    const editor = editorRef.current
    if (!editor || editor.isDestroyed) throw new Error('The editor is not ready yet. Try again in a moment.')
    editor.commands.setContent(withSummary(editor.getJSON(), result), { emitUpdate: true })
    await flush()
  }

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
    <StudioFrame
      actions={(
        <>
          <button className="study-summarise-button" onClick={() => setQuizOpen(true)} title="Make practice questions" type="button">
            <ListChecks aria-hidden="true" size={15} /><span className="study-summarise-label">{quiz.phase === 'review' ? 'Questions ready' : 'Questions'}</span>
          </button>
          <button className="study-summarise-button" onClick={() => setSummaryOpen(true)} title="Summarise note" type="button">
            <Sparkles aria-hidden="true" size={15} /><span className="study-summarise-label">{summary.phase === 'review' ? 'Summary ready' : 'Summarise'}</span>
          </button>
        </>
      )}
      back={back}
      lastSavedAt={lastSavedAt}
      status={status}
      wide={isCanvas}
    >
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

      {isCanvas ? (
        <div className="study-canvas-frame">
          <Suspense fallback={<EditorPlaceholder />}>
            <CanvasEditor courseId={note.course_id} initialBody={note.body} noteId={note.id} onChange={handleCanvas} onReady={handleCanvasReady} />
          </Suspense>
        </div>
      ) : (
        <>
          <Suspense fallback={<EditorPlaceholder />}>
            <NoteEditor
              courseId={note.course_id}
              initialBody={note.body}
              noteId={note.id}
              onChange={handleBody}
              onReady={handleReady}
            />
          </Suspense>

          <AfterWritingBar note={note} onQuiz={() => setQuizOpen(true)} title={title} />
        </>
      )}

      {summaryOpen && (
        <NoteSummarySheet
          blocked={status === 'conflict' ? 'This note was saved on another device first. Sort that out above, then summarise again to add it. You can still copy this summary.' : ''}
          length={plainLength}
          onClose={() => setSummaryOpen(false)}
          onGenerate={() => summary.generate(flush)}
          onSave={() => summary.save(applySummary)}
          replacing={bodyHasSummary(note.body)}
          session={summary}
          title={title.trim() || 'Untitled note'}
        />
      )}

      {quizOpen && (
        <QuizMakerSheet
          length={plainLength}
          note={note}
          onClose={() => setQuizOpen(false)}
          prepare={flush}
          session={quiz}
          title={title.trim() || 'Untitled note'}
        />
      )}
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
