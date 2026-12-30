#!/usr/bin/env bun
/**
 * 构建入口：package.json 各 build* 脚本的公共部分（建目录、bun build 参数、chmod）
 * 都收在这里，package.json 只留一行转发。
 *
 *   bun scripts/build.ts bundle                 # bin/index.js（npm 包里的 bun bundle，0755）
 *   bun scripts/build.ts exe                    # dist/innate-fe-cli（本机）
 *   bun scripts/build.ts exe darwin-arm64       # dist/innate-fe-cli-darwin-arm64
 *   bun scripts/build.ts exe linux-x64          # dist/innate-fe-cli-linux-x64
 *   bun scripts/build.ts exe windows-x64        # dist/innate-fe-cli.exe
 *
 * 对应关系：
 *   bun run build          = build.ts bundle
 *   bun run build:exe      = build.ts exe
 *   bun run build:exe:mac  = build.ts exe darwin-arm64
 *   bun run build:exe:linux= build.ts exe linux-x64
 *   bun run build:exe:win  = build.ts exe windows-x64
 */
import { spawnSync } from "node:child_process"
import { chmodSync, mkdirSync } from "node:fs"
import { join } from "node:path"

/** exe 交叉编译目标：参数名 → bun --target 与产物路径（缺省 = 本机，不带 --target）。 */
const EXE_TARGETS: Record<
  string,
  { target?: string; outfile: string }
> = {
  "": { outfile: "dist/innate-fe-cli" },
  "darwin-arm64": {
    target: "bun-darwin-arm64",
    outfile: "dist/innate-fe-cli-darwin-arm64",
  },
  "linux-x64": {
    target: "bun-linux-x64",
    outfile: "dist/innate-fe-cli-linux-x64",
  },
  "windows-x64": {
    target: "bun-windows-x64",
    outfile: "dist/innate-fe-cli.exe",
  },
}

function usage(code = 0): never {
  console.log(`用法: bun scripts/build.ts <bundle|exe> [target]

  bundle                 bin/index.js（npm 包 bundle，chmod 0755）
  exe [target]           单文件 binary；target ∈ {${Object.keys(EXE_TARGETS)
    .filter(Boolean)
    .join(", ")} }（缺省本机）

由 package.json 转发：bun run build / build:exe / build:exe:mac / build:exe:linux / build:exe:win`)
  process.exit(code)
}

/** 跑 `bun build ...`，失败原样透传退出码（用 process.execPath，不依赖 PATH 里的 bun）。 */
function bunBuild(args: string[]): void {
  const r = spawnSync(process.execPath, ["build", ...args], {
    stdio: "inherit",
  })
  if (r.status !== 0) {
    process.exit(r.status ?? 1)
  }
}

const [cmd, targetKey = ""] = process.argv.slice(2)
if (cmd === "--help" || cmd === "-h") usage()
if (cmd === "bundle") {
  mkdirSync("bin", { recursive: true })
  bunBuild(["src/index.ts", "--outdir", "bin", "--target", "bun", "--minify"])
  chmodSync(join("bin", "index.js"), 0o755)
} else if (cmd === "exe") {
  const spec = EXE_TARGETS[targetKey]
  if (!spec) {
    console.error(`未知 target: ${targetKey}`)
    usage(2)
  }
  mkdirSync("dist", { recursive: true })
  bunBuild([
    "src/index.ts",
    "--compile",
    ...(spec.target ? ["--target", spec.target] : []),
    "--outfile",
    spec.outfile,
  ])
} else {
  if (cmd !== undefined) console.error(`未知命令: ${cmd}`)
  usage(cmd === undefined ? 0 : 2)
}
