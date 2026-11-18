import { configureStore, Middleware } from "@reduxjs/toolkit"
import { act, render, screen } from "@testing-library/react"
import { useEffect } from "react"
import { Provider } from "react-redux"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "services/api"
import {
  mapReducer,
  setWxRadarOffset,
  setWxRadarPlaying,
} from "services/mapSlice"
import { WxRadarFrames } from "types/wx"
import { selectWxRadarLoadProgress } from "services/wxRadarApi"
import { createWxRadarPlayback } from "services/wxRadarPlayback"
import { frameList, WX_RADAR_BOUNDS } from "services/wxRadarFixtures"

import { WxRadarLayer } from "./WxRadarLayer"

const { overlays, poll } = vi.hoisted(() => ({
  // Event handlers of the overlays that are currently mounted, by url.
  overlays: new Map<string, { load: () => void; error: () => void }>(),
  // Stand-in for the polling hook; the real selectors stay in place.
  poll: { hook: vi.fn() },
}))

vi.mock("react-leaflet", () => ({
  Pane: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="pane">{children}</div>
  ),
  ImageOverlay: function ImageOverlay({
    url,
    opacity,
    eventHandlers,
  }: {
    url: string
    opacity: number
    eventHandlers: { load: () => void; error: () => void }
  }) {
    overlays.set(url, eventHandlers)
    useEffect(() => () => void overlays.delete(url), [url])
    return <div data-testid="overlay" data-url={url} data-opacity={opacity} />
  },
}))

vi.mock("services/wxRadarApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("services/wxRadarApi")>()),
  usePollWxRadarFrames: poll.hook,
}))

const passThrough: Middleware = () => (next) => (action) => next(action)

const makeStore = ({ playback = false } = {}) =>
  configureStore({
    reducer: { map: mapReducer, [api.reducerPath]: api.reducer },
    middleware: (getDefault) =>
      getDefault()
        .prepend(playback ? createWxRadarPlayback() : passThrough)
        .concat(api.middleware),
    // RTK Query's own actions are otherwise announced to subscribers on the
    // next animation frame, which would make renders lag behind the store.
    enhancers: (getDefault) => getDefault({ autoBatch: false }),
  })
type Store = ReturnType<typeof makeStore>

/** How many of the frames on show have loaded, as the control sees it. */
const progress = (store: Store) =>
  selectWxRadarLoadProgress(store.getState() as never)

const overlay = (url: string) =>
  screen
    .queryAllByTestId("overlay")
    .find((el) => el.getAttribute("data-url") === url)

const opacityOf = (url: string) => overlay(url)?.getAttribute("data-opacity")
const mountedUrls = () =>
  screen.queryAllByTestId("overlay").map((el) => el.getAttribute("data-url"))

const settle = (url: string) => {
  const handlers = overlays.get(url)
  if (!handlers) throw new Error(`no overlay mounted for ${url}`)
  act(() => handlers.load())
}

/** Puts wx radar data into the store before anything is rendered. */
const seedData = (store: Store, data: WxRadarFrames) =>
  store.dispatch(api.util.upsertQueryData("wxRadarFrames", undefined, data))

/** Replaces the wx radar data, as a finished poll would; the patch is synchronous. */
const replaceData = (store: Store, next: WxRadarFrames) =>
  act(() => {
    store.dispatch(
      api.util.updateQueryData("wxRadarFrames", undefined, (draft) => {
        Object.assign(draft, next)
      }),
    )
  })

const mount = (store: Store) =>
  render(
    <Provider store={store}>
      <WxRadarLayer />
    </Provider>,
  )

const setup = async (data: WxRadarFrames, options?: { playback?: boolean }) => {
  const store = makeStore(options)
  await seedData(store, data)
  const view = mount(store)
  return {
    store,
    unmount: view.unmount,
    update: (next: WxRadarFrames) => replaceData(store, next),
  }
}

