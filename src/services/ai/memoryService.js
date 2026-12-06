import { getSupabaseClient } from '../supabase/client.js'

const demoStorageKey = 'nexus-ai-memories-demo'
const memoryChangedEvent = 'nexus-ai-memories-changed'
const memoryTypes = new Set(['profile', 'project', 'experience'])

function notifyMemoryChange(detail) {
  window.dispatchEvent(new CustomEvent(memoryChangedEvent, { detail }))
}

function validateMemory(input) {
  const memoryType = typeof input?.memory_type === 'string' ? input.memory_type : ''
  const title = typeof input?.title === 'string' ? input.title.trim() : ''
  const content = typeof input?.content === 'string' ? input.content.trim() : ''
  if (!memoryTypes.has(memoryType)) throw new Error('Choose a valid memory type.')
  if (!title || title.length > 120) throw new Error('Memory titles must contain 1 to 120 characters.')
  if (!content || content.length > 2000) throw new Error('Memory details must contain 1 to 2,000 characters.')
  return { memory_type: memoryType, title, content }
}

function readDemoMemories() {
  try {
    const data = JSON.parse(localStorage.getItem(demoStorageKey) ?? '[]')
    return Array.isArray(data)
      ? data.filter((item) =>
        item && typeof item.id === 'string' && memoryTypes.has(item.memory_type) &&
        typeof item.title === 'string' && typeof item.content === 'string' &&
        typeof item.updated_at === 'string')
      : []
  } catch {
    return []
  }
}

function writeDemoMemories(memories) {
  localStorage.setItem(demoStorageKey, JSON.stringify(memories))
}

async function getClient(userId) {
  if (!userId) throw new Error('Sign in before managing saved AI memories.')
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured for saved AI memories.')
  return client
}

export async function listAssistantMemories(userId, mode) {
  if (mode === 'demo') return readDemoMemories().sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const client = await getClient(userId)
  const { data, error } = await client
    .from('ai_memories')
    .select('id,memory_type,title,content,created_at,updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(`Loading AI memories failed: ${error.message}`)
  return data ?? []
}

export async function createAssistantMemory(input, userId, mode) {
  const memory = validateMemory(input)
  if (mode === 'demo') {
    const now = new Date().toISOString()
    const created = { ...memory, id: crypto.randomUUID(), created_at: now, updated_at: now }
    writeDemoMemories([created, ...readDemoMemories()])
    notifyMemoryChange({ operation: 'saved', memory: created })
    return created
  }
  const client = await getClient(userId)
  const { data, error } = await client
    .from('ai_memories')
    .insert({ ...memory, user_id: userId })
    .select('id,memory_type,title,content,created_at,updated_at')
    .single()
  if (error) throw new Error(`Saving AI memory failed: ${error.message}`)
  notifyMemoryChange({ operation: 'saved', memory: data })
  return data
}

export async function updateAssistantMemory(id, input, expectedUpdatedAt, userId, mode) {
  const memory = validateMemory(input)
  if (mode === 'demo') {
    const memories = readDemoMemories()
    const index = memories.findIndex((item) => item.id === id && item.updated_at === expectedUpdatedAt)
    if (index < 0) throw new Error('This memory changed elsewhere. Reload it before editing again.')
    memories[index] = { ...memories[index], ...memory, updated_at: new Date().toISOString() }
    writeDemoMemories(memories)
    notifyMemoryChange({ operation: 'saved', memory: memories[index] })
    return memories[index]
  }
  const client = await getClient(userId)
  const { data, error } = await client
    .from('ai_memories')
    .update(memory)
    .eq('user_id', userId)
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('id,memory_type,title,content,created_at,updated_at')
    .maybeSingle()
  if (error) throw new Error(`Updating AI memory failed: ${error.message}`)
  if (!data) throw new Error('This memory changed elsewhere. Reload it before editing again.')
  notifyMemoryChange({ operation: 'saved', memory: data })
  return data
}

export async function deleteAssistantMemory(id, expectedUpdatedAt, userId, mode) {
  if (mode === 'demo') {
    const memories = readDemoMemories()
    const next = memories.filter((item) => item.id !== id || item.updated_at !== expectedUpdatedAt)
    if (next.length === memories.length) throw new Error('This memory changed elsewhere. Reload it before deleting again.')
    writeDemoMemories(next)
    notifyMemoryChange({ operation: 'deleted', id })
    return
  }
  const client = await getClient(userId)
  const { data, error } = await client
    .from('ai_memories')
    .delete()
    .eq('user_id', userId)
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('id')
    .maybeSingle()
  if (error) throw new Error(`Deleting AI memory failed: ${error.message}`)
  if (!data) throw new Error('This memory changed elsewhere. Reload it before deleting again.')
  notifyMemoryChange({ operation: 'deleted', id })
}
