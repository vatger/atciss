import {
  WX_RADAR_MAX_OFFSET,
  WX_RADAR_MIN_OFFSET,
  WX_RADAR_STEPS_PER_HOUR,
  availabilityRuns,
  fractionToOffset,
  offsetToFraction,
  wxRadarRelativeLabel,
} from "app/wxRadarTime"
import { KeyboardEvent, PointerEvent, ReactNode, useRef } from "react"
import { Box, ThemeUIStyleObject } from "theme-ui"

const TICKS: { offset: number; label: string }[] = [
  { offset: -6 * WX_RADAR_STEPS_PER_HOUR, label: "-6h" },
  { offset: -4 * WX_RADAR_STEPS_PER_HOUR, label: "-4h" },
  { offset: -2 * WX_RADAR_STEPS_PER_HOUR, label: "-2h" },
  { offset: 0, label: "now" },
  { offset: WX_RADAR_STEPS_PER_HOUR, label: "+1h" },
  { offset: 2 * WX_RADAR_STEPS_PER_HOUR, label: "+2h" },
]

const percent = (offset: number) => `${offsetToFraction(offset) * 100}%`

/** New offset for a key press, or null if the key is not a slider key. */
const keyToOffset = (key: string, current: number): number | null => {
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return current - 1
    case "ArrowRight":
    case "ArrowUp":
      return current + 1
    case "PageDown":
      return current - WX_RADAR_STEPS_PER_HOUR
    case "PageUp":
      return current + WX_RADAR_STEPS_PER_HOUR
    case "Home":
      return WX_RADAR_MIN_OFFSET
    case "End":
      return WX_RADAR_MAX_OFFSET
    default:
      return null
  }
}

const focusRing: ThemeUIStyleObject = {
  "&:focus-visible": { outline: "2px solid", outlineColor: "primary" },
}

const Thumb = ({
  label,
  value,
  valueText,
  onChange,
  onDrag,
  sx,
  children,
}: {
  label: string
  value: number
  valueText: string
  onChange: (offset: number) => void
  /** Present for thumbs that follow the pointer themselves (the loop handles). */
  onDrag?: (e: PointerEvent<HTMLDivElement>) => void
  sx: ThemeUIStyleObject
  children?: ReactNode
}) => (
  <Box
    role="slider"
    tabIndex={0}
    aria-label={label}
    aria-orientation="horizontal"
    aria-valuemin={WX_RADAR_MIN_OFFSET}
    aria-valuemax={WX_RADAR_MAX_OFFSET}
    aria-valuenow={value}
    aria-valuetext={valueText}
    onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
      const next = keyToOffset(e.key, value)
      if (next === null) return
      e.preventDefault()
      onChange(next)
    }}
    onPointerDown={
      onDrag &&
      ((e: PointerEvent<HTMLDivElement>) => {
        // Do not let the bar treat this as a scrub.
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus()
        onDrag(e)
      })
    }
    onPointerMove={
      onDrag &&
      ((e: PointerEvent<HTMLDivElement>) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onDrag(e)
      })
    }
    sx={{ position: "absolute", ...focusRing, ...sx }}
  >
    {children}
  </Box>
)

export interface WxRadarTimeBarProps {
  /** Offsets of the frames the server has. */
  available: readonly number[]
  rangeStart: number
  rangeEnd: number
  /** The frame on screen. */
  playhead: number
  /** UTC clock text for an offset, e.g. `14:35z`; null if "now" is unknown. */
  clock: (offset: number) => string | null
  /** Age of the newest observation, e.g. `4 min ago`; shown in the "now" tooltip. */
  nowAge?: string | null
  onRangeChange: (which: "start" | "end", offset: number) => void
  onScrub: (offset: number) => void
}

