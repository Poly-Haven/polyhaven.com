import { useEffect, useRef, useState } from 'react'

/**
 * Tracks which part of a chart its <Brush> has selected, starting with the last `defaultDays` rows. Spread
 * `brushProps` onto the Brush. The range only updates once the brush is let go, so that whatever depends on
 * it doesn't change in the middle of a drag.
 */
const useBrushRange = (length: number, defaultDays: number) => {
  const initial = { startIndex: Math.max(0, length - defaultDays), endIndex: Math.max(0, length - 1) }
  const latest = useRef(initial)
  const [range, setRange] = useState(initial)

  useEffect(() => {
    // Deferred, because recharts can report the last movement of a drag just after the pointer is released.
    const handlePointerUp = () => setTimeout(() => setRange(latest.current))
    window.addEventListener('mouseup', handlePointerUp)
    window.addEventListener('touchend', handlePointerUp)
    window.addEventListener('touchcancel', handlePointerUp)
    return () => {
      window.removeEventListener('mouseup', handlePointerUp)
      window.removeEventListener('touchend', handlePointerUp)
      window.removeEventListener('touchcancel', handlePointerUp)
    }
  }, [])

  return {
    ...range,
    // Daily values turn into a solid block of weekday spikes when there are this many of them.
    smooth: range.endIndex - range.startIndex + 1 > 183,
    brushProps: {
      // The current range rather than the initial one, because recharts goes back to these when it is resized.
      ...range,
      onChange: ({ startIndex, endIndex }) => {
        latest.current = { startIndex, endIndex }
      },
    },
  }
}

export default useBrushRange
