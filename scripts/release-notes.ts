#!/usr/bin/env bun
/**
 * 生成带测试覆盖率的 GitHub Release notes：
 *   1. 跑一次 `bun test --coverage`（与 bun run test:coverage 同一套统计）
 *   2. 用 `gh api .../releases/generate-notes` 自动生成 changelog
 *   3. 覆盖率块 + 自动生成的 changelog 拼成最终 notes
 *
 *   bun scripts/release-notes.ts <tag>            # 打印到 stdout（可重定向）
 *   bun scripts/release-notes.ts <tag> --create   # 直接创建 GitHub Release
 *   bun scripts/release-notes.ts <tag> --create --draft
 *
 * 依赖 gh CLI（已登录）。tag 不存在时 gh release create 会按默认分支自动打。
 * 测试失败不阻断生成（覆盖率块里会如实记录 pass/fail），但 --create 会先要求
 * 覆盖率可解析——解析不到就拒绝发布，避免 RELEASE notes 没有覆盖率。
 */
import { spawnSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { badgeLine, runCoverage, type CoverageSummary } from "./coverage"

function usage(code = 0): never {
  console.log(`用法: bun scripts/release-notes.ts <tag> [--create] [--draft]

  --create   创建 GitHub Release（gh release create，notes 用本脚本生成的内容）
  --draft    配合 --create 创建草稿
  --help     本帮助

覆盖率来自 bun test --coverage；changelog 来自 gh 的 generate-notes 自动摘要。`)
  process.exit(code)
}

function gh(args: string[]): { ok: boolean; out: string } {
  const r = spawnSync("gh", args, { encoding: "utf8" })
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim()
  return { ok: r.status === 0, out }
}

function coverageBlock(s: CoverageSummary, chartUrl?: string): string {
  const chart = chartUrl ? `\n\n![coverage by file](${chartUrl})` : ""
  return `## Test coverage

${badgeLine(s)}${chart}

| Metric    | Value                                        |
| --------- | -------------------------------------------- |
| Lines     | ${s.lines}%                                  |
| Functions | ${s.funcs}%                                  |
| Tests     | ${s.passed} pass / ${s.failed} fail          |
| Run       | ${s.date} (\`bun run test:coverage\`)         |`
}

const argv = process.argv.slice(2)
if (argv.includes("--help") || argv.includes("-h")) usage()
const create = argv.includes("--create")
const draft = argv.includes("--draft")
const tag = argv.find((a) => !a.startsWith("-"))
if (!tag) {
  console.error("缺少 <tag>（如 v0.1.7）")
  usage(2)
}

// 1. 覆盖率（stdout 留给 notes，进度走 stderr）
console.error("… 跑测试与覆盖率（bun test --coverage）")
const { summary, exitCode, raw } = runCoverage()
if (!summary) {
  console.error("⚠ 解析覆盖率失败，输出片段：")
  console.error(raw.slice(-2000))
  process.exit(1)
}
console.error(
  `… lines ${summary.lines}% · funcs ${summary.funcs}%（${summary.passed} pass / ${summary.failed} fail，测试退出码 ${exitCode}）`
)

// 2. 自动生成 changelog（gh 失败时降级为只有覆盖率块）
let generated = ""
const repo = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"])
if (repo.ok && repo.out) {
  const notes = gh([
    "api",
    `repos/${repo.out}/releases/generate-notes`,
    "-X",
    "POST",
    "-f",
    `tag_name=${tag}`,
    "--jq",
    ".body",
  ])
  if (notes.ok) generated = notes.out
  else console.error(`⚠ generate-notes 失败（${notes.out}），notes 只含覆盖率块`)
} else {
  console.error(`⚠ 取不到仓库名（${repo.out}），notes 只含覆盖率块`)
}

const chartUrl = repo.ok
  ? `https://raw.githubusercontent.com/${repo.out}/${tag}/docs/coverage.svg`
  : undefined
const block = coverageBlock(summary, chartUrl)
const body = generated
  ? `${block}\n\n---\n\n${generated}\n`
  : `${block}\n`

// 3. 输出 / 创建 Release
if (create) {
  const file = join(mkdtempSync(join(tmpdir(), "innate-fe-release-")), "notes.md")
  writeFileSync(file, body)
  const args = [
    "release",
    "create",
    tag,
    "--title",
    tag,
    "--notes-file",
    file,
    ...(draft ? ["--draft"] : []),
  ]
  console.error(`… gh release create ${tag}${draft ? " --draft" : ""}`)
  const r = spawnSync("gh", args, { stdio: "inherit" })
  process.exit(r.status ?? 1)
}
process.stdout.write(body)
