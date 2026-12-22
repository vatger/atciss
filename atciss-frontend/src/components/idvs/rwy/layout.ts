import { Runway } from "types/dfs"

/**
 * Runway views are described on a unit grid. The grid is stretched to fill
 * the runway panel (positions and lengths become percentages), while one grid
 * unit of text/thickness is `min(panel width / w, panel height / h)`. A layout
 * that does not collide on its grid therefore never collides on screen.
 *
 * Footprint of a full-size strip, in grid units:
 *  - horizontal: RVR 3.5 above the bar, bar 3.5 thick, RCC + ANBLF 7.5 below,
 *    row labels 4 to the left of the bar
 *  - vertical: RVR 5 left of the bar, bar 3.5 thick, RCC 5 right of it,
 *    column labels 1.5 above, ANBLF 4 below
 */
export interface StripLayout {
  /** Both designators ("08L/26R"), in any order. */
  runway: string
  orientation: "h" | "v"
  /** Top-left corner of the bar. */
  x: number
  y: number
  /** Length of the bar along its orientation. */
  length: number
  /** Swap the ends if the north-up placement derived from the designators is wrong. */
  flip?: boolean
  /** Show only this direction (one-way runways such as EDDF 18). */
  only?: string
  /** Draw at reduced size. */
  small?: boolean
  /** RVR point names in screen order (left to right / top to bottom), false for none. */
  rvr?: string[] | false
  /** Set to false to omit RCC and ANBLF. */
  info?: false
  /** Set to false to omit only the ANBLF block. */
  anblf?: false
}

/** Position and size of a box, in grid units. */
export interface BoxLayout {
  x: number
  y: number
  w: number
  h: number
}

export interface AerodromeLayout {
  grid: { w: number; h: number }
  strips: StripLayout[]
  /** Text box with visibility, weather, clouds and temperature/dewpoint. */
  metar?: BoxLayout
}

const num = (designator: string) => parseInt(designator, 10)

// North up: the threshold of a direction lies opposite to where it points.
const atStart = (designator: string, orientation: "h" | "v") =>
  orientation === "h"
    ? num(designator) <= 18
    : num(designator) >= 10 && num(designator) <= 27

/** Designators at the left/top (start) and right/bottom (end) of the bar. */
export const stripEnds = (
  strip: StripLayout,
): { start?: string; end?: string } => {
  const designators = strip.runway.split("/")
  let start = designators.find((d) => atStart(d, strip.orientation))
  let end = designators.find((d) => d !== start)
  if (strip.flip) [start, end] = [end, start]
  if (strip.only) {
    if (start !== strip.only) start = undefined
    if (end !== strip.only) end = undefined
  }
  return { start, end }
}

/** RVR point names defaults for strips without their own `rvr`. */
const RVR_DEFAULTS: { icao: RegExp; runway?: string; points: string[] }[] = [
  { icao: /^EDDW$/, runway: "23", points: [] },
  { icao: /^EDDR$/, points: ["C", "A"] },
  { icao: /^EDJA$/, points: ["06", "MID", "24"] },
  { icao: /^EDSB$/, points: ["A", "B", "C"] },
  { icao: /^EDNY$/, points: ["C", "B", "A"] },
  { icao: /^EDMO$/, points: ["B", "A"] },
  { icao: /^EDMA$/, points: ["07", "25"] },
  { icao: /^EDLW$/, points: ["06", "MID", "24"] },
  { icao: /^EDLP$/, points: ["05", "MID", "23"] },
  { icao: /^EDLN$/, points: ["13", "31"] },
  { icao: /^EDHL$/, points: ["07", "25"] },
  { icao: /^EDVK$/, points: ["09", "MID", "27"] },
  { icao: /^EDD.$/, points: ["C", "B", "A"] },
  { icao: /^ED..$/, points: [] },
]

/** RVR point names in screen order. First and last are the touchdown zones. */
export const rvrPoints = (strip: StripLayout, icao: string): string[] => {
  if (strip.rvr === false) return []
  if (strip.rvr) return strip.rvr

  const designators = strip.runway.split("/")
  const fallback = RVR_DEFAULTS.find(
    (rule) =>
      rule.icao.test(icao) &&
      (!rule.runway || designators.includes(rule.runway)),
  )?.points
  if (fallback) {
    const [low] = designators.sort((a, b) => num(a) - num(b))
    const lowAtStart = atStart(low, strip.orientation) !== !!strip.flip
    return lowAtStart ? fallback : fallback.toReversed()
  }

  const { start, end } = stripEnds(strip)
  return [start ?? "END", "MID", end ?? "END"]
}

export const rvrKey = (icao: string, runway: string, point: string) =>
  `${icao}:${runway}:${point}`

const SIDE_ORDER = ["L", "C", "", "R"]
const DEFAULT_W = 80
const DEFAULT_BLOCK = 15
const DEFAULT_X = 5
const DEFAULT_LENGTH = DEFAULT_W - 7
// METAR box of the default view: below the RCC row of the bottom runway,
// its right side aligned with the right end of the bar.
const DEFAULT_METAR = { w: 28, h: 8, below: 6 }

/** All paved runways as full-width horizontal strips, northernmost on top. */
export const defaultLayout = (runways: Runway[]): AerodromeLayout => {
  const designators = runways
    .filter((rwy) => !rwy.designator.match(/G|Y/))
    .map((rwy) =>
      rwy.directions
        .map((dir) => dir.designator)
        .sort((a, b) => num(a) - num(b)),
    )
    .filter((dirs) => dirs.length > 0)
    .sort(
      ([a], [b]) =>
        num(a) - num(b) ||
        SIDE_ORDER.indexOf(a.replace(/\d/g, "")) -
          SIDE_ORDER.indexOf(b.replace(/\d/g, "")),
    )

  const count = designators.length
  const blocks = Math.max(count, 2) * DEFAULT_BLOCK
  const offset = (blocks - count * DEFAULT_BLOCK) / 2
  const y = (idx: number) => offset + idx * DEFAULT_BLOCK + 4
  const metarY = y(count - 1) + DEFAULT_METAR.below

  return {
    // the box hangs below the last runway, make room for it if necessary
    grid: { w: DEFAULT_W, h: Math.max(blocks, metarY + DEFAULT_METAR.h + 1) },
    strips: designators.map((dirs, idx) => ({
      runway: dirs.join("/"),
      orientation: "h",
      x: DEFAULT_X,
      y: y(idx),
      length: DEFAULT_LENGTH,
    })),
    metar:
      count > 0
        ? {
            x: DEFAULT_X + DEFAULT_LENGTH - DEFAULT_METAR.w,
            y: metarY,
            w: DEFAULT_METAR.w,
            h: DEFAULT_METAR.h,
          }
        : undefined,
  }
}
