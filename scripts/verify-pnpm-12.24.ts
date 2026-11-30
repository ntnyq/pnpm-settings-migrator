import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_24_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

/**
 * Check override resolution, catalog pruning, and unmatched warnings.
 *
 * @param cwd - Disposable workspace
 * @param fragment - Include file with the grouped settings
 * @param run - Exact-release command runner bound to the workspace
 *
 * @returns A promise resolved once the policies have been observed
 */
async function verifyInstalledMapPolicies(
  cwd: string,
  fragment: string,
  run: (args: string[]) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const normal = ['install', '--no-frozen-lockfile', '--ignore-scripts']
  const lockPath = join(cwd, 'pnpm-lock.yaml')
  const installed = await run(normal)
  assert.doesNotMatch(
    installed.stdout + installed.stderr,
    /matched no dependency/iu,
  )
  assert.equal(
    JSON.parse(
      await readFile(join(cwd, 'node_modules/is-number/package.json'), 'utf8'),
    ).version,
    '6.0.0',
  )
  const current = parse(await readFile(fragment, 'utf8'))
  assert.equal(current.catalog.entries['unused-catalog-fixture'], undefined)
  const lock = await readFile(lockPath, 'utf8')
  await run(['install', '--frozen-lockfile', '--ignore-scripts'])
  assert.equal(await readFile(lockPath, 'utf8'), lock)

  current.permissions.unused = 'warn'
  current.overrides.unused = 'warn'
  await writeFile(fragment, stringify(current))
  await rm(join(cwd, 'node_modules'), { force: true, recursive: true })
  await rm(lockPath)
  const warned = await run(normal)
  const output = warned.stdout + warned.stderr
  assert.match(
    output,
    /permissions matched no dependency.*unused-permissions-fixture/iu,
  )
  assert.match(
    output,
    /overrides? matched no dependency.*unused-overrides-fixture/iu,
  )

  const modeVariable = 'PNPM_MIGRATOR_CATALOG_MODE'
  current.catalog.mode = `\${${modeVariable}:-strict}`
  await writeFile(fragment, stringify(current))
  assert.equal(
    JSON.parse((await run(['config', 'list', '--json'])).stdout).catalogMode,
    'strict',
  )
  await assert.rejects(
    run(normal),
    /unknown variant.*expected one of manual, strict, prefer/iu,
  )
}

/**
 * Verify grouped package maps, precedence, warning policies, and installs.
 *
 * @param version - Exact v12 release, with 12.23 as the control
 * @param runPnpm - Exact-release runner for disposable workspaces
 *
 * @returns A promise resolved after migration and native assertions
 */
export async function verifyPnpm12_24(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[],
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_24_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.23.0') {
    return
  }
  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.24-'))
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const fragment = join(cwd, 'package-maps.yaml')
  const unusedPolicyVariable = 'PNPM_MIGRATOR_UNUSED_POLICY'
  const catalog = {
    entries: { 'is-number': '7.0.0', 'unused-catalog-fixture': '1.0.0' },
    mode: 'strict',
    defaultSaveTarget: 'default',
    unused: 'prune',
  }
  const grouped = {
    catalog,
    overrides: {
      rules: { 'is-number': '6.0.0', 'unused-overrides-fixture': '1.0.0' },
      unused: `\${${unusedPolicyVariable}:-ignore}`,
    },
    permissions: {
      rules: {
        'is-number': { build: false },
        'unused-permissions-fixture': { build: false },
      },
      unused: 'ignore',
    },
  }
  const aliases = {
    catalogMode: 'manual',
    catalogPrune: false,
    saveCatalogName: 'other',
    warnUnusedOverrides: true,
  }
  const run = (args: string[]) => runPnpm(version, cwd, args)
  const list = ['config', 'list', '--json']
  try {
    await writeFile(
      manifest,
      JSON.stringify({
        name: 'grouped-maps-fixture',
        private: true,
        packageManager: `pnpm@${version}`,
        dependencies: { 'is-number': supported ? 'catalog:' : '7.0.0' },
        pnpm: { ...grouped, ...aliases, saveExact: true },
      }),
    )
    if (supported) {
      await writeFile(
        workspace,
        stringify({
          include: {
            './package-maps.yaml': [
              'catalog',
              'catalog.mode',
              'catalog.defaultSaveTarget',
              'catalog.unused',
              'overrides',
              'overrides.unused',
              'permissions',
              'permissions.unused',
            ],
          },
        }),
      )
      await writeFile(fragment, '{}\n')
    }
    const result = await migratePnpmSettings({ cwd })
    const retained = JSON.parse(await readFile(manifest, 'utf8')).pnpm
    if (!supported) {
      assert.match(result.warnings.join(), /incompatible/u)
      assert.deepEqual(retained, grouped)
      const config = JSON.parse((await run(list)).stdout)
      assert.equal(config.saveExact, true)
      assert.equal(config.warnUnusedOverrides, true)
      await writeFile(workspace, stringify(grouped))
      await assert.rejects(run(list), /invalid|parse|deserialize|expected/iu)
      return
    }
    assert.deepEqual(result.warnings, [])
    assert.equal(retained, undefined)
    assert.deepEqual(parse(await readFile(fragment, 'utf8')), {
      ...grouped,
      ...aliases,
    })
    const listed = await run(list)
    assert.doesNotMatch(listed.stderr, /unrecognized|unknown.*setting/iu)
    const config = JSON.parse(listed.stdout)
    assert.equal(config.catalogMode, 'strict')
    assert.equal(config.catalogPrune, true)
    assert.equal(config.saveCatalogName, 'default')
    assert.equal(config.warnUnusedOverrides, false)
    assert.equal(config.permissions.unused, 'ignore')

    await verifyInstalledMapPolicies(cwd, fragment, run)
  } finally {
    await rm(cwd, { force: true, recursive: true })
  }
}
