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
import { parse, parseAllDocuments, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_26_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

type PnpmRunner = (
  version: string,
  cwd: string,
  command: string[] | { args: string[]; env: NodeJS.ProcessEnv },
) => Promise<{ stdout: string; stderr: string }>

type Run = (args: string[]) => Promise<{ stdout: string; stderr: string }>

/**
 * Verify migration, native config reporting, and separate lockfile and fetch
 * coverage for optional dependencies. Enforce a versioned release-age
 * exemption by setting a cutoff earlier than either dependency's publication.
 *
 * @param cwd - Disposable workspace root
 * @param version - Exact pnpm release under test
 * @param run - Native runner bound to the workspace
 * @returns A promise resolved after switching fetch with a frozen lockfile
 */
async function verifyPlatformPolicy(cwd: string, version: string, run: Run) {
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const lockfile = join(cwd, 'pnpm-lock.yaml')
  const dependencyVersion = '0.28.2'
  const linuxPackage = '@esbuild/linux-x64'
  const macPackage = '@esbuild/darwin-arm64'
  const exclusion = `@esbuild/*@${dependencyVersion}`
  const settings = {
    supportedArchitectures: {
      resolve: ['linux-x64', 'darwin-arm64'],
      fetch: ['linux-amd64-gnu'],
      required: ['aarch64-apple-darwin'],
    },
    minimumReleaseAge: 10_000_000,
    minimumReleaseAgeStrict: true,
    minimumReleaseAgeExclude: [exclusion],
    trustPolicyExclude: [exclusion],
    sideEffectsCache: { exclude: [exclusion] },
  }
  await writeFile(
    manifest,
    JSON.stringify({
      name: 'architecture-policy-fixture',
      private: true,
      packageManager: `pnpm@${version}`,
      optionalDependencies: {
        [linuxPackage]: dependencyVersion,
        [macPackage]: dependencyVersion,
      },
      pnpm: settings,
    }),
  )
  assert.deepEqual((await migratePnpmSettings({ cwd })).warnings, [])
  const yaml = await readFile(workspace, 'utf8')
  assert.deepEqual(parse(yaml), settings)
  assert.equal(JSON.parse(await readFile(manifest, 'utf8')).pnpm, undefined)
  const listed = await run(['config', 'list', '--json'])
  assert.doesNotMatch(listed.stderr, /unrecognized|unknown.*setting/iu)
  const config = JSON.parse(listed.stdout)
  assert.deepEqual(config.supportedArchitectures, {
    resolve: ['linux-x64', 'darwin-arm64'],
    fetch: ['linux-x64'],
    required: ['darwin-arm64'],
  })
  assert.deepEqual(config.sideEffectsCache.exclude, [exclusion])

  await run(['install', '--no-frozen-lockfile', '--ignore-scripts'])
  const lock = await readFile(lockfile, 'utf8')
  const dependencyLock = parseAllDocuments(lock).at(-1)?.toJSON()
  assert.deepEqual(dependencyLock.settings.resolvePlatforms, [
    'darwin-arm64',
    'linux-x64',
  ])
  assert.ok(dependencyLock.packages[`${linuxPackage}@${dependencyVersion}`])
  assert.ok(dependencyLock.packages[`${macPackage}@${dependencyVersion}`])
  const linux = join(cwd, 'node_modules', linuxPackage, 'package.json')
  const mac = join(cwd, 'node_modules', macPackage, 'package.json')
  await access(linux)
  await assert.rejects(access(mac), { code: 'ENOENT' })
  await writeFile(
    workspace,
    stringify({
      ...settings,
      supportedArchitectures: {
        ...settings.supportedArchitectures,
        fetch: ['darwin-arm64'],
      },
    }),
  )
  await run(['install', '--frozen-lockfile', '--ignore-scripts'])
  await assert.rejects(access(linux), { code: 'ENOENT' })
  await access(mac)
  assert.equal(await readFile(lockfile, 'utf8'), lock)
}

/**
 * Verify a dependency build responds to a cache-key input on frozen install.
 *
 * @param cwd - Disposable workspace root
 * @param version - Exact pnpm release under test
 * @param runPnpm - Exact-release runner allowing fixture environment overrides
 * @returns A promise resolved after checking the rebuilt dependency output
 */
async function verifyCacheKey(
  cwd: string,
  version: string,
  runPnpm: PnpmRunner,
) {
  const source = join(cwd, 'source')
  const fixture = 'fixture-cache-key'
  const specifier = `file:${fixture}-1.0.0.tgz`
  const cacheKey = { env: ['MIGRATOR_BUILD_TARGET'], excludeNodeVersion: true }
  const manifest = join(cwd, 'package.json')
  await mkdir(source)
  await writeFile(
    join(source, 'package.json'),
    JSON.stringify({
      name: fixture,
      version: '1.0.0',
      scripts: { install: 'node build.cjs' },
    }),
  )
  await writeFile(
    join(source, 'build.cjs'),
    "require('node:fs').writeFileSync('built.txt', process.env.MIGRATOR_BUILD_TARGET)\n",
  )
  await runPnpm(version, source, ['pack', '--pack-destination', cwd])
  await writeFile(
    manifest,
    JSON.stringify({
      name: 'cache-key-fixture',
      private: true,
      packageManager: `pnpm@${version}`,
      dependencies: { [fixture]: specifier },
      pnpm: {
        permissions: { [`${fixture}@${specifier}`]: { build: true } },
        sideEffectsCache: { key: cacheKey },
      },
    }),
  )
  assert.deepEqual((await migratePnpmSettings({ cwd })).warnings, [])
  assert.equal(JSON.parse(await readFile(manifest, 'utf8')).pnpm, undefined)
  const listed = await runPnpm(version, cwd, ['config', 'list', '--json'])
  assert.doesNotMatch(listed.stderr, /unrecognized|unknown.*setting/iu)
  assert.deepEqual(JSON.parse(listed.stdout).sideEffectsCache.key, cacheKey)
  const built = join(cwd, 'node_modules', fixture, 'built.txt')
  const lockfile = join(cwd, 'pnpm-lock.yaml')
  const install = ['install', '--store-dir', join(cwd, 'store')]
  await runPnpm(version, cwd, {
    args: [...install, '--no-frozen-lockfile'],
    env: { MIGRATOR_BUILD_TARGET: 'first' },
  })
  const lock = await readFile(lockfile, 'utf8')
  assert.equal(await readFile(built, 'utf8'), 'first')
  await runPnpm(version, cwd, {
    args: [...install, '--frozen-lockfile'],
    env: { MIGRATOR_BUILD_TARGET: 'second' },
  })
  assert.equal(await readFile(built, 'utf8'), 'second')
  assert.equal(await readFile(lockfile, 'utf8'), lock)
}

/**
 * Probe pnpm's alias reservation and the preceding release's schema.
 *
 * @param cwd - Disposable workspace root
 * @param target - Release and whether it consumes the 12.26 settings
 * @param target.version - Exact pnpm release under test
 * @param target.supported - Whether pnpm consumes the 12.26 settings
 * @param run - Native runner bound to the workspace
 * @returns A promise resolved after the applicable native boundary checks
 */
async function verifySettingBoundaries(
  cwd: string,
  { version, supported }: { version: string; supported: boolean },
  run: Run,
) {
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const url = 'https://example.org/'
  const root = {
    name: 'settings-boundary-fixture',
    private: true,
    packageManager: `pnpm@${version}`,
    dependencies: { 'is-number': '7.0.0' },
  }
  const settings = {
    supportedArchitectures: { resolve: ['current'], fetch: ['current'] },
    sideEffectsCache: { key: { env: ['BUILD_TARGET'] } },
  }
  await writeFile(manifest, JSON.stringify({ ...root, pnpm: settings }))
  await writeFile(join(cwd, '.npmrc'), 'save-exact=true\n')
  const result = await migratePnpmSettings({ cwd })
  const retained = JSON.parse(await readFile(manifest, 'utf8')).pnpm
  assert.deepEqual(retained, supported ? undefined : settings)
  const yaml = parse(await readFile(workspace, 'utf8'))
  assert.deepEqual(yaml, { saveExact: true, ...(supported ? settings : {}) })
  assert.equal(result.warnings.length > 0, !supported)

  await writeFile(workspace, stringify(settings))
  const listed = await run(['config', 'list', '--json'])
  const config = JSON.parse(listed.stdout)
  assert.deepEqual(
    config.supportedArchitectures,
    supported ? settings.supportedArchitectures : {},
  )
  assert.deepEqual(
    config.sideEffectsCache.key,
    supported ? settings.sideEffectsCache.key : undefined,
  )

  const install = ['install', '--lockfile-only', '--no-frozen-lockfile']
  for (const alias of ['aqua', 'Aqua']) {
    await writeFile(
      workspace,
      stringify({ registries: { [url]: { prefix: alias } } }),
    )
    const { registries } = JSON.parse(
      (await run(['config', 'list', '--json'])).stdout,
    )
    assert.equal(registries[url].prefix, alias)
    if (supported && alias === 'aqua') {
      await assert.rejects(run(install), /RESERVED_NAMED_REGISTRY_NAME/u)
    } else {
      await run(install)
    }
  }

  const exclusion = '@esbuild/*@0.28.2'
  await writeFile(
    workspace,
    stringify({ minimumReleaseAgeExclude: [exclusion] }),
  )
  if (supported) {
    await run(install)
  } else {
    await assert.rejects(run(install), /INVALID_MINIMUM_RELEASE_AGE_EXCLUDE/u)
  }
}

/**
 * Check the native pnpm 12.26 boundary and consumption of migrated settings.
 *
 * @param version - Exact release, with 12.25.1 as the control
 * @param runPnpm - Exact-release runner for temporary workspaces
 * @returns A promise resolved when all applicable fixtures pass
 */
export async function verifyPnpm12_26(version: string, runPnpm: PnpmRunner) {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_26_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.25.1') {
    return
  }
  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.26-'))
  const boundary = join(cwd, 'boundary')
  const platforms = join(cwd, 'platforms')
  const cache = join(cwd, 'cache')
  try {
    await mkdir(boundary)
    await verifySettingBoundaries(boundary, { version, supported }, args =>
      runPnpm(version, boundary, args),
    )
    if (supported) {
      await mkdir(platforms)
      await verifyPlatformPolicy(platforms, version, args =>
        runPnpm(version, platforms, args),
      )
      await mkdir(cache)
      await verifyCacheKey(cache, version, runPnpm)
    }
    console.log(
      `pnpm ${version} 12.26 settings boundaries and consumption verified`,
    )
  } finally {
    await rm(cwd, { force: true, recursive: true })
  }
}