describe("WxRadarLayer", () => {
  beforeEach(() => {
    localStorage.clear()
    overlays.clear()
    poll.hook.mockReset()
    poll.hook.mockImplementation(() => ({}))
  })

  it("shows nothing until the first image has loaded, then shows it", async () => {
    await setup(frameList(0, [-1, 0]))
    expect(mountedUrls()).toEqual(["/img/0.png"])
    expect(opacityOf("/img/0.png")).toBe("0")
    settle("/img/0.png")
    expect(opacityOf("/img/0.png")).toBe("1")
  })

  it("keeps the old image until the new frame has loaded when the frame list moves on", async () => {
    const { update } = await setup(frameList(0, [-1, 0]))
    settle("/img/0.png")
    expect(opacityOf("/img/0.png")).toBe("1")

    // A poll brings a newer observation: offset 0 is now another image.
    update(frameList(5, [-1, 0]))
    expect(opacityOf("/img/0.png")).toBe("1")
    expect(opacityOf("/img/5.png")).toBe("0")

    settle("/img/5.png")
    expect(opacityOf("/img/5.png")).toBe("1")
    expect(overlay("/img/0.png")).toBeUndefined()
  })

  it("keeps showing the previous frame while a scrubbed-to frame loads, and counts re-mounted frames as loading", async () => {
    const { store } = await setup(frameList(0, [-2, -1, 0]))
    settle("/img/0.png")

    act(() => void store.dispatch(setWxRadarOffset(-1)))
    expect(opacityOf("/img/0.png")).toBe("1") // still on screen
    expect(opacityOf("/img/-5.png")).toBe("0")
    expect(progress(store).loaded).toBe(0)
    expect(progress(store).total).toBe(1)

    settle("/img/-5.png")
    expect(opacityOf("/img/-5.png")).toBe("1")
    expect(overlay("/img/0.png")).toBeUndefined()
    expect(progress(store).loaded).toBe(1)

    // Back to the first frame: its overlay is new, so it is loading again.
    act(() => void store.dispatch(setWxRadarOffset(0)))
    expect(progress(store).loaded).toBe(0)
    expect(opacityOf("/img/-5.png")).toBe("1") // no blank in between
    expect(opacityOf("/img/0.png")).toBe("0")

    settle("/img/0.png")
    expect(progress(store).loaded).toBe(1)
    expect(opacityOf("/img/0.png")).toBe("1")
    expect(overlay("/img/-5.png")).toBeUndefined()
  })

  it("clears the picture when the selected offset has no frame", async () => {
    const { store } = await setup(frameList(0, [-1, 0]))
    settle("/img/0.png")
    act(() => void store.dispatch(setWxRadarOffset(-50)))
    expect(mountedUrls()).toEqual([])
    expect(progress(store).total).toBe(0)
  })

  it("renders nothing before the first poll has returned", () => {
    mount(makeStore())
    expect(screen.queryByTestId("pane")).toBeNull()
  })

  it("mounts playback frames in batches as the leading ones load", async () => {
    const offsets = Array.from({ length: 20 }, (_, i) => i - 19)
    const data = frameList(0, offsets)
    const { store } = await setup(data)
    act(() => void store.dispatch(setWxRadarPlaying(true)))

    const urls = data.frames.map((f) => f.url)
    expect(mountedUrls()).toEqual(urls.slice(0, 8))

    // Frames that load out of order do not extend the batch past the leading run.
    settle(urls[3])
    expect(mountedUrls()).toEqual(urls.slice(0, 8))

    for (const url of urls.slice(0, 3)) settle(url)
    expect(mountedUrls()).toEqual(urls.slice(0, 12)) // leading run is now 4

    for (const url of urls.slice(4, 12)) settle(url)
    expect(mountedUrls()).toEqual(urls) // everything is mounted
  })

  describe("polling", () => {
    const lastInterval = () => poll.hook.mock.lastCall?.[1]

    it("polls every minute, except while a loop has frames to run", async () => {
      const { store } = await setup(frameList(0, [-2, -1, 0, 1]))
      expect(lastInterval()).toEqual({ pollingInterval: 60000 })

      act(() => void store.dispatch(setWxRadarPlaying(true)))
      expect(lastInterval()).toEqual({ pollingInterval: 0 })

      act(() => void store.dispatch(setWxRadarPlaying(false)))
      expect(lastInterval()).toEqual({ pollingInterval: 60000 })
    })

    it("keeps polling while playing when the list is empty, and stops when frames return", async () => {
      const { store, update } = await setup(frameList(0, [-2, -1, 0, 1]))
      act(() => void store.dispatch(setWxRadarPlaying(true)))
      expect(lastInterval()).toEqual({ pollingInterval: 0 })

      // What the backend returns while Redis is empty, e.g. right after the
      // machine was suspended and the frames expired.
      update({ latest: null, bounds: WX_RADAR_BOUNDS, frames: [] })
      expect(lastInterval()).toEqual({ pollingInterval: 60000 })

      update(frameList(30, [-2, -1, 0, 1]))
      expect(lastInterval()).toEqual({ pollingInterval: 0 })
    })
  })

  describe("with the playback loop running", () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
      })

    it("stops stepping when the layer unmounts, and resumes when it mounts again", async () => {
      const data = frameList(0, [-2, -1, 0, 1])
      const { store, unmount } = await setup(data, { playback: true })
      const offset = () => store.getState().map.wxRadarFrameOffset

      act(() => void store.dispatch(setWxRadarPlaying(true)))
      for (const frame of data.frames) settle(frame.url)
      await advance(500)
      expect(offset()).toBe(-1)

      // The overlays forget that they loaded, so the loop has nothing to wait
      // for any more and its timer is dropped.
      unmount()
      expect(progress(store).loaded).toBe(0)
      await advance(10000)
      expect(offset()).toBe(-1)
      expect(store.getState().map.wxRadarPlaying).toBe(true)

      // The layer is back: once its images have loaded the loop carries on.
      mount(store)
      for (const frame of data.frames) settle(frame.url)
      await advance(500)
      expect(offset()).toBe(0)
    })
  })
})
