import assert from 'node:assert/strict'
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_31_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

/**
 * Check which skill settings pnpm consumes from an installed config package.
 * @param cwd - Temporary workspace
 * @param run - Exact-release command runner in that workspace
 * @returns A promise resolved after verifying both directory list forms
 */
async function verifyPackageSkills(
  cwd: string,
  run: (args: string[]) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const directory = join(cwd, 'node_modules/.pnpm-config/policy')
  await mkdir(directory, { recursive: true })
  await writeFile(
    join(directory, 'package.json'),
    JSON.stringify({
      name: 'policy',
      version: '1.0.0',
      pnpm: { config: 'policy.yaml' },
    }),
  )
  await writeFile(
    join(cwd, 'pnpm-workspace.yaml'),
    stringify({
      configDependencies: { policy: '1.0.0' },
      include: { policy: ['skills'] },
    }),
  )
  for (const dirs of [['.claude/skills'], []]) {
    await writeFile(
      join(directory, 'policy.yaml'),
      stringify({ skills: { dirs, gitignore: false } }),
    )
    const { stdout } = await run(['config', 'list', '--json'])
    assert.deepEqual(JSON.parse(stdout).skills, {
      gitignore: false,
      ...(dirs.length === 0 ? { dirs } : {}),
    })
  }
}

/**
 * Exercise scoped policies and removal of unused settings with native pnpm.
 * @param version - Exact release, including the 12.30.1 control
 * @param runPnpm - Exact-release runner for temporary workspaces
 * @returns A promise resolved after parsing and installation checks
 */
export async function verifyPnpm12_31(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[],
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_31_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.30.1') {
    return
  }
  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.31-'))
  const root = join(cwd, 'pnpm-workspace.yaml')
  const manifest = join(cwd, 'package.json')
  const policy = join(cwd, 'policy.yaml')
  const run = (args: string[]) => runPnpm(version, cwd, args)
  const list = ['config', 'list', '--json']
  const settings = {
    allowBuilds: { stale: false },
    permissions: { rules: { on: { build: false } }, unused: 'prune' },
    overrides: { rules: { yes: '1.0.0' }, unused: 'ignore' },
  }
  const patches = {
    rules: {
      yes: 'patches/unused.patch',
      no: { path: 'patches/keep.patch', unused: 'ignore' },
      on: { path: 'patches/prune-me.patch', unused: 'prune' },
    },
    unused: 'prune',
  }
  try {
    await writeFile(policy, '{}\n')
    await writeFile(
      root,
      stringify({
        include: { './policy.yaml': ['permissions', 'overrides'] },
        minimumReleaseAge: 0,
      }),
    )
    await writeFile(
      manifest,
      JSON.stringify({
        name: 'pruning-policy-fixture',
        private: true,
        packageManager: `pnpm@${version}`,
        dependencies: { 'is-number': '7.0.0' },
        pnpm: { ...settings, patchedDependencies: patches },
      }),
    )
    if (!supported) {
      await writeFile(root, stringify({ patchedDependencies: patches }))
      await assert.rejects(run(list), /INVALID_SETTING/u)
      await writeFile(root, stringify({ permissions: settings.permissions }))
      await assert.rejects(run(list), /INVALID_SETTING/u)
      await writeFile(
        root,
        stringify({ include: { './policy.yaml': ['overrides'] } }),
      )
      await writeFile(policy, stringify({ overrides: settings.overrides }))
      await assert.rejects(run(list), /SETTING_NOT_DELEGATED/u)
      return
    }

    const result = await migratePnpmSettings({ cwd, targetVersion: version })
    assert.deepEqual(result.warnings, [])
    assert.equal(JSON.parse(await readFile(manifest, 'utf8')).pnpm, undefined)
    assert.deepEqual(parse(await readFile(policy, 'utf8')), settings)
    assert.deepEqual(
      parse(await readFile(root, 'utf8')).patchedDependencies,
      patches,
    )
    await mkdir(join(cwd, 'patches'))
    for (const path of [
      patches.rules.yes,
      patches.rules.no.path,
      patches.rules.on.path,
    ]) {
      await writeFile(join(cwd, path), '')
    }
    const config = await run(list)
    assert.doesNotMatch(config.stderr, /unknown|unrecognized/iu)
    assert.equal(JSON.parse(config.stdout).permissions.unused, 'prune')
    await run(['install', '--ignore-scripts', '--no-frozen-lockfile'])
    assert.deepEqual(parse(await readFile(root, 'utf8')).patchedDependencies, {
      ...patches,
      rules: { no: patches.rules.no },
    })
    const installedPolicy = parse(await readFile(policy, 'utf8'))
    assert.equal(installedPolicy.allowBuilds?.stale, undefined)
    assert.equal(installedPolicy.permissions.rules.on, undefined)
    await assert.rejects(access(join(cwd, patches.rules.yes)), {
      code: 'ENOENT',
    })
    await assert.rejects(access(join(cwd, patches.rules.on.path)), {
      code: 'ENOENT',
    })
    await access(join(cwd, patches.rules.no.path))
    const lockfile = join(cwd, 'pnpm-lock.yaml')
    const lock = await readFile(lockfile, 'utf8')
    await run(['install', '--ignore-scripts', '--frozen-lockfile'])
    assert.equal(await readFile(lockfile, 'utf8'), lock)
    await verifyPackageSkills(cwd, run)
    console.log(
      `pnpm ${version} scoped delegation and unused rule pruning verified`,
    )
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
