import { getSession, handleAuth, handleCallback, handleLogout } from '@auth0/nextjs-auth0'

import { HINT_COOKIE } from 'utils/authHint'

// A readable companion to the httpOnly session cookie, so the client can tell whether asking
// /api/auth/me is worth a request at all.

const MAX_AGE = 60 * 60 * 24 * 7 // 7 days

const afterCallback = (req, res, session) => {
  // Append: handleCallback has already set the session cookie on this response.
  const existing = res.getHeader('Set-Cookie')
  const cookies = !existing ? [] : Array.isArray(existing) ? existing : [String(existing)]
  res.setHeader('Set-Cookie', [...cookies, `${HINT_COOKIE}=1; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax; Secure`])
  return session
}

const issuerOf = (idToken) => JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).iss
const noSlash = (url) => url.replace(/\/$/, '')

// Sessions outlive a change of login provider by up to 7 days, and the new provider answers a logout with the
// old one's ID token with an error page. Those logouts only end the session here.
const logout = async (req, res) => {
  const session = await getSession(req, res)
  if (session?.idToken && noSlash(issuerOf(session.idToken)) !== noSlash(process.env.AUTH0_ISSUER_BASE_URL)) {
    const writeHead = res.writeHead.bind(res)
    res.writeHead = (status) => writeHead(status, { Location: '/' })
  }
  return handleLogout(req, res)
}

const RETRIED_COOKIE = 'ph_auth_retried'
const one = (value) => (Array.isArray(value) ? value[0] : value)

const issuerAnswers = () =>
  fetch(`${noSlash(process.env.AUTH0_ISSUER_BASE_URL)}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(4000),
  }).then(
    (r) => r.ok,
    () => false
  )

const returnToOf = (req) => {
  if (req.query.returnTo) return one(req.query.returnTo)
  // The callback carries it in `state`. Unverified, but login only accepts addresses on this site.
  try {
    return JSON.parse(Buffer.from(one(req.query.state), 'base64url').toString()).returnTo
  } catch {
    return undefined
  }
}

// The library would answer with a blank page. An expired or repeated sign-in, or a short outage, is solved by starting
// over, which goes by itself for anyone still signed in at the login service. Once a minute, so it can't go in circles.
const onError = async (req, res, error) => {
  console.error(error)
  const route = one(req.query.auth0)
  // The session here has already ended
  if (route === 'logout') return res.redirect('/')
  if (route !== 'login' && route !== 'callback') return res.status(error.status || 500).end()

  const returnTo = returnToOf(req)
  const query = returnTo ? `returnTo=${encodeURIComponent(returnTo)}` : ''
  if (route === 'callback' && !req.cookies[RETRIED_COOKIE] && (await issuerAnswers())) {
    res.setHeader('Set-Cookie', `${RETRIED_COOKIE}=1; Path=/api/auth; Max-Age=60; HttpOnly; SameSite=Lax; Secure`)
    return res.redirect(`/api/auth/login${query && `?${query}`}`)
  }
  res.redirect(`/account?login=failed${query && `&${query}`}`)
}

export default handleAuth({ callback: handleCallback({ afterCallback }), logout, onError })
