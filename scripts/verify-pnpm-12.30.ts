import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import {
  PNPM_V12_30_MINIMUM_VERSION,
  PNPM_V12_31_MINIMUM_VERSION,
} from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

/**
 * Exercise patch policies, exact selectors and project skills against real readers.
 *
 * @param version - Exact release, including the 12.29.0 control
 * @param runPnpm - Exact-release runner for temporary workspaces
 * @returns A promise resolved after parsing and installation checks
 */
export async function verifyPnpm12_30(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[],
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_30_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.29.0') {
    return
  }
  const restrictsProjectDirs =
    supported &&
    !supportsMinimumVersion(
      parsePnpmVersion(version),
      PNPM_V12_31_MINIMUM_VERSION,
    )
  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.30-'))
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const lockfile = join(cwd, 'pnpm-lock.yaml')
  const run = (args: string[]) => runPnpm(version, cwd, args)
  const path = 'fixture.patch'
  const settings = {
    permissions: { 'foo@1.0.0(bar@1.0.0)': { build: true } },
    allowBuilds: { 'other@1.2.3(patch_hash=abc)': false },
    skills: { dirs: [], gitignore: false },
    patchedDependencies: {
      rules: {
        'fixture@1.2+build': {
          path,
          fixes: ['GHSA-xxxx-yyyy-zzzz'],
          unused: 'ignore',
        },
        'other@v1.2.3': path,
      },
      unused: 'warn',
    },
  }
  const list = ['config', 'list', '--json']
  const install = ['install', '--ignore-scripts', '--no-frozen-lockfile']
  try {
    await writeFile(join(cwd, path), '')
    await writeFile(
      manifest,
      JSON.stringify({
        name: 'patch-policy',
        private: true,
        packageManager: `pnpm@${version}`,
        pnpm: { allowUnusedPatches: false, ...settings },
      }),
    )
    const result = await migratePnpmSettings({ cwd })
    assert.equal(result.warnings.length > 0, !supported)
    assert.deepEqual(
      JSON.parse(await readFile(manifest, 'utf8')).pnpm,
      supported
        ? undefined
        : {
            skills: settings.skills,
            patchedDependencies: settings.patchedDependencies,
          },
    )
    assert.deepEqual(parse(await readFile(workspace, 'utf8')), {
      allowUnusedPatches: false,
      allowBuilds: settings.allowBuilds,
      permissions: settings.permissions,
      ...(supported ? settings : {}),
    })
    const listed = await run(list)
    assert.doesNotMatch(listed.stderr, /unrecognized|unknown.*setting/iu)
    const config = JSON.parse(listed.stdout)
    if (supported) {
      assert.deepEqual(config.skills, settings.skills)
      assert.deepEqual(
        config.patchedDependencies.rules,
        settings.patchedDependencies.rules,
      )
      const installed = await run(install)
      const output = installed.stdout + installed.stderr
      assert.match(output, /other@v1\.2\.3/u)
      assert.doesNotMatch(output, /fixture@1\.2\+build/u)
      const lock = await readFile(lockfile, 'utf8')
      await run(['install', '--ignore-scripts', '--frozen-lockfile'])
      assert.equal(await readFile(lockfile, 'utf8'), lock)
    } else {
      await writeFile(workspace, stringify(settings))
      await assert.rejects(run(list), /INVALID_SETTING/u)
    }
    await writeFile(
      workspace,
      stringify({ skills: { dirs: ['.agents/skills'] } }),
    )
    const skills = await run(list)
    assert.deepEqual(
      JSON.parse(skills.stdout).skills?.dirs,
      restrictsProjectDirs ? undefined : ['.agents/skills'],
    )
    for (const [value, error] of [
      [
        { patchedDependencies: { 'demo@x.1.0': path } },
        /PATCH_NON_SEMVER_RANGE/u,
      ],
      [
        { patchedDependencies: { 'demo@1.0.0': path, 'demo@v1.0.0': path } },
        /PATCH_DUPLICATE_VERSION/u,
      ],
      [
        { minimumReleaseAgeExclude: ['demo@01.2.3'] },
        /INVALID_MINIMUM_RELEASE_AGE_EXCLUDE/u,
      ],
    ] as const) {
      await writeFile(
        workspace,
        stringify({ allowUnusedPatches: true, ...value }),
      )
      if (supported) {
        await assert.rejects(run(install), error)
      } else {
        await run(install)
      }
    }
    console.log(
      `pnpm ${version} patch policies, exact versions and skills verified`,
    )
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
