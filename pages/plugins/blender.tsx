import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { getImageVersions } from 'utils/imageVersions'
import { apiFetch } from 'utils/apiFetch'
import { useTranslation } from 'next-i18next'

import TextPage from 'components/Layout/TextPage/TextPage'
import Blender from 'components/Plugins/Blender'

const PluginPage = ({ numAssets, changelog }) => {
  const { t } = useTranslation(['common'])

  return (
    <TextPage
      title="Blender Add-on"
      description="Get our assets directly in Blender's asset browser"
      url="/plugins/blender"
    >
      <Blender numAssets={numAssets} changelog={changelog} />
    </TextPage>
  )
}

function handleErrors(response) {
  if (!response.ok) {
    throw new Error(`HTTP error! (${response.url}) Status: ${response.status} ${response.statusText}`)
  }
  return response
}

export async function getStaticProps({ locale }) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

  // Let failures throw: on revalidation that keeps the last good page, where the caught Error used
  // to leave numAssets undefined, which Next refuses to serialise.
  const [data, changelog] = await Promise.all([
    apiFetch(`${baseUrl}/categories/all?future=true`)
      .then(handleErrors)
      .then((response) => response.json()),
    apiFetch(`${baseUrl}/changelog/blender`)
      .then(handleErrors)
      .then((response) => response.json()),
  ])

  const numAssets = data['all']

  return {
    props: {
      ...(await serverSideTranslations(locale, ['common'])),
      // Non-asset image versions for _app's ImageVersionsProvider. Fetched here rather than per
      // pageview: getStaticProps runs at build time and on revalidation only.
      imageVersions: await getImageVersions(['site_images/plugins']),
      numAssets: numAssets,
      changelog: changelog,
    },
    revalidate: 60 * 60 * 4, // 4 hours
  }
}

export default PluginPage
