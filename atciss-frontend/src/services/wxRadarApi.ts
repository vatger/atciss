import { createSelector } from "@reduxjs/toolkit"
import {
  WxRadarLoopAction,
  wxRadarFrameOffsets,
  wxRadarLoopStep,
} from "app/wxRadarTime"
import { api } from "services/api"
import {
  selectWxRadarFrameOffset,
  selectWxRadarLoadedUrls,
  selectWxRadarOffset,
  selectWxRadarPlaying,
  selectWxRadarRangeEnd,
  selectWxRadarRangeStart,
} from "services/mapSlice"
import { WxRadarFrame } from "types/wx"
import type { RootState } from "../app/store"

export const usePollWxRadarFrames: typeof api.useWxRadarFramesQuery = (
  _,
  options,
) => api.useWxRadarFramesQuery(_, { pollingInterval: 60000, ...options })

// The data (not the whole query result) is the input, so a refetch that
// returns the same frames keeps the selectors below from recomputing.
const selectWxRadarData = (state: RootState) =>
  api.endpoints.wxRadarFrames.select()(state).data

export const selectWxRadarBounds = createSelector(
  selectWxRadarData,
  (data) => data?.bounds,
)

/**
 * The frames to show: the loop (the frames between the loop handles that the
 * server has) while playing, otherwise just the frame at the selected offset.
 */
export const selectWxRadarPlaybackFrames = createSelector(
  [
    selectWxRadarData,
    selectWxRadarPlaying,
    selectWxRadarOffset,
    selectWxRadarRangeStart,
    selectWxRadarRangeEnd,
  ],
  (data, playing, offset, rangeStart, rangeEnd): WxRadarFrame[] => {
    if (!data) return []
    const byOffset = new Map(data.frames.map((f) => [f.offset, f]))
    const offsets = playing
      ? wxRadarFrameOffsets(
          rangeStart,
          rangeEnd,
          data.frames.map((f) => f.offset),
        )
      : [offset]
    return offsets.flatMap((o) => byOffset.get(o) ?? [])
  },
)

export const selectWxRadarLoadedUrlSet = createSelector(
  selectWxRadarLoadedUrls,
  (urls): ReadonlySet<string> => new Set(urls),
)

/** How many of the frames to show have finished loading. */
export const selectWxRadarLoadProgress = createSelector(
  [selectWxRadarPlaybackFrames, selectWxRadarLoadedUrlSet],
  (frames, loadedUrls) => ({
    loaded: frames.filter((f) => loadedUrls.has(f.url)).length,
    total: frames.length,
  }),
)

/**
 * The frame on screen: while playing the one at the store's frame offset (the
 * first frame if that is not in the list), otherwise the selected frame.
 */
export const selectWxRadarCurrentFrame = createSelector(
  [selectWxRadarPlaybackFrames, selectWxRadarPlaying, selectWxRadarFrameOffset],
  (frames, playing, frameOffset): WxRadarFrame | undefined =>
    (playing ? frames.find((f) => f.offset === frameOffset) : undefined) ??
    frames[0],
)

/**
 * What the playing loop should do next, or null if it has nothing to do (not
 * playing, nothing to show, or still waiting for images). The loop's
 * listener restarts its timer whenever this changes.
 */
export const selectWxRadarLoopAction = createSelector(
  [
    selectWxRadarPlaying,
    selectWxRadarPlaybackFrames,
    selectWxRadarCurrentFrame,
    selectWxRadarFrameOffset,
    selectWxRadarLoadProgress,
  ],
  (
    playing,
    frames,
    current,
    frameOffset,
    { loaded, total },
  ): WxRadarLoopAction | null => {
    if (!playing || !current) return null
    // Keep the store in step with the frame on screen.
    if (frameOffset !== current.offset) {
      return { kind: "sync", offset: current.offset }
    }
    // The images are what the loop waits for; it also means a layer that was
    // removed (its overlays forget they loaded) stops the loop.
    if (loaded !== total) return null
    const step = wxRadarLoopStep(frames, current)
    if (!step) return null
    return {
      kind: "step",
      delay: step.delay,
      nextOffset: step.next.offset,
      wraps: step.wraps,
    }
  },
)
