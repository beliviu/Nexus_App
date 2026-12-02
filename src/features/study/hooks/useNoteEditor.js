import { useCallback, useEffect, useRef, useState } from 'react'
import * as study from '../services/studyService.js'

// Autosave for one note.
//
//   const { note, status, change, flush, reloadFromServer, overwrite } = useNoteEditor(noteId)
//
// `change({ title?, body?, plain_text? })` is called on every edit; the save
// is debounced and one save runs at a time. Status is one of:
//   'loading'   the note is being opened
//   'saved'     everything typed is stored
//   'dirty'     there are edits waiting for the debounce
//   'saving'    a save is in flight
//   'error'     the last save failed (it is retried on the next edit); see `error`
//   'conflict'  another device saved first. Nothing was overwritten: choose
//               reloadFromServer() (drop local edits) or overwrite() (keep them)
//   'missing'   the note does not exist (or is not yours)
//
// `note` holds the last known server copy, with the newest local edits
// merged in; the editor should treat it as the source for its first render
// only and manage live content itself.

const debounceMs = 1200

export default function useNoteEditor(noteId) {
  const [note, setNote] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [lastSavedAt, setLastSavedAt] = useState(null)

  const versionRef = useRef(null)
  const pendingRef = useRef(null)
  const savingRef = useRef(false)
  const timerRef = useRef(null)
  const idRef = useRef(noteId)
  const conflictRef = useRef(false)

  const save = useCallback(async () => {
    if (savingRef.current || conflictRef.current || !pendingRef.current) return
    const content = pendingRef.current
    const id = idRef.current
    pendingRef.current = null
    savingRef.current = true
    setStatus('saving')
    try {
      const result = await study.saveNoteContent(id, content, versionRef.current)
      if (id !== idRef.current) return
      versionRef.current = result.version
      setLastSavedAt(result.updated_at)
      setError('')
      setStatus(pendingRef.current ? 'dirty' : 'saved')
    } catch (saveError) {
      if (id !== idRef.current) return
      // Keep what failed, unless something newer was typed meanwhile.
      pendingRef.current = pendingRef.current ?? content
      if (saveError.code === 'conflict') {
        conflictRef.current = true
        setStatus('conflict')
      } else {
        setError(saveError.message)
        setStatus('error')
      }
    } finally {
      savingRef.current = false
    }
    if (pendingRef.current && !conflictRef.current && !timerRef.current) {
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        save()
      }, debounceMs)
    }
  }, [])

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const loaded = await study.getNote(idRef.current)
      versionRef.current = loaded.version
      pendingRef.current = null
      conflictRef.current = false
      setNote(loaded)
      setLastSavedAt(loaded.updated_at)
      setError('')
      setStatus('saved')
    } catch (loadError) {
      setError(loadError.message)
      setStatus(loadError.code === 'not_found' ? 'missing' : 'error')
    }
  }, [])

  useEffect(() => {
    idRef.current = noteId
    clearTimeout(timerRef.current)
    timerRef.current = null
    pendingRef.current = null
    conflictRef.current = false
    setNote(null)
    if (noteId) load()
    return () => {
      // Switching notes: store the old note's last edits before moving on.
      // idRef still names the old note here; the next effect run changes it.
      clearTimeout(timerRef.current)
      timerRef.current = null
      save()
    }
  }, [noteId, load, save])

  const change = useCallback((edit) => {
    if (!note) return
    // Titles and bodies arrive separately; merge them into one pending save.
    const base = pendingRef.current ?? {
      title: note.title,
      body: note.body,
      plain_text: note.plain_text,
    }
    pendingRef.current = { ...base, ...edit }
    setNote((current) => (current ? { ...current, ...edit } : current))
    if (conflictRef.current) return
    setStatus(savingRef.current ? 'saving' : 'dirty')
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      save()
    }, debounceMs)
  }, [note, save])

  // Save right now: before leaving the page, switching notes, or closing the tab.
  const flush = useCallback(async () => {
    clearTimeout(timerRef.current)
    timerRef.current = null
    await save()
  }, [save])

  // Another device saved first: take its version, keep my edits, save again.
  const overwrite = useCallback(async () => {
    if (!pendingRef.current) return
    try {
      const latest = await study.getNote(idRef.current)
      versionRef.current = latest.version
      conflictRef.current = false
      await save()
    } catch (overwriteError) {
      setError(overwriteError.message)
      setStatus('error')
    }
  }, [save])

  const reloadFromServer = useCallback(() => load(), [load])

  // Don't lose the last edits when the tab is hidden or closed.
  useEffect(() => {
    function handleHide() {
      if (document.visibilityState === 'hidden') flush()
    }
    function handleUnload(event) {
      if (pendingRef.current && !conflictRef.current) {
        flush()
        event.preventDefault()
        event.returnValue = ''
      }
    }
    document.addEventListener('visibilitychange', handleHide)
    window.addEventListener('beforeunload', handleUnload)
    return () => {
      document.removeEventListener('visibilitychange', handleHide)
      window.removeEventListener('beforeunload', handleUnload)
      // Leaving the editor (route change) flushes whatever is waiting.
      flush()
    }
  }, [flush])

  return { note, status, error, lastSavedAt, change, flush, overwrite, reloadFromServer }
}
