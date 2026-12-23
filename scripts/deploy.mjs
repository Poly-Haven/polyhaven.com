// Deploys the api and polyhaven.com to production, and checks that both still work. Made to be run by an AI agent or a
// person: no prompts, plain output, and the last line is always the verdict. The procedure is in CLAUDE.md, "Deploying".

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { checkApi, checkSite, liveApiCommit, liveWebBuild, sleep } from './siteChecks.mjs'

const HELP = `node scripts/deploy.mjs status
    What would be deployed, what is live now, and what blocks a deploy. Changes nothing.

node scripts/deploy.mjs push [--api <commit>] [--web <commit>]
    Deploys. Pushes exactly the commits named, the api first, and waits for each to be live, purged and healthy before
    going on. Then watches error rates. Takes 15 to 30 minutes, so run it in the background.
      --without-api       deploy the website although the api has unpushed commits
      --despite-problems  deploy although the live site is already failing checks (to ship the fix for it)

node scripts/deploy.mjs check [--watch]
    Checks the live site and api, and recent error rates. Changes nothing. --watch keeps watching errors for 10 minutes.

The last line is the verdict, matched by the exit code:
  0  RESULT: OK
  1  RESULT: NOT DEPLOYED   nothing was pushed, production is untouched
  2  RESULT: PROBLEM        production needs attention now`

const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ADMIN_ENV = resolve(WEB_DIR, '../admin.polyhaven.com/.env.local')

const TARGETS = {
  api: {
    name: 'api',
    host: 'api.polyhaven.com',
    dir: resolve(WEB_DIR, '../api'),
    repo: 'Poly-Haven/Public-API',
    workflow: 'main.yml',
    live: liveApiCommit,
    check: checkApi,
  },
  web: {
    name: 'polyhaven.com',
    host: 'polyhaven.com',
    dir: WEB_DIR,
    repo: 'Poly-Haven/polyhaven.com',
    workflow: 'purge-cloudflare.yml',
    live: liveWebBuild,
    check: checkSite,
  },
}
const SECRETS = ['CLOUDFLARE_ZONE', 'CLOUDFLARE_PURGE_TOKEN']

const MINUTE = 60_000
const POLL_MS = 15_000
const DEPLOY_TIMEOUT_MS = 30 * MINUTE
const WATCH_MINUTES = 10
// Between the api and the website, so that a bad api is noticed before anything is built on top of it.
const WATCH_BETWEEN_MINUTES = 4

// How much worse than the hour before the deploy counts as a problem. The floors are there because normal numbers are
// tiny (a handful of server errors an hour), so a few extra would otherwise look like a disaster.
const SERVER_ERRORS = { times: 5, atLeast: 30 }
// Some are expected after a website deploy: tabs that were already open ask for files of the previous build.
const MISSING_FILES = { times: 10, atLeast: 300 }
const TRAFFIC_DROP = 0.5

