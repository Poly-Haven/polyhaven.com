import { serverSideTranslations } from 'next-i18next/serverSideTranslations'

import TokenAction from 'components/Newsletter/TokenAction'

const UnsubscribePage = () => <TokenAction kind="unsubscribe" />

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common', 'newsletter'])),
    },
  }
}

export default UnsubscribePage
