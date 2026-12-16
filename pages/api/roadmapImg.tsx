import { ImageResponse } from '@vercel/og'
import { NextRequest } from 'next/server'
import { apiFetch } from 'utils/apiFetch'

export const config = {
  runtime: 'edge',
}

// Define types for the roadmap data
type Milestone = {
  text: string
  target: number
  achieved?: string
  link: string
  key: string
  img?: string
}

type RoadmapData = {
  milestones: Milestone[]
  numPatrons: number
}

export default async function handler(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const mode = searchParams.get('m') || 'dark'

    // Image size
    const width = mode === 'light' ? 832 : 960
    const height = 280

    // Get roadmap data
    const url = `https://api.polyhaven.com/milestones`
    const data: RoadmapData = await apiFetch(url).then((response) =>
      response.ok ? response.json() : { milestones: [], numPatrons: 0 }
    )

    const numPatrons = data.numPatrons

    const milestones: Milestone[] = [
      {
        text: 'Dummy milestone to make math easier',
        target: 1,
        achieved: '2000-01-01',
        link: '#',
        img: undefined,
        key: 'dummy',
      },
      ...data.milestones,
    ]

    let highestAchievedGoalIndex = 0
    for (let i = 0; i < milestones.length; i++) {
      if (milestones[i]?.achieved) {
        highestAchievedGoalIndex = i
      }
    }
    const activeMilestoneIndex = highestAchievedGoalIndex + 1

    const maxTarget = milestones[milestones.length - 1]?.target || 1
    const step = 80
    const progressBarPosition =
      highestAchievedGoalIndex > 1
        ? Math.max(
            Math.min(
              numPatrons,
              milestones[highestAchievedGoalIndex + 1]?.target
                ? milestones[highestAchievedGoalIndex + 1].target - step
                : milestones[highestAchievedGoalIndex]?.target || 0
            ),
            milestones[highestAchievedGoalIndex]?.target || 0
          ) / maxTarget
        : 0
    const targetBarPosition = activeMilestoneIndex > 1 ? (milestones[activeMilestoneIndex]?.target || 0) / maxTarget : 0

    const numPatronsToGo = milestones[highestAchievedGoalIndex + 1].target - numPatrons

    // Labels alternate above/below the bar, each joined to its dot by a diagonal leader. Neighbours
    // on the same side can still collide when milestones are close together (especially in the
    // narrower light image), so working right to left, push a label further left of its dot -
    // flattening its leader - until it clears the next label along. Satori can't measure text for
    // us, so widths are estimated (Noto Sans at 16px measures ~8-8.9px/char; round up).
    const shownMilestones = milestones.slice(1).filter((m, i) => !m.achieved || highestAchievedGoalIndex === i + 1)
    const barWidth = width - 2 * 10 - 2 * 3 // root padding, bar border
    const leaderRise = 50 // dot centre to label centre, vertically
    const defaultLeaderRun = 43 // dot centre to label's right edge, horizontally
    const labelGap = 14
    const leaderRun: number[] = shownMilestones.map(() => defaultLeaderRun)
    for (const side of [0, 1]) {
      let next: { x: number; run: number; textWidth: number } | null = null
      for (let i = shownMilestones.length - 1; i >= 0; i--) {
        const m = shownMilestones[i]
        if (i % 2 !== side || m.text === '???') continue
        const x = (m.target / maxTarget) * barWidth
        if (next) {
          // This label's right edge (where its leader starts) must clear the next label's left edge
          const nextLeft = next.x - next.run - next.textWidth
          leaderRun[i] = Math.max(defaultLeaderRun, Math.ceil(x - nextLeft + labelGap))
        }
        next = { x, run: leaderRun[i], textWidth: m.text.length * 9 }
      }
    }

    const c = {
      background: '#333333',
      text: 'white',
      faded: 'rgb(130, 130, 130)',
      accent: 'rgb(190, 111, 255)',
      target: 'rgba(190, 111, 255, 0.2)',
    }
    if (mode === 'light') {
      c.background = 'white'
      c.text = '#333333'
      c.faded = 'rgb(150, 150, 150)'
    }

    return new ImageResponse(
      (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            fontSize: '16px',
            padding: '10px',
            width: '100%',
            height: '100%',
            backgroundColor: c.background,
            color: c.text,
          }}
        >
          <h1 style={{ marginTop: 0 }}>Poly Haven Roadmap</h1>
          <div id="barWrapper" style={{ width: '100%', display: 'flex', margin: `35px 0` }}>
            <div
              id="barOuter"
              style={{
                display: 'flex', // Required for some reason
                position: 'relative',
                width: '100%',
                height: `${32 + 4 + 4 + 3 + 3}px`,
                padding: '4px',
                border: `3px solid ${c.accent}`,
                borderRadius: '40px',
              }}
            >
              <div
                id="barTarget"
                style={{
                  width: `${targetBarPosition * 100}%`,
                  position: 'absolute',
                  top: '4px',
                  left: '4px',
                  height: '32px',
                  border: `2px solid ${c.accent}`,
                  boxSizing: 'border-box',
                  borderRadius: '40px',
                  backgroundColor: c.target,
                  opacity: 0.5,
                }}
              />
              <div
                id="barInner"
                style={{
                  width: `${progressBarPosition * 100}%`,
                  position: 'absolute',
                  top: '4px',
                  left: '4px',
                  height: '32px',
                  borderRadius: '40px',
                  backgroundColor: c.accent,
                }}
              />
              <div
                id="milestones"
                style={{ display: 'flex', position: 'absolute', top: '4px', left: '4px', width: '100%' }}
              >
                {shownMilestones.map((m, i) => {
                  const color = i === 1 || m.text === 'Free the Add-on' ? c.text : c.faded
                  const above = i % 2 === 1
                  const run = leaderRun[i]
                  const pad = 5 // room in the svg for the stroke
                  return (
                    // Zero-size anchor whose top-right corner is the dot's top-right corner; the dot
                    // centre is 9px left of and below it.
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        display: 'flex',
                        right: `${100 - (m.target / maxTarget) * 100}%`,
                        margin: `${32 / 2 - 9}px`,
                      }}
                    >
                      {m.text !== '???' && (
                        <svg
                          width={run + 2 * pad}
                          height={leaderRise + 2 * pad}
                          style={{
                            position: 'absolute',
                            right: 9 - pad,
                            top: above ? 9 + pad - (leaderRise + 2 * pad) : 9 - pad,
                          }}
                        >
                          {[
                            { stroke: c.background, strokeWidth: 8 },
                            { stroke: color, strokeWidth: 2 },
                          ].map((s, j) => (
                            <line
                              key={j}
                              x1={run + pad}
                              y1={above ? leaderRise + pad : pad}
                              x2={pad + 2}
                              y2={above ? pad + 9 : leaderRise + pad - 9}
                              strokeLinecap="round"
                              {...s}
                            />
                          ))}
                        </svg>
                      )}
                      {m.text !== '???' && (
                        <div
                          className="text"
                          style={{
                            position: 'absolute',
                            right: 9 + run,
                            top: 9 + (above ? -leaderRise : leaderRise) - 11,
                            color: color,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {m.text}
                        </div>
                      )}
                      <div
                        className="dot"
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 0,
                          width: '18px',
                          height: '18px',
                          backgroundColor: i === 1 || m.text === 'Free the Add-on' ? c.text : c.faded,
                          border: `4px solid ${c.background}`,
                          borderRadius: '50%',
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          <h2 style={{ marginBottom: 0 }}>{Math.max(0, numPatronsToGo)} patrons to next goal!</h2>
          <p style={{ margin: 0, opacity: 0.5 }}>
            {numPatrons} / {milestones[activeMilestoneIndex]?.target}
          </p>
        </div>
      ),
      {
        width: width,
        height: height,
        headers: {
          // CDN-Cache-Control and Vercel-CDN-Cache-Control are separate headers, not Cache-Control
          // directives - written inline with `=` they were just unknown tokens, silently ignored,
          // so only the max-age/s-maxage pair was ever doing anything. Same one hour everywhere,
          // now actually addressed to each layer: Vercel-CDN-* wins at Vercel's edge,
          // CDN-Cache-Control at Cloudflare's, Cache-Control in the browser.
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
          'CDN-Cache-Control': 'public, max-age=3600',
          'Vercel-CDN-Cache-Control': 'public, max-age=3600',
        },
      }
    )
  } catch (e: any) {
    console.log(`${e.message}`)
    return new Response(`Failed to generate the image`, {
      status: 500,
    })
  }
}
