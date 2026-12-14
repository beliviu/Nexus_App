import { useEffect, useState } from 'react'
import { studyAvailable } from '../../study/services/studyClient.js'

const none = { courses: [], concepts: [], conceptLinks: [] }

// Study concepts join the galaxy as their own constellations. Without a
// Supabase account (demo mode) or when Study cannot load, the galaxy simply
// shows the rest, so this never blocks the page. The Study services load
// only here, so they stay out of the app's first download.
export default function useStudyGalaxy() {
  const [state, setState] = useState(() => ({ ...none, ready: !studyAvailable }))

  useEffect(() => {
    if (!studyAvailable) return undefined
    let live = true
    Promise.all([import('../../study/services/studyService.js'), import('../../study/services/knowledgeService.js')])
      .then(([studyService, knowledgeService]) => Promise.all([studyService.listCourses(), knowledgeService.loadKnowledge()]))
      .then(([courses, knowledge]) => {
        if (live) setState({ courses, concepts: knowledge.nodes, conceptLinks: knowledge.edges, ready: true })
      })
      .catch((error) => {
        console.warn('Study is left out of the galaxy:', error.message)
        if (live) setState({ ...none, ready: true })
      })
    return () => { live = false }
  }, [])

  return state
}
