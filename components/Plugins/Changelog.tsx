import { useState } from 'react'
import Markdown from 'markdown-to-jsx'

import Button from 'components/UI/Button/Button'
import styles from './Plugins.module.scss'

export interface ChangelogEntry {
  version: string
  name: string
  date: string
  body: string
  url: string
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const ExternalLink = ({ children, ...props }: any) => (
  <a {...props} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
)

const DemotedHeading = ({ children, ...props }: any) => <h4 {...props}>{children}</h4>

const markdownOptions = {
  overrides: {
    h1: { component: DemotedHeading },
    h2: { component: DemotedHeading },
    h3: { component: DemotedHeading },
    a: { component: ExternalLink },
  },
}

// Deterministic UTC formatting (matching dates like "June 19, 2025" on /vaults without
// Node vs. browser locale/timezone hydration mismatches).
const formatReleaseDate = (iso: string): string => {
  if (!iso) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (match) {
    const month = MONTHS[Number(match[2]) - 1]
    if (month) return `${month} ${Number(match[3])}, ${match[1]}`
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}

interface ChangelogProps {
  entries?: ChangelogEntry[]
  repoReleasesUrl?: string
  initialCount?: number
}

const Changelog = ({
  entries = [],
  repoReleasesUrl = 'https://github.com/Poly-Haven/polyhavenassets/releases',
  initialCount = 5,
}: ChangelogProps) => {
  const [expanded, setExpanded] = useState(false)

  if (!entries.length) return null

  const visible = expanded ? entries : entries.slice(0, initialCount)
  const hiddenCount = entries.length - initialCount

  return (
    <section id="changelog" className={styles.changelog} lang="en" dir="ltr">
      <h1>Change Log</h1>

      <div className={styles.releaseList}>
        {visible.map((entry) => (
          <article key={entry.version} id={`changelog-${entry.version}`} className={styles.release}>
            <div className={styles.releaseHeader}>
              <h3>
                <a href={entry.url} target="_blank" rel="noopener noreferrer">
                  {entry.name || entry.version}
                </a>
              </h3>
              {entry.date && (
                <time dateTime={entry.date} className={styles.releaseDate}>
                  {formatReleaseDate(entry.date)}
                </time>
              )}
            </div>
            <div className={styles.releaseBody}>
              <Markdown options={markdownOptions}>{entry.body}</Markdown>
            </div>
          </article>
        ))}
      </div>

      {hiddenCount > 0 && (
        <div className={styles.changelogToggle}>
          <Button
            text={expanded ? 'Show fewer versions' : `Show older versions (${hiddenCount} more)`}
            color="hollow"
            onClick={() => setExpanded((prev) => !prev)}
          />
        </div>
      )}
    </section>
  )
}

export default Changelog
