import { useState, useEffect, useRef, useId } from 'react'
import { useRouter } from 'next/router'
import { useUser } from '@auth0/nextjs-auth0/client'
import { useTranslation, Trans } from 'next-i18next'
import Link from 'next/link'
import Turnstile from 'react-turnstile'
import isEmail from 'validator/lib/isEmail'

import { MdCheck } from 'react-icons/md'

import Button from 'components/UI/Button/Button'
import Loader from 'components/UI/Loader/Loader'
import useStoredState from 'hooks/useStoredState'
import { TURNSTILE_SITEKEY } from 'utils/turnstile'

import styles from './SignupForm.module.scss'

export const apiBase = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

// Newsletter flags in localStorage, kept in step across every placement on the page.
// newsletter_pending: when this browser last got "check your inbox" (confirm links last 7 days).
// newsletter_subscribed: set by a confirm or an active account subscription only.
export const SYNC = { sync: true }
const DAY_MS = 24 * 60 * 60 * 1000
export const isPendingFresh = (ts) => typeof ts === 'number' && Date.now() - ts < 7 * DAY_MS
const showPendingNudge = (ts) => typeof ts === 'number' && Date.now() - ts < DAY_MS // then the form returns

const CAPTCHA_WAIT_MS = 15000
const DEV = process.env.NODE_ENV === 'development'

type Status = 'idle' | 'submitting' | 'sent' | 'invalid_email' | 'rate_limited' | 'captcha' | 'server' | 'network'

const errorKeys = {
  invalid_email: 'newsletter.err-email',
  rate_limited: 'newsletter.err-rate',
  captcha: 'newsletter.err-captcha',
  server: 'newsletter.err-server',
  network: 'newsletter.err-network',
}

const consentKeys = {
  default: 'newsletter.consent',
  page: 'newsletter:consent-page',
}

interface Props {
  layout: 'inline' | 'stacked'
  source: 'footer' | 'newsletter_page' | 'after_download' | 'account'
  hollow?: boolean
  align?: 'left' | 'center'
  consent?: 'default' | 'page'
  showWhenSubscribed?: boolean // Only /newsletter keeps the form for people who already signed up.
}

