import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, ArrowLeft, FolderPlus, Network, PanelsTopLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ScrollArea } from '../../../components/layout/OneScreen.jsx'
import { useStudy } from '../hooks/StudyContext.jsx'
import useCourseNotes from '../hooks/useCourseNotes.js'
import ActionMenu from '../components/ActionMenu.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import CourseDialog from '../components/CourseDialog.jsx'
import { UnderstandingBar } from '../components/CourseCard.jsx'
import { NoteRow, TopicSection, topicTree } from '../components/CourseNotes.jsx'
import MoveNoteDialog from '../components/MoveNoteDialog.jsx'
import TextPromptDialog from '../components/TextPromptDialog.jsx'
import { notePath, noteTitle, plural, toneClass, treePath } from '../components/studyFormat.js'
import { limits } from '../utils/studyConstants.js'

function MissingCourse() {
  return (
    <section className="study-missing">
      <h1>This course isn’t here</h1>
      <p>It may have been deleted on another device.</p>
      <Link className="secondary-button" to="/study"><ArrowLeft size={16} /> Back to Study</Link>
    </section>
  )
}

export default function StudyCoursePage() {
  const { courseId } = useParams()
  const navigate = useNavigate()
  const study = useStudy()
  const { notes, canvasIds, loading: notesLoading, error: notesError, reload: reloadNotes, createNote, renameNote, removeNote } = useCourseNotes(courseId)
  const [sheet, setSheet] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const course = study.courses.find((item) => item.id === courseId)
  const stats = study.stats[courseId] ?? { notes: 0, nodes: 0, understood: 0, needsReview: 0 }
  const courseTopics = useMemo(() => study.topics.filter((topic) => topic.course_id === courseId), [study.topics, courseId])
  const tree = useMemo(() => topicTree(courseTopics), [courseTopics])
  const notesByTopic = useMemo(() => {
    const topicIds = new Set(courseTopics.map((topic) => topic.id))
    const groups = new Map()
    notes.forEach((note) => {
      const key = note.topic_id && topicIds.has(note.topic_id) ? note.topic_id : null
      groups.set(key, [...(groups.get(key) ?? []), note])
    })
    return groups
  }, [notes, courseTopics])

  if (study.loading) return <p className="empty-copy study-loading" role="status">Opening course…</p>
  if (!course) return <MissingCourse />

  const close = () => setSheet(null)

  async function newNote(topicId = null, kind = 'doc') {
    if (busy) return
    setBusy(true)
    setActionError('')
    try {
      const note = await createNote({ topic_id: topicId, kind })
      navigate(notePath(note.id))
    } catch (createError) {
      setActionError(createError.message)
      setBusy(false)
    }
  }

  const courseFields = { title: course.title, description: course.description ?? '', color: course.color }
  const noteActions = {
    onRename: (note) => setSheet({ kind: 'renameNote', note }),
    onMove: (note) => setSheet({ kind: 'moveNote', note }),
    onDelete: (note) => setSheet({ kind: 'deleteNote', note }),
  }
  const topicActions = {
    busy,
    canvasIds,
    newNote,
    noteActions,
    renameTopic: (topic) => setSheet({ kind: 'renameTopic', topic }),
    addSubtopic: (topic) => setSheet({ kind: 'newTopic', parent: topic }),
    deleteTopic: (topic) => setSheet({ kind: 'deleteTopic', topic }),
  }
  const uncategorised = notesByTopic.get(null) ?? []
  // A note can still name a topic deleted a moment ago; saving that would fail.
  const liveTopic = (id) => (courseTopics.some((topic) => topic.id === id) ? id : null)
  const subtopicCount = (topic) => tree.find((entry) => entry.topic.id === topic.id)?.children.length ?? 0
  const topicNoteCount = (topic) => (notesByTopic.get(topic.id)?.length ?? 0)
    + (tree.find((entry) => entry.topic.id === topic.id)?.children ?? [])
      .reduce((sum, child) => sum + (notesByTopic.get(child.id)?.length ?? 0), 0)

  return (
    <div className={`study-course-page screen-body ${toneClass(course.color)}`}>
      <div className="study-course-side">
      <Link className="study-back" to="/study"><ArrowLeft size={16} aria-hidden="true" /> Study home</Link>

      <header className="study-course-head">
        <span className="study-course-mark is-large" aria-hidden="true">{course.title.trim().slice(0, 1).toUpperCase()}</span>
        <div className="study-course-head-copy">
          <h1>{course.title}{course.archived && <span className="badge study-archived-badge">Archived</span>}</h1>
          {course.description && <p>{course.description}</p>}
          <p className="study-course-stats">
            {plural(stats.notes, 'note')} · {plural(stats.nodes, 'concept')}
            {stats.needsReview > 0 && <> · <span className="study-review-text">{stats.needsReview} to review</span></>}
          </p>
          <UnderstandingBar total={stats.nodes} understood={stats.understood} />
        </div>
        <div className="study-course-actions">
          <button className="primary-button" disabled={busy} onClick={() => newNote()} type="button">
            <Plus size={17} /> {busy ? 'Opening…' : 'New note'}
          </button>
          <button className="secondary-button" disabled={busy} onClick={() => newNote(null, 'canvas')} type="button">
            <PanelsTopLeft size={16} /> New free page
          </button>
          <Link className="secondary-button" to={treePath(course.id)}><Network size={16} /> Knowledge Tree</Link>
          <ActionMenu
            className="study-course-menu"
            items={[
              { label: 'Edit course', icon: Pencil, onSelect: () => setSheet({ kind: 'editCourse' }) },
              { label: 'New topic', icon: FolderPlus, onSelect: () => setSheet({ kind: 'newTopic' }) },
              course.archived
                ? { label: 'Restore from archive', icon: ArchiveRestore, onSelect: () => study.updateCourse(course.id, { ...courseFields, archived: false }).catch(() => {}) }
                : { label: 'Archive course', icon: Archive, onSelect: () => setSheet({ kind: 'archiveCourse' }) },
              { label: 'Delete course', icon: Trash2, onSelect: () => setSheet({ kind: 'deleteCourse' }), danger: true },
            ]}
            label="Course options"
          />
        </div>
      </header>
      </div>

      <section aria-labelledby="study-notes-title" className="study-course-notes">
      {(actionError || notesError) && <p className="form-message form-message-error" role="alert">{actionError || notesError}</p>}

      <div className="study-section-head study-notes-head">
        <h2 id="study-notes-title">Notes</h2>
        <button className="study-ghost-button" onClick={() => setSheet({ kind: 'newTopic' })} type="button">
          <FolderPlus size={16} /> New topic
        </button>
      </div>

      <ScrollArea className="study-course-scroll is-capped" label="Course notes">
      {notesLoading ? (
        <p className="empty-copy" role="status">Loading notes…</p>
      ) : !notes.length && !tree.length ? (
        <div className="study-course-empty">
          <p><strong>Nothing written yet.</strong> Start with one note in your own words: a lecture summary, a definition, a worked example.</p>
          <button className="primary-button" disabled={busy} onClick={() => newNote()} type="button"><Plus size={17} /> Write the first note</button>
        </div>
      ) : (
        <div className="study-topics">
          {tree.map(({ topic, children }) => (
            <TopicSection actions={topicActions} key={topic.id} notes={notesByTopic.get(topic.id) ?? []} topic={topic}>
              {children.length > 0 ? children.map((child) => (
                <TopicSection actions={topicActions} key={child.id} level={1} notes={notesByTopic.get(child.id) ?? []} topic={child} />
              )) : null}
            </TopicSection>
          ))}
          {uncategorised.length > 0 && (
            <section aria-labelledby="study-topic-none" className="study-topic is-loose">
              {tree.length > 0 && (
                <div className="study-topic-head">
                  <h3 id="study-topic-none">Uncategorised</h3>
                  <span className="study-topic-count">{plural(uncategorised.length, 'note')}</span>
                </div>
              )}
              {!tree.length && <h3 className="study-sr-only" id="study-topic-none">All notes</h3>}
              <ul className="study-note-list">
                {uncategorised.map((note) => <NoteRow isCanvas={canvasIds.has(note.id)} key={note.id} note={note} {...noteActions} />)}
              </ul>
            </section>
          )}
        </div>
      )}
      </ScrollArea>
      </section>

      {sheet?.kind === 'editCourse' && (
        <CourseDialog course={course} onClose={close} onSave={(input) => study.updateCourse(course.id, input)} />
      )}
      {sheet?.kind === 'archiveCourse' && (
        <ConfirmDialog
          confirmLabel="Archive course"
          danger={false}
          onClose={close}
          onConfirm={() => study.updateCourse(course.id, { ...courseFields, archived: true })}
          title="Archive this course?"
        >
          <p>“{course.title}” moves to the archived list on Study home. Its notes and concepts stay exactly as they are, and you can restore it any time.</p>
        </ConfirmDialog>
      )}
      {sheet?.kind === 'deleteCourse' && (
        <ConfirmDialog
          confirmLabel="Delete course"
          onClose={close}
          onConfirm={async () => {
            await study.removeCourse(course.id)
            navigate('/study', { replace: true })
          }}
          title="Delete this course?"
        >
          <p>
            Deleting “{course.title}” also deletes everything inside it: {plural(stats.notes, 'note')}, {plural(courseTopics.length, 'topic')} and {plural(stats.nodes, 'concept')} in its Knowledge Tree.
          </p>
          <p className="study-confirm-strong">This cannot be undone. To keep it out of sight instead, archive it.</p>
        </ConfirmDialog>
      )}
      {sheet?.kind === 'newTopic' && (
        <TextPromptDialog
          hint={sheet.parent ? `Inside “${sheet.parent.title}”.` : undefined}
          label="Topic name"
          maxLength={limits.topicTitle}
          onClose={close}
          onSubmit={(title) => study.createTopic(course.id, {
            title,
            parent_topic_id: sheet.parent?.id ?? null,
            sort_order: courseTopics.length,
          })}
          placeholder="e.g. Jurnal Umum"
          submitLabel="Add topic"
          title={sheet.parent ? 'New subtopic' : 'New topic'}
        />
      )}
      {sheet?.kind === 'renameTopic' && (
        <TextPromptDialog
          initialValue={sheet.topic.title}
          label="Topic name"
          maxLength={limits.topicTitle}
          onClose={close}
          onSubmit={(title) => study.updateTopic(sheet.topic.id, {
            title,
            parent_topic_id: sheet.topic.parent_topic_id,
            sort_order: sheet.topic.sort_order,
          })}
          submitLabel="Save"
          title="Rename topic"
        />
      )}
      {sheet?.kind === 'deleteTopic' && (
        <ConfirmDialog
          confirmLabel="Delete topic"
          onClose={close}
          onConfirm={async () => {
            await study.removeTopic(sheet.topic.id)
            reloadNotes()
          }}
          title="Delete this topic?"
        >
          <p>
            “{sheet.topic.title}” is removed{subtopicCount(sheet.topic) > 0 ? `, together with its ${plural(subtopicCount(sheet.topic), 'subtopic')}` : ''}.
            {' '}Its {plural(topicNoteCount(sheet.topic), 'note')} stay in the course as uncategorised notes; nothing you wrote is deleted.
          </p>
        </ConfirmDialog>
      )}
      {sheet?.kind === 'renameNote' && (
        <TextPromptDialog
          initialValue={sheet.note.title}
          label="Note title"
          maxLength={limits.noteTitle}
          onClose={close}
          onSubmit={(title) => renameNote(sheet.note.id, { title, topic_id: liveTopic(sheet.note.topic_id) })}
          submitLabel="Save"
          title="Rename note"
        />
      )}
      {sheet?.kind === 'moveNote' && (
        <MoveNoteDialog
          note={{ ...sheet.note, topic_id: liveTopic(sheet.note.topic_id) }}
          onClose={close}
          onMove={(topicId) => renameNote(sheet.note.id, { title: sheet.note.title, topic_id: topicId })}
          tree={tree}
        />
      )}
      {sheet?.kind === 'deleteNote' && (
        <ConfirmDialog
          confirmLabel="Delete note"
          onClose={close}
          onConfirm={() => removeNote(sheet.note.id)}
          title="Delete this note?"
        >
          <p>“{noteTitle(sheet.note)}” will be deleted. Concepts in the Knowledge Tree that point at it stay; they just lose the link to this note.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
