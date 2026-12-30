---
name: innate-fe-cli
description: >
  innate-fe-cli: manage the private npm registry and the full lifecycle of
  innate-fe projects — create (doctor / setup / init), assemble (profile
  gen / dev / prepare / build / assemble), release & CI (release, registry
  publish, workflow templates). 管理私有 npm 源与 innate-fe 项目全生命周期：
  创建 → 组装 → 发布 → CI。触发词：registry、verdaccio、私有源、publish、
  install 接入、fe-root、doctor、setup、init、release、profile、gen 接缝、
  选包、dev、prepare、build、assemble、verify、CI、全局 CLI、--version。
  新建插件用 fe-starter，primitive 用 fe-ui，验证用 fe-verify。
disable-model-invocation: true
---

# innate-fe-cli — 安装检查 / 私有源 / 组装

事实源：registry 与基础仓定位见 `README-ZH.md`；其余命令的 flag 见 `innate-fe-cli --help`（`src/index.ts` usage）；文档索引 `docs/README.md`。通用约束见 `fe-overview`；跨仓命令见 [`../fe-overview/references/repo-map.md`](../fe-overview/references/repo-map.md)。

调用：`innate-fe-cli <cmd> [--profile <name>] [--root <基础仓>]`。
基础仓定位：`--root` > `INNATE_FE_ROOT` > 配置（`fe-root set`）> 当前目录上溯 > 默认 `<CLI 仓库根>/../innate-fe` > 自动发现——完整顺序见 README-ZH「基础仓定位」。

English version 见文末（English version at the end of this file）。

## 1. 安装与检查

**装（三选一）**

| 方式     | 命令                                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 源码检出 | `bun install && bun run install:bin` → 装进 `~/.local/bin/innate-fe-cli`（覆盖旧版；交叉编译见 `docs/local-binary.md`）                    |
| 私有源   | `innate-fe-cli registry start` 后 `npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873`                                   |
| 消费方   | 在消费方目录跑 `innate-fe-cli install`（CLI 写进 `devDependencies`，命令在 `node_modules/.bin/innate-fe-cli`）                              |

**检查**

```bash
innate-fe-cli --version     # 发布后应与 registry 的 dist-tags.latest 一致
command -v innate-fe-cli    # 看实际路径；报「未知子命令」= PATH 上是旧版 → 重跑 bun run install:bin
innate-fe-cli doctor        # 四层体检：工具链 / 私有源 / 工作区 / pnpm store，缺什么当场点名
```

机器与项目初始化另有三命令：`setup`（一键装环境，幂等）、`init`（脚手架新项目）、`release`（构建→校验→打包一键发布），flag 见 `--help`。

## 2. 私有 npm 源（registry）

本地全局 Verdaccio：状态在 `~/.innate-fe-cli/verdaccio/`，所有检出共用同一份 storage / 账号。

| 任务                   | 命令                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 初始化 / 启停 / 状态   | `registry setup` · `registry start` · `registry stop` · `registry status`                                          |
| 发布全部 `@innate/*`+CLI | `registry publish`（`--only ui,...` 指定包 · `--bump patch\|minor\|major` 升版本 · `--dry-run` 只打印）          |
| 发远端 / 换发布身份    | `registry publish --url <url> --token <tok> [--publish-as @owner]`                                                |
| 迁移旧实例             | `registry migrate --from <旧 .verdaccio 目录>`                                                                    |
| 消费方写 `.npmrc`      | `registry init <消费方目录>`                                                                                      |
| 消费方一站式接入       | `install`（发布 + 改写 `workspace:` + CLI 进 devDependencies；`--refresh` / `--no-publish` 为纯消费方模式）        |
| 基础仓指针             | `fe-root show [--json]` · `fe-root set <dir>` · `fe-root unset`                                                   |

