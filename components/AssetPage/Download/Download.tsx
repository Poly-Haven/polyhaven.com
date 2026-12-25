import { useTranslation, Trans } from 'next-i18next'
import { useState, useEffect, useReducer } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { filesize } from 'filesize'
import { v4 as uuid } from 'uuid'
import apiSWR from 'utils/apiSWR'

import { MdFileDownload, MdMenu, MdArrowBack, MdInfo } from 'react-icons/md'
import { GoFileZip } from 'react-icons/go'
import { IoMdUnlock } from 'react-icons/io'

import Button from 'components/UI/Button/Button'
import Dropdown from 'components/UI/Dropdown/Dropdown'
import DownloadOptions from './DownloadOptions'
import Loader from 'components/UI/Loader/Loader'
import Spinner from 'components/UI/Spinner/Spinner'
import IconBlender from 'components/UI/Icons/Blender'
import IconGltf from 'components/UI/Icons/glTF'
import IconUSD from 'components/UI/Icons/USD'
import IconMaterialX from 'components/UI/Icons/MaterialX'
import IconFile from 'components/UI/Icons/File'
import HeartLock from 'components/UI/Icons/HeartLock'
import Heart from 'components/UI/Icons/Heart'

import { sortRes } from 'utils/arrayUtils'
import { urlBaseName } from 'utils/stringUtils'
import { countVaultAssets, isUpcomingVaultId, isVaultLocked, vaultsByStatus } from 'utils/vaults'
import threeDFormats from 'constants/3D_formats.json'
import { useUserPatron } from 'contexts/UserPatronContext'

import { assetImg } from 'utils/cdn'

import styles from './Download.module.scss'

// Just to keep TS happy, these functions/objects exist in /public/download-js/download.js, which is loaded in _document.tsx
declare const startDownload
declare const UAParser
declare const downloadStatus

