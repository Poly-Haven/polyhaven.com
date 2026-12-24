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

export default handleAuth({ callback: handleCallback({ afterCallback }), logout })
