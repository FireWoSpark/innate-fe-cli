import { describe, expect, it } from "bun:test"
import { CLI_VERSION, cliVersionLine } from "./version"

describe("version", () => {
  it("报出 package.json 里的包名与版本", () => {
    expect(CLI_VERSION).toMatch(/^\d+\.\d+\.\d+/)
    expect(cliVersionLine()).toBe(`@innate/innate-fe-cli ${CLI_VERSION}`)
  })
})
