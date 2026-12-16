import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { getImageVersions } from 'utils/imageVersions'
import { apiFetch } from 'utils/apiFetch'
import { useTranslation } from 'next-i18next'
import Head from 'components/Head/Head'
import Link from 'next/link'

import IconButton from 'components/UI/Button/IconButton'
import Page from 'components/Layout/Page/Page'
import GalleryFeed from 'components/Gallery/GalleryFeed'

import { MdAdd } from 'react-icons/md'

export default function GalleryPage(props) {
  const { t } = useTranslation(['common', 'gallery'])

  return (
    <Page>
      <Head title={t('gallery:title')} description={t('gallery:description')} url="/gallery" />
      <h1
        style={{
          textAlign: 'center',
          marginTop: '1.5em',
          marginBottom: 0,
        }}
      >
        {t('gallery:title')}
      </h1>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'center',
          gap: '1em',
        }}
      >
        <p>
          <em>{t('gallery:description')}</em>
        </p>
        <Link href={`/gallery-submit`} prefetch={false}>
          <IconButton icon={<MdAdd />} label={t('gallery:add')} />
        </Link>
      </div>
      <GalleryFeed first={props.data} next={props.next ?? null} />
    </Page>
  )
}

export async function getStaticProps(context) {
  let error = null
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'
  // The most popular renders, and the cursor GalleryFeed continues from with the rest.
  const data = await apiFetch(`${baseUrl}/gallery/top?limit=60`)
    .then((response) => response.json())
    .catch((e) => (error = e))

  if (error || !Array.isArray(data?.items)) {
    return {
      props: { ...(await serverSideTranslations(context.locale, ['common', 'gallery'])) },
      revalidate: 60 * 5, // 5 minutes
    }
  }

  return {
    props: {
      ...(await serverSideTranslations(context.locale, ['common', 'gallery'])),
      // Non-asset image versions for _app's ImageVersionsProvider. Fetched here rather than per
      // pageview: getStaticProps runs at build time and on revalidation only.
      imageVersions: await getImageVersions(['people']),
      data: data.items,
      next: data.next ?? null,
    },
    revalidate: 60 * 60 * 24, // 24 hours (fallback; updates happen on-demand via /api/revalidate)
  }
}
