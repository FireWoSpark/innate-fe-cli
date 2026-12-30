/**
 * 仓库根探测：独立 binary 不能靠 import.meta.dir 相对路径。
 *
 * #2 起走 lib/fe-base 的统一定位（--root 缓存之外）：环境变量 → 配置文件 →
 * 当前目录上溯 → CLI 自身上溯 → 默认 <CLI 仓库根>/../innate-fe → 约定子路径。
 * 与 publish/install 的差别只在判定：这里只要求 plugins.registry.yaml
 * （innate-fe-examples 这类「有清单无可发布包」的仓仍是合法的 gen/scan 目标），
 * 发布链默认要求真有可发布的 @innate/* 包。
 */
import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { DEFAULT_SHELL_DIR } from "./lib/plugin-protocol"
import { resolveFeRoot, type ResolveFeRootIo } from "./lib/fe-base"

export const REPO_ROOT_MARKER = "plugins.registry.yaml"

let cached: string | undefined

export function getRepoRoot(): string {
  if (cached) return cached
  cached = detectRepoRoot()
  return cached
}

/** 已通过 --root / setRepoRoot 设置的根；未设置返回 undefined，不触发探测、不抛错。 */
export function peekRepoRoot(): string | undefined {
  return cached
}

/** 目录是否为 base 仓根（含 plugins.registry.yaml）。 */
export function isRepoRootDir(dir: string): boolean {
  return existsSync(join(dir, REPO_ROOT_MARKER))
}

export function setRepoRoot(root: string): void {
  cached = resolve(root)
}

export function clearRepoRoot(): void {
  cached = undefined
}

export function detectRepoRoot(
  startDir: string = process.cwd(),
  io?: ResolveFeRootIo
): string {
  return resolveFeRoot(startDir, {
    isFeRoot: isRepoRootDir,
    cwdDir: startDir,
    ...io,
  }).root
}

/**
 * 约定路径。`shellDir` 为相对 repo root 或绝对路径；缺省 {@link DEFAULT_SHELL_DIR}。
 */
export function paths(
  root: string = getRepoRoot(),
  shellDir: string = DEFAULT_SHELL_DIR
) {
  const shellAbs = resolve(root, shellDir)
  return {
    root,
    yaml: join(root, "plugins.registry.yaml"),
    domains: join(root, "domains"),
    shellDir: shellAbs,
    /** @deprecated 用 shellDir；保留别名兼容旧调用 */
    webshell: shellAbs,
    pluginsOut: join(shellAbs, "src/plugins"),
    genOut: join(shellAbs, "src/gen"),
    pluginsPublic: join(shellAbs, "public/plugins"),
    manifests: join(shellAbs, "src/plugins/static-manifests.json"),
    deploy: join(root, "deploy"),
  }
}
