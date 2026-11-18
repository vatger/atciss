import { configureStore } from "@reduxjs/toolkit"
import { act, renderHook } from "@testing-library/react"
import { ReactNode } from "react"
import { Provider } from "react-redux"
import { describe, expect, it } from "vitest"
import { mapReducer, markWxRadarImageLoaded } from "services/mapSlice"
import { WxRadarFrame } from "types/wx"

import {
  BATCH_FRAMES,
  wxRadarPreloadView,
  useWxRadarPreload,
} from "./wxRadarPreload"

const frame = (offset: number): WxRadarFrame => ({
  time: `t${offset}`,
  offset,
  forecast: offset > 0,
  url: `/img/${offset}.png`,
})

const frames = (count: number) =>
  Array.from({ length: count }, (_, i) => frame(i - count + 1))

const loaded = (...list: WxRadarFrame[]) => new Set(list.map((f) => f.url))

describe("wxRadarPreloadView", () => {
  it("starts with one batch mounted and nothing visible", () => {
    const list = frames(20)
    const view = wxRadarPreloadView(list, list[0], loaded(), null)
    expect(view.visible).toBeNull()
    expect(view.mounted).toEqual(list.slice(0, BATCH_FRAMES))
  })

  it("mounts the next frames as the leading ones load", () => {
    const list = frames(20)
    // Out of order: no effect on the batch.
    expect(
      wxRadarPreloadView(list, list[0], loaded(list[5]), null).mounted,
    ).toEqual(list.slice(0, BATCH_FRAMES))
    // The leading run is 3 frames, and the loaded frame 5 stays mounted.
    const view = wxRadarPreloadView(
      list,
      list[0],
      loaded(list[0], list[1], list[2], list[5]),
      null,
    )
    expect(view.mounted).toEqual(list.slice(0, 3 + BATCH_FRAMES))
  })

  it("mounts everything once everything has loaded", () => {
    const list = frames(20)
    const view = wxRadarPreloadView(list, list[0], loaded(...list), null)
    expect(view.mounted).toEqual(list)
  })

  it("shows the current frame once it has loaded", () => {
    const list = frames(3)
    expect(
      wxRadarPreloadView(list, list[0], loaded(list[0]), null).visible,
    ).toEqual(list[0])
  })

  it("keeps the previous frame visible and mounted while the current one loads", () => {
    const old = frame(1)
    const next = [frame(10)]
    const view = wxRadarPreloadView(next, next[0], loaded(old), old)
    expect(view.visible).toEqual(old)
    expect(view.mounted).toEqual([next[0], old])
  })

  it("does not mount the previous frame twice when it is still in the list", () => {
    const list = frames(3)
    const view = wxRadarPreloadView(list, list[1], loaded(list[0]), list[0])
    expect(view.visible).toEqual(list[0])
    expect(view.mounted.filter((f) => f.url === list[0].url)).toHaveLength(1)
  })

  it("shows nothing when there is no current frame", () => {
    const view = wxRadarPreloadView([], undefined, loaded(), frame(1))
    expect(view.visible).toBeNull()
    expect(view.mounted).toEqual([])
  })
})

describe("useWxRadarPreload", () => {
  interface Props {
    frames: WxRadarFrame[]
    current: WxRadarFrame | undefined
  }

  const setup = (initial: Props) => {
    const store = configureStore({ reducer: { map: mapReducer } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    )
    const hook = renderHook(
      (props: Props) => useWxRadarPreload(props.frames, props.current),
      { initialProps: initial, wrapper },
    )
    const settle = (f: WxRadarFrame) =>
      act(() => void store.dispatch(markWxRadarImageLoaded(f.url)))
    return { ...hook, settle }
  }

  it("shows a frame once the store says its image has loaded", () => {
    const list = frames(3)
    const { result, settle } = setup({ frames: list, current: list[0] })
    expect(result.current.visible).toBeNull()
    settle(list[0])
    expect(result.current.visible).toEqual(list[0])
  })

  it("remembers the frame that was on screen while the next one loads", () => {
    const list = frames(3)
    const { result, rerender, settle } = setup({
      frames: list,
      current: list[0],
    })
    settle(list[0])

    // The frame list moves on: the old frame is no longer in `frames`.
    const next = [frame(10)]
    rerender({ frames: next, current: next[0] })
    expect(result.current.visible).toEqual(list[0])
    expect(result.current.mounted).toEqual([next[0], list[0]])

    settle(next[0])
    expect(result.current.visible).toEqual(next[0])
    expect(result.current.mounted).toEqual(next)
  })

  it("forgets the remembered frame when there is nothing to show", () => {
    const list = frames(2)
    const { result, rerender, settle } = setup({
      frames: list,
      current: list[0],
    })
    settle(list[0])
    rerender({ frames: [], current: undefined })
    expect(result.current.visible).toBeNull()
    // Frames come back, but the old picture must not reappear before the new one loads.
    rerender({ frames: [frame(5)], current: frame(5) })
    expect(result.current.visible).toBeNull()
  })
})
