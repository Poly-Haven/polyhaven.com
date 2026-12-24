const CLAIM = 'https://id.polyhaven.com/patreon_id'

// Auth0 has no Patreon claim: the ID is the last part of its `sub`, and is always a number. Accounts made
// with an email address have a `sub` starting with "auth0|", and never have one.
const AUTH0_PATREON_SUB = /^(?!auth0\|).+\|(\d+)$/

/** The Patreon user ID of a login, from the server's session.user or the client's useUser(). Null if there is none. */
export const getPatreonId = (user): string | null => {
  if (!user) return null
  if (CLAIM in user) return user[CLAIM] || null
  return AUTH0_PATREON_SUB.exec(user.sub)?.[1] ?? null
}

/** Whether this login could have a Patreon account linked to it, but doesn't. Never true for Auth0 logins. */
export const canLinkPatreon = (user): boolean => !!user && CLAIM in user && !user[CLAIM]

// Coming back through a login is what puts the new Patreon ID in the session.
export const LINK_PATREON_URL = `https://id.polyhaven.com/account?returnTo=${encodeURIComponent(
  'https://polyhaven.com/api/auth/login?returnTo=/account'
)}`

/** What our own routes answer for a login without a Patreon ID. */
export const NOT_LINKED = { error: '403', message: 'No Patreon account is linked to this login.' }