const log = (message) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`)
const short = (sha) => sha.slice(0, 7)
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const git = ({ dir }, ...args) => run('git', ['-C', dir, ...args])
const gh = (...args) => JSON.parse(run('gh', args))

class NotDeployed extends Error {}
class Problem extends Error {}

// Whether this run has changed production, which decides what an unexpected crash means.
let pushed = false

/* Error rates, from Cloudflare's analytics. They are complete up to about a minute ago. */

const analyticsKeys = () => {
  const read = (key) => {
    if (process.env[key]) return process.env[key]
    const line = existsSync(ADMIN_ENV) && readFileSync(ADMIN_ENV, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'))
    return line ? line[1].trim().replace(/^(['"])(.*)\1$/, '$2') : null
  }
  return { token: read('CLOUDFLARE_ANAL_TOKEN'), zone: read('CLOUDFLARE_ZONE') }
}

const query = async (host, from, to, filter = '', dimensions = 'edgeResponseStatus') => {
  const { token, zone } = analyticsKeys()
  const time = (ms) => `${new Date(ms).toISOString().slice(0, 19)}Z`
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      query: `{ viewer { zones(filter: { zoneTag: "${zone}" }) { groups: httpRequestsAdaptiveGroups(
        limit: 1000, orderBy: [count_DESC],
        filter: { clientRequestHTTPHost: "${host}", datetime_geq: "${time(from)}", datetime_lt: "${time(
        to
      )}", ${filter} }
      ) { count dimensions { ${dimensions} } } } } }`,
    }),
  })
  const { data, errors } = await res.json()
  if (errors?.length) throw new Error(`Cloudflare analytics: ${errors[0].message}`)
  return data.viewer.zones[0].groups
}

const sum = (groups) => groups.reduce((total, { count }) => total + count, 0)

const rates = async (host, from, to) => {
  const [all, missing] = await Promise.all([
    query(host, from, to),
    query(host, from, to, 'edgeResponseStatus: 404, clientRequestPath_like: "/_next/static/%"'),
  ])
  const minutes = (to - from) / MINUTE
  return {
    minutes,
    requests: sum(all) / minutes,
    serverErrors: sum(all.filter(({ dimensions }) => dimensions.edgeResponseStatus >= 500)) / minutes,
    missingFiles: sum(missing) / minutes,
  }
}

const compareRates = async (host, before, from, to) => {
  const now = await rates(host, from, to)
  const count = (perMinute) => Math.round(perMinute * now.minutes)
  const worse = (key, { times, atLeast }) => now[key] > before[key] * times && count(now[key]) >= atLeast
  const problems = []
  if (worse('serverErrors', SERVER_ERRORS)) {
    const top = await query(host, from, to, 'edgeResponseStatus_geq: 500', 'edgeResponseStatus clientRequestPath')
    const paths = top.slice(0, 5).map((g) => `${g.dimensions.edgeResponseStatus} ${g.dimensions.clientRequestPath}`)
    problems.push(`${host} has far more server errors than before the deploy. Most common: ${paths.join(', ')}`)
  }
  if (worse('missingFiles', MISSING_FILES))
    problems.push(`${host} visitors are missing far more scripts and stylesheets`)
  if (now.requests < before.requests * TRAFFIC_DROP) problems.push(`${host} traffic has dropped by more than half`)
  const usual = (perMinute) => `usually ${count(perMinute)}`
  log(
    `${host}, ${Math.round(now.minutes)} min: ${count(now.requests)} requests (${usual(before.requests)}), ` +
      `${count(now.serverErrors)} server errors (${usual(before.serverErrors)}), ` +
      `${count(now.missingFiles)} missing scripts or styles (${usual(before.missingFiles)})`
  )
  return problems
}

const recentRates = async (host, now) =>
  compareRates(host, await rates(host, now - 70 * MINUTE, now - 10 * MINUTE), now - 10 * MINUTE, now - MINUTE)

/* What is committed, what is live */

const inspect = async (target) => {
  git(target, 'fetch', '--quiet', 'origin', 'master')
  const onGitHub = git(target, 'rev-parse', 'origin/master')
  const blockers = []
  if (git(target, 'branch', '--show-current') !== 'master') blockers.push('the checkout is not on master')
  if (git(target, 'rev-list', 'HEAD..origin/master')) blockers.push('master is behind GitHub, pull first')

  const live = await target.live()
  if (live !== onGitHub) {
    blockers.push(
      `the live version (${live}) is not the last pushed commit (${short(onGitHub)}): a deploy is still running, the ` +
        'last one failed, or it was rolled back'
    )
  }
  const names = gh('secret', 'list', '-R', target.repo, '--json', 'name').map(({ name }) => name)
  const missing = SECRETS.filter((name) => !names.includes(name))
  if (missing.length) blockers.push(`GitHub secrets missing on ${target.repo}: ${missing.join(', ')}`)

  return {
    onGitHub,
    live,
    blockers,
    commits: git(target, 'log', '--format=%H %an: %s', 'origin/master..HEAD').split('\n').filter(Boolean),
    uncommitted: git(target, 'status', '--porcelain').split('\n').filter(Boolean),
  }
}

// Vercel's own address for the build that is live now, which is what a rollback needs.
const currentDeployment = (sha) => {
  const { repo } = TARGETS.web
  const [deployment] = gh('api', `repos/${repo}/deployments?environment=Production&sha=${sha}&per_page=1`)
  const [status] = deployment ? gh('api', `repos/${repo}/deployments/${deployment.id}/statuses`) : []
  return status?.environment_url || null
}

const status = async () => {
  const names = []
  for (const [key, target] of Object.entries(TARGETS)) {
    const { live, blockers, commits, uncommitted } = await inspect(target)
    console.log(`\n${target.name}: live at ${short(live)}, ${commits.length} unpushed commits`)
    for (const commit of commits) console.log(`  ${commit}`)
    if (uncommitted.length) console.log(`  ${uncommitted.length} uncommitted files, which will NOT be deployed`)
    for (const blocker of blockers) console.log(`  BLOCKED: ${blocker}`)
    if (commits.length) names.push(`--${key} ${commits[0].split(' ')[0]}`)
  }
  if (!analyticsKeys().token) console.log('\nBLOCKED: no Cloudflare analytics token, so error rates cannot be watched')
  if (names.length)
    console.log(`\nTo deploy all of it, once approved:\n  node scripts/deploy.mjs push ${names.join(' ')}`)
  return names.length ? 'nothing was changed' : 'nothing to deploy'
}

/* Deploying */

const report = (problems) => {
  for (const problem of problems) log(`PROBLEM: ${problem}`)
  return problems
}

// A problem that goes away by itself within a minute was the network or a cache filling up, not the deploy.
const checkTwice = async (target, expected) => {
  if (!report(await target.check(expected)).length) return
  log('Checking again in a minute...')
  await sleep(MINUTE)
  const problems = report(await target.check(expected))
  if (problems.length) throw new Problem(`${target.name} is failing ${problems.length} checks`)
}

// The GitHub workflow run for a commit. The website's only starts once Vercel has finished building, and runs for other
// deployment states show up as skipped.
const waitForWorkflow = async (target, sha) => {
  const deadline = Date.now() + DEPLOY_TIMEOUT_MS
  let last = null
  while (Date.now() < deadline) {
    try {
      const fields = 'databaseId,status,conclusion'
      const runs = gh('run', 'list', '-R', target.repo, '-w', target.workflow, '-c', sha, '--json', fields)
      const match = runs.find(({ conclusion }) => conclusion !== 'skipped')
      const state = match ? `${target.workflow} is ${match.conclusion || match.status}` : 'waiting for the build'
      if (state !== last) log(`${target.name}: ${state}`)
      last = state
      if (match?.status === 'completed') {
        if (match.conclusion === 'success') return
        const url = `https://github.com/${target.repo}/actions/runs/${match.databaseId}`
        throw new Problem(`the ${target.name} workflow ended with "${match.conclusion}": ${url}`)
      }
      const { statuses } = gh('api', `repos/${target.repo}/commits/${sha}/status`)
      const failed = statuses.find(({ state }) => state === 'failure' || state === 'error')
      if (failed) {
        throw new Problem(
          `${failed.context} failed to build ${target.name}. The previous version is still live. ${failed.target_url}`
        )
      }
    } catch (err) {
      if (err instanceof Problem) throw err
      log(`Could not reach GitHub, trying again: ${err.message.split('\n')[0]}`)
    }
    await sleep(POLL_MS)
  }
  throw new Problem(`${target.name} was pushed, but its workflow did not finish within 30 minutes`)
}

