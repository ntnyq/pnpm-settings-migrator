# pnpm settings audit, 2026-11-30

## Release channels

Queried the [npm registry packument](https://registry.npmjs.org/pnpm) and
[GitHub release metadata](https://api.github.com/repos/pnpm/pnpm/releases)
starting at **2026-11-30 09:59:57 China Standard Time (UTC+08:00)**.
The registry version list was sorted by numeric SemVer components. GitHub
marked all releases in the table as stable.

| Major | Highest stable | `latest-*` | `next-*` | npm publication (UTC)   | GitHub publication (UTC) |
| ----- | -------------- | ---------- | -------- | ----------------------- | ------------------------ |
| v10   | 10.34.9        | 10.34.9    | 10.34.9  | 2026-10-25 17:54:00.645 | 2026-10-25 17:54:24      |
| v11   | 11.29.0        | 11.29.0    | 11.29.0  | 2026-11-22 13:58:03.882 | 2026-11-22 13:58:26      |
| v12   | 12.25.1        | 12.23.0    | 12.25.1  | 2026-11-29 22:38:43.670 | 2026-11-29 22:40:44      |

npm `latest` remains **12.23.0**. The highest stable release overall is
**12.25.1** on `next-12`. No higher major was published. The development pin
stays at **pnpm@12.23.0**. Its npm Node requirement is `>=18`, and the project
declares `^22.19.0 || >=24.11.0`. CI still uses Node 24.18.0 for native
compatibility. The package manifest and lockfile need no changes.
[10.34.9](https://github.com/pnpm/pnpm/releases/tag/v10.34.9),
[11.29.0](https://github.com/pnpm/pnpm/releases/tag/v11.29.0),
[12.23.0](https://github.com/pnpm/pnpm/releases/tag/v12.23.0),
[12.25.1](https://github.com/pnpm/pnpm/releases/tag/v12.25.1).

## Compatibility baseline and target

The audit started from a clean worktree at `1bc0a75`. The compatibility
branch was rebased onto `d08d104`, which removed pnpm 10 as a migration
target. pnpm 10 results below refer to the original audit checkout. The
[November 24 audit](pnpm-settings-bump-2026-11-24.md) records the prior source
review and its native checks. Implementation comes from the major allowlists,
[version capabilities](../../src/constants/pnpm-capabilities.ts), target
resolution, and value validation.

| Major | Before                                                                                        | After                                                                                              |
| ----- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| v10   | Source reviewed through 10.34.9. Standalone verification covers exact and wildcard overrides. | The base branch removes v10 as a migration target. The earlier 10.34.9 results remain historical.  |
| v11   | Source reviewed through 11.29.0, which passed its applicable harness.                         | 11.29.0 remains the implementation and verification target. No intervening publication.            |
| v12   | Explicit capability coverage through 12.23.0 and native checks of 12.22.0 and 12.23.0.        | Adds shape and selector boundaries at 12.24.0 and 12.25.0. The 12.25.1 patch uses the same schema. |

## Release differences

Read all three release notes in the interval and compared Rust configuration,
workspace include and manifest code, and override parsing from the exact tag
archives. The latest registry entries on v10 and v11 match the preceding
audit. The patch releases were included in the comparison.

| Release (npm / GitHub publication, UTC)                                                        | Classification                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [12.24.0](https://github.com/pnpm/pnpm/releases/tag/v12.24.0) (Nov 26 14:43:03.829 / 14:31:19) | Implemented grouped catalogs, overrides, permission rules, associated policy validation and include ownership, and rejection of multiple-parent override selectors. The release also changes native global skill handling, trusted registry authentication, and empty environment directory handling. The migrator already preserves those configuration scopes. |
| [12.25.0](https://github.com/pnpm/pnpm/releases/tag/v12.25.0) (Nov 29 19:49:30.227 / 19:50:14) | Implemented the new `projects` hoisting limit. The legacy alias remains valid. The migrator already preserves certificate arrays, catalog references, and settings used by the revised dependency checks and binary patch support. Dotted configuration edits, Cargo crate commands, runtime removal, and packaging fixes belong to pnpm commands.               |
| [12.25.1](https://github.com/pnpm/pnpm/releases/tag/v12.25.1) (Nov 29 22:38:43.670 / 22:40:44) | Reviewed patch source and release note. The Rust toolchain installer changes its own default toolchain. No migration rule is needed for the patch.                                                                                                                                                                                                               |

The [12.24 notes](../versions/v12/12.24.md) and
[12.25 notes](../versions/v12/12.25.md) list setting boundaries and precedence.
Primary source comparisons are
[v12.23.0 to v12.24.0](https://github.com/pnpm/pnpm/compare/v12.23.0...v12.24.0),
[v12.24.0 to v12.25.0](https://github.com/pnpm/pnpm/compare/v12.24.0...v12.25.0),
and [v12.25.0 to v12.25.1](https://github.com/pnpm/pnpm/compare/v12.25.0...v12.25.1).

## Implementation

- [Override validation](../../src/features/settings/overrides.ts),
  [permission validation](../../src/features/settings/permissions.ts),
  [catalog validation](../../src/features/settings/boot-config.ts),
  [nested linker validation](../../src/features/settings/pnpm-v12-values.ts),
  and [scalar hoisting limit validation](../../src/features/settings/versioned-values.ts)
  gate the new structures and values.
- [Merging and cleanup](../../src/utils/merge.ts) combine flat and grouped
  entries without changing selector order or allowing cleanup of a conflicting
  source value. [Include ownership](../../src/features/sources/includes/selectors.ts)
  and [path rebasing](../../src/features/sources/includes/paths.ts) follow
  the native option slots and relative specifiers. [YAML rendering](../../src/utils/yaml-document.ts)
  uses block mappings when populating an empty file so native catalog pruning
  can update the entries.
- [Workspace value types](../../src/types/pnpm-v12.ts) and
  [library exports](../../src/index.ts) expose the new structures.
  [12.24 regressions](../../tests/migration/compatibility/pnpm-12.24.test.ts)
  and [12.25 regressions](../../tests/migration/compatibility/pnpm-12.25.test.ts)
  cover target boundaries, preservation, and cleanup.

## Verification

Local verification used macOS arm64, Node 26.13.1, and the development pin
pnpm 12.23.0. Install fixtures ran in temporary workspaces.

- `pnpm run release:check` passed lint, formatting, typechecking, and
  **2,695 tests in 57 files** on the original checkout and **2,658 tests in
  56 files** after rebasing. `pnpm run typecheck` also passed directly
  during the audit.
- `pnpm run build` built the library, CLI, and declarations. tsdown emitted
  its existing TypeScript 7.0 declaration generator warning.
- Before the rebase, the standalone **10.34.9** checks ran the built CLI with an explicit target,
  read the native JSON configuration, installed, and repeated with a frozen
  lockfile. The exact override installed 6.0.0. The wildcard override stayed
  in the source and installed 7.0.0. Both frozen installs preserved their
  lockfiles.
- The [12.24 fixture](../../scripts/verify-pnpm-12.24.ts) checks the 12.23
  boundary, include-owned map writes, grouped precedence, installed override
  versions, catalog pruning, unused warning policies, and a frozen install.
  A standalone native override probe accepted multiple parent delimiters on
  12.23.0 and rejected them on 12.24.0.
- The [12.25 fixture](../../scripts/verify-pnpm-12.25.ts) checks that 12.24.0
  rejects `projects`, that 12.25.0 and 12.25.1 use the new limit and retain
  the `workspaces` alias, and that install and frozen install agree on project
  hoisting. It also confirms that pnpm still reads both CA entries after
  migration cleans a separate `.npmrc` setting.

The first harness attempt inherited a host pnpm v12 configuration. pnpm
11.29.0 reported a host-only setting as unknown, which failed a clean-output
assertion. The retry used temporary `XDG_CONFIG_HOME` and `PNPM_CONFIG_HOME`
values. Native fixture development also found that v12 accepts and reports
some interpolated values during `config list` before rejecting them during
install. In 12.24.0 and 12.25.1, the catalog reader requires literal
`catalog.mode` and `catalog.unused` values. The workspace writer rejects an
interpolated `permissions.unused` when pruning catalogs. The validator retains
these values in the source. Native catalog writing also required changing the
format used when migration populates an empty flow mapping.

With the isolated configuration, `pnpm run test:compatibility -- 11.29.0 12.23.0 12.24.0 12.25.0 12.25.1`
passed after all applicable fixtures completed. The
[default matrix](../../scripts/verify-pnpm-versions.ts) and
[CI matrix](../../.github/workflows/ci.yml) match at **53 releases** (18 v11
and 35 v12). This run reverified five entries. The other 48 retain their
historical results. Local verification used macOS. CI runs the unit-test
matrix on Linux, Windows, and macOS and the native compatibility matrix
on Linux.
