import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { WxRadarTimeBar, WxRadarTimeBarProps } from "./WxRadarTimeBar"

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

const setup = (props: Partial<WxRadarTimeBarProps> = {}) => {
  const onRangeChange = vi.fn()
  const onScrub = vi.fn()
  render(
    <WxRadarTimeBar
      available={range(-72, 24)}
      rangeStart={-24}
      rangeEnd={24}
      playhead={-12}
      clock={(o) => `T${o}`}
      onRangeChange={onRangeChange}
      onScrub={onScrub}
      {...props}
    />,
  )
  return { onRangeChange, onScrub, user: userEvent.setup() }
}

describe("WxRadarTimeBar", () => {
  it("exposes loop start, loop end and the playhead as sliders", () => {
    setup()
    const start = screen.getByRole("slider", { name: "Loop start" })
    const end = screen.getByRole("slider", { name: "Loop end" })
    const playhead = screen.getByRole("slider", { name: "Wx radar time" })
    expect(start.getAttribute("aria-valuenow")).toBe("-24")
    expect(start.getAttribute("aria-valuetext")).toBe("T-24, -2:00")
    expect(end.getAttribute("aria-valuenow")).toBe("24")
    expect(end.getAttribute("aria-valuetext")).toBe("T24, +2:00")
    expect(playhead.getAttribute("aria-valuenow")).toBe("-12")
    expect(playhead.getAttribute("aria-valuetext")).toBe("T-12, -1:00")
    expect(start.getAttribute("aria-valuemin")).toBe("-72")
    expect(start.getAttribute("aria-valuemax")).toBe("24")
  })

  it("moves the loop handles with the keyboard", async () => {
    const { onRangeChange, user } = setup()
    screen.getByRole("slider", { name: "Loop start" }).focus()
    await user.keyboard("{ArrowRight}{PageUp}{Home}")
    expect(onRangeChange.mock.calls).toEqual([
      ["start", -23],
      ["start", -12],
      ["start", -72],
    ])

    screen.getByRole("slider", { name: "Loop end" }).focus()
    await user.keyboard("{ArrowLeft}{PageDown}{End}")
    expect(onRangeChange.mock.calls.slice(3)).toEqual([
      ["end", 23],
      ["end", 12],
      ["end", 24],
    ])
  })

  it("scrubs the playhead with the keyboard", async () => {
    const { onScrub, onRangeChange, user } = setup()
    screen.getByRole("slider", { name: "Wx radar time" }).focus()
    await user.keyboard("{ArrowLeft}{PageDown}{Home}")
    expect(onScrub.mock.calls).toEqual([[-13], [-24], [-72]])
    expect(onRangeChange).not.toHaveBeenCalled()
  })

  it("shows gaps where the server has no frames yet", () => {
    setup({ available: [...range(-72, -50), ...range(0, 24)] })
    expect(screen.getAllByTestId("availability-run")).toHaveLength(2)
  })

  it("labels the span and now, and the loop range", () => {
    setup()
    for (const label of ["-6h", "-4h", "-2h", "now", "+1h", "+2h"]) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    expect(screen.getByText("now").getAttribute("title")).toBe(
      "latest observation T0",
    )
    expect(screen.getByText(/loop T-24 - T24/)).toBeTruthy()
  })

  it("adds the age of the newest observation to the now tooltip", () => {
    setup({ nowAge: "4 min ago" })
    expect(screen.getByText("now").getAttribute("title")).toBe(
      "latest observation T0, 4 min ago",
    )
  })

  it("leaves out the loop caption and now tooltip while now is unknown", () => {
    setup({ clock: () => null })
    expect(screen.queryByText(/loop/)).toBeNull()
    expect(screen.getByText("now").getAttribute("title")).toBeNull()
  })
})
