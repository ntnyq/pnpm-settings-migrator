# pnpm settings audit, 2026-12-05

## Release channels

Queried the [npm registry packument](https://registry.npmjs.org/pnpm) and
[GitHub Releases API](https://api.github.com/repos/pnpm/pnpm/releases?per_page=50)
at **2026-12-05 09:12:01 China Standard Time (UTC+08:00)**. Registry version
keys were sorted by numeric SemVer components and GitHub release status was
checked independently.

| Major            | Highest stable | `latest-*` | `next-*` | npm publication (UTC)   | GitHub publication (UTC) |
| ---------------- | -------------- | ---------- | -------- | ----------------------- | ------------------------ |
| v10 (historical) | 10.34.9        | 10.34.9    | 10.34.9  | 2026-10-25 17:54:00.645 | 2026-10-25 17:54:24      |
| v11              | 11.29.0        | 11.29.0    | 11.29.0  | 2026-11-22 13:58:03.882 | 2026-11-22 13:58:26      |
| v12              | 12.27.0        | 12.26.0    | 12.27.0  | 2026-12-04 13:22:18.802 | 2026-12-04 14:07:33      |

npm `latest` remains **12.26.0**. The highest stable release is **12.27.0**
on `next-12`. GitHub lists it as a regular release, and the npm version list
contains no intervening pnpm prerelease or higher major.

The [development pin](../../package.json) stays at **pnpm@12.26.0**. The
manifest's Node range is `^22.19.0 || >=24.11.0`, and the
[compatibility job](../../.github/workflows/ci.yml) uses Node 24.18.0. The
registry manifests for pnpm 12.26.0 and 12.27.0 specify Node `>=18`.
The existing 12.26.0 bootstrap lockfile entries already match the development
pin.

## Compatibility baseline

The worktree at `185f544` already contained the December 4 support changes,
including the 12.26.0 development pin, validators, native fixtures, and audit.
Those changes were carried forward as the working-tree baseline.
[December 4 audit](pnpm-settings-bump-2026-12-04.md).

| Major | Implemented and verified before                                                                                                                    | Implementation in this update                                             |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| v11   | 11.29.0 is the highest audited release and passed the December 4 harness.                                                                          | 11.29.0 remains the target. The registry has no newer v11 release.        |
| v12   | 12.26.0 supports platform policies, build cache keys, scoped exclusions and the `aqua` alias reservation. Its native harness passed on December 4. | 12.27.0 adds `ghReleaseTools` and the lowercase `gh-release` reservation. |
| v10   | Historical. Removed as a migration target at `d08d104`.                                                                                            | The historical audit applies to its original checkout.                    |

## Exact-tag differences

Reviewed all [12.27.0 release notes](https://github.com/pnpm/pnpm/releases/tag/v12.27.0)
and compared the [v12.26.0 and v12.27.0 tags](https://github.com/pnpm/pnpm/compare/v12.26.0...v12.27.0).
The comparison included workspace parsing, scopes, settings application and
reset, environment settings, release tool and registry resolution, and lockfile
settings. The v11 reader, per-package configuration schema, and include
ownership code had no migration changes in this interval.

- **Implementation needed.** `ghReleaseTools` admits an optional map with
  repository declarations, ordered platform overrides, file templates, and
  replacement maps. The nested YAML schema denies unknown fields. The native
  resolver recognizes `tgz` and `txz` in addition to the formats listed in the
  documentation. The reader can display an unmatched repository key or an
  unsupported format in `config list`. The dependency protocol parser and
  asset resolver constrain the values that can be consumed. In a native probe,
  the global file's map was ignored and `PNPM_CONFIG_GH_RELEASE_TOOLS`
  replaced the workspace map. [Reader](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/config/src/workspace_yaml/settings.rs),
  [nested schema](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/resolving-resolver-base/src/release_tool.rs),
  [specifier parser](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/tool-protocol/src/registry_tool.rs),
  [asset formats](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/tool-registry-resolver/src/asset.rs).
- **Implementation needed.** Install rejects the registry prefix `gh-release`
  starting in 12.27.0. `config list` still displays it. The preceding release
  accepts that prefix, and 12.27.0 accepts `Gh-release`.
  [Reserved prefixes](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/deps-path/src/registry_qualified.rs).
- **Already covered.** `supportedArchitectures` keeps its 12.26.0 field and
  value shapes. The little-endian POWER correction changes what pnpm resolves
  for `current`. The new protocol also uses the existing resolve and required
  platform lists. Existing direct dependency overrides continue migrating as
  before while pnpm adjusts how it edits installs and lockfiles.
  [Architecture selection](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/config/src/architecture_policy.rs),
  [Release asset selection](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/tool-registry-resolver/src/resolver/github_release.rs),
  [12.26 baseline](../versions/v12/12.26.md).
- **Outside migration.** The `gh-release:` dependency protocol, additional
  aqua archive support, Windows shims, node-gyp dependency fix, alternative
  package manifest formats for Git and global install, publishing changes,
  Rust toolchain timeout, and pnpm's UTF-8 BOM handling in its own
  `config set` writer require no new migrator schema or defaults.
  [Release notes](https://github.com/pnpm/pnpm/releases/tag/v12.27.0),
  [native YAML writer](https://github.com/pnpm/pnpm/blob/v12.27.0/pnpm/crates/workspace-manifest-writer/src/model.rs).

## Implementation

- The [12.27.0 capability](../../src/constants/pnpm-capabilities.ts) enables
  the workspace field on confirmed versions. The
  [declaration validator](../../src/features/settings/gh-release-tools.ts)
  checks repository keys and nested shapes, preserves optional nulls, and
  retains a whole source map when an entry cannot be used.
- [Merge and cleanup](../../src/utils/merge.ts) preserve the ordering of tool
  commands and platform overrides and retain an explicit empty filter when
  the destination still has platforms. Registry validation applies the exact
  alias boundary to both legacy and canonical declarations.
  [Registry validation](../../src/features/settings/versioned-values.ts).
- [Public workspace types](../../src/types/pnpm-v12.ts) expose the release
  tool configuration. The [version notes](../versions/v12/12.27.md) document
  scope and precedence, and the
  [regression tests](../../tests/migration/compatibility/pnpm-12.27.test.ts)
  cover source retention, cleanup, and conflict strategies.

## Verification

Local checks used macOS arm64, Node 26.13.1, and the declared pnpm 12.26.0.
Native installs ran in temporary workspaces with isolated
`XDG_CONFIG_HOME` and `PNPM_CONFIG_HOME`.

- `pnpm run release:check` passed lint, formatting, typechecking, and
  **2,734 tests in 58 files**, including 38 new regressions. A direct
  `pnpm run typecheck` also passed.
- `pnpm run build` produced the CLI, library, and declarations. tsdown
  emitted its existing TypeScript 7.0 declaration generator warning.
- The built CLI migrated a release tool declaration with
  `--target-version 12.27.0` and cleaned its legacy manifest entry.
  Native `config list --json` confirmed the emitted declaration.
- The [native fixture](../../scripts/verify-pnpm-12.27.ts) confirmed that
  12.26.0 warns about `ghReleaseTools` and accepts the old registry alias.
  On 12.27.0, install used the migrated release asset and exposed ripgrep
  15.1.0 as `migrated-ripgrep`. It recorded the repository hash and
  accepted a frozen install with an identical lockfile. A change to the
  declaration then caused the expected frozen config mismatch and left the
  lockfile intact. [Ripgrep release metadata](https://github.com/BurntSushi/ripgrep/releases/tag/15.1.0).

An exploratory invocation passed `--fetch-retries` as an install argument,
which 12.27.0 rejected. The retry used the supported install options and
completed. The macOS fixture exercised the live GitHub tarball and command
shim. The POWER platform change and Windows shim change remain source-reviewed
because this host uses macOS arm64.

`pnpm run test:compatibility -- 11.29.0 12.26.0 12.27.0` passed with every
applicable fixture completed. The
[default matrix](../../scripts/verify-pnpm-versions.ts) and
[CI matrix](../../.github/workflows/ci.yml) match at **55 releases**
(18 v11 and 37 v12). This run verified three entries. The other 52 entries
retain their recorded coverage.
