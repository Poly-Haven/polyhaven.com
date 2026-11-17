import { useEffect } from 'react'
import { PanoViewer } from '@egjs/view360'
import { FullScreen, useFullScreenHandle } from 'react-full-screen'

import { MdFullscreen } from 'react-icons/md'

import Spinner from 'components/UI/Spinner/Spinner'
import IconButton from 'components/UI/Button/IconButton'

import styles from './PanoViewer.module.scss'

const Comp = ({ assetID, files }) => {
  const handle = useFullScreenHandle()

  useEffect(() => {
    const panoViewer = new PanoViewer(document.getElementById('panoViewer'), {
      // From the files list, not built from the slug: assets uploaded since 2026-11 have an unguessable directory in
      // their download paths (admin's utils/assetPaths.ts). The slug form is only a fallback for a missing entry.
      image:
        files?.tonemapped?.url || `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${assetID}.jpg`,
      showPolePoint: true, // So we can look directly up & down
    })

    const resize = () => {
      panoViewer.updateViewportDimensions()
    }

    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
    }
  }, [])

  const toggleFullscreen = () => {
    handle.active ? handle.exit() : handle.enter()
  }

  return (
    <div className={styles.wrapper}>
      <FullScreen handle={handle}>
        <div className={styles.wrapper} id="panoViewer">
          <Spinner />
        </div>
        <div className={styles.buttons}>
          <IconButton icon={<MdFullscreen />} onClick={toggleFullscreen} />
        </div>
      </FullScreen>
    </div>
  )
}

export default Comp
