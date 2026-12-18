---
name: bump-pnpm
description: Audit or update pnpm compatibility in pnpm-settings-migrator. Upgrade all dependencies first, verify migration support, merge the PR, and release a patch or minor version locally according to the upstream pnpm change.
---

# Bump pnpm

For a full bump, release the migrator only after GitHub confirms the bump PR
has merged. For local-only requests, finish after verification and reporting.
For audit-only requests, report differences and recommendations without
modifying files. Fetch fresh upstream evidence on every run.

## Establish the repository and baseline

Locate the Git root from the current working directory. Read applicable
`AGENTS.md` files and their references. Confirm that `package.json#name` is
`pnpm-settings-migrator`; otherwise, ask the user to identify the repository
before applying this specialized workflow. Follow applicable local execution
instructions; keep documented project commands portable.

Inspect Git status and existing diffs, preserving uncommitted work. Read the
current working tree and compare it with HEAD when useful. Do not count existing
implementation as work added in this run or assume it has been verified.

Extract the following versions separately, recording their paths and evidence:

| Version meaning           | Primary evidence                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Development toolchain pin | `package.json#packageManager`, `engines`, and CI                                                           |
| Implemented compatibility | `src/constants/pnpm-v*.ts`, `pnpm-capabilities.ts`, version resolution, schema, and value shape validation |
| Verified compatibility    | Tests, `scripts/verify-pnpm-compatibility.ts`, CI, and audit records with explicit results                 |

Check `README.md`, `docs/versions/`, and `docs/research/` for differences between
documentation and implementation. Use the minor notes to locate earlier field
boundaries and the dated audits for their original evidence and verification.
A capability's `minimumVersion` marks its introduction, not the
upper limit of overall support. A version in a test matrix does not prove that
the test passed. Without clear evidence, report partial implementation or
unverified support instead of inventing a single latest supported version.
Establish a baseline for each supported major.

## Fetch upstream versions and changes

Use online tools or registry requests, recording the query time and timezone:

