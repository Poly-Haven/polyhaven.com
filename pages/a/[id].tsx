import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { getImageVersions } from 'utils/imageVersions'
import Head from 'components/Head/Head'

import { assetTypeName } from 'utils/assetTypeName'
import { assetImg } from 'utils/cdn'
import { vaultOf, vaultStatus } from 'utils/vaults'
import { releaseStateOf } from 'utils/dateUtils'
import { ancestorsOf, nodeFromPath } from 'utils/taxonomy'
import { apiFetch } from 'utils/apiFetch'
import asset_types from 'constants/asset_types.json'

import AssetPage from 'components/AssetPage/AssetPage'
import ErrorPage from 'components/Layout/Page/CenteredPage'
import { buildAssetJsonLd } from 'components/AssetPage/assetSeo'

function handleErrors(response) {
  if (!response.ok) {
    const error: any = new Error(`HTTP error! (${response.url}) Status: ${response.status} ${response.statusText}`)
    // Kept so callers can tell "this asset does not exist" (404) apart from "the API is unwell" (5xx).
    error.status = response.status
    throw error
  }
  return response
}

const apiBase = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

// During `next build` getStaticProps below runs once per asset, thousands of times per worker
// process, and two of its four requests return identical bytes every single time: /assets already
// contains every field this page reads out of /info/[id], and /stats/post_download takes no
// parameters at all. Fetch those two once per worker rather than once per page.
// Build time only, so on-demand regeneration still reads fresh data on every request.
const isBuild = process.env.NEXT_PHASE === 'phase-production-build'
const buildCache = new Map()

const fetchOncePerBuild = (path) => {
  const cached = buildCache.get(path)
  if (cached) {
    return cached
  }
  const request = apiFetch(`${apiBase}${path}`)
    .then(handleErrors)
    .then((response) => response.json())
  buildCache.set(path, request)
  // Never let one failed request poison every remaining page in the build.
  request.catch(() => buildCache.delete(path))
  return request
}

// The `categories` namespace is a label for every node in the taxonomy (~46KB in en, more in other
// locales, which also carry the en fallback), serialised into this page's __NEXT_DATA__. The page
// only looks up its own category trail (CategoryBreadcrumb) and its tags (TagsList), so keep just
// those keys. Any other lookup would fall back to its defaultValue / key - but nothing makes one.
// next-i18next gives every call its own per-locale objects whose namespace values are shared with
// its resource cache, so swap in a new object rather than deleting keys from the shared one.
const pruneCategories = (translations, info) => {
  const keep = new Set<string>(info.tags || [])
  const assetType = Object.keys(asset_types)[info.type]
  const node = nodeFromPath(assetType, info.category)
  if (node) {
    for (const n of [...ancestorsOf(assetType, node), node]) keep.add(n.slugPath)
  }
  const store = translations._nextI18Next?.initialI18nStore || {}
  for (const lng of Object.keys(store)) {
    const categories = store[lng].categories
    if (categories) {
      store[lng].categories = Object.fromEntries(Object.entries(categories).filter(([key]) => keep.has(key)))
    }
  }
  return translations
}

const Page = ({ assetID, data, files, renders, postDownloadStats, vaultInfo }) => {
  const pageUrl = `/a/${assetID}`
  if (!data) {
    return (
      <ErrorPage>
        <Head title="Error: 404" url={pageUrl} />
        <h1>404</h1>
        <p>No asset with id: "{assetID}"</p>
      </ErrorPage>
    )
  }
  const jsonLd = buildAssetJsonLd(assetID, data)

  return (
    <div className="content">
      <Head
        title={`${data.name} ${assetTypeName(data.type, false)}`}
        description={data.description || `Download this free ${assetTypeName(data.type, false)} from Poly Haven`}
        url={pageUrl}
        assetType={data.type}
        author={Object.keys(data.authors).join(', ')}
        keywords={`${data.categories.join(',')},${data.tags.join(',')}`}
        image={assetImg.thumb(assetID, { width: 630, quality: 95 }, data.img_version)}
      >
        {jsonLd ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
          />
        ) : null}
      </Head>
      <div>
        <AssetPage
          assetID={assetID}
          data={data}
          files={files}
          renders={renders}
          postDownloadStats={postDownloadStats}
          vaultInfo={vaultInfo}
        />
      </div>
    </div>
  )
}

