import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import apiSWR from 'utils/apiSWR'
import { randomWeightSelection } from 'utils/arrayUtils'

import { MdPause, MdPlayArrow, MdClose } from 'react-icons/md'

import { useSiteImg } from 'contexts/ImageVersionsContext'
import { withParams, withoutQuery } from 'utils/cdn'
import styles from './NewsCard.module.scss'

// `{when}` in a card's text is replaced by the time until the card's `when` (UTC ISO), relative to the visitor, so
// nobody has to convert a time zone. English, like the rest of the card text. Kept in step with admin's
// utils/newsCards.ts (relativeWhen / renderWhen), whose editor previews it and validates its length.
const WHEN_TOKEN = '{when}'
const relativeWhen = (when: string, now: number): string => {
  const diff = Date.parse(when) - now
  if (isNaN(diff) || diff <= 0) return 'soon'
  const minutes = Math.ceil(diff / 60000)
  if (minutes < 60) return minutes === 1 ? 'in 1 minute' : `in ${minutes} minutes`
  const hours = Math.round(diff / 3600000)
  if (hours <= 48) return hours === 1 ? 'in 1 hour' : `in ${hours} hours`
  return `in ${Math.round(diff / 86400000)} days`
}
const renderWhen = (text: string, when: string | null, now: number): string =>
  text && text.includes(WHEN_TOKEN) ? text.split(WHEN_TOKEN).join(when ? relativeWhen(when, now) : 'soon') : text

// Red pill on the thumbnail for a stream that is live or about to be. Driven by admin's YouTube cron, which gives each
// phase of a video its own card (`auto.phase`). An upcoming stream's card goes up 48 h ahead, but "LIVE SOON" only
// shows from 8 h before its start (`when`), and stays past it until the stream goes live. Kept in step with admin's
// components/NewsCards/NewsCardPreview.tsx.
const SOON_BADGE_MS = 8 * 3600e3
const liveBadgeOf = (phase: string | null, when: string | null, now: number): string | null => {
  if (phase === 'live') return 'LIVE NOW'
  if (phase === 'soon' && when && Date.parse(when) - now <= SOON_BADGE_MS) return 'LIVE SOON'
  return null
}

