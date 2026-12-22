import { AerodromeLayout, StripLayout } from "./layout"

type Options = Partial<
  Omit<StripLayout, "runway" | "orientation" | "x" | "y" | "length">
>

const h = (
  runway: string,
  x: number,
  y: number,
  length: number,
  options: Options = {},
): StripLayout => ({ runway, orientation: "h", x, y, length, ...options })

const v = (
  runway: string,
  x: number,
  y: number,
  length: number,
  options: Options = {},
): StripLayout => ({ runway, orientation: "v", x, y, length, ...options })

/**
 * Hand-tailored views. Everything else uses `defaultLayout`.
 *
 * Crossing runways: list the vertical strip first so the horizontal ones
 * draw over it. The horizontal bar has to pass the vertical one between its
 * end label (7 units from the end) and its middle RVR point, and the
 * vertical bar has to sit between two RVR points of the horizontal one.
 */
export const LAYOUTS: Record<string, AerodromeLayout> = {
  EDDB: {
    grid: { w: 80, h: 30 },
    strips: [
      h("06L/24R", 5, 4, 73, { rvr: ["C", "B", "A"] }),
      h("06R/24L", 5, 19, 73, { rvr: ["H", "G", "F", "E"] }),
    ],
  },
  EDDF: {
    grid: { w: 100, h: 45 },
    strips: [
      v("18/36", 12.25, 2, 33, {
        only: "18",
        rvr: ["I", "K", "L"],
        anblf: false,
      }),
      h("07L/25R", 31, 4, 67, { rvr: ["P", "O", "N"] }),
      h("07C/25C", 31, 19, 67, { rvr: ["G", "F", "E"] }),
      h("07R/25L", 31, 34, 67, { rvr: ["C", "B", "A"] }),
    ],
    metar: { x: 2, y: 36, w: 24, h: 8 },
  },
  EDDH: {
    grid: { w: 82, h: 34 },
    strips: [
      v("15/33", 49, 2, 27, { rvr: ["E", "F", "G"] }),
      h("05/23", 6, 17.5, 70, { rvr: ["C", "B", "A"] }),
    ],
    metar: { x: 6, y: 2, w: 28, h: 8 },
  },
  EDDK: {
    grid: { w: 82, h: 41 },
    strips: [
      v("06/24", 45.5, 2, 38, { rvr: ["G", "F", "E"], anblf: false }),
      h("13L/31R", 6, 10, 73, { rvr: ["D", "C", "B", "A"] }),
      h("13R/31L", 10, 29, 54, { rvr: [], anblf: false }),
    ],
    metar: { x: 55, y: 16.5, w: 24, h: 8 },
  },
  EDDL: {
    grid: { w: 80, h: 34 },
    strips: [
      h("05L/23R", 5, 4, 73, { rvr: ["G", "F", "E"] }),
      h("05R/23L", 5, 19, 73, { rvr: ["C", "B", "A"] }),
    ],
    metar: { x: 50, y: 25, w: 28, h: 8 },
  },
  EDDM: {
    grid: { w: 80, h: 34 },
    strips: [
      h("08L/26R", 5, 4, 73, { rvr: ["D", "C", "B", "A"] }),
      h("08R/26L", 5, 19, 73, { rvr: ["H", "G", "F", "E"] }),
    ],
    metar: { x: 50, y: 25, w: 28, h: 8 },
  },
  EDDP: {
    grid: { w: 80, h: 34 },
    strips: [
      h("08L/26R", 5, 4, 73, { rvr: ["H", "G", "F", "E"] }),
      h("08R/26L", 5, 19, 73, { rvr: ["D", "C", "B", "A"] }),
    ],
    metar: { x: 50, y: 25, w: 28, h: 8 },
  },
  EDDV: {
    grid: { w: 80, h: 36.5 },
    strips: [
      h("09L/27R", 5, 4, 73, { rvr: ["C", "B", "A"] }),
      h("09C/27C", 58, 15.5, 20, { small: true, rvr: false, info: false }),
      h("09R/27L", 5, 21.5, 73, { rvr: ["G", "F", "E"] }),
    ],
    metar: { x: 50, y: 27.5, w: 28, h: 8 },
  },
}
