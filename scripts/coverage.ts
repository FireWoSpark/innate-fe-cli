#!/usr/bin/env bun
/**
 * 测试覆盖率：跑 `bun test --coverage`（text + lcov），把汇总写回两份 README 的
 * 标记区间，并按 lcov 生成逐文件覆盖率柱状图（docs/coverage.svg）。
 *
 *   bun run test:coverage          # 跑测试 + 更新 README.md / README-ZH.md
 *   import { runCoverage } from "./coverage"   # 供 scripts/release-notes.ts 复用
 *
 * 报告：
 *   - 文本表格：随测试输出打印（bun 内置）
 *   - lcov：coverage/lcov.info（gitignore）
 *   - 逐文件图：docs/coverage.svg（入库，README 内嵌）
 *   - README 汇总与徽章：coverage / coverage-badge 标记区间
 *
 * 测试有失败时仍会更新 README（记录最近一次真实运行），退出码透传测试结果。
 */
import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export interface CoverageSummary {
  /** 行覆盖率 %（表格 All files 行） */
  lines: number
  /** 函数覆盖率 % */
  funcs: number
  passed: number
  failed: number
  /** YYYY-MM-DD */
  date: string
}

const ROOT = join(import.meta.dir, "..")
const README_EN = join(ROOT, "README.md")
const README_ZH = join(ROOT, "README-ZH.md")

/** 跑一次带覆盖率的测试，返回可解析的汇总（解析失败 summary 为 null）。 */
export function runCoverage(): {
  summary: CoverageSummary | null
  exitCode: number
  raw: string
} {
  const r = spawnSync(
    process.execPath,
    [
      "test",
      "--coverage",
      "--coverage-reporter=text",
      "--coverage-reporter=lcov",
    ],
    { cwd: ROOT, encoding: "utf8" }
  )
  const raw = `${r.stdout ?? ""}${r.stderr ?? ""}`
  const all = raw.match(/^All files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|/m)
  const passed = Number(raw.match(/(\d+) pass/)?.[1] ?? 0)
  const failed = Number(raw.match(/(\d+) fail/)?.[1] ?? 0)
  const summary: CoverageSummary | null = all
    ? {
        funcs: Number(all[1]),
        lines: Number(all[2]),
        passed,
        failed,
        date: new Date().toISOString().slice(0, 10),
      }
    : null
  return { summary, exitCode: r.status ?? 1, raw }
}

function renderBlock(s: CoverageSummary, lang: "en" | "zh"): string {
  return lang === "en"
    ? `- Last run **${s.date}** — lines **${s.lines}%** · functions **${s.funcs}%** · tests ${s.passed} pass / ${s.failed} fail (\`bun test --coverage\`, all files loaded by tests)`
    : `- 最近一次运行 **${s.date}** — 行覆盖 **${s.lines}%** · 函数覆盖 **${s.funcs}%** · 测试 ${s.passed} pass / ${s.failed} fail（\`bun test --coverage\`，统计所有被测试加载的文件）`
}

/** 行覆盖率分档颜色（徽章与柱状图共用）。 */
function tierColor(pct: number): string {
  return pct >= 80
    ? "#4c1" // brightgreen
    : pct >= 70
      ? "#97ca00" // green
      : pct >= 60
        ? "#a4a61d" // yellowgreen
        : pct >= 50
          ? "#dfb317" // yellow
          : "#e05d44" // red
}

/** shields.io 静态徽章 URL，颜色按行覆盖率分档。 */
export function badgeLine(s: CoverageSummary): string {
  const color =
    s.lines >= 80
      ? "brightgreen"
      : s.lines >= 70
        ? "green"
        : s.lines >= 60
          ? "yellowgreen"
          : s.lines >= 50
            ? "yellow"
            : "red"
  const pct = encodeURIComponent(`${s.lines}%`)
  return `![coverage](https://img.shields.io/badge/coverage-${pct}-${color})`
}

interface FileCoverage {
  path: string
  pct: number
}

