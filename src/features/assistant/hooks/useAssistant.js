import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext.jsx'
import { useProductivity } from '../../productivity/ProductivityContext.jsx'
import { createLocalFallback } from '../../../services/ai/contextManager.js'
import { sendAssistantMessage } from '../../../services/ai/aiRouter.js'
import { toProposalBlocks } from '../proposals.js'
import { readSharedModules } from '../../intelligence/coreModules.js'
import {
  deleteAssistantConversation,
  loadAssistantMessages,
  loadAssistantOverview,
  setProposalStatus,
} from '../../../services/ai/usageTracker.js'

const emptyUsage = []

// `restore: false` is for the Companion: it starts empty and does not load
// the saved conversation list or the latest chat.
export function useAssistant({ restore = true } = {}) {
  const { user, mode } = useAuth()
  const productivity = useProductivity()
  const [conversations, setConversations] = useState([])
  const [messages, setMessages] = useState([])
  const [usage, setUsage] = useState(emptyUsage)
  const [selectedConversationId, setSelectedConversationId] = useState(null)
  const [loading, setLoading] = useState(restore && mode === 'configured')
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(0)
  // Set once the user opens, starts, or sends something for this account,
  // so the initial load does not replace it with the latest saved chat.
  const actedFor = useRef(null)
  const accountKey = `${mode}:${user?.id ?? ''}`

  const refreshOverview = useCallback(async () => {
    if (!restore) return
    if (mode !== 'configured' || !user?.id) {
      setConversations([])
      setUsage(emptyUsage)
      return
    }
    const result = await loadAssistantOverview(user.id)
    setConversations(result.conversations)
    setUsage(result.usage)
  }, [mode, restore, user?.id])

  useEffect(() => {
    let active = true
    const currentRequestId = ++requestId.current

    async function loadInitialState() {
      const acted = () => actedFor.current === accountKey
      if (!restore) {
        if (!acted()) {
          setMessages([])
          setSelectedConversationId(null)
        }
        setLoading(false)
        return
      }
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
  }, [mode, restore, user?.id])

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
      // A function with saved blocks returns the message id and its cards; an
      // older one only lists proposals, which then last for this session.
      const saved = Array.isArray(result.blocks) && typeof result.messageId === 'string'
      const blocks = saved ? result.blocks : toProposalBlocks(result.actions)
      setMessages((current) => [
        ...current,
        {
          id: saved ? result.messageId : crypto.randomUUID(),
          saved,
          role: 'assistant',
          content: saved
            ? result.text || result.reply || result.answer
            : blocks.length ? result.reply || 'Here is what I suggest. Save the ones you want.' : result.answer,
          blocks,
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

  // Resolves a proposal and remembers it on the server for saved replies.
  const resolveProposal = useCallback(async (message, blockId, status) => {
    setMessages((current) => current.map((item) => item.id === message.id
      ? { ...item, blocks: item.blocks.map((block) => block.id === blockId ? { ...block, status } : block) }
      : item))
    if (!message.saved || !user?.id) return
    try {
      const updated = await setProposalStatus(user.id, message.id, blockId, status)
      if (!updated) {
        setError('The action completed, but NEXUS could not save the proposal status. Do not retry it; refresh first.')
      }
    } catch (statusError) {
      setError(status === 'saved' || status === 'applied'
        ? `The action completed, but NEXUS could not save the proposal status. Do not retry it; refresh first. ${statusError.message}`
        : statusError.message)
    }
  }, [user?.id])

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
    resolveProposal,
  }
}
