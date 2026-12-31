import { useTranslation } from 'next-i18next'
import dynamic from 'next/dynamic'
import { useState, useRef, useEffect } from 'react'
import useDivSize from 'hooks/useDivSize'
import { MdChevronLeft, MdChevronRight } from 'react-icons/md'

import { shuffleArray } from 'utils/arrayUtils'
import { useAuthorName } from 'contexts/AuthorNamesContext'
import { useSiteImg } from 'contexts/ImageVersionsContext'
import styles from './Slider.module.scss'

const mod = (a, b) => {
  // Replacement for % that supports negative numbers.
  return ((a % b) + b) % b
}

const imageSet = [
  {
    credit: 'Vishwesh Taskar',
    link: 'https://www.artstation.com/artwork/KO52ZX',
    filename: '1f93945808787492934f.jpg',
  },
  {
    credit: 'ARTI EKSİ SIFIR',
    link: 'https://www.artieksisifir.com/en/selectedworks',
    filename: 'Art Eski Sfr Visualization Studio_beachparking_M1yO.jpg',
  },
  {
    credit: 'Dmitry Kremiansky',
    link: 'https://www.artstation.com/dmitrykremiansky',
    filename: 'Dmitry Kremiansky_winterlake01_O30K.jpg',
  },
  {
    credit: 'Gregory Smith',
    link: 'https://www.artstation.com/artwork/xznOGY',
    filename: 'Gregory Smith_graypier_5C5s.jpg',
  },
  {
    credit: 'Ján Morek',
    link: 'http://www.janmorek.com/',
    filename: 'jan-morek-1.jpg',
  },
  {
    credit: 'Phil Derbyshire',
    link: 'https://www.artstation.com/philderbyshire',
    filename: 'Phil Derbyshire_mossy_forest_uc4U.jpg',
  },
  {
    credit: 'Sebastien Evrard',
    link: 'https://www.artstation.com/artwork/bK5O9n',
    filename: 'Sebastien Evrard_kiara_1_dawn_P9sT.jpg',
  },
  {
    credit: 'seunghee seo',
    link: 'https://www.artstation.com/artwork/68Zdxn',
    filename: 'seunghee seo_railway_bridges_5dJS.jpg',
  },
  {
    credit: 'Rob Tuytel',
    link: 'https://www.artstation.com/tuytel',
    filename: 'grassland_ruine.jpg',
  },
  {
    credit: 'Oleksii',
    link: 'https://www.behance.net/alexgoshenskiy',
    filename: 'Jungle mansion.jpg',
  },
  {
    credit: 'Rob Tuytel',
    link: 'https://www.artstation.com/tuytel',
    filename: 'forest_farmhouse.jpg',
  },
  {
    credit: 'Rob Tuytel',
    link: 'https://www.artstation.com/tuytel',
    filename: 'river_autumn2.jpg',
  },
  {
    credit: 'Rob Tuytel',
    link: 'https://www.artstation.com/tuytel',
    filename: 'medieval_urban_village.jpg',
  },
  {
    credit: 'Julien Rollin',
    link: 'https://www.artstation.com/artwork/Jv6Xv0',
    filename: 'countryside_still.jpeg',
  },
]

const SliderLogoDynamic = dynamic(
  () => {
    return import('./SliderLogo')
  },
  {
    ssr: false,
  }
)

