# pnpm settings audit, 2026-12-04

## Release channels

Queried the [npm registry packument](https://registry.npmjs.org/pnpm) and
[GitHub Releases API](https://api.github.com/repos/pnpm/pnpm/releases?per_page=50)
at **2026-12-04 09:14:37 China Standard Time (UTC+08:00)**. The registry
version keys were sorted by numeric SemVer components and GitHub release status
was checked separately.

| Major            | Highest stable | `latest-*` | `next-*` | npm publication (UTC)   | GitHub publication (UTC) |
| ---------------- | -------------- | ---------- | -------- | ----------------------- | ------------------------ |
| v10 (historical) | 10.34.9        | 10.34.9    | 10.34.9  | 2026-10-25 17:54:00.645 | 2026-10-25 17:54:24      |
| v11              | 11.29.0        | 11.29.0    | 11.29.0  | 2026-11-22 13:58:03.882 | 2026-11-22 13:58:26      |
| v12              | 12.26.0        | 12.26.0    | 12.26.0  | 2026-12-02 00:39:58.908 | 2026-12-02 00:41:13      |

npm `latest` and the highest stable release both point to **12.26.0**. There
is no active pnpm prerelease channel or published higher major in this snapshot.
GitHub lists a prerelease of pnpr alpha.22 as a separate package. The stable
12.25.1 baseline previously shipped on `next-12`.

The development pin moves from **pnpm@12.23.0** to **pnpm@12.26.0**.
The [registry manifest](https://registry.npmjs.org/pnpm/12.26.0) declares Node
`>=18`, within the project's `^22.19.0 || >=24.11.0` range. Compatibility CI
uses Node 24.18.0. pnpm 12.26.0 refreshed the bootstrap lockfile document. The
project dependency document is identical to HEAD. No dependency versions
changed in the project importer.

## Compatibility baseline

The worktree started clean at `185f544` (v0.24.0). The major allowlists,
[version constants](../../src/constants/pnpm-capabilities.ts), target
resolution, value validators and the [November 30 audit](pnpm-settings-bump-2026-11-30.md)
establish the following baseline.

| Major | Before                                                                                         | Implementation in this update                                                                            |
| ----- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| v11   | 11.29.0 was the most recent audited and natively verified release.                             | 11.29.0 remains current. No release intervened.                                                          |
| v12   | 12.25.1 passed the preceding native harness and has the 12.25.0 schema.                        | 12.26.0 adds nested platform and cache shapes, changes exclusion grammar, and reserves a registry alias. |
| v10   | Removed as a target by `d08d104`. Earlier 10.34.9 checks covered exact and wildcard overrides. | Historical coverage applies to the older checkout.                                                       |

## Release differences

Read the [12.26.0 release notes](https://github.com/pnpm/pnpm/releases/tag/v12.26.0)
and compared [v12.25.1 to v12.26.0](https://github.com/pnpm/pnpm/compare/v12.25.1...v12.26.0),
including the Rust configuration reader, known and refused keys, project
settings, apply/reset logic, version-policy parser, resolver, and dependency
materialization and lockfile consumers. The release changed nested shapes
without adding top-level settings. The [12.25.1 patch notes](https://github.com/pnpm/pnpm/releases/tag/v12.25.1)
and [patch comparison](https://github.com/pnpm/pnpm/compare/v12.25.0...v12.25.1)
confirm the existing baseline. The change to the default rustup toolchain is
outside workspace settings migration. There is no tag interval to compare for
v11 after [v11.29.0](https://github.com/pnpm/pnpm/releases/tag/v11.29.0).

- **Implementation needed.** Architecture policies, build cache keys, scoped
  versioned exclusions, and the reserved `aqua` alias. Older pnpm silently
  omits the architecture and cache additions from native config output.
  Current pnpm can display the reserved alias in config and still reject it
  when resolving dependencies. pnpm 12.25.1 rejected versioned asterisk
  patterns before the new format was introduced. The preceding parser
  accepted a question mark in a versioned name. The 12.26 parser applies the
  literal-scope rule to both wildcards. [Platform policy](https://github.com/pnpm/pnpm/blob/v12.26.0/pnpm/crates/package-is-installable/src/supported_architectures/policy.rs),
  [cache reader](https://github.com/pnpm/pnpm/blob/v12.26.0/pnpm/crates/config/src/workspace_yaml/sections.rs),
  [policy diff](https://github.com/pnpm/pnpm/compare/v12.25.1...v12.26.0#files),
  [registry resolver](https://github.com/pnpm/pnpm/blob/v12.26.0/pnpm/crates/resolving-npm-resolver/src/named_registry.rs).
- **Already covered.** Shell defaults, cache gate precedence for environment
  and hooks, project settings ignored during package-manager bootstrapping,
  and enforcement of release-age policy for Node.js runtimes. Filtered
  installs also use catalog and override settings when computing lockfile
  changes for missing projects. Existing settings keep their names and
  values, and migration leaves defaults implicit. Scoped exclusions affect
  delegated resolution too. Cache keys with no Node.js dimension also have
  corresponding remote cache tags. [Release notes](https://github.com/pnpm/pnpm/releases/tag/v12.26.0),
  [cache overlay](https://github.com/pnpm/pnpm/blob/v12.26.0/pnpm/crates/config/src/settings/cache.rs),
  [architecture and cache documentation](../versions/v12/12.26.md).
- **Outside migration.** Aqua dependency specifiers are manifest or command
  inputs. TLS request and redirect fixes, tarball parsing, `pnpm view`
  sanitization, native addon downloads, dotted config deletion, packaging
  globs, patch editing, and Windows command behavior require no migration
  transformations. [Release notes](https://github.com/pnpm/pnpm/releases/tag/v12.26.0).

## Implementation

- [Platform validation](../../src/features/settings/supported-architectures.ts)
  checks list shape and coverage, using canonical aliases for comparison and
  retaining original YAML values. [Merge logic](../../src/utils/merge.ts)
  applies the selected strategy to conflicting axis and policy mappings as
  whole settings. Host-dependent `current` checks run where
  pnpm installs the workspace.
- [Cache validation](../../src/features/settings/side-effects-cache.ts)
  keeps invalid nested values, per-package maps and machine-only remote
  configuration in their original source. [Exclusions](../../src/features/settings/exclusion-patterns.ts)
  apply the release boundary to cache, bootstrap and project policies.
  [Registry validation](../../src/features/settings/versioned-values.ts)
  reserves the lowercase alias in both registry representations.
- [Public types](../../src/index.ts) include the architecture policy and cache
  key options. [Unit regressions](../../tests/migration/compatibility/pnpm-12.26.test.ts)
  cover exact and imprecise targets, source cleanup, malformed values,
  historical alias spellings, and all merge strategies.

## Verification

Local checks used macOS arm64, Node 26.13.1, and pnpm 12.26.0. The native
harness ran installs in temporary workspaces with isolated
`XDG_CONFIG_HOME` and `PNPM_CONFIG_HOME`.

- `pnpm install --frozen-lockfile` completed with the updated development
  pin. The installation reported the existing tsdown skills approval notice.
- `pnpm run release:check` passed lint, formatting, typechecking, and
  **2,696 tests in 57 files**, including 38 regressions for 12.26. A direct
  `pnpm run typecheck` also passed.
- `pnpm run build` produced the library, CLI, and declarations. tsdown emitted
  its existing TypeScript 7.0 declaration generator deprecation warning.
- The built CLI migrated a platform policy and a cache key with
  `--target-version 12.26.0`. Native `config list --json` confirmed both
  settings and the legacy manifest section was removed.
- The [12.26 native fixture](../../scripts/verify-pnpm-12.26.ts) passed on
  **12.25.1 and 12.26.0**. In 12.26.0, the lockfile covered both optional
  platform packages and changing `fetch` swapped the installed package
  during a frozen install. The dependency build ran again with its new
  cache-key input during a frozen install. Both frozen installs left their
  lockfiles intact. The fixture also checked the exclusion list and the
  case-sensitive alias boundary during install.

The first full-harness attempt reached the new fixture and failed because
it parsed a multi-document lockfile as a single document. A standalone
retry then exposed a fixture build-permission mismatch for the local tarball.
The fixture now selects the dependency lockfile document and grants build
permission to the exact tarball selector. Both fixes apply only to verification.

The final run of
`pnpm run test:compatibility -- 11.29.0 12.25.1 12.26.0` exited successfully
after every applicable fixture completed. This reverified v11 through
11.29.0 and v12 at 12.25.1 and 12.26.0. The
[default matrix](../../scripts/verify-pnpm-versions.ts) and
[CI matrix](../../.github/workflows/ci.yml) match at **54 releases**
(18 v11 and 36 v12). The other 51 entries retain their recorded coverage.
The new fixture covers local cache rebuilds and validates the `required` list
through native configuration. Live aqua downloads, shared remote cache
operation, and delegated resolution were reviewed from upstream source and
remain outside the executed fixtures.
