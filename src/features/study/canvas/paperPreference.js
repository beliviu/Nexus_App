import { paperStyles } from './canvasModel.js'

const key = 'nexus.canvasPaper'
const browserStorage = () => (typeof localStorage === 'undefined' ? null : localStorage)

// The paper a new Free page starts on: the one last picked on this device.
export function rememberedPaper(storage = browserStorage()) {
  try {
    const value = storage?.getItem(key)
    return paperStyles.includes(value) ? value : 'theme'
  } catch {
    return 'theme'
  }
}

export function rememberPaper(paper, storage = browserStorage()) {
  if (!paperStyles.includes(paper)) return
  try { storage?.setItem(key, paper) } catch { /* private mode: the choice just is not kept */ }
}
