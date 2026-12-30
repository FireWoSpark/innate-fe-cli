# 私有 npm 源（本地 Verdaccio）

> 简体中文 | [English](private-registry.en.md)

`innate-fe-cli registry` 把本地私有 npm 源封装成一条命令：全局 Verdaccio、账号、storage、发布、消费方 `.npmrc`。

它解决三件事：

- `@innate/*` 包发布到本机私有源，不依赖公网 npm。
- 消费方项目通过 `.npmrc` 的 `@innate:registry=...` 拉取。
- 所有 innate-fe 检出共用同一个实例（同一份 storage / 账号），不会各发各的。

## 状态目录

`~/.innate-fe-cli/verdaccio/`（环境变量 `FE_CLI_HOME` 可覆盖）：

| 文件              | 作用                                                       |
| ----------------- | ---------------------------------------------------------- |
| `config.yaml`     | Verdaccio 配置（`@innate/*` 本地发布，其余代理 npmjs）     |
| `htpasswd`        | 账号密码（Verdaccio 维护）                                 |
| `auth.json`       | 本 CLI 缓存的账号 + token（权限 0600）                     |
| `storage/`        | 已发布的包与 tarball                                       |
| `verdaccio.pid`   | 本 CLI 拉起的监听进程 pid                                  |
| `verdaccio.log`   | 进程日志                                                   |
| `npmrc`           | 发布时用的独立 userconfig（不碰全局 `~/.npmrc`）           |

## 快速开始

```bash
innate-fe-cli registry setup
innate-fe-cli registry start
innate-fe-cli registry status
innate-fe-cli registry publish --bump patch
innate-fe-cli registry init <消费方目录>
```

`start` 首次会 `npx --yes verdaccio` 下载依赖。npm cache 在网络盘 / FUSE 挂载上时可能较慢，CLI 最多等 5 分钟；超时也会把已监听的进程记进 pid 文件，下次 `status` / `start` 能认出是自己的实例。

启动后会自动注册账号并缓存 token（`auth.json`）。token 默认 30 天有效，过期时 CLI 会用缓存的账号密码自动换新。

## publish

发布范围：

- **基础仓**：`packages/` 下所有 `@innate/*`（含 `private: true`，发布时临时去掉）+ `innate-fe-cli/` 目录里的 CLI 自己。
- **CLI 自己的仓库**：仓库根的 `package.json` 就是 `@innate/innate-fe-cli`，直接发布它（不需要 `plugins.registry.yaml`）。

发布前：

- CLI 包会确保 `bin/index.js` bundle 是最新的（源码更新会自动 `bun run build`）。
- 按 `workspace:*` 内部依赖做拓扑排序，被依赖的先发。
- 已存在于 registry 的版本跳过；`--bump patch|minor|major` 先升版本再发。
- 临时改写 `package.json`（去 `private`、展开 `workspace:`、`--publish-as` 改 scope），结束后还原。

```bash
innate-fe-cli registry publish                        # 全量
innate-fe-cli registry publish --only ui,web-domain   # 只发指定包
innate-fe-cli registry publish --bump patch           # 升版本再发
innate-fe-cli registry publish --dry-run              # 只打印动作
```

## 验证发布结果

```bash
curl -s http://127.0.0.1:4873/@innate%2Finnate-fe-cli | head
npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions
```

临时消费方安装验证：

```bash
tmp=$(mktemp -d)
cd "$tmp"
npm init -y
npm install @innate/innate-fe-cli --registry http://127.0.0.1:4873
npx innate-fe-cli --version
```

## 消费方接入

- `registry init <dir>`：只写 `.npmrc`（`@innate:registry=http://127.0.0.1:4873/`）。
- `install`：发布 + 写 `.npmrc` + 改写 `workspace:` + CLI 进 `devDependencies` + `pnpm install`，完整说明如下。

### `install` 详解

在**消费方项目**（独立仓，如 daily-work / innate-wip / agent-learning-workbench）目录运行，一键完成私有源接入——发布、配置、改写、安装全流程，不要求当前目录在基础仓内：

```bash
innate-fe-cli install               # 发布 @innate/* + CLI → 写消费方 .npmrc → 改 workspace: → pnpm install
innate-fe-cli install --dev         # 装完顺手 pnpm dev
innate-fe-cli install --no-publish  # 跳过发布，直接用 registry 上已有版本（不需要基础仓）
innate-fe-cli install --refresh     # 纯消费方模式：把所有 @innate/* 刷到 registry 最新版本（不需要基础仓）
innate-fe-cli install --bump patch  # 基础仓源码改过后：升版本再发再装
innate-fe-cli install --publish-as @variableway
                                     # 发布身份：monorepo 包名不动，发布时改写为该 scope，
                                     # 消费方依赖名与 .npmrc 作用域行随之切换（GitHub Packages 的
                                     # scope=owner 限制下，@innate 组织不可用时用它发到 @variableway）
innate-fe-cli install --dry-run     # 只打印动作（发布顺序 / .npmrc / 改写预览）
```

**两种模式**：

| 模式                 | 触发                         | 要基础仓吗 | 做什么                                                                                                    |
| -------------------- | ---------------------------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| **发布模式**（默认） | 不带 `--no-publish`          | **要**     | 发布基础仓的 `@innate/*`（含 CLI 自己）→ 写 `.npmrc` → 改写 → `pnpm install`                              |
| **纯消费方模式**     | `--refresh` / `--no-publish` | **不要**   | 只读 registry：包名取自消费方自己的 `package.json`，版本查 registry → 写 `.npmrc` → 改写 → `pnpm install` |

