import { serverSideTranslations } from 'next-i18next/serverSideTranslations'

import TokenAction from 'components/Newsletter/TokenAction'

const ConfirmPage = () => <TokenAction kind="confirm" />

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common', 'newsletter'])),
    },
  }
}

export default ConfirmPage
