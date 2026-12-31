import { useState, useMemo } from 'react'
import {
  ComposedChart,
  Line,
  Bar,
  Rectangle,
  Brush,
  ReferenceLine,
  Label,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

import { MdBarChart, MdShowChart } from 'react-icons/md'
import { TbChartLine } from 'react-icons/tb'

import MultiSwitch from 'components/UI/MultiSwitch/MultiSwitch'

import useBrushRange from './useBrushRange'

import styles from './Stats.module.scss'

interface PatronData {
  [month: string]: {
    [day: string]: number
  }
}

type Mode = 'auto' | 'zero' | 'change'

const gainColor = 'rgb(161, 208, 77)'
const lossColor = 'rgb(249, 104, 84)'

const formatDate = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

const DayBar = (props) => <Rectangle {...props} fill={props.value < 0 ? lossColor : gainColor} />

/** Draws one bar across all the days of a week. Every day has the week's total, so only the first one in view draws it. */
const WeekBar = (props) => {
  const { x, width, index, dayOfWeek, week } = props
  if (dayOfWeek !== 0 && index !== 0) return null
  const dayWidth = width / 0.9 // recharts cuts a bar that's too wide for its day down to 90% of it.
  const weekWidth = dayWidth * week.days
  return <DayBar {...props} x={x - dayWidth * dayOfWeek + weekWidth * 0.1} width={weekWidth * 0.8} />
}

const PatronCounts = ({ data }: { data: PatronData }) => {
  const [mode, setMode] = useState<Mode>('auto')

  const { graphData, ticks } = useMemo(() => {
    let rawData = []

    // Transform nested monthly data into flat timeline
    for (const [month, monthData] of Object.entries(data)) {
      for (const [day, patronCount] of Object.entries(monthData)) {
        // Create proper date object from month (YYYY-MM) and day using UTC
        const [year, monthNum] = month.split('-')
        const date = new Date(Date.UTC(parseInt(year), parseInt(monthNum) - 1, parseInt(day)))

        // Only add valid dates
        if (!isNaN(date.getTime())) {
          rawData.push({
            date: date.toISOString().split('T')[0], // YYYY-MM-DD format
            patrons: patronCount,
            timestamp: date.getTime(),
          })
        }
      }
    }

    // Sort by timestamp
    rawData.sort((a, b) => a.timestamp - b.timestamp)

    // Create complete date range with null values for missing dates
    let graphData = []
    let ticks = []
    if (rawData.length > 0) {
      const startDate = new Date(rawData[0].timestamp)
      const endDate = new Date(rawData[rawData.length - 1].timestamp)
      const dataMap = new Map(rawData.map((item) => [item.date, item.patrons]))

      for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0]
        if (dateStr.endsWith('-01')) {
          ticks.push(dateStr)
        }
        graphData.push({
          date: dateStr,
          patrons: dataMap.get(dateStr) || null,
        })
      }
    }

    // Work out the change per day, before the gaps are filled in. The count was only saved once a week until
    // May 2025, so the change across a gap is shared equally between its days.
    let lastKnown = 0
    for (let i = 1; i < graphData.length; i++) {
      if (graphData[i].patrons === null) continue
      const days = i - lastKnown
      const change = (graphData[i].patrons - graphData[lastKnown].patrons) / days
      for (let j = lastKnown + 1; j <= i; j++) {
        graphData[j].change = change
        graphData[j].changeIsAverage = days > 1
      }
      lastKnown = i
    }

    // Add up the change per week, counting back from the latest day so that the last week is always a full one.
    for (let end = graphData.length - 1; end >= 0; end -= 7) {
      const start = Math.max(0, end - 6)
      const days = graphData.slice(start, end + 1)
      const week = { start: days[0].date, end: days[days.length - 1].date, days: days.length }
      const weekChange = days.reduce((sum, d) => sum + (d.change || 0), 0)
      days.forEach((d, dayOfWeek) => Object.assign(d, { week, weekChange, dayOfWeek }))
    }

    // Replace null values with interpolated values
    for (let i = 0; i < graphData.length; i++) {
      if (graphData[i].patrons === null) {
        // Find previous and next non-null values
        let prevValue = null
        let nextValue = null
        let prevIndex = i - 1
        let nextIndex = i + 1

        while (prevIndex >= 0 && graphData[prevIndex].patrons === null) {
          prevIndex--
        }
        if (prevIndex >= 0) {
          prevValue = graphData[prevIndex].patrons
        }

        while (nextIndex < graphData.length && graphData[nextIndex].patrons === null) {
          nextIndex++
        }
        if (nextIndex < graphData.length) {
          nextValue = graphData[nextIndex].patrons
        }

        // Interpolate value
        if (prevValue !== null && nextValue !== null) {
          const totalDays = nextIndex - prevIndex
          const currentDay = i - prevIndex
          graphData[i].patrons = Math.round(prevValue + ((nextValue - prevValue) * currentDay) / totalDays)
        } else if (prevValue !== null) {
          graphData[i].patrons = prevValue
        } else if (nextValue !== null) {
          graphData[i].patrons = nextValue
        }
      }
    }

    return { graphData, ticks }
  }, [data])

  const { startIndex, endIndex, brushProps } = useBrushRange(graphData.length, 365)
  const weekly = mode === 'change' && endIndex - startIndex + 1 > 396 // 13 months

  const notes = {
    '2017-10-03': 'HDRI Haven Launch',
    '2018-06-19': 'Texture Haven Launch',
    '2020-03-31': 'Model Haven Launch',
    '2021-06-15': 'Poly Haven Launch',
    '2022-08-24': 'Blender Add-on Released',
    '2025-03-03': 'Ads Removed',
    '2025-06-10': 'Vaults Introduced',
  }

  const visibleNoteEntries = Object.entries(notes)
    .map(([date, label], i) => ({ date, label, num: i + 1 }))
    .filter(({ date }) => {
      const idx = graphData.findIndex((d) => d.date === date)
      return idx !== -1 && idx >= startIndex && idx <= endIndex
    })

  return (
    <div className={styles.graphSection}>
      <div className={styles.graphHeader}>
        <div className={styles.largeSpacer} />
        <p>
          <a href="https://www.patreon.com/polyhaven/join?cadence=12">Patreon</a> supporters{' '}
          {mode === 'change' ? `gained or lost per ${weekly ? 'week' : 'day'}` : 'over time'}:
        </p>
        <div className={styles.largeSpacer} />
        <MultiSwitch<Mode>
          options={[
            { value: 'auto', label: <MdShowChart />, name: 'Auto-scale Y-axis' },
            { value: 'zero', label: <TbChartLine />, name: 'Start Y-axis from zero' },
            { value: 'change', label: <MdBarChart />, name: 'Change over time' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      <div className={styles.bigGraph}>
        <ResponsiveContainer>
          <ComposedChart data={graphData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255, 0.2)" />
            <XAxis
              dataKey="date"
              ticks={ticks}
              allowDataOverflow={weekly} // Cuts off weeks that are only partly in view.
              tickFormatter={(value) => {
                const date = new Date(value + 'T00:00:00Z')
                return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
              }}
            />
            {mode === 'change' ? (
              <YAxis />
            ) : (
              <YAxis domain={[mode === 'zero' ? 0 : 'dataMin - 1', 'dataMax + 15']} allowDataOverflow />
            )}
            <Brush dataKey="date" height={30} stroke="#666666" fill="#2d2d2d" {...brushProps} />

            <Tooltip
              contentStyle={{
                backgroundColor: 'rgba(30,30,30,0.3)',
                padding: '0.5em',
              }}
              itemStyle={{
                padding: 0,
                margin: '-0.3em',
                fontSize: '0.8em',
              }}
              labelStyle={{
                textAlign: 'center',
                marginTop: '-0.5em',
              }}
              formatter={(value, name, item) => {
                if (name === 'patrons') return [value, 'Patrons']
                const change = weekly ? Math.round(Number(value)) : Math.round(Number(value) * 10) / 10
                return [
                  `${change > 0 ? '+' : ''}${change}`,
                  !weekly && item.payload.changeIsAverage ? 'Average change per day' : 'Change',
                ]
              }}
              labelFormatter={(label, payload) => {
                const week = weekly && payload[0]?.payload.week
                return week ? `${formatDate(week.start)} to ${formatDate(week.end)}` : formatDate(label)
              }}
            />

            {mode === 'change' ? (
              <Bar
                key={weekly ? 'week' : 'day'}
                dataKey={weekly ? 'weekChange' : 'change'}
                shape={weekly ? WeekBar : DayBar}
                barSize={weekly ? 1000 : undefined} // Fills the whole day, see WeekBar.
                fill="rgb(215, 215, 215)" // Only for the tooltip's text, the bars pick their own colour.
                animationDuration={500}
              />
            ) : (
              <Line
                type="monotone"
                dataKey="patrons"
                stroke="rgb(249, 104, 84)"
                strokeWidth={3}
                animationDuration={500}
                dot={false}
                connectNulls={true}
              />
            )}
            {mode === 'change' && <ReferenceLine y={0} stroke="#666666" />}
            {visibleNoteEntries.map(({ date, num }) => (
              <ReferenceLine
                key={date}
                x={date}
                stroke="rgba(255, 70, 70, 0.75)"
                label={<Label value={num} position="insideTopLeft" fill="rgba(255, 70, 70, 0.75)" />}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {visibleNoteEntries.length > 0 ? (
        <>
          <p style={{ marginBottom: 0 }}>Notes:</p>
          <ol className={styles.notesList}>
            {visibleNoteEntries.map(({ date, label, num }) => (
              <li key={date} style={{ counterReset: `count ${num - 1}` }}>
                <strong>{date}</strong>: <span>{label}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  )
}

export default PatronCounts
