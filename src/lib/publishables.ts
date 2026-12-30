/**
 * 可发布 @innate/* 包的发现（纯 fs）。
 *
 * 从 `commands/registry/registry.ts` 抽出（#2）：基础仓定位（lib/fe-base）与
 * registry publish 都要用它，而 root.ts 又要调 fe-base——留在 commands 层会形成
 * root → commands 的循环依赖。
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"

/** @innate 作用域。 */
export const INNATE_SCOPE = "@innate"
/** 打包 CLI 自己的包名（发到私有源，消费方装它就拿到 `innate-fe-cli` 命令）。 */
export const CLI_PACKAGE_NAME = "@innate/innate-fe-cli"
/** CLI 包在基础仓里的目录名（旧布局：仓根下，不在 packages/ 里）。 */
export const CLI_PACKAGE_DIR = "innate-fe-cli"

export interface PublishablePackage {
  name: string
  version: string
  dir: string
  /** 内部 @innate/* 依赖（dependencies + peerDependencies 里的 workspace:*） */
  internalDeps: string[]
}

/**
 * 扫描 packages/，挑出可发布包：name 以 @innate/ 开头。
 * `private: true` 也包含在内，发布到私有源时会临时去掉该字段。
 */
export function discoverPublishablePackages(
  packagesDir: string
): PublishablePackage[] {
  if (!existsSync(packagesDir)) return []
  const out: PublishablePackage[] = []
  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const pkg = readPublishablePackage(join(packagesDir, entry.name))
    if (pkg) out.push(pkg)
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** 读单个包目录的发布描述；不是可发布的 @innate/* 包返回 undefined。 */
export function readPublishablePackage(
  dir: string
): PublishablePackage | undefined {
  const pkgPath = join(dir, "package.json")
  if (!existsSync(pkgPath)) return undefined
  let pkg: {
    name?: string
    version?: string
    dependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
  }
  try {
    pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as typeof pkg
  } catch {
    return undefined
  }
  if (!pkg.name?.startsWith(`${INNATE_SCOPE}/`)) return undefined
  const internalDeps = Object.keys({
    ...pkg.dependencies,
    ...pkg.peerDependencies,
  }).filter((d) => d.startsWith(`${INNATE_SCOPE}/`))
  return {
    name: pkg.name,
    version: pkg.version ?? "0.0.0",
    dir,
    internalDeps,
  }
}

/**
 * 扫基础仓里全部可发布包：`packages/*` 加上仓根的打包 CLI 自己
 * （旧布局在 `innate-fe-cli/` 子目录，standalone 布局就是仓根自己，
 * 包名 `@innate/innate-fe-cli`）。CLI 也要进私有源——消费方装了它才有
 * `innate-fe-cli` 命令，不必依赖本地基础仓检出。
 */
export function discoverRootPublishables(root: string): PublishablePackage[] {
  const pkgs = discoverPublishablePackages(join(root, "packages"))
  const cli =
    readPublishablePackage(join(root, CLI_PACKAGE_DIR)) ??
    readPublishablePackage(root)
  const byName = new Map<string, PublishablePackage>()
  for (const pkg of cli ? [...pkgs, cli] : pkgs) byName.set(pkg.name, pkg)
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** 从 startDir 向上找 package.json 里包名是 CLI 自己的目录（standalone 仓库根）。 */
export function findCliPackageRoot(startDir: string): string | undefined {
  let current = resolve(startDir)
  while (true) {
    if (readPublishablePackage(current)?.name === CLI_PACKAGE_NAME) {
      return current
    }
    const parent = resolve(current, "..")
    if (parent === current) return undefined
    current = parent
  }
}
