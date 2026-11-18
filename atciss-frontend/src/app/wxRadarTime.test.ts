import { describe, expect, it } from "vitest"
import { WxRadarFrame } from "types/wx"

import {
  WX_RADAR_DEFAULT_RANGE,
  WX_RADAR_FRAME_MS,
  WX_RADAR_HOLD_END_MS,
  WX_RADAR_HOLD_NOW_MS,
  WX_RADAR_MAX_OFFSET,
  WX_RADAR_MIN_OFFSET,
  availabilityRuns,
  clampWxRadarOffset,
  fractionToOffset,
  moveHandle,
  offsetToFraction,
  wxRadarFrameOffsets,
  wxRadarLoopStep,
  sameWxRadarLoopAction,
  wxRadarAge,
  wxRadarClock,
  wxRadarRelativeLabel,
} from "./wxRadarTime"

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

const everything = range(WX_RADAR_MIN_OFFSET, WX_RADAR_MAX_OFFSET)

describe("slider range", () => {
  it("reaches the last forecast frame the backend serves (+2 h)", () => {
    expect(WX_RADAR_MIN_OFFSET).toBe(-72)
    expect(WX_RADAR_MAX_OFFSET).toBe(24)
  })
})

describe("clampWxRadarOffset", () => {
  it("limits to the slider range", () => {
    expect(clampWxRadarOffset(-1000)).toBe(WX_RADAR_MIN_OFFSET)
    expect(clampWxRadarOffset(1000)).toBe(WX_RADAR_MAX_OFFSET)
    expect(clampWxRadarOffset(3.4)).toBe(3)
  })

  it("treats values that are not finite numbers as now", () => {
    expect(clampWxRadarOffset(NaN)).toBe(0)
    expect(clampWxRadarOffset(Infinity)).toBe(0)
    expect(clampWxRadarOffset("abc" as unknown as number)).toBe(0)
    expect(clampWxRadarOffset({} as unknown as number)).toBe(0)
  })
})

describe("wxRadarFrameOffsets", () => {
  const { start, end } = WX_RADAR_DEFAULT_RANGE

  it("default range loops from 2h back to the end of the forecast, incl. 0", () => {
    const offsets = wxRadarFrameOffsets(start, end, everything)
    expect(offsets[0]).toBe(-24)
    expect(offsets.at(-1)).toBe(24)
    expect(offsets).toContain(0)
    expect(offsets).toHaveLength(49)
  })

  it("covers only the selected range", () => {
    expect(wxRadarFrameOffsets(-3, 2, everything)).toEqual(range(-3, 2))
    expect(wxRadarFrameOffsets(5, 9, everything)).toEqual(range(5, 9))
  })

  it("thins long ranges but keeps 0 and both ends", () => {
    const offsets = wxRadarFrameOffsets(
      WX_RADAR_MIN_OFFSET,
      WX_RADAR_MAX_OFFSET,
      everything,
    )
    expect(offsets.length).toBeLessThanOrEqual(62)
    expect(offsets[0]).toBe(WX_RADAR_MIN_OFFSET)
    expect(offsets).toContain(0)
    expect(offsets.at(-1)).toBe(WX_RADAR_MAX_OFFSET)
  })

  it("only uses frames the server has (backfill in progress)", () => {
    const available = [...range(-5, 0), ...range(1, 4)]
    expect(wxRadarFrameOffsets(start, end, available)).toEqual(available)
    expect(wxRadarFrameOffsets(start, end, [])).toEqual([])
  })

  it("skips a gap at the start of the range", () => {
    expect(wxRadarFrameOffsets(-10, 0, [-3, -2, -1, 0])).toEqual([
      -3, -2, -1, 0,
    ])
  })
})

describe("bar position", () => {
  it("maps the ends and now onto the bar", () => {
    expect(offsetToFraction(WX_RADAR_MIN_OFFSET)).toBe(0)
    expect(offsetToFraction(WX_RADAR_MAX_OFFSET)).toBe(1)
    expect(offsetToFraction(0)).toBeCloseTo(0.75)
  })

  it("round-trips offsets and clamps pointer positions outside the bar", () => {
    for (const offset of [-72, -24, -1, 0, 1, 24]) {
      expect(fractionToOffset(offsetToFraction(offset))).toBe(offset)
    }
    expect(fractionToOffset(-0.5)).toBe(WX_RADAR_MIN_OFFSET)
    expect(fractionToOffset(2)).toBe(WX_RADAR_MAX_OFFSET)
  })
})

describe("moveHandle", () => {
  const r = { start: -24, end: 24 }

  it("moves a handle within the bar", () => {
    expect(moveHandle(r, "start", -30)).toEqual({ start: -30, end: 24 })
    expect(moveHandle(r, "end", 10)).toEqual({ start: -24, end: 10 })
  })

  it("never lets the handles cross, keeping one step between them", () => {
    expect(moveHandle(r, "start", 40)).toEqual({ start: 23, end: 24 })
    expect(moveHandle(r, "end", -40)).toEqual({ start: -24, end: -23 })
  })

  it("keeps handles on the bar", () => {
    expect(moveHandle(r, "start", -500).start).toBe(WX_RADAR_MIN_OFFSET)
    expect(moveHandle(r, "end", 500).end).toBe(WX_RADAR_MAX_OFFSET)
  })
})

