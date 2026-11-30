import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { useTranslation } from 'next-i18next'

import TextPage from 'components/Layout/TextPage/TextPage'
import SignupForm from 'components/Newsletter/SignupForm'

import styles from 'components/Newsletter/SignupForm.module.scss'

const NewsletterPage = () => {
  const { t } = useTranslation(['common', 'newsletter'])

  return (
    <TextPage title={t('newsletter:title')} description={t('newsletter:pitch')} url="/newsletter">
      <div className={styles.page}>
        <h1>{t('newsletter:title')}</h1>
        <p>{t('newsletter:pitch')}</p>
        <SignupForm layout="inline" source="newsletter_page" consent="page" showWhenSubscribed />
        <h2>{t('newsletter:get-title')}</h2>
        <ul>
          <li>{t('newsletter:get-1')}</li>
          <li>{t('newsletter:get-2')}</li>
          <li>{t('newsletter:get-3')}</li>
          <li>{t('newsletter:get-4')}</li>
        </ul>
        <p>{t('newsletter:get-p')}</p>
      </div>
    </TextPage>
  )
}

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common', 'newsletter'])),
    },
  }
}

export default NewsletterPage
