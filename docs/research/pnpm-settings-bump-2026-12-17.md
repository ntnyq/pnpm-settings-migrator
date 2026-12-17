# pnpm settings audit, 2026-12-17

## Release channels

Queried the [npm registry](https://registry.npmjs.org/pnpm) and
[GitHub Releases](https://github.com/pnpm/pnpm/releases) at
**2026-12-17 09:01:00 China Standard Time (UTC+08:00)**. Compared numeric
SemVer components after excluding prereleases.

| Major | Previous audit | Highest stable | `latest-*` | `next-*` |
| ----- | -------------- | -------------- | ---------- | -------- |
| v11   | 11.29.1        | 11.29.1        | 11.29.1    | 11.29.1  |
| v12   | 12.29.0        | 12.30.0        | 12.29.0    | 12.30.0  |

npm published [12.30.0](https://registry.npmjs.org/pnpm/12.30.0) at
23:42:41.946 UTC on December 16. GitHub published the
[regular release](https://github.com/pnpm/pnpm/releases/tag/v12.30.0)
at 23:43:32 UTC. This was the only new stable release on the supported
lines since the [previous audit](pnpm-settings-bump-2026-12-11.md).
The development pin stays at npm `latest`, **12.29.0**, as on `83b2646`.
The package still declares Node >=18. The migrator targets Node
`^22.19.0 || >=24.11.0`. The `next-13` release `13.0.0-alpha.0` is a
prerelease. The historical v10 line remained at 10.34.10.

## Changes reviewed

Compared the [12.29.0 and 12.30.0 tags](https://github.com/pnpm/pnpm/compare/v12.29.0...v12.30.0)
including the [old workspace reader](https://github.com/pnpm/pnpm/blob/v12.29.0/pnpm/crates/config/src/workspace_yaml/settings.rs)
and [new workspace reader](https://github.com/pnpm/pnpm/blob/v12.30.0/pnpm/crates/config/src/workspace_yaml/settings.rs).
The [12.30 notes](../versions/v12/12.30.md) link the individual upstream
readers and describe defaults, scope and policy precedence. No workspace
root keys were added, removed or renamed in this comparison.

| Area               | Result                                                                                                                                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patch declarations | [Value validation](../../src/features/settings/patches.ts), [public types](../../src/types/pnpm-v12.ts) and [map merging](../../src/utils/package-maps.ts) handle detailed paths, grouped rules, per-rule metadata, strict ranges and duplicate exact selectors.        |
| Include ownership  | [Selectors](../../src/features/sources/includes/selectors.ts), [ownership](../../src/features/sources/includes/ownership.ts) and [path checks](../../src/features/sources/includes/patches.ts) allow shared package patches while keeping installed packages read-only. |
| Project skills     | [Permission settings](../../src/features/settings/permissions.ts) retain ignored non-empty directory lists and support the new gitignore switch for confirmed targets.                                                                                                  |
| Package versions   | [Exclusion validation](../../src/features/settings/exclusion-patterns.ts) covers release age, trust, boot config and cache exclusions. Permission and build rules check exact unions while retaining dependency paths.                                                  |
| Override ranking   | Existing order preservation applies. The resolver chooses the first equally specific match and warns about ties. Range ranking and advisory coverage do not change the stored override syntax.                                                                          |
| Other behavior     | `dependenciesMeta.<name>.tool` belongs to the project manifest. Environment variable precedence, global skill preferences, binary bootstrapping and download retries remain outside workspace migration.                                                                |

## Dependencies and validation

With pnpm 12.29.0, `pnpm update --latest --peer` upgraded detect-indent
7.0.2 → 8.0.0, oxfmt 0.82.0 → 0.83.0, oxlint 1.97.0 → 1.98.0 and
tsx 4.23.15 → 4.23.16. detect-indent 8 supports Node >=22. The esbuild
override remains 0.28.2 and @pnpm/types remains 1102.1.5. Added semver
7.8.6 and its 7.8.0 types for the npm range grammar. `pnpm outdated`
reported no remaining upgrades.

- `pnpm install --frozen-lockfile`, `pnpm run release:check` and
  `pnpm run build` passed. The [regressions](../../tests/migration/compatibility/pnpm-12.30.test.ts)
  and [patch cases](../../tests/migration/compatibility/pnpm-12.30-patches.test.ts)
  exercise source retention, cleanup, project and package paths, and all three merge strategies.
- `pnpm run test:compatibility -- 12.29.0 12.30.0 11.29.1 12.17.0 12.18.0`
  passed with temporary `PNPM_CONFIG_HOME` and `XDG_CONFIG_HOME` directories.
  An earlier v11 run picked up an unrelated v12 global setting.
  This local run covered five versions of the [matrix](../../scripts/verify-pnpm-versions.ts).
  After review, the 12.29.0 and 12.30.0 patch, permission selector and config
  package fixtures passed again in isolation. The full local rerun reached
  GitHub's unauthenticated API limit in the 12.27 ripgrep fixture.
- The [12.30 fixture](../../scripts/verify-pnpm-12.30.ts) compares parsing,
  install-time errors and frozen installs. In 12.30.0 `config list --json`
  renders the section's `unused` string as an absolute path. The install
  warning identifies only the rule using `warn`, confirming that the
  per-rule `ignore` and section policy take effect. The
  [config package fixture](../../scripts/verify-pnpm-include-packages.ts)
  verifies patched content after a fresh install and a clean frozen reinstall.
  The [permission fixture](../../scripts/verify-pnpm-permissions.ts) checks
  linked files and the absence of a generated `.gitignore` when disabled.
