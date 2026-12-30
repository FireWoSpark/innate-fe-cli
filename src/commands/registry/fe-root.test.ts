import { afterAll, describe, expect, it } from "bun:test"
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { isFeRootDir, runFeRoot } from "./fe-root"
import { readFeRootConfig } from "../../lib/fe-root-config"

const tmp = mkdtempSync(join(tmpdir(), "fe-cli-fe-root-cmd-"))

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true })
})

/** 造一个基础仓目录（plugins.registry.yaml + packages/）。 */
function makeFeRoot(name: string): string {
  const dir = join(tmp, name)
  mkdirSync(join(dir, "packages"), { recursive: true })
  writeFileSync(join(dir, "plugins.registry.yaml"), "# marker\n")
  return dir
}

describe("fe-root 命令", () => {
  it("认得出基础仓目录", () => {
    expect(isFeRootDir(makeFeRoot("fe"))).toBe(true)
    expect(isFeRootDir(join(tmp, "nope"))).toBe(false)
  })

  it("set 把指针写进全局配置", () => {
    const dir = makeFeRoot("set-target")
    const configPath = join(tmp, "cfg-set.json")
    runFeRoot(["fe-root", "set", dir], { configPath })
    expect(readFeRootConfig(configPath).feRoot).toBe(dir)
  })

  it("set 拒绝不是基础仓的目录", () => {
    const configPath = join(tmp, "cfg-bad.json")
    expect(() =>
      runFeRoot(["fe-root", "set", join(tmp, "not-a-repo")], { configPath })
    ).toThrow(/基础仓/)
  })

  it("unset 移除指针", () => {
    const configPath = join(tmp, "cfg-unset.json")
    runFeRoot(["fe-root", "set", makeFeRoot("unset-target")], { configPath })
    runFeRoot(["fe-root", "unset"], { configPath })
    const raw = JSON.parse(readFileSync(configPath, "utf8"))
    expect(raw.feRoot).toBeUndefined()
  })

  it("show 打印当前解析结果", () => {
    const configPath = join(tmp, "cfg-show.json")
    const dir = makeFeRoot("show-target")
    runFeRoot(["fe-root", "set", dir], { configPath })
    runFeRoot(["fe-root", "show"], { configPath, cwd: tmp })
    expect(readFeRootConfig(configPath).feRoot).toBe(dir)
  })

  it("show --json 输出机读 JSON（#2：方便脚本消费）", () => {
    const configPath = join(tmp, "cfg-json.json")
    const dir = makeFeRoot("json-target")
    runFeRoot(["fe-root", "set", dir], { configPath })
    const lines: string[] = []
    const orig = console.log
    console.log = (msg?: unknown) => {
      lines.push(String(msg))
    }
    try {
      runFeRoot(["fe-root", "show", "--json"], {
        configPath,
        cwd: join(tmp, "json-cwd"),
      })
    } finally {
      console.log = orig
    }
    const parsed = JSON.parse(lines.join("\n")) as {
      configPath: string
      feRoot: string | null
      resolved: { root: string; source: string } | null
      error: string | null
    }
    expect(parsed.configPath).toBe(configPath)
    expect(parsed.feRoot).toBe(dir)
    expect(typeof parsed.resolved === "object").toBe(true)
    expect(typeof parsed.error === "string" || parsed.error === null).toBe(true)
  })
})
