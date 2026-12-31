# pnpm settings audit, 2026-12-31

Queried the [npm registry](https://registry.npmjs.org/pnpm) and
[official pnpm releases](https://github.com/pnpm/pnpm/releases) at
**2026-12-31 09:08:52 China Standard Time (UTC+08:00)**.

| Major | Audited baseline | Highest stable | `latest-*` | `next-*` |
| ----- | ---------------- | -------------- | ---------- | -------- |
| v11   | 11.29.1          | 11.29.2        | 11.29.1    | 11.29.2  |
| v12   | 12.31.0          | 12.31.0        | 12.31.0    | 12.31.0  |

The only new release on a supported major is
[11.29.2](https://github.com/pnpm/pnpm/releases/tag/v11.29.2). npm published it
at 18:02:29 UTC on December 30, and GitHub published it as a regular release at
18:03:01 UTC. npm `latest` points to the already audited 12.31.0, so the
development pin moves from 12.30.1 on `4c0ee19` to 12.31.0. The historical v10
line also received [10.34.11](https://github.com/pnpm/pnpm/releases/tag/v10.34.11)
on `next-10`. v10 has historical notes and is outside the current migration
targets. The `next-13` tag points to prerelease 13.0.0-alpha.1.

## Configuration review

Compared [v11.29.1 and v11.29.2](https://github.com/pnpm/pnpm/compare/v11.29.1...v11.29.2)
at their exact source tags. The config reader's settings and value shapes
remain unchanged. Its [finalization step](https://github.com/pnpm/pnpm/blob/v11.29.2/pnpm11/config/reader/src/getConfig/finalizeConfig.ts)
now shares [runtime selection](https://github.com/pnpm/pnpm/blob/v11.29.2/pnpm11/pkg-manifest/utils/src/nodeVersionFromEnginesRuntime.ts)
with [workspace discovery](https://github.com/pnpm/pnpm/blob/v11.29.2/pnpm11/workspace/projects-reader/src/index.ts).
An exact Node.js runtime pin is considered in each included dependency group
before moving to the next group. Workspace engine checks can use the root's
declared runtime for projects without a runtime and without a locked version.
The migrator already preserves those package manifest declarations and writes
`engineStrict` using its existing schema. No migration rules change.

The patch also updates Node.js release-key handling and bundled packages.
Registry routing changes the install decision made by `run` and `exec` when
the scoped registry differs from the previous install. Package tarball
inspection changes when a Git dependency needs build approval. ESM loader and
installer memory fixes affect execution. These items do not introduce or
change a workspace field. See the
[11.29 field notes](../versions/v11/11.29.md).

## Dependencies and validation

- Used pnpm 12.30.1 for `pnpm update --latest --peer`. Updated Oxfmt to
  0.85.0, Oxlint to 1.100.0, tsdown to 0.23.13, and tsx to 4.23.18.
  The esbuild override remains `^0.28.2` and `@pnpm/types` remains 1102.1.5.
- Verified `pnpm install` and `pnpm install --frozen-lockfile` with the new
  12.31.0 pin. `pnpm outdated` returned no updates.
- Added 11.29.2 to the native and CI matrices. The runtime fixture migrates
  `engineStrict`, preserves an explicit Node.js runtime dependency, and
  compares the native workspace engine checks on 11.29.1 and 11.29.2.
- `pnpm run release:check` passed lint, formatting, type checking, and all
  2,854 tests. `pnpm run build` built the library, CLI, and declarations.
- `pnpm run test:compatibility -- 11.29.1 11.29.2 12.31.0` passed on macOS
  ARM64 with Node 26.15.1. The runtime fixture checked the prior engine
  rejection, successful project discovery on 11.29.2, and an unchanged lockfile
  on a frozen lockfile-only install.
