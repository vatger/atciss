import { useAppDispatch, useAppSelector } from "app/hooks"
import { XmSelect } from "components/atciss/XmSelect"
import { selectFirMajorAerodromes } from "services/configSlice"
import { selectRccAerodromeIcao, setRccAerodrome } from "services/rccSlice"
import { Box, Link, Text } from "theme-ui"

export const AirportSelector = () => {
  const dispatch = useAppDispatch()
  const icao = useAppSelector(selectRccAerodromeIcao)
  const majorAerodromes = useAppSelector(selectFirMajorAerodromes)

  return (
    <Box>
      <Text variant="label">Airport</Text>
      <XmSelect
        sx={{ width: "100%", mt: 1 }}
        value={icao ?? ""}
        onChange={(e) => dispatch(setRccAerodrome(e.target.value))}
      >
        {majorAerodromes.toSorted().map((ad) => (
          <option key={ad} value={ad}>
            {ad}
          </option>
        ))}
      </XmSelect>
      {icao && (
        <Link
          href={`https://atis.guru/atis/${icao}`}
          target="_blank"
          rel="noreferrer"
          sx={{ display: "block", mt: 2 }}
        >
          ATIS.guru (real-world ATIS, may be outdated)
        </Link>
      )}
    </Box>
  )
}