const SignupForm = ({ layout, source, hollow, align, consent, showWhenSubscribed }: Props) => {
  const { t } = useTranslation('common')
  const router = useRouter()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const sentRef = useRef<HTMLDivElement>(null)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [subscribed] = useStoredState('newsletter_subscribed', false, SYNC)
  const [pending, setPending] = useStoredState('newsletter_pending', null, SYNC)
  const [retrying, setRetrying] = useState(false) // "Try again" brings the form back while pending.
  const [focusInput, setFocusInput] = useState(false)

  // Logged-in people only reach a form on /newsletter: start them off with their account address.
  const { user } = useUser()
  useEffect(() => {
    if (user?.email) setEmail((e) => e || String(user.email))
  }, [user])

  // Turnstile only loads once someone shows interest, so the footer doesn't fetch Cloudflare's
  // script on every page view. Tokens are single-use: the widget is remounted for a fresh one after
  // each post, and at most once more per submit if it errors while that submit waits. It is never
  // remounted on an error alone: a blocked script errors again on every mount.
  const [captchaArmed, setCaptchaArmed] = useState(false)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [token, setToken] = useState<string | null>(null)
  const [waitingForToken, setWaitingForToken] = useState(false)
  const waitingRef = useRef(false) // Turnstile's callbacks may be bound to an earlier render.
  const captchaErrored = useRef(false)
  const retriedThisSubmit = useRef(false)
  const captchaTimer = useRef(null)

  const stopWaiting = () => {
    clearTimeout(captchaTimer.current)
    waitingRef.current = false
    setWaitingForToken(false)
  }

  const onCaptchaError = () => {
    setToken(null)
    captchaErrored.current = true
    if (!waitingRef.current) return // Just record it; a submit will report it.
    if (DEV) {
      post('') // The api skips the captcha check in development.
    } else if (!retriedThisSubmit.current) {
      retriedThisSubmit.current = true
      captchaErrored.current = false
      setCaptchaKey((k) => k + 1)
    } else {
      stopWaiting()
      setStatus('captcha')
    }
  }

  const post = async (turnstile: string) => {
    stopWaiting()
    setToken(null)
    captchaErrored.current = false
    let result: Status = 'network'
    try {
      const res = await fetch(`${apiBase}/newsletter_subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), source, locale: router.locale, turnstile }),
      })
      if (res.ok) {
        result = 'sent'
      } else {
        const data = await res.json().catch(() => ({}))
        result = ['invalid_email', 'rate_limited', 'captcha'].includes(data.error) ? data.error : 'server'
      }
    } catch (e) {
      result = 'network'
    }
    setCaptchaKey((k) => k + 1)
    setStatus(result)
    if (result === 'sent') {
      // A 200 means "check your inbox", not subscribed: that only happens on the confirm click.
      setRetrying(false)
      setPending(Date.now())
    }
  }

  useEffect(() => {
    if (waitingForToken && token) post(token)
  }, [waitingForToken, token])

  useEffect(() => () => clearTimeout(captchaTimer.current), [])

  useEffect(() => {
    if (status === 'sent') sentRef.current?.focus()
  }, [status])

  useEffect(() => {
    if (focusInput) {
      inputRef.current?.focus()
      setFocusInput(false)
    }
  }, [focusInput])

  const submit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (status === 'submitting') return
    if (!isEmail(email.trim())) {
      setStatus('invalid_email')
      return
    }
    if (token) {
      setStatus('submitting')
      post(token)
    } else if (captchaErrored.current) {
      if (DEV) {
        setStatus('submitting')
        post('')
      } else {
        setStatus('captcha')
      }
    } else {
      setStatus('submitting')
      setCaptchaArmed(true)
      retriedThisSubmit.current = false
      waitingRef.current = true
      setWaitingForToken(true)
      clearTimeout(captchaTimer.current)
      // Show the error but leave the widget alone: an interactive challenge may still be in progress.
      captchaTimer.current = setTimeout(() => {
        // In development the api skips the captcha check, so a challenge that never passes (an
        // automated browser, or a sitekey that doesn't allow localhost) shouldn't block local testing.
        if (DEV) return post('')
        stopWaiting()
        setStatus('captcha')
      }, CAPTCHA_WAIT_MS)
    }
  }

  const tryAgain = () => {
    setRetrying(true)
    setStatus('idle')
    setFocusInput(true)
  }

  const wrapperClass = `${styles.wrapper} ${styles[layout]} ${align === 'center' ? styles.center : ''}`
  const showSent = status === 'sent' || (!subscribed && showPendingNudge(pending) && !retrying && !showWhenSubscribed)

  if (subscribed && !showSent && !showWhenSubscribed) {
    return (
      <div className={wrapperClass}>
        <p className={styles.consent}>{t('newsletter.on-list')}</p>
      </div>
    )
  }

  const error = errorKeys[status]

  return (
    <div className={wrapperClass}>
      <div aria-live="polite" ref={sentRef} tabIndex={-1} className={styles.live}>
        {showSent && (
          <>
            <p className={styles.sent}>
              <MdCheck className={styles.check} />
              <span>
                <Trans i18nKey="newsletter.sent" t={t} components={{ strong: <strong /> }} />
              </span>
            </p>
            <p className={styles.consent}>
              <Trans
                i18nKey="newsletter.try-again"
                t={t}
                components={{ lnk: <button type="button" className={styles.linkButton} onClick={tryAgain} /> }}
              />
            </p>
          </>
        )}
      </div>
      {!showSent && (
        <>
          <form className={styles.form} onSubmit={submit} noValidate>
            <input
              ref={inputRef}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setCaptchaArmed(true)}
              placeholder={t('email-address')}
              aria-label={t('email-address')}
              aria-invalid={status === 'invalid_email'}
              aria-describedby={error ? errorId : undefined}
              disabled={status === 'submitting'}
              className={status === 'invalid_email' ? styles.invalid : ''}
            />
            <Button
              text={
                status === 'submitting' ? (
                  <>
                    <Loader />
                    <span className={styles.srOnly}>{t('newsletter.subscribe')}</span>
                  </>
                ) : (
                  t('newsletter.subscribe')
                )
              }
              color={hollow ? 'hollow' : 'accent'}
              onClick={submit}
              style={{ margin: 0 }}
            />
          </form>
          {captchaArmed && (
            <Turnstile
              key={captchaKey}
              className={styles.captcha}
              sitekey={TURNSTILE_SITEKEY}
              onVerify={(tk) => setToken(tk)}
              onError={onCaptchaError}
              onTimeout={onCaptchaError}
              onExpire={() => setToken(null)}
              appearance="interaction-only"
              retry="never" // We retry ourselves, once per submit.
            />
          )}
          {error && (
            <p id={errorId} role="alert" className={styles.error}>
              {t(error)}
            </p>
          )}
          <p className={styles.consent}>
            <Trans
              i18nKey={consentKeys[consent]}
              t={t}
              components={{ lnk: <Link href="/privacy#newsletter" prefetch={false} /> }}
            />
          </p>
        </>
      )}
    </div>
  )
}

SignupForm.defaultProps = {
  hollow: false,
  align: 'left',
  consent: 'default',
  showWhenSubscribed: false,
}

export default SignupForm
