import { serverSideTranslations } from 'next-i18next/serverSideTranslations'

import TextPage from 'components/Layout/TextPage/TextPage'
import Popularity from 'components/Stats/Popularity/Popularity'
import { apiFetch } from 'utils/apiFetch'

export default function HomePage({ finances }) {
  return (
    <TextPage
      title="HDRI Popularity"
      description="Popularity ratings of HDRIs used for bonus earning calculations."
      url="/popularity"
      noindex
    >
      <Popularity data={finances} />
    </TextPage>
  )
}

function handleErrors(response) {
  if (!response.ok) {
    throw new Error(`HTTP error! (${response.url}) Status: ${response.status} ${response.statusText}`)
  }
  return response
}

export async function getServerSideProps(context) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'
  let error = null

  const finances = await apiFetch(`${baseUrl}/finances`)
    .then(handleErrors)
    .then((response) => response.json())
    .catch((e) => (error = e))

  if (error) {
    return {
      props: { ...(await serverSideTranslations(context.locale, ['common'])) },
    }
  }

  return {
    props: {
      ...(await serverSideTranslations(context.locale, ['common'])),
      finances,
    },
  }
}
