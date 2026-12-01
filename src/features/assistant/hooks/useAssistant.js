import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { createLocalFallback } from '../../../services/ai/contextManager.js'
import { sendAssistantMessage } from '../../../services/ai/aiRouter.js'
import { toPendingActions } from '../proposals.js'
import { readSharedModules } from '../../intelligence/coreModules.js'
import {
  deleteAssistantConversation,
  loadAssistantMessages,
  loadAssistantOverview,
} from '../../../services/ai/usageTracker.js'

const emptyUsage = []

export function useAssistant() {
  const { user, mode } = useAuth()
  const productivity = useProductivity()
  const [conversations, setConversations] = useState([])
  const [messages, setMessages] = useState([])
  const [usage, setUsage] = useState(emptyUsage)
  const [selectedConversationId, setSelectedConversationId] = useState(null)
  const [loading, setLoading] = useState(mode === 'configured')
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(0)
  // Set once the user opens, starts, or sends something for this account,
  // so the initial load does not replace it with the latest saved chat.
  const actedFor = useRef(null)
  const accountKey = `${mode}:${user?.id ?? ''}`

  const refreshOverview = useCallback(async () => {
    if (mode !== 'configured' || !user?.id) {
      setConversations([])
      setUsage(emptyUsage)
      return
    }
    const result = await loadAssistantOverview(user.id)
    setConversations(result.conversations)
    setUsage(result.usage)
  }, [mode, user?.id])

  useEffect(() => {
    let active = true
    const currentRequestId = ++requestId.current

    async function loadInitialState() {
      const acted = () => actedFor.current === accountKey
      if (mode !== 'configured' || !user?.id) {
        setConversations([])
        if (!acted()) setMessages([])
        setUsage(emptyUsage)
        if (!acted()) setSelectedConversationId(null)
        setLoading(false)
        setError('')
        return
      }

      setLoading(true)
      setError('')
      try {
        const result = await loadAssistantOverview(user.id)
        if (!active || currentRequestId !== requestId.current) return
        setConversations(result.conversations)
        setUsage(result.usage)
        const firstConversation = result.conversations[0]
        if (acted()) return
        if (firstConversation) {
          const history = await loadAssistantMessages(user.id, firstConversation.id)
          if (!active || currentRequestId !== requestId.current || acted()) return
          setSelectedConversationId(firstConversation.id)
          setMessages(history)
        } else {
          setSelectedConversationId(null)
          setMessages([])
        }
      } catch (loadError) {
        if (active && currentRequestId === requestId.current) {
          setError(loadError.message)
        }
      } finally {
        if (active && currentRequestId === requestId.current) setLoading(false)
      }
    }

    loadInitialState()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, user?.id])

  const newConversation = useCallback(() => {
    actedFor.current = accountKey
    setSelectedConversationId(null)
    setMessages([])
    setError('')
  }, [accountKey])

  const openConversation = useCallback(async (conversationId) => {
    if (!user?.id) return
    actedFor.current = accountKey
    setLoadingMessages(true)
    setError('')
    try {
      const history = await loadAssistantMessages(user.id, conversationId)
      setSelectedConversationId(conversationId)
      setMessages(history)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoadingMessages(false)
    }
  }, [accountKey, user?.id])

  const removeConversation = useCallback(async (conversationId) => {
    if (!user?.id || sending) return
    setError('')
    try {
      await deleteAssistantConversation(user.id, conversationId)
      setConversations((current) => current.filter((item) => item.id !== conversationId))
      if (conversationId === selectedConversationId) newConversation()
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }, [newConversation, selectedConversationId, sending, user?.id])

  // `fresh` starts a new conversation, so a command from the Core view is
  // not answered with the history of whatever chat was open before.
  // `focus` names the part of the app the question is about and `noteId`
  // an open note; the server reads only the modules shared in NEXUS Core.
  const sendMessage = useCallback(async (rawMessage, { fresh = false, focus = null, noteId = null } = {}) => {
    const message = rawMessage.trim()
    if (!message || sending) return
    const userMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: message,
      created_at: new Date().toISOString(),
    }
    actedFor.current = accountKey
    const conversationId = fresh ? null : selectedConversationId
    if (fresh) setSelectedConversationId(null)
    setMessages((current) => (fresh ? [userMessage] : [...current, userMessage]))
    setSending(true)
    setError('')

    if (mode !== 'configured') {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: createLocalFallback(message, productivity),
          fallback: true,
          created_at: new Date().toISOString(),
        },
      ])
      setSending(false)
      return
    }

    try {
      const result = await sendAssistantMessage({
        message,
        conversationId,
        modules: readSharedModules(),
        focus,
        noteId,
      })
      setSelectedConversationId(result.conversationId)
      const actions = toPendingActions(result.actions)
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          // Cards replace the text summary while the proposals are on screen.
          content: actions.length ? result.reply || 'Here is what I suggest. Save the ones you want.' : result.answer,
          actions,
          created_at: new Date().toISOString(),
        },
      ])
      try {
        await refreshOverview()
      } catch (refreshError) {
        setError(`Reply received, but usage/history could not refresh: ${refreshError.message}`)
      }
    } catch (requestError) {
      setError(`Gemini did not return a response: ${requestError.message}`)
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: createLocalFallback(message, productivity),
          fallback: true,
          created_at: new Date().toISOString(),
        },
      ])
    } finally {
      setSending(false)
    }
  }, [accountKey, mode, productivity, refreshOverview, selectedConversationId, sending])

  const resolveAction = useCallback((actionId, status) => {
    setMessages((current) => current.map((message) => message.actions
      ? { ...message, actions: message.actions.map((action) => action.id === actionId ? { ...action, status } : action) }
      : message))
  }, [])

  const tokenTotals = useMemo(() => usage.reduce((totals, entry) => ({
    requests: totals.requests + 1,
    tokens: totals.tokens + Number(entry.input_tokens ?? 0) + Number(entry.output_tokens ?? 0),
    estimated: totals.estimated || entry.estimated_tokens,
  }), { requests: 0, tokens: 0, estimated: false }), [usage])

  return {
    conversations,
    messages,
    usage: tokenTotals,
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
    resolveAction,
  }
}
