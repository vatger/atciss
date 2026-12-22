import { useAppSelector } from "app/hooks"
import { selectAtis } from "services/atisApi"
import { selectActiveAerodrome, selectManualRvr } from "services/idvsSlice"
import { selectMetar, xmc } from "services/metarApi"
import { Box, Flex, Text, ThemeUIStyleObject } from "theme-ui"
import { rvrKey, rvrPoints, stripEnds, StripLayout } from "./layout"

// All sizes in this file are em: one em is one grid unit of the layout.

// Thickness of the bar, the same for both orientations.
const BAR = "3.5em"

const GOOD = "#7bd67d"
const BAD = "#ed5252"

type ArrowDir = "left" | "right" | "up" | "down"

const arrowRotation: Record<ArrowDir, number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
}

const RWYArrow = ({ dir, size }: { dir: ArrowDir; size: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="-18.655 -18.655 37.31 37.31"
    style={{ fill: "#fff", width: size, height: size, flex: "none" }}
  >
    <polygon
      transform={`rotate(${arrowRotation[dir]}) translate(-18.655 -10.97)`}
      points="0 16.47 18.31 16.47 18.31 21.94 37.31 10.97 18.31 0 18.31 5.47 0 5.47 0 16.47"
    />
  </svg>
)

const statusBox: ThemeUIStyleObject = {
  width: "3em",
  height: "1.9em",
  flex: "none",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "black",
}

const ApproachStatus = ({
  cat,
  compact,
}: {
  cat: number
  compact: boolean
}) => {
  const label = "I".repeat(cat)
  const count = compact ? 1 : cat || 3

  return (
    <Flex sx={{ gap: "0.5em", mx: compact ? 0 : "1.5em" }}>
      {Array.from({ length: count }, (_, idx) => (
        <Box key={idx} sx={{ ...statusBox, backgroundColor: cat ? GOOD : BAD }}>
          <Text sx={{ fontSize: "1.5em" }}>
            {cat && idx === count - 1 ? label : " "}
          </Text>
        </Box>
      ))}
    </Flex>
  )
}

const RunwayEnd = ({
  designator,
  position,
  vertical,
  compact,
  active,
  cat,
}: {
  designator: string
  position: "start" | "end"
  vertical: boolean
  compact: boolean
  active: boolean
  cat: number
}) => {
  const dir: ArrowDir = vertical
    ? position === "start"
      ? "down"
      : "up"
    : position === "start"
      ? "right"
      : "left"
  const forward = vertical ? "column" : "row"

  return (
    <Flex
      sx={{
        flexDirection: position === "start" ? forward : `${forward}-reverse`,
        alignItems: "center",
        gap: "0.4em",
        opacity: active ? 1 : 0.45,
      }}
    >
      {active && <RWYArrow dir={dir} size={vertical ? "1.6em" : "2em"} />}
      <Text sx={{ fontSize: vertical ? "1.7em" : "2.3em", lineHeight: 1 }}>
        {designator}
      </Text>
      {active && <ApproachStatus cat={cat} compact={compact} />}
    </Flex>
  )
}

const RVRValue = ({
  point,
  value,
  trend,
}: {
  point: string
  value?: number
  trend?: string | null
}) => (
  <Box sx={{ width: "4.5em" }}>
    {point}
    <br />
    <Text sx={{ fontSize: "1.45em" }}>
      {value ?? " "}
      {value !== undefined && (trend == "D" ? "↓" : trend == "U" ? "↑" : "")}
    </Text>
  </Box>
)

const ANBLFBit = ({ text, state }: { text: string; state?: string }) => (
  <Text
    sx={{
      fontSize: "1.45em",
      backgroundColor:
        state == "bad" ? BAD : state == "good" ? GOOD : "inherit",
    }}
  >
    {text}
  </Text>
)

const ANBLF = () => (
  <Box sx={{ whiteSpace: "nowrap" }}>
    <Text>ANBLF</Text>
    <Flex sx={{ gap: "1em" }}>
      <ANBLFBit text="LGT" />
      <ANBLFBit text="DME" />
    </Flex>
  </Box>
)

export const RunwayStrip = ({
  strip,
  grid,
}: {
  strip: StripLayout
  grid: { w: number; h: number }
}) => {
  const aerodrome = useAppSelector(selectActiveAerodrome)
  const metar = useAppSelector((store) =>
    selectMetar(store, aerodrome),
  )?.current
  const atis = useAppSelector((store) => selectAtis(store, aerodrome))
  const manualRvr = useAppSelector(selectManualRvr)

  const vertical = strip.orientation === "v"
  const compact = vertical || !!strip.small
  const { start, end } = stripEnds(strip)
  const points = rvrPoints(strip, aerodrome)
  const cat = metar && xmc(metar) == "LVP" ? 3 : 1

  const isActive = (designator?: string) =>
    !!designator && !!atis?.runways_in_use.includes(designator)
  // A runway in use shows only its active direction(s), an unused one shows
  // both designators dimmed.
  const inUse = isActive(start) || isActive(end)
  const isShown = (designator?: string): designator is string =>
    !!designator && (!inUse || isActive(designator))

  // Manual entries win. The METAR only knows one value per direction, which
  // belongs to that direction's touchdown zone: the first or last point.
  const rvr = (point: string, idx: number) => {
    const manual = manualRvr[rvrKey(aerodrome, strip.runway, point)]
    if (manual !== undefined) return { value: manual }
    const designator =
      idx === 0 ? start : idx === points.length - 1 ? end : undefined
    const reported = metar?.rvr?.find((r) => r.runway === designator)
    return reported ? { value: reported.low, trend: reported.trend } : {}
  }

  const rvrValues = points.map((point, idx) => (
    <RVRValue key={point} point={point} {...rvr(point, idx)} />
  ))

  const pct = (value: number, of: number) => `${(value / of) * 100}%`

  return (
    <Box
      sx={{
        position: "absolute",
        left: pct(strip.x, grid.w),
        top: pct(strip.y, grid.h),
        fontSize: strip.small ? "0.6em" : "1em",
        ...(vertical
          ? { width: BAR, height: pct(strip.length, grid.h) }
          : { width: pct(strip.length, grid.w), height: BAR }),
      }}
    >
      <Flex
        sx={{
          width: "100%",
          height: "100%",
          backgroundColor: "#6c6c6c",
          color: "white",
          p: "0.25em",
          flexDirection: vertical ? "column" : "row",
          alignItems: "center",
          justifyContent: "space-between",
          overflow: "hidden",
        }}
      >
        {/* empty placeholders keep a single end on its side of the bar */}
        {isShown(start) ? (
          <RunwayEnd
            designator={start}
            position="start"
            vertical={vertical}
            compact={compact}
            active={isActive(start)}
            cat={cat}
          />
        ) : (
          <span />
        )}
        {isShown(end) ? (
          <RunwayEnd
            designator={end}
            position="end"
            vertical={vertical}
            compact={compact}
            active={isActive(end)}
            cat={cat}
          />
        ) : (
          <span />
        )}
      </Flex>

      {!vertical && points.length > 0 && (
        <Flex
          sx={{
            position: "absolute",
            bottom: "100%",
            left: 0,
            right: 0,
            pb: "0.2em",
            justifyContent: "space-between",
          }}
        >
          <Text sx={{ position: "absolute", right: "100%", pr: "0.5em" }}>
            RVR:
          </Text>
          {rvrValues}
        </Flex>
      )}
      {!vertical && strip.info !== false && (
        <Box sx={{ position: "absolute", top: "100%", left: 0, right: 0 }}>
          <Flex sx={{ minHeight: "2em", justifyContent: "space-between" }}>
            <Text sx={{ position: "absolute", right: "100%", pr: "0.5em" }}>
              RCC:
            </Text>
          </Flex>
          {strip.anblf !== false && (
            <Box sx={{ mt: "0.5em" }}>
              <ANBLF />
            </Box>
          )}
        </Box>
      )}

      {vertical && points.length > 0 && (
        <Flex
          sx={{
            position: "absolute",
            right: "100%",
            top: 0,
            bottom: 0,
            pr: "0.5em",
            flexDirection: "column",
            justifyContent: "space-between",
            textAlign: "right",
          }}
        >
          <Text sx={{ position: "absolute", bottom: "100%", right: "0.5em" }}>
            RVR
          </Text>
          {rvrValues}
        </Flex>
      )}
      {vertical && strip.info !== false && (
        <>
          <Flex
            sx={{
              position: "absolute",
              left: "100%",
              top: 0,
              bottom: 0,
              pl: "0.5em",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <Text sx={{ position: "absolute", bottom: "100%", left: "0.5em" }}>
              RCC
            </Text>
          </Flex>
          {strip.anblf !== false && (
            <Box
              sx={{ position: "absolute", top: "100%", left: 0, mt: "0.5em" }}
            >
              <ANBLF />
            </Box>
          )}
        </>
      )}
    </Box>
  )
}