export const DisplayNewsCard = ({
  newsKey,
  topText,
  img,
  pausedImg,
  bottomText,
  link,
  isMobile,
  important,
  flags,
  when = null,
  livePhase = null,
}) => {
  const [pause, setPause] = useState(false)
  // Re-render every 30 s while {when} is on screen, so "in 40 minutes" doesn't go stale on an open tab, and on an
  // upcoming stream's card, so "LIVE SOON" appears 8 h out.
  const usesWhen = `${topText}${bottomText}`.includes(WHEN_TOKEN) || livePhase === 'soon'
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    if (!usesWhen) return
    setClock(Date.now())
    const t = setInterval(() => setClock(Date.now()), 30000)
    return () => clearInterval(t)
  }, [usesWhen])
  const liveBadge = liveBadgeOf(livePhase, when, clock)
  const keyPause = `newsPause__${newsKey}`
  const [hide, setHide] = useState(false)
  const keyHide = `newsHide__${newsKey}`
  const explosionVideoRef = useRef(null)

  useEffect(() => {
    const storedPause = JSON.parse(localStorage.getItem(keyPause))
    setPause(storedPause !== null ? storedPause : false)
    const storedHide = JSON.parse(localStorage.getItem(keyHide))
    setHide(storedHide !== null ? storedHide : false)
  }, [newsKey])

  const togglePause = (_) => {
    const v = !pause
    setPause(v)
    localStorage.setItem(keyPause, JSON.stringify(v))
  }

  const hideNews = (_) => {
    setHide(true)
    localStorage.setItem(keyHide, JSON.stringify(true))
  }

  let flagImg = null
  const now = new Date().toISOString()
  for (const flag of flags || []) {
    if (flag.from <= now && flag.to >= now) {
      flagImg = flag.img
      break
    }
  }

  // Trigger explosion when flag animation completes (after 2.5s)
  useEffect(() => {
    if (flagImg && explosionVideoRef.current) {
      const timer = setTimeout(async () => {
        const video = explosionVideoRef.current
        if (video) {
          try {
            video.currentTime = 0 // Reset to beginning
            video.style.opacity = '1' // Make visible
            await video.play()
          } catch (error) {
            console.error('Failed to play explosion video:', error)
          }
        }
      }, 2500) // Match the flagSpawn animation duration

      return () => clearTimeout(timer)
    }
  }, [flagImg, pause])

  if (hide && !important) {
    return null
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.topText}>
        <div className={styles.spacer} />
        <img src="/Logo 256.png" alt="" />
        {renderWhen(topText, when, clock)}
        <div className={styles.spacer} />
        {pausedImg && !isMobile ? (
          pause ? (
            <MdPlayArrow className={styles.pause} onClick={togglePause} />
          ) : (
            <MdPause className={styles.pause} onClick={togglePause} />
          )
        ) : null}
        {!important && <MdClose className={styles.pause} onClick={hideNews} title="Dismiss this news card" />}
      </div>
      <Link href={link} className={styles.img} target="_blank">
        {(pause || isMobile) && pausedImg ? (
          <img
            src={
              ['.png', '.jpg'].includes(withoutQuery(pausedImg).slice(-4).toLowerCase())
                ? withParams(pausedImg, { width: 384, quality: 95 })
                : pausedImg
            }
            alt=""
          />
        ) : withoutQuery(img).endsWith('mp4') ? (
          <video
            width="384"
            autoPlay={true}
            controls={false}
            loop={true}
            disablePictureInPicture={true}
            disableRemotePlayback={true}
            muted={true}
          >
            <source src={img} type="video/mp4" />
            Sorry, your browser doesn't support embedded videos.
          </video>
        ) : (
          <img
            src={
              ['.png', '.jpg'].includes(withoutQuery(img).slice(-4).toLowerCase())
                ? withParams(img, { width: 384, quality: 95 })
                : img
            }
            alt=""
          />
        )}
        {liveBadge && (
          <span className={styles.live}>
            <span className={styles.liveDot} />
            {liveBadge}
          </span>
        )}
        {flagImg && <img src={flagImg} className={`${styles.flag} ${!pause && !isMobile ? styles.flagAnim : ''}`} />}
        {flagImg && !pause && !isMobile && (
          <video
            ref={explosionVideoRef}
            width="400"
            autoPlay={false}
            loop={false}
            disablePictureInPicture={true}
            disableRemotePlayback={true}
            muted={true}
            className={styles.explosion}
            style={{ opacity: 0, pointerEvents: 'none' }}
            onEnded={() => {
              // Hide the video when it finishes playing
              if (explosionVideoRef.current) {
                explosionVideoRef.current.style.opacity = '0'
              }
            }}
          >
            <source src={'https://u.polyhaven.org/HIm/explosion.webm'} type="video/webm" />
          </video>
        )}
      </Link>
      <Link href={link} className={styles.bottomText} target="_blank">
        {renderWhen(bottomText, when, clock)}
      </Link>
    </div>
  )
}

const NewsCard = ({ isMobile }) => {
  const siteImg = useSiteImg()
  const [news, setNews] = useState(null)

  const { data: newsData } = apiSWR(`/news`, { revalidateOnFocus: false })
  useEffect(() => {
    if (newsData && !news) {
      // Remove any items that are hidden
      let availableNews = newsData.filter((n) => {
        {
          if (n.important) {
            return true
          }
          const storedHide = JSON.parse(localStorage.getItem(`newsHide__${n.key}`))
          return !(storedHide !== null ? storedHide : false)
        }
      })

      // Build weights array
      let weights = []
      for (const n of availableNews) {
        weights.push(n.weight || 1)
      }
      if (availableNews.length) {
        setNews(randomWeightSelection(availableNews, weights))
      }
    }
  }, [newsData])

  if (!news) {
    return null
  }

  return (
    <DisplayNewsCard
      newsKey={news.key}
      topText={news.text_top}
      img={siteImg(`site_images/news_cards/${news.image}`)}
      pausedImg={news.image_paused ? siteImg(`site_images/news_cards/${news.image_paused}`) : null}
      bottomText={news.text_bottom}
      link={news.link}
      isMobile={isMobile}
      important={news.important}
      flags={news.flags}
      when={news.when || null}
      livePhase={news.auto?.phase || null}
    />
  )
}

export default NewsCard
