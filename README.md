# innate-fe-cli

> [简体中文](README-ZH.md) | English

<!-- coverage-badge:start -->
![coverage](https://img.shields.io/badge/coverage-63.72%25-yellowgreen)
<!-- coverage-badge:end -->

Standalone bun CLI for the innate ecosystem: run a **local private npm registry**
and **assemble innate-fe projects** from profiles.

## Features

- **Private npm registry** — one-command local Verdaccio: start/stop/status,
  publish `@innate/*` + the CLI itself, consumer onboarding (`.npmrc`,
  `workspace:` rewriting, CLI into `devDependencies`)
- **Project assembly** — profile-driven `scan / gen / dev / prepare / import /
  build / assemble / all / preview`, plus `verify-flags` / `verify-store`
- **Bootstrap** — `doctor` (environment check), `setup` (one-shot machine setup),
  `init` (scaffold a new project), `release` (build → verify → package)
- **Global CLI** — single-file binary via `bun run install:bin`; `fe-root`
  base-repo pointer with defaults for side-by-side checkouts (`../innate-fe`)

## Install

| Way           | Command                                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| From source   | `git clone … && bun install && bun run install:bin` → `~/.local/bin/innate-fe-cli` (details: [docs/local-binary.md](docs/local-binary.md)) |
| Private registry | `innate-fe-cli registry start`, then `npm install -g @innate/innate-fe-cli --registry http://127.0.0.1:4873`                     |
| Consumer project | run `innate-fe-cli install` in the consumer directory (CLI lands in `devDependencies`)                                          |

Check: `innate-fe-cli --version` · `innate-fe-cli doctor`.

## Private registry management

Local global Verdaccio — every checkout shares one storage / account. State lives
in `~/.innate-fe-cli/verdaccio/` (never committed).

```bash
innate-fe-cli registry setup            # generate config (idempotent)
innate-fe-cli registry start            # background start (takes over occupied Verdaccio ports)
innate-fe-cli registry status           # pid / port ownership / ping
innate-fe-cli registry publish --bump patch   # publish @innate/* + CLI (base repo or this CLI repo)
innate-fe-cli registry init <consumer>  # write .npmrc for a consumer
```

| Task                        | Command                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| Publish / remote / identity | `registry publish [--only ui] [--bump patch] [--dry-run] [--url <url> --token <tok>] [--publish-as @owner]` |
| Migrate an old instance     | `registry migrate --from <old .verdaccio>`                                                               |
| One-shot consumer onboarding | `install` (`--refresh` / `--no-publish` = consumer-only, no base repo needed)                            |
| Base-repo pointer           | `fe-root show [--json]` · `fe-root set <dir>` · `fe-root unset`                                          |

- **Publish scope**: every `@innate/*` under the base repo's `packages/` (incl.
  `private: true`, dropped temporarily) + the CLI itself; running at the CLI repo
  root publishes only the CLI (no `plugins.registry.yaml` needed).
- **Automatic before publish**: topological sort → expand `workspace:*` → skip
  versions already on the registry → rebuild the bundle after a bump (so
  `--version` reports the new number).
- **Verify**: `innate-fe-cli --version` must match
  `npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions`.

### Locating the base repo

`registry publish` and `install` (publish mode) resolve the base repo in this
order:

1. `--root <dir>`
2. env `INNATE_FE_ROOT`
3. config `.innate-fe-cli.json` (consumer dir or `~`) — pin with
   `innate-fe-cli fe-root set <dir>`
4. walk up from the current directory
5. the CLI's own checkout
6. default `<CLI repo root>/../innate-fe` (side-by-side layout)
7. conventional subpaths (`framework/innate-fe`, `base/innate-fe`, `innate-fe`)

Assembler commands (`scan / gen / dev`) only require `plugins.registry.yaml`;
publish additionally requires a publishable `@innate/*` package in the directory.

Details & troubleshooting: [docs/private-registry.md](docs/private-registry.md)
(publish checklist, consumer `install` modes, remote registries, common errors).

## Assembly and release

Profile names come from the **current repo's** `plugins.registry.yaml`; pass
`--root <base repo>` when running outside it.

| Goal                              | Command                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| Selection status                  | `scan`                                                                                   |
| Generate seams (`--check` only)   | `gen --profile <name>`                                                                   |
| Local dev (shell `:4020` + iframes) | `dev --profile <name>` (`--dry-run` prints the plan)                                   |
| Static iframe artifacts           | `prepare --profile <name>` or `--id <id>` (`--force` rebuilds)                          |
| Import external artifacts         | `import <id> --from <dir>`                                                               |
| Build shell / assemble `deploy/`  | `build [--profile <name>]` · `assemble`                                                  |
| One-shot package + preview `:4173` | `all --profile <name>` → `preview`                                                      |
| Flag / store reconciliation       | `verify-flags` · `verify-store`                                                          |

Assembly type → profile (names follow your repo's yaml): empty shell `empty` ·
domain surface into shell `admin` · static iframes `iframe-apps` · mixed
`apps` / `all`. `localhost` iframes are not covered by `all`'s prepare —
`import` them first for static sites.

**Releasing the CLI** (bump + publish + GitHub Release with coverage):

```bash
bun run test:coverage                        # refresh coverage in both READMEs
innate-fe-cli registry publish --bump patch  # bump version + publish to the private registry
bun scripts/release-notes.ts v0.1.7 --create # GitHub Release: auto-generated notes + coverage
```

## Test coverage

```bash
bun run test:coverage   # bun test --coverage (text + lcov) and refresh the summary below
```

The same numbers are injected into GitHub Release notes by
`scripts/release-notes.ts`; the lcov report lands in `coverage/lcov.info`.

<!-- coverage:start -->
- Last run **2026-12-30** — lines **63.72%** · functions **70.41%** · tests 233 pass / 10 fail (`bun test --coverage`, all files loaded by tests)
<!-- coverage:end -->

Per-file line coverage (worst first):

<!-- coverage-chart:start -->
![Coverage by file](docs/coverage.svg)
<!-- coverage-chart:end -->

## Documentation

- [docs/README.md](docs/README.md) — documentation index
- [docs/private-registry.md](docs/private-registry.md) — private registry: publish, consumer onboarding, remote registries, troubleshooting
- [docs/local-binary.md](docs/local-binary.md) — build the single-file binary and install it into `~/.local/bin`
- [README-ZH.md](README-ZH.md) — 简体中文
