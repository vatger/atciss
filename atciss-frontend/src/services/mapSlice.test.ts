import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  mapReducer,
  selectWindLevel,
  selectWindOnMap,
  setDFS,
  setWxRadar,
  markWxRadarImageGone,
  markWxRadarImageLoaded,
  setWxRadarOffset,
  setWxRadarFrameOffset,
  setWxRadarRangeHandle,
  setWxRadarPlaying,
  setSatellite,
  setWind,
  setWindLevel,
} from "./mapSlice"

describe("wind state", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("setWind updates state and persists to localStorage", () => {
    const state = mapReducer(undefined, setWind(true))
    expect(state.wind).toBe(true)
    expect(JSON.parse(localStorage.getItem("map.wind") ?? "null")).toBe(true)
  })

  it("setWindLevel updates state and persists to localStorage", () => {
    const state = mapReducer(undefined, setWindLevel(500))
    expect(state.windLevel).toBe(500)
    expect(JSON.parse(localStorage.getItem("map.windLevel") ?? "null")).toBe(
      500,
    )
  })

  it("selectWindOnMap/selectWindLevel read back the right slice of state", () => {
    const state = mapReducer(undefined, setWind(true))
    expect(selectWindOnMap({ map: state } as never)).toBe(true)
    expect(selectWindLevel({ map: state } as never)).toBe("surface")
  })
})

describe("wind/basemap mutual exclusivity", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("turning on wind while SAT is active forces OFM and disables SAT", () => {
    const withSatellite = mapReducer(undefined, setSatellite(true))
    expect(withSatellite.satellite).toBe(true)

    const state = mapReducer(withSatellite, setWind(true))
    expect(state.wind).toBe(true)
    expect(state.satellite).toBe(false)
    expect(state.ofm).toBe(true)
  })

  it("turning on wind while ICAO (DFS) is active forces OFM and disables DFS", () => {
    const withDfs = mapReducer(undefined, setDFS(true))
    expect(withDfs.dfs).toBe(true)

    const state = mapReducer(withDfs, setWind(true))
    expect(state.wind).toBe(true)
    expect(state.dfs).toBe(false)
    expect(state.ofm).toBe(true)
  })

  it("turning on wind while OFM is already active leaves basemap untouched", () => {
    const withWind = mapReducer(undefined, setWind(true))
    expect(withWind.wind).toBe(true)
    expect(withWind.ofm).toBe(true)
    expect(withWind.dfs).toBe(false)
    expect(withWind.satellite).toBe(false)
  })

  it("turning on SAT while wind is active disables wind", () => {
    const withWind = mapReducer(undefined, setWind(true))
    const state = mapReducer(withWind, setSatellite(true))
    expect(state.satellite).toBe(true)
    expect(state.wind).toBe(false)
  })

  it("turning on ICAO (DFS) while wind is active disables wind", () => {
    const withWind = mapReducer(undefined, setWind(true))
    const state = mapReducer(withWind, setDFS(true))
    expect(state.dfs).toBe(true)
    expect(state.wind).toBe(false)
  })
})

describe("Wx radar playback state", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("setWxRadarOffset clamps, persists and stops playback", () => {
    let state = mapReducer(undefined, setWxRadarPlaying(true))
    expect(state.wxRadarPlaying).toBe(true)
    state = mapReducer(state, setWxRadarOffset(-5))
    expect(state.wxRadarOffset).toBe(-5)
    expect(state.wxRadarPlaying).toBe(false)
    expect(
      JSON.parse(localStorage.getItem("map.wxRadarOffset") ?? "null"),
    ).toBe(-5)
    state = mapReducer(state, setWxRadarOffset(9999))
    expect(state.wxRadarOffset).toBe(24)
  })

  it("turning the wx radar layer off stops playback and forgets loaded images", () => {
    let state = mapReducer(undefined, setWxRadar(true))
    state = mapReducer(state, setWxRadarPlaying(true))
    state = mapReducer(state, markWxRadarImageLoaded("/img/a.png"))
    expect(state.wxRadarLoadedUrls).toEqual(["/img/a.png"])
    state = mapReducer(state, setWxRadar(false))
    expect(state.wxRadarPlaying).toBe(false)
    expect(state.wxRadarLoadedUrls).toEqual([])
  })

  it("keeps each loaded image once, and forgets one when its overlay goes", () => {
    let state = mapReducer(undefined, markWxRadarImageLoaded("/img/a.png"))
    state = mapReducer(state, markWxRadarImageLoaded("/img/b.png"))
    state = mapReducer(state, markWxRadarImageLoaded("/img/a.png"))
    expect(state.wxRadarLoadedUrls).toEqual(["/img/a.png", "/img/b.png"])

    state = mapReducer(state, markWxRadarImageGone("/img/a.png"))
    expect(state.wxRadarLoadedUrls).toEqual(["/img/b.png"])
    // Forgetting something that never loaded changes nothing.
    state = mapReducer(state, markWxRadarImageGone("/img/zzz.png"))
    expect(state.wxRadarLoadedUrls).toEqual(["/img/b.png"])
  })
})

