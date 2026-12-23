// Read-only checks that the live website and api are serving what they should. Used by deploy.mjs and by
// purgeAfterDeploy.mjs, which runs on GitHub, so every deploy is checked from two parts of the world.
//
// Each check function returns a list of problems in plain words. An empty list means everything passed.

export const SITE = 'https://polyhaven.com'
export const API = 'https://api.polyhaven.com'

const TEXTURE = 'rusty_iron'
const MODEL = 'ArmChair_01'
const HDRI = 'kloofendal_43d_clear_puresky'

// At least one page of every kind: static, server-rendered, per-asset and translated.
const PAGES = [
  '/',
  '/hdris',
  '/textures',
  '/models',
  '/all',
  `/a/${TEXTURE}`,
  `/a/${MODEL}`,
  `/a/${HDRI}`,
  '/collections',
  '/vaults',
  '/gallery',
  '/map',
  '/stats',
  '/plugins/blender',
  '/our-api',
  '/license',
  '/donate',
  '/account',
  '/de',
  '/de/textures',
  `/zh/a/${TEXTURE}`,
  '/ar',
]

const has =
  (...keys) =>
  (data) =>
    keys.every((key) => data?.[key] !== undefined)
const atLeast = (count) => (data) => (Array.isArray(data) ? data : Object.keys(data ?? {})).length >= count

// The endpoints the website, the Blender add-on and third parties depend on, and what a healthy answer looks like.
const ENDPOINTS = [
  ['/types', atLeast(3)],
  ['/assets?type=hdris', atLeast(900)],
  ['/categories/textures', atLeast(20)],
  ['/authors', atLeast(100)],
  [`/info/${TEXTURE}`, has('name', 'type', 'date_published', 'categories', 'authors', 'files_hash')],
  [`/files/${TEXTURE}`, has('Diffuse', 'blend')],
  [`/files/${MODEL}`, has('gltf', 'blend')],
  [`/files/${HDRI}`, has('hdri', 'tonemapped')],
  [`/similar/${TEXTURE}`, atLeast(5)],
  ['/search?q=wood&limit=5', (data) => data?.total > 0],
  ['/collections', atLeast(5)],
  ['/vaults', atLeast(1)],
  ['/news', Array.isArray],
  ['/funding', has('numPatrons', 'goal')],
  ['/image_versions', atLeast(100)],
  ['/taxonomy', has('types', 'attributes')],
  ['/v2/assets', (data) => atLeast(1500)(data?.data)],
  ['/api-docs/swagger.json', has('openapi', 'paths')],
]

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const bust = () => `deploy-check=${Math.random().toString(36).slice(2)}`

const get = async (url, options) => {
  const headers = { 'User-Agent': 'PHVN-DeployCheck/1.0 (https://polyhaven.com)' }
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000), ...options })
      return { status: res.status, headers: res.headers, body: await res.text() }
    } catch (err) {
      // Only a dropped connection gets a second try. An error status is a result, not a glitch to hide.
      if (attempt === 2) return { status: 0, headers: new Headers(), body: '', error: err.message }
      await sleep(2_000)
    }
  }
}

const mapLimited = async (items, limit, fn) => {
  const results = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
  return results
}

const describe = ({ status, error }) => (error ? `failed: ${error}` : `returned HTTP ${status}`)
const buildIn = (html) => html.match(/"buildId":"([^"]+)"/)?.[1]

/** The commit the website is on right now, or why that could not be read. The random query skips Cloudflare's cache. */
export const liveWebBuild = async () => {
  const res = await get(`${SITE}/?${bust()}`)
  if (res.status !== 200) return describe(res)
  return buildIn(res.body) ?? 'no build ID in the page'
}

/** The commit the api node nearest to us is on right now, or why that could not be read. */
export const liveApiCommit = async () => {
  const res = await get(`${API}/ping?${bust()}`)
  return res.body.match(/"commit":"([0-9a-f]{40})/)?.[1] ?? describe(res)
}

/** Pages as visitors get them, through the cache, plus every script and stylesheet those pages load. */
export const checkSite = async (expectedBuild) => {
  const problems = []
  const files = new Set()

  await mapLimited(PAGES, 6, async (page) => {
    const res = await get(SITE + page)
    if (res.status !== 200) return problems.push(`${page} ${describe(res)}`)
    const build = buildIn(res.body)
    if (!build || !res.body.includes('</html>')) return problems.push(`${page} is not a complete page`)
    if (expectedBuild && build !== expectedBuild) {
      problems.push(`${page} is from another build (${build.slice(0, 7)}, expected ${expectedBuild.slice(0, 7)})`)
    }
    for (const [file] of res.body.matchAll(/\/_next\/static\/[^"\\]+\.(?:js|css)[^"\\]*/g)) files.add(file)
  })

  await mapLimited([...files], 8, async (file) => {
    const res = await get(SITE + file)
    const type = res.headers.get('content-type') ?? ''
    if (res.status !== 200) problems.push(`${file} ${describe(res)}`)
    else if (!/javascript|css/.test(type) || !res.body) problems.push(`${file} is not a script or stylesheet (${type})`)
  })

  const [missing, www, robots, sitemap, cached] = await Promise.all([
    get(`${SITE}/this-page-does-not-exist`),
    get('https://www.polyhaven.com/', { redirect: 'manual' }),
    get(`${SITE}/robots.txt`),
    get(`${SITE}/sitemap.xml`),
    get(`${SITE}/`),
  ])
  if (missing.status !== 404) problems.push(`A page that does not exist ${describe(missing)}, expected 404`)
  if (www.status !== 308) problems.push(`www.polyhaven.com ${describe(www)}, expected a 308 redirect`)
  if (robots.status !== 200) problems.push(`/robots.txt ${describe(robots)}`)
  if (!sitemap.body.includes('<loc>')) problems.push(`/sitemap.xml ${describe(sitemap)} without any pages in it`)
  const cache = cached.headers.get('cf-cache-status')
  if (['DYNAMIC', 'BYPASS', null].includes(cache)) {
    problems.push(
      `Cloudflare is not caching the home page (${cache}), so Vercel is taking all the traffic, which gets expensive ` +
        'fast. Check that the "polyhaven.com/*" page rule is on "Cache Everything".'
    )
  }

  console.log(`Checked ${PAGES.length} pages and the ${files.size} scripts and stylesheets they load`)
  return problems
}

/** Each endpoint through the cache and straight from a node, so neither can hide a fault in the other. */
export const checkApi = async (expectedCommit) => {
  const problems = []
  const requests = ENDPOINTS.flatMap(([path, valid]) => [
    [path, valid],
    [`${path}${path.includes('?') ? '&' : '?'}${bust()}`, valid],
  ])
  await mapLimited(requests, 4, async ([path, valid]) => {
    const res = await get(API + path)
    if (res.status !== 200) return problems.push(`api ${path} ${describe(res)}`)
    try {
      if (!valid(JSON.parse(res.body))) problems.push(`api ${path} answered without the data it should have`)
    } catch {
      problems.push(`api ${path} did not return JSON`)
    }
  })

  const missing = await get(`${API}/info/this_asset_does_not_exist`)
  if (missing.status !== 404) problems.push(`api: an unknown asset ${describe(missing)}, expected 404`)
  const commit = await liveApiCommit()
  if (expectedCommit && commit !== expectedCommit) problems.push(`api is on ${commit}, expected ${expectedCommit}`)

  console.log(`Checked ${ENDPOINTS.length} api endpoints, cached and uncached`)
  return problems
}
