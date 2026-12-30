> [简体中文](private-registry.md) | English

# Private npm registry (local Verdaccio)

`innate-fe-cli registry` wraps the local private npm registry into a single command:
global Verdaccio, accounts, storage, publishing, and consumer `.npmrc`.

It solves three things:

- `@innate/*` packages publish to a private registry on your machine, with no dependency on public npm.
- Consumer projects pull them via the `@innate:registry=...` line in `.npmrc`.
- All innate-fe checkouts share one instance (one storage / one account), so nobody publishes to a private registry of their own.

## State directory

`~/.innate-fe-cli/verdaccio/` (override with the `FE_CLI_HOME` env var):

| File              | Purpose                                                                     |
| ----------------- | --------------------------------------------------------------------------- |
| `config.yaml`     | Verdaccio config (`@innate/*` publish locally, everything else proxied to npmjs) |
| `htpasswd`        | Account passwords (maintained by Verdaccio)                                 |
| `auth.json`       | Account + token cached by this CLI (mode 0600)                              |
| `storage/`        | Published packages and tarballs                                             |
| `verdaccio.pid`   | Pid of the listener process this CLI started                                |
| `verdaccio.log`   | Process log                                                                 |
| `npmrc`           | Dedicated userconfig used at publish time (never touches global `~/.npmrc`) |

## Quick start

```bash
innate-fe-cli registry setup
innate-fe-cli registry start
innate-fe-cli registry status
innate-fe-cli registry publish --bump patch
innate-fe-cli registry init <consumer dir>
```

The first `start` runs `npx --yes verdaccio` to download dependencies. If the npm
cache lives on a network disk / FUSE mount this can be slow; the CLI waits up to 5
minutes. On timeout the already-listening process is still recorded in the pid file,
so the next `status` / `start` recognizes it as our own instance.

After startup the account is registered automatically and the token is cached
(`auth.json`). Tokens are valid for 30 days by default; when they expire the CLI
renews them with the cached credentials.

## publish

Publish scope:

- **Base repo**: every `@innate/*` under `packages/` (including `private: true`, which
  is dropped temporarily at publish time) + the CLI itself inside `innate-fe-cli/`.
- **The CLI's own repo**: the root `package.json` is `@innate/innate-fe-cli`, so it is
  published directly (no `plugins.registry.yaml` required).

Before publishing:

- The CLI package makes sure the `bin/index.js` bundle is up to date (source changes
  trigger `bun run build` automatically).
- Internal `workspace:*` dependencies are topologically sorted; dependencies publish first.
- Versions already on the registry are skipped; `--bump patch|minor|major` bumps first, then publishes.
- `package.json` is rewritten temporarily (drop `private`, expand `workspace:`, change
  the scope with `--publish-as`) and restored afterwards.

```bash
innate-fe-cli registry publish                        # everything
innate-fe-cli registry publish --only ui,web-domain   # only the listed packages
innate-fe-cli registry publish --bump patch           # bump the version, then publish
innate-fe-cli registry publish --dry-run              # print actions only
```

## Verifying a publish

```bash
curl -s http://127.0.0.1:4873/@innate%2Finnate-fe-cli | head
npm view @innate/innate-fe-cli --registry http://127.0.0.1:4873 versions
```

Install check from a throwaway consumer:

```bash
tmp=$(mktemp -d)
cd "$tmp"
npm init -y
npm install @innate/innate-fe-cli --registry http://127.0.0.1:4873
npx innate-fe-cli --version
```

## Consumer onboarding

- `registry init <dir>`: only writes `.npmrc` (`@innate:registry=http://127.0.0.1:4873/`).
- `install`: publish + write `.npmrc` + rewrite `workspace:` + add the CLI to
  `devDependencies` + `pnpm install` — full details below.

### `install` in detail

Run it inside a **consumer project** (a standalone repo such as daily-work /
innate-wip / agent-learning-workbench) to complete private-registry onboarding in one
shot — publish, configure, rewrite, install. The current directory does not need to
be inside the base repo:

```bash
innate-fe-cli install               # publish @innate/* + CLI → write consumer .npmrc → rewrite workspace: → pnpm install
innate-fe-cli install --dev         # run pnpm dev after install
innate-fe-cli install --no-publish  # skip publishing, use versions already on the registry (no base repo needed)
innate-fe-cli install --refresh     # consumer-only mode: bump all @innate/* to the latest registry versions (no base repo needed)
innate-fe-cli install --bump patch  # after changing base-repo source: bump version, publish, reinstall
innate-fe-cli install --publish-as @variableway
                                     # publish identity: keep monorepo package names, rewrite them to this
                                     # scope at publish time; consumer dependency names and the .npmrc scope
                                     # line follow (needed for GitHub Packages' scope=owner restriction
                                     # when the @innate org is unavailable)
innate-fe-cli install --dry-run     # print actions only (publish order / .npmrc / rewrite preview)
```

