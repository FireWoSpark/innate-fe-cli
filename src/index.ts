#!/usr/bin/env bun
/**
 * innate-fe-cli — webshell 插件打包 / 编排 CLI（bun）。
 *
 *   bun src/index.ts <scan|gen|dev|prepare|verify-flags|verify-store|build|preview|import|assemble|all|pages|shadcn|registry>
 *   bun run build:exe   # → dist/innate-fe-cli
 */
import { resolve } from "node:path"
import { printCliUsage, runCli } from "./commands/assembler/cli"
import { runDev } from "./commands/assembler/dev"
import { runGen } from "./commands/assembler/gen"
import { runPrepare } from "./commands/assembler/prepare"
import { runVerifyFlags } from "./commands/assembler/verify-flags"
import { runVerifyStore } from "./commands/assembler/verify-store"
import { runPages } from "./commands/assembler/pages"
import { runRegistry } from "./commands/registry/registry"
import { runInstall } from "./commands/registry/install"
import { runFeRoot } from "./commands/registry/fe-root"
import { runShadcn } from "./commands/assembler/shadcn"
import { setRepoRoot } from "./root"
import { cliVersionLine } from "./version"

function takeRoot(args: string[]): { root?: string; rest: string[] } {
  const i = args.indexOf("--root")
  if (i < 0) return { rest: args }
  const root = args[i + 1]
  if (!root || root.startsWith("-")) {
    console.error("用法: --root <dir>")
    process.exit(2)
  }
  return { root, rest: [...args.slice(0, i), ...args.slice(i + 2)] }
}

function firstSub(args: string[]): string {
  return args.find((a) => !a.startsWith("-")) ?? ""
}

async function main(): Promise<void> {
  const { root, rest } = takeRoot(process.argv.slice(2))
  if (root) setRepoRoot(resolve(root))

  if (rest[0] === "--help" || rest[0] === "-h") printCliUsage(0)
  if (rest[0] === "--version" || rest[0] === "-v") {
    console.log(cliVersionLine())
    return
  }

  const sub = firstSub(rest)
  if (sub === "version") {
    console.log(cliVersionLine())
    return
  }
  if (sub === "verify-flags" || sub === "verify") {
    await runVerifyFlags(rest)
    return
  }
  if (sub === "verify-store") {
    await runVerifyStore(rest)
    return
  }
  if (sub === "gen") {
    await runGen(rest)
    return
  }
  if (sub === "dev") {
    await runDev(rest)
    return
  }
  if (sub === "prepare") {
    await runPrepare(rest)
    return
  }
  if (sub === "pages") {
    await runPages(rest)
    return
  }
  if (sub === "shadcn") {
    await runShadcn(rest)
    return
  }
  if (sub === "registry") {
    await runRegistry(rest)
    return
  }
  if (sub === "install") {
    await runInstall(rest)
    return
  }
  if (sub === "fe-root") {
    runFeRoot(rest)
    return
  }
  await runCli(rest)
}

main().catch((err: unknown) => {
  console.error(
    `[innate-fe-cli] 失败: ${err instanceof Error ? err.message : String(err)}`
  )
  process.exit(1)
})
