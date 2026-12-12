import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, CircleAlert, Gauge, History, Plus, ShieldCheck, Sparkles } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import AiUsageCard, { AiUsageStatus } from '../../components/ai/AiUsageCard.jsx'
import Card from '../../components/ui/Card.jsx'
import { ScreenPage, ScrollArea } from '../../components/layout/OneScreen.jsx'
import useAiUsage from '../../hooks/useAiUsage.js'
import BottomSheet from '../../components/ui/BottomSheet.jsx'
import { useAssistant } from '../assistant/hooks/useAssistant.js'
import useSpeechInput from '../capture/useSpeechInput.js'
import { useProductivity } from '../productivity/ProductivityContext.jsx'
import CoreOrb from './CoreOrb.jsx'
import useCoreState from './useCoreState.js'
import useSpokenReplies from './useSpokenReplies.js'
import { coreModules, readSharedModules, setModuleShared } from './coreModules.js'
import { buildInsights, systemOverview } from './insights.js'
import { CoreHero, InsightList, QuickCommands, SystemOverview } from './components/CorePanels.jsx'
import Composer, { maxMessageLength } from './components/Composer.jsx'
import ConversationList from './components/ConversationList.jsx'
import MoneyReport from './components/MoneyReport.jsx'
import MemoryManager from './components/MemoryManager.jsx'
import ReplyBlocks from './components/ReplyBlocks.jsx'
import VoiceToggle from './components/VoiceToggle.jsx'

