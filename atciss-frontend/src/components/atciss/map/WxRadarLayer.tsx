import { useAppDispatch, useAppSelector } from "app/hooks"
import { useEffect, useMemo } from "react"
import { ImageOverlay, Pane } from "react-leaflet"
import {
  markWxRadarImageGone,
  markWxRadarImageLoaded,
  selectWxRadarPlaying,
} from "services/mapSlice"
import {
  selectWxRadarBounds,
  selectWxRadarCurrentFrame,
  selectWxRadarPlaybackFrames,
  usePollWxRadarFrames,
} from "services/wxRadarApi"
import { useWxRadarPreload } from "services/wxRadarPreload"
import { WxRadarFrame, WxRadarFrames } from "types/wx"

const WxRadarImage = ({
  frame,
  bounds,
  visible,
}: {
  frame: WxRadarFrame
  bounds: WxRadarFrames["bounds"]
  visible: boolean
}) => {
  const dispatch = useAppDispatch()

  // A failed image counts as loaded too, so one broken frame cannot block a
  // loop forever.
  const eventHandlers = useMemo(
    () => ({
      load: () => dispatch(markWxRadarImageLoaded(frame.url)),
      error: () => dispatch(markWxRadarImageLoaded(frame.url)),
    }),
    [dispatch, frame.url],
  )

  // A new overlay for the same url has to load again, so it must not inherit
  // the loaded state of this one.
  useEffect(
    () => () => void dispatch(markWxRadarImageGone(frame.url)),
    [dispatch, frame.url],
  )

  return (
    <ImageOverlay
      url={frame.url}
      bounds={bounds}
      opacity={visible ? 1 : 0}
      attribution="Deutscher Wetterdienst (DWD)"
      eventHandlers={eventHandlers}
    />
  )
}

export const WxRadarLayer = () => {
  const playing = useAppSelector(selectWxRadarPlaying)
  const frames = useAppSelector(selectWxRadarPlaybackFrames)
  const current = useAppSelector(selectWxRadarCurrentFrame)
  const bounds = useAppSelector(selectWxRadarBounds)
  // The frame list must not change while a loop runs, so polling stops during
  // playback; the loop (see `wxRadarPlayback.ts`) refreshes it once per cycle
  // instead. That only happens once a loop has frames to run, so with an empty
  // list (the backend has none yet, e.g. right after a suspend) polling has to
  // stay on, or nothing would ever ask for frames again.
  usePollWxRadarFrames(undefined, {
    pollingInterval: playing && frames.length > 0 ? 0 : 60000,
  })

  const { visible, mounted } = useWxRadarPreload(frames, current)

  if (!bounds) return null

  return (
    // The wx radar grid is about 1 km, coarser than the image at high zoom, so
    // show its cells as sharp blocks instead of a blurred upscale.
    // image-rendering is inherited by the overlay images in this pane.
    <Pane name="wxradar" style={{ zIndex: 300, imageRendering: "pixelated" }}>
      {mounted.map((f) => (
        <WxRadarImage
          key={f.url}
          frame={f}
          bounds={bounds}
          visible={f.url === visible?.url}
        />
      ))}
    </Pane>
  )
}
