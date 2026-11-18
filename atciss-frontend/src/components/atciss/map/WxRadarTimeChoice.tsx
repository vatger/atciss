import { useAppDispatch, useAppSelector } from "app/hooks"
import { wxRadarAge, wxRadarClock, wxRadarRelativeLabel } from "app/wxRadarTime"
import { useEffect, useMemo, useState } from "react"
import {
  selectWxRadarFrameOffset,
  selectWxRadarOffset,
  selectWxRadarPlaying,
  selectWxRadarRangeEnd,
  selectWxRadarRangeStart,
  setWxRadarOffset,
  setWxRadarPlaying,
  setWxRadarRangeHandle,
} from "services/mapSlice"
import { api } from "services/api"
import { selectWxRadarLoadProgress } from "services/wxRadarApi"
import { Button, Flex, Label, Spinner } from "theme-ui"
import { WxRadarTimeBar } from "./WxRadarTimeBar"

/** Wall clock, refreshed twice a minute so the age of the data stays current. */
const useWallClock = () => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(interval)
  }, [])
  return now
}

export const WxRadarTimeChoice = () => {
  const dispatch = useAppDispatch()
  const offset = useAppSelector(selectWxRadarOffset)
  const rangeStart = useAppSelector(selectWxRadarRangeStart)
  const rangeEnd = useAppSelector(selectWxRadarRangeEnd)
  const playing = useAppSelector(selectWxRadarPlaying)
  const frameOffset = useAppSelector(selectWxRadarFrameOffset)
  const { loaded, total } = useAppSelector(selectWxRadarLoadProgress)
  // The wx radar layer does the polling (and pauses it while a loop plays).
  const { data } = api.useWxRadarFramesQuery()
  const preloading = playing && loaded < total
  const wallClock = useWallClock()
  const nowAge = wxRadarAge(data?.latest, wallClock)

  const available = useMemo(
    () => data?.frames.map((f) => f.offset) ?? [],
    [data],
  )
  const clock = (o: number) => wxRadarClock(data?.latest, o)

  // The playhead is the frame on screen: the one playing, or the last one picked.
  const shown = playing && frameOffset !== null ? frameOffset : offset
  const shownClock = available.includes(shown) ? clock(shown) : null

  return (
    <Flex sx={{ width: "100%", pl: 4, flexDirection: "column", gap: 1 }}>
      <Flex sx={{ alignItems: "center", gap: 2 }}>
        <Button
          variant="secondaryNav"
          aria-label={playing ? "Pause wx radar loop" : "Play wx radar loop"}
          sx={{
            flex: "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 32,
            height: 28,
            p: 0,
          }}
          onClick={() => dispatch(setWxRadarPlaying(!playing))}
        >
          {preloading ? (
            <Spinner size={16} />
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {playing ? (
                <>
                  <rect x="6" y="4" width="4" height="16"></rect>
                  <rect x="14" y="4" width="4" height="16"></rect>
                </>
              ) : (
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              )}
            </svg>
          )}
        </Button>
        <Label
          sx={{
            width: "auto",
            alignItems: "center",
            whiteSpace: "nowrap",
            fontWeight: "bold",
          }}
        >
          {preloading
            ? `loading ${loaded}/${total}`
            : shownClock === null
              ? "no data"
              : `${shownClock} ${wxRadarRelativeLabel(shown)}${shown === 0 && nowAge ? ` (${nowAge})` : ""}${shown > 0 ? " forecast" : ""}`}
        </Label>
      </Flex>
      <WxRadarTimeBar
        available={available}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        playhead={shown}
        clock={clock}
        nowAge={nowAge}
        onRangeChange={(which, o) =>
          dispatch(setWxRadarRangeHandle({ which, offset: o }))
        }
        onScrub={(o) => dispatch(setWxRadarOffset(o))}
      />
    </Flex>
  )
}
