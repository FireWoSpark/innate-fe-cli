# 本地 binary 编译与安装

> 简体中文 | [English](local-binary.en.md)

## 前置

- [bun](https://bun.sh)（`--compile` 需要）
- macOS / Linux / Windows 均可

## 编译

```bash
bun install
bun run build          # bin/index.js：npm 包里的 bun bundle（shebang #!/usr/bin/env bun）
bun run build:exe      # dist/innate-fe-cli：单文件独立 binary
```

`dist/` 已 gitignore。交叉编译：

```bash
bun run build:exe:mac    # dist/innate-fe-cli-darwin-arm64
bun run build:exe:linux  # dist/innate-fe-cli-linux-x64
bun run build:exe:win    # dist/innate-fe-cli.exe
```

## 安装到本地 bin

```bash
bun run install:bin
# 等价于：bun run build:exe && bun scripts/install-bin.ts
```

默认目标 `~/.local/bin/innate-fe-cli`（Windows 为 `.exe`），**覆盖**已存在的同名命令。安装脚本先写 `<target>.new` 再 rename，避免半截文件被 PATH 命中。

```bash
bun scripts/install-bin.ts --dir /usr/local/bin
INNATE_FE_CLI_BIN_DIR=/opt/bin bun run install:bin
INNATE_FE_CLI_BIN=/path/to/innate-fe-cli bun scripts/install-bin.ts
```

验证：

```bash
innate-fe-cli --version
# @innate/innate-fe-cli <version>
```

如果 `~/.local/bin` 不在 PATH：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

## 从私有 npm 源安装（可选）

```bash
innate-fe-cli registry start
npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873
innate-fe-cli --version
```

注意：npm 包里的 `bin/index.js` 需要 bun 运行时；单文件 binary 不需要。

## 常见问题

| 现象                          | 处理                                                                    |
| ----------------------------- | ----------------------------------------------------------------------- |
| `bun build --compile` 失败    | 确认 `bun src/index.ts --version` 能跑；先 `bun install`                |
| 安装后仍是旧版                | `command -v innate-fe-cli` 看实际路径；确认 `~/.local/bin` 在 PATH 前面 |
| Windows 提示文件被占用        | 关闭正在运行的 `innate-fe-cli`，再重跑 `install:bin`                    |
