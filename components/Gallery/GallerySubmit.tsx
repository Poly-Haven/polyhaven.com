import { useTranslation, Trans } from 'next-i18next'
import React, { useRef, useState, useEffect } from 'react'
import Link from 'next/link'
import Turnstile from 'react-turnstile'
import LinkText from 'components/LinkText/LinkText'
import useStoredState from 'hooks/useStoredState'
import { isURL, isEmail } from 'validator'
import Select from 'react-select'
import CreatableSelect from 'react-select/creatable'

import GalleryFormItem from './GalleryFormItem'
import Disabled from 'components/UI/Disabled/Disabled'
import Popup from 'components/UI/Popup/Popup'
import Spinner from 'components/UI/Spinner/Spinner'

import useQuery from 'hooks/useQuery'

import { assetImg } from 'utils/cdn'

import styles from './GallerySubmit.module.scss'
import btnStyles from 'components/UI/Button/Button.module.scss'
import { selectStyle } from 'styles/select'
import { titleCase } from 'utils/stringUtils'
import { AI_USE_LEVELS, AI_NOTE_MAX_LENGTH } from 'utils/aiDisclosure'
import { TURNSTILE_SITEKEY } from 'utils/turnstile'

const URL_VALIDATION_OPTIONS = {
  require_protocol: true,
  allow_underscores: true,
}

