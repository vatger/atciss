import { useAppSelector } from "app/hooks"
import { useMemo } from "react"
import { selectDfsAd } from "services/aerodrome"
import { api } from "services/api"
import { usePollAtisByIcaoCodes } from "services/atisApi"
import { selectActiveAerodrome } from "services/idvsSlice"
import { usePollMetarByIcaoCodes } from "services/metarApi"
import { Box } from "theme-ui"
import { defaultLayout } from "./rwy/layout"
import { LAYOUTS } from "./rwy/layouts"
import { MetarBox } from "./rwy/MetarBox"
import { RunwayStrip } from "./rwy/RunwayStrip"

export const RunwayDisplay = () => {
  const aerodrome = useAppSelector(selectActiveAerodrome)
  usePollMetarByIcaoCodes([aerodrome])
  usePollAtisByIcaoCodes([aerodrome])
  api.useAerodromesByIcaosQuery([aerodrome])

  const runways = useAppSelector((store) =>
    selectDfsAd(store, aerodrome),
  )?.runways
  const { grid, strips, metar } = useMemo(
    () => LAYOUTS[aerodrome] ?? defaultLayout(runways ?? []),
    [aerodrome, runways],
  )

  return (
    <Box
      sx={{
        flexGrow: 9,
        borderWidth: "3px",
        borderStyle: "groove",
        borderColor: "brightshadow",
        position: "relative",
        containerType: "size",
      }}
    >
      {/* cq units resolve against the box above, so the unit is set here */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          lineHeight: 1.2,
          fontSize: `min(calc(100cqw / ${grid.w}), calc(100cqh / ${grid.h}))`,
        }}
      >
        {strips.map((strip) => (
          <RunwayStrip key={strip.runway} strip={strip} grid={grid} />
        ))}
        {metar && <MetarBox box={metar} grid={grid} />}
      </Box>
    </Box>
  )
}
