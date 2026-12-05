import { useAppDispatch, useAppSelector } from "app/hooks"
import { orderRunwayGroups, toggleRunway } from "services/rccGenerator"
import {
  selectRccAerodromeIcao,
  selectRccRunwayGroups,
  selectRccRunways,
  setRccRunways,
} from "services/rccSlice"
import { Box, Button, Flex, Grid, Text } from "theme-ui"

export const RunwaySelector = () => {
  const dispatch = useAppDispatch()
  const icao = useAppSelector(selectRccAerodromeIcao)
  const groups = useAppSelector(selectRccRunwayGroups)
  const selected = useAppSelector(selectRccRunways)

  if (!icao) return null

  return (
    <Box>
      <Text variant="label">Active runways</Text>
      {groups.length > 0 ? (
        <Flex sx={{ flexDirection: "column", gap: 2, mt: 2 }}>
          {orderRunwayGroups(groups).map((group) => (
            <Grid
              key={group.join("/")}
              sx={{ gridTemplateColumns: "1fr 1fr", gap: 2 }}
            >
              {group.map((designator) => (
                <Button
                  key={designator}
                  variant={
                    selected.includes(designator)
                      ? "selectedSecondaryNav"
                      : "secondaryNav"
                  }
                  onClick={() =>
                    dispatch(
                      setRccRunways({
                        icao,
                        runways: toggleRunway(
                          selected,
                          designator,
                          group.filter((d) => d !== designator),
                        ),
                      }),
                    )
                  }
                >
                  {designator}
                </Button>
              ))}
            </Grid>
          ))}
        </Flex>
      ) : (
        <Text sx={{ display: "block", mt: 2 }}>
          No runway data available for this aerodrome.
        </Text>
      )}
    </Box>
  )
}
