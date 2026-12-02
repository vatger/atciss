import { configureStore } from "@reduxjs/toolkit"
import { appReducer } from "app/store"
import { api } from "services/api"
import { setActiveFir } from "services/configSlice"
import { toggleRunway } from "services/rccGenerator"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Aerodrome } from "types/dfs"
import { Atis } from "types/vatsim"

import {
  selectRccAerodromeIcao,
  selectRccAtisRunways,
  selectRccConditions,
  selectRccRunwayGroups,
  selectRccRunways,
  selectRccSelectedConditions,
  setRccAerodrome,
  setRccMode,
  setRccRunways,
  setRccUniformCondition,
  setRccZoneCondition,
} from "./rccSlice"

const wet = { conditionCode: 5, deposit: "wet", coverage: 100 } as const

// EDMM's first major aerodrome is EDDM, EDGG's is EDDF.
const makeStore = (fir = "EDMM") => {
  const store = configureStore({
    reducer: appReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(api.middleware),
  })
  store.dispatch(setActiveFir(fir))
  return store
}

const toggle = (
  store: ReturnType<typeof makeStore>,
  icao: string,
  designator: string,
  siblings: string[],
) =>
  store.dispatch(
    setRccRunways({
      icao,
      runways: toggleRunway(
        selectRccRunways(store.getState()),
        designator,
        siblings,
      ),
    }),
  )

describe("rcc aerodrome", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("uses the first major aerodrome of the FIR when nothing was chosen", () => {
    expect(selectRccAerodromeIcao(makeStore().getState())).toBe("EDDM")
  })

  it("keeps a chosen aerodrome of the active FIR and remembers it", () => {
    const store = makeStore()
    store.dispatch(setRccAerodrome("EDDN"))

    expect(selectRccAerodromeIcao(store.getState())).toBe("EDDN")
    expect(JSON.parse(localStorage.getItem("rcc.aerodrome") ?? "null")).toBe(
      "EDDN",
    )
  })

  it("falls back to the first major aerodrome when the choice is not in the FIR", () => {
    const store = makeStore()
    store.dispatch(setRccAerodrome("EDDF"))

    expect(selectRccAerodromeIcao(store.getState())).toBe("EDDM")
  })

  it("follows the FIR without touching the choice, and returns to it", () => {
    const store = makeStore()
    store.dispatch(setRccAerodrome("EDDN"))
    toggle(store, "EDDN", "04", ["22"])
    store.dispatch(
      setRccUniformCondition({ icao: "EDDN", runway: "04", condition: wet }),
    )

    store.dispatch(setActiveFir("EDGG"))
    expect(selectRccAerodromeIcao(store.getState())).toBe("EDDF")
    expect(selectRccRunways(store.getState())).toEqual([])
    expect(selectRccConditions(store.getState())).toEqual({})

    store.dispatch(setActiveFir("EDMM"))
    expect(selectRccAerodromeIcao(store.getState())).toBe("EDDN")
    expect(selectRccRunways(store.getState())).toEqual(["04"])
    expect(selectRccConditions(store.getState())["04"]).toBeDefined()
  })

  it("keeps the runways of each aerodrome apart", () => {
    const store = makeStore()
    toggle(store, "EDDM", "08L", ["26R"])
    store.dispatch(setRccAerodrome("EDDN"))
    expect(selectRccRunways(store.getState())).toEqual([])

    toggle(store, "EDDN", "10", ["28"])
    store.dispatch(setRccAerodrome("EDDM"))
    expect(selectRccRunways(store.getState())).toEqual(["08L"])
  })
})

describe("rcc runway selection", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("selects a runway and replaces its sibling direction", () => {
    const store = makeStore()
    toggle(store, "EDDM", "04", ["22"])
    expect(selectRccRunways(store.getState())).toEqual(["04"])

    toggle(store, "EDDM", "22", ["04"])
    expect(selectRccRunways(store.getState())).toEqual(["22"])
  })

  it("deselects a runway when it is toggled again", () => {
    const store = makeStore()
    toggle(store, "EDDM", "04", ["22"])
    toggle(store, "EDDM", "04", ["22"])
    expect(selectRccRunways(store.getState())).toEqual([])
  })
})

