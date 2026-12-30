import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { VENDORED_PROTOCOL_VERSION } from "./index"

/**
 * vendored 协议同步校验（#2 第 5 条）：
 * 版本常量与 index.ts 头注释里的 `@x.y.z` 必须一致——升级时改了一处忘另一处会红。
 */
describe("plugin-protocol vendored 同步", () => {
  it("头注释里的上游版本与 VENDORED_PROTOCOL_VERSION 一致", () => {
    const src = readFileSync(join(import.meta.dir, "index.ts"), "utf8")
    expect(src).toContain(
      `innate-fe/packages/plugin-protocol@${VENDORED_PROTOCOL_VERSION}`
    )
  })
})
