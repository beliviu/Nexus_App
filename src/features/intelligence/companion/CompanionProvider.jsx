import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAssistant } from '../../assistant/hooks/useAssistant.js'
import { useCapture } from '../../capture/CaptureContext.jsx'
import useSpeechInput from '../../capture/useSpeechInput.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import CoreOrb from '../CoreOrb.jsx'
import { coreModules, readSharedModules, setModuleShared } from '../coreModules.js'
import { buildInsights } from '../insights.js'
import useCoreState from '../useCoreState.js'
import { maxMessageLength } from '../components/Composer.jsx'
import CompanionMenu from './CompanionMenu.jsx'
import CompanionPanel from './CompanionPanel.jsx'
import { pageCommands, pageFocus, useOpenNote } from './pageFocus.js'

const holdDelay = 450

// The NEXUS Companion: one orb in the corner of every page except NEXUS Core
// itself. Tap opens a chat that knows which page it came from; holding it
// (or right-click, or the context-menu key) opens quick commands, including
// Quick capture, which the orb replaces.
export default function CompanionProvider() {
  const location = useLocation()
  const openCapture = useCapture()
  const assistant = useAssistant({ restore: false })
  const { sending, sendMessage } = assistant
  const productivity = useProductivity()
  const [panelOpen, setPanelOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [pendingAsk, setPendingAsk] = useState(null)
  const holdTimer = useRef(null)
  const held = useRef(false)
  const orbRef = useRef(null)
  const speech = useSpeechInput((heard) => setDraft((current) => `${current} ${heard}`.trim().slice(0, maxMessageLength)))

  const page = pageFocus(location.pathname)
  const noteId = useOpenNote()
  const commands = pageCommands(page.focus, noteId)
  const { tasks, schedules, habits, habit_logs: habitLogs, goals, transactions } = productivity
  const attention = useMemo(
    () => buildInsights({ tasks, schedules, habits, habit_logs: habitLogs, goals, transactions })
      .some((insight) => insight.tone === 'attention'),
    [tasks, schedules, habits, habitLogs, goals, transactions],
  )
  const core = useCoreState({ sending, listening: speech.listening, attention })
  const onCorePage = location.pathname.startsWith('/assistant')

  useEffect(() => {
    if (onCorePage) {
      setPanelOpen(false)
      setMenuOpen(false)
    }
  }, [onCorePage])

  // A question about a module that is not shared waits for consent.
  function ask(prompt, { fromCommand = false } = {}) {
    const needs = coreModules.find((module) => module.id === page.focus)
    if (fromCommand && needs && !readSharedModules().includes(needs.id)) {
      setPendingAsk({ prompt, module: needs })
      setPanelOpen(true)
      return
    }
    setPendingAsk(null)
    setDraft('')
    setPanelOpen(true)
    void sendMessage(prompt, {
      focus: page.focus,
      noteId: page.focus === 'knowledge' ? noteId : null,
    })
  }

  function shareAndAsk() {
    setModuleShared(pendingAsk.module.id, true)
    const { prompt } = pendingAsk
    setPendingAsk(null)
    ask(prompt)
  }

  function startHold(event) {
    if (event.button !== undefined && event.button !== 0) return
    held.current = false
    clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => {
      held.current = true
      setMenuOpen(true)
      navigator.vibrate?.(12)
    }, holdDelay)
  }

  function endHold() {
    clearTimeout(holdTimer.current)
  }

  function handleClick() {
    // The click that ends a long press must not also open the chat.
    if (held.current) {
      held.current = false
      return
    }
    setMenuOpen(false)
    setPanelOpen(true)
  }

  useEffect(() => () => clearTimeout(holdTimer.current), [])

  return (
    <>
      {!onCorePage && (
        <button
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`NEXUS Companion: ${core.label}. Hold for quick commands.`}
          className={`capture-fab companion-orb is-${core.state}`}
          onClick={handleClick}
          onContextMenu={(event) => { event.preventDefault(); endHold(); setMenuOpen(true) }}
          onPointerCancel={endHold}
          onPointerDown={startHold}
          onPointerLeave={endHold}
          onPointerUp={endHold}
          ref={orbRef}
          title="NEXUS Companion · hold for quick commands"
          type="button"
        >
          <CoreOrb size={40} state={core.state} />
        </button>
      )}
      {menuOpen && !onCorePage && (
        <CompanionMenu
          anchorRef={orbRef}
          commands={commands}
          onAsk={(prompt) => { setMenuOpen(false); ask(prompt, { fromCommand: true }) }}
          onCapture={() => { setMenuOpen(false); openCapture() }}
          onClose={() => setMenuOpen(false)}
          pageLabel={page.label}
        />
      )}
      {panelOpen && (
        <CompanionPanel
          assistant={assistant}
          commands={commands}
          core={core}
          draft={draft}
          noteOpen={page.focus === 'knowledge' && Boolean(noteId)}
          onAsk={ask}
          onCancelShare={() => setPendingAsk(null)}
          onCapture={() => { setPanelOpen(false); openCapture() }}
          onClose={() => setPanelOpen(false)}
          onDraft={setDraft}
          onShareAndAsk={shareAndAsk}
          page={page}
          pendingAsk={pendingAsk}
          speech={speech}
        />
      )}
    </>
  )
}
