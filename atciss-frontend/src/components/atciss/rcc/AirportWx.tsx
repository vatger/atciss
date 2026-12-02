import { skipToken } from "@reduxjs/toolkit/query"
import { useAppSelector } from "app/hooks"
import { selectAtis } from "services/atisApi"
import { usePollRawMetar } from "services/metarApi"
import { selectRccAerodromeIcao } from "services/rccSlice"
import { Box, Text } from "theme-ui"

export const AirportWx = () => {
  const icao = useAppSelector(selectRccAerodromeIcao)
  const atis = useAppSelector((store) =>
    icao ? selectAtis(store, icao) : undefined,
  )
  const { data: rawMetar } = usePollRawMetar(icao ?? skipToken)

  return (
    <>
      {atis?.text_atis.trim() && (
        <Box>
          <Text variant="label">ATIS</Text>
          <Box sx={{ p: 2, mt: 2, borderStyle: "inset" }}>
            <pre>{atis.text_atis}</pre>
          </Box>
        </Box>
      )}
      {rawMetar && (
        <Box>
          <Text variant="label">METAR</Text>
          <Box sx={{ p: 2, mt: 2, borderStyle: "inset" }}>
            <pre>{rawMetar.replace(/.*?[A-Z]{4}\s/, "")}</pre>
          </Box>
        </Box>
      )}
    </>
  )
}
