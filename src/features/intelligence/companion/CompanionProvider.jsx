import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAssistant } from '../../assistant/hooks/useAssistant.js'
import { useCapture } from '../../capture/CaptureContext.jsx'
import useSpeechInput from '../../capture/useSpeechInput.js'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import CoreOrb from '../CoreOrb.jsx'
import { coreModules, readSharedModules, setModuleShared } from '../coreModules.js'
import { buildInsights } from '../insights.js'
import useCoreState from '../useCoreState.js'
import useSpokenReplies from '../useSpokenReplies.js'
import { maxMessageLength } from '../components/Composer.jsx'
import CompanionMenu from './CompanionMenu.jsx'
import CompanionPanel from './CompanionPanel.jsx'
import { pageCommands, pageFocus, useOpenNote } from './pageFocus.js'
import useLongPress from './useLongPress.js'

const CompanionContext = createContext(null)

// The NEXUS Companion: a chat that knows which page it was opened from.
// Phones open it from the orb in the middle of the bottom bar (the Core
// Dock); wide screens from the orb in the corner. Tap opens the panel;
// holding the dock orb starts the microphone, holding the corner orb opens
// quick commands. Hidden on NEXUS Core, which has its own message box.
export default function CompanionProvider({ children }) {
  const location = useLocation()
  const openCapture = useCapture()
  const assistant = useAssistant({ restore: false })
  const { sending, sendMessage } = assistant
  const productivity = useProductivity()
  const [panelOpen, setPanelOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [pendingAsk, setPendingAsk] = useState(null)
  const orbRef = useRef(null)
  const speech = useSpeechInput((heard) => setDraft((current) => `${current} ${heard}`.trim().slice(0, maxMessageLength)))

  const page = pageFocus(location.pathname)
  const noteId = useOpenNote()
  const commands = pageCommands(page.focus, noteId)
  const { tasks, schedules, habits, habit_logs: habitLogs, goals, transactions } = productivity
  const attentionCount = useMemo(
    () => buildInsights({ tasks, schedules, habits, habit_logs: habitLogs, goals, transactions })
      .filter((insight) => insight.tone === 'attention').length,
    [tasks, schedules, habits, habitLogs, goals, transactions],
  )
  const core = useCoreState({ sending, listening: speech.listening, attention: attentionCount > 0 })
  const onCorePage = location.pathname.startsWith('/assistant')
  const voice = useSpokenReplies(assistant.messages, { active: panelOpen && !onCorePage, listening: speech.listening })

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
    voice.expectReply()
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

  function open() {
    setMenuOpen(false)
    setPanelOpen(true)
  }

  // Hold to talk: open the panel with the microphone already listening.
  function openListening() {
    setMenuOpen(false)
    setPanelOpen(true)
    if (speech.supported && !speech.listening && !sending) speech.toggle()
  }

  const cornerPress = useLongPress({ onTap: open, onHold: () => setMenuOpen(true) })
  const value = { open, openListening, core, attentionCount, onCorePage }

  return (
    <CompanionContext.Provider value={value}>
      {children}
      {!onCorePage && (
        <button
          {...cornerPress}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`NEXUS Companion: ${core.label}. Hold for quick commands.`}
          className={`capture-fab companion-orb is-${core.state}`}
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
          onClose={() => {
            if (speech.listening) speech.toggle()
            setPanelOpen(false)
          }}
          onDraft={setDraft}
          onShareAndAsk={shareAndAsk}
          page={page}
          pendingAsk={pendingAsk}
          speech={speech}
          voice={voice}
        />
      )}
    </CompanionContext.Provider>
  )
}

export function useCompanion() {
  return useContext(CompanionContext)
}
