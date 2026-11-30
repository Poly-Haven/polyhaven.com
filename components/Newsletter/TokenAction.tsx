import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { useTranslation, Trans } from 'next-i18next'
import Link from 'next/link'

import TextPage from 'components/Layout/TextPage/TextPage'
import Button from 'components/UI/Button/Button'
import Loader from 'components/UI/Loader/Loader'
import SignupForm, { apiBase, SYNC } from 'components/Newsletter/SignupForm'
import useStoredState from 'hooks/useStoredState'

import styles from './SignupForm.module.scss'

type Result = 'idle' | 'busy' | 'done' | 'expired' | 'invalid' | 'server' | 'network'

const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/ // 32 random bytes, base64url

// The pages behind the links in our emails: /newsletter/confirm?t= and /newsletter/unsubscribe?t=.
// Confirm runs on load: opening the link is the consent. It's a client-side POST, so scanners that only
// fetch the link's HTML don't trigger it. Unsubscribe still waits for a click, since a scanner that
// does run scripts would otherwise unsubscribe people at delivery (the one-click header covers mail
// clients' own unsubscribe buttons).
const TokenAction = ({ kind }: { kind: 'confirm' | 'unsubscribe' }) => {
  const { t } = useTranslation(['common', 'newsletter'])
  const router = useRouter()
  const [result, setResult] = useState<Result>('idle')
  const [, setSubscribed] = useStoredState('newsletter_subscribed', false, SYNC)
  const [, setPending] = useStoredState('newsletter_pending', null, SYNC)
  // The static HTML can't know the token: it and the first client render show a Loader, so
  // hydration matches even when the router is ready at once (no query at all).
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const token = router.isReady && typeof router.query.t === 'string' ? router.query.t.trim() : ''
  const tokenValid = TOKEN_FORMAT.test(token)
  const route = kind === 'confirm' ? 'newsletter_confirm' : 'newsletter_unsubscribe'

  const send = async () => {
    if (result === 'busy') return
    setResult('busy')
    try {
      const res = await fetch(`${apiBase}/${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      if (res.ok) {
        setSubscribed(kind === 'confirm' ? true : null)
        setPending(null)
        setResult('done')
      } else if (res.status === 404 && kind === 'confirm') {
        setResult('expired')
      } else {
        setResult(res.status === 400 ? 'invalid' : 'server')
      }
    } catch (e) {
      setResult('network')
    }
  }

  const autoConfirmed = useRef(false)
  useEffect(() => {
    if (kind !== 'confirm' || !mounted || !tokenValid || autoConfirmed.current) return
    autoConfirmed.current = true
    send()
  }, [kind, mounted, tokenValid])

  let content = null
  if (!mounted || !router.isReady) {
    content = <Loader />
  } else if (kind === 'confirm' && tokenValid && (result === 'idle' || result === 'busy')) {
    content = <Loader />
  } else if (!tokenValid || result === 'invalid') {
    content = (
      <>
        <h1>{t('newsletter:invalid-title')}</h1>
        <p>{t('newsletter:invalid-p')}</p>
      </>
    )
  } else if (result === 'expired') {
    content = (
      <>
        <h1>{t('newsletter:expired-title')}</h1>
        <p>{t('newsletter:expired-p')}</p>
        <SignupForm layout="inline" source="newsletter_page" showWhenSubscribed />
      </>
    )
  } else if (result === 'done') {
    content =
      kind === 'confirm' ? (
        <>
          <h1>{t('newsletter:confirmed-title')}</h1>
          <p>{t('newsletter:confirmed-p')}</p>
          <Button text={t('newsletter:browse-new')} href="/all?o=latest" color="hollow" style={{ margin: 0 }} />
        </>
      ) : (
        <>
          <h1>{t('newsletter:unsubbed-title')}</h1>
          <p>
            <Trans i18nKey="newsletter:unsubbed-p" t={t} components={{ lnk: <Link href="/newsletter" /> }} />
          </p>
        </>
      )
  } else {
    const label = kind === 'confirm' ? t('newsletter:confirm-button') : t('newsletter:unsub-button')
    content = (
      <>
        <h1>{kind === 'confirm' ? t('newsletter:confirm-title') : t('newsletter:unsub-title')}</h1>
        <p>{kind === 'confirm' ? t('newsletter:confirm-p') : t('newsletter:unsub-p')}</p>
        <Button
          text={
            result === 'busy' ? (
              <>
                <Loader />
                <span className={styles.srOnly}>{label}</span>
              </>
            ) : (
              label
            )
          }
          onClick={send}
          style={{ margin: 0 }}
        />
        {(result === 'server' || result === 'network') && (
          <p role="alert" className={styles.error}>
            {t(result === 'server' ? 'newsletter.err-server' : 'newsletter.err-network')}
          </p>
        )}
      </>
    )
  }

  return (
    <TextPage
      title={kind === 'confirm' ? t('newsletter:confirm-title') : t('newsletter:unsub-page-title')}
      url={`/newsletter/${kind}`}
      noindex
    >
      <div className={styles.page}>{content}</div>
    </TextPage>
  )
}

export default TokenAction
