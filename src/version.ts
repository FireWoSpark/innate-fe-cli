/**
 * CLI 版本信息。`package.json` 会被 bun 打进 bundle / 单文件 binary，
 * 所以编译后的 `innate-fe-cli --version` 也能报出真实版本号。
 */
import pkg from "../package.json"

/** CLI 版本号（来自 package.json）。 */
export const CLI_VERSION: string = pkg.version

/** `@innate/innate-fe-cli 0.1.6` 形式的一行版本信息。 */
export function cliVersionLine(): string {
  return `${pkg.name} ${pkg.version}`
}
