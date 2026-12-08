import { useEffect, useState } from 'react'
import NewsCard, { DisplayNewsCard } from 'components/Library/Grid/GridItem/NewsCard'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'

import Head from 'components/Head/Head'
import Page from 'components/Layout/Page/Page'

import styles from 'components/Library/Grid/Grid.module.scss'

// The YouTube cron's cards (utils/youtubeNews.ts in admin) as it will write them, to check them visually. The image is
// YouTube's own thumbnail URL here; the real cards use the cron's copy on our CDN. Upcoming-stream cards are shown at a
// few distances from their start, to check how {when} reads.
const YT = {
  title: 'Cape Town to Joburg - an HDRI Road Trip',
  img: 'https://i.ytimg.com/vi/m6YCeOhorzo/maxresdefault.jpg',
  link: 'https://www.youtube.com/watch?v=m6YCeOhorzo',
}
const YT_SAMPLES: { label: string; top?: string; bottom: string; offset?: number; phase?: string }[] = [
  { label: 'New upload', bottom: '▶ Watch the video' },
  { label: 'A long title, as the cron cuts it (40 max)', top: 'A very long title about photogrammetry…', bottom: '▶ Watch the video' },
  { label: 'Stream starts in 38 minutes', bottom: '▶ Watch live {when}', offset: 38 * 60e3, phase: 'soon' },
  { label: 'Stream starts in 5 hours', bottom: '▶ Watch live {when}', offset: 5 * 3600e3, phase: 'soon' },
  { label: 'Stream starts in 36 hours (no badge until 8 h out)', bottom: '▶ Watch live {when}', offset: 36 * 3600e3, phase: 'soon' },
  { label: 'Stream started 10 min ago, not live yet', bottom: '▶ Watch live {when}', offset: -10 * 60e3, phase: 'soon' },
  { label: 'Stream live now', bottom: '▶ Watch live now', phase: 'live' },
  { label: 'Stream replay', bottom: '▶ Watch the replay' },
]

function YoutubeSamples() {
  // Client-only: {when} is relative to the moment the page is opened.
  const [t0, setT0] = useState(null)
  useEffect(() => setT0(Date.now()), [])
  if (!t0) return null
  return (
    <>
      <h2>YouTube cron samples</h2>
      <div className={styles.grid}>
        {YT_SAMPLES.map((s) => (
          // Fixed to the card's own width, so a long label can't widen the cell and stretch the card around its image.
          <div key={s.label} style={{ width: 386 }}>
            <p style={{ margin: '0 0 0.5em' }}>{s.label}</p>
            <DisplayNewsCard
              newsKey={`testnc-yt-${s.label}`}
              topText={s.top || YT.title}
              img={YT.img}
              pausedImg={null}
              bottomText={s.bottom}
              link={YT.link}
              isMobile={false}
              important={false}
              flags={[]}
              when={s.offset === undefined ? null : new Date(t0 + s.offset).toISOString()}
              livePhase={s.phase || null}
            />
          </div>
        ))}
      </div>
      <h2>Live /news</h2>
    </>
  )
}

export default function HomePage() {
  return (
    <Page>
      <Head title="Test Newscards" description="Page for testing probability of news cards!" url="/testnc" noindex />
      <div dir="ltr" style={{ textAlign: 'left' }}>
        <YoutubeSamples />
        <div className={styles.grid}>
          {Array.from({ length: 24 }).map((_, index) => (
            <NewsCard key={index} isMobile={false} />
          ))}
        </div>
      </div>
    </Page>
  )
}

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common'])),
    },
  }
}
