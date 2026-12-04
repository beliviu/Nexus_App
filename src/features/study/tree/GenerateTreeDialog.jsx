import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, RotateCcw, Sparkles, Undo2, X } from 'lucide-react'
import AiUsageLine from '../../../components/ai/AiUsageLine.jsx'
import { formatClock } from '../../../components/ai/usageFormat.js'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAiUsage from '../../../hooks/useAiUsage.js'
import { timeUntil } from '../../../services/ai/usageStats.js'
import { plural } from '../components/studyFormat.js'
import { loadKnowledge } from '../services/knowledgeService.js'
import { nodeTypeById, relationById } from '../utils/studyConstants.js'
import { orderTopics } from '../utils/topicOrder.js'
import { existingTitles, isExisting, linkId, outline, titleOf } from '../utils/treeProposal.js'

// "Generate with NEXUS Core": one course's notes in, a draft tree out, and
// nothing written until the student has reviewed it and pressed Save.
// Closing the sheet keeps the draft (it lives in the page), so a stray tap or
// Esc never throws away an AI request; only Discard does.

function Intro({ course, chapter, noteCount, error, ai, onGenerate }) {
  const none = noteCount === 0
  const spent = ai.usage?.remaining === 0
  return (
    <div className="tree-generate-intro">
      <p>
        NEXUS Core reads the notes of <strong>{chapter ? `${chapter.title} (${course.title})` : course.title}</strong>
        {chapter ? '' : ` (${plural(noteCount, 'note')})`} and drafts a
        Knowledge Tree: the course as the root, its main ideas as branches, and a few cross links.
        You review everything before anything is saved.
      </p>
      <ul className="tree-generate-facts">
        <li>When you press Generate, the text of {chapter ? 'this chapter’s' : 'this course’s'} notes is sent to Google Gemini to draft the tree.</li>
        <li>It uses one of your daily NEXUS Core requests.</li>
        <li>Concepts you already have with the same name are reused, never overwritten.</li>
      </ul>
      <AiUsageLine ai={ai} />
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <div className="tree-dialog-actions">
        <button className="primary-button" disabled={none || spent} onClick={onGenerate} type="button">
          <Sparkles aria-hidden="true" size={16} />Generate
        </button>
      </div>
      {none && <p className="tree-generate-hint">This course has no notes yet. Write a few first, then come back.</p>}
      {spent && !none && (
        <p className="tree-generate-hint">
          No AI requests left today. Generate again after {formatClock(ai.usage.resetAt)} (in {timeUntil(ai.usage.resetAt, ai.now)}).
        </p>
      )}
    </div>
  )
}

function Working({ course, chapter, noteCount, onStop }) {
  return (
    <div className="tree-generate-working" role="status">
      <span aria-hidden="true" className="tree-generate-orbit"><i /><i /><i /></span>
      <p><strong>NEXUS Core is reading {chapter ? `the notes of ${chapter.title}` : `${plural(noteCount, 'note')} from ${course.title}`}…</strong></p>
      <p>Drafting a tree usually takes well under a minute. You can close this sheet; the draft will wait for you here.</p>
      <div className="tree-dialog-actions">
        <button className="secondary-button" onClick={onStop} type="button">Stop</button>
      </div>
    </div>
  )
}

