import { PayloadAction, createSelector, createSlice } from "@reduxjs/toolkit"
import { AD_SETUP } from "app/config"
import { selectDfsAd } from "services/aerodrome"
import { selectAtis } from "services/atisApi"
import { selectFirMajorAerodromes } from "services/configSlice"
import {
  DraftRunwayCondition,
  DraftRunwayConditions,
  RccMode,
  RunwayCondition,
  RunwayZone,
} from "types/rcc"
import { Runway } from "types/dfs"
import { RootState } from "../app/store"
import { localStorageOrDefault, setLocalStorage } from "../app/utils"

interface AerodromeState {
  // The user's selection. `null` until they touch the runway buttons, then the
  // runways in use on the ATIS apply, see selectRccRunways.
  runways: string[] | null
  conditions: Record<string, DraftRunwayConditions>
}

interface RccState {
  // The user's choice. It can belong to another FIR than the active one, see
  // selectRccAerodromeIcao.
  aerodrome: string | null
  byAerodrome: Record<string, AerodromeState>
  mode: RccMode
}

const emptyAerodrome = (): AerodromeState => ({
  runways: null,
  conditions: {},
})
const EMPTY_AERODROME = emptyAerodrome()

const storedMode = localStorageOrDefault<string>("rcc.mode", "easy")

const rccSlice = createSlice({
  name: "rcc",
  initialState: {
    aerodrome: localStorageOrDefault<string | null>("rcc.aerodrome", null),
    byAerodrome: {},
    mode: storedMode === "advanced" ? "advanced" : "easy",
  } as RccState,
  reducers: {
    setRccAerodrome(state, { payload: icao }: PayloadAction<string>) {
      state.aerodrome = setLocalStorage("rcc.aerodrome", icao)
    },
    setRccRunways(
      state,
      {
        payload: { icao, runways },
      }: PayloadAction<{ icao: string; runways: string[] }>,
    ) {
      const aerodrome = (state.byAerodrome[icao] ??= emptyAerodrome())
      aerodrome.runways = runways
    },
    setRccZoneCondition(
      state,
      {
        payload: { icao, runway, zone, updates },
      }: PayloadAction<{
        icao: string
        runway: string
        zone: RunwayZone
        updates: DraftRunwayCondition
      }>,
    ) {
      const { conditions } = (state.byAerodrome[icao] ??= emptyAerodrome())
      const runwayConditions = (conditions[runway] ??= {})
      const existing = runwayConditions[zone] ?? {}
      const next: DraftRunwayCondition = { ...existing, ...updates }

      if (updates.conditionCode === 6) {
        next.deposit = "dry"
        next.coverage = 100
      } else if (
        updates.conditionCode !== undefined &&
        existing.deposit === "dry" &&
        existing.coverage === 100
      ) {
        delete next.deposit
        delete next.coverage
      }

      runwayConditions[zone] = next
    },
    setRccUniformCondition(
      state,
      {
        payload: { icao, runway, condition },
      }: PayloadAction<{
        icao: string
        runway: string
        condition: RunwayCondition
      }>,
    ) {
      const { conditions } = (state.byAerodrome[icao] ??= emptyAerodrome())
      conditions[runway] = {
        tdz: { ...condition },
        mid: { ...condition },
        end: { ...condition },
      }
    },
    setRccMode(state, { payload: mode }: PayloadAction<RccMode>) {
      if (mode === state.mode) return
      state.mode = setLocalStorage("rcc.mode", mode)
      for (const aerodrome of Object.values(state.byAerodrome)) {
        aerodrome.conditions = {}
      }
    },
  },
})

const runwayGroupsOf = (icao: string, runways: Runway[]) => {
  const excluded = AD_SETUP[icao]?.rccExcludedRunways ?? []

  return runways
    .map((runway) =>
      runway.directions
        .map((direction) => direction.designator)
        .filter((designator) => !excluded.includes(designator)),
    )
    .filter((group) => group.length > 0)
}

/**
 * The aerodrome in use: the user's choice if it is one of the active FIR's
 * major aerodromes, otherwise the FIR's first one. Follows the FIR without
 * having to correct the stored choice.
 */
export const selectRccAerodromeIcao = createSelector(
  (store: RootState) => store.rcc.aerodrome,
  selectFirMajorAerodromes,
  (chosen, majorAerodromes) =>
    chosen && majorAerodromes.includes(chosen)
      ? chosen
      : (majorAerodromes[0] ?? null),
)

const selectRccAerodromeState = (store: RootState) => {
  const icao = selectRccAerodromeIcao(store)
  return (icao && store.rcc.byAerodrome[icao]) || EMPTY_AERODROME
}

const selectRccStoredRunways = (store: RootState) =>
  selectRccAerodromeState(store).runways
export const selectRccConditions = (store: RootState) =>
  selectRccAerodromeState(store).conditions
export const selectRccMode = (store: RootState) => store.rcc.mode

export const selectRccRunwayGroups = createSelector(
  selectRccAerodromeIcao,
  (store: RootState) => {
    const icao = selectRccAerodromeIcao(store)
    return icao ? selectDfsAd(store, icao) : undefined
  },
  (icao, aerodrome) =>
    icao ? runwayGroupsOf(icao, aerodrome?.runways ?? []) : [],
)

/** One direction per runway: the one the online ATIS has in use. */
export const selectRccAtisRunways = createSelector(
  selectRccRunwayGroups,
  (store: RootState) => {
    const icao = selectRccAerodromeIcao(store)
    return icao ? selectAtis(store, icao)?.runways_in_use : undefined
  },
  (groups, inUse = []) =>
    groups.flatMap((group) => {
      const active = group.find((designator) => inUse.includes(designator))
      return active ? [active] : []
    }),
)

/**
 * The selected runways: the user's selection, or the runways in use on the
 * ATIS as long as they haven't made one.
 */
export const selectRccRunways = createSelector(
  selectRccStoredRunways,
  selectRccAtisRunways,
  (stored, atisRunways) => stored ?? atisRunways,
)

export const selectRccSelectedConditions = createSelector(
  selectRccRunways,
  selectRccConditions,
  (runways, conditions) =>
    Object.fromEntries(
      runways.flatMap((runway) =>
        conditions[runway] ? [[runway, conditions[runway]]] : [],
      ),
    ),
)

export const {
  setRccAerodrome,
  setRccRunways,
  setRccZoneCondition,
  setRccUniformCondition,
  setRccMode,
} = rccSlice.actions
export const { reducer: rccReducer } = rccSlice
