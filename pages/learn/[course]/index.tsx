import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { getImageVersions } from 'utils/imageVersions'
import { apiFetch } from 'utils/apiFetch'

import Head from 'components/Head/Head'
import Page from 'components/Layout/Page/Page'
import CoursesLanding from 'components/Courses/CoursesLanding'
import { COURSE_SEO, buildCourseJsonLd } from 'components/Courses/courseSeo'

const CourseOverview = ({ course }) => {
  const seo = COURSE_SEO[course.id] || {}
  const jsonLd = buildCourseJsonLd(course)

  return (
    <Page>
      <Head
        title={course.name}
        description={course.description}
        url={`/learn/${course.id}`}
        image={seo.image}
        keywords={seo.keywords}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      </Head>
      <CoursesLanding course={course} />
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

  // A course document with no name is a placeholder, not a page. Without this it renders as
  // "undefined • Poly Haven" with JSON-LD missing the properties that make it valid.
  if (!course || !course.name) return { notFound: true }

  // The rendered HTML is identical for every visitor — access state is resolved
  // client-side by UserPatronContext — so it's safe to cache at the edge. Keeps
  // TTFB (and so LCP) low for crawlers and cold visitors alike.
  context.res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=3600')

  return {
    props: {
      ...(await serverSideTranslations(context.locale, ['common'])),
      // Non-asset image versions for _app's ImageVersionsProvider. Fetched here rather than per
      // pageview: getStaticProps runs at build time and on revalidation only.
      imageVersions: await getImageVersions(['site_images/courses']),
      course,
    },
  }
}

export default CourseOverview
