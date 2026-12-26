# pnpm settings audit, 2026-12-26

Queried the [npm registry](https://registry.npmjs.org/pnpm) and
[official pnpm releases](https://github.com/pnpm/pnpm/releases) at
**2026-12-26 09:00:33 China Standard Time (UTC+08:00)**. Compared SemVer
components after excluding prereleases.

| Major | Audited baseline | Highest stable | `latest-*` | `next-*` |
| ----- | ---------------- | -------------- | ---------- | -------- |
| v11   | 11.29.1          | 11.29.1        | 11.29.1    | 11.29.1  |
| v12   | 12.30.1          | 12.31.0        | 12.30.1    | 12.31.0  |

npm published [12.31.0](https://registry.npmjs.org/pnpm/12.31.0) on December 25
at 01:15:20.624 UTC. GitHub lists it as a [regular release](https://github.com/pnpm/pnpm/releases/tag/v12.31.0)
published at 01:17:48 UTC. npm `latest` is 12.30.1. The development pin on
`82c3a31` was 12.29.0 and moves to 12.30.1. The v10 line remains at 10.34.10,
and `next-13` points to the prerelease 13.0.0-alpha.0.

## Configuration review

Read the [release notes](https://github.com/pnpm/pnpm/releases/tag/v12.31.0)
and compared source at [v12.30.1 and v12.31.0](https://github.com/pnpm/pnpm/compare/v12.30.1...v12.31.0).
The [12.31 version notes](../versions/v12/12.31.md) document the settings
and the exact version boundary.

| Difference                          | Migration result                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unused patch and permission pruning | Accept explicit `prune` in grouped patch and permission settings and per-patch details from 12.31. Keep unsupported source objects intact on older versions. |
| Delegation of unused policies       | Recognize the nested policy implicit in local permissions and overrides and in package-supplied patches. Keep the policy and rules in their declared file.   |
| Workspace skill folders             | Restore migration of non-empty project directories. Preserve the config package file and omit its ignored directory list from effective settings.            |
| Boolean-like YAML keys              | Preserve the existing string keys in patch, permission and override maps. The native reader handles keys such as `on` and `yes` in the migrated documents.   |
| GitHub release mirror               | Keep `tools.github.mirror` in the existing global-only `tools` scope. Lockfiles retain canonical asset URLs.                                                 |
| Configuration CLI type checks       | Existing workspace type checks still apply. The new error belongs to `pnpm config set`.                                                                      |

Registry authentication, release-age resolution and tool publication timing
changed inside pnpm. Existing registry credential exclusions and validation of
release-age settings still apply. The release also changes filtered fetch,
permission checking, YAML manifest lookup, lockfile and install behavior,
pack and publish metadata, and lifecycle script execution. These changes
use existing workspace keys or CLI options and add no migration fields.

## Dependencies and validation

- Used the previous pnpm 12.29.0 binary to run `pnpm update --latest --peer`
  and `pnpm outdated`. Updated Oxfmt 0.83.0 → 0.84.0, Oxlint 1.98.0 → 1.99.0,
  and tsdown 0.23.10 → 0.23.12. The esbuild override stays at `^0.28.2`,
  and `@pnpm/types` stays at 1102.1.5.
- Verified `pnpm install` and `pnpm install --frozen-lockfile` with the new
  12.30.1 pin. `pnpm outdated` reported no remaining updates.
- Added local and package include fixtures, version boundary regressions, and
  real installation checks for pruning and skill directories. The CI
  compatibility matrix includes 12.31.0. Recovery tests preserve the previous
  effective settings in the change report and cover unavailable config packages
  when a local policy was written before its root delegation.
- `pnpm run release:check` passed lint, formatting, type checking, and all
  2,854 tests. `pnpm run build` built the library, CLI, and declarations.
- `pnpm run test:compatibility -- 11.29.1 12.30.0 12.30.1 12.31.0` passed
  on macOS ARM64 with Node 26.15.1 and isolated pnpm configuration. The
  12.31 fixtures cover configuration reads, scoped policies, pruning, skill
  directory creation, and frozen installation.
