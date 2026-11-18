import { WxRadarFrames } from "types/wx"

/** Test data for the wx radar code (not used by the app). */

export const WX_RADAR_BOUNDS: WxRadarFrames["bounds"] = [
  [45, 1],
  [56, 18],
]

/**
 * Frames for the given offsets. Each url contains the frame's time, so it
 * changes when `latestMinute` moves, as it does with real data.
 */
export const frameList = (
  latestMinute: number,
  offsets: number[],
): WxRadarFrames => ({
  latest: `2026-11-18T19:${String(latestMinute).padStart(2, "0")}:00Z`,
  bounds: WX_RADAR_BOUNDS,
  frames: offsets.map((offset) => {
    const minute = latestMinute + offset * 5
    return {
      time: `t${minute}`,
      offset,
      forecast: offset > 0,
      url: `/img/${minute}.png`,
    }
  }),
})
