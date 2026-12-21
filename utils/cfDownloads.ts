export interface CfDownloadsDay {
  cf: {
    hdris: number | null
    textures: number | null
    models: number | null
  }
  sources?: {
    web: number | null
    addon: number | null
    selfref: number | null
    other: number | null
  }
  dltrack?: {
    hdris: number | null
    textures: number | null
    models: number | null
  }
}

export type CfDownloads = Record<string, CfDownloadsDay>

/**
 * Total Cloudflare-tracked asset downloads across the most recent `days` complete UTC days
 * returned by `/stats/cfdownloads`.
 *
 * Uses `cf.{hdris,textures,models}` rather than `sources`: those per-type counts are partitioned
 * from the cron's cross-class deduplicated headline, whereas `sources` deduplicates within each
 * class only (~0.3% overlap). Taking the latest `days` populated entries avoids silently dropping
 * a day before the nightly cron finishes or while a missed day is catching up. Returns `null` if
 * fewer than `days` complete days are available so callers never display a bogus partial or 0M total.
 */
export function sumRecentCfDownloads(cfdownloads: CfDownloads | null | undefined, days = 30): number | null {
  if (!cfdownloads || typeof cfdownloads !== 'object') return null

  const totalsByDay = Object.entries(cfdownloads)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, entry]) => {
      const cf = entry?.cf
      if (!cf) return null
      const { hdris, textures, models } = cf
      if (typeof hdris !== 'number' || typeof textures !== 'number' || typeof models !== 'number') return null
      const total = hdris + textures + models
      return Number.isFinite(total) ? total : null
    })
    .filter((n): n is number => n !== null)

  if (totalsByDay.length < days) return null

  return totalsByDay.slice(-days).reduce((sum, n) => sum + n, 0)
}