describe("Wx radar loop range and playhead", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("starts at 2h back through the end of the forecast", () => {
    const state = mapReducer(undefined, { type: "init" })
    expect(state.wxRadarRangeStart).toBe(-24)
    expect(state.wxRadarRangeEnd).toBe(24)
  })

  it("moves one handle at a time and keeps them ordered", () => {
    let state = mapReducer(
      undefined,
      setWxRadarRangeHandle({ which: "start", offset: -10 }),
    )
    expect([state.wxRadarRangeStart, state.wxRadarRangeEnd]).toEqual([-10, 24])
    state = mapReducer(
      state,
      setWxRadarRangeHandle({ which: "end", offset: 6 }),
    )
    expect([state.wxRadarRangeStart, state.wxRadarRangeEnd]).toEqual([-10, 6])
    state = mapReducer(
      state,
      setWxRadarRangeHandle({ which: "start", offset: 50 }),
    )
    expect([state.wxRadarRangeStart, state.wxRadarRangeEnd]).toEqual([5, 6])
    state = mapReducer(
      state,
      setWxRadarRangeHandle({ which: "end", offset: -500 }),
    )
    expect([state.wxRadarRangeStart, state.wxRadarRangeEnd]).toEqual([5, 6])
  })

  it("does not persist the range", () => {
    mapReducer(
      undefined,
      setWxRadarRangeHandle({ which: "start", offset: -10 }),
    )
    expect(
      Object.keys(localStorage).filter((k) =>
        k.toLowerCase().includes("range"),
      ),
    ).toEqual([])
    const fresh = mapReducer(undefined, { type: "init" })
    expect(fresh.wxRadarRangeStart).toBe(-24)
  })

  it("pausing keeps the frame that is on screen", () => {
    let state = mapReducer(undefined, setWxRadarOffset(-30))
    state = mapReducer(state, setWxRadarPlaying(true))
    state = mapReducer(state, setWxRadarFrameOffset(-7))
    state = mapReducer(state, setWxRadarPlaying(false))
    expect(state.wxRadarPlaying).toBe(false)
    expect(state.wxRadarOffset).toBe(-7)
    expect(state.wxRadarFrameOffset).toBeNull()
    expect(
      JSON.parse(localStorage.getItem("map.wxRadarOffset") ?? "null"),
    ).toBe(-7)
  })

  it("scrubbing while playing stops playback and moves the playhead", () => {
    let state = mapReducer(undefined, setWxRadarPlaying(true))
    state = mapReducer(state, setWxRadarFrameOffset(3))
    state = mapReducer(state, setWxRadarOffset(-12))
    expect(state.wxRadarPlaying).toBe(false)
    expect(state.wxRadarOffset).toBe(-12)
  })
})

describe("stored wx radar offset", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  const initialOffset = async () => {
    const { mapReducer: reducer } = await import("./mapSlice")
    return reducer(undefined, { type: "init" }).wxRadarOffset
  }

  it("restores a valid offset", async () => {
    localStorage.setItem("map.wxRadarOffset", "-12")
    expect(await initialOffset()).toBe(-12)
  })

  it("falls back to now for a value that is not a number", async () => {
    localStorage.setItem("map.wxRadarOffset", '"abc"')
    expect(await initialOffset()).toBe(0)
    localStorage.setItem("map.wxRadarOffset", "{}")
    expect(await initialOffset()).toBe(0)
  })

  it("starts instead of throwing on an unparsable value", async () => {
    localStorage.setItem("map.wxRadarOffset", "{broken")
    expect(await initialOffset()).toBe(0)
  })
})
