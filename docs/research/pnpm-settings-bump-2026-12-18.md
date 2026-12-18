# pnpm settings audit, 2026-12-18

## Release channels

Queried the [npm registry](https://registry.npmjs.org/pnpm) and
[GitHub Releases](https://github.com/pnpm/pnpm/releases) at
**2026-12-18 09:03:11 China Standard Time (UTC+08:00)**. Compared numeric
SemVer components after excluding prereleases.

| Major | Previous audit | Highest stable | `latest-*` | `next-*` |
| ----- | -------------- | -------------- | ---------- | -------- |
| v11   | 11.29.1        | 11.29.1        | 11.29.1    | 11.29.1  |
| v12   | 12.30.0        | 12.30.1        | 12.29.0    | 12.30.1  |

npm published [12.30.1](https://registry.npmjs.org/pnpm/12.30.1) at
08:34:04.570 UTC on December 17. GitHub published it as a
[regular release](https://github.com/pnpm/pnpm/releases/tag/v12.30.1)
at 08:34:33 UTC. The development pin on base commit `4ca876f` stays at
npm `latest`, **12.29.0**. The historical v10 line remains at 10.34.10.
The `next-13` tag points to the prerelease 13.0.0-alpha.0.

## Configuration review

Compared the [v12.30.0 and v12.30.1 tags](https://github.com/pnpm/pnpm/compare/v12.30.0...v12.30.1).
The config crate changes only
[the embedded pnpm version](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/config/src/defaults.rs).
The workspace reader, field definitions and defaults are unchanged. The
patch requires no changes to migration rules or capability boundaries.

- [Git dependency resolution](https://github.com/pnpm/pnpm/pull/19179)
  accepts 64-character commits from SHA-256 repositories. The migrator
  leaves dependency resolution to pnpm.
- The experimental store loader updates its bundled resolver to
  enhanced-resolve 5.27.3. This does not affect workspace settings.
  See the [release notes](https://github.com/pnpm/pnpm/releases/tag/v12.30.1).
- The [v13 lockfile writer](https://github.com/pnpm/pnpm/pull/19186) writes
  `tool:` for runtime specifiers and accepts both spellings when reading.
  The change affects serialization. Existing migration of runtime
  declarations and lockfile format selection uses the same settings.

The [12.30 version notes](../versions/v12/12.30.md) retain the 12.30.0 field
boundaries and record the 12.30.1 results.

## Dependency and verification results

- Ran `pnpm update --latest --peer` with pnpm 12.29.0, then
  `pnpm outdated`. Updated `@ntnyq/utils` from 0.27.1 to 0.27.2 and
  TypeScript from 7.0.2 to 7.1.2. The lockfile records the updated resolver
  output and TypeScript platform packages. The esbuild override remains
  `^0.28.2`, and `@pnpm/types` remains at 1102.1.5.
- `pnpm run release:check` passed lint, formatting, type checking and all
  2,837 tests. `pnpm run build` built the library, CLI and declarations.
- Added 12.30.1 to the [native matrix](../../scripts/verify-pnpm-versions.ts)
  and [CI](../../.github/workflows/ci.yml).
- `pnpm run test:compatibility -- 11.29.1 12.30.0 12.30.1` passed on
  macOS ARM64 with temporary pnpm configuration directories. The native
  checks include migration, configuration reading, installation, frozen
  installation, and the 12.30 patch and skill fixtures.
