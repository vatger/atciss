import { configureStore } from "@reduxjs/toolkit"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "services/api"
import {
  mapReducer,
  markWxRadarImageLoaded,
  setWxRadarOffset,
  setWxRadarPlaying,
  setWxRadarRangeHandle,
} from "services/mapSlice"
import { WxRadarFrames } from "types/wx"

import { frameList } from "./wxRadarFixtures"
import { createWxRadarPlayback } from "./wxRadarPlayback"

// The wrap-around refresh goes through the API's base query.
const { baseQuery } = vi.hoisted(() => ({ baseQuery: vi.fn() }))
vi.mock("app/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("app/auth")>()),
  fetchWithReauth: baseQuery,
}))

const makeStore = () =>
  configureStore({
    reducer: { map: mapReducer, [api.reducerPath]: api.reducer },
    middleware: (getDefault) =>
      getDefault().prepend(createWxRadarPlayback()).concat(api.middleware),
    enhancers: (getDefault) => getDefault({ autoBatch: false }),
  })
type Store = ReturnType<typeof makeStore>

const setup = async (data: WxRadarFrames) => {
  const store = makeStore()
  await store.dispatch(
    api.util.upsertQueryData("wxRadarFrames", undefined, data),
  )
  baseQuery.mockResolvedValue({ data })
  return store
}

/** What a poll or refetch does to the cached list. */
const replaceData = (store: Store, next: WxRadarFrames) =>
  store.dispatch(
    api.util.updateQueryData("wxRadarFrames", undefined, (draft) => {
      Object.assign(draft, next)
    }),
  )

const loadAll = (store: Store, data: WxRadarFrames) => {
  for (const f of data.frames) store.dispatch(markWxRadarImageLoaded(f.url))
}

const offsetOf = (store: Store) => store.getState().map.wxRadarFrameOffset
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe("wx radar playback", () => {
  beforeEach(() => {
    localStorage.clear()
    baseQuery.mockReset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("steps through the loop, holds on now and at the end, then wraps", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    expect(offsetOf(store)).toBe(-2)

    await advance(499)
    expect(offsetOf(store)).toBe(-2)
    await advance(1)
    expect(offsetOf(store)).toBe(-1)
    await advance(500)
    expect(offsetOf(store)).toBe(0)
    await advance(2999) // held on "now"
    expect(offsetOf(store)).toBe(0)
    await advance(1)
    expect(offsetOf(store)).toBe(1)
    await advance(1499) // held on the last frame
    expect(offsetOf(store)).toBe(1)
    await advance(1)
    expect(offsetOf(store)).toBe(-2)

    // and it keeps going
    await advance(500)
    expect(offsetOf(store)).toBe(-1)
  })

  it("asks for a fresh frame list once per cycle, at the wrap-around", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)

    await advance(500 + 500 + 3000 + 1499) // up to the last frame, held
    expect(offsetOf(store)).toBe(1)
    expect(baseQuery).not.toHaveBeenCalled()

    await advance(1) // wraps
    expect(baseQuery).toHaveBeenCalledTimes(1)
    await advance(500 + 500 + 3000 + 1500) // a whole second cycle
    expect(baseQuery).toHaveBeenCalledTimes(2)
  })

  it("does not step until every image has loaded", async () => {
    const data = frameList(0, [-2, -1, 0])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(markWxRadarImageLoaded(data.frames[0].url))
    store.dispatch(markWxRadarImageLoaded(data.frames[1].url))
    await advance(10000)
    expect(offsetOf(store)).toBe(-2)

    store.dispatch(markWxRadarImageLoaded(data.frames[2].url))
    await advance(500)
    expect(offsetOf(store)).toBe(-1)
  })

  it("reports the first frame as soon as playback starts", async () => {
    const store = await setup(frameList(0, [-2, -1, 0]))
    expect(offsetOf(store)).toBeNull()
    store.dispatch(setWxRadarPlaying(true))
    expect(offsetOf(store)).toBe(-2)
  })

  it("restarts from the first frame when the loop range drops the current one", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    await advance(500)
    expect(offsetOf(store)).toBe(-1)

    store.dispatch(setWxRadarRangeHandle({ which: "start", offset: 0 }))
    expect(offsetOf(store)).toBe(0)
  })

  it("stops when playback is paused, and keeps the frame", async () => {
    const data = frameList(0, [-2, -1, 0])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    await advance(500)
    store.dispatch(setWxRadarPlaying(false))
    await advance(10000)
    expect(store.getState().map.wxRadarOffset).toBe(-1)
    expect(offsetOf(store)).toBeNull()
    expect(baseQuery).not.toHaveBeenCalled()
  })

  it("stops when the user picks a frame", async () => {
    const data = frameList(0, [-2, -1, 0])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    store.dispatch(setWxRadarOffset(0))
    await advance(10000)
    expect(store.getState().map.wxRadarPlaying).toBe(false)
    expect(offsetOf(store)).toBeNull()
  })

  it("keeps its timer when an unrelated action changes nothing about the next step", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    await advance(400)
    store.dispatch(markWxRadarImageLoaded("/img/unrelated.png"))
    await advance(100)
    expect(offsetOf(store)).toBe(-1) // not pushed back by the action
  })

  it("waits while the frames of a refreshed list load, then carries on", async () => {
    const first = frameList(0, [-2, -1, 0, 1])
    const store = await setup(first)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, first)
    await advance(500)
    expect(offsetOf(store)).toBe(-1)

    // The refetch brings a list in which no image is shared with the old one.
    const next = frameList(30, [-2, -1, 0, 1])
    replaceData(store, next)
    await advance(10000)
    expect(offsetOf(store)).toBe(-1) // the old timer is gone; new images still loading

    loadAll(store, next)
    await advance(500)
    expect(offsetOf(store)).toBe(0)
  })

  it("does nothing with an empty list and resumes when frames return", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await setup(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    await advance(500)
    expect(offsetOf(store)).toBe(-1)

    // What the backend returns while Redis is empty (e.g. after a suspend).
    replaceData(store, { latest: null, bounds: data.bounds, frames: [] })
    await advance(10000)
    expect(offsetOf(store)).toBe(-1)

    const fresh = frameList(30, [-2, -1, 0, 1])
    replaceData(store, fresh)
    loadAll(store, fresh)
    await advance(500)
    expect(offsetOf(store)).toBe(0)
  })
})
