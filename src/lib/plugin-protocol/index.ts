/**
 * @innate/plugin-protocol — innate web plugin 协议（零运行时依赖）。
 *
 * 这是 `innate-fe/packages/plugin-protocol@0.2.4` 的 vendored 副本：innate-fe-cli
 * 是独立仓库，构建/发布时不能再依赖兄弟目录 `../../packages/...`。协议事实源仍是
 * innate-fe 仓的 `packages/plugin-protocol/src`。
 *
 * 升级同步步骤（#2 第 5 条）：
 *   1. 从 innate-fe 仓复制 packages/plugin-protocol/src/{plugin,packaging,nav,util,index}.ts
 *      覆盖本目录同名文件；
 *   2. 更新 {@link VENDORED_PROTOCOL_VERSION} 与本头注释里的版本号（两处一致）；
 *   3. 跑 `bun test`——sync.test.ts 校验常量与头注释版本一致，不一致会红。
 *
 * 事实源：
 * - plugin.ts（协议事实源）
 * - packaging.ts（协议校验的事实源）
 */

/** vendored 副本对应的上游 `@innate/plugin-protocol` 版本（与头注释 @x.y.z 一致）。 */
export const VENDORED_PROTOCOL_VERSION = "0.2.4"

export {
  PLUGIN_PROTOCOL,
  WEB_PLUGIN_PROTOCOL,
  PLUGIN_MESSAGE_SOURCE,
  SHELL_MESSAGE_SOURCE,
  SHELL_ACK_CHANNEL,
  SHELL_HELLO_CHANNEL,
  PLUGIN_ID_RE,
  DEFAULT_NAV_GROUP,
  parsePluginManifest,
  isPluginManifest,
  resolveNavItems,
  normalizeNavGroup,
  validateIframeOrigins,
  toIframeRuntimeManifest,
  isIframeRuntimeManifest,
  validateIframeRuntimeManifest,
  type PluginKind,
  type PluginNavUi,
  type PluginHomeTileUi,
  type PluginUi,
  type DomainPluginManifest,
  type IframePluginManifestJson,
  type PluginManifest,
  type IframeRuntimeManifest,
} from "./plugin"

export {
  groupNavItems,
  isDefaultNavGroup,
  type NavGroupable,
  type NavGroup,
} from "./nav"

export {
  PACKAGING_PROTOCOL,
  ALL_PROFILE,
  DEFAULT_SHELL_DIR,
  isAllProfile,
  emptyPackagingProfile,
  availableProfileNames,
  lookupProfile,
  resolveShellDir,
  parsePackagingRegistry,
  type DomainSelect,
  type IframeSelect,
  type PackagingProfile,
  type PackagingRegistryFile,
} from "./packaging"
