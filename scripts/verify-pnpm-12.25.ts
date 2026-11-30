import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_25_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

/**
 * Verify the dependency is installed in the project and frozen installs agree.
 *
 * @param cwd - Disposable workspace root
 * @param app - Project directory where the dependency must be installed
 * @param run - Exact-release command runner bound to the workspace
 *
 * @returns A promise resolved after checking both installs
 */
async function verifyHoistedInstall(
  cwd: string,
  app: string,
  run: (args: string[]) => Promise<unknown>,
): Promise<void> {
  const lockPath = join(cwd, 'pnpm-lock.yaml')
  await run(['install', '--no-frozen-lockfile', '--ignore-scripts'])
  assert.equal(
    JSON.parse(
      await readFile(join(app, 'node_modules/is-number/package.json'), 'utf8'),
    ).version,
    '7.0.0',
  )
  await assert.rejects(
    readFile(join(cwd, 'node_modules/is-number/package.json')),
    { code: 'ENOENT' },
  )
  const lock = await readFile(lockPath, 'utf8')
  await run(['install', '--frozen-lockfile', '--ignore-scripts'])
  assert.equal(await readFile(lockPath, 'utf8'), lock)
}

/**
 * Verify the legacy hoisting alias and repeated CA values after source cleanup.
 *
 * @param cwd - Disposable workspace root
 * @param root - Package manifest without legacy settings
 * @param run - Exact-release command runner bound to the workspace
 *
 * @returns A promise resolved once both configurations are read by pnpm
 */
async function verifyLegacyHoistingAndCa(
  cwd: string,
  root: { name: string; private: boolean; packageManager: string },
  run: (args: string[]) => Promise<{ stdout: string }>,
): Promise<void> {
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({
      ...root,
      pnpm: { nodeLinker: { type: 'hoisted', hoistingLimits: 'workspaces' } },
    }),
  )
  const npmrc = join(cwd, '.npmrc')
  const ca = 'ca[]=first\nca[]=second\n'
  await writeFile(npmrc, `${ca}save-exact=true\n`)
  assert.deepEqual(
    (await migratePnpmSettings({ cwd, strategy: 'overwrite' })).warnings,
    [],
  )
  assert.equal(await readFile(npmrc, 'utf8'), ca)
  const updated = JSON.parse((await run(['config', 'list', '--json'])).stdout)
  assert.equal(updated.hoistingLimits, 'projects')
  assert.deepEqual(updated.ca, ['first', 'second'])
}

/**
 * Verify projects hoisting, the legacy alias, and certificate-array retention.
 *
 * @param version - Exact v12 release, with 12.24 as the control
 * @param runPnpm - Exact-release runner for disposable workspaces
 *
 * @returns A promise resolved after migration, config, layout, and frozen checks
 */
export async function verifyPnpm12_25(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[],
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_25_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.24.0') {
    return
  }
  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.25-'))
  const app = join(cwd, 'packages/app')
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const npmrc = join(cwd, '.npmrc')
  const run = (args: string[]) => runPnpm(version, cwd, args)
  const list = ['config', 'list', '--json']
  const projectLinker = { type: 'hoisted', hoistingLimits: 'projects' }
  const root = {
    name: 'hoisting-limits-fixture',
    private: true,
    packageManager: `pnpm@${version}`,
  }
  try {
    await mkdir(app, { recursive: true })
    await writeFile(
      join(app, 'package.json'),
      JSON.stringify({
        name: 'app',
        dependencies: { 'is-number': '7.0.0' },
      }),
    )
    await writeFile(workspace, 'packages: [packages/*]\n')
    await writeFile(
      manifest,
      JSON.stringify({ ...root, pnpm: { nodeLinker: projectLinker } }),
    )
    await writeFile(npmrc, 'hoisting-limits=projects\n')
    const result = await migratePnpmSettings({ cwd })
    const retained = JSON.parse(await readFile(manifest, 'utf8')).pnpm
    const selected = parse(await readFile(workspace, 'utf8'))
    if (supported) {
      assert.deepEqual(result.warnings, [])
      assert.equal(retained, undefined)
      assert.deepEqual(selected.nodeLinker, projectLinker)
      assert.equal(selected.hoistingLimits, 'projects')
    } else {
      assert.match(result.warnings.join(), /incompatible/u)
      assert.deepEqual(retained, { nodeLinker: projectLinker })
      assert.equal(selected.nodeLinker, undefined)
      assert.equal(await readFile(npmrc, 'utf8'), 'hoisting-limits=projects\n')
      await writeFile(
        workspace,
        stringify({ ...selected, nodeLinker: projectLinker }),
      )
      await assert.rejects(run(list), /projects/u)
      await writeFile(workspace, stringify(selected))
      await writeFile(
        manifest,
        JSON.stringify({
          ...root,
          pnpm: {
            nodeLinker: { ...projectLinker, hoistingLimits: 'workspaces' },
          },
        }),
      )
      await writeFile(npmrc, 'hoisting-limits=workspaces\n')
      assert.deepEqual((await migratePnpmSettings({ cwd })).warnings, [])
    }
    await assert.rejects(readFile(npmrc), { code: 'ENOENT' })
    const listed = await run(list)
    assert.doesNotMatch(listed.stderr, /unrecognized|unknown.*setting/iu)
    const limit = supported ? 'projects' : 'workspaces'
    const config = JSON.parse(listed.stdout)
    assert.equal(config.nodeLinker.hoistingLimits, limit)
    assert.equal(config.hoistingLimits, limit)
    await verifyHoistedInstall(cwd, app, run)
    if (supported) {
      await verifyLegacyHoistingAndCa(cwd, root, run)
    }
  } finally {
    await rm(cwd, { force: true, recursive: true })
  }
}
