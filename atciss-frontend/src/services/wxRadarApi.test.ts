import { configureStore } from "@reduxjs/toolkit"
import { beforeEach, describe, expect, it } from "vitest"
import { api } from "services/api"
import {
  mapReducer,
  markWxRadarImageLoaded,
  setWxRadarFrameOffset,
  setWxRadarOffset,
  setWxRadarPlaying,
} from "services/mapSlice"
import { WxRadarFrames } from "types/wx"

import { frameList } from "./wxRadarFixtures"
import {
  selectWxRadarCurrentFrame,
  selectWxRadarLoopAction,
} from "./wxRadarApi"

const makeStore = () =>
  configureStore({
    reducer: { map: mapReducer, [api.reducerPath]: api.reducer },
    middleware: (getDefault) => getDefault().concat(api.middleware),
    enhancers: (getDefault) => getDefault({ autoBatch: false }),
  })
type Store = ReturnType<typeof makeStore>

const seeded = async (data: WxRadarFrames | null) => {
  const store = makeStore()
  if (data) {
    await store.dispatch(
      api.util.upsertQueryData("wxRadarFrames", undefined, data),
    )
  }
  return store
}

const current = (store: Store) =>
  selectWxRadarCurrentFrame(store.getState() as never)
const action = (store: Store) =>
  selectWxRadarLoopAction(store.getState() as never)
const loadAll = (store: Store, data: WxRadarFrames) => {
  for (const f of data.frames) store.dispatch(markWxRadarImageLoaded(f.url))
}

describe("selectWxRadarCurrentFrame", () => {
  beforeEach(() => localStorage.clear())

  it("is the selected frame while not playing", async () => {
    const store = await seeded(frameList(0, [-2, -1, 0, 1]))
    store.dispatch(setWxRadarOffset(-1))
    expect(current(store)?.offset).toBe(-1)
  })

  it("is the frame at the loop position while playing", async () => {
    const store = await seeded(frameList(0, [-2, -1, 0, 1]))
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(setWxRadarFrameOffset(0))
    expect(current(store)?.offset).toBe(0)
  })

  it("falls back to the first frame when the loop position is not in the list", async () => {
    const store = await seeded(frameList(0, [-2, -1, 0, 1]))
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(setWxRadarFrameOffset(17))
    expect(current(store)?.offset).toBe(-2)
  })

  it("is undefined without data", async () => {
    expect(current(await seeded(null))).toBeUndefined()
  })
})

describe("selectWxRadarLoopAction", () => {
  beforeEach(() => localStorage.clear())

  it("has nothing to do while not playing", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await seeded(data)
    loadAll(store, data)
    expect(action(store)).toBeNull()
  })

  it("has nothing to do without frames", async () => {
    const store = await seeded({ ...frameList(0, []), latest: null })
    store.dispatch(setWxRadarPlaying(true))
    expect(action(store)).toBeNull()
  })

  it("first brings the store's frame offset in line with the frame on screen", async () => {
    const store = await seeded(frameList(0, [-2, -1, 0, 1]))
    store.dispatch(setWxRadarPlaying(true))
    expect(action(store)).toEqual({ kind: "sync", offset: -2 })
  })

  it("waits while images are still loading", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await seeded(data)
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(setWxRadarFrameOffset(-2))
    store.dispatch(markWxRadarImageLoaded(data.frames[0].url))
    expect(action(store)).toBeNull()
  })

  it("steps once everything has loaded", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await seeded(data)
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(setWxRadarFrameOffset(-2))
    loadAll(store, data)
    expect(action(store)).toEqual({
      kind: "step",
      delay: 500,
      nextOffset: -1,
      wraps: false,
    })
  })

  it("holds on now and wraps after the last frame", async () => {
    const data = frameList(0, [-2, -1, 0, 1])
    const store = await seeded(data)
    store.dispatch(setWxRadarPlaying(true))
    loadAll(store, data)
    store.dispatch(setWxRadarFrameOffset(0))
    expect(action(store)).toEqual({
      kind: "step",
      delay: 3000,
      nextOffset: 1,
      wraps: false,
    })
    store.dispatch(setWxRadarFrameOffset(1))
    expect(action(store)).toEqual({
      kind: "step",
      delay: 1500,
      nextOffset: -2,
      wraps: true,
    })
  })

  it("wraps a single frame to itself", async () => {
    const data = frameList(0, [-2])
    const store = await seeded(data)
    store.dispatch(setWxRadarPlaying(true))
    store.dispatch(setWxRadarFrameOffset(-2))
    loadAll(store, data)
    expect(action(store)).toEqual({
      kind: "step",
      delay: 1500,
      nextOffset: -2,
      wraps: true,
    })
  })
})
