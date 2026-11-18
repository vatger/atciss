import { DateTime } from "luxon"
import type { WxRadarFrame } from "types/wx"

export const WX_RADAR_STEP_MIN = 5
export const WX_RADAR_HISTORY_H = 6
export const WX_RADAR_FORECAST_H = 2

export const WX_RADAR_STEPS_PER_HOUR = 60 / WX_RADAR_STEP_MIN

/** Slider range in steps relative to the "now" frame. */
export const WX_RADAR_MIN_OFFSET = -WX_RADAR_HISTORY_H * WX_RADAR_STEPS_PER_HOUR
export const WX_RADAR_MAX_OFFSET = WX_RADAR_FORECAST_H * WX_RADAR_STEPS_PER_HOUR

/** Loop range used until the user moves the handles: 2 h back to the end of the forecast. */
export const WX_RADAR_DEFAULT_RANGE = {
  start: -2 * WX_RADAR_STEPS_PER_HOUR,
  end: WX_RADAR_MAX_OFFSET,
}

const MAX_FRAMES = 60

export interface WxRadarRange {
  start: number
  end: number
}

/** Limits to the bar; anything that is not a finite number becomes "now". */
export const clampWxRadarOffset = (offset: number): number =>
  Number.isFinite(offset)
    ? Math.min(
        WX_RADAR_MAX_OFFSET,
        Math.max(WX_RADAR_MIN_OFFSET, Math.round(offset)),
      )
    : 0

/**
 * Offsets (in steps relative to "now") played back in a loop: the frames the
 * server has between `start` and `end`. Long ranges are thinned to keep the
 * number of images bounded, always keeping 0 ("now") and both ends.
 */
export const wxRadarFrameOffsets = (
  start: number,
  end: number,
  available: readonly number[],
): number[] => {
  const inRange = available
    .filter((o) => o >= start && o <= end)
    .sort((a, b) => a - b)
  if (inRange.length <= MAX_FRAMES) return inRange

  const stride = Math.ceil(inRange.length / MAX_FRAMES)
  return inRange.filter(
    (o, i) => o % stride === 0 || i === 0 || i === inRange.length - 1,
  )
}

/** Position of an offset on the bar, from 0 (oldest) to 1 (end of forecast). */
export const offsetToFraction = (offset: number): number =>
  (offset - WX_RADAR_MIN_OFFSET) / (WX_RADAR_MAX_OFFSET - WX_RADAR_MIN_OFFSET)

export const fractionToOffset = (fraction: number): number =>
  clampWxRadarOffset(
    WX_RADAR_MIN_OFFSET +
      fraction * (WX_RADAR_MAX_OFFSET - WX_RADAR_MIN_OFFSET),
  )

/** Moves one loop handle without letting the handles cross or leave the bar. */
export const moveHandle = (
  range: WxRadarRange,
  which: keyof WxRadarRange,
  offset: number,
): WxRadarRange => {
  const target = clampWxRadarOffset(offset)
  return which === "start"
    ? { start: Math.min(target, range.end - 1), end: range.end }
    : { start: range.start, end: Math.max(target, range.start + 1) }
}

/** Contiguous runs of available frames as [first, last] offset pairs. */
export const availabilityRuns = (
  offsets: readonly number[],
): [number, number][] => {
  const sorted = [...new Set(offsets)].sort((a, b) => a - b)
  const runs: [number, number][] = []
  for (const offset of sorted) {
    const last = runs.at(-1)
    if (last && offset === last[1] + 1) last[1] = offset
    else runs.push([offset, offset])
  }
  return runs
}

/** `now`, `-1:15` or `+0:30`. */
export const wxRadarRelativeLabel = (offset: number): string => {
  if (offset === 0) return "now"
  const minutes = Math.abs(offset) * WX_RADAR_STEP_MIN
  const hm = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`
  return offset < 0 ? `-${hm}` : `+${hm}`
}

/** UTC clock text (`14:35z`) of the frame `offset` steps from the "now" frame. */
export const wxRadarClock = (
  latest: string | null | undefined,
  offset: number,
): string | null => {
  if (!latest) return null
  const time = DateTime.fromISO(latest, { zone: "utc" })
  if (!time.isValid) return null
  return `${time.plus({ minutes: offset * WX_RADAR_STEP_MIN }).toFormat("HH:mm")}z`
}

/** How old the newest observation is, e.g. `4 min ago` or `1 h 15 min ago`. */
export const wxRadarAge = (
  latest: string | null | undefined,
  nowMs: number,
): string | null => {
  if (!latest) return null
  const time = DateTime.fromISO(latest, { zone: "utc" })
  if (!time.isValid) return null
  const minutes = Math.floor((nowMs - time.toMillis()) / 60000)
  if (minutes < 1) return "<1 min ago"
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`
}

/** How long a loop shows a frame, and how long it holds on "now" and at the end. */
export const WX_RADAR_FRAME_MS = 500
export const WX_RADAR_HOLD_NOW_MS = 3000
export const WX_RADAR_HOLD_END_MS = 1500

export interface WxRadarLoopStep {
  /** How long the current frame stays on screen. */
  delay: number
  /** The frame to show after that. */
  next: WxRadarFrame
  /** Whether `next` starts a new cycle (the current frame is the last one). */
  wraps: boolean
}

/**
 * What a playing loop does next. Holds on "now" (even when it is the last
 * frame) and at the end of the loop, and wraps to the first frame after the
 * last. `null` if `current` is not one of `frames`.
 */
export const wxRadarLoopStep = (
  frames: readonly WxRadarFrame[],
  current: WxRadarFrame,
): WxRadarLoopStep | null => {
  const index = frames.indexOf(current)
  if (index === -1) return null
  const wraps = index === frames.length - 1
  return {
    delay:
      current.offset === 0
        ? WX_RADAR_HOLD_NOW_MS
        : wraps
          ? WX_RADAR_HOLD_END_MS
          : WX_RADAR_FRAME_MS,
    next: wraps ? frames[0] : frames[index + 1],
    wraps,
  }
}

/**
 * What the playing loop should do next, as plain data (so it can be compared
 * and stored): either bring the store's frame offset in line with the frame
 * on screen, or show the current frame for `delay` and then move on.
 */
export type WxRadarLoopAction =
  | { kind: "sync"; offset: number }
  | { kind: "step"; delay: number; nextOffset: number; wraps: boolean }

/** Whether two decisions are the same, so an unchanged one keeps its timer. */
export const sameWxRadarLoopAction = (
  a: WxRadarLoopAction | null,
  b: WxRadarLoopAction | null,
): boolean => {
  if (a === null || b === null) return a === b
  if (a.kind === "sync") return b.kind === "sync" && a.offset === b.offset
  return (
    b.kind === "step" &&
    a.delay === b.delay &&
    a.nextOffset === b.nextOffset &&
    a.wraps === b.wraps
  )
}
