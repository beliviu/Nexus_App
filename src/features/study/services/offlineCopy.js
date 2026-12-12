// Saves every study note on the device in the background, so any of them can be
// read without a connection, not only the ones opened before.
import { saveOffline } from '../../../services/offline/cache.js'
import { studyAvailable, studyDb } from './studyClient.js'
import { listCards } from './quizService.js'
import * as study from './studyService.js'

export async function saveStudyCopy() {
  if (!studyAvailable) return
  const [courses] = await Promise.all([
    study.listCourses(), study.listTopics(), study.loadCourseStats(), study.listRecentNotes(), study.listAllNotes(),
  ])
  await Promise.all(courses.map((course) => study.listNotes(course.id)))
  // Practice cards too; before quizzes are switched on there are none to keep.
  await listCards().catch(() => {})
  const db = await studyDb()
  const { data, error } = await db.from('study_notes').select('*').order('updated_at', { ascending: false }).limit(300)
  if (error) throw new Error(error.message)
  await Promise.all((data ?? []).map((note) => saveOffline(`study:note:${note.id}`, note)))
}
