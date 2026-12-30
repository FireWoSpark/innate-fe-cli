# innate-fe-cli

> 简体中文 | [English](README.md)

<!-- coverage-badge:start -->
![coverage](https://img.shields.io/badge/coverage-63.72%25-yellowgreen)
<!-- coverage-badge:end -->

面向 innate 生态的独立 bun CLI：管理**本地私有 npm 源**，并按 profile **组装 innate-fe 项目**。

## 主要功能

- **私有 npm 源** — 一条命令管理本地全局 Verdaccio：启停查、发布 `@innate/*` + CLI 自己、
  消费方接入（`.npmrc`、`workspace:` 改写、CLI 进 `devDependencies`）
- **项目组装** — 按 profile 驱动 `scan / gen / dev / prepare / import / build / assemble /
  all / preview`，另有 `verify-flags` / `verify-store` 对账
- **环境引导** — `doctor`（环境体检）、`setup`（一键装环境）、`init`（脚手架新项目）、
  `release`（构建→校验→打包一键发布）
- **全局 CLI** — `bun run install:bin` 装单文件 binary；`fe-root` 基础仓指针，
  默认支持并排 checkout 布局（`../innate-fe`）

## 安装

| 方式           | 命令                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 源码检出       | `git clone … && bun install && bun run install:bin` → `~/.local/bin/innate-fe-cli`（详见 [docs/local-binary.md](docs/local-binary.md)） |
| 私有源         | `innate-fe-cli registry start` 后 `npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873`                       |
| 消费方项目内   | 在消费方目录跑 `innate-fe-cli install`（CLI 写进 `devDependencies`）                                                           |

检查：`innate-fe-cli --version` · `innate-fe-cli doctor`。

## 私有 npm 源管理

本地全局 Verdaccio —— 所有检出共用同一份 storage / 账号，状态在
`~/.innate-fe-cli/verdaccio/`（不进版本库）。

```bash
innate-fe-cli registry setup            # 生成配置（幂等）
innate-fe-cli registry start            # 后台启动（端口被占的 Verdaccio 会被接管）
innate-fe-cli registry status           # pid / 端口归属 / ping
innate-fe-cli registry publish --bump patch   # 发布 @innate/* + CLI（基础仓或本 CLI 仓库）
innate-fe-cli registry init <消费方目录> # 给消费方写 .npmrc
```

| 任务                     | 命令                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| 发布 / 远端 / 换身份     | `registry publish [--only ui] [--bump patch] [--dry-run] [--url <url> --token <tok>] [--publish-as @owner]` |
| 迁移旧实例               | `registry migrate --from <旧 .verdaccio>`                                                              |
| 消费方一站式接入         | `install`（`--refresh` / `--no-publish` 为纯消费方模式，不需要基础仓）                                 |
| 基础仓指针               | `fe-root show [--json]` · `fe-root set <dir>` · `fe-root unset`                                        |

- **发布范围**：基础仓 `packages/` 下全部 `@innate/*`（含 `private: true`，发布时临时去掉）
  + CLI 自己；在 CLI 仓根跑只发 CLI（不需要 `plugins.registry.yaml`）。
- **发布前自动**：拓扑排序 → 展开 `workspace:*` → 跳过 registry 已有版本 → bump 后重建
  bundle（保证 `--version` 是新号）。
- **验证**：`innate-fe-cli --version` 应与
  `npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions` 一致。

### 基础仓定位

`registry publish` 与 `install`（发布模式）按以下顺序定位基础仓：

1. `--root <dir>`
2. 环境变量 `INNATE_FE_ROOT`
3. 配置文件 `.innate-fe-cli.json`（消费方目录或 `~`）——用
   `innate-fe-cli fe-root set <dir>` 固定
4. 当前目录向上找
5. CLI 自己所在的检出
6. 默认 `<CLI 仓库根>/../innate-fe`（并排 checkout 布局）
7. 约定子路径（`framework/innate-fe`、`base/innate-fe`、`innate-fe`）

组装命令（`scan / gen / dev`）只要求 `plugins.registry.yaml`；发布还要求目录里
**真有可发布的 `@innate/*` 包**。

细节与排错：[docs/private-registry.md](docs/private-registry.md)
（发布清单、消费方 `install` 模式、远端源、常见错误）。

## 组装与发布

profile 名以**所在仓** `plugins.registry.yaml` 为准；在仓外跑加 `--root <基础仓>`。

| 目标                           | 命令                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| 看选包状态                     | `scan`                                                                               |
| 生成接缝（`--check` 只校验）   | `gen --profile <name>`                                                               |
| 本地开发（壳 `:4020` + iframe）| `dev --profile <name>`（`--dry-run` 只打印计划）                                     |
| 静态 iframe 产物               | `prepare --profile <name>` 或 `--id <id>`（`--force` 重建）                          |
| 导入外部产物                   | `import <id> --from <dir>`                                                            |
| 打壳 / 组装 `deploy/`          | `build [--profile <name>]` · `assemble`                                               |
| 一条龙 + 预览 `:4173`          | `all --profile <name>` → `preview`                                                    |
| 开关 / store 对账              | `verify-flags` · `verify-store`                                                       |

组装类型 → profile（名字以本仓 yaml 为准）：空壳 `empty` · domain 打包面进壳 `admin` ·
静态 iframe `iframe-apps` · 混合 `apps` / `all`。`localhost` iframe 不被 `all` 的
prepare 覆盖，进静态站先 `import`。

**发布 CLI**（升版本 + 发私有源 + 带覆盖率的 GitHub Release）：

```bash
bun run test:coverage                        # 刷新两份 README 里的覆盖率
innate-fe-cli registry publish --bump patch  # 升版本 + 发到私有源
bun scripts/release-notes.ts v0.1.7 --create # GitHub Release：自动生成 notes + 覆盖率
```

## 测试覆盖率

```bash
bun run test:coverage   # bun test --coverage（text + lcov）并刷新下方汇总
```

`scripts/release-notes.ts` 会把同一套数字注入 GitHub Release notes；
lcov 报告在 `coverage/lcov.info`。

<!-- coverage:start -->
- 最近一次运行 **2026-12-30** — 行覆盖 **63.72%** · 函数覆盖 **70.41%** · 测试 233 pass / 10 fail（`bun test --coverage`，统计所有被测试加载的文件）
<!-- coverage:end -->

逐文件行覆盖率（最差在前）：

<!-- coverage-chart:start -->
![Coverage by file](docs/coverage.svg)
<!-- coverage-chart:end -->

## 文档

- [docs/README.md](docs/README.md) — 文档索引
- [docs/private-registry.md](docs/private-registry.md) — 私有 npm 源：发布、消费方接入、远端源、排错
- [docs/local-binary.md](docs/local-binary.md) — 编译单文件 binary 并装进 `~/.local/bin`
- [README.md](README.md) — English
