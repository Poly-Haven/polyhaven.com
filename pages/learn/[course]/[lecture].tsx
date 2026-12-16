import { useState, useEffect } from 'react'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { getImageVersions } from 'utils/imageVersions'

import Head from 'components/Head/Head'
import Page from 'components/Layout/Page/Page'
import CourseVideo from 'components/Courses/CourseVideo'
import CourseNav from 'components/Courses/CourseNav'
import CourseInfo from 'components/Courses/CourseInfo'
import { useCourseProgress } from 'utils/courseProgress'
import { getAutoplay, setAutoplay } from 'utils/courseProgressLocal'
import { apiFetch } from 'utils/apiFetch'
import styles from 'components/Courses/Courses.module.scss'

const LecturePage = ({ course, lecture }) => {
  const { completed, markCompleted, recordLastLecture } = useCourseProgress(course.id)

  // Auto-advance preference (persisted; read client-side to avoid hydration mismatch).
  const [autoplay, setAutoplayState] = useState(false)
  useEffect(() => {
    setAutoplayState(getAutoplay())
  }, [])
  const toggleAutoplay = () =>
    setAutoplayState((v) => {
      const next = !v
      setAutoplay(next)
      return next
    })

  // The next lecture in overall order (across chapters).
  const flat = (course.chapters || []).flatMap((c) => c.lectures || [])
  const idx = flat.findIndex((l) => l.slug === lecture.slug)
  const nextLecture = idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null

  return (
    <Page>
      {/* Gated: logged-out visitors only see a sign-in prompt, so these read as
          thin, near-duplicate pages. Keep them out of the index and let the
          course landing page rank instead. */}
      <Head
        title={`${lecture.name} • ${course.name}`}
        description={lecture.description}
        url={`/learn/${course.id}/${lecture.slug}`}
        noindex
      />
      <div className={styles.stage}>
        <div className={styles.video}>
          <CourseVideo
            key={lecture.slug}
            course={course}
            lecture={lecture}
            nextLecture={nextLecture}
            autoplay={autoplay}
            onComplete={() => markCompleted(lecture.slug)}
            onPlay={() => recordLastLecture(lecture.slug)}
          />
        </div>
        <aside className={styles.sidebar}>
          <CourseNav
            course={course}
            activeLecture={lecture.slug}
            completed={completed}
            autoplay={autoplay}
            onToggleAutoplay={toggleAutoplay}
          />
        </aside>
      </div>

      <CourseInfo course={course} />
    </Page>
  )
}

export async function getServerSideProps(context) {
  // Interpolated into the API path, so reject anything that isn't a plain slug.
  const courseId = String(context.params.course)
  if (!/^[a-zA-Z0-9_-]+$/.test(courseId)) return { notFound: true }
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'
  const course = await apiFetch(`${baseUrl}/courses/${courseId}`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)

  if (!course) return { notFound: true }

  let lecture = null
  for (const chapter of course.chapters || []) {
    for (const l of chapter.lectures || []) {
      if (l.slug === context.params.lecture) lecture = l
    }
  }
  if (!lecture) return { notFound: true }

  return {
    props: {
      ...(await serverSideTranslations(context.locale, ['common'])),
      // Non-asset image versions for _app's ImageVersionsProvider. Fetched here rather than per
      // pageview: getStaticProps runs at build time and on revalidation only.
      imageVersions: await getImageVersions(['site_images/courses']),
      course,
      lecture,
    },
  }
}

export default LecturePage
