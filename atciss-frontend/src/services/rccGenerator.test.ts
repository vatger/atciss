import { describe, expect, it } from "vitest"
import { RunwayCondition, RunwayConditions } from "types/rcc"

import { generateRcc, orderRunwayGroups, toggleRunway } from "./rccGenerator"

const third = (
  conditionCode: number,
  deposit: RunwayCondition["deposit"],
  coverage: number,
): RunwayCondition => ({ conditionCode, deposit, coverage })

const uniform = (condition: RunwayCondition): RunwayConditions => ({
  tdz: { ...condition },
  mid: { ...condition },
  end: { ...condition },
})

const at = (time: string) => new Date(`2026-01-01T${time}:00Z`)

describe("generateRcc", () => {
  it("returns null when there are no runways", () => {
    expect(generateRcc({})).toBeNull()
  })

  it("skips runways with an incomplete third", () => {
    const result = generateRcc({
      "07L": {
        tdz: third(5, "wet", 100),
        mid: third(5, "wet", 100),
        end: { conditionCode: 5 },
      },
    })

    expect(result).toBeNull()
  })

  it("collapses a uniform dry runway to a single RWYCC line without a deposit line", () => {
    const result = generateRcc(
      { "25R": uniform(third(6, "dry", 100)) },
      at("10:23"),
    )

    expect(result).toBe("RWY COND RWY 25R AT TIME 1020 RWYCC 6")
  })

  it("collapses matching deposit and coverage to TOTAL RWY even with a split RWYCC", () => {
    const result = generateRcc(
      {
        "09": {
          tdz: third(5, "frost", 75),
          mid: third(4, "frost", 75),
          end: third(4, "frost", 75),
        },
      },
      at("06:07"),
    )

    expect(result).toBe(
      "RWY COND RWY 09 AT TIME 0600 RWYCC TDZ 5 MID 4 END 4 DEPOSIT TOTAL RWY FROST 75 PCT",
    )
  })

  it("reports each third individually when deposit or coverage differ, skipping dry thirds", () => {
    const result = generateRcc(
      {
        "16C": {
          tdz: third(6, "dry", 100),
          mid: third(4, "wet_snow", 50),
          end: third(3, "slippery_wet", 75),
        },
      },
      at("14:59"),
    )

    expect(result).toBe(
      "RWY COND RWY 16C AT TIME 1450 RWYCC TDZ 6 MID 4 END 3 DEPOSIT MID WET SNOW 50 PCT END SLIPPERY WET 75 PCT",
    )
  })

  it("joins multiple complete runways on separate lines", () => {
    const result = generateRcc(
      {
        "07L": uniform(third(6, "dry", 100)),
        "25R": uniform(third(5, "wet", 100)),
      },
      at("00:00"),
    )

    expect(result).toBe(
      "RWY COND RWY 07L AT TIME 0000 RWYCC 6\nRWY COND RWY 25R AT TIME 0000 RWYCC 5 DEPOSIT TOTAL RWY WET 100 PCT",
    )
  })
})

describe("orderRunwayGroups", () => {
  it("lists the lower heading of a runway first", () => {
    expect(orderRunwayGroups([["22", "04"]])).toEqual([["04", "22"]])
  })

  it("orders parallel runways left, right", () => {
    expect(
      orderRunwayGroups([
        ["26L", "08R"],
        ["26R", "08L"],
      ]),
    ).toEqual([
      ["08L", "26R"],
      ["08R", "26L"],
    ])
  })

  it("orders parallel runways left, center, right and other runways after them", () => {
    expect(
      orderRunwayGroups([
        ["36", "18"],
        ["07R", "25L"],
        ["25C", "07C"],
        ["07L", "25R"],
      ]),
    ).toEqual([
      ["07L", "25R"],
      ["07C", "25C"],
      ["07R", "25L"],
      ["18", "36"],
    ])
  })

  it("sorts a runway with a single direction in by its heading", () => {
    expect(orderRunwayGroups([["18"], ["09"], ["25R", "07L"]])).toEqual([
      ["07L", "25R"],
      ["09"],
      ["18"],
    ])
  })
})

describe("toggleRunway", () => {
  it("selects a runway direction", () => {
    expect(toggleRunway([], "04", ["22"])).toEqual(["04"])
  })

  it("replaces the other direction of the same runway", () => {
    expect(toggleRunway(["04"], "22", ["04"])).toEqual(["22"])
  })

  it("deselects a selected runway direction", () => {
    expect(toggleRunway(["04"], "04", ["22"])).toEqual([])
  })

  it("keeps the runways of other strips", () => {
    expect(toggleRunway(["25R", "25C"], "07L", ["25R"])).toEqual(["25C", "07L"])
  })
})
