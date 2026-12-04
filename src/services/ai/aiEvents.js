// Tells the usage view that an AI request just finished (or failed).
export const aiUsedEvent = 'nexus-ai-used'

export const announceAiUse = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(aiUsedEvent))
}