describe("rcc conditions", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  const zone = (updates: object) =>
    setRccZoneCondition({ icao: "EDDM", runway: "04", zone: "mid", updates })

  it("sets all three thirds as independent copies in easy mode", () => {
    const store = makeStore()
    store.dispatch(
      setRccUniformCondition({ icao: "EDDM", runway: "04", condition: wet }),
    )
    const { tdz, mid, end } = selectRccConditions(store.getState())["04"]

    expect([tdz, mid, end]).toEqual([wet, wet, wet])
    expect(mid).not.toBe(tdz)
  })

  it("fills deposit and coverage when the condition code is 6", () => {
    const store = makeStore()
    store.dispatch(zone({ conditionCode: 6 }))
    expect(selectRccConditions(store.getState())["04"].mid).toEqual({
      conditionCode: 6,
      deposit: "dry",
      coverage: 100,
    })
  })

  it("clears the dry defaults when the condition code changes away from 6", () => {
    const store = makeStore()
    store.dispatch(zone({ conditionCode: 6 }))
    store.dispatch(zone({ conditionCode: 5 }))
    expect(selectRccConditions(store.getState())["04"].mid).toEqual({
      conditionCode: 5,
    })
  })

  it("keeps a chosen deposit when only the condition code changes", () => {
    const store = makeStore()
    store.dispatch(zone({ deposit: "ice", coverage: 50 }))
    store.dispatch(zone({ conditionCode: 2 }))
    expect(selectRccConditions(store.getState())["04"].mid).toEqual({
      conditionCode: 2,
      deposit: "ice",
      coverage: 50,
    })
  })

  it("clears the conditions of every aerodrome and persists the mode when the mode changes", () => {
    const store = makeStore()
    store.dispatch(
      setRccUniformCondition({ icao: "EDDM", runway: "04", condition: wet }),
    )
    store.dispatch(
      setRccUniformCondition({ icao: "EDDN", runway: "10", condition: wet }),
    )
    store.dispatch(setRccMode("advanced"))

    expect(store.getState().rcc.mode).toBe("advanced")
    expect(selectRccConditions(store.getState())).toEqual({})
    store.dispatch(setRccAerodrome("EDDN"))
    expect(selectRccConditions(store.getState())).toEqual({})
    expect(JSON.parse(localStorage.getItem("rcc.mode") ?? "null")).toBe(
      "advanced",
    )
  })

  it("keeps conditions when the current mode is selected again", () => {
    const store = makeStore()
    store.dispatch(
      setRccUniformCondition({ icao: "EDDM", runway: "04", condition: wet }),
    )
    store.dispatch(setRccMode("easy"))
    expect(selectRccConditions(store.getState())["04"]).toBeDefined()
  })

  it("only reports conditions of selected runways", () => {
    const store = makeStore()
    store.dispatch(
      setRccUniformCondition({ icao: "EDDM", runway: "04", condition: wet }),
    )
    store.dispatch(
      setRccUniformCondition({ icao: "EDDM", runway: "22", condition: wet }),
    )
    toggle(store, "EDDM", "22", ["04"])

    expect(Object.keys(selectRccSelectedConditions(store.getState()))).toEqual([
      "22",
    ])
  })
})

describe("rcc initial state", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it("falls back to easy mode for an unknown stored mode", async () => {
    localStorage.setItem("rcc.mode", JSON.stringify("ez"))
    const { rccReducer: fresh } = await import("./rccSlice")
    expect(fresh(undefined, { type: "init" }).mode).toBe("easy")
  })

  it("restores the stored mode and aerodrome", async () => {
    localStorage.setItem("rcc.mode", JSON.stringify("advanced"))
    localStorage.setItem("rcc.aerodrome", JSON.stringify("EDDF"))
    const { rccReducer: fresh } = await import("./rccSlice")
    expect(fresh(undefined, { type: "init" })).toMatchObject({
      mode: "advanced",
      aerodrome: "EDDF",
    })
  })
})

