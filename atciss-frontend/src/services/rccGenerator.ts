import {
  Deposit,
  DraftRunwayCondition,
  DraftRunwayConditions,
  RunwayCondition,
  RunwayConditions,
  RunwayZone,
} from "types/rcc"

export const RUNWAY_ZONES: { key: RunwayZone; label: string }[] = [
  { key: "tdz", label: "TDZ" },
  { key: "mid", label: "MID" },
  { key: "end", label: "END" },
]

const utcTimeRoundedToTen = (now: Date) => {
  const hour = now.getUTCHours().toString().padStart(2, "0")
  const minute = Math.floor(now.getUTCMinutes() / 10) * 10

  return `${hour}${minute.toString().padStart(2, "0")}`
}

const formatDeposit = (deposit: Deposit) =>
  deposit.replaceAll("_", " ").toUpperCase()

export const isZoneComplete = (
  zone: DraftRunwayCondition | undefined,
): zone is RunwayCondition =>
  zone?.conditionCode !== undefined &&
  zone.deposit !== undefined &&
  zone.coverage !== undefined

export const incompleteZones = (condition: DraftRunwayConditions | undefined) =>
  RUNWAY_ZONES.filter(({ key }) => !isZoneComplete(condition?.[key]))

const isComplete = (
  condition: DraftRunwayConditions | undefined,
): condition is RunwayConditions => incompleteZones(condition).length === 0

const sections = (condition: RunwayConditions) =>
  RUNWAY_ZONES.map(({ key, label }) => [label, condition[key]] as const)

const allEqual = <T>(values: T[]) => values.every((v) => v === values[0])

const buildRwyccLine = (condition: RunwayConditions) => {
  const codes = sections(condition).map(([, c]) => c.conditionCode)

  return allEqual(codes)
    ? `RWYCC ${codes[0]}`
    : `RWYCC ${sections(condition)
        .map(([label, c]) => `${label} ${c.conditionCode}`)
        .join(" ")}`
}

const buildDepositLine = (condition: RunwayConditions) => {
  const wetSections = sections(condition).filter(
    ([, c]) => c.conditionCode !== 6,
  )
  if (wetSections.length === 0) return null

  const { tdz } = condition
  if (
    allEqual(sections(condition).map(([, c]) => c.deposit)) &&
    allEqual(sections(condition).map(([, c]) => c.coverage))
  ) {
    return `DEPOSIT TOTAL RWY ${formatDeposit(tdz.deposit)} ${tdz.coverage} PCT`
  }

  return `DEPOSIT ${wetSections
    .map(
      ([label, c]) => `${label} ${formatDeposit(c.deposit)} ${c.coverage} PCT`,
    )
    .join(" ")}`
}

/** Builds the vATIS "airport conditions" text, skipping incomplete runways. */
export const generateRcc = (
  input: Record<string, DraftRunwayConditions>,
  now = new Date(),
) => {
  const time = utcTimeRoundedToTen(now)

  const lines = Object.entries(input).flatMap(([runway, condition]) =>
    isComplete(condition)
      ? [
          [
            `RWY COND RWY ${runway} AT TIME ${time}`,
            buildRwyccLine(condition),
            buildDepositLine(condition),
          ]
            .filter((part) => part !== null)
            .join(" "),
        ]
      : [],
  )

  return lines.length > 0 ? lines.join("\n") : null
}

const headingOf = (designator: string) => parseInt(designator.slice(0, 2), 10)

const SUFFIX_ORDER = ["L", "C", "R"]

const suffixRank = (designator: string) => {
  const rank = SUFFIX_ORDER.indexOf(designator.slice(2))
  return rank === -1 ? SUFFIX_ORDER.length : rank
}

/**
 * Orders runways for display, one row per runway. The directions of a runway
 * are sorted by heading (07L, 25R) and the runways by their lowest heading,
 * with parallel runways in L, C, R order.
 */
export const orderRunwayGroups = (runwayGroups: string[][]) =>
  runwayGroups
    .map((group) => group.toSorted((a, b) => headingOf(a) - headingOf(b)))
    .sort(
      ([a], [b]) =>
        headingOf(a) - headingOf(b) || suffixRank(a) - suffixRank(b),
    )

/**
 * Toggles a runway direction. Only one direction of a runway can be selected
 * at a time, so selecting one replaces its sibling direction.
 */
export const toggleRunway = (
  runways: string[],
  designator: string,
  siblings: string[],
) => {
  const others = runways.filter(
    (r) => r !== designator && !siblings.includes(r),
  )

  return runways.includes(designator) ? others : [...others, designator]
}