function Review({ course, session, existing, wholeCourse, hasChapters, onClose }) {
  const { draft, notes, choices, problem, error, phase } = session
  const rows = useMemo(() => outline(draft), [draft])
  const byKey = useMemo(() => new Map(draft.concepts.map((concept) => [concept.key, concept])), [draft])
  const saving = phase === 'saving'
  const kept = draft.concepts.filter((concept) => !choices.excluded.has(concept.key)).length
  const reused = draft.concepts.filter((concept) => !choices.excluded.has(concept.key) && isExisting(titleOf(concept, choices), existing)).length

  return (
    <div className="tree-generate-review">
      <p className="tree-generate-summary">
        A draft for <strong>{course.title}</strong>: {plural(kept, 'concept')} kept of {draft.concepts.length}
        {reused > 0 && <>, {reused} already in your tree</>}. Nothing is saved until you press Save.
      </p>
      {notes?.shortened && (
        <p className="tree-generate-note">
          Your notes are long, so only part of them was read{notes.used != null && notes.total != null ? ` (${notes.used} of ${notes.total})` : ''}. The draft may miss a few ideas.
          {wholeCourse && hasChapters && ' For a fuller draft, discard this one and generate one chapter at a time (pick it under “Read”).'}
        </p>
      )}

      <h3 className="tree-generate-heading">Concepts</h3>
      <ul className="tree-generate-outline">
        {rows.map(({ concept, depth }) => {
          const excluded = choices.excluded.has(concept.key)
          const title = titleOf(concept, choices)
          const already = !excluded && isExisting(title, existing)
          return (
            <li
              className={`tree-generate-row${excluded ? ' is-out' : ''}`}
              key={concept.key}
              style={{ '--depth': Math.min(depth, 6) }}
            >
              <input
                aria-label={`Keep ${title || 'this concept'}`}
                checked={!excluded}
                disabled={saving}
                onChange={() => session.toggleConcept(concept.key)}
                type="checkbox"
              />
              <div className="tree-generate-name">
                <input
                  aria-label="Concept name"
                  disabled={excluded || saving}
                  maxLength={200}
                  onChange={(event) => session.renameConcept(concept.key, event.target.value)}
                  value={title}
                />
                <span className="tree-generate-tags">
                  {depth === 0 && <em className="is-root">Course root</em>}
                  {nodeTypeById[concept.type] && depth > 0 && <em>{nodeTypeById[concept.type].label}</em>}
                  {already && <em className="is-existing"><Check aria-hidden="true" size={12} />Already in tree, reused</em>}
                </span>
              </div>
            </li>
          )
        })}
      </ul>

      {draft.links.length > 0 && (
        <>
          <h3 className="tree-generate-heading">Cross links</h3>
          <ul className="tree-generate-links">
            {draft.links.map((link) => {
              const id = linkId(link)
              const source = byKey.get(link.sourceKey)
              const target = byKey.get(link.targetKey)
              const orphan = !source || !target || choices.excluded.has(link.sourceKey) || choices.excluded.has(link.targetKey)
              const dropped = choices.droppedLinks.has(id)
              const relation = relationById[link.type]?.label ?? link.type
              return (
                <li className={`tree-generate-link${dropped || orphan ? ' is-out' : ''}`} key={id}>
                  <span className="tree-generate-link-text">
                    <strong>{source ? titleOf(source, choices) : '?'}</strong>
                    <span className="tree-generate-relation">{relation.toLowerCase()}</span>
                    <strong>{target ? titleOf(target, choices) : '?'}</strong>
                    {orphan && <small>Left out with its concept</small>}
                  </span>
                  {!orphan && (
                    <button
                      aria-label={dropped ? 'Keep this link' : 'Remove this link'}
                      className="icon-button"
                      disabled={saving}
                      onClick={() => session.toggleLink(link)}
                      type="button"
                    >
                      {dropped ? <Undo2 aria-hidden="true" size={16} /> : <X aria-hidden="true" size={16} />}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className="tree-generate-footer">
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        {problem && <p className="tree-generate-problem" role="status">{problem}</p>}
        <div className="tree-dialog-actions">
          <button className="secondary-button" disabled={saving} onClick={() => { session.reset(); onClose() }} type="button">Discard</button>
          <button className="secondary-button" disabled={saving} onClick={session.generate} title="Uses another daily request" type="button">
            <RotateCcw aria-hidden="true" size={15} />Draft again
          </button>
          <button className="primary-button" disabled={saving || Boolean(problem)} onClick={session.save} type="button">
            {saving ? 'Saving…' : 'Save to tree'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Done({ course, saved, onClose }) {
  return (
    <div className="tree-generate-done" role="status">
      <span className="tree-generate-check"><Check aria-hidden="true" size={22} /></span>
      <p>
        <strong>Added {plural(saved.concepts, 'concept')} and {plural(saved.links, 'link')} to {course.title}.</strong>
      </p>
      {saved.skipped > 0 && (
        <p>{plural(saved.skipped, 'link was', 'links were')} left out because the tree’s rules don’t allow {saved.skipped === 1 ? 'it' : 'them'} (a concept has one parent, and there are no loops).</p>
      )}
      <div className="tree-dialog-actions">
        <button className="primary-button" onClick={onClose} type="button">
          View the tree<ArrowRight aria-hidden="true" size={16} />
        </button>
      </div>
    </div>
  )
}

// session: the useTreeDraft(courseId) result, owned by the page.
export default function GenerateTreeDialog({ courses, courseId, onCourse, topics = [], topicId = '', onTopic, session, noteCount, onClose, onDone }) {
  const course = courses.find((item) => item.id === courseId) ?? null
  const ai = useAiUsage()
  const chapters = useMemo(() => orderTopics(topics.filter((topic) => topic.course_id === courseId)), [courseId, topics])
  const chapter = chapters.find((topic) => topic.id === topicId) ?? null
  const [existing, setExisting] = useState(() => new Set())
  const reviewing = session.phase === 'review' || session.phase === 'saving'

  // The course's current concepts, to mark the ones the draft would reuse.
  useEffect(() => {
    if (!reviewing || !courseId) return undefined
    let active = true
    loadKnowledge(courseId)
      .then((knowledge) => active && setExisting(existingTitles(knowledge.nodes)))
      .catch(() => {})
    return () => { active = false }
  }, [courseId, reviewing])

  function finish() {
    session.reset()
    onDone()
  }

  let body
  if (!course) body = null
  else if (session.phase === 'generating') body = <Working chapter={chapter} course={course} noteCount={noteCount} onStop={session.reset} />
  else if (reviewing && session.draft) body = <Review course={course} existing={existing} hasChapters={chapters.length > 0} onClose={onClose} session={session} wholeCourse={!chapter} />
  else if (session.phase === 'done' && session.saved) body = <Done course={course} onClose={finish} saved={session.saved} />
  else body = <Intro ai={ai} chapter={chapter} course={course} error={session.error} noteCount={noteCount} onGenerate={session.generate} />

  return (
    <BottomSheet icon={<Sparkles size={18} />} onClose={session.phase === 'done' ? finish : onClose} title="Generate with NEXUS Core">
      <div className="tree-generate">
        {(session.phase === 'idle' || !course) && (
          <label className="tree-generate-course">
            <span>Course</span>
            <select onChange={(event) => onCourse(event.target.value || null)} value={courseId ?? ''}>
              {!course && <option value="">Choose a course</option>}
              {courses.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
        )}
        {session.phase === 'idle' && course && chapters.length > 0 && onTopic && (
          <label className="tree-generate-course">
            <span>Read</span>
            <select onChange={(event) => onTopic(event.target.value)} value={chapter ? topicId : ''}>
              <option value="">The whole course</option>
              {chapters.map((topic) => (
                <option key={topic.id} value={topic.id}>{`${'\u00a0\u00a0\u00a0'.repeat(topic.depth)}${topic.depth ? '– ' : ''}${topic.title}`}</option>
              ))}
            </select>
          </label>
        )}
        {!course && <p className="tree-generate-hint">Pick the course whose notes NEXUS Core should read.</p>}
        {body}
      </div>
    </BottomSheet>
  )
}
