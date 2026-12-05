import { useAppDispatch, useAppSelector } from "app/hooks"
import { XmSelect } from "components/atciss/XmSelect"
import {
  selectRccAerodromeIcao,
  selectRccConditions,
  selectRccMode,
  setRccUniformCondition,
  setRccZoneCondition,
} from "services/rccSlice"
import { RUNWAY_ZONES, incompleteZones } from "services/rccGenerator"
import { Box, Button, Grid, Text } from "theme-ui"
import { Deposit, RunwayCondition } from "types/rcc"

const easyOptions: { label: string; condition: RunwayCondition }[] = [
  {
    label: "Dry",
    condition: { conditionCode: 6, deposit: "dry", coverage: 100 },
  },
  {
    label: "Wet",
    condition: { conditionCode: 5, deposit: "wet", coverage: 100 },
  },
  {
    label: "Snow",
    condition: { conditionCode: 5, deposit: "dry_snow", coverage: 100 },
  },
  {
    label: "Slippery Wet",
    condition: { conditionCode: 3, deposit: "slippery_wet", coverage: 100 },
  },
]

const deposits: Deposit[] = [
  "wet",
  "frost",
  "slush",
  "dry_snow",
  "wet_snow",
  "slippery_wet",
  "ice",
  "compacted_snow",
  "standing_water",
]

const depositLabel = (deposit: Deposit) =>
  deposit.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())

export const RunwayConditionForm = ({ runway }: { runway: string }) => {
  const dispatch = useAppDispatch()
  const icao = useAppSelector(selectRccAerodromeIcao)
  const mode = useAppSelector(selectRccMode)
  const condition = useAppSelector(selectRccConditions)[runway]
  const incomplete = incompleteZones(condition)

  if (!icao) return null

  if (mode === "easy") {
    const active = condition?.tdz

    return (
      <Box>
        <Grid
          sx={{
            gridTemplateColumns: "repeat(auto-fill, minmax(8em, 1fr))",
            gap: 2,
          }}
        >
          {easyOptions.map(({ label, condition: option }) => (
            <Button
              key={label}
              variant={
                active?.conditionCode === option.conditionCode &&
                active.deposit === option.deposit
                  ? "selectedSecondaryNav"
                  : "secondaryNav"
              }
              onClick={() =>
                dispatch(
                  setRccUniformCondition({ icao, runway, condition: option }),
                )
              }
            >
              {label}
            </Button>
          ))}
        </Grid>
        {incomplete.length > 0 && (
          <Text sx={{ display: "block", mt: 1, color: "orange", fontSize: 1 }}>
            Select a surface condition to include this runway.
          </Text>
        )}
      </Box>
    )
  }

  return (
    <Box>
      <Grid sx={{ gridTemplateColumns: ["1fr", "1fr 1fr 1fr"], gap: 3 }}>
        {RUNWAY_ZONES.map(({ key, label }) => {
          const zone = condition?.[key]
          const zoneIncomplete = incomplete.some((z) => z.key === key)

          return (
            <Box key={key}>
              <Text
                variant="label"
                sx={{
                  display: "block",
                  mb: 1,
                  color: zoneIncomplete ? "orange" : "text",
                }}
              >
                {label}
              </Text>

              <Text variant="label" sx={{ display: "block", fontSize: 0 }}>
                Runway condition code
              </Text>
              <XmSelect
                sx={{ width: "100%", mb: 2 }}
                value={zone?.conditionCode ?? ""}
                onChange={(e) =>
                  dispatch(
                    setRccZoneCondition({
                      icao,
                      runway,
                      zone: key,
                      updates: { conditionCode: Number(e.target.value) },
                    }),
                  )
                }
              >
                <option value="" disabled>
                  Select RWYCC
                </option>
                {[6, 5, 4, 3, 2, 1, 0].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </XmSelect>

              {zone?.conditionCode !== 6 && (
                <>
                  <Text variant="label" sx={{ display: "block", fontSize: 0 }}>
                    Deposit
                  </Text>
                  <XmSelect
                    sx={{ width: "100%", mb: 2 }}
                    value={zone?.deposit ?? ""}
                    onChange={(e) =>
                      dispatch(
                        setRccZoneCondition({
                          icao,
                          runway,
                          zone: key,
                          updates: { deposit: e.target.value as Deposit },
                        }),
                      )
                    }
                  >
                    <option value="" disabled>
                      Select deposit
                    </option>
                    {deposits.map((deposit) => (
                      <option key={deposit} value={deposit}>
                        {depositLabel(deposit)}
                      </option>
                    ))}
                  </XmSelect>

                  <Text variant="label" sx={{ display: "block", fontSize: 0 }}>
                    Coverage
                  </Text>
                  <XmSelect
                    sx={{ width: "100%" }}
                    value={zone?.coverage ?? ""}
                    onChange={(e) =>
                      dispatch(
                        setRccZoneCondition({
                          icao,
                          runway,
                          zone: key,
                          updates: { coverage: Number(e.target.value) },
                        }),
                      )
                    }
                  >
                    <option value="" disabled>
                      Select coverage
                    </option>
                    {[100, 75, 50, 25].map((coverage) => (
                      <option key={coverage} value={coverage}>
                        {coverage}%
                      </option>
                    ))}
                  </XmSelect>
                </>
              )}
            </Box>
          )
        })}
      </Grid>
      {incomplete.length > 0 && (
        <Text sx={{ display: "block", mt: 1, color: "orange", fontSize: 1 }}>
          Complete {incomplete.map((z) => z.label).join(", ")} to include this
          runway.
        </Text>
      )}
    </Box>
  )
}