const Slider = () => {
  const siteImg = useSiteImg()
  const authorName = useAuthorName()
  const { t } = useTranslation('common')
  const [imageIndex, setImageIndex] = useState(null)
  const [transitionBusy, setTransitionBusy] = useState(false)
  const [userInControl, setUserInControl] = useState(false)
  const [tick, setTick] = useState(0)
  const [images, setImages] = useState([
    // These placeholder images are probably never shown, so they're just here to keep the array from being empty ¯\_(ツ)_/¯
    {
      credit: 'Rob Tuytel',
      link: 'https://www.artstation.com/tuytel',
      filename: 'placeholder.png',
    },
    {
      credit: 'Rob Tuytel',
      link: 'https://www.artstation.com/tuytel',
      filename: 'placeholder.png',
    },
  ])

  const wrapperRef = useRef(null)
  const { width, height } = useDivSize(wrapperRef)
  const imageA = useRef(null)
  const imageB = useRef(null)

  // Initialize. Once per mount, and the timers are cleared on unmount: they used to outlive the page,
  // and a resize in the first 5 seconds started a second chain.
  useEffect(() => {
    setImages(shuffleArray([...imageSet]))
    let interval
    const timeout = setTimeout((_) => {
      // First tick happens after 5 seconds
      setTick((tick) => tick + 1)
      interval = setInterval((_) => {
        // Subsequent ticks happen every 9 seconds
        setTick((tick) => tick + 1)
      }, 9000)
    }, 5000)
    return () => {
      clearTimeout(timeout)
      clearInterval(interval)
    }
  }, [])

  // Auto change image on tick
  useEffect(() => {
    if (!userInControl && !transitionBusy) {
      setImageIndex(imageIndex === null ? 0 : imageIndex + 1)
    }
  }, [tick])

  // Image change
  useEffect(() => {
    if (!width || !height || imageIndex === null) return
    setTransitionBusy(true)

    const renderCurrent = images[mod(imageIndex, images.length)]
    const renderNext = images[mod(imageIndex + 1, images.length)]

    const imgCurrent = mod(imageIndex, 2) ? imageB : imageA
    const imgNext = mod(imageIndex, 2) ? imageA : imageB

    const urlParams = {
      aspect_ratio: `${width}:${height}`,
      width: width * window.devicePixelRatio,
      height: height * window.devicePixelRatio,
      quality: 95,
    }
    const urlCurrent = encodeURI(siteImg(`site_images/home/slider/${renderCurrent.filename}`, urlParams))
    const urlNext = encodeURI(siteImg(`site_images/home/slider/${renderNext.filename}`, urlParams))

    imgCurrent.current.style.background = `url(${urlCurrent}) no-repeat center center`
    imgCurrent.current.style.backgroundSize = `cover`
    imgCurrent.current.style.zIndex = 3

    // Wait until after transition to fetch next image
    setTimeout(() => {
      if (imgNext.current) {
        imgNext.current.style.zIndex = 1
        imgCurrent.current.style.zIndex = 2
        imgNext.current.style.background = `url(${urlNext}) no-repeat center center`
      }
      setTransitionBusy(false)
    }, 1500)
  }, [imageIndex])

  const render = images[mod(imageIndex, images.length) || 0]

  const egg = new Date().toISOString().substring(5, 10) === '04-01'

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <div className={styles.placeholder} />
      <div
        className={`${styles.sliderImage} ${
          imageIndex === null || mod(imageIndex, 2) ? styles.hidden : styles.visible
        }`}
        ref={imageA}
      />
      <div className={`${styles.sliderImage} ${mod(imageIndex, 2) ? styles.visible : styles.hidden}`} ref={imageB} />
      <div
        className={styles.paddleLeft}
        onClick={(_) => {
          if (transitionBusy) return
          setUserInControl(true)
          setImageIndex(imageIndex - 1)
        }}
      >
        <MdChevronLeft />
      </div>
      <div
        className={styles.paddleRight}
        onClick={(_) => {
          if (transitionBusy) return
          setUserInControl(true)
          setImageIndex(imageIndex + 1)
        }}
      >
        <MdChevronRight />
      </div>
      <div className={`${styles.renderCredit} ${imageIndex === null ? styles.hidden : styles.visible}`}>
        by{' '}
        {render.link ? (
          <a href={render.link} rel="noopener" target="_blank">
            {authorName(render.credit)}
          </a>
        ) : (
          authorName(render.credit)
        )}
      </div>
      {egg ? (
        <SliderLogoDynamic containerWidth={width} containerHeight={height} />
      ) : (
        <>
          <img src="/Logo 256.png" className={styles.logo} alt="" />
          <h1>Poly Haven</h1>
          <p>{t('tagline')}</p>
        </>
      )}
    </div>
  )
}

export default Slider
