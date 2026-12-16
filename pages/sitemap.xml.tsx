import React from 'react'
import fs from 'fs'

import { removeExtension } from 'utils/stringUtils'
import { assetImg } from 'utils/cdn'
import { apiFetch } from 'utils/apiFetch'
import taxonomy from 'constants/taxonomy.json'
import assetTypes from 'constants/asset_types.json'

const Sitemap = () => {}

export const getServerSideProps = async ({ res }) => {
  const baseUrl = 'https://polyhaven.com'
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

  // Hand-maintained, so keep it in step with pages/. Anything that redirects (e.g. /faq, which
  // 308s to docs.polyhaven.com, and /plugins/unreal) must stay out - a sitemap should only ever
  // list URLs that answer 200.
  // `lastmod` is omitted anywhere we don't have a real modification date. It used to be stamped
  // with `new Date()` on almost everything, which told crawlers the entire category tree had just
  // changed on every single fetch of this file — an open invitation to recrawl pages that hadn't
  // moved in months. An absent lastmod is legal, and honest; a fabricated one is neither.
  const staticPages = [
    '', // Home
    'collections',
    'about-contact',
    'contribute',
    'corporate',
    'donate',
    'finance-reports',
    'gallery',
    'license',
    'logo',
    'map',
    'our-api',
    'plugins/blender',
    'privacy',
    'project/lighthouse',
    'stats',
    'tools',
    'vaults',
    'tools/ev-diff',
  ].map((page) => {
    return `${baseUrl}/${page}`
  })

  let dynamicPages = {}
  // The newest publish date per asset type, so the three top-level browse pages can carry a real
  // lastmod instead of a fabricated one. Deeper category nodes are left without: working out which
  // assets sit under an arbitrary taxonomy node is more machinery than a lastmod is worth.
  const newestByType = {}
  // Assets
  await apiFetch(`${apiUrl}/assets`)
    .then((response) => response.json())
    .then((resdata) => {
      for (const [slug, info] of Object.entries(resdata)) {
        const published = info['date_published']
        if (published && (!newestByType[info['type']] || published > newestByType[info['type']])) {
          newestByType[info['type']] = published
        }
        dynamicPages[`https://polyhaven.com/a/${slug}`] = {
          lastmod: new Date(published * 1000).toISOString(),
          changefreq: 'monthly',
          priority: '1.0',
          img: [
            assetImg.thumb(slug, { width: 630 }, info['img_version']),
            assetImg.primary(slug, { height: 760 }, info['img_version']),
          ],
        }
      }
    })

  // Course landing pages (the lecture pages themselves are gated, so they stay out).
  await apiFetch(`${apiUrl}/courses`)
    .then((response) => response.json())
    .then((resdata) => {
      for (const [id, course] of Object.entries(resdata)) {
        // Placeholder documents (no name) 404 on the course page, so keep them out of the sitemap.
        if (!course || !(course as any).name) continue
        dynamicPages[`${baseUrl}/learn/${id}`] = {
          changefreq: 'monthly',
          priority: '0.8',
        }
      }
    })
    .catch(() => {}) // a courses hiccup shouldn't take down the whole sitemap

  // Collection and vault detail pages. Both index pages were listed but neither linked its
  // members from the sitemap, so the detail pages had no discovery path of their own.
  await Promise.all(
    [
      { path: 'collections', endpoint: '/collections' },
      { path: 'vaults', endpoint: '/vaults' },
    ].map(({ path, endpoint }) =>
      apiFetch(`${apiUrl}${endpoint}`)
        .then((response) => response.json())
        .then((resdata) => {
          for (const id of Object.keys(resdata)) {
            dynamicPages[`${baseUrl}/${path}/${id}`] = {
              changefreq: 'monthly',
              priority: '0.6',
            }
          }
        })
        .catch(() => {}) // one bad endpoint shouldn't take down the whole sitemap
    )
  )

  // Categories - the single-path taxonomy, straight from the bundled tree. Deeper categories get a
  // slightly lower priority so the broad landing pages stay the strongest entry points.
  for (const type of Object.keys(taxonomy.types)) {
    const newest = newestByType[assetTypes[type]]
    dynamicPages[`${baseUrl}/${type}`] = {
      // A real date: the last time an asset of this type was published, which is genuinely the
      // last time this listing changed.
      ...(newest ? { lastmod: new Date(newest * 1000).toISOString() } : {}),
      // Was 'daily'. These listings gain an asset every few days at most, and combined with a
      // just-now lastmod it kept the whole uncached browse tree under constant recrawl.
      changefreq: 'weekly',
      priority: '1.0',
    }
    const walk = (nodes, depth) => {
      for (const node of nodes) {
        dynamicPages[`${baseUrl}/${type}/${node.slugPath}`] = {
          changefreq: 'monthly',
          priority: depth === 0 ? '0.7' : depth === 1 ? '0.5' : '0.3',
        }
        walk(node.children, depth + 1)
      }
    }
    walk(taxonomy.types[type], 0)
  }

  // Compile sitemap
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
      ${staticPages
        .map((url) => {
          return `
            <url>
              <loc>${url}</loc>
              <changefreq>monthly</changefreq>
              <priority>0.5</priority>
            </url>
          `
        })
        .join('')}
      ${Object.keys(dynamicPages)
        .map((url) => {
          return `
            <url>
              <loc>${url}</loc>
              ${dynamicPages[url].lastmod ? `<lastmod>${dynamicPages[url].lastmod}</lastmod>` : ''}
              <changefreq>${dynamicPages[url].changefreq}</changefreq>
              <priority>${dynamicPages[url].priority}</priority>
              ${
                // Ternary, not `&&` — a bare `&&` renders the literal string
                // "undefined" into every <url> that has no images.
                dynamicPages[url].img
                  ? dynamicPages[url].img.map((u) => `<image:image><image:loc>${u}</image:loc></image:image>`).join('')
                  : ''
              }
            </url>
          `
        })
        .join('')}
    </urlset>
  `

  res.setHeader('Content-Type', 'text/xml')
  // This route is server-rendered and makes four upstream API calls (assets, courses, collections,
  // vaults) every time it's fetched, with no cache header of its own. Crawlers poll it often, so
  // give the edge an hour. Publishing is what changes it, and admin purges /assets on publish, so
  // an hour is well inside the delay a crawler would take to act on it anyway.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400')
  res.write(sitemap)
  res.end()

  return {
    props: {},
  }
}

export default Sitemap
