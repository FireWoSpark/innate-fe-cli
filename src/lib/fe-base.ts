/**
 * innate-fe 基础仓统一定位（#2）。
 *
 * 优先级：
 *
 *   1. --root（调用方经 io.flagRoot 传入 peekRepoRoot()）
 *   2. 环境变量 INNATE_FE_ROOT
 *   3. 配置文件 feRoot（消费方目录 → home 的 .innate-fe-cli.json）——显式配置优先
 *   4. 当前目录向上找基础仓——「人站在哪棵检出里就操作哪棵」
 *   5. CLI 自己所在目录向上（bun 直跑 <base>/innate-fe-cli/src/index.ts 的旧布局）
 *   6. 消费方目录向上
 *   7. 默认 <CLI 仓库根>/../innate-fe——并排 checkout 的路径约定；仅当
 *      cwd / CLI 自身都没揭示出基础仓时才生效（否则站在别的检出里会被它抢走）
 *   8. 约定子路径自动发现（framework/innate-fe、base/innate-fe、innate-fe）
 *
 * 与 issue #2「建议序」的唯一差异：默认 ../innate-fe 从第 4 位移到了目录上溯之后
 * （第 7 位）。验收要求的配对关系全部满足——--root / 环境变量 > 配置 > 默认；
 * 差异只在「默认 vs 当前目录」：路径约定不该盖过人正站着的那棵树。
 *
 * 候选目录必须过 isFeRoot 判定：
 *   - publish / install（默认）：isPublishableFeRoot —— 有 plugins.registry.yaml
 *     且真有可发布的 @innate/* 包（消费方仓自带清单 + 业务 packages/ 会被跳过）；
 *   - assembler（gen / scan / dev…，经 root.ts 注入）：仅要求 plugins.registry.yaml
 *     —— innate-fe-examples 这类「有清单无可发布包」的仓仍是合法的 gen/scan 目标。
 *
 * 不 import src/root.ts：root.ts 调本模块做 fallback，反向引用会成环。
 * flag（--root）由调用方经 io.flagRoot 传入。
 */
import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { FE_ROOT_CONFIG_BASENAME } from "./fe-root-config"
import { discoverRootPublishables, findCliPackageRoot } from "./publishables"

/** 基础仓根目录的环境变量名。 */
export const FE_ROOT_ENV = "INNATE_FE_ROOT"
/** 自动发现时，在消费方每级祖先目录下尝试的约定子路径。 */
export const FE_ROOT_SIBLING_SUBDIRS = [
  "framework/innate-fe",
  "base/innate-fe",
  "innate-fe",
] as const
/** 默认基础仓：相对 CLI 仓库根的 `../innate-fe`（并排 checkout 布局）。 */
export const DEFAULT_FE_ROOT_SIBLING = "../innate-fe"

/** 定位结果的来源。 */
export type FeRootSource =
  | "flag"
  | "env"
  | "config"
  | "default"
  | "cwd"
  | "self"
  | "auto"

/**
 * 从这里向上找「CLI 自己属于哪棵树」。bun 直跑时 = CLI 源码目录；
 * 源码布局下向上命中 `<base>/innate-fe-cli`（旧布局）或 standalone 仓根。
 */
const SELF_DIR = import.meta.dir

/**
 * 基础仓必须**真有可发布的 @innate/* 包**。
 *
 * 只看「有 plugins.registry.yaml + 有 packages/ 目录」是不够的：消费方仓也会自带
 * 选包清单和自己的 packages/（放业务包，比如 agent-learning-workbench 的
 * packages/tutorial-kit）。那种目录不是基础仓——publish 去它的 packages/ 里找
 * @innate/* 只会得到「没有可发布的 @innate/* 包」。
 *
 * 所以判定加一条硬标准：这个目录里至少有一个 @innate/* 的可发布包
 * （packages/ 下的包，或仓根的打包 CLI 自己）。
 *
 * 不再单独要求「有 packages/ 或 innate-fe-cli/ 目录」（#2 去硬编码）：目录名信息
 * 已由 discoverRootPublishables 覆盖——旧布局的 CLI 子目录与 standalone 仓根都会
 * 被当作可发布包发现，多余的目录名预检只会误伤。
 */
export function isPublishableFeRoot(
  dir: string,
  exists: (p: string) => boolean = existsSync,
  hasPublishable: (dir: string) => boolean = hasPublishableInnatePackage
): boolean {
  if (!exists(join(dir, "plugins.registry.yaml"))) return false
  return hasPublishable(dir)
}

/** 目录里是否至少有一个可发布的 @innate/* 包（读 packages/ 与打包 CLI 自己的 manifest）。 */
function hasPublishableInnatePackage(dir: string): boolean {
  try {
    return discoverRootPublishables(dir).length > 0
  } catch {
    return false
  }
}

export interface ResolveFeRootIo {
  /** --root 传入的目录（调用方传 peekRepoRoot()；缺省 undefined）。 */
  flagRoot?: string
  env?: Record<string, string | undefined>
  homeDir?: string
  /** 判定「人就在这棵树里」的起点目录（缺省当前工作目录）。 */
  cwdDir?: string
  /** 判定「CLI 自己属于哪棵树」的起点目录（缺省本文件所在目录）。 */
  selfDir?: string
  /**
   * 探测 CLI 仓库根的起点（缺省本文件所在目录），用于算默认 `../innate-fe`。
   * 注入哨兵路径可让测试不命中真实机器上的并排检出。
   */
  cliRootDir?: string
  /**
   * 「这个目录算不算目标仓」的判定。缺省 isPublishableFeRoot（publish/install）；
   * assembler（root.ts）注入「有 plugins.registry.yaml 即可」的宽松判定。
   */
  isFeRoot?: (dir: string) => boolean
  existsSync?: (p: string) => boolean
  readFile?: (p: string) => string
}

