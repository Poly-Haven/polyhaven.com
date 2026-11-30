import { useState, useEffect, useId } from 'react'
import { useRouter } from 'next/router'
import { useTranslation, Trans } from 'next-i18next'
import Link from 'next/link'

import Disabled from 'components/UI/Disabled/Disabled'
import Switch from 'components/UI/Switch/Switch'
import useStoredState from 'hooks/useStoredState'
import SignupForm, { SYNC } from './SignupForm'

import styles from './SignupForm.module.scss'

type Status = 'loading' | 'active' | 'pending' | 'none' | 'error'

const maskEmail = (email: string) => {
  const [local, domain] = email.split('@')
  return domain ? `${local.slice(0, 1)}•••@${domain}` : email
}

const callRoute = async (action: string, locale: string) => {
  const res = await fetch('/api/newsletterAccount', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, locale }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || String(res.status))
  return data
}

// The account page's newsletter setting, for every logged-in user, patron or not. An address the
// account hasn't verified comes back `pending` and gets a confirm email from the api; the switch
// shows that as off with a hint, and switching on again re-sends.
const AccountNewsletter = ({ user }) => {
  // Patreon logins (Auth0's custom oauth2 connection) carry no email claim, so the session has no
  // address for the switch to use. Those accounts get the public double opt-in form instead.
  if (!user?.email) return <AccountNewsletterForm />
  return <AccountNewsletterSwitch user={user} />
}

const AccountNewsletterForm = () => {
  const { t } = useTranslation(['common', 'newsletter'])
  return (
    <div>
      <h2>{t('newsletter.name')}</h2>
      <p>{t('newsletter:account-p-noemail')}</p>
      <SignupForm layout="inline" source="account" showWhenSubscribed />
    </div>
  )
}

const AccountNewsletterSwitch = ({ user }) => {
  const { t } = useTranslation(['common', 'newsletter'])
  const router = useRouter()
  const labelId = useId()
  const [status, setStatus] = useState<Status>('loading')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [, setSubscribed] = useStoredState('newsletter_subscribed', false, SYNC)
  const [, setPending] = useStoredState('newsletter_pending', null, SYNC)
  const email = maskEmail(user?.email || '')

  const applyStatus = (s: Status) => {
    setStatus(s)
    if (s === 'active') {
      setSubscribed(true)
      setPending(null)
    }
  }

  useEffect(() => {
    callRoute('status', router.locale)
      .then((data) => applyStatus(['active', 'pending', 'none'].includes(data.status) ? data.status : 'error'))
      .catch(() => setStatus('error'))
  }, [])

  const on = status === 'active'

  const toggle = async () => {
    if (busy || status === 'loading' || status === 'error') return
    const previous = status
    setStatus(on ? 'none' : 'active') // Optimistic, rolled back below if the api says no.
    setBusy(true)
    setFailed(false)
    try {
      if (on) {
        await callRoute('unsubscribe', router.locale)
        setSubscribed(null)
        setPending(null)
      } else {
        const data = await callRoute('subscribe', router.locale)
        if (data.status === 'pending') {
          setStatus('pending')
          setPending(Date.now())
        } else {
          applyStatus('active')
        }
      }
    } catch (e) {
      setStatus(previous)
      setFailed(true)
    }
    setBusy(false)
  }

  return (
    <div>
      <h2>{t('newsletter.name')}</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5em' }}>
        <p id={labelId}>{t('newsletter:account-switch')}</p>
        <Disabled
          disabled={status === 'loading' || status === 'error'}
          tooltip={status === 'error' ? t('newsletter.err-server') : t('please-wait')}
        >
          <Switch on={on} onClick={toggle} ariaLabelledby={labelId} />
        </Disabled>
        <p>
          <strong>{on ? t('newsletter:account-on') : t('newsletter:account-off')}</strong>
        </p>
      </div>
      <div aria-live="polite">
        {status === 'pending' && <p>{t('newsletter:account-pending-p', { email })}</p>}
        {(failed || status === 'error') && <p className={styles.error}>{t('newsletter.err-server')}</p>}
      </div>
      <p>
        <Trans
          i18nKey="newsletter:account-p"
          t={t}
          values={{ email }}
          components={{ lnk: <Link href="/privacy#newsletter" prefetch={false} /> }}
        />
      </p>
    </div>
  )
}

export default AccountNewsletter
