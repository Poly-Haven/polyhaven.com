export const downloadTypes = ['hdris', 'textures', 'models'] as const
type DownloadType = (typeof downloadTypes)[number]

// The day hdrihaven.com was redirected here, the last of the three old sites. Before that, texturehaven.com
// and 3dmodelhaven.com weren't tracked (until their redirect on 2021-07-13), so nearly all downloads were HDRIs.
export const downloadHistoryStart = '2021-07-19'

const msPerDay = 24 * 60 * 60 * 1000
const toDay = (ms: number) => new Date(ms).toISOString().split('T')[0]

/**
 * One entry per day from `start` in every array. Kept as bare arrays because this goes into the page's
 * __NEXT_DATA__, where thousands of { day, slug, type, ... } objects would add up.
 */
export interface DownloadHistory {
  start: string
  /** Unique downloads, null where a day has no number for that type. */
  unique: Record<DownloadType, (number | null)[]>
  /** Assets published that day. The first entry also counts everything published before `start`. */
  published: Record<DownloadType, number[]>
}

export interface DownloadRow {
  day: string
  hdris: number
  textures: number
  models: number
}

/**
 * Packs type=TYPE docs from `/stats/downloads`, and the `/assets` response, into a DownloadHistory. Throws if
 * either is missing, so that a failed request leaves the last good version of the page up.
 */
export function buildDownloadHistory(docs, assets): DownloadHistory {
  const startMs = Date.parse(downloadHistoryStart)
  const indexOf = (ms: number) => Math.floor((ms - startMs) / msPerDay)
  const length = Math.max(...docs.map((doc) => indexOf(Date.parse(doc.day)))) + 1

  const history: DownloadHistory = {
    start: downloadHistoryStart,
    unique: { hdris: [], textures: [], models: [] },
    published: { hdris: [], textures: [], models: [] },
  }
  for (const type of downloadTypes) {
    history.unique[type] = Array(length).fill(null)
    history.published[type] = Array(length).fill(0)
  }
  for (const doc of docs) {
    const type = downloadTypes[doc.slug.substring(1)] // T0, T1, T2, or T? for assets that no longer exist
    if (type) history.unique[type][indexOf(Date.parse(doc.day))] = doc.unique
  }
  for (const asset of Object.values<any>(assets)) {
    const i = Math.max(0, indexOf(asset.date_published * 1000))
    if (i < length) history.published[downloadTypes[asset.type]][i]++
  }
  return history
}

/** Unique downloads per day. Days that don't have a number for every type are left out. */
export function uniqueDownloads({ start, unique }: DownloadHistory): DownloadRow[] {
  const rows: DownloadRow[] = []
  for (let i = 0; i < unique.hdris.length; i++) {
    if (downloadTypes.some((type) => unique[type][i] === null)) continue
    rows.push({
      day: toDay(Date.parse(start) + i * msPerDay),
      hdris: unique.hdris[i],
      textures: unique.textures[i],
      models: unique.models[i],
    })
  }
  return rows
}

/**
 * Each type's share (0-100) of the day's demand, where demand is unique downloads per published asset of
 * that type. The same calculation as the api's `/stats/relativetype`, which reads every asset to do it.
 */
export function relativeDemand(history: DownloadHistory): DownloadRow[] {
  const published = { hdris: 0, textures: 0, models: 0 }
  let i = 0
  return uniqueDownloads(history).map((row) => {
    for (; toDay(Date.parse(history.start) + i * msPerDay) <= row.day; i++) {
      for (const type of downloadTypes) published[type] += history.published[type][i]
    }
    const demand = downloadTypes.map((type) => row[type] / published[type])
    const total = demand.reduce((a, b) => a + b)
    const [hdris, textures, models] = demand.map((d) => (d / total) * 100)
    return { day: row.day, hdris, textures, models }
  })
}

/**
 * Adds an `avg:<key>` for each key: the average of the 7 days around that day. At either end it is the first
 * or last 7 days instead, so that every average covers each weekday once.
 */
export function addWeeklyAverages<T>(rows: T[], keys: string[]): T[] {
  return rows.map((row, i) => {
    const from = Math.max(0, Math.min(i - 3, rows.length - 7))
    const week = rows.slice(from, from + 7)
    const averages = {}
    for (const key of keys) averages[`avg:${key}`] = week.reduce((sum, r) => sum + r[key], 0) / week.length
    return { ...row, ...averages }
  })
}