- **发布范围**：基础仓 `packages/` 下全部 `@innate/*`（含 `private: true`，发布时临时去掉）+ CLI 自己；在 CLI 仓根跑只发 CLI（不需要 `plugins.registry.yaml`）。
- **发布前自动**：拓扑排序 → 展开 `workspace:*` → 跳过 registry 已有版本 → bump 后重建 bundle（保证 `--version` 是新号）。
- **验证**：`innate-fe-cli --version`、`npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions`、临时目录 `npm install ... --registry ...` 装一次。
- **常见坑**：`start` 首次 npx 下载依赖最多等 5 分钟；401 删 `~/.innate-fe-cli/verdaccio/auth.json` 重登；同版本冲突加 `--bump patch`；消费方 404 查 `.npmrc` 的 `@innate:registry` 是否指向私有源。

细节与排错：[`docs/private-registry.md`](../docs/private-registry.md)。

## 3. 组装不同项目（按 profile）

profile 名以**所在仓** `plugins.registry.yaml` 为准；在仓外跑加 `--root <基础仓>`。

| 目标                           | 命令                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------- |
| 看选包状态                     | `scan`                                                                          |
| 生成接缝（`--check` 只校验）   | `gen --profile <name>`                                                          |
| 本地开发（壳 `:4020` + iframe）| `dev --profile <name>`（`--dry-run` 只打印计划，`--skip-store-check` 临时跳过 store 闸门） |
| 同源静态 iframe 产物           | `prepare --profile <name>` 或 `--id <id>`（`--force` 重建）                     |
| 外部产物导入（根需 `index.html`）| `import <id> --from <dir>`                                                     |
| 打壳 / 组装 `deploy/`          | `build [--profile <name>] [--with-standalone]` · `assemble [--bundle-domains]`  |
| 一条龙 + 预览 `:4173`          | `all --profile <name>` → `preview`                                              |
| 开关对账 / pnpm store 校验     | `verify-flags` · `verify-store`（`dev` 启动时自动跑）                           |

**组装类型 → profile**（名字以本仓 yaml 为准，不同项目换 profile 即可）：

- 空壳起步：`empty`
- domain 打包面进壳：`admin`
- 静态 iframe（相对 `iframeSrc`，prepare 构建 + 导入）：`iframe-apps` 一类
- 混合（壳内 domain + showcase 进程 + 静态产物）：`apps` / `all`
- `localhost` iframe 不被 `all` 的 prepare 覆盖，进静态站先 `import`

**禁忌**：不手改 `shells/webshell/src/gen/*`（生成物）；`domains/`（打包面，gitignore）不放源码、不提交生成物；`import` 只收构建产物。改完选包 / 接缝跑 `pnpm verify:codegen` 绿（lockfile 不得含 `domains/*` importer）。

---

# innate-fe-cli — Install & check / private registry / assembly

