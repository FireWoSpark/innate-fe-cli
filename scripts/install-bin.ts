#!/usr/bin/env bun
/**
 * 把编译好的单文件 binary 装进本地 bin 目录，覆盖旧版。
 *
 *   bun run install:bin                      # dist/innate-fe-cli → ~/.local/bin/innate-fe-cli
 *   bun scripts/install-bin.ts --dir /usr/local/bin
 *   INNATE_FE_CLI_BIN_DIR=/opt/bin bun run install:bin
 *
 * 源文件默认 `dist/innate-fe-cli`（Windows 为 `dist/innate-fe-cli.exe`），
 * 可用 INNATE_FE_CLI_BIN 指定别的产物。目标目录默认 `~/.local/bin`
 * （INNATE_FE_CLI_BIN_DIR 可覆盖）。先写临时文件再 rename，避免半截文件被 PATH 命中。
 */
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs"
import { homedir } from "node:os"
import { delimiter, join, resolve } from "node:path"

const EXE_NAME =
  process.platform === "win32" ? "innate-fe-cli.exe" : "innate-fe-cli"
const DEFAULT_BIN_DIR =
  process.env.INNATE_FE_CLI_BIN_DIR?.trim() || join(homedir(), ".local", "bin")

function usage(code = 0): never {
  console.log(`用法: bun scripts/install-bin.ts [--dir <bin-dir>]

把 ${EXE_NAME} 装进本地 bin 目录（默认 ${DEFAULT_BIN_DIR}），覆盖已存在的同名命令。

  --dir <dir>   目标 bin 目录（也可用环境变量 INNATE_FE_CLI_BIN_DIR）
  --help        本帮助

源文件：INNATE_FE_CLI_BIN，缺省 dist/${EXE_NAME}`)
  process.exit(code)
}

function parseArgs(argv: string[]): { dir?: string } {
  let dir: string | undefined
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === "--help" || a === "-h") usage()
    else if (a === "--dir") {
      dir = argv[++i]
      if (!dir || dir.startsWith("-")) {
        console.error("用法: --dir <bin-dir>")
        process.exit(2)
      }
    } else {
      console.error(`未知参数: ${a}`)
      usage(2)
    }
  }
  return { dir }
}

function formatSize(bytes: number): string {
  const mb = bytes / 1024 / 1024
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(1)} KB`
}

function pathHas(dir: string): boolean {
  const entries = (process.env.PATH ?? "").split(delimiter).filter(Boolean)
  return entries.some((entry) => resolve(entry) === resolve(dir))
}

const { dir: argDir } = parseArgs(process.argv.slice(2))
const binDir = resolve(argDir ?? DEFAULT_BIN_DIR)
const source = resolve(
  process.env.INNATE_FE_CLI_BIN?.trim() || join("dist", EXE_NAME)
)

if (!existsSync(source)) {
  console.error(`找不到 binary: ${source}`)
  console.error("先运行 bun run build:exe（或 bun run install:bin）")
  process.exit(1)
}

const target = join(binDir, EXE_NAME)
const existed = existsSync(target)
const oldSize = existed ? statSync(target).size : 0

mkdirSync(binDir, { recursive: true })
const staging = `${target}.new`
rmSync(staging, { force: true })
copyFileSync(source, staging)
chmodSync(staging, 0o755)
try {
  renameSync(staging, target)
} catch (err) {
  rmSync(staging, { force: true })
  throw new Error(
    `替换 ${target} 失败（文件可能正在运行）：${
      err instanceof Error ? err.message : String(err)
    }`
  )
}

console.log(`✔ 已安装: ${target}`)
console.log(
  `  ${existed ? `替换旧版 ${formatSize(oldSize)} → ${formatSize(statSync(target).size)}` : `新安装 ${formatSize(statSync(target).size)}`}`
)

const version = Bun.spawnSync([target, "--version"], {
  stdout: "pipe",
  stderr: "pipe",
})
if (version.exitCode === 0) {
  console.log(`  验证: ${version.stdout.toString().trim()}`)
} else {
  console.warn(`  ⚠ 已安装，但 --version 校验失败（exit ${version.exitCode}）`)
}

if (!pathHas(binDir)) {
  console.warn(`  ⚠ ${binDir} 不在 PATH 里，先加进去再用：`)
  console.warn(`     export PATH="${binDir}:$PATH"`)
}
