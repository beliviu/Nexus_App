// Reading NEXUS Core replies aloud with the browser's own speech synthesis.
// The on/off choice is shared by the Core page and the Companion.

const storageKey = 'nexus-core-voice'
const listeners = new Set()

export const synth = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'
  ? window.speechSynthesis
  : null

function readEnabled() {
  try {
    return window.localStorage.getItem(storageKey) === 'on'
  } catch {
    return false
  }
}

let enabled = synth ? readEnabled() : false
let speaking = false

function emit() {
  listeners.forEach((listener) => listener())
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getEnabled = () => enabled
export const getSpeaking = () => speaking

export function setEnabled(next) {
  enabled = Boolean(next) && Boolean(synth)
  try {
    window.localStorage.setItem(storageKey, enabled ? 'on' : 'off')
  } catch {
    // Storage can be blocked; the choice still holds for this visit.
  }
  if (!enabled) stopSpeaking()
  emit()
}

// Only the prose: code and JSON blocks, links, markup and emoji are dropped.
export function speakableText(raw) {
  if (!raw) return ''
  return String(raw)
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\bhttps?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    .split('\n')
    .filter((line) => !/^\s*([{}[\]]|"[^"]+"\s*:)/.test(line))
    .filter((line) => !/^\s*\|?\s*:?-{3,}/.test(line))
    .map((line) => line
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*[-*+•]\s+/, '')
      .replace(/^\s*\|/, '')
      .replace(/\|\s*$/, '')
      .replace(/\s*\|\s*/g, ', ')
      .replace(/(\*\*|__|\*|~~)/g, '')
      .replace(/(^|\s)_([^_]+)_(?=\s|$|[.,!?])/g, '$1$2')
      .replace(/[#*_~^=]+/g, ' ')
      .replace(/\p{Extended_Pictographic}/gu, '')
      .replace(/\s+/g, ' ')
      .replace(/(\s*,)+\s*$/, '')
      .trim())
    .filter(Boolean)
    .map((line) => (/[.!?:;,]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .trim()
}

const indonesianWords = new Set(('yang dan di ke dari untuk ini itu dengan kamu anda tidak ada akan sudah bisa saya aku '
  + 'adalah atau juga belum lagi karena kita nya hari tugas jadwal besok sekarang jangan coba mau perlu '
  + 'masih harus kalau agar supaya pada oleh seperti banyak sedikit sebelum sesudah setelah jam menit '
  + 'minggu bulan uang belajar ujian kebiasaan target catatan semangat bagus baik').split(' '))
const englishWords = new Set(('the and you your is are to of for with this that have has today it on in be '
  + 'will can not no at as by from an a or if what when how my me we our do does was were next '
  + 'tasks task schedule habit habits money study goal goals tomorrow now').split(' '))

export function guessLanguage(text) {
  let id = 0
  let en = 0
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (indonesianWords.has(word)) id += 1
    if (englishWords.has(word)) en += 1
  }
  return id > en ? 'id' : 'en'
}

function pickVoice(language) {
  const voices = synth.getVoices()
  const matching = voices.filter((voice) => voice.lang?.toLowerCase().replace('_', '-').startsWith(language))
  if (!matching.length) return null
  if (language === 'id') return matching.find((voice) => voice.localService) ?? matching[0]
  const preferred = (navigator.languages ?? []).find((tag) => tag.toLowerCase().startsWith('en'))?.toLowerCase()
  return matching.find((voice) => preferred && voice.lang.toLowerCase().replace('_', '-') === preferred)
    ?? matching.find((voice) => /en-(us|gb)/i.test(voice.lang) && voice.localService)
    ?? matching.find((voice) => /en-(us|gb)/i.test(voice.lang))
    ?? matching[0]
}

// Long utterances are cut short on some engines, so speech goes out in
// sentence-sized pieces.
function chunks(text, limit = 220) {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text]
  const parts = []
  let current = ''
  for (const sentence of sentences) {
    if ((current + sentence).length > limit && current) {
      parts.push(current.trim())
      current = ''
    }
    if (sentence.length > limit) {
      sentence.split(/(?<=,)\s+/).forEach((piece) => {
        if ((current + piece).length > limit && current) {
          parts.push(current.trim())
          current = ''
        }
        current += `${piece} `
      })
    } else {
      current += sentence
    }
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

let run = 0

export function stopSpeaking() {
  if (!synth) return
  run += 1
  if (synth.speaking || synth.pending) synth.cancel()
  if (speaking) {
    speaking = false
    emit()
  }
}

export function speakReply(raw) {
  if (!synth || !enabled) return
  const text = speakableText(raw)
  if (!text) return
  stopSpeaking()
  const current = run
  const language = guessLanguage(text)
  const voice = pickVoice(language)
  const parts = chunks(text)
  const finish = () => {
    if (current !== run) return
    speaking = false
    emit()
  }
  parts.forEach((part, index) => {
    const utterance = new window.SpeechSynthesisUtterance(part)
    utterance.lang = voice?.lang ?? (language === 'id' ? 'id-ID' : 'en-US')
    if (voice) utterance.voice = voice
    utterance.rate = 1
    if (index === parts.length - 1) utterance.onend = finish
    utterance.onerror = finish
    synth.speak(utterance)
  })
  speaking = true
  emit()
}

// Voices load late on Chrome; asking once warms the list.
if (synth) {
  synth.getVoices()
  synth.addEventListener?.('voiceschanged', () => synth.getVoices())
}