const GallerySubmit = ({ assets, galleryApiUrl }) => {
  const { t: t_c } = useTranslation('common')
  const { t } = useTranslation('gallery')

  const [successPopup, showSuccessPopup] = useState(false)
  const query = useQuery()

  const [image, setImage] = useState(null)
  const imageRef = useRef(null)
  const [localImage, setLocalImage] = useState(null)
  const [artName, setArtName] = useState('')
  const [author, setAuthor] = useStoredState('gallery_author', '')
  const [email, setEmail] = useStoredState('gallery_email', '')
  const [link, setLink] = useStoredState('gallery_link', '')
  const [assetsUsed, setAssetsUsed] = useState([])
  const [software, setSoftware] = useState([])
  const [aiUse, setAiUse] = useState('none')
  const [aiNote, setAiNote] = useState('')
  // The gallery server verifies this token. Each one is single-use, so the widget is remounted (via its key)
  // after every submission attempt to fetch a new one.
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileKey, setTurnstileKey] = useState(0)

  useEffect(() => {
    if (query && query.asset) {
      if (typeof query.asset === 'string' && assets.includes(query.asset)) {
        setAssetsUsed([{ value: query.asset, label: query.asset }])
      }
    }
  }, [query])

  // Check availability of upload server, and if not available, disable the form
  const [serverAvailable, setServerAvailable] = useState('pending')
  const pingUrl = `${galleryApiUrl}/ping`
  useEffect(() => {
    fetch(pingUrl)
      .then((res) => res.json())
      .then(
        (result) => {
          setServerAvailable('yes')
        },
        (result) => {
          console.error("Gallery server's down!", result)
          setServerAvailable('nope')
        }
      )
  }, [])

  const resetState = () => {
    setImage(null)
    setLocalImage(null)
    setArtName('')
    setAssetsUsed([])
    setSoftware([])
    setAiUse('none')
    setAiNote('')
  }

  // VALIDATE FIELDS ------------------------------------------------------------------------------
  const conditions = {
    Image: image !== null,
    'Your name': author.trim().length > 0,
    Email: isEmail(email.trim()),
    Link: isURL(link.trim(), URL_VALIDATION_OPTIONS),
    'Assets used': assetsUsed.length > 0,
    'AI details': aiUse === 'none' || aiNote.trim().length > 0,
  }

  let invalidFields = []
  let valid = true
  for (const [k, v] of Object.entries(conditions)) {
    if (v === false) {
      valid = false
      invalidFields.push(k)
    }
  }
  if (!turnstileToken) invalidFields.push('CAPTCHA Verification')

  // SUBMIT ---------------------------------------------------------------------------------------
  const [busy, setBusyState] = useState(false)
  const [response, setResponseState] = useState({})
  const submit = async () => {
    setBusyState(true)

    const allFields = {
      artwork_name: artName.trim(),
      author: author.trim(),
      email: email.trim(),
      author_link: link.trim(),
      assets_used: assetsUsed.map((v) => v.value),
      software: software.map((v) => v.value),
      ai_use: aiUse,
      ai_note: aiUse === 'none' ? '' : aiNote.trim(),
      uuid: localStorage.getItem(`uuid`) || 'UNKNOWN',
    }

    const body = new FormData()
    body.append('file', image)
    body.append('fields', JSON.stringify(allFields))
    body.append('turnstile_token', turnstileToken)
    try {
      await fetch(`${galleryApiUrl}/submit`, {
        method: 'POST',
        body,
      })
        .then((res) => res.json())
        .then((data) => {
          console.log('Submitted to Gallery', data)
          setResponseState(data)

          if (data.message === 'Submitted') {
            resetState()
            data.message = ''
            showSuccessPopup(true)
          }
        })
    } finally {
      setBusyState(false)
      setTurnstileToken(null)
      setTurnstileKey((k) => k + 1)
    }
  }

  // Image Selection
  const uploadToClient = (event) => {
    if (event.target.files && event.target.files[0]) {
      const i = event.target.files[0]

      if (i.type !== 'image/jpeg') {
        alert(t('submit.err-jpg'))
        return
      }
      if (i.size > 1 * 1024 * 1024) {
        alert(t('submit.err-size'))
        return
      }

      setImage(i)
      setLocalImage(URL.createObjectURL(i))
    }
  }

  // Software used
  let softwareOptions = [
    // 3D DCCs
    { value: 'blender', label: 'Blender' },
    { value: '3ds max', label: '3DS Max' },
    { value: 'maya', label: 'Maya' },
    { value: 'cinema 4d', label: 'Cinema 4D' },
    { value: 'houdini', label: 'Houdini' },
    { value: 'daz', label: 'Daz 3D' },
    { value: 'lightwave', label: 'LightWave' },
    { value: 'vred', label: 'VRED' },
    { value: 'modo', label: 'Modo' },
    { value: 'zbrush', label: 'ZBrush' },
    // Game engines
    { value: 'unreal', label: 'Unreal Engine' },
    { value: 'unity', label: 'Unity' },
    { value: 'Godot', label: 'Godot' },
    // CAD
    { value: 'sketchup', label: 'SketchUp' },
    { value: 'fusion360', label: 'Fusion 360' },
    { value: 'rhino', label: 'Rhino' },
    { value: 'solidworks', label: 'SolidWorks' },
    // Render engines
    { value: 'cycles', label: 'Cycles' },
    { value: 'eevee', label: 'Eevee' },
    { value: 'corona', label: 'Corona' },
    { value: 'vray', label: 'V-Ray' },
    { value: 'keyshot', label: 'KeyShot' },
    { value: 'arnold', label: 'Arnold Renderer' },
    { value: 'redshift', label: 'Redshift' },
    { value: 'octane', label: 'Octane' },
  ]
  const updateSoftware = (newValue) => {
    setSoftware(newValue)
  }

  // Generative AI use
  const aiUseOptions = AI_USE_LEVELS.map((level) => ({
    value: level,
    label: t_c(`gen-ai.${level}`),
    description: t(`submit.form.ai-use-${level}-d`),
  }))
  // The description only in the open menu, the selected value is just the label.
  const formatAiUseOption = (option, { context }) =>
    context === 'menu' ? (
      <>
        <strong>{option.label}</strong>
        <em className={styles.optionDescription}>{option.description}</em>
      </>
    ) : (
      option.label
    )

  // Assets Used
  let assetOptions = []
  for (const assetID of assets) {
    assetOptions.push({
      value: assetID,
      label: assetID,
    })
  }
  const updateAssetsUsed = (newValue) => {
    const assetLimit = 10
    if (newValue.length > assetLimit) {
      alert(t('submit.err-asset-limit', { limit: assetLimit }))
      return
    }
    setAssetsUsed(newValue)
  }

  if (serverAvailable === 'nope') {
    return (
      <div className={styles.wrapper}>
        <h1>{t('submit.title')}</h1>
        <h2 className={styles.error}>
          😢 Sorry, our gallery is having technical difficulties. Please try again later.
        </h2>
      </div>
    )
  }

  return (
    <div className={styles.wrapper}>
      <h1>{t('submit.title')}</h1>
      <p>
        <Trans i18nKey="submit.s1p1" t={t} components={{ lnk: <LinkText href="/gallery" /> }} />
      </p>
      <p>{t('submit.s1p2')}</p>
      <p>
        <Trans i18nKey="submit.s1p3" t={t} components={{ em: <em /> }} />
      </p>

      <h2>{t('submit.s2')}</h2>
      <ol>
        <li>
          <Trans i18nKey="submit.s2p1" t={t} components={{ strong: <strong /> }} />
        </li>
        <li>
          <Trans i18nKey="submit.s2p2" t={t} components={{ strong: <strong /> }} />
        </li>
        <li>{t('submit.s2p3')}</li>
        <li>
          <Trans i18nKey="submit.s2p4" t={t} components={{ strong: <strong /> }} />
        </li>
      </ol>

      <h2>{t('submit.s3')}</h2>
      <p>
        <Trans i18nKey="submit.s3p1" t={t} components={{ strong: <strong /> }} />
      </p>
      <p>{t('submit.s3p2')}</p>
      <p>
        <Trans i18nKey="submit.s3p3" t={t} components={{ lnk: <a href="https://discord.gg/Dms7Mrs" /> }} />
      </p>
      <p>{t('submit.s3p4')}</p>
      <p>{t('submit.s3p5')}</p>
      <ul>
        <li>{t('submit.s3p5l1')}</li>
        <li>{t('submit.s3p5l2')}</li>
        <li>{t('submit.s3p5l3')}</li>
        <li>{t('submit.s3p5l4')}</li>
        <li>{t('submit.s3p5l5')}</li>
        <li>
          <Trans i18nKey="submit.s3p5l6" t={t} components={{ strong: <strong /> }} />
        </li>
        <li>{t('submit.s3p5l7')}</li>
      </ul>

      <div className={styles.form}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
          }}
        >
          {localImage ? (
            <div className={styles.imagePreview}>
              <img src={localImage} alt="" />
            </div>
          ) : null}
          <div className={styles.buttonWrapper}>
            <label
              htmlFor="upload-image"
              className={`${btnStyles.button} ${btnStyles[image ? 'hollow' : 'accent']} ${styles.imageSelect}`}
            >
              {image ? t('submit.form.file-change') : t('submit.form.select-change')}
              <br />
              <span className={styles.sub}>{t('submit.form.file-size')}</span>
            </label>
          </div>
          <input
            type="file"
            ref={imageRef}
            name="myImage"
            id="upload-image"
            className={styles.hideFileInput}
            onChange={uploadToClient}
          />

          <GalleryFormItem label={t('submit.form.art-name')} optional={true}>
            <input type="text" value={artName} onChange={(e) => setArtName(e.target.value)} />
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.your-name')}>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={t('submit.form.your-name-d')}
            />
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.your-email')}>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('submit.form.your-email-d')}
            />
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.link')}>
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder={t('submit.form.link-d')}
              title={t('submit.form.link-d')}
            />
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.software')} optional={true}>
            <CreatableSelect
              styles={selectStyle}
              className={styles.select}
              isMulti
              onChange={updateSoftware}
              options={softwareOptions}
              value={software}
              placeholder={t('submit.form.software-d')}
            />
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.assets')}>
            <div className={styles.assetSelectionWrapper}>
              <Select
                styles={selectStyle}
                className={styles.select}
                isMulti
                onChange={updateAssetsUsed}
                options={assetOptions}
                value={assetsUsed}
                placeholder={t('submit.form.assets-d')}
              />
              {assetsUsed ? (
                <div className={styles.assetsWrapper}>
                  {assetsUsed.map((a) => (
                    <Link href={`/a/${a.value}`} key={a.value}>
                      <img
                        src={assetImg.thumb(a.value, { height: 100, width: 200 })}
                        alt={titleCase(a.value.replace(/_/g, ' '))}
                      />
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </GalleryFormItem>
          <GalleryFormItem label={t('submit.form.ai-use')}>
            <Select
              styles={selectStyle}
              className={styles.select}
              onChange={(option) => setAiUse(option.value)}
              options={aiUseOptions}
              value={aiUseOptions.find((o) => o.value === aiUse)}
              formatOptionLabel={formatAiUseOption}
              isSearchable={false}
            />
          </GalleryFormItem>
          {aiUse !== 'none' ? (
            <GalleryFormItem label={t('submit.form.ai-note')}>
              <input
                type="text"
                value={aiNote}
                onChange={(e) => setAiNote(e.target.value)}
                maxLength={AI_NOTE_MAX_LENGTH}
                placeholder={t('submit.form.ai-note-d')}
                title={t('submit.form.ai-note-d')}
              />
            </GalleryFormItem>
          ) : null}
        </form>
        <div className={styles.submit}>
          <div className="spacer" />
          <div>{Object.keys(response).length ? response['message'] : null}</div>
          <Disabled
            tooltip={busy ? t_c('please-wait') : `${t_c('missing-invalid')}: ${invalidFields.join(', ')}`}
            disabled={!valid || busy || !turnstileToken || serverAvailable === 'pending'}
          >
            <div className={`${btnStyles.button} ${btnStyles['accent']}`} onClick={submit}>
              <div className={btnStyles.inner}>
                {busy ? t('submit.form.uploading') : `🚀 ${t('submit.form.submit')}`}
              </div>
            </div>
          </Disabled>
          <Turnstile
            key={turnstileKey}
            sitekey={TURNSTILE_SITEKEY}
            onVerify={(token) => {
              setTurnstileToken(token)
              console.log('Turnstile verified!')
            }}
            onError={(error) => {
              console.log('Turnstile error: ', error)
            }}
            onExpire={() => {
              setTurnstileToken(null)
              console.log('Turnstile expired!')
            }}
            onTimeout={() => {
              console.log('Turnstile timed out!')
            }}
            appearance="interaction-only"
          />

          {serverAvailable === 'pending' ? (
            <strong>
              <Spinner />
              Checking if upload server is available...
            </strong>
          ) : null}
        </div>
      </div>
      <Popup show={successPopup} hide={(_) => showSuccessPopup(false)}>
        <p>
          ✅ <strong>{t('submit.form.thanks')}</strong>
        </p>
        <p>{t('submit.form.thanks-d')}</p>
      </Popup>
    </div>
  )
}

export default GallerySubmit
