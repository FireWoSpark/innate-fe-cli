> [简体中文](local-binary.md) | English

# Building and installing the local binary

## Prerequisites

- [bun](https://bun.sh) (required by `--compile`)
- macOS / Linux / Windows all work

## Build

```bash
bun install
bun run build          # bin/index.js: the bun bundle shipped in the npm package (shebang #!/usr/bin/env bun)
bun run build:exe      # dist/innate-fe-cli: single-file standalone binary
```

`dist/` is gitignored. Cross-compile:

```bash
bun run build:exe:mac    # dist/innate-fe-cli-darwin-arm64
bun run build:exe:linux  # dist/innate-fe-cli-linux-x64
bun run build:exe:win    # dist/innate-fe-cli.exe
```

## Install into the local bin

```bash
bun run install:bin
# equivalent to: bun run build:exe && bun scripts/install-bin.ts
```

Default target is `~/.local/bin/innate-fe-cli` (`.exe` on Windows); an existing
command of the same name is **overwritten**. The install script writes `<target>.new`
first and then renames it, so a half-written file is never hit via PATH.

```bash
bun scripts/install-bin.ts --dir /usr/local/bin
INNATE_FE_CLI_BIN_DIR=/opt/bin bun run install:bin
INNATE_FE_CLI_BIN=/path/to/innate-fe-cli bun scripts/install-bin.ts
```

Verify:

```bash
innate-fe-cli --version
# @innate/innate-fe-cli <version>
```

If `~/.local/bin` is not on PATH:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

## Install from the private npm registry (optional)

```bash
innate-fe-cli registry start
npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873
innate-fe-cli --version
```

Note: `bin/index.js` in the npm package needs the bun runtime; the single-file binary
does not.

## FAQ

| Symptom                       | Fix                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `bun build --compile` fails   | check `bun src/index.ts --version` runs; run `bun install` first                |
| old version after install     | `command -v innate-fe-cli` to see the real path; make sure `~/.local/bin` comes first on PATH |
| Windows says the file is busy | close any running `innate-fe-cli`, then rerun `install:bin`                     |