**Two modes**:

| Mode                       | Trigger                      | Base repo needed | What it does                                                                                         |
| -------------------------- | ---------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------- |
| **Publish mode** (default) | without `--no-publish`       | **Yes**          | Publish base-repo `@innate/*` (incl. the CLI) → write `.npmrc` → rewrite → `pnpm install`            |
| **Consumer-only mode**     | `--refresh` / `--no-publish` | **No**           | Read the registry only: package names from the consumer's own `package.json`, versions from the registry → write `.npmrc` → rewrite → `pnpm install` |

Consumer-only mode **depends on no local path** — `@innate/*` come from the private
registry; a consumer only knows "registry URL + version range + lockfile", and works
on any machine.

- `--refresh`: rewrite the range of **every** `@innate/*` in the consumer to the latest
  version on the registry (`^<latest>`) — the official entry point for "automatically
  track the latest published version" (`pnpm update --latest @innate/*` is the native
  pnpm equivalent).
- `--no-publish`: only rewrite `workspace:` entries; entries that are already plain
  ranges are left alone (idempotent).
- `workspace:*` is rewritten to `^<published version>` (range-form `workspace:^0.1.0`
  keeps its range); entries that are already plain ranges are untouched, so re-running
  is idempotent. `--refresh` instead rewrites **all** `@innate/*` ranges to the latest
  registry version.

After installation the **packaged CLI comes from the private registry**:
`@innate/innate-fe-cli` (bin name is still `innate-fe-cli`) is written to the
consumer's `devDependencies`; the command lives at
`node_modules/.bin/innate-fe-cli`. Consumer scripts must not reference local source
paths of the base repo (such as `<base-repo>/innate-fe-cli/src/index.ts`) — where the
base repo is checked out, or whether it exists at all, is irrelevant to consumers.
Running the CLI requires [bun](https://bun.sh) (the bundle's shebang is
`#!/usr/bin/env bun`).

Recommended thin wrapper in the consumer's `package.json` (prefers the
registry-installed bin; local checkout only as a development fallback):

```js
// scripts/cli.mjs — resolution order: INNATE_FE_CLI → node_modules/.bin/innate-fe-cli (private registry) → feRoot fallback
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "..")
// pnpm puts a platform-specific shim under .bin: on Windows it is .cmd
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
  // Development fallback: platform binary / bun source of a local base-repo checkout
  let feRoot = process.env.INNATE_FE_ROOT
  try {
    feRoot ??= JSON.parse(
      readFileSync(join(ROOT, ".innate-fe-cli.json"), "utf8")
    ).feRoot
  } catch {}
  if (!feRoot) {
    console.error(
      "innate-fe-cli not found: run innate-fe-cli install (from the private registry), or set INNATE_FE_ROOT"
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

## Remote private registry

```bash
innate-fe-cli registry publish --url https://npm.pkg.github.com --token <tok> --publish-as @variableway
innate-fe-cli registry init <dir> --url https://npm.pkg.github.com
```

- With `--url` pointing at a remote registry, no local Verdaccio is started; the token
  comes from `--token` or `NPM_TOKEN` / `NODE_AUTH_TOKEN` / `FE_REGISTRY_TOKEN`.
- Under GitHub Packages' `scope=owner` restriction, use `--publish-as @owner` to
  publish into your own scope.

## Migrating an old instance

```bash
innate-fe-cli registry migrate --from <old .verdaccio directory>
```

Only missing versions / accounts / tokens are copied into the global directory;
anything already present is never overwritten.

## Troubleshooting

| Symptom                                 | Fix                                                                                          |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `registry status` reports offline       | `registry start`; logs at `~/.innate-fe-cli/verdaccio/verdaccio.log`                         |
| `start` times out waiting               | slow first-time npx download; check `npx --yes verdaccio --version` works, or set `FE_VERDACCIO_BOOTSTRAP=pnpm` |
| Port already in use                     | `registry status` to see the owner; another Verdaccio gets taken over, for non-Verdaccio processes pick `--port` |
| Publish returns 401                     | token in `auth.json` expired; delete it to force a re-login, or check `htpasswd`             |
| `EPUBLISHCONFLICT` / already present    | the version already exists; add `--bump patch`                                               |
| Consumer `npm ERR! 404`                 | make sure `.npmrc`'s `@innate:registry` points at the private registry and the package / version is published |
| `private: true` cannot be published     | the CLI drops it temporarily at publish time; manual `npm publish` must handle it itself      |

## Manual operations (for troubleshooting)

```bash
curl http://127.0.0.1:4873/@innate%2Finnate-fe-cli

# publish manually with the publisher npmrc generated by the CLI
npm publish --registry http://127.0.0.1:4873 --userconfig ~/.innate-fe-cli/verdaccio/npmrc
```