export const WxRadarTimeBar = ({
  available,
  rangeStart,
  rangeEnd,
  playhead,
  clock,
  nowAge,
  onRangeChange,
  onScrub,
}: WxRadarTimeBarProps) => {
  const barRef = useRef<HTMLDivElement>(null)

  const offsetAt = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    return fractionToOffset((clientX - rect.left) / rect.width)
  }

  const valueText = (offset: number) => {
    const time = clock(offset)
    const relative = wxRadarRelativeLabel(offset)
    return time ? `${time}, ${relative}` : relative
  }

  const scrub = (e: PointerEvent<HTMLDivElement>) =>
    onScrub(offsetAt(e.clientX))
  const nowClock = clock(0)
  const startClock = clock(rangeStart)
  const endClock = clock(rangeEnd)

  return (
    <Box sx={{ width: "100%" }}>
      <Box
        ref={barRef}
        role="group"
        aria-label="Wx radar time"
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e)
        }}
        onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
        }}
        sx={{
          position: "relative",
          height: 28,
          touchAction: "none",
          cursor: "pointer",
          userSelect: "none",
          backgroundColor: "inputBackground",
          border: "1px solid",
          borderColor: "darkshadow",
        }}
      >
        {/* observed (left of now) and forecast (right of now) zones */}
        <Box
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: percent(0),
            backgroundColor: "primary",
            opacity: 0.35,
          }}
        />
        <Box
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: percent(0),
            right: 0,
            backgroundColor: "orange",
            opacity: 0.45,
          }}
        />
        {/* frames the server has; gaps are frames still being fetched */}
        {availabilityRuns(available).map(([first, last]) => (
          <Box
            key={first}
            data-testid="availability-run"
            sx={{
              position: "absolute",
              bottom: 0,
              height: 4,
              left: percent(first),
              width: `${(offsetToFraction(last) - offsetToFraction(first)) * 100}%`,
              minWidth: 2,
              backgroundColor: "green",
            }}
          />
        ))}
        {/* outside the loop range */}
        <Box
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: percent(rangeStart),
            backgroundColor: "background",
            opacity: 0.65,
          }}
        />
        <Box
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: percent(rangeEnd),
            right: 0,
            backgroundColor: "background",
            opacity: 0.65,
          }}
        />
        {/* "now" */}
        <Box
          sx={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: percent(0),
            width: 2,
            ml: "-1px",
            backgroundColor: "text",
          }}
        />
        <Thumb
          label="Loop start"
          value={rangeStart}
          valueText={valueText(rangeStart)}
          onChange={(offset) => onRangeChange("start", offset)}
          onDrag={(e) => onRangeChange("start", offsetAt(e.clientX))}
          sx={{
            top: "-3px",
            bottom: "-3px",
            left: percent(rangeStart),
            width: 18,
            ml: "-9px",
            cursor: "ew-resize",
            zIndex: 2,
          }}
        >
          <Box
            sx={{
              mx: "auto",
              width: 6,
              height: "100%",
              backgroundColor: "text",
              border: "1px solid",
              borderColor: "background",
            }}
          />
        </Thumb>
        <Thumb
          label="Loop end"
          value={rangeEnd}
          valueText={valueText(rangeEnd)}
          onChange={(offset) => onRangeChange("end", offset)}
          onDrag={(e) => onRangeChange("end", offsetAt(e.clientX))}
          sx={{
            top: "-3px",
            bottom: "-3px",
            left: percent(rangeEnd),
            width: 18,
            ml: "-9px",
            cursor: "ew-resize",
            zIndex: 2,
          }}
        >
          <Box
            sx={{
              mx: "auto",
              width: 6,
              height: "100%",
              backgroundColor: "text",
              border: "1px solid",
              borderColor: "background",
            }}
          />
        </Thumb>
        {/* the frame on screen; the bar itself handles dragging it */}
        <Thumb
          label="Wx radar time"
          value={playhead}
          valueText={valueText(playhead)}
          onChange={onScrub}
          sx={{
            top: "-6px",
            bottom: 0,
            left: percent(playhead),
            width: 12,
            ml: "-6px",
            pointerEvents: "none",
            zIndex: 3,
          }}
        >
          <Box
            sx={{
              mx: "auto",
              width: 0,
              height: 0,
              borderLeft: "6px solid transparent",
              borderRight: "6px solid transparent",
              borderTop: "7px solid",
              borderTopColor: "red",
            }}
          />
          <Box
            sx={{ mx: "auto", width: 2, height: 27, backgroundColor: "red" }}
          />
        </Thumb>
      </Box>
      <Box sx={{ position: "relative", height: 16, fontSize: 0 }}>
        {TICKS.map(({ offset, label }) => (
          <Box
            key={label}
            title={
              offset === 0 && nowClock
                ? `latest observation ${nowClock}${nowAge ? `, ${nowAge}` : ""}`
                : undefined
            }
            sx={{
              position: "absolute",
              left: percent(offset),
              transform:
                offset === WX_RADAR_MIN_OFFSET
                  ? "none"
                  : offset === WX_RADAR_MAX_OFFSET
                    ? "translateX(-100%)"
                    : "translateX(-50%)",
              whiteSpace: "nowrap",
              fontWeight: offset === 0 ? "bold" : "normal",
            }}
          >
            {label}
          </Box>
        ))}
      </Box>
      {startClock && endClock && (
        <Box sx={{ fontSize: 0, textAlign: "center" }}>
          loop {startClock} - {endClock}
        </Box>
      )}
    </Box>
  )
}