describe("rcc aerodrome data", () => {
  const direction = (designator: string) => ({ designator })
  const eddf = {
    runways: [
      { directions: [direction("07L"), direction("25R")] },
      { directions: [direction("07C"), direction("25C")] },
      { directions: [direction("07R"), direction("25L")] },
      { directions: [direction("18"), direction("36")] },
      { directions: [direction("07Y"), direction("25Y")] },
    ],
  } as unknown as Aerodrome

  const setup = async (runwaysInUse?: string[]) => {
    const store = makeStore("EDGG")
    await store.dispatch(
      api.util.upsertQueryData("aerodromesByIcaos", ["EDDF"], { EDDF: eddf }),
    )
    await store.dispatch(
      api.util.upsertQueryData(
        "atisByIcaoCodes",
        ["EDDF"],
        runwaysInUse ? { EDDF: { runways_in_use: runwaysInUse } as Atis } : {},
      ),
    )
    return store
  }

  beforeEach(() => {
    localStorage.clear()
  })

  it("groups runways by strip and leaves out the excluded directions", async () => {
    const store = await setup()

    expect(selectRccAerodromeIcao(store.getState())).toBe("EDDF")
    expect(selectRccRunwayGroups(store.getState())).toEqual([
      ["07L", "25R"],
      ["07C", "25C"],
      ["07R", "25L"],
      ["18"],
    ])
  })

  it("derives one direction per runway from the runways in use on the ATIS", async () => {
    // 36 is excluded for EDDF, so it is not offered or selected.
    const store = await setup(["25C", "25R", "36", "18"])

    expect(selectRccAtisRunways(store.getState())).toEqual(["25R", "25C", "18"])
  })

  it("derives no runways without an ATIS", async () => {
    const store = await setup()

    expect(selectRccAtisRunways(store.getState())).toEqual([])
  })

  it("selects the runways in use on the ATIS until the user chooses", async () => {
    const store = await setup(["25C", "25R", "36", "18"])

    expect(selectRccRunways(store.getState())).toEqual(["25R", "25C", "18"])
  })

  it("has no runways until the aerodrome and ATIS data exist, then follows them", async () => {
    const store = makeStore("EDGG")
    expect(selectRccRunways(store.getState())).toEqual([])

    await store.dispatch(
      api.util.upsertQueryData("aerodromesByIcaos", ["EDDF"], { EDDF: eddf }),
    )
    await store.dispatch(
      api.util.upsertQueryData("atisByIcaoCodes", ["EDDF"], {
        EDDF: { runways_in_use: ["25R"] } as Atis,
      }),
    )
    expect(selectRccRunways(store.getState())).toEqual(["25R"])

    await store.dispatch(
      api.util.upsertQueryData("atisByIcaoCodes", ["EDDF"], {
        EDDF: { runways_in_use: ["07C"] } as Atis,
      }),
    )
    expect(selectRccRunways(store.getState())).toEqual(["07C"])
  })

  it("starts from the ATIS runways when the user toggles one", async () => {
    const store = await setup(["25C", "25R"])
    toggle(store, "EDDF", "18", [])

    expect(selectRccRunways(store.getState())).toEqual(["25R", "25C", "18"])
  })

  it("keeps the user's selection, even an empty one, when the ATIS changes", async () => {
    const store = await setup(["25R"])
    toggle(store, "EDDF", "25R", ["07L"])
    expect(selectRccRunways(store.getState())).toEqual([])

    await store.dispatch(
      api.util.upsertQueryData("atisByIcaoCodes", ["EDDF"], {
        EDDF: { runways_in_use: ["25C"] } as Atis,
      }),
    )
    expect(selectRccRunways(store.getState())).toEqual([])
  })
})