纯消费方模式**不依赖任何本地路径** —— `@innate/*` 从私有源来，消费方只认「registry 地址 + 版本范围 + lockfile」，换台机器照样能用。

- `--refresh`：把消费方**所有** `@innate/*` 的范围刷成 registry 上的最新版本（`^<latest>`），
  是「自动跟进最新发布版本」的官方入口（`pnpm update --latest @innate/*` 是 pnpm 原生等价物）。
- `--no-publish`：只改 `workspace:` 协议，已是普通范围的不动（幂等）。
- `workspace:*` 会被改写为 `^<发布版本>`（范围型 `workspace:^0.1.0` 保留范围）；已是普通
  范围的条目不动，重复执行幂等。`--refresh` 则把**所有** `@innate/*` 范围刷到 registry 最新。

装完之后**打包 CLI 来自私有源**：`@innate/innate-fe-cli`（bin 名仍是 `innate-fe-cli`）写进消费方 `devDependencies`，命令在 `node_modules/.bin/innate-fe-cli`。消费方脚本不要再引用基础仓的本地源码路径（如 `<基础仓>/innate-fe-cli/src/index.ts`）——基础仓在哪个目录、有没有检出，都与消费方无关。跑 CLI 需要 [bun](https://bun.sh)（bundle 的 shebang 是 `#!/usr/bin/env bun`）。

消费方 `package.json` 里推荐用薄包装器调 CLI（优先私有源安装的 bin，本地检出只作开发兜底）：

```js
// scripts/cli.mjs —— 解析顺序：INNATE_FE_CLI → node_modules/.bin/innate-fe-cli（私有源）→ feRoot 兜底
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "..")
// pnpm 在 .bin 下放平台对应的 shim：Windows 是 .cmd
const local = join(
  ROOT,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "innate-fe-cli.cmd" : "innate-fe-cli"
)
const env = process.env.INNATE_FE_CLI

let command
if (env) command = { bin: env, args: [] }
else if (existsSync(local)) command = { bin: local, args: [] }
else {
  // 开发兜底：本地基础仓检出的平台二进制 / bun 源码直跑
  let feRoot = process.env.INNATE_FE_ROOT
  try {
    feRoot ??= JSON.parse(
      readFileSync(join(ROOT, ".innate-fe-cli.json"), "utf8")
    ).feRoot
  } catch {}
  if (!feRoot) {
    console.error(
      "未找到 innate-fe-cli：先 innate-fe-cli install（走私有源），或设 INNATE_FE_ROOT"
    )
    process.exit(1)
  }
  const exe = join(
    feRoot,
    "bin",
    process.platform === "win32" ? "innate-fe-cli.exe" : "innate-fe-cli"
  )
  command = existsSync(exe)
    ? { bin: exe, args: [] }
    : { bin: "bun", args: [join(feRoot, "innate-fe-cli", "src", "index.ts")] }
}
const r = spawnSync(command.bin, [...command.args, ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: "inherit",
  shell: process.platform === "win32",
})
process.exit(r.status ?? 1)
```

## 远端私有源

```bash
innate-fe-cli registry publish --url https://npm.pkg.github.com --token <tok> --publish-as @variableway
innate-fe-cli registry init <dir> --url https://npm.pkg.github.com
```

- `--url` 指向远端时不拉起本机 Verdaccio；token 来自 `--token` 或 `NPM_TOKEN` / `NODE_AUTH_TOKEN` / `FE_REGISTRY_TOKEN`。
- GitHub Packages 的 `scope=owner` 限制下，用 `--publish-as @owner` 发布到自己的 scope。

## 迁移旧实例

```bash
innate-fe-cli registry migrate --from <旧 .verdaccio 目录>
```

只补全局目录缺的版本 / 账号 / token；全局已有的不覆盖。

## 排错

| 现象                                    | 处理                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `registry status` 显示离线              | `registry start`；日志见 `~/.innate-fe-cli/verdaccio/verdaccio.log`                           |
| `start` 等待超时                        | 首次 npx 下载慢；确认 `npx --yes verdaccio --version` 可用，或设 `FE_VERDACCIO_BOOTSTRAP=pnpm` |
| 端口被占                                | `registry status` 看归属；别的 Verdaccio 会被接管，非 Verdaccio 进程请换 `--port`             |
| 发布 401                                | `auth.json` 的 token 过期；删掉它让 CLI 重新登录，或检查 `htpasswd`                            |
| `EPUBLISHCONFLICT` / already present    | 同版本已存在，加 `--bump patch`                                                               |
| 消费方 `npm ERR! 404`                   | 确认 `.npmrc` 的 `@innate:registry` 指向私有源，包名 / 版本已发布                            |
| `private: true` 发不出去                | CLI 发布时会临时去掉；手动 `npm publish` 需自己处理                                           |

## 手动操作（排错用）

```bash
curl http://127.0.0.1:4873/@innate%2Finnate-fe-cli

# 用 CLI 生成的 publisher npmrc 手动发布
npm publish --registry http://127.0.0.1:4873 --userconfig ~/.innate-fe-cli/verdaccio/npmrc
```
