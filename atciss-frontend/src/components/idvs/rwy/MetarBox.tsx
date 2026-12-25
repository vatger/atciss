import { useAppSelector } from "app/hooks"
import { z3, z4 } from "app/utils"
import { XmTextarea } from "components/atciss/XmTextarea"
import { selectActiveAerodrome } from "services/idvsSlice"
import { selectMetar } from "services/metarApi"
import { Metar } from "types/wx"
import { BoxLayout } from "./layout"

// visibility, weather, clouds, temperature <tab> dewpoint
// The parsed METAR has no CAVOK flag. Only the observation counts, not a
// "BECMG CAVOK" in the trend.
const isCavok = (metar: Metar) =>
  /\bCAVOK\b/.test(metar.raw.split(/\s(?:BECMG|TEMPO|RMK)\b/)[0])

const cloudGroups = (metar: Metar) =>
  metar.clouds
    .map((clouds) =>
      ["NCD", "NSC"].includes(clouds.cover)
        ? clouds.cover
        : `${clouds.cover}${clouds.height ? z3(clouds.height / 100) : "///"}${
            clouds.type ?? ""
          }`,
    )
    .join(" ")

const metarLines = (metar: Metar) => {
  const cavok = isCavok(metar)

  return [
    cavok && metar.vis.length === 0
      ? "9999"
      : metar.vis.map((v) => z4(v)).join(" "),
    metar.weather.join(" "),
    cavok ? "CAVOK" : cloudGroups(metar),
    `${metar.temp}\t${metar.dewpt}`,
  ]
}

export const MetarBox = ({
  box,
  grid,
}: {
  box: BoxLayout
  grid: { w: number; h: number }
}) => {
  const aerodrome = useAppSelector(selectActiveAerodrome)
  const metar = useAppSelector((store) =>
    selectMetar(store, aerodrome),
  )?.current

  const pct = (value: number, of: number) => `${(value / of) * 100}%`

  return (
    <XmTextarea
      readOnly
      value={metar ? metarLines(metar).join("\n") : ""}
      sx={{
        position: "absolute",
        left: pct(box.x, grid.w),
        top: pct(box.y, grid.h),
        width: pct(box.w, grid.w),
        height: pct(box.h, grid.h),
        fontSize: "1.45em",
        lineHeight: 1.2,
        fontFamily: "monospace",
        resize: "none",
        backgroundColor: "primary",
      }}
    />
  )
}
