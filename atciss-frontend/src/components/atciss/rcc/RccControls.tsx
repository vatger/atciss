import { useAppDispatch, useAppSelector } from "app/hooks"
import { AirportSelector } from "components/atciss/rcc/AirportSelector"
import { RunwaySelector } from "components/atciss/rcc/RunwaySelector"
import { selectRccMode, setRccMode } from "services/rccSlice"
import { Box, Button, Flex, Text } from "theme-ui"

export const RccControls = () => {
  const dispatch = useAppDispatch()
  const mode = useAppSelector(selectRccMode)

  return (
    <Flex
      sx={{ flexDirection: "column", gap: 3, overflow: "hidden", padding: 2 }}
    >
      <AirportSelector />
      <RunwaySelector />
      <Box>
        <Text variant="label">Mode</Text>
        <Flex sx={{ gap: 2, mt: 2 }}>
          <Button
            variant={mode === "easy" ? "selectedSecondaryNav" : "secondaryNav"}
            sx={{ flex: 1 }}
            onClick={() => dispatch(setRccMode("easy"))}
          >
            Easy
          </Button>
          <Button
            variant={
              mode === "advanced" ? "selectedSecondaryNav" : "secondaryNav"
            }
            sx={{ flex: 1 }}
            onClick={() => dispatch(setRccMode("advanced"))}
          >
            Advanced
          </Button>
        </Flex>
      </Box>
    </Flex>
  )
}
