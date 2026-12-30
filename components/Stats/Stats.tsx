import ErrorBoundary from 'utils/ErrorBoundary'

import UniqueDownloads from './UniqueDownloads'
import CategoryPopularity from './CategoryPopularity'
import AttributePopularity from './AttributePopularity'
import SoftwarePopularity from './SoftwarePopularity'
import SoftwarePairs from './SoftwarePairs'
import RelativeType from './RelativeType'
import AssetsPerMonth from './AssetsPerMonth'
import ResolutionComparison from './ResolutionComparison'
import TrafficGraph from './TrafficGraph'
import PatronCounts from './PatronCounts'
import SearchPop from './SearchPop'
import StatBlock from './StatBlock/StatBlock'

import styles from './Stats.module.scss'

/* Ideas:
  Downloads per month over all time (wait until like 2022)
  Patrons over time
  Downloads per $ donated
  Patreon earnings per assets available
*/

const Stats = ({ datasets }) => {
  // Read before the JSX rather than inline, so a failed fetch renders empty charts instead of
  // throwing here - outside any ErrorBoundary - and taking the whole page down.
  const taxonomy = datasets.taxonomy || { categories: {}, attributes: {}, totals: {} }
  const software = datasets.software || { meta: {}, categories: {}, software: {}, timeline: [], pairs: {} }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Stats</h1>
      </div>

      <div className={styles.row}>
        <ErrorBoundary>
          <div className={styles.half}>
            <UniqueDownloads data={datasets.downloadHistory} />
          </div>
        </ErrorBoundary>
        <div className={styles.half}>
          <div className={styles.row}>
            <div className={styles.half}>
              <div className={styles.graphHeader}>
                <p>Downloads by format chosen:</p>
              </div>
              <ErrorBoundary>
                {Object.keys(datasets.formats).map((k, i) => (
                  <ResolutionComparison key={i} data={datasets.formats[k]} type={k} />
                ))}
              </ErrorBoundary>
              <p style={{ marginBottom: 0 }}>Notes:</p>
              <ul className={styles.unNumberedNotesList}>
                <li>EXR is the default format for HDRIs.</li>
                <li>Blend is the default format for textures and models.</li>
                <li>EXR/JPG/PNG are individual texture maps, not entire assets.</li>
                <li>ZIP may include a variety of contents.</li>
              </ul>
            </div>
            <div className={styles.half}>
              <div className={styles.graphHeader}>
                <p>Downloads by resolution chosen:</p>
              </div>
              <ErrorBoundary>
                {Object.keys(datasets.resolutions).map((k, i) => (
                  <ResolutionComparison key={i} data={datasets.resolutions[k]} type={k} />
                ))}
              </ErrorBoundary>
              <p style={{ marginBottom: 0 }}>Notes:</p>
              <ul className={styles.unNumberedNotesList}>
                <li>4k is the default resolution for all assets.</li>
                <li>For most textures, 8k is the highest resolution.</li>
                <li>For many models, 4k is the highest resolution.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.spacer} />

      <div className={styles.row}>
        {[
          ['hdris', 'HDRI'],
          ['textures', 'Texture'],
          ['models', 'Model'],
        ].map(([type, name]) => (
          // One boundary per chart: these drill through the taxonomy on click, and a bad path in
          // one type's data should not take the whole row down with it.
          <ErrorBoundary key={type}>
            <div className={styles.half}>
              <CategoryPopularity data={taxonomy.categories} type={type} name={name} />
            </div>
          </ErrorBoundary>
        ))}
        <ErrorBoundary>
          <div className={styles.half}>
            <RelativeType data={datasets.downloadHistory} />
          </div>
        </ErrorBoundary>
        <ErrorBoundary>
          <div className={styles.half}>
            <AssetsPerMonth data={datasets.monthlyAssets} />
          </div>
        </ErrorBoundary>
      </div>

      <div className={styles.spacer} />

      <div className={styles.row}>
        <ErrorBoundary>
          {datasets.searches && (
            <div className={styles.searchGroup}>
              <div className={styles.row}>
                <div className={styles.half}>
                  <SearchPop data={datasets.searches} type="hdris" name="HDRI" />
                </div>
                <div className={styles.half}>
                  <SearchPop data={datasets.searches} type="textures" name="Texture" />
                </div>
                <div className={styles.half}>
                  <SearchPop data={datasets.searches} type="models" name="Model" />
                </div>
              </div>
              <p className={styles.graphCaption}>
                Match quality among first ten results. Further right: we answer that search better. Line spans to single
                best, i.e. a long line = one good asset with little else.
              </p>
              <div style={{ fontStyle: 'italic', textAlign: 'right', width: '100%', opacity: '0.4' }}>
                {/* Deliberately not "in the last N hours": these come from a nightly rollup, so the
                    window ends whenever that last ran rather than now. meta still carries the exact
                    span if it is ever wanted here. */}
                {/* Pinned to en-US like the rest of this page's English text: a bare toLocaleString()
                    follows the server's locale in the static HTML and the visitor's in the browser,
                    and the two disagree ("435 927" vs "435,927"), which fails hydration. */}
                Based on {datasets.searches.meta.total.toLocaleString('en-US')} recent searches.
              </div>
            </div>
          )}
        </ErrorBoundary>
        <ErrorBoundary>
          <div className={`${styles.half} ${styles.wide}`}>
            <AttributePopularity data={taxonomy.attributes} totals={taxonomy.totals} />
          </div>
        </ErrorBoundary>
      </div>

      <div className={styles.spacer} />

      {/* The only view we have of what our audience actually works in, so the two charts sit
          together - the trend is the headline and the pairing is the detail behind it. */}
      <div className={styles.row}>
        <ErrorBoundary>
          <div className={styles.half}>
            <SoftwarePopularity data={software} />
          </div>
        </ErrorBoundary>
        <ErrorBoundary>
          <div className={styles.half}>
            <SoftwarePairs data={software} />
          </div>
        </ErrorBoundary>
      </div>

      <div className={styles.spacer} />

      <ErrorBoundary>
        <div className={styles.row}>
          <div className={styles.half}>
            <TrafficGraph data={datasets.cfdaily} assetDates={datasets.assetDates} downloads={datasets.cfdownloads} />
          </div>
        </div>
      </ErrorBoundary>

      <div className={styles.spacer} />

      <ErrorBoundary>
        <div className={styles.row} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <p>Monthly Traffic:</p>
          {datasets.monthlyDownloads != null && (
            <StatBlock head={`${(datasets.monthlyDownloads / 1000000).toFixed(1)}M`} text="Downloads" />
          )}
          <StatBlock head={`${Math.round(datasets.traffic.terabytes)}TB`} text="Bandwidth" />
          <StatBlock head={`${(datasets.traffic.users / 1000000).toFixed(1)}M`} text="Users" />
        </div>
      </ErrorBoundary>

      <div className={styles.spacer} />

      <ErrorBoundary>
        <div className={styles.row}>
          <div className={styles.half}>
            <PatronCounts data={datasets.patronCounts} />
          </div>
        </div>
      </ErrorBoundary>
    </div>
  )
}

export default Stats