- Read `dist-tags`, `versions`, and `time` from the
  [npm registry](https://registry.npmjs.org/pnpm). Record at least `latest` and
  available `latest-*` and `next-*` tags for each supported major.
- Find the highest published SemVer without a prerelease suffix, both overall
  and within each supported major. Sort by semantic version, not strings or
  publication time.
- Check release status, publication dates, and notes in the
  [official pnpm releases](https://github.com/pnpm/pnpm/releases). Paginate API
  results when necessary to cover the full interval.

Distinguish the default installation tag `latest`, the highest stable version,
`next` channels, and prereleases. Label versions on `next-*` even when their
SemVer has no prerelease suffix. If GitHub marks such a release as a prerelease,
list it separately instead of automatically targeting it for stable support.
By default, update migration capabilities for the highest confirmed stable
release and inspect new releases within existing supported majors. The
development toolchain follows `latest` by default. Report prereleases as relevant,
but target them only when requested.

For scheduled checks, resume this task's unfinished bump from its last
confirmed step, including a pending release for an already merged PR.
For a new bump, compare the remote base's pin and per-major audit records
with the confirmed stable releases. If both are current, finish the check
without changing files, opening a PR or releasing.

For a full bump, first look for an existing branch or PR for the target.
Otherwise create `feat/pnpm-<version>` from the remote PR base (normally
`origin/main`) once the target is confirmed. Use the target's `<major>.<minor>`
for a minor-line update and the exact version for a patch-only or prerelease
update. For example, a bump through `12.27.0` uses `feat/pnpm-12.27`. Keep
unrelated work out of the bump branch and commit.

Read release notes for every release between each major's baseline and target,
and compare configuration source at **exact tags**. Check added, removed,
renamed, and deprecated fields, plus types, enums, nested shapes, defaults,
precedence, scope, and configuration reading behavior. Patch releases can change
schemas. Audit existing implementation that lacks verification as well.
Use official pnpm source, releases, documentation, and npm metadata as evidence.
When documentation differs from the target tag, resolve the discrepancy using
that version's source and observed behavior, and record it.

Useful source entry points, to relocate within the target tag if paths change:

- Rust configuration under `pnpm/crates/config/src/`: `workspace_yaml.rs`,
  `workspace_yaml/package_configs.rs`, `known_settings.rs`, `config_types.rs`,
  and `refused_keys.rs`.
- TypeScript configuration under `pnpm11/config/reader/src/`: types, unknown
  settings checks, and conversion logic.

Classify each change as already covered, implementation needed, unrelated to
settings migration, or unconfirmed. Keep source links. If networking fails or
release information conflicts, continue independent local checks and report
what remains unconfirmed. Do not claim cached versions are freshly verified or
upgrade blindly from them.

## Upgrade all dependencies before updating pnpm

Before changing `packageManager` or migration code, use the currently pinned
pnpm to upgrade all runtime, development, optional and peer dependencies to
their latest stable releases, including major upgrades. Check explicit version
overrides in `pnpm-workspace.yaml` separately and update them as well.

```sh
pnpm update --latest --peer
pnpm outdated
```

Review the manifest, overrides and lockfile. Resolve remaining outdated
packages, breaking changes and Node or CI incompatibilities before proceeding.
If an upgrade remains blocked, report the package and reason. Include the
dependency changes in the bump PR. Resolve `@pnpm/types` independently of the
pnpm version.

Then check Node and CI requirements for pnpm. If `latest` exceeds the pin,
update `packageManager` and run `pnpm install` with the new version. Inspect
the lockfile diff and verify `pnpm --version` matches the declared version.
Never downgrade the pin or change how the migrator handles user project pins
as a side effect of a toolchain update.

## Implement the corresponding changes

Choose files based on the actual impact. Search for relocated files before
editing.

| Change                                                          | Repository entry points                                                                        |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Top-level fields, refused fields, version capabilities          | `src/constants/pnpm-v*.ts`, `pnpm-capabilities.ts`, `settings-fields.ts`, `settings-schema.ts` |
| Target resolution, exact versions, capability boundaries        | `src/features/compatibility/target.ts`, `version.ts`                                           |
| Value types, nested shapes, version differences                 | `src/features/settings/schema.ts`, `versioned-values.ts` when present                          |
| Deprecated settings, build/runtime conversion                   | `src/features/compatibility/`                                                                  |
| `.npmrc`, subproject configuration, source cleanup, persistence | `src/features/sources/`, `src/features/migration/`                                             |
| Public types and API                                            | `src/types/`, relevant `index.ts` files, explicit exports in `src/index.ts`                    |
| CLI targets, help, warnings                                     | `src/cli/`, `src/constants/cli.ts`, option types and defaults                                  |
| Regressions and real pnpm verification                          | `tests/`, `scripts/verify-pnpm-compatibility.ts`, `.github/workflows/ci.yml`                   |

Preserve these migration constraints:

- Gate capabilities at their exact first supported release. Do not enable a
  minor or patch addition for an entire major. Validate nested value shapes as
  well as field allowlists.
- Keep inferred targets, explicit `targetVersion`, and major conflict handling
  consistent. Do not assume capabilities for ranges, missing versions,
  prereleases, or unknown new majors.
- For a new major, explicitly review and extend target types, CLI, resolution,
  schemas, and tests. An existing resolver mapping higher majors to an older
  schema does not establish support for the new major.
- Preserve source values that cannot migrate or are invalid for the target,
  with diagnostics following the existing contract. Do not silently discard
  nested fields to pass validation or delete partially migrated objects.
- Preserve existing protections for credentials, machine-level configuration,
  and dynamic values. Change classification only with upstream evidence.
- Follow target-version precedence when old and new keys coexist. Preserve
  `discard`, `merge`, and `overwrite` semantics. Do not materialize upstream
  default changes as explicit user configuration.

Add capability rules only when fields or behavior change. If upstream introduces
no relevant differences, update necessary verification records and documentation.
Do not add empty capability entries for every patch or manufacture code changes.

## Verify

Add regression tests for every behavior change using the isolated workspace
helpers in `tests/helpers.ts`. Cover source configuration, generated YAML, and
cleanup as relevant, including existing workspaces, invalid nested values, the
first supporting release, and an actual preceding release. Cover all three
strategies for merge changes. Version resolution changes should also cover
imprecise versions, prereleases, precedence, and conflicts between explicit
targets and project declarations.

Use the repository's declared pnpm and applicable local execution instructions.
Replace the version placeholder below with the exact releases to verify:

```sh
pnpm run release:check
pnpm run build
pnpm run test:compatibility -- <exact-versions-to-verify>
```

Inspect the compatibility script's supported majors and conditional branches
before extending the matrix. It may only distinguish v11/v12 and activate
specific capability checks for exact versions. Adding a version argument alone
does not verify its new capabilities. Add corresponding fixtures and assertions,
retaining older-version regressions. For new capabilities, run migration,
`config list --json`, and applicable install/frozen install checks against real
pnpm releases. Check unknown-field warnings and actual consumption of the
configuration. Run real installation checks only in temporary workspaces.

Record executed versions, commands, results, and incomplete checks. Distinguish
failures introduced by this work from existing issues and network or environment
limitations. Do not describe inclusion in a matrix as a successful verification.

## Save findings

Save the audit to `docs/research/pnpm-settings-bump-YYYY-MM-DD.md`. Runs on the
same day may update the same report, recording the new query time. Include
baselines, channels, targets, individual differences, sources, implementation
files, and verification results. Preserve the dated context of historical audits.
Maintain field differences in `docs/versions/v10/`, `v11/`, and `v12/`, using
one `<major>.<minor>.md` file per minor, for example `v12/12.18.md`:

- Compare with the preceding minor on the same major line; the `.0` minor
  records the transition from the previous major. State the exact tags reviewed
  and identify incomplete baseline coverage rather than inventing a full delta.
- Record added, renamed, deprecated, removed, or newly consumed workspace
  fields, nested value shapes, defaults, precedence, and project/global scope
  changes, together with the migrator's behavior and source/audit links.
- Put patch changes in the same minor file, marking exact first-supported or
  first-rejected releases. Do not create one file per patch or describe a patch
  capability as available throughout its minor.
- When a reviewed minor has no relevant field differences, state that result
  and its evidence. An absent note or missing baseline is not proof of no changes.
- Update `docs/versions/README.md` navigation and historical verification coverage,
  keeping verification claims tied to executed checks and their dated audits.

Keep README focused on usage, options, general migration rules, and links to the
version notes. Do not append per-release field lists or version update narratives
there. Update affected examples and verification matrices without presenting
historical `latest` values as current facts.

## Open, review, and merge the PR

Apply these steps to a full bump with changes to commit.

Use English for commit messages, PR titles, the entire PR description
(including `Changes` and `Validation`), PR comments, and review replies.
Apply this rule when creating or editing a PR, regardless of the chat
language. Keep commands, identifiers, and verbatim diagnostics unchanged.
Report progress and results to the user in their preferred language.

1. After local verification, inspect recent pnpm bump commits and merged PRs.
   Follow their Conventional Commit style. The usual commit subject and PR title
   are both `feat: support pnpm <version> settings`, using the same version label
   as the branch. Commit the bump changes, push the branch, and open the PR. Use
   `Changes` and `Validation` sections to summarize migration behavior, exact
   targets, and check results. Link the audit and version notes.
2. Post `@coderabbitai review` as a PR comment. Monitor CodeRabbit's result,
   review threads, and GitHub checks in the current task. Wait for a completed
   review of the current head, including an explicit result if there are no
   findings. A skipped review or a summary alone leaves the review pending.
   Diagnose delays or skipped reviews and request a new review when needed. See
   [CodeRabbit review commands](https://docs.coderabbit.ai/guides/commands).
3. Verify findings against the diff and upstream evidence. Fix actionable
   issues, rerun affected checks, commit and push the fixes, and address the
   corresponding threads with the fix or the evidence for leaving the code as
   is. Wait for CodeRabbit and CI on the new head. Repeat until all actionable
   findings are resolved and the checks pass.
4. Confirm the PR meets the base branch's merge requirements. Merge with a
   head-SHA guard for the verified commit. Use squash merge when available, as
   in recent bumps. Confirm GitHub reports the PR as merged. If review or merge
   is blocked after available recovery steps, report the PR link and the blocker.

## Release the next patch or minor version locally

Only release a full bump after verifying the remote PR is merged into
`main`. Record the merge commit and classify the release using the upstream
versions covered by the bump:

- Choose **patch** when all compatibility targets stay on their audited
  major and minor lines. A pnpm update from `12.30.0` to `12.30.1`
  releases the migrator from `0.28.0` to `0.28.1`.
- Choose **minor** when any compatibility target crosses a minor or major
  boundary. A pnpm update from `12.30.1` to `12.31.0` releases the migrator
  from `0.28.1` to `0.29.0`. A new pnpm major also uses a migrator minor.

For a toolchain-only update, compare the old and new development pins.
Record the release type with the pending release and derive the next
migrator version from `package.json#version` at the confirmed merge commit.

1. Fetch the remote base and tags. Check whether a published version already
   includes the merge. If so, report it and stop. If the release commit, tag
   or workflow run already exists, verify it belongs to this merge and resume
   only the remaining steps. Never increment twice or overwrite a tag.
2. Use a clean local `main` tracking `origin/main`. Fast-forward only and
   verify HEAD matches the remote and contains the merge commit. Inspect any
   intervening commits. If the checkout has local changes, unpushed commits
   or local-only tags, use a fresh local clone of the same remote to preserve
   the user's work. The installed `bumpp` pushes all local tags.
3. Run `pnpm install --frozen-lockfile` and `pnpm run release` in an interactive
   terminal. Let `release:check` pass. In `bumpp`, use the arrow keys to select
   the planned **patch** or **minor** explicitly. Check the preview for the
   expected version, release commit, `v<version>` tag and push before
   confirming. The current `run-s` script does not forward release flags
   to `bumpp`.
4. Verify the release commit and tag on GitHub. Follow the tag-triggered
   [Release workflow](../../../.github/workflows/release.yml) to completion
   and verify the exact published version on npm. Leave publication to CI.
   If a step fails, report the last confirmed state and the blocker.

## Report the outcome

Report in the user's language:

1. Query time; npm `latest`, the highest stable release and its channel; the
   toolchain pin before and after the update.
2. Implemented and verified support before and after, per major, with uncertain
   coverage explicitly identified.
3. Added, changed, removed, or preserved migration behavior, with a short
   input/output example when useful.
4. Links to changed files and the audit report, successful checks, and failed
   or unverified checks with reasons.
5. Dependency upgrades and, for a merged PR, the PR link, migrator version
   change, tag, Release workflow link and npm publication status.

If there are no functional differences, state that no new migration rules are
needed and identify the versions and evidence examined. Skip PR creation and
release when a new bump produces no changes.
