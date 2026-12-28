import { useRouter } from 'next/router'
import { useState, useEffect } from 'react'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { useTranslation, Trans } from 'next-i18next'
import { MdWarning } from 'react-icons/md'
import { useUserPatron } from 'contexts/UserPatronContext'
import { readReturnTo } from 'utils/returnTo'
import { canLinkPatreon, LINK_PATREON_URL } from 'utils/patreonId'

import Button from 'components/UI/Button/Button'
import InfoBox from 'components/UI/InfoBox/InfoBox'
import Loader from 'components/UI/Loader/Loader'
import TextPage from 'components/Layout/TextPage/TextPage'
import Other from 'components/RewardInfo/Other'
import EarlyAccess from 'components/RewardInfo/EarlyAccess'
import OfflineAccess from 'components/RewardInfo/OfflineAccess'
import CourseAccess from 'components/RewardInfo/CourseAccess'
import Sponsor from 'components/RewardInfo/Sponsor'
import Stakeholder from 'components/RewardInfo/Stakeholder'
import LinkText from 'components/LinkText/LinkText'
import AccountNewsletter from 'components/Newsletter/AccountNewsletter'

const rewardInfo = (r, uuid, patron) => {
  switch (r) {
    case 'Other':
      return <Other uuid={uuid} patron={patron} />
    case 'Early Access':
      return <EarlyAccess />
    case 'Offline Access':
      return <OfflineAccess uuid={uuid} patron={patron} />
    case 'Course Access':
      return <CourseAccess />
    case 'Sponsor':
      return <Sponsor uuid={uuid} patron={patron} />
    case 'Stakeholder':
      return <Stakeholder />
    default:
      return null
  }
}

const Page = () => {
  const { user, isLoading, uuid, patron } = useUserPatron()
  const router = useRouter()
  const [storedReturnTo, setStoredReturnTo] = useState<string | null>(null)
  useEffect(() => setStoredReturnTo(readReturnTo()), [])
  const queryReturnTo = Array.isArray(router.query.returnTo) ? router.query.returnTo[0] : router.query.returnTo
  const returnTo = queryReturnTo || storedReturnTo
  const { t } = useTranslation(['common', 'account'])

  if (isLoading)
    return (
      <TextPage title="Account" url="/account" noindex>
        <Loader />
      </TextPage>
    )

  if (!user)
    return (
      <TextPage title={t('account:title')} url="/account" noindex>
        <h1>{t('account:title')}</h1>
        {router.query.login === 'failed' && (
          <InfoBox type="warning" header={t('account:login.failed')} icon={<MdWarning />}>
            <p>{t('account:login.failed-p1')}</p>
          </InfoBox>
        )}
        <p>
          <Trans
            i18nKey="account:login.p1"
            t={t}
            components={{ lnk: <a href="https://www.patreon.com/polyhaven/join?cadence=12" /> }}
          />
        </p>
        <p>{t('account:login.p2')}</p>
        <ul>
          <li>{t('account:login.li2')}</li>
          <li>{t('account:login.li3')}</li>
          <li>{t('account:login.li4')}</li>
        </ul>
        <Button
          text={t('account:title')}
          href={`/api/auth/login${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`}
        />
      </TextPage>
    )

  if (canLinkPatreon(user)) {
    return (
      <TextPage title={t('account:account')} url="/account" noindex>
        <h1>{t('account:account')}</h1>
        <p>
          <Trans
            i18nKey="account:link-patreon.p1"
            t={t}
            components={{ lnk: <a href="https://www.patreon.com/polyhaven/join?cadence=12" /> }}
          />
        </p>
        <Button text={t('account:link-patreon.button')} href={LINK_PATREON_URL} />
        <AccountNewsletter user={user} />
      </TextPage>
    )
  }

  if (!Object.keys(patron).length) {
    return (
      <TextPage title={t('account:account')} url="/account" noindex>
        <Loader />
      </TextPage>
    )
  }

  if (patron['error']) {
    return (
      <TextPage title={t('account:account')} url="/account" noindex>
        <h1>{t('account:account')}</h1>
        <p>
          <Trans i18nKey="account:not-patron" t={t} components={{ lnk: <LinkText href="/about-contact" /> }} />
        </p>
        <p>
          <pre>{JSON.stringify(patron, null, 2)}</pre>
        </p>
        <AccountNewsletter user={user} />
      </TextPage>
    )
  }

  if (patron['status'] !== 'active_patron') {
    return (
      <TextPage title={t('account:account')} url="/account" noindex>
        <h1>
          {t('account:hi')} {patron['display_name'] || patron['name']}!
        </h1>
        <p>{t('account:not-patron-anymore')}</p>
        <AccountNewsletter user={user} />
      </TextPage>
    )
  }

  return (
    <TextPage title={t('account:account')} url="/account" noindex>
      <h1 title={uuid} style={{ textAlign: 'center' }}>
        {t('account:hi')} {(patron['display_name'] || patron['name']).trim()}!
      </h1>
      <p>
        <Trans
          i18nKey={`account:support-amount${patron['yearly_pledge'] ? '-yearly' : ''}`}
          t={t}
          values={{ amount: patron['cents'] / 100 }}
        />
      </p>

      {patron['rewards'].length > 0 && (
        <>
          <p>{t('account:reward', { count: patron['rewards'].length })}</p>

          {patron['rewards'].map((r, i) => (
            <div key={i}>{rewardInfo(r, uuid, patron)}</div>
          ))}
        </>
      )}

      <AccountNewsletter user={user} />
    </TextPage>
  )
}

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common', 'account', 'newsletter'])),
    },
  }
}

export default Page
