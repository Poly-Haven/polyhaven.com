import { useMemo, useState } from 'react'
import {
  AreaChart,
  Area,
  ReferenceLine,
  Brush,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Label,
  ResponsiveContainer,
} from 'recharts'

import { MdStackedLineChart, MdShowChart } from 'react-icons/md'

import Switch from 'components/UI/Switch/Switch'
import { addWeeklyAverages, DownloadHistory, uniqueDownloads } from 'utils/downloadHistory'

import useBrushRange from './useBrushRange'

import styles from './Stats.module.scss'

const UniqueDownloads = ({ data }: { data: DownloadHistory }) => {
  const [stack, setStack] = useState(true)

  const colors = {
    hdris: 'rgb(65, 187, 217)',
    textures: 'rgb(243, 130, 55)',
    models: 'rgb(161, 208, 77)',
  }

  const areas = Object.keys(colors)
  // Memoized because recharts resets the brush whenever it is given a new array.
  const graphData = useMemo(() => {
    const days = uniqueDownloads(data).map((d) => ({ ...d, total: d.hdris + d.textures + d.models }))
    return addWeeklyAverages(days, ['hdris', 'textures', 'models', 'total'])
  }, [data])
  const { startIndex, endIndex, smooth, brushProps } = useBrushRange(graphData.length, 91)

  const all_notes = {
    '2021-10-28': `API downtime causing inconsistent download tracking for the next week.`,
    '2022-05-08': `API downtime causing incomplete download tracking.`,
  }
  // Remove notes not in displayed date range
  const notes = {}
  for (const [d, n] of Object.entries(all_notes)) {
    if (d >= graphData[startIndex].day && d <= graphData[endIndex].day) {
      notes[d] = n
    }
  }

  return (
    <div className={styles.graphSection}>
      <div className={styles.graphHeader}>
        <p>Unique downloads per day{smooth && ' (7-day average)'}:</p>
        <Switch
          on={stack}
          onClick={(_) => {
            setStack(!stack)
          }}
          labelOff={<MdShowChart />}
          labelOn={<MdStackedLineChart />}
        />
      </div>
      <div className={styles.bigGraph}>
        <ResponsiveContainer>
          <AreaChart data={graphData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255, 0.2)" />
            <XAxis dataKey="day" />
            <YAxis />
            <Brush dataKey="day" height={30} stroke="#666666" fill="#2d2d2d" {...brushProps} />

            <Tooltip
              label="day"
              formatter={(value) => Math.round(Number(value))}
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
              itemSorter={(item) => areas.slice().reverse().indexOf(item.name.toString())} // Reversed areas without mutating.
            />

            <Area
              type="monotone"
              dataKey="avg:total"
              name="7d average total"
              stroke="rgb(190, 111, 255)"
              strokeWidth={1.5}
              fill="transparent"
              animationDuration={500}
            />
            {areas.map((a, i) => (
              <Area
                key={a}
                type="monotone"
                dataKey={smooth ? `avg:${a}` : a}
                name={a}
                stackId={stack ? '1' : i}
                stroke={colors[a]}
                fill={colors[a]}
                fillOpacity={stack ? 0.75 : 0}
                animationDuration={500}
                strokeWidth={stack ? 0.5 : 3}
              />
            ))}

            {Object.keys(notes).map((d, i) => (
              <ReferenceLine
                key={i}
                x={d}
                stroke="rgba(255, 70, 70, 0.75)"
                label={<Label value={i + 1} position="insideTopLeft" fill="rgba(255, 70, 70, 0.75)" />}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {Object.keys(notes).length > 0 ? (
        <>
          <p style={{ marginBottom: 0 }}>Notes:</p>
          <ol className={styles.notesList}>
            {Object.keys(notes).map((d, i) => (
              <li key={i}>
                <strong>{d}</strong>: <span>{notes[d]}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  )
}

export default UniqueDownloads