const Download = ({ assetID, data, files, setPreview, patron, texelDensity, callback, vault, scheduleText }) => {
  const { t } = useTranslation('asset')
  const router = useRouter()
  const { earlyAccess } = useUserPatron()
  const [busyDownloading, setBusyDownloading] = useState(false)
  const [dlOptions, setDlOptions] = useState(false)
  const [zipList, dispatch] = useReducer(reducer, { files: [] })
  const [prefRes, setRes] = useState('4k')
  const [prefFmt, setFmt] = useState('exr')
  const [tempUUID, setTempUUID] = useState(uuid())
  const [isClient, setIsClient] = useState(false)
  const [downloadError, setDownloadError] = useState(null)

  const [currentPatrons, setCurrentPatrons] = useState(0)
  const [targetPatrons, setTargetPatrons] = useState(0)
  const [totalVaultedAssets, setTotalVaultedAssets] = useState(0)
  const [numEaAssets, setNumEaAssets] = useState(0)

  // Set client flag after hydration
  useEffect(() => {
    setIsClient(true)
  }, [])

  // A released asset keeps its vault id, so both of these key off the lock rather than off `vault`
  // - otherwise every formerly-vaulted asset page would fetch two endpoints it never reads.
  const locked = isVaultLocked(data)

  // Only fetch milestones when needed
  const { data: milestones, error: milestonesError } = apiSWR(
    locked || data.date_published * 1000 > Date.now() ? '/milestones' : null,
    { revalidateOnFocus: false }
  )

  // Only fetch vaults when needed
  const { data: vaults, error: vaultsError } = apiSWR(locked ? '/vaults' : null, { revalidateOnFocus: false })

  useEffect(() => {
    if (milestones && !milestonesError) {
      setCurrentPatrons(milestones.numPatrons)
      setNumEaAssets(milestones.numEaAssets)
    }
  }, [milestones, milestonesError])

  useEffect(() => {
    if (vaults && !vaultsError) {
      if (vaults[vault]) {
        setTargetPatrons(vaults[vault].target)
      }
      // Only locked vaults count: this number sells a Patreon tier ("along with N other vaulted
      // assets"), so counting released ones would overstate what the money actually buys.
      setTotalVaultedAssets(countVaultAssets(vaultsByStatus(vaults, 'locked')))
    }
  }, [vaults, vaultsError, vault])

  const isHDRI = data.type === 0

  function reducer(state, action) {
    const data = action.key
    if (action.add) {
      for (const f of state.files) {
        if (data.md5 === f.md5) {
          return { files: state.files }
        }
      }
      return { files: [...state.files, data] }
    } else {
      return { files: state.files.filter((k) => k.md5 !== data.md5) }
    }
  }

  const selectMap = (key, add) => {
    dispatch({ key, add })
  }

  useEffect(() => {
    setRes(localStorage.getItem(`assetPref_${data.type}_resolution`) || '4k')
    setFmt(localStorage.getItem(`assetPref_${data.type}_format`) || 'exr')
  }, [prefRes, prefFmt])

  if (!files) {
    return (
      <div className={styles.downloadBtnWrapper}>
        <div className={styles.downloadBtn}>
          <span className={styles.error}>
            No files?
            <br />
            <em>Try refresh, otherwise please report this to us.</em>
          </span>
        </div>
      </div>
    )
  }

  // Asset is still locked in a vault, user is not a patron. Note this is the lock, not `vault`:
  // assets released when their vault was unlocked keep the id so we can credit the vault.
  if (locked && !earlyAccess) {
    if (!patron.rewards || !patron.rewards.includes('Early Access')) {
      // A vault that hasn't been announced has no page, name or goal to show yet. It is still
      // released freely once it has one, and it has to say so - without the goal line this reads as
      // a permanent paywall.
      const upcoming = isUpcomingVaultId(vault)
      return (
        <div className={styles.unreleased}>
          <h3>
            <HeartLock /> {t('asset:vaulted.title')}
          </h3>
          <p>
            {upcoming ? (
              t('asset:vaulted.locked-in-upcoming')
            ) : (
              <Trans
                i18nKey="asset:vaulted.locked-in"
                t={t}
                values={{ vault }}
                components={{ vaultLink: <Link href={`/vaults/${vault}`} /> }}
              />
            )}
          </p>
          {upcoming ? (
            <>
              {/* The count is every locked vault's assets, which this one isn't among. */}
              {totalVaultedAssets > 0 && (
                <p>
                  <strong>
                    <Trans i18nKey="asset:vaulted.donate-access" t={t} values={{ totalVaultedAssets }} />
                  </strong>
                </p>
              )}
              <p>{t('asset:vaulted.upcoming-goal')}</p>
            </>
          ) : targetPatrons && currentPatrons ? (
            <>
              <p>
                <strong>
                  <Trans
                    i18nKey="asset:vaulted.donate-access"
                    t={t}
                    values={{ totalVaultedAssets: totalVaultedAssets ? totalVaultedAssets - 1 : null }}
                  />
                </strong>
              </p>
              <p>
                <Trans
                  i18nKey="asset:vaulted.patrons-needed"
                  t={t}
                  values={{
                    remaining: targetPatrons && currentPatrons ? Math.max(0, targetPatrons - currentPatrons) : null,
                  }}
                />
              </p>
            </>
          ) : (
            <Spinner />
          )}

          <div className={styles.buttonRow}>
            <Button text={t('asset:vaulted.about')} href="/vaults" icon={<MdInfo />} color="hollowRed" />
            <Button
              text={t('asset:vaulted.access-now')}
              href="https://www.patreon.com/polyhaven/join?cadence=12"
              icon={<IoMdUnlock />}
              color="red"
            />
          </div>

          <p style={{ marginTop: '-0.8em', opacity: 0.75, fontSize: '0.8em' }}>
            <Trans
              i18nKey="asset:vaulted.already-patron"
              t={t}
              components={{ loginLink: <Link href={`/account?returnTo=${router.asPath}`} /> }}
            />
          </p>
        </div>
      )
    }
  }

  // Asset is not released yet, user is not a patron
  if (isClient && data.date_published * 1000 > Date.now() && !earlyAccess) {
    if (!patron.rewards || !patron.rewards.includes('Early Access')) {
      return (
        <div className={styles.unreleased}>
          <h3>
            <Heart color="#F96854" /> {t('asset:early-access.title')}
          </h3>
          <p>
            <Trans
              i18nKey="asset:early-access.release-date"
              t={t}
              values={{ scheduleText }}
              components={{ strong: <strong /> }}
            />
          </p>
          {numEaAssets ? (
            <p>
              <Trans
                i18nKey="asset:early-access.donate-access"
                t={t}
                values={{ numEaAssets: numEaAssets ? numEaAssets - 1 : null }}
              />
            </p>
          ) : (
            <Spinner />
          )}

          <Button
            text={t('asset:early-access.get-access')}
            href="https://www.patreon.com/polyhaven/join?cadence=12"
            icon={<IoMdUnlock />}
            color="red"
          />

          <p style={{ marginTop: '-0.8em', opacity: 0.75, fontSize: '0.8em' }}>
            <Trans
              i18nKey="asset:early-access.already-patron"
              t={t}
              components={{ loginLink: <Link href={`/account?returnTo=${router.asPath}`} /> }}
            />
          </p>
        </div>
      )
    }
  }

  // Find a key that we can use to fetch available resolutions and formats.
  let baseKey = 'UNKNOWN'
  const baseKeys = ['hdri', 'blend', 'Diffuse', 'nor_gl', 'Rough', 'Displacement']
  for (const k of baseKeys) {
    if (Object.keys(files).includes(k)) {
      baseKey = k
      break
    }
  }
  if (baseKey === 'UNKNOWN') {
    return (
      <div className={styles.downloadBtnWrapper}>
        <div className={styles.downloadBtn}>baseKey unknown!</div>
      </div>
    )
  }

  const toggleDlOptions = () => {
    setDlOptions(!dlOptions)
  }

  const resOptionKeys = sortRes(Object.keys(files[baseKey]))
  const resOptions = {}
  const maxRes = parseInt(resOptionKeys.slice(-1)[0])
  for (const r of resOptionKeys) {
    resOptions[r] = {
      label: r.toUpperCase(),
      sub: texelDensity ? `${parseFloat(((texelDensity * (parseInt(r) / maxRes)) / 100).toFixed(1))}px/cm` : null,
    }
  }
  const setResValue = (v) => {
    setRes(v)
    localStorage.setItem(`assetPref_${data.type}_resolution`, v)
  }
  const dlRes = resOptionKeys.includes(prefRes) ? prefRes : resOptionKeys.slice(-1)[0]

  // Gather backplate previews
  let backplates = []
  if (files['backplates']) {
    for (const bp of Object.keys(files['backplates'])) {
      if (backplates.length >= 7) {
        break // Limit to 7
      }
      if (files['backplates'][bp]['jpg_pretty']) {
        const fileName = files['backplates'][bp]['jpg_pretty']['url'].split('/').pop()
        backplates.push(assetImg.backplate(assetID, fileName, { height: 32, quality: 95 }, data.img_version))
      }
    }
  }

  const fmtOptions = isHDRI
    ? {
        hdr: {
          label: 'HDR',
          tooltip: `Radiance RGBE (.hdr)<br/>${t('formats.hdr')}`,
        },
        exr: {
          label: 'EXR',
          tooltip: `Open EXR (.exr)<br/>${t('formats.exr')}`,
        },
      }
    : {
        blend: {
          label: 'Blend',
          tooltip: `Blender<br/>${t('formats.incl-tex')}`,
          icon: <IconBlender />,
        },
        gltf: {
          label: 'glTF',
          tooltip: `glTF 2.0, ${t('formats.some-software')}<br/>${t('formats.incl-tex')}`,
          icon: <IconGltf />,
        },
        usd: {
          label: 'USD',
          tooltip: `Universal Scene Description, ${t('formats.most-software')}<br/>${t('formats.incl-tex')}`,
          icon: <IconUSD />,
        },
        fbx: {
          label: 'FBX',
          tooltip: `Autodesk FBX, ${t('formats.most-software')}<br/>${t('formats.incl-tex')}`,
          icon: <IconFile text="F" />,
        },
        mtlx: {
          label: 'MaterialX',
          tooltip: `MaterialX, ${t('formats.some-software')}<br/>${t('formats.incl-tex')}`,
          icon: <IconMaterialX />,
        },
        zip: {
          label: 'ZIP',
          tooltip: t('formats.zip'),
          icon: <GoFileZip />,
        },
      }
  const optionalFormats = ['gltf', 'fbx', 'usd', 'mtlx']
  for (const f of optionalFormats) {
    if (!Object.keys(files).includes(f)) {
      delete fmtOptions[f]
    }
  }

  const setFmtValue = (v) => {
    setFmt(v)
    localStorage.setItem(`assetPref_${data.type}_format`, v)
    if (v === 'zip') {
      setDlOptions(true)
    }
  }
  const dlFmt = Object.keys(fmtOptions).includes(prefFmt) ? prefFmt : isHDRI ? 'hdr' : 'blend'

  let fsize = 0
  if (dlFmt !== 'zip') {
    const fileInfo = files[isHDRI ? 'hdri' : dlFmt][dlRes][dlFmt]
    fsize = fileInfo.size
    if (fileInfo.include) {
      for (const i of Object.values(fileInfo.include)) {
        fsize += i['size']
      }
    }
  } else {
    for (const f of zipList.files) {
      if (files[f.map]) {
        const fileInfo = files[f.map][dlRes][f.fmt]
        fsize += fileInfo.size
        if (f.map === 'gltf') {
          fsize += files[f.map][dlRes][f.fmt].include[`${assetID}.bin`].size
        }
      }
    }
  }

  const trackDownload = async () => {
    callback()
    const localUserDownloadCount = localStorage.getItem(`userDownloadCount`) || '0'
    localStorage.setItem(`userDownloadCount`, (parseInt(localUserDownloadCount) + 1).toString())
    const data = {
      uuid: localStorage.getItem(`uuid`) || tempUUID,
      asset_id: assetID,
      res: dlRes,
      format: dlFmt,
    }
    await fetch(`/api/dlTrack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    })
      .then((res) => res.json())
      .then((resdata) => {
        console.log('Tracked download:', data)
      })
  }

  const waitForDownloadCompletion = async (downloadFn: () => Promise<void>) => {
    // Check if we're using service worker for downloads
    const ua = UAParser()
    const inMemoryDownload =
      !navigator.serviceWorker ||
      (ua.browser.name == 'Edge' && ua.engine.name == 'EdgeHTML') ||
      (ua.browser.name == 'Safari' && parseInt(ua.browser.version) < 16)

    if (inMemoryDownload) {
      // For in-memory downloads, the startDownload function already waits for completion
      await downloadFn()
    } else {
      // For service worker downloads, monitor the download status
      const initialActiveCount = downloadStatus.activeCount
      await downloadFn()

      // Wait for the download to start (activeCount to increase)
      let attempts = 0
      while (downloadStatus.activeCount <= initialActiveCount && attempts < 50) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        attempts++
      }

      // Wait for the download to complete (activeCount to return to initial value or lower)
      attempts = 0
      while (downloadStatus.activeCount > initialActiveCount && attempts < 300) {
        // 30 second timeout
        await new Promise((resolve) => setTimeout(resolve, 100))
        attempts++
      }
    }
  }

  const downloadZip = async () => {
    if (busyDownloading) {
      return
    }
    setBusyDownloading(true)
    setDownloadError(null) // Clear any previous errors

    try {
      let name = `${assetID}_${dlRes}`
      let dlFiles = []
      if (dlFmt !== 'zip') {
        const fileInfo = files[dlFmt][dlRes][dlFmt]
        name = urlBaseName(fileInfo.url)
        dlFiles.push({
          url: fileInfo.url,
          size: fileInfo.size,
          path: name,
        })
        if (fileInfo.include) {
          for (const path of Object.keys(fileInfo.include)) {
            dlFiles.push({
              url: fileInfo.include[path].url,
              size: fileInfo.include[path].size,
              path: path,
            })
          }
        }
      } else {
        for (const f of zipList.files) {
          const basePath = threeDFormats.includes(f.fmt) ? '' : 'textures/'
          const fileInfo = files[f.map][dlRes][f.fmt]
          dlFiles.push({
            url: fileInfo.url,
            size: fileInfo.size,
            path: basePath + urlBaseName(fileInfo.url),
          })
          if (f.map === 'gltf') {
            const binInfo = fileInfo.include[`${assetID}.bin`]
            dlFiles.push({
              url: binInfo.url,
              size: binInfo.size,
              path: basePath + urlBaseName(binInfo.url),
            })
          }
        }
      }

      // Wait for download completion by monitoring download status
      await waitForDownloadCompletion(async () => {
        await startDownload(name, dlFiles)
      })
      await trackDownload()
    } catch (error) {
      console.error('Download failed:', error)
      setDownloadError(error.message || 'Download failed, unknown error. Please contact us if this continues.')
    } finally {
      setBusyDownloading(false)
    }
  }

  const downloadBtnContent = (
    <>
      <MdFileDownload />
      <div>
        <h3>{t('download')}</h3>
        <p>{filesize(fsize).toString()}</p>
      </div>
      <div className={`${styles.busyDownloading} ${busyDownloading ? styles.show : null}`}>
        <Loader />
      </div>
    </>
  )

  return (
    <div>
      <div className={styles.downloadBtnWrapper}>
        <Dropdown value={dlRes} options={resOptions} onChange={setResValue} small={true} tooltipID="dropdown-res" />

        <Dropdown
          value={dlFmt}
          options={fmtOptions}
          onChange={setFmtValue}
          small={true}
          tooltipSide="left"
          tooltipID="dropdown-fmt"
        />

        {isHDRI ? (
          <a
            href={files['hdri'][dlRes][dlFmt].url}
            target="_blank"
            rel="noopener"
            className={`${styles.downloadBtn} ${busyDownloading ? styles.disabled : null}`}
            onClick={() => {
              setDownloadError(null) // Clear any previous errors
              trackDownload()
            }}
          >
            {downloadBtnContent}
          </a>
        ) : (
          <button
            type="button"
            className={`${styles.downloadBtn} ${busyDownloading ? styles.disabled : null}`}
            onClick={downloadZip}
            aria-disabled={busyDownloading}
          >
            {downloadBtnContent}
          </button>
        )}
        <button
          type="button"
          className={styles.downloadBtnSml}
          onClick={toggleDlOptions}
          aria-expanded={Boolean(dlOptions)}
          aria-label={t('download-options')}
        >
          {dlOptions ? <MdArrowBack /> : <MdMenu />}
        </button>
      </div>

      {downloadError && (
        <div className={styles.downloadError}>
          <p>{downloadError}</p>
          <div className={styles.errorActions}>
            <button
              className={styles.retryButton}
              onClick={() => {
                setDownloadError(null)
                if (!isHDRI) {
                  downloadZip()
                }
              }}
            >
              Retry
            </button>
            <button className={styles.dismissError} onClick={() => setDownloadError(null)} aria-label="Dismiss error">
              ×
            </button>
          </div>
        </div>
      )}

      {backplates.length > 0 ? (
        <div className={styles.backplatePreviews} onClick={toggleDlOptions}>
          <strong>{t('backplates')}:</strong>
          {backplates.map((bp, i) => (
            <img key={i} src={bp} alt="" />
          ))}
          <div className={styles.fadeOut} />
        </div>
      ) : null}

      <DownloadOptions
        open={dlOptions}
        assetID={assetID}
        imgVersion={data.img_version}
        tempUUID={tempUUID}
        files={files}
        res={dlRes}
        fmt={dlFmt}
        selectMap={selectMap}
        type={data.type}
        setPreview={setPreview}
        callback={callback}
      />
    </div>
  )
}

Download.defaultProps = {
  vault: null,
}

export default Download