> [简体中文](#innate-fe-cli--安装检查--私有源--组装) | English

Source of truth: registry & base-repo resolution in `README.md`; flags for all
other commands in `innate-fe-cli --help` (`src/index.ts` usage); doc index
`docs/README.md`. General constraints: `fe-overview`; cross-repo commands:
[`../fe-overview/references/repo-map.md`](../fe-overview/references/repo-map.md).

Invocation: `innate-fe-cli <cmd> [--profile <name>] [--root <base repo>]`.
Base-repo resolution: `--root` > `INNATE_FE_ROOT` > config (`fe-root set`) >
walk up from the current directory > default `<CLI repo root>/../innate-fe` >
auto-discovery — full order in README "Locating the base repo".

## 1. Install & check

**Install (pick one)**

| Way            | Command                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| From source    | `bun install && bun run install:bin` → into `~/.local/bin/innate-fe-cli` (overwrites the old one; cross-compile: `docs/local-binary.en.md`) |
| From registry  | `innate-fe-cli registry start`, then `npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873`                                |
| In a consumer  | run `innate-fe-cli install` in the consumer directory (CLI lands in `devDependencies`, command at `node_modules/.bin/innate-fe-cli`)        |

**Check**

```bash
innate-fe-cli --version     # after a publish, must match the registry's dist-tags.latest
command -v innate-fe-cli    # inspect the real path; "unknown subcommand" = stale global → rerun bun run install:bin
innate-fe-cli doctor        # four-layer check: toolchain / private registry / workspace / pnpm store
```

Environment & project bootstrap live in three other commands: `setup`
(idempotent one-shot environment install), `init` (scaffold a new project),
`release` (build → verify → package in one shot) — flags via `--help`.

## 2. Private npm registry

Local global Verdaccio: state in `~/.innate-fe-cli/verdaccio/`; every checkout
shares one storage / account.

| Task                     | Command                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| init / start / stop / status | `registry setup` · `registry start` · `registry stop` · `registry status`                                     |
| Publish all `@innate/*` + CLI | `registry publish` (`--only ui,...` · `--bump patch\|minor\|major` · `--dry-run`)                             |
| Remote registry / identity | `registry publish --url <url> --token <tok> [--publish-as @owner]`                                              |
| Migrate an old instance  | `registry migrate --from <old .verdaccio dir>`                                                                   |
| Write consumer `.npmrc`  | `registry init <consumer dir>`                                                                                    |
| One-shot consumer onboarding | `install` (publish + rewrite `workspace:` + CLI into devDependencies; `--refresh` / `--no-publish` = consumer-only) |
| Base-repo pointer        | `fe-root show [--json]` · `fe-root set <dir>` · `fe-root unset`                                                  |

- **Publish scope**: every `@innate/*` under the base repo's `packages/` (incl.
  `private: true`, dropped temporarily) + the CLI itself; running at the CLI
  repo root publishes only the CLI (no `plugins.registry.yaml` needed).
- **Automatic before publish**: topological sort → expand `workspace:*` → skip
  versions already on the registry → rebuild the bundle after a bump (so
  `--version` reports the new number).
- **Verify**: `innate-fe-cli --version`,
  `npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions`,
  and a throwaway `npm install ... --registry ...`.
- **Common pitfalls**: first `start` downloads via npx (wait up to 5 minutes);
  401 → delete `~/.innate-fe-cli/verdaccio/auth.json` and re-login; version
  conflict → add `--bump patch`; consumer 404 → check `.npmrc`'s
  `@innate:registry` points at the private registry.

Details & troubleshooting: [`docs/private-registry.en.md`](../docs/private-registry.en.md).

## 3. Assembling projects (profile-driven)

Profile names come from the **current repo's** `plugins.registry.yaml`; pass
`--root <base repo>` when running outside it.

| Goal                             | Command                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| View selection status            | `scan`                                                                                   |
| Generate seams (`--check` only)  | `gen --profile <name>`                                                                   |
| Local dev (shell on `:4020` + iframes) | `dev --profile <name>` (`--dry-run` prints the plan; `--skip-store-check` bypasses the store gate) |
| Same-origin static iframe artifacts | `prepare --profile <name>` or `--id <id>` (`--force` rebuilds)                         |
| Import external artifacts (root needs `index.html`) | `import <id> --from <dir>`                                                |
| Build shell / assemble `deploy/` | `build [--profile <name>] [--with-standalone]` · `assemble [--bundle-domains]`           |
| One-shot package + preview `:4173` | `all --profile <name>` → `preview`                                                      |
| Flag reconciliation / pnpm store check | `verify-flags` · `verify-store` (runs automatically when `dev` starts)               |

**Assembly type → profile** (names follow your repo's yaml; switch profile to
change project shape):

- Empty shell: `empty`
- Domain packaging surface into the shell: `admin`
- Static iframes (relative `iframeSrc`, prepare builds + imports): the
  `iframe-apps` family
- Mixed (in-shell domain + showcase process + static artifacts): `apps` / `all`
- `localhost` iframes are **not** covered by `all`'s prepare — `import` them
  first to get into a static site

**Don'ts**: never hand-edit `shells/webshell/src/gen/*` (generated); keep
`domains/` (packaging surface, gitignore) free of source and committed output;
`import` only takes build artifacts. After changing selection / seams, keep
`pnpm verify:codegen` green (lockfile must contain no `domains/*` importer).
