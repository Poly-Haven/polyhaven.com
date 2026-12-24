import { withApiAuthRequired, getSession } from '@auth0/nextjs-auth0'
import crypto from 'crypto'
import { XMLParser } from 'fast-xml-parser'
import { isEmail } from 'validator'
import { apiFetch } from 'utils/apiFetch'
import { getPatreonId, NOT_LINKED } from 'utils/patreonId'
import patreon_tiers from 'constants/patreon_tiers.json'
require('dotenv').config()

const Route = async (req, res) => {
  let data = req.body
  const session = await getSession(req, res)
  const patreonId = getPatreonId(session?.user)
  if (!patreonId) {
    res.status(403).json(NOT_LINKED)
    return
  }
  if (data.uuid !== patreonId) {
    res.status(403).json({
      error: '403',
      message: 'UIDs do not match.',
    })
    return
  }
  if (typeof data.email !== 'string' || !isEmail(data.email)) {
    res.status(400).json({
      error: '400',
      message: 'Invalid email address.',
    })
    return
  }
  data.key = crypto.createHmac('sha256', process.env.PATRON_INFO_KEY).update(data.uuid).digest('hex')

  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.polyhaven.com'

  let returnData = {
    error: '500',
    message: 'Unknown error',
  }

  await apiFetch(`${baseUrl}/patron_info`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
    .then((res) => res.json())
    .then((resdata) => {
      returnData = resdata
    })

  if (returnData.error) {
    res.status(400).json(returnData)
    return
  }

  // Same gate the account page applies, enforced here since the browser can skip it.
  // The API returns tiers only; rewards is computed in /api/patronInfo, so it's never set here.
  const hasOfflineAccess = returnData['tiers']?.some((t) => patreon_tiers[t]?.rewards.includes('Offline Access'))
  if (returnData['status'] !== 'active_patron' || !hasOfflineAccess) {
    res.status(403).json({
      error: 403,
      message: 'Your current tier does not include Offline Access.',
    })
    return
  }

  if (returnData['invite_sent']) {
    res.status(403).json({
      error: 403,
      message: 'You already got an invite',
    })
    return
  }

  returnData = {
    error: '500',
    message: 'Unknown error',
  }
  await fetch(process.env.NEXTCLOUD_INVITE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization:
        'Basic ' + Buffer.from(process.env.NEXTCLOUD_USER + ':' + process.env.NEXTCLOUD_PASS).toString('base64'),
      'OCS-APIRequest': 'true',
    },
    // Encoded, or an & in the email adds parameters (e.g. groups[]=admin) to a call made with admin credentials.
    body: new URLSearchParams([
      // Nextcloud refuses logins with other characters, such as the + in name+tag@example.com.
      ['userid', data.email.replace(/[^a-zA-Z0-9 _.@'-]/g, '_')],
      ['email', data.email],
      ['quota', '1B'],
      ['groups[]', 'patrons'],
    ]).toString(),
  })
    .then((res) => res.text())
    .then((resdata) => {
      const parseXML = new XMLParser()
      returnData = parseXML.parse(resdata)
    })
    .catch(console.error)

  // Nextcloud answers 200 even when it refuses. Don't record those as sent, or the patron can't try again.
  const meta = returnData['ocs']?.meta
  if (meta?.status !== 'ok') {
    console.error('Nextcloud invite failed', meta)
    res.status(400).json({
      error: '400',
      message: meta?.message || 'Could not send the invite, please try again later.',
    })
    return
  }

  await apiFetch(`${baseUrl}/patron_info`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      uuid: data.uuid,
      key: data.key,
      invite_sent: true,
    }),
  })
    .then((res) => res.json())
    .then((resdata) => {
      if (res.error) {
        console.error(resdata)
      }
    })

  res.status(200).json(returnData)
}

export default withApiAuthRequired(Route)
