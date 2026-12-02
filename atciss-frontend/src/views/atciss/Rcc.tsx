import { skipToken } from "@reduxjs/toolkit/query"
import { useAppSelector } from "app/hooks"
import { SidebarLayout } from "components/SidebarLayout"
import { AirportWx } from "components/atciss/rcc/AirportWx"
import { RccControls } from "components/atciss/rcc/RccControls"
import { RccHelp } from "components/atciss/rcc/RccHelp"
import { RccPreview } from "components/atciss/rcc/RccPreview"
import { RunwayConditionForm } from "components/atciss/rcc/RunwayConditionForm"
import { useEffect, useState } from "react"
import { api } from "services/api"
import { usePollAtisByIcaoCodes } from "services/atisApi"
import { generateRcc } from "services/rccGenerator"
import {
  selectRccAerodromeIcao,
  selectRccRunways,
  selectRccSelectedConditions,
} from "services/rccSlice"
import { Box, Flex, Text, ThemeUIStyleObject } from "theme-ui"

// The report time is rounded to ten minutes, so keep it from going stale.
const useNow = (intervalMs: number) => {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(interval)
  }, [intervalMs])

  return now
}

export const Rcc = ({ sx }: { sx?: ThemeUIStyleObject }) => {
  const icao = useAppSelector(selectRccAerodromeIcao)
  const runways = useAppSelector(selectRccRunways)
  const conditions = useAppSelector(selectRccSelectedConditions)
  const now = useNow(10_000)

  // The selectors read the runways and the ATIS of the aerodrome from here.
  api.useAerodromesByIcaosQuery(icao ? [icao] : skipToken)
  usePollAtisByIcaoCodes(icao ? [icao] : skipToken)

  return (
    <SidebarLayout sx={sx}>
      <Flex sx={{ flexDirection: "column", padding: 2, gap: 3 }}>
        <AirportWx />
        {runways.map((runway) => (
          <Box key={runway}>
            <Text variant="label" sx={{ display: "block", mb: 2 }}>
              RWY {runway}
            </Text>
            <RunwayConditionForm runway={runway} />
          </Box>
        ))}
        <RccPreview code={generateRcc(conditions, now)} />
        <RccHelp />
      </Flex>
      <RccControls />
    </SidebarLayout>
  )
}