describe("availabilityRuns", () => {
  it("groups consecutive offsets into runs", () => {
    expect(availabilityRuns([3, 1, 2, 7, 8, 12])).toEqual([
      [1, 3],
      [7, 8],
      [12, 12],
    ])
    expect(availabilityRuns([])).toEqual([])
    expect(availabilityRuns([1, 1, 2])).toEqual([[1, 2]])
  })
})

describe("wxRadarRelativeLabel", () => {
  it("formats now, past and forecast", () => {
    expect(wxRadarRelativeLabel(0)).toBe("now")
    expect(wxRadarRelativeLabel(-15)).toBe("-1:15")
    expect(wxRadarRelativeLabel(6)).toBe("+0:30")
  })
})

describe("wxRadarClock", () => {
  it("resolves an offset to the UTC clock of that frame", () => {
    expect(wxRadarClock("2026-11-17T16:35:00Z", 0)).toBe("16:35z")
    expect(wxRadarClock("2026-11-17T16:35:00Z", -12)).toBe("15:35z")
    expect(wxRadarClock("2026-11-17T23:55:00Z", 2)).toBe("00:05z")
  })

  it("returns null when now is unknown", () => {
    expect(wxRadarClock(null, 0)).toBeNull()
    expect(wxRadarClock("garbage", 0)).toBeNull()
  })
})

describe("wxRadarAge", () => {
  const latest = "2026-11-18T19:25:00Z"
  const at = (iso: string) => Date.parse(iso)

  it("rounds down to whole minutes", () => {
    expect(wxRadarAge(latest, at("2026-11-18T19:29:05Z"))).toBe("4 min ago")
    expect(wxRadarAge(latest, at("2026-11-18T19:25:59Z"))).toBe("<1 min ago")
  })

  it("switches to hours for old data and tolerates clock skew", () => {
    expect(wxRadarAge(latest, at("2026-11-18T20:40:00Z"))).toBe(
      "1 h 15 min ago",
    )
    expect(wxRadarAge(latest, at("2026-11-18T19:20:00Z"))).toBe("<1 min ago")
  })

  it("returns null when now is unknown", () => {
    expect(wxRadarAge(null, 0)).toBeNull()
    expect(wxRadarAge("garbage", 0)).toBeNull()
  })
})

describe("wxRadarLoopStep", () => {
  const frame = (offset: number): WxRadarFrame => ({
    time: `t${offset}`,
    offset,
    forecast: offset > 0,
    url: `/img/${offset}.png`,
  })
  const loop = [-2, -1, 0, 1].map(frame)

  it("shows a frame briefly and then the next one", () => {
    expect(wxRadarLoopStep(loop, loop[0])).toEqual({
      delay: WX_RADAR_FRAME_MS,
      next: loop[1],
      wraps: false,
    })
  })

  it("holds on now", () => {
    expect(wxRadarLoopStep(loop, loop[2])).toEqual({
      delay: WX_RADAR_HOLD_NOW_MS,
      next: loop[3],
      wraps: false,
    })
  })

  it("holds at the end, then wraps to the first frame", () => {
    expect(wxRadarLoopStep(loop, loop[3])).toEqual({
      delay: WX_RADAR_HOLD_END_MS,
      next: loop[0],
      wraps: true,
    })
  })

  it("holds on now even when now is the last frame", () => {
    const upToNow = loop.slice(0, 3)
    expect(wxRadarLoopStep(upToNow, upToNow[2])).toEqual({
      delay: WX_RADAR_HOLD_NOW_MS,
      next: upToNow[0],
      wraps: true,
    })
  })

  it("wraps a single frame to itself", () => {
    expect(wxRadarLoopStep([loop[0]], loop[0])).toEqual({
      delay: WX_RADAR_HOLD_END_MS,
      next: loop[0],
      wraps: true,
    })
  })

  it("has no step for a frame that is not in the list", () => {
    expect(wxRadarLoopStep(loop, frame(7))).toBeNull()
    expect(wxRadarLoopStep([], loop[0])).toBeNull()
  })
})

describe("sameWxRadarLoopAction", () => {
  const step = {
    kind: "step",
    delay: 500,
    nextOffset: 1,
    wraps: false,
  } as const
  const sync = { kind: "sync", offset: -2 } as const

  it("treats equal decisions as the same", () => {
    expect(sameWxRadarLoopAction(null, null)).toBe(true)
    expect(sameWxRadarLoopAction(sync, { ...sync })).toBe(true)
    expect(sameWxRadarLoopAction(step, { ...step })).toBe(true)
  })

  it("tells decisions apart", () => {
    expect(sameWxRadarLoopAction(null, sync)).toBe(false)
    expect(sameWxRadarLoopAction(step, null)).toBe(false)
    expect(sameWxRadarLoopAction(sync, step)).toBe(false)
    expect(sameWxRadarLoopAction(step, sync)).toBe(false)
    expect(sameWxRadarLoopAction(sync, { ...sync, offset: -1 })).toBe(false)
    expect(sameWxRadarLoopAction(step, { ...step, delay: 3000 })).toBe(false)
    expect(sameWxRadarLoopAction(step, { ...step, nextOffset: 2 })).toBe(false)
    expect(sameWxRadarLoopAction(step, { ...step, wraps: true })).toBe(false)
  })
})
