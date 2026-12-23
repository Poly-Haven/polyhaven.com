// Purges polyhaven.com from Cloudflare once a production deploy is fully live, then checks the site.
// Run by .github/workflows/purge-cloudflare.yml.
//
// Timing is the whole point. Vercel serves a mix of the old and new builds for around 10 seconds when it switches, and
// reports success at the start of that. Purge too early and Cloudflare stores an old page again for 12 hours, while the
// JS and CSS it needs are gone, so the page is broken for everyone who gets that copy. So: wait until only the new build
// has been seen for a full minute, then purge.
//
// EXPECTED_SHA is the commit that was deployed (also the Next.js build ID). Without it, purges straight away.

import { checkSite, liveWebBuild, sleep } from './siteChecks.mjs'

const HOSTS = ['polyhaven.com', 'www.polyhaven.com']

const POLL_MS = 3_000
const SETTLED_MS = 60_000
const SETTLE_TIMEOUT_MS = 10 * 60_000
const RECHECK_MS = 30_000
const MAX_PURGES = 5

const { EXPECTED_SHA, CLOUDFLARE_ZONE, CLOUDFLARE_PURGE_TOKEN } = process.env

const waitUntilSettled = async () => {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  let newSince = null
  let last = null
  while (Date.now() < deadline) {
    const build = await liveWebBuild()
    if (build !== last) console.log(`Vercel is serving ${build}`)
    last = build
    if (build !== EXPECTED_SHA) newSince = null
    else newSince ??= Date.now()
    if (newSince && Date.now() - newSince >= SETTLED_MS) return true
    await sleep(POLL_MS)
  }
  return false
}

const purge = async () => {
  let problem
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE}/purge_cache`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CLOUDFLARE_PURGE_TOKEN}` },
        body: JSON.stringify({ hosts: HOSTS }),
        signal: AbortSignal.timeout(20_000),
      })
      const data = await res.json()
      if (data.success) {
        console.log(`Purged ${HOSTS.join(' and ')}`)
        return
      }
      problem = JSON.stringify(data.errors)
    } catch (err) {
      problem = err.message
    }
    await sleep(5_000)
  }
  throw new Error(`Cloudflare refused the purge: ${problem}`)
}

if (!CLOUDFLARE_ZONE || !CLOUDFLARE_PURGE_TOKEN) {
  throw new Error('The CLOUDFLARE_ZONE and CLOUDFLARE_PURGE_TOKEN secrets are not set on this repository')
}

const settled = EXPECTED_SHA ? await waitUntilSettled() : true
await purge()

// Always purge twice: a Cloudflare location can refill from another one that has not dropped its copy yet.
await sleep(RECHECK_MS)
await purge()

if (!settled) {
  throw new Error(
    `Vercel never settled on ${EXPECTED_SHA}. Purged anyway. If production was rolled back in Vercel, new deploys do ` +
      'not go live until one is promoted.'
  )
}

// Another purge only helps with something stale. Anything still wrong at the end needs a person or agent to look.
for (let purges = 2; ; purges++) {
  await sleep(RECHECK_MS)
  const problems = await checkSite(EXPECTED_SHA)
  if (!problems.length) break
  for (const problem of problems) console.log(`PROBLEM: ${problem}`)
  if (purges === MAX_PURGES) throw new Error(`The site still has problems after ${purges} purges`)
  await purge()
}
console.log('All checks passed')
