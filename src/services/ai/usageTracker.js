import { getSupabaseClient } from '../supabase/client.js'

function throwOnSupabaseError(error, operation) {
  if (error) throw new Error(`${operation} failed: ${error.message}`)
}

async function requireClient(userId) {
  if (!userId) throw new Error('Sign in before opening saved assistant data.')
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured for saved assistant data.')
  return client
}

export async function loadAssistantOverview(userId) {
  const client = await requireClient(userId)
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const [conversationsResult, usageResult] = await Promise.all([
    client
      .from('ai_conversations')
      .select('id,title,created_at,updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(30),
    client
      .from('ai_usage_logs')
      .select('id,status,input_tokens,output_tokens,estimated_tokens,created_at')
      .eq('user_id', userId)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: false })
      .limit(500),
  ])
  throwOnSupabaseError(conversationsResult.error, 'Loading assistant conversations')
  throwOnSupabaseError(usageResult.error, 'Loading AI usage')
  return {
    conversations: conversationsResult.data ?? [],
    usage: usageResult.data ?? [],
  }
}

// Every AI request of the last days, for the usage view.
export async function loadUsageRows(userId, days) {
  const client = await requireClient(userId)
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await client
    .from('ai_usage_logs')
    .select('status,input_tokens,output_tokens,estimated_tokens,error_code,created_at')
    .eq('user_id', userId)
    .gte('created_at', cutoff)
    .order('created_at', { ascending: false })
    .limit(1000)
  throwOnSupabaseError(error, 'Loading AI usage')
  return data ?? []
}

export async function deleteAssistantConversation(userId, conversationId) {
  const client = await requireClient(userId)
  const { error } = await client
    .from('ai_conversations')
    .delete()
    .eq('user_id', userId)
    .eq('id', conversationId)
    .select('id')
    .single()
  throwOnSupabaseError(error, 'Deleting the conversation')
}

export async function loadAssistantMessages(userId, conversationId) {
  if (!conversationId) return []
  const client = await requireClient(userId)
  const { data, error } = await client
    .from('ai_messages')
    .select('id,role,content,blocks,created_at')
    .eq('user_id', userId)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(200)
  throwOnSupabaseError(error, 'Loading assistant messages')
  return (data ?? []).map((message) => ({ ...message, saved: true, blocks: Array.isArray(message.blocks) ? message.blocks : [] }))
}

// Moves one pending proposal of the user's own saved reply to saved or
// dismissed (migration 11). Returns false if it was already resolved.
export async function setProposalStatus(userId, messageId, proposalId, status) {
  const client = await requireClient(userId)
  const { data, error } = await client.rpc('set_ai_proposal_status', {
    target_message_id: messageId,
    target_proposal_id: proposalId,
    new_status: status,
  })
  throwOnSupabaseError(error, 'Updating the proposal')
  return data
}
