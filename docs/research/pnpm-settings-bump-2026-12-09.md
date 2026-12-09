# pnpm settings audit, 2026-12-09

## Release channels

Queried the [npm registry packument](https://registry.npmjs.org/pnpm)
at **2026-12-09 12:34:19 China Standard Time (UTC+08:00)**. Sorted
the published versions by numeric SemVer components and confirmed release
status and publication dates with the
[GitHub Releases API](https://api.github.com/repos/pnpm/pnpm/releases?per_page=60).

| Major            | Highest stable | `latest-*` | `next-*` | npm publication (UTC)   | GitHub publication (UTC) |
| ---------------- | -------------- | ---------- | -------- | ----------------------- | ------------------------ |
| v10 (historical) | 10.34.9        | 10.34.9    | 10.34.9  | 2026-10-25 17:54:00.645 | 2026-10-25 17:54:24      |
| v11              | 11.29.0        | 11.29.0    | 11.29.0  | 2026-11-22 13:58:03.882 | 2026-11-22 13:58:26      |
| v12              | 12.28.0        | 12.28.0    | 12.28.0  | 2026-12-07 21:14:16.544 | 2026-12-07 21:14:40      |

npm `latest`, `latest-12`, and `next-12` all point to **12.28.0**, the highest
stable version. The registry has no newer pnpm major or prerelease in this
interval. GitHub records 12.28.0 as a regular release.

The development pin on `main` at `eed033e` was **pnpm@12.26.0**. The
original working tree already had an uncommitted 12.28.0 pin plus dependency
updates. The bump branch starts from `origin/main` and advances the pin and
its bootstrap lockfile entries to **pnpm@12.28.0**. The
[registry manifest](https://registry.npmjs.org/pnpm/12.28.0) declares Node
`>=18`. The package requires `^22.19.0 || >=24.11.0` and the compatibility
job runs on Node 24.18.0.
[Manifest](../../package.json),
[CI](../../.github/workflows/ci.yml)

## Compatibility baseline

| Major | Recorded baseline                                                                                                | Target and implementation                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| v11   | 11.29.0 was the highest audited release and passed the December 5 harness.                                       | 11.29.0 remains the highest stable release.                                          |
| v12   | 12.27.0 passed the December 5 harness and introduced GitHub release tool declarations and their reserved prefix. | 12.28.0 adds `versioning.publishedPrivatePackages`.                                  |
| v10   | Historical support ended at `d08d104`.                                                                           | 10.34.9 is the latest historical reference, with coverage for its original checkout. |

[December 5 audit](pnpm-settings-bump-2026-12-05.md)

## Exact-tag differences

Reviewed all [12.28.0 release notes](https://github.com/pnpm/pnpm/releases/tag/v12.28.0)
and compared the [v12.27.0 and v12.28.0 tags](https://github.com/pnpm/pnpm/compare/v12.27.0...v12.28.0)
locally. These are consecutive v12 releases. The interval had no v11 releases
or changes under `pnpm11/`. The Rust config reader comparison included
workspace types, project-only fields, refused keys, defaults, validation and
application, and checked consuming code where the release notes describe
behavior changes.

- **Implementation needed.** `versioning.publishedPrivatePackages` is a
  workspace-only string list defaulting to empty. Listed private projects
  follow the configured changelog storage and participate in registry
  checks for their first release. References can match a package name or a
  `./`-prefixed directory. Resolution happens in pnpm's release planner.
  [Schema](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/versioning/src/settings.rs),
  [project references](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/versioning/src/plan/project_refs.rs),
  [workspace scope](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/config/src/workspace_yaml/workspace_scope.rs)
- **Already covered.** The [12.28 version notes](../versions/v12/12.28.md)
  list the 16 new deprecation warnings for settings still consumed in v12.
  Workspace warning severity and application are separate in the reader.
  Existing conversions and allowlists remain applicable. Native audit now
  prefers writing `audit.ignore` when there is no existing ignore list.
  The migrator already emits the canonical audit shape. Platform floors
  under `supportedArchitectures.resolve` gained host coverage semantics
  while retaining the existing value shape.
  [Deprecation warnings](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/cli/src/cli_args/config_warnings.rs),
  [audit implementation](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/cli/src/cli_args/audit.rs),
  [architecture policy](https://github.com/pnpm/pnpm/blob/v12.28.0/pnpm/crates/package-is-installable/src/supported_architectures/policy.rs)
- **Outside settings migration.** Global aqua and GitHub release tools
  expand supported global dependency specifiers. Asset name preference,
  stricter pack/publish/version engine checks, strict-peer lockfile handling,
  override convergence warnings, registry metadata reuse, release-intent
  cleanup, and global virtual store loader corrections affect command behavior
  with existing configuration shapes. The remaining changes concern security,
  install resilience, reporters, shims, and platform packaging.
  [12.28.0 release notes](https://github.com/pnpm/pnpm/releases/tag/v12.28.0)

## Implementation

The [12.28.0 boundary](../../src/constants/pnpm-capabilities.ts) and
[versioning validator](../../src/features/settings/pnpm-v12-mappings.ts) check
the entire object when a new subkey is present. Unsupported targets and invalid
nested values retain the original source. The
[public versioning type](../../src/types/pnpm-v12.ts) now includes the new list.
The [regressions](../../tests/migration/compatibility/pnpm-12.28.test.ts) cover
earlier and unconfirmed targets, invalid values, workspace validation, and
cleanup for all three strategies.

## Verification

Local checks used macOS arm64 and the declared pnpm 12.28.0. The compatibility
matrix contains 56 releases (18 v11 and 38 v12).

- `pnpm install --frozen-lockfile`, `pnpm run release:check`, direct
  `pnpm run typecheck`, and `pnpm run build` passed. The test suite ran
  **2,753 tests across 59 files**. The build emitted tsdown's existing
  TypeScript 7.0 declaration generator warning.
- `pnpm run test:compatibility -- 11.29.0 12.27.0 12.28.0` passed with
  temporary `XDG_CONFIG_HOME` and `PNPM_CONFIG_HOME` directories. The first
  run inherited a personal v12-only global setting and failed the v11
  unknown-setting assertion. The isolated rerun completed all applicable
  fixtures, including normal and frozen installs.
- The [12.28 fixture](../../scripts/verify-pnpm-12.28.ts) checked migration
  and cleanup, native `config list --json`, and an actual `pnpm version -r`
  with a local registry. 12.27.0 ignored the nested field, advanced the
  private version, and wrote a repository changelog. 12.28.0 used the
  migrated directory reference to probe the registry, kept the initial
  version, and staged the release notes for registry storage. The same fixture
  verified that 12.28.0 warns about `dedupePeerDependents` while applying it.
- The platform-floor host matching change was checked in source. The local
  run used macOS arm64. The other 53 matrix entries retain historical coverage
  in this local audit.
