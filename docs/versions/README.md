# pnpm version field differences

These notes collect the version-specific field documentation formerly in the
root README, supplemented by the repository's existing dated audits. They are
not a fresh upstream audit or a complete history of all pnpm releases.

Each `v<major>/<major>.<minor>.md` file compares that minor with the preceding
minor on the same major line. The `.0` minor records the transition from the
previous major. Patch changes stay in their minor file with exact first-supported
or first-rejected versions; they must not be applied to the entire minor.
Where a full comparison is unavailable, the file identifies the missing baseline.
An absent file means history has not been recorded, not that no fields changed.

The notes distinguish new names from existing fields newly consumed by workspace
YAML, nested value changes, removals, deprecations, defaults, and project scope.
They describe the migrator's implemented behavior; dated audit suggestions and
verification results apply to the checkout recorded in each audit. A source link
or test definition alone is not evidence of a newly executed verification.

Unsupported or invalid incoming settings remain intact in their sources with
diagnostics. Incompatible existing workspace settings fail validation before
writes. Exact stable targets enable known capabilities on their major line;
unconfirmed targets keep the conservative base schema. Defaults are not inserted.

## v11

- [11.0](v11/11.0.md)
- [11.21](v11/11.21.md)
- [11.22](v11/11.22.md)
- [11.23](v11/11.23.md)
- [11.24](v11/11.24.md)
- [11.25](v11/11.25.md)
- [11.26](v11/11.26.md)
- [11.27](v11/11.27.md)
- [11.28](v11/11.28.md)
- [11.29](v11/11.29.md)

## v12

- [12.0](v12/12.0.md)
- [12.1](v12/12.1.md)
- [12.2](v12/12.2.md)
- [12.3](v12/12.3.md)
- [12.4](v12/12.4.md)
- [12.5](v12/12.5.md)
- [12.6](v12/12.6.md)
- [12.7](v12/12.7.md)
- [12.8](v12/12.8.md)
- [12.9](v12/12.9.md)
- [12.10](v12/12.10.md)
- [12.11](v12/12.11.md)
- [12.12](v12/12.12.md)
- [12.13](v12/12.13.md)
- [12.14](v12/12.14.md)
- [12.15](v12/12.15.md)
- [12.16](v12/12.16.md)
- [12.17](v12/12.17.md)
- [12.18](v12/12.18.md)
- [12.19](v12/12.19.md)
- [12.20](v12/12.20.md)
- [12.21](v12/12.21.md)
- [12.22](v12/12.22.md)
- [12.23](v12/12.23.md)
- [12.24](v12/12.24.md)
- [12.25](v12/12.25.md)
- [12.26](v12/12.26.md)
- [12.27](v12/12.27.md)
- [12.28](v12/12.28.md)
- [12.29](v12/12.29.md)
- [12.30](v12/12.30.md)
- [12.31](v12/12.31.md)

## Historical compatibility verification

The current migration targets are v11 and v12. The pnpm 10 notes record
previous behavior for [10.26](v10/10.26.md) and [10.34](v10/10.34.md).

The [December 31 audit](../research/pnpm-settings-bump-2026-12-31.md)
covers 11.29.1 → 11.29.2. Native checks passed locally on **11.29.1,
11.29.2 and 12.31.0**.

The [December 26 audit](../research/pnpm-settings-bump-2026-12-26.md) covers
12.30.1 → 12.31.0. Native checks passed locally on **11.29.1, 12.30.0,
12.30.1 and 12.31.0**.

The [December 18 audit](../research/pnpm-settings-bump-2026-12-18.md) covers
12.30.0 → 12.30.1. The workspace settings contract is unchanged. Native
compatibility checks passed locally on **11.29.1, 12.30.0 and 12.30.1**.

The [December 17 audit](../research/pnpm-settings-bump-2026-12-17.md) covers
12.29.0 → 12.30.0. The highest stable version was 12.30.0 on `next-12`.
The development pin remained at npm `latest` 12.29.0. Local native checks
passed on **11.29.1, 12.17.0, 12.18.0, 12.29.0 and 12.30.0**.

The [December 11 audit](../research/pnpm-settings-bump-2026-12-11.md) reviews
11.29.0 → 11.29.1 and 12.28.0 → 12.29.0. npm `latest` and the highest
stable release were 12.29.0, and the development pin moved from 12.28.0 to
12.29.0. The native harness passed locally on **11.29.0, 11.29.1, 12.28.0,
and 12.29.0**. Standalone native checks compared the 10.34.9 and 10.34.10
user-agent behavior. This audit ran four of the 58 compatibility matrix
entries locally.

The [December 9 audit](../research/pnpm-settings-bump-2026-12-09.md) reviews
12.27.0 → 12.28.0. npm `latest` and the highest stable release both point to
12.28.0, and the development pin moves from 12.26.0 to 12.28.0. The applicable
native harness passed locally on **11.29.0, 12.27.0, and 12.28.0**. The other 53
entries in the 56-release matrix retain their historical coverage in that
local audit.

The [December 5 audit](../research/pnpm-settings-bump-2026-12-05.md) reviews
12.26.0 → 12.27.0. npm `latest` and the development pin were 12.26.0, and
the highest stable release was 12.27.0 on `next-12`. The applicable native
harness passed on **11.29.0, 12.26.0, and 12.27.0**. The other 52 entries in
the 55-release matrix retain their historical coverage.

The [December 4 audit](../research/pnpm-settings-bump-2026-12-04.md) reviews
12.25.1 → 12.26.0. npm `latest` and the highest stable release both point to
12.26.0 at that query, and the development pin moves to 12.26.0. The applicable
native harness passed on **11.29.0, 12.25.1, and 12.26.0**. The other 51 entries
in the 54-release matrix retain their historical coverage.