/** 解析 lcov.info → 每文件行覆盖率（LF=0 的文件跳过）。 */
export function parseLcov(text: string): FileCoverage[] {
  const out: FileCoverage[] = []
  for (const rec of text.split("end_of_record")) {
    const sf = rec.match(/SF:(.+)/)?.[1]?.trim()
    const lf = Number(rec.match(/^LF:(\d+)/m)?.[1] ?? 0)
    const lh = Number(rec.match(/^LH:(\d+)/m)?.[1] ?? 0)
    if (!sf || lf <= 0) continue
    out.push({ path: sf, pct: Math.round((lh / lf) * 1000) / 10 })
  }
  // 最差在前（同分按路径），便于一眼看到薄弱文件
  return out.sort((a, b) => a.pct - b.pct || a.path.localeCompare(b.path))
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/**
 * 逐文件行覆盖率横向柱状图（自绘 SVG，GitHub README 原生渲染，不依赖外链服务）。
 * 布局：左路径标签 / 中柱条（含底槽） / 右百分比；底行给全量汇总。
 */
export function renderCoverageSvg(
  files: FileCoverage[],
  date: string,
  totalPct: number
): string {
  const W = 880
  const ROW = 18
  const TOP = 58
  const BAR_X = 330
  const BAR_W = 420
  const H = TOP + files.length * ROW + 44
  const rows = files
    .map((f, i) => {
      const y = TOP + i * ROW
      const w = Math.max(2, (BAR_W * f.pct) / 100)
      const label =
        f.path.length > 46 ? `${f.path.slice(0, 44)}…` : f.path
      return `  <text x="16" y="${y + 12}" class="p">${esc(label)}</text>
  <rect x="${BAR_X}" y="${y + 3}" width="${BAR_W}" height="12" rx="2" fill="#eee"/>
  <rect x="${BAR_X}" y="${y + 3}" width="${w.toFixed(1)}" height="12" rx="2" fill="${tierColor(f.pct)}"/>
  <text x="${W - 16}" y="${y + 12}" class="v" text-anchor="end">${f.pct.toFixed(1)}%</text>`
    })
    .join("\n")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">
  <style>
    .t { font: 600 14px ui-sans-serif,system-ui,sans-serif; fill: #24292f; }
    .h { font: 12px ui-sans-serif,system-ui,sans-serif; fill: #57606a; }
    .p { font: 12px ui-monospace,SFMono-Regular,Menlo,monospace; fill: #24292f; }
    .v { font: 12px ui-monospace,SFMono-Regular,Menlo,monospace; fill: #24292f; }
    .s { font: 600 13px ui-sans-serif,system-ui,sans-serif; fill: #24292f; }
  </style>
  <rect width="${W}" height="${H}" fill="#fff" rx="6"/>
  <text x="16" y="26" class="t">Test coverage by file — lines</text>
  <text x="16" y="46" class="h">bun test · ${esc(date)} · worst first</text>
  <text x="${BAR_X}" y="46" class="h">0%</text>
  <text x="${BAR_X + BAR_W}" y="46" class="h" text-anchor="end">100%</text>
${rows}
  <text x="16" y="${TOP + files.length * ROW + 24}" class="s">All files — ${totalPct.toFixed(1)}%</text>
</svg>
`
}

/** 用给定内容替换 README 中指定标记区间；没有标记则跳过并告警。 */
function replaceMarkers(
  path: string,
  start: string,
  end: string,
  content: string
): boolean {
  const text = readFileSync(path, "utf8")
  const re = new RegExp(`(${start})[\\s\\S]*?(${end})`)
  if (!re.test(text)) {
    console.warn(`⚠ ${path} 没有 ${start} 标记，跳过`)
    return false
  }
  writeFileSync(path, text.replace(re, `$1\n${content}\n$2`))
  return true
}

/** 详情汇总 + 顶部徽章 + 逐文件图引用一起写回（两份 README）。 */
export function updateReadme(
  path: string,
  block: string,
  badge: string,
  chart: string
): void {
  replaceMarkers(path, "<!-- coverage:start -->", "<!-- coverage:end -->", block)
  replaceMarkers(
    path,
    "<!-- coverage-badge:start -->",
    "<!-- coverage-badge:end -->",
    badge
  )
  replaceMarkers(
    path,
    "<!-- coverage-chart:start -->",
    "<!-- coverage-chart:end -->",
    chart
  )
}

if (import.meta.main) {
  const { summary, exitCode, raw } = runCoverage()
  process.stdout.write(raw)
  if (summary) {
    const badge = badgeLine(summary)
    const lcovPath = join(ROOT, "coverage", "lcov.info")
    let chart = "_(run `bun run test:coverage` to generate)_"
    try {
      const files = parseLcov(readFileSync(lcovPath, "utf8"))
      if (files.length > 0) {
        const svgPath = join(ROOT, "docs", "coverage.svg")
        writeFileSync(
          svgPath,
          renderCoverageSvg(files, summary.date, summary.lines)
        )
        chart = "![Coverage by file](docs/coverage.svg)"
        console.log(`✔ 逐文件覆盖率图: docs/coverage.svg（${files.length} 个文件）`)
      }
    } catch (err) {
      console.warn(
        `⚠ 生成逐文件图失败（${err instanceof Error ? err.message : String(err)}）`
      )
    }
    updateReadme(README_EN, renderBlock(summary, "en"), badge, chart)
    updateReadme(README_ZH, renderBlock(summary, "zh"), badge, chart)
    console.log(
      `\n✔ 覆盖率徽章与汇总已写入 README.md / README-ZH.md：${badge}（${summary.passed} pass / ${summary.failed} fail）`
    )
  } else {
    console.error("⚠ 未能解析覆盖率汇总（缺 All files 行），README 未更新")
  }
  process.exit(exitCode)
}
