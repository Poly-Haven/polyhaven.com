import { withApiAuthRequired, getSession } from '@auth0/nextjs-auth0'
import crypto from 'crypto'
import { apiFetch } from 'utils/apiFetch'
require('dotenv').config()

const ACTIONS = ['status', 'subscribe', 'unsubscribe']

// The account page's newsletter switch. The address always comes from the session, never from the
// browser, and the api only accepts it with a key it can recompute from the same secret.
const Route = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.status(405).json({ error: '405', message: 'POST only.' })
    return
  }
  const session = await getSession(req, res)
  const user = session?.user
  if (!user?.email) {
    res.status(401).json({ error: '401', message: 'Not logged in.' })
    return
  }
  const action = req.body?.action
  if (!ACTIONS.includes(action)) {
    res.status(400).json({ error: '400', message: 'Unknown action.' })
    return
  }
  const locale = typeof req.body?.locale === 'string' ? req.body.locale.slice(0, 10) : 'en'

  const email = String(user.email).trim().toLowerCase()
  const key = crypto
    .createHmac('sha256', process.env.PATRON_INFO_KEY)
    .update('newsletter-account:' + email)
    .digest('hex')

  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

  try {
    const apiRes = await apiFetch(`${baseUrl}/newsletter_account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      // An unverified address (some Patreon logins) is made pending and sent a confirm email by the api.
      body: JSON.stringify(
        action === 'subscribe'
          ? { email, key, action, locale, verified: !!user.email_verified }
          : { email, key, action, locale }
      ),
    })
    const data = await apiRes.json().catch(() => ({ error: String(apiRes.status) }))
    res.status(apiRes.status).json(data)
  } catch (e) {
    res.status(502).json({ error: '502', message: 'Could not reach the api.' })
  }
}

export default withApiAuthRequired(Route)