export interface FeRootResolution {
  root: string
  source: FeRootSource
  /** 命中的配置文件路径（source=config）或默认路径（source=default）。 */
  detail?: string
}

/**
 * 定位 innate-fe 基础仓。优先级见文件头注释。
 * 找不到时抛错，报文列出尝试过的路径与修复建议。
 */
export function resolveFeRoot(
  consumerDir: string,
  io: ResolveFeRootIo = {}
): FeRootResolution {
  const exists = io.existsSync ?? ((p: string) => existsSync(p))
  const check =
    io.isFeRoot ?? ((p: string) => isPublishableFeRoot(p, exists))
  const isFeRoot = (p: string | undefined): p is string => Boolean(p && check(p))

  const flagRoot = io.flagRoot
  if (isFeRoot(flagRoot)) return { root: flagRoot, source: "flag" }

  const env = io.env ?? process.env
  const envRoot = env[FE_ROOT_ENV]
  if (isFeRoot(envRoot)) return { root: resolve(envRoot), source: "env" }

  const home = io.homeDir ?? homedir()
  const readFile = io.readFile ?? ((p: string) => readFileSync(p, "utf8"))
  const configPaths = [
    join(consumerDir, FE_ROOT_CONFIG_BASENAME),
    join(home, FE_ROOT_CONFIG_BASENAME),
  ]
  for (const cfgPath of configPaths) {
    if (!exists(cfgPath)) continue
    let cfg: { feRoot?: string }
    try {
      cfg = JSON.parse(readFile(cfgPath)) as { feRoot?: string }
    } catch (err) {
      throw new Error(
        `配置文件不是合法 JSON: ${cfgPath}（${err instanceof Error ? err.message : String(err)}）`
      )
    }
    if (isFeRoot(cfg.feRoot)) {
      return { root: resolve(cfg.feRoot), source: "config", detail: cfgPath }
    }
  }

  // 人就在某棵检出里 → 用这棵（最新的那棵树）
  const cwdRoot = findBaseRepo(io.cwdDir ?? process.cwd(), check)
  if (cwdRoot) return { root: cwdRoot, source: "cwd" }

  // CLI 自己就来自某棵树（bun 直跑 <base>/innate-fe-cli/src/index.ts）→ 不用任何配置
  const selfRoot = findBaseRepo(io.selfDir ?? SELF_DIR, check)
  if (selfRoot) return { root: selfRoot, source: "self" }

  // 消费方就在基础仓内（消费方目录向上命中）
  const consumerRoot = findBaseRepo(consumerDir, check)
  if (consumerRoot) return { root: consumerRoot, source: "auto" }

  // 默认 <CLI 仓库根>/../innate-fe：并排 checkout（base/innate-fe-cli + base/innate-fe）。
  // 放在目录上溯之后：cwd / CLI 自身都没揭示出基础仓时（CLI 仓根、消费方目录）才生效。
  // CLI 包根探测不到（如装在消费方 node_modules 里的 bundle）时跳过。
  const cliRoot = findCliPackageRoot(io.cliRootDir ?? SELF_DIR)
  const defaultPath = cliRoot
    ? resolve(cliRoot, DEFAULT_FE_ROOT_SIBLING)
    : undefined
  if (defaultPath && isFeRoot(defaultPath)) {
    return { root: defaultPath, source: "default", detail: defaultPath }
  }

  // 约定子路径：消费方每级祖先下的 framework/innate-fe、base/innate-fe、innate-fe
  let current = resolve(consumerDir)
  while (true) {
    for (const sub of FE_ROOT_SIBLING_SUBDIRS) {
      const candidate = join(current, sub)
      if (isFeRoot(candidate)) return { root: candidate, source: "auto" }
    }
    const parent = resolve(current, "..")
    if (parent === current) break
    current = parent
  }

  const defaultShown = defaultPath ?? `<CLI 仓库根>/${DEFAULT_FE_ROOT_SIBLING}`
  throw new Error(`找不到 innate-fe 基础仓（需同时有 plugins.registry.yaml${io.isFeRoot ? "" : " 与可发布的 @innate/* 包"}）。按优先级尝试：
  1. 命令行 --root <dir>
  2. 环境变量 ${FE_ROOT_ENV}=<dir>
  3. 配置文件 ${configPaths.join(" 或 ")}（内容 {"feRoot":"<基础仓路径>"}）
  4. 当前目录向上找 plugins.registry.yaml
  5. CLI 自己所在目录向上
  6. 消费方目录向上
  7. 默认 ${defaultShown}（相对 CLI 仓库根）
  8. 自动发现：当前目录向上的 ${FE_ROOT_SIBLING_SUBDIRS.join(" / ")}
修复建议：innate-fe-cli fe-root set <基础仓路径>，或传 --root <dir> / 设 ${FE_ROOT_ENV}=<dir>。`)
}

/** 从 startDir 向上找目标仓（判定由调用方注入）。 */
function findBaseRepo(
  startDir: string,
  check: (dir: string) => boolean
): string | undefined {
  let current = resolve(startDir)
  while (true) {
    if (check(current)) return current
    const parent = resolve(current, "..")
    if (parent === current) return undefined
    current = parent
  }
}