const watchErrors = async (hosts, before, since, minutes) => {
  log(`Watching error rates for ${minutes} minutes`)
  let bad = 0
  for (let i = 0; i < minutes / 2; i++) {
    await sleep(2 * MINUTE)
    const problems = []
    for (const host of hosts) problems.push(...(await compareRates(host, before[host], since, Date.now() - MINUTE)))
    // Two in a row is a real problem, and not worth waiting out the rest of the time for.
    bad = report(problems).length ? bad + 1 : 0
    if (bad === 2) throw new Problem(problems.join('. '))
  }
  if (bad) throw new Problem('error rates went up at the end of the watch, run check to see whether they stay up')
}

const push = async ({ api, web, 'without-api': withoutApi, 'despite-problems': despiteProblems }) => {
  if (!api && !web) throw new NotDeployed('name the commits to deploy with --api and --web')

  const plan = []
  const blockers = []
  for (const [key, wanted] of Object.entries({ api, web })) {
    const target = TARGETS[key]
    const state = await inspect(target)
    if (!wanted) {
      if (key === 'api' && state.commits.length && !withoutApi) {
        blockers.push('the api has unpushed commits. Add --api, or --without-api if the website does not need them')
      }
      continue
    }
    const commit = state.commits.find((line) => line.startsWith(wanted))
    if (!/^[0-9a-f]{7,40}$/.test(wanted) || !commit) blockers.push(`${wanted} is not an unpushed ${key} commit`)
    else if (!git(target, 'ls-tree', '--name-only', wanted, `.github/workflows/${target.workflow}`)) {
      blockers.push(`${wanted} does not contain ${target.workflow}, so nothing would purge Cloudflare`)
    }
    // Vercel or the live site being broken is the one thing a deploy may be meant to fix.
    const ignorable = (blocker) => despiteProblems && blocker.startsWith('the live version')
    blockers.push(...state.blockers.filter((b) => !ignorable(b)).map((b) => `${target.name}: ${b}`))
    plan.push({
      ...target,
      key,
      sha: commit?.split(' ')[0],
      previous: /^[0-9a-f]{40}$/.test(state.live) ? state.live : state.onGitHub,
    })
  }
  if (!analyticsKeys().token) blockers.push('no Cloudflare analytics token, so error rates cannot be watched')
  if (blockers.length) throw new NotDeployed(blockers.join('; '))

  log('Checking that production is healthy before touching it')
  const hosts = [TARGETS.api.host, TARGETS.web.host]
  const start = Date.now()
  const before = {}
  for (const host of hosts) before[host] = await rates(host, start - 61 * MINUTE, start - MINUTE)
  const existing = report([
    ...(await checkApi()),
    ...(await checkSite()),
    ...(await recentRates(hosts[0], start)),
    ...(await recentRates(hosts[1], start)),
  ])
  if (existing.length && !despiteProblems) throw new NotDeployed('production already has problems, see above')

  const webStep = plan.find(({ key }) => key === 'web')
  const rollbackTo = webStep && currentDeployment(webStep.previous)
  for (const { name, previous } of plan) log(`Before this deploy, ${name} was at ${previous}`)
  if (webStep) log(`Its Vercel deployment, for a rollback: ${rollbackTo ?? 'not found, look it up in Vercel'}`)

  for (const step of plan) {
    log(`Pushing ${step.name} at ${short(step.sha)}`)
    try {
      git(step, 'push', 'origin', `${step.sha}:refs/heads/master`)
    } catch (err) {
      const reason = `git push failed for ${step.name}: ${err.stderr || err.message}`
      throw pushed ? new Problem(reason) : new NotDeployed(reason)
    }
    pushed = true
    await waitForWorkflow(step, step.sha)
    // The workflow takes a few minutes to settle and purge, and errors during the switch count too.
    const liveSince = Date.now() - 4 * MINUTE
    log(`${step.name} is live and purged. Checking it`)
    await checkTwice(step, step.sha)
    // The website is the api's biggest user, so it has to survive an api deploy too.
    if (step.key === 'api') await checkTwice(TARGETS.web)
    const isLast = step === plan.at(-1)
    await watchErrors(hosts, before, liveSince, isLast ? WATCH_MINUTES : WATCH_BETWEEN_MINUTES)
  }
  for (const step of plan) await checkTwice(step, step.sha)
  return `${plan.map(({ name, sha }) => `${name} is live at ${short(sha)}`).join(', ')}`
}

