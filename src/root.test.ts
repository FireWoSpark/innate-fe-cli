import { afterAll, describe, expect, it } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { detectRepoRoot, paths } from "./root"
import type { ResolveFeRootIo } from "./lib/fe-base"

const tmp = mkdtempSync(join(tmpdir(), "innate-fe-cli-root-"))

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true })
})

/**
 * 隔离机器状态：不带 io 时 detectRepoRoot 会读真实 HOME 配置 / 环境变量 /
 * CLI 仓并排的 ../innate-fe——配置过的机器上用例会随环境漂移（#2 起定位链
 * 含这些隐式来源，测试必须显式注入空来源）。
 */
function isolatedIo(): ResolveFeRootIo {
  return {
    env: {},
    homeDir: join(tmp, "isolated-home"),
    cwdDir: join(tmp, "no-cwd-root"),
    selfDir: join(tmp, "no-self-root"),
    cliRootDir: join(tmp, "no-cli-root"),
  }
}

describe("detectRepoRoot", () => {
  it("向上找到 plugins.registry.yaml", () => {
    const repo = join(tmp, "repo")
    const nested = join(repo, "shells", "webshell")
    mkdirSync(nested, { recursive: true })
    writeFileSync(join(repo, "plugins.registry.yaml"), "protocol: x\n")
    expect(detectRepoRoot(nested, isolatedIo())).toBe(repo)
  })

  it("当前目录上溯不到时回退到默认 ../innate-fe（#2，assembler 判定只要清单）", () => {
    // 布局：<tmp>/fb/cli-repo（CLI 仓库根）+ <tmp>/fb/innate-fe（有清单即可）
    const cliRoot = join(tmp, "fb", "cli-repo")
    mkdirSync(cliRoot, { recursive: true })
    writeFileSync(
      join(cliRoot, "package.json"),
      JSON.stringify({ name: "@innate/innate-fe-cli", version: "0.1.6" })
    )
    const fe = join(tmp, "fb", "innate-fe")
    mkdirSync(fe, { recursive: true })
    writeFileSync(join(fe, "plugins.registry.yaml"), "protocol: x\n")
    const start = join(tmp, "fb", "somewhere-else")
    mkdirSync(start, { recursive: true })
    expect(
      detectRepoRoot(start, { ...isolatedIo(), cliRootDir: cliRoot })
    ).toBe(fe)
  })

  it("都找不到时报错含修复建议", () => {
    expect(() =>
      detectRepoRoot(join(tmp, "nowhere"), isolatedIo())
    ).toThrow("fe-root set")
  })
})

describe("paths", () => {
  it("相对仓库根拼出约定目录（缺省壳 shells/webshell）", () => {
    const root = resolve(tmp, "fake-root")
    const p = paths(root)
    expect(p.yaml).toBe(join(root, "plugins.registry.yaml"))
    expect(p.domains).toBe(join(root, "domains"))
    expect(p.pluginsOut).toBe(join(root, "shells/webshell/src/plugins"))
    expect(p.genOut).toBe(join(root, "shells/webshell/src/gen"))
  })

  it("shellDir 覆盖接缝路径", () => {
    const root = resolve(tmp, "fake-root")
    const p = paths(root, "apps/custom-shell")
    expect(p.genOut).toBe(join(root, "apps/custom-shell/src/gen"))
    expect(p.webshell).toBe(join(root, "apps/custom-shell"))
  })
})
