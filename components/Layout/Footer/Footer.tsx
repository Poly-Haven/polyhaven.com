import { useTranslation, Trans } from 'next-i18next'
import { useRouter } from 'next/router'
import { useUser } from '@auth0/nextjs-auth0/client'
import Link from 'next/link'
import LazyLoad from 'react-lazy-load'

import Button from 'components/UI/Button/Button'
import Heart from 'components/UI/Icons/Heart'
import SocialIcons from 'components/UI/Icons/SocialIcons/SocialIcons'
import CorporateSponsors from 'components/CorporateSponsors/CorporateSponsors'
import SignupForm from 'components/Newsletter/SignupForm'
import PatronList from './PatronList'

import styles from './Footer.module.scss'

const footer = () => {
  const { t } = useTranslation(['common'])
  const router = useRouter()
  const { user } = useUser()

  return (
    <footer id={styles.footer} dir={['ar', 'fa', 'he'].includes(router.locale) ? 'rtl' : 'ltr'}>
      <h2>
        <Trans
          i18nKey="common:footer.thanks"
          t={t}
          components={{ lnk: <a href="https://www.patreon.com/polyhaven/join?cadence=12" /> }}
        />{' '}
        <Heart color="#F96854" />
      </h2>
      <div className={styles.patrons}>
        <div className={styles.patronsScrollWrapper}>
          <div className={styles.patronsScroll}>
            <div className={styles.patronsSetA}>
              <LazyLoad offset={400}>
                <PatronList />
              </LazyLoad>
            </div>
          </div>
        </div>
      </div>
      <LazyLoad offset={400}>
        <CorporateSponsors header={t('also-supported-by')} />
      </LazyLoad>
      <div className={styles.buttonWrapper}>
        <Button text={t('footer.join-ranks')} href="https://www.patreon.com/polyhaven/join?cadence=12" />
      </div>
      <div className={styles.linksWrapper}>
        <a id="social" />
        <div className={styles.links}>
          <Link href="/" prefetch={false}>
            <div className={styles.logoWrapper}>
              <img src="/Logo 256.png" className={styles.logo} alt="" />
              <h1>Poly Haven</h1>
              <p>{t('common:tagline')}</p>
            </div>
          </Link>
          <div className={styles.linkListWrapper}>
            <div className={styles.linkList}>
              <Link prefetch={false} href="/">
                {t('common:nav.home')}
              </Link>
              <Link prefetch={false} href={`https://docs.polyhaven.com/${router.locale}/faq`}>
                {t('common:nav.faq')}
              </Link>
              <Link prefetch={false} href="/about-contact">
                {t('common:nav.about-contact')}
              </Link>
              <Link prefetch={false} href="https://blog.polyhaven.com">
                {t('common:nav.blog')}
              </Link>
              <Link prefetch={false} href="/map">
                {t('common:nav.map')}
              </Link>
            </div>
          </div>
          <div className={styles.linkListWrapper}>
            <div className={styles.linkList}>
              <Link prefetch={false} href="/contribute">
                {t('common:nav.contribute')}
              </Link>
              <Link prefetch={false} href="https://docs.polyhaven.com">
                Wiki
              </Link>
              <Link prefetch={false} href="https://github.com/Poly-Haven/polyhaven.com">
                {t('common:nav.source')}
              </Link>
              <Link prefetch={false} href="/stats">
                {t('common:nav.stats')}
              </Link>
              <Link prefetch={false} href="https://status.polyhaven.org/">
                {t('common:nav.status')}
              </Link>
            </div>
          </div>
          <div className={styles.linkListWrapper}>
            <div className={styles.linkList}>
              <Link prefetch={false} href="/license">
                {t('common:nav.license')}
              </Link>
              <Link prefetch={false} href="/privacy">
                {t('common:nav.privacy')}
              </Link>
              <Link prefetch={false} href="/our-api">
                {t('common:nav.api')}
              </Link>
              <Link prefetch={false} href="/logo">
                {t('common:nav.logo')}
              </Link>
              <Link prefetch={false} href="/finance-reports">
                {t('common:nav.finances')}
              </Link>
            </div>
          </div>
          <SocialIcons />
          <div className={styles.newsletter}>
            <div className={styles.newsletterIntro}>
              <h3>{t('common:newsletter.footer-title')}</h3>
              <p>{t('common:newsletter.footer-p')}</p>
            </div>
            <div className={styles.newsletterForm}>
              {/* Logged-in people manage it with the switch on /account. Resolved client-side after hydration,
                  so the cached footer HTML stays the same for everyone. */}
              {user ? (
                <p>
                  <Trans
                    i18nKey="common:newsletter.footer-account"
                    t={t}
                    components={{ lnk: <Link href="/account" prefetch={false} /> }}
                  />
                </p>
              ) : (
                <SignupForm layout="inline" source="footer" />
              )}
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default footer
