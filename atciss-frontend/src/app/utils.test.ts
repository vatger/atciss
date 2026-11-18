import { beforeEach, describe, expect, it } from "vitest"

import { localStorageOrDefault } from "./utils"

describe("localStorageOrDefault", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("returns the fallback when nothing is stored", () => {
    expect(localStorageOrDefault("map.x", 7)).toBe(7)
  })

  it("returns the stored value", () => {
    localStorage.setItem("map.x", JSON.stringify({ a: 1 }))
    expect(localStorageOrDefault("map.x", null)).toEqual({ a: 1 })
  })

  it("returns the fallback instead of throwing on an unparsable value", () => {
    localStorage.setItem("map.x", "{not json")
    expect(localStorageOrDefault("map.x", 7)).toBe(7)
  })
})
