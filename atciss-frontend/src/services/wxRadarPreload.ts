import { useAppSelector } from "app/hooks"
import { selectWxRadarLoadedUrlSet } from "services/wxRadarApi"
import { useState } from "react"
import { WxRadarFrame } from "types/wx"

// Frames are mounted a few at a time, so the browser does not queue up dozens
// of image requests at once.
export const BATCH_FRAMES = 8

/**
 * Which wx radar overlays to mount and which one is on screen.
 *
 * - `visible` is `current` once its image has loaded; until then the frame
 *   that was shown before (`shown`) stays, so the wx radar never blinks off.
 * - `mounted` is BATCH_FRAMES beyond the leading run of loaded frames (loaded
 *   frames stay), plus the visible one if it is no longer in `frames`.
 */
export const wxRadarPreloadView = (
  frames: readonly WxRadarFrame[],
  current: WxRadarFrame | undefined,
  loadedUrls: ReadonlySet<string>,
  shown: WxRadarFrame | null,
) => {
  const visible = !current
    ? null
    : loadedUrls.has(current.url)
      ? current
      : shown

  let prefix = 0
  while (prefix < frames.length && loadedUrls.has(frames[prefix].url)) prefix++
  const inBatch = frames.filter(
    (f, i) => i < prefix + BATCH_FRAMES || loadedUrls.has(f.url),
  )
  const mounted =
    visible && !inBatch.some((f) => f.url === visible.url)
      ? [...inBatch, visible]
      : inBatch

  return { visible, mounted }
}

/**
 * Applies `wxRadarPreloadView` to the images the store knows to have loaded. The
 * only state is `shown`, the frame that was last on screen.
 */
export const useWxRadarPreload = (
  frames: readonly WxRadarFrame[],
  current: WxRadarFrame | undefined,
) => {
  const loadedUrls = useAppSelector(selectWxRadarLoadedUrlSet)
  const [shown, setShown] = useState<WxRadarFrame | null>(null)
  const view = wxRadarPreloadView(frames, current, loadedUrls, shown)
  // Adjusting state while rendering is the documented way to remember the
  // previous value; it only runs when `visible` actually changed.
  if ((view.visible?.url ?? null) !== (shown?.url ?? null)) {
    setShown(view.visible)
  }
  return view
}