The [November 30 audit](../research/pnpm-settings-bump-2026-11-30.md) reviews
12.23.0 through 12.25.1. At that query, npm `latest` and the development pin
were 12.23.0, and the highest stable release was 12.25.1 on `next-12`.
The applicable native harness passed on **11.29.0, 12.23.0, 12.24.0, 12.25.0,
and 12.25.1**. The other entries in the 53-release matrix retain their
historical results.

The [November 24 audit](../research/pnpm-settings-bump-2026-11-24.md) reviews
11.28.13 → 11.29.0 and 12.22.0 → 12.23.0. npm `latest` and the highest stable
release both pointed to 12.23.0 at that query. The development pin moved from
12.21.0 to 12.23.0. The applicable native harness passed on **11.28.13,
11.29.0, 12.22.0, and 12.23.0**. The standalone **10.34.9** exact and wildcard
override checks also passed. The other entries in the 50-release matrix
retain their previous results.

The [November 21 audit](../research/pnpm-settings-bump-2026-11-21.md) reviews
11.28.12 → 11.28.13 and 12.21.0 → 12.22.0. At that query the development pin
followed npm `latest` at 12.21.0, while the highest stable release was 12.22.0
on `next-12`. The audit records the project-refused settings and native checks
for global package scope, v11 override precedence, and v13 lockfile changes.
The applicable harness passed locally on **11.28.12, 11.28.13, 12.19.0,
12.20.0, 12.21.0 and 12.22.0**. The other entries in the 48-release matrix
retain their prior results. v10 retains its separately recorded partial
verification.

The [November 16 audit](../research/pnpm-settings-bump-2026-11-16.md) reviews
11.28.11 → 11.28.12 and 12.20.0 → 12.21.0. No new migration rules are needed.
The development pin advances from 12.18.0 to npm `latest` 12.21.0. New native
fixtures cover registry placeholder rejection at 11.28.12/12.19.0 and default
lockfile directory consumption at 12.21.0, retaining preceding controls.
The complete applicable harness passed locally on **11.28.11, 11.28.12,
12.18.0, 12.19.0, 12.20.0 and 12.21.0**. The default and CI matrices now
contain 46 releases; the full 46-release matrix was not rerun in this update.
v10 retains its previous partial verification. See the dated audit for the
commands, results and coverage limitations.

On 2026-11-13, the full applicable harness passed locally on **11.28.11,
12.18.0, 12.19.0 and 12.20.0**. The new fixtures verify project-scoped optional
peer bindings with real local packages, v9/v13 output and frozen installs, and
the v13 local-directory specifier boundary between 12.19.0 and 12.20.0.
At that query, npm `latest` and the development pin remained 12.18.0; the highest
confirmed stable release was 12.20.0 on `next-12`. A follow-up `pnpm run test:compatibility` completed the full **44-release**
default matrix (15 v11 and 29 v12) with exit code 0 and every applicable fixture
awaited. The default and CI version lists were checked to match exactly.
See the [November 13 audit](../research/pnpm-settings-bump-2026-11-13.md) for
source evidence, commands and verification limits.

Compatibility checks cover pnpm 11.28.11 and 12.18.0, including 11.28.0,
11.28.1, 11.28.2, 11.28.3, 11.28.4, 11.28.5, 11.28.6, 12.7.0, 12.8.0,
12.8.1, 12.8.2, 12.9.0, 12.9.1, 12.10.0, 12.10.1, 12.11.0, 12.11.1,
12.11.2, 12.12.0, 12.12.1, 12.13.0, 12.14.0, 11.28.7, 11.28.8,
11.28.9, 11.28.10, 12.15.0, 12.16.0, 12.16.1, and 12.17.0.
Earlier regressions remain at 11.25.0,
11.26.0, 11.27.1, 12.2.1, 12.3.4, 12.4.0, 12.4.2, 12.5.0, 12.5.1, and 12.6.0.
On 2026-11-06, npm `latest`, `latest-12`, and `next-12` pointed to the
project's development pin and highest stable release, 12.18.0. The highest
stable v11 release was 11.28.11 on `next-11`; `latest-11` remained 11.28.9.
The 12.18 fixtures check chosen nested skill linking, platform-specific
optional dependencies, YAML null boundaries, and frozen installs.
The 12.17 fixtures check release
commands in a temporary Git repository and override matching in real installs.
The complete 42-release matrix passed locally on 2026-11-06, covering 15 v11
releases and 27 v12 releases with every applicable fixture.
See the [November 6 compatibility audit](../research/pnpm-settings-bump-2026-11-06.md)
for the exact releases executed in this update and historical verification.
Local and config dependency `include` consumption is verified on 12.15.0,
with 12.14.0 as the preceding boundary. On 10.34.9, CLI migration and frozen
installs verify plain and wildcard override cases. The full migration harness
covers v11 and v12. The 12.16 fixtures
verify TLS certificate handling against a temporary HTTPS registry, dist-tag
selection, runtime suppression, required script enforcement, and frozen
installs. They use OpenSSL to create a disposable certificate.
Routing fixtures at 11.28.8, 11.28.9, 12.9.0, 12.10.0, 12.11.0, 12.11.1,
12.11.2, 12.15.0, and 12.16.1 verify prefix/scope conflicts, mixed registry
representations after conversion, and rejection before writes under all three
strategies. They compare native URL normalization across the 12.11.1 boundary.
The removed `pnpm install --resolution-only` CLI flag is outside this settings
migrator's scope; replace it with `pnpm peers check` in scripts before upgrading.
