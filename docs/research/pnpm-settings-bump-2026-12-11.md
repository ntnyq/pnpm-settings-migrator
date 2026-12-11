# pnpm settings audit, 2026-12-11

## Release channels

Queried the [npm registry packument](https://registry.npmjs.org/pnpm) at
**2026-12-11 09:12:31 China Standard Time (UTC+08:00)**. Sorted versions
by numeric SemVer components and confirmed that all three releases are
regular releases in the
[GitHub Releases API](https://api.github.com/repos/pnpm/pnpm/releases?per_page=30).

| Major            | Highest stable | `latest-*` | `next-*` | npm publication (UTC)   | GitHub publication (UTC) |
| ---------------- | -------------- | ---------- | -------- | ----------------------- | ------------------------ |
| v10 (historical) | 10.34.10       | 10.34.10   | 10.34.10 | 2026-12-10 19:30:43.408 | 2026-12-10 19:28:33      |
| v11              | 11.29.1        | 11.29.1    | 11.29.1  | 2026-12-10 19:51:31.893 | 2026-12-10 19:47:08      |
| v12              | 12.29.0        | 12.29.0    | 12.29.0  | 2026-12-10 00:47:55.497 | 2026-12-10 00:48:31      |

npm `latest` is **12.29.0**, also the highest stable version. The registry
listed no new pnpm prerelease or newer major during this interval. The
`pnpr@0.1.0-alpha.23` GitHub entry is for the registry server.

The development pin moves from **12.28.0 to 12.29.0** from base commit
`e506ed8`. The [published manifest](https://registry.npmjs.org/pnpm/12.29.0)
still declares Node `>=18`. The migrator requires Node
`^22.19.0 || >=24.11.0` and the native compatibility job runs on 24.18.0.
The lockfile diff is limited to pnpm's bootstrap package and its platform
executables. [Package manifest](../../package.json),
[lockfile](../../pnpm-lock.yaml), [CI](../../.github/workflows/ci.yml)

## Compatibility baseline

| Major | Baseline                                                                                                                     | Review in this update                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| v10   | Historical target coverage ended at `d08d104`. Exact and wildcard override migration had partial native coverage on 10.34.9. | 10.34.10 source and native user-agent check. Current CLI still rejects the target. |
| v11   | The 11.29.0 reader boundaries were implemented and the native harness passed on 11.29.0.                                     | Review 11.29.1 and rerun the harness on both patches.                              |
| v12   | 12.28.0 introduced `versioning.publishedPrivatePackages` and passed the native harness.                                      | Add the 12.29.0 archive format and check both releases.                            |

[Prior verification](pnpm-settings-bump-2026-12-09.md),
[historical v10 coverage](pnpm-settings-bump-2026-11-24.md)

## Exact-release differences

Reviewed the release notes for
[12.29.0](https://github.com/pnpm/pnpm/releases/tag/v12.29.0),
[11.29.1](https://github.com/pnpm/pnpm/releases/tag/v11.29.1), and
[10.34.10](https://github.com/pnpm/pnpm/releases/tag/v10.34.10).
Each is the only new published release on its major line since the baseline.

### 12.28.0 → 12.29.0

Compared the [exact tags](https://github.com/pnpm/pnpm/compare/v12.28.0...v12.29.0).
The Rust workspace structs, scope restrictions, known settings and refused
keys stayed the same. The materialization changes and consumers account for
the following differences.

- **Implementation needed.** The asset parser adds `tar.zst` in both
  `ghReleaseTools.<owner/repo>.format` and
  `ghReleaseTools.<owner/repo>.overrides[].format`. It also recognizes the
  suffix during asset selection. The same decoder is shared by aqua tools.
  Native builds support it. The WebAssembly distribution lacks the decoder.
  [Asset parser](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/tool-registry-resolver/src/asset.rs)
- **Already covered.** Environment variables and dotted CLI overrides now
  reach the two pruning booleans, `minimumReleaseAgeExcludePrune` and
  `trustPolicyExcludePrune`. The workspace reader's accepted shapes,
  spelling, scope and defaults are unchanged.
  [Environment overlay](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/config/src/env_overlay.rs),
  [CLI precedence](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/config/src/tests/cli_setting_values.rs)
- **Already covered.** Built crate tools consume the existing release-age
  policy and look for explicit `crate:` exclusions. Crate development
  dependencies use `allowBuilds` entries scoped to `crate:<name>` or
  `<name>@crate:<version>`. The existing exclusion list and approval map
  carry those spellings through migration. Bare npm allow rules keep their
  npm meaning. Project-local hardlinking for packages explicitly denied by
  `allowBuilds` also uses the existing settings.
  [Cargo release-age policy](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/cli/src/cargo_deps/release_age.rs),
  [build policies](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/docs/settings/build.md),
  [import method](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/docs/settings/node-modules.md)
- **Outside settings migration.** `dependenciesMeta.<name>.optional` and
  support for `rustup@tool:*` concern project manifests. The new direct
  dependency selector belongs to `install --filter`. The v13 integrity,
  revision and metadata layout changes concern generated lockfiles.
  Other native changes cover interrupted installs, tarball integrity,
  catalog reuse, equivalent local override paths, lockfile freshness,
  repository link handling, version selection performance, metadata cache
  access checks, tool commands, pipeline output caching and
  `publishConfig.directory`. None add a workspace field.
  [Project manifest reader](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/package-manifest/src/project.rs),
  [filter configuration](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/cli/src/cli_args/dispatch/configuration.rs),
  [lockfile format](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/docs/settings/store.md)

### 11.29.0 → 11.29.1

The [exact-tag comparison](https://github.com/pnpm/pnpm/compare/v11.29.0...v11.29.1)
shows no changes to the v11 config reader or writer source or workspace
manifest reader. A test referencing the separate v12 source tree was
removed from the tagged v11 tree. Dependency updates, tarball entry handling,
terminal metadata sanitization, symlink and junction handling under install,
and dependency build ordering leave the existing project settings schema
and migration rules applicable.

### 10.34.9 → 10.34.10

The [v10.34.10 tag target](https://github.com/pnpm/pnpm/commit/3c7c66db)
is a main-tree Rust commit and lacks the v10 configuration reader. The
`release/10` branch's [10.34.10 release commit](https://github.com/pnpm/pnpm/commit/a90dca10f9e10c22d80d747fbddf4bd4d31552fa)
declares pnpm 10.34.10 in its package manifest and contains the published
changesets. Compared it directly with
[v10.34.9](https://github.com/pnpm/pnpm/compare/v10.34.9...a90dca10f9e10c22d80d747fbddf4bd4d31552fa)
and checked the behavior in published executables.

- **Historical configuration change.** A workspace `userAgent` containing
  an environment placeholder is ignored starting in 10.34.10. The same
  rule applies when reading the legacy root pnpm settings. v10 is outside
  the current target range. Existing v11 and v12 migration boundaries
  already retain these values in their sources where the reader ignores them.
  [v10 reader patch](https://github.com/pnpm/pnpm/commit/d5933c6147c51157b068d4df56af17e49fdbd300),
  [current value rules](../../src/features/settings/versioned-values.ts)
- **Outside settings migration.** The remaining v10 changes cover lockfile
  parsing and integrity, download behavior, platform paths, dependency
  patches, and terminal output. No new project migration rule follows from
  those changes.

## Implementation

The [release tool validator](../../src/features/settings/gh-release-tools.ts)
applies the [12.29.0 boundary](../../src/constants/pnpm-capabilities.ts) to
repository declarations and platform overrides. The
[public workspace type](../../src/types/pnpm-v12.ts) exposes the explicit
format. An older or unconfirmed target keeps the full map in the source
with a diagnostic. An incompatible existing map fails before writes.
[Migration regressions](../../tests/migration/compatibility/pnpm-12.29.test.ts),
[native fixture](../../scripts/verify-pnpm-12.29.ts)

## Verification

Local checks ran on macOS arm64 with pnpm 12.29.0. pnpm scripts used
Node 26.14.0. Standalone built CLI probes used Node 26.13.1.
The declared [matrix](../../.github/workflows/ci.yml) now contains
58 versions (19 v11 and 39 v12).

- `pnpm install --frozen-lockfile`, `pnpm run release:check`, direct
  `pnpm run typecheck`, and `pnpm run build` passed. Vitest ran
  **2,761 tests in 60 files**. The build emitted the existing tsdown
  warning for declaration generation with TypeScript 7.0.
- An isolated standalone v10 comparison ran `config list --json` using
  both published versions and a fixed environment marker. 10.34.9 expanded
  it, and 10.34.10 reported its default user agent. The built migrator CLI
  rejected `--target-version 10.34.10` without creating workspace YAML.
- A standalone 12.29.0 probe migrated `allowBuilds` and the crate release-age
  policy. An install with `--lockfile-only` rejected the crate under the
  configured age, then resolved it when its exact `crate:` exemption was
  present. Crate compilation was outside this check.
- A local tarball probe left top-level `dependenciesMeta` in the manifest
  after migration. 12.28.0 installed the platform-incompatible dependency
  with a warning. 12.29.0 skipped it on normal and frozen installs.
- `pnpm run test:compatibility -- 11.29.0 11.29.1 12.28.0 12.29.0`
  passed with temporary `XDG_CONFIG_HOME` and `PNPM_CONFIG_HOME`. The
  12.29 fixture verified migration and cleanup, native
  `config list --json` without unknown-setting warnings, both pruning
  overrides, the expected format error on 12.28.0, and installation and
  frozen relinking of the pinned mise Zstandard asset on 12.29.0. The
  first run matched the older pnpm error with the wrong assertion text.
  The corrected full run and a standalone rerun of the final 12.29 fixture
  passed. The other 54 matrix entries retain their historical local coverage.