const check = async ({ watch }) => {
  const now = Date.now()
  const problems = []
  for (const target of Object.values(TARGETS)) {
    log(`${target.name} is on ${await target.live()}, last pushed ${git(target, 'rev-parse', 'origin/master')}`)
    problems.push(...(await target.check()))
    problems.push(...(await recentRates(target.host, now)))
  }
  if (report(problems).length) throw new Problem(`${problems.length} checks failed`)
  if (watch) {
    const before = {}
    const hosts = Object.values(TARGETS).map(({ host }) => host)
    for (const host of hosts) before[host] = await rates(host, now - 61 * MINUTE, now - MINUTE)
    await watchErrors(hosts, before, now - MINUTE, WATCH_MINUTES)
  }
  return 'all checks passed'
}

const main = async () => {
  const flag = { type: 'boolean' }
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      api: { type: 'string' },
      web: { type: 'string' },
      'without-api': flag,
      'despite-problems': flag,
      watch: flag,
      help: flag,
    },
  })
  const command = { status, push, check }[positionals[0]]
  if (!command || values.help) {
    console.log(HELP)
    if (!values.help) process.exitCode = 1
    return
  }

  try {
    console.log(`\nRESULT: OK - ${await command(values)}`)
  } catch (err) {
    // An unexpected crash counts as a problem if production may be half deployed, or could not be checked.
    const problem = err instanceof Problem || pushed || command === check
    console.log(`\nRESULT: ${problem ? 'PROBLEM' : 'NOT DEPLOYED'} - ${err.message}`)
    process.exitCode = problem ? 2 : 1
  }
}

await main()