// NEXUS Core: the Assistant page. Wide screens show the conversation and the
// Core panel side by side (plus the history rail on the widest). Phones
// switch between the Core view and the chat.
export default function IntelligenceCenter() {
  const {
    conversations,
    messages,
    mode,
    loading,
    loadingMessages,
    sending,
    error,
    selectedConversationId,
    newConversation,
    openConversation,
    removeConversation,
    sendMessage,
    resolveProposal,
  } = useAssistant()
  const productivity = useProductivity()
  const ai = useAiUsage()
  const [usageOpen, setUsageOpen] = useState(false)
  const [view, setView] = useState('core')
  const [draft, setDraft] = useState('')
  const [messageError, setMessageError] = useState('')
  const [report, setReport] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [pendingAsk, setPendingAsk] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const messageEndRef = useRef(null)
  const handledRequest = useRef(null)
  const speech = useSpeechInput((heard) => setDraft((current) => `${current} ${heard}`.trim().slice(0, maxMessageLength)))

  const { tasks, schedules, habits, habit_logs: habitLogs, goals, transactions } = productivity
  const insights = useMemo(
    () => buildInsights({ tasks, schedules, habits, habit_logs: habitLogs, goals, transactions }),
    [tasks, schedules, habits, habitLogs, goals, transactions],
  )
  const overview = useMemo(
    () => systemOverview({ tasks, schedules, habits, habit_logs: habitLogs, transactions }),
    [tasks, schedules, habits, habitLogs, transactions],
  )
  const attentionCount = insights.filter((insight) => insight.tone === 'attention').length
  const core = useCoreState({ sending, listening: speech.listening, attention: attentionCount > 0 })
  const voice = useSpokenReplies(messages, { listening: speech.listening })

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  function showChat() {
    if (view === 'chat') return
    setView('chat')
    window.scrollTo({ top: 0 })
  }

  // Commands, insights and the Core message box start a fresh conversation.
  // A question about a module that is not shared asks before sending it.
  function ask(prompt, { fresh = true, focus = null, noteId = null } = {}) {
    const needs = coreModules.find((module) => module.id === focus)
    if (needs && !readSharedModules().includes(needs.id)) {
      setPendingAsk({ prompt, fresh, focus, noteId, module: needs })
      return
    }
    setReport(null)
    setDraft('')
    setMessageError('')
    showChat()
    voice.expectReply()
    void sendMessage(prompt, { fresh, focus, noteId })
  }

  function shareAndAsk() {
    const { module, ...request } = pendingAsk
    setModuleShared(module.id, true)
    setPendingAsk(null)
    ask(request.prompt, request)
  }

  // Other pages hand over a question through the router state.
  useEffect(() => {
    const request = location.state?.ask
    const conversationId = location.state?.open
    if ((!request?.prompt && !conversationId) || handledRequest.current === location.key) return
    handledRequest.current = location.key
    navigate(location.pathname, { replace: true, state: null })
    // The Companion's "Open in NEXUS Core" continues its conversation here.
    if (conversationId) handleOpenConversation(conversationId)
    else ask(request.prompt, { focus: request.focus ?? null, noteId: request.noteId ?? null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  function submitFrom(fresh) {
    return (event) => {
      event.preventDefault()
      const message = draft.trim()
      if (!message) {
        setMessageError('Write a message before sending.')
        return
      }
      if (message.length > maxMessageLength) {
        setMessageError('Messages must be 2,000 characters or fewer.')
        return
      }
      ask(message, { fresh })
    }
  }

  function updateDraft(value) {
    setDraft(value)
    if (messageError) setMessageError('')
  }

  function handleNewConversation() {
    setDraft('')
    setMessageError('')
    newConversation()
  }

  function handleOpenConversation(conversationId) {
    setHistoryOpen(false)
    showChat()
    void openConversation(conversationId)
  }

  function handleDeleteConversation(conversation) {
    if (!window.confirm(`Delete “${conversation.title}” and its messages?`)) return
    void removeConversation(conversation.id)
  }

  const listProps = {
    conversations,
    loading,
    mode,
    selectedId: selectedConversationId,
    sending,
    onOpen: handleOpenConversation,
    onDelete: handleDeleteConversation,
  }

  return (
    <ScreenPage className={`core-page is-${view}`}>
      {mode === 'demo' && (
        <div className="assistant-notice" role="status">
          <CircleAlert size={16} />
          <p>
            Gemini is offline in local demo mode. Replies use a small, deterministic local
            fallback and are not sent to an AI service or saved as chat history.
          </p>
        </div>
      )}

      {error && (
        <div className="assistant-error" role="alert">
          <CircleAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="screen-body core-layout">
        <aside className="core-rail">
          <Card className="assistant-history-card">
            <div className="assistant-history-heading">
              <h2>Conversations</h2>
              <button
                className="assistant-new-button"
                type="button"
                onClick={handleNewConversation}
                aria-label="Start a new conversation"
                title="New conversation"
              >
                <Plus size={16} />
              </button>
            </div>
            <ConversationList {...listProps} />
          </Card>
          <AiUsageCard ai={ai} />
        </aside>

        <Card className="assistant-chat-card core-chat">
          <div className="assistant-chat-topline">
            <button className="core-back" onClick={() => setView('core')} type="button">
              <ChevronLeft size={17} /> Core
            </button>
            <div className="core-chat-identity">
              <CoreOrb size={30} state={core.state} />
              <span>
                <strong>NEXUS</strong>
                <small>{sending || speech.listening ? core.label : mode === 'configured' ? 'Gemini · private to your account' : 'Local guidance · no AI calls'}</small>
              </span>
            </div>
            <span className="core-chat-actions">
              <VoiceToggle voice={voice} />
              <button className="icon-button core-history-button" onClick={() => setHistoryOpen(true)} type="button" aria-label="Conversation history" title="Conversation history">
                <History size={17} />
              </button>
              {mode === 'configured' && (
                <button className="assistant-new-label" type="button" onClick={handleNewConversation}>
                  <Plus size={14} /> <span>New chat</span>
                </button>
              )}
            </span>
          </div>

          <div className="assistant-messages" aria-live="polite">
            {loadingMessages ? (
              <div className="assistant-chat-empty" role="status">Loading conversation…</div>
            ) : messages.length ? (
              messages.map((message) => (
                <article className={`assistant-message ${message.role}${message.fallback ? ' fallback' : ''}`} key={message.id}>
                  {message.role === 'assistant' && (
                    <span className="assistant-message-icon"><Sparkles size={14} /></span>
                  )}
                  <div className="assistant-message-content">
                    <div className="assistant-message-meta">
                      <strong>{message.role === 'user' ? 'You' : 'NEXUS'}</strong>
                      {message.fallback && <span>LOCAL FALLBACK</span>}
                    </div>
                    <p>{message.content}</p>
                    <ReplyBlocks disabled={sending} message={message} onResolveProposal={resolveProposal} />
                  </div>
                </article>
              ))
            ) : (
              <div className="assistant-chat-empty">
                <CoreOrb size={64} state={core.state} />
                <h2>How may I assist you?</h2>
                <p>
                  {mode === 'configured'
                    ? 'Ask about your day, or pick a quick command. NEXUS reads only the tasks, schedule, habits, and goals your question needs.'
                    : 'Try a quick command. Local replies are rule-based and never pretend to be Gemini.'}
                </p>
              </div>
            )}
            {sending && (
              <div className="assistant-thinking" role="status">
                <CoreOrb size={26} state="processing" />
                <span>Reading your data and thinking…</span>
              </div>
            )}
            <div ref={messageEndRef} />
          </div>

          <Composer
            draft={draft}
            error={messageError}
            id="assistant-message"
            onDraft={updateDraft}
            onSubmit={submitFrom(false)}
            placeholder="Ask about your day, priorities, habits…"
            sending={sending}
            speech={speech}
          />
        </Card>

        <ScrollArea className="core-home" label="NEXUS Core overview">
          <CoreHero attentionCount={attentionCount} core={core} mode={mode} />
          {/* The rail with the full card is hidden below 1200px. */}
          <div className="core-usage-compact">
            <AiUsageStatus ai={ai} onOpen={() => setUsageOpen(true)} />
          </div>
          <div className="core-ask phone-only">
            <Composer
              compact
              draft={draft}
              error={messageError}
              id="core-ask"
              onDraft={updateDraft}
              onSubmit={submitFrom(true)}
              placeholder="Ask NEXUS anything…"
              sending={sending}
              speech={speech}
            />
          </div>
          <SystemOverview items={overview} />
          {productivity.loading ? (
            <p className="core-all-clear" role="status">Reading your data…</p>
          ) : (
            <InsightList disabled={sending} insights={insights} onAsk={ask} onReport={setReport} />
          )}
          <QuickCommands disabled={sending} onAsk={ask} onReport={setReport} />
          <MemoryManager />
          <section className="core-section phone-only" aria-labelledby="core-recent-title">
            <div className="core-section-heading">
              <h2 className="core-section-title" id="core-recent-title">Recent conversations</h2>
              {conversations.length > 3 && (
                <button className="core-link-button" onClick={() => setHistoryOpen(true)} type="button">All</button>
              )}
            </div>
            <ConversationList {...listProps} limit={3} />
            {messages.length > 0 && (
              <button className="secondary-button core-resume" onClick={showChat} type="button">Back to the open chat</button>
            )}
          </section>
        </ScrollArea>
      </div>

      {usageOpen && (
        <BottomSheet icon={<Gauge size={17} />} onClose={() => setUsageOpen(false)} title="AI usage">
          <AiUsageCard ai={ai} />
        </BottomSheet>
      )}
      {historyOpen && (
        <BottomSheet icon={<History size={17} />} onClose={() => setHistoryOpen(false)} title="Conversations">
          <ConversationList {...listProps} />
        </BottomSheet>
      )}
      {report === 'money' && <MoneyReport disabled={sending} onAsk={ask} onClose={() => setReport(null)} transactions={transactions} />}
      {pendingAsk && (
        <BottomSheet icon={<ShieldCheck size={17} />} onClose={() => setPendingAsk(null)} title={`Share ${pendingAsk.module.label}?`}>
          <div className="core-share">
            <p>
              This question needs your {pendingAsk.module.label} data, which is kept on this device right now.
              Sharing lets NEXUS Core send the relevant part of it to Gemini when you ask something.
              You can turn it off again on this page at any time.
            </p>
            <div className="core-share-actions">
              <button className="primary-button" onClick={shareAndAsk} type="button">Share and ask</button>
              <button className="secondary-button" onClick={() => setPendingAsk(null)} type="button">Not now</button>
            </div>
          </div>
        </BottomSheet>
      )}
    </ScreenPage>
  )
}