export async function getStaticProps(context) {
  const id = String(context.params.id)
  const baseUrl = apiBase

  // The id is interpolated into API paths below, so anything that isn't a plain slug (an encoded
  // slash, `..`, a `?`) could steer the request to another endpoint. No real asset id fails this.
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return { notFound: true, revalidate: 60 }

  let error = null
  // Tracked separately from `error`: only /info can say whether an asset exists. /files and
  // /renders are not authoritative enough to 404 a page on.
  let infoError = null

  const fetchInfo = () =>
    apiFetch(`${baseUrl}/info/${id}`)
      .then(handleErrors)
      .then((response) => response.json())

  // /assets leaves out only reviewers, staging, old_id and scale, none of which this site reads.
  // Ids it does not list (staging or future dated) fall back to /info/[id] further down.
  const infoRequest = isBuild ? fetchOncePerBuild('/assets').then((assets) => assets[id]) : fetchInfo()

  const statsRequest = isBuild
    ? fetchOncePerBuild('/stats/post_download')
    : apiFetch(`${baseUrl}/stats/post_download`)
        .then(handleErrors)
        .then((response) => response.json())

  // Only the vault that produced this asset is passed down, and only the fields the callout reads:
  // the full /vaults map carries a slug list per vault, which would land in every page's
  // __NEXT_DATA__ for nothing. Its catch is deliberately its own and swallows to null - feeding the
  // shared `error` below would turn a /vaults blip into a data-less render on *every* asset page.
  const vaultsRequest = (isBuild ? fetchOncePerBuild('/vaults') : apiFetch(`${baseUrl}/vaults`).then(handleErrors).then((r) => r.json())).catch(
    () => null
  )

  // None of these depend on each other, so let them overlap instead of running back to back.
  // Each keeps its own catch, so no promise here can reject and fail the whole set.
  let [info, files, renders, postDownloadStats, vaults] = await Promise.all([
    infoRequest.catch((e) => (infoError = error = e)),
    apiFetch(`${baseUrl}/files/${id}`)
      .then(handleErrors)
      .then((response) => response.json())
      .catch((e) => (error = e)),
    apiFetch(`${baseUrl}/renders/${id}`)
      .then(handleErrors)
      .then((response) => response.json())
      .catch((e) => (error = e)),
    statsRequest.catch((e) => (error = e)),
    vaultsRequest,
  ])

  // An id missing from /assets is either unpublished or does not exist, so let /info decide which.
  if (isBuild && !info && !error) {
    info = await fetchInfo().catch((e) => (infoError = error = e))
  }

  // A 404 from /info means the asset genuinely does not exist, so serve a real 404. Returning props
  // without `data` instead renders a 200 page titled "Error: 404", which search engines index as a
  // soft 404 and ISR then caches - an unbounded surface, since /a/<anything> hits this path.
  // Early access assets are safe here: they are absent from /assets but /info still answers 200.
  // Any other failure keeps the soft render, so an API blip never 404s a real asset.
  if (infoError && infoError.status === 404) {
    return {
      notFound: true,
      // Deliberately short, and short on purpose rather than by omission. Vercel serves this 404 as
      // publicly cacheable, Cloudflare pins it, and admin's purge list only ever covered the
      // unprefixed /a/<slug> - so a long window here means one stray hit on a slug before it is
      // uploaded leaves that slug 404ing for hours after the asset really exists. Cheap to keep
      // short: asset-id probing is not a measurable share of our 404s.
      revalidate: 60,
    }
  }

  if (error) {
    console.error(error)
    return {
      props: {
        ...(await serverSideTranslations(context.locale, ['common', 'asset', 'categories', 'library', 'time'])),
        assetID: id,
      },
      revalidate: 60 * 5, // 5 minutes
    }
  }

  const vaultId = vaultOf(info)
  const vault = vaultId && vaults ? vaults[vaultId] : null

  // Asset pages do not change on a timer. admin purges this path across all 26 locales whenever an
  // asset is published, edited or recategorised, so a periodic re-render buys nothing - and it was
  // the single largest line on the Vercel bill: 2,370 assets x 26 locales, six regenerations a day
  // each, for content that had not changed.
  //
  // The one genuinely clock-dependent thing on this page is early access ending, which is just
  // date_published passing now. So an unreleased asset expires exactly at its release moment (the
  // next request after that regenerates with the correct release text), and anything already
  // public never expires at all. Cache correctness for public assets is the purge path's job -
  // see admin's utils/purgeAssetCache.ts.
  // Uses releaseStateOf rather than comparing date_published to the clock directly, because a
  // future date means two different things here. An asset held for a funding milestone carries a
  // year-3000 placeholder, not a release date: comparing to the clock would set a revalidate a
  // thousand years out (which also trips Next's "more than a year" warning). Only a vault unlock
  // releases it, and that purges, so it needs no timer at all.
  const nowSec = Math.floor(Date.now() / 1000)
  const releaseState = info ? releaseStateOf(info.date_published, nowSec) : null
  const revalidate = !info
    ? // Every branch above either sets `info` or returns, so this should be unreachable - but a
      // data-less page is exactly the thing that must not be cached forever, so don't rely on it.
      60 * 5
    : releaseState === 'scheduled'
    ? // Genuinely scheduled: expire exactly at the release moment, so the next request after it
      // regenerates with the correct release text.
      Math.max(60, info.date_published - nowSec)
    : // 'published' or 'unreleased' — neither changes on a timer, only on a purge.
      false

  return {
    props: {
      ...pruneCategories(
        await serverSideTranslations(context.locale, ['common', 'asset', 'categories', 'library', 'time']),
        info
      ),
      // Versions for the non-asset images this page renders. Narrowed to THIS asset's authors
      // rather than the whole people/ folder: whatever goes in here is serialised into the page's
      // __NEXT_DATA__, and Next already warns that some asset pages exceed its 128KB threshold.
      imageVersions: await getImageVersions([
        ...Object.keys(info.authors || {}).map((author) => `people/${author}`),
        'corporate_sponsors',
        'vaults',
        'site_images/map_types',
      ]),
      assetID: id,
      data: info,
      files: files,
      renders: renders,
      postDownloadStats: postDownloadStats,
      vaultInfo: vault
        ? {
            id: vaultId,
            name: vault.name || null,
            status: vaultStatus(vault),
            // A date string ("2025-09-05") when achieved, otherwise false.
            unlocked: vault.unlocked || null,
          }
        : null,
    },
    revalidate,
  }
}

export async function getStaticPaths() {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'
  const data = await apiFetch(`${baseUrl}/assets`)
    .then(handleErrors)
    .then((response) => response.json())
    .catch((e) => console.log(e))

  const paths = Object.keys(data).map((a) => ({ params: { id: a } }))

  return {
    paths,
    fallback: 'blocking',
  }
}

export default Page
