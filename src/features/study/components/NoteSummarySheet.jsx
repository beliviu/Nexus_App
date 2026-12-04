import { useState } from 'react'
import { Check, Copy, RotateCcw, Sparkles } from 'lucide-react'
import AiUsageLine from '../../../components/ai/AiUsageLine.jsx'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAiUsage from '../../../hooks/useAiUsage.js'
import { summaryText } from '../utils/noteSummary.js'

export const minSummaryLength = 200

// "Summarise" for one note. `session` is the useNoteSummary() result, owned by
// the opener so closing the sheet never loses a generated summary.
//
//   length     plain-text length of the note (short notes cannot be summarised)
//   replacing  the note already has a summary, which the new one replaces
//   blocked    a reason adding is not possible right now (e.g. a save conflict)
//   onGenerate / onSave   start a request / add the reviewed summary
export default function NoteSummarySheet({ session, title, length, replacing, blocked, onGenerate, onSave, onClose }) {
  const ai = useAiUsage()
  const [copied, setCopied] = useState(false)
  const { phase, summary, error } = session
  const tooShort = length < minSummaryLength
  const spent = ai.usage?.remaining === 0

  function close() {
    // Closing while it works cancels; a finished one starts fresh next time.
    if (phase === 'generating' || phase === 'done') session.reset()
    onClose()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(summaryText(summary))
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  let body
  if (phase === 'generating') {
    body = (
      <div className="note-summary-working" role="status">
        <span aria-hidden="true" className="note-summary-pulse"><i /><i /><i /></span>
        <p><strong>NEXUS Core is reading “{title}”…</strong></p>
        <p>This usually takes a few seconds. Closing this sheet cancels it.</p>
        <button className="secondary-button" onClick={session.reset} type="button">Stop</button>
      </div>
    )
  } else if (phase === 'done') {
    body = (
      <div className="note-summary-done" role="status">
        <Check aria-hidden="true" size={26} />
        <p><strong>The summary is at the top of the note.</strong></p>
        <button className="primary-button" onClick={close} type="button">Close</button>
      </div>
    )
  } else if ((phase === 'review' || phase === 'saving') && summary) {
    const saving = phase === 'saving'
    body = (
      <>
        <div className="note-summary-result">
          {summary.overview && <p>{summary.overview}</p>}
          {summary.points.length > 0 && (
            <div>
              <h3>Key points</h3>
              <ul>{summary.points.map((point, index) => <li key={index}>{point}</li>)}</ul>
            </div>
          )}
          {summary.terms.length > 0 && (
            <div>
              <h3>Key terms</h3>
              <dl>
                {summary.terms.map((item, index) => (
                  <div key={index}><dt>{item.term}</dt><dd>{item.meaning}</dd></div>
                ))}
              </dl>
            </div>
          )}
        </div>
        <p className="note-summary-hint">
          {blocked || (replacing
            ? 'Nothing is saved yet. Replacing swaps the earlier summary at the top of the note; your own text stays as it is.'
            : 'Nothing is saved yet. Adding puts it in a box at the top of the note; your own text stays as it is.')}
        </p>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        <div className="note-summary-actions is-sticky">
          <button className="secondary-button" disabled={saving} onClick={() => { session.reset(); onClose() }} type="button">Discard</button>
          <button className="secondary-button" disabled={saving || spent} onClick={onGenerate} title="Uses another AI request" type="button">
            <RotateCcw aria-hidden="true" size={15} />Again
          </button>
          <button className="secondary-button" disabled={saving} onClick={copy} type="button">
            {copied ? <Check aria-hidden="true" size={15} /> : <Copy aria-hidden="true" size={15} />}{copied ? 'Copied' : 'Copy'}
          </button>
          {!blocked && (
            <button className="primary-button" disabled={saving} onClick={onSave} type="button">
              {saving ? 'Saving…' : replacing ? 'Replace summary' : 'Add to top of note'}
            </button>
          )}
        </div>
      </>
    )
  } else {
    body = (
      <>
        <p className="note-summary-intro">
          NEXUS Core writes a short overview of <strong>{title}</strong> with its key points and terms.
          When you press Summarise, this note’s text is sent to Google Gemini. It uses one AI request,
          and you review the summary before anything is saved.
        </p>
        <AiUsageLine ai={ai} />
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        {tooShort && <p className="note-summary-hint">This note is too short to summarise. Write a bit more first (at least {minSummaryLength} characters).</p>}
        <div className="note-summary-actions">
          <button className="primary-button" disabled={tooShort || spent} onClick={onGenerate} type="button">
            <Sparkles aria-hidden="true" size={16} />Summarise
          </button>
        </div>
      </>
    )
  }

  return (
    <BottomSheet icon={<Sparkles size={18} />} onClose={close} title="Summarise note">
      <div className="note-summary">{body}</div>
    </BottomSheet>
  )
}
