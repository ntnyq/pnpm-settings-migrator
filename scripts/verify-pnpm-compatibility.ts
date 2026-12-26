import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { parse } from 'yaml'
import { migratePnpmSettings } from '../src'
import {
  PNPM_V11_28_MINIMUM_VERSION,
  PNPM_V12_7_MINIMUM_VERSION,
  PNPM_V12_8_2_MINIMUM_VERSION,
} from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'
import { verifyPnpm11_29 } from './verify-pnpm-11.29'
import { verifyPnpm12_12 } from './verify-pnpm-12.12'
import { verifyPnpm12_13 } from './verify-pnpm-12.13'
import { verifyPnpm12_15 } from './verify-pnpm-12.15'
import { verifyPnpm12_16 } from './verify-pnpm-12.16'
import { verifyPnpm12_17 } from './verify-pnpm-12.17'
import { verifyPnpm12_18 } from './verify-pnpm-12.18'
import { verifyPnpm12_19 } from './verify-pnpm-12.19'
import { verifyPnpm12_20 } from './verify-pnpm-12.20'
import { verifyPnpm12_21 } from './verify-pnpm-12.21'
import { verifyPnpm12_23 } from './verify-pnpm-12.23'
import { verifyPnpm12_24 } from './verify-pnpm-12.24'
import { verifyPnpm12_25 } from './verify-pnpm-12.25'
import { verifyPnpm12_26 } from './verify-pnpm-12.26'
import { verifyPnpm12_27 } from './verify-pnpm-12.27'
import { verifyPnpm12_28 } from './verify-pnpm-12.28'
import { verifyPnpm12_29 } from './verify-pnpm-12.29'
import { verifyPnpm12_30 } from './verify-pnpm-12.30'
import { verifyPnpm12_31 } from './verify-pnpm-12.31'
import { verifyConfigShapes } from './verify-pnpm-config-shapes'
import { verifyGlobalPackagesConfig } from './verify-pnpm-global-packages'
import { verifyIgnoredWorkspaceSettings } from './verify-pnpm-ignored-settings'
import { verifyWorkspaceIncludes } from './verify-pnpm-includes'
import { verifyInstallSettings } from './verify-pnpm-install-settings'
import { verifyMinorCapabilities } from './verify-pnpm-minor-compatibility'
import { verifyPermissions } from './verify-pnpm-permissions'
import { verifyRegistryRoutes } from './verify-pnpm-registry-declarations'
import { verifyRegistryEnv } from './verify-pnpm-registry-env'
import { verifyReleaseSettings } from './verify-pnpm-release-settings'
import { verifyV11OverridePrecedence } from './verify-pnpm-v11-overrides'
import { DEFAULT_PNPM_VERSIONS } from './verify-pnpm-versions'

/**
 * First v11 minor supporting trust policy exclusion pruning.
 */
const TRUST_PRUNING_MINOR = 27

/**
 * First v12 minor supporting the pipeline and ecosystem settings fixture.
 */
const PIPELINE_MINOR = 4

/**
 * First v12 minor consuming automatic deduplication and type saving settings.
 */
const INSTALL_SETTINGS_MINOR = 6

/**
 * Promise-based process runner used to capture pnpm output and failures.
 */
const execFileAsync = promisify(execFile)

/**
 * Maximum buffered output per pnpm invocation, in bytes.
 */
const MAX_BUFFER_BYTES = 10_485_760

/**
 * Explicit version arguments after removing the package-script separator.
 */
const requestedVersions = process.argv
  .slice(2)
  .filter(argument => argument !== '--')
/**
 * Effective release matrix used by this compatibility verification run.
 */
const pnpmVersions = requestedVersions.length
  ? requestedVersions
  : DEFAULT_PNPM_VERSIONS
/**
 * Platform-specific pnpm executable used to launch each requested release.
 */
const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

/**
 * Run a specific pnpm release with deterministic CI and color settings.
 * The launcher reads this repository; only the selected release reads the fixture.
 *
 * @param version - pnpm release to run through `pnpm dlx`
 * @param cwd - Absolute fixture workspace path
 * @param command - Arguments and optional fixture environment overrides
 *
 * @returns Captured standard output and standard error
 *
 * @throws {Error} When pnpm cannot start or exits unsuccessfully
 */
async function runPnpm(
  version: string,
  cwd: string,
  command: string[] | { args: string[]; env: NodeJS.ProcessEnv },
): Promise<{ stdout: string; stderr: string }> {
  const { args, env } = Array.isArray(command) ? { args: command } : command
  return execFileAsync(
    pnpmCommand,
    [
      '--dir',
      import.meta.dirname,
      'dlx',
      `pnpm@${version}`,
      '--dir',
      cwd,
      ...args,
    ],
    {
      cwd,
      env: {
        ...process.env,
        PNPM_COMPAT_GITHUB_TOKEN: undefined,
        ...env,
        CI: 'true',
        NO_COLOR: '1',
      },
      maxBuffer: MAX_BUFFER_BYTES,
    },
  )
}

/**
 * Verify migration, source retention, and frozen installation with a pnpm release.
 *
 * The temporary workspace is removed even when an assertion or command fails.
 *
 * @param version - pnpm v11 or v12 release to verify
 *
 * @returns A promise that resolves after verification and fixture cleanup
 *
 * @throws {Error} When migration, pnpm commands, or compatibility assertions fail
 */
async function verifyVersion(version: string): Promise<void> {
  assert.match(
    version,
    /^(?:11|12)\.\d+\.\d+$/u,
    'The harness supports exact stable v11/v12 releases',
  )
  const compatibility = version.startsWith('11.') ? 'v11' : 'v12'
  const ignoresProjectShims = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_8_2_MINIMUM_VERSION,
  )
  const fixtureDir = await mkdtemp(
    join(tmpdir(), `pnpm-settings-migrator-${compatibility}-`),
  )

  try {
    assert.equal(
      (await runPnpm(version, fixtureDir, ['--version'])).stdout.trim(),
      version,
    )
    const versionSpecificSettings =
      compatibility === 'v11'
        ? {
            confirmModulesPurge: false,
            ...(Number(version.split('.')[1]) >= TRUST_PRUNING_MINOR
              ? { trustPolicyExcludePrune: true }
              : {}),
          }
        : { globalShims: { node: 'always', typescript: true } }
    await writeFile(
      join(fixtureDir, 'package.json'),
      JSON.stringify(
        {
          dependencies: { 'is-number': '7.0.0' },
          name: `compatibility-${compatibility}`,
          packageManager: `pnpm@${version}`,
          pnpm: {
            customMetadata: { preserve: true },
            globalDir: '.machine-global',
            overrides: { 'is-number': '7.0.0' },
            sideEffectsCache: { read: true, write: false },
            tasks: { test: { concurrency: 2 } },
            ...versionSpecificSettings,
          },
          private: true,
          resolutions: { '**/is-number': '7.0.0' },
          version: '1.0.0',
        },
        null,
        2,
      ),
    )
    await writeFile(
      join(fixtureDir, '.npmrc'),
      [
        'global-dir=.machine-global',
        'node-linker=isolated',
        'public-hoist-pattern=*eslint*',
        'git-shallow-hosts=github.com',
        'third-party-setting=preserve',
      ].join('\n'),
    )

    await runPnpm(version, fixtureDir, [
      'install',
      '--ignore-scripts',
      '--lockfile-only',
    ])
    const initialLockfile = await readFile(
      join(fixtureDir, 'pnpm-lock.yaml'),
      'utf8',
    )
    assert.ok(initialLockfile.length > 0)

    await migratePnpmSettings({
      compatibility,
      cwd: fixtureDir,
      showChanges: false,
    })

    const workspace = parse(
      await readFile(join(fixtureDir, 'pnpm-workspace.yaml'), 'utf8'),
    )
    assert.equal(workspace.nodeLinker, 'isolated')
    assert.deepEqual(workspace.publicHoistPattern, ['*eslint*'])
    assert.deepEqual(workspace.gitShallowHosts, ['github.com'])
    assert.deepEqual(workspace.overrides, { 'is-number': '7.0.0' })
    assert.deepEqual(workspace.sideEffectsCache, {
      read: true,
      write: false,
    })
    assert.deepEqual(workspace.tasks, { test: { concurrency: 2 } })
    assert.equal(workspace.globalDir, undefined)
    assert.equal(workspace.customMetadata, undefined)
    if (compatibility === 'v11') {
      assert.equal(workspace.confirmModulesPurge, false)
      if (Number(version.split('.')[1]) >= TRUST_PRUNING_MINOR) {
        assert.equal(workspace.trustPolicyExcludePrune, true)
      }
    } else if (ignoresProjectShims) {
      assert.equal(workspace.globalShims, undefined)
    } else {
      assert.deepEqual(workspace.globalShims, {
        node: 'always',
        typescript: true,
      })
    }

    const packageJson = JSON.parse(
      await readFile(join(fixtureDir, 'package.json'), 'utf8'),
    )
    assert.deepEqual(packageJson.pnpm, {
      customMetadata: { preserve: true },
      globalDir: '.machine-global',
      ...(ignoresProjectShims
        ? { globalShims: { node: 'always', typescript: true } }
        : {}),
    })
    assert.equal(packageJson.resolutions, undefined)
    const npmrc = await readFile(join(fixtureDir, '.npmrc'), 'utf8')
    assert.match(npmrc, /global-dir=.machine-global/u)
    assert.match(npmrc, /third-party-setting=preserve/u)
    assert.doesNotMatch(npmrc, /node-linker=/u)
    assert.doesNotMatch(npmrc, /public-hoist-pattern=|git-shallow-hosts=/u)

    const configList = await runPnpm(version, fixtureDir, [
      'config',
      'list',
      '--json',
    ])
    const resolvedConfig = JSON.parse(configList.stdout)
    assert.equal(resolvedConfig.nodeLinker, 'isolated')
    assert.deepEqual(resolvedConfig.publicHoistPattern, ['*eslint*'])
    assert.deepEqual(resolvedConfig.gitShallowHosts, ['github.com'])

    await runPnpm(version, fixtureDir, [
      'install',
      '--ignore-scripts',
      '--lockfile-only',
    ])
    const migratedLockfile = await readFile(
      join(fixtureDir, 'pnpm-lock.yaml'),
      'utf8',
    )
    await runPnpm(version, fixtureDir, [
      'install',
      '--frozen-lockfile',
      '--ignore-scripts',
    ])
    assert.equal(
      await readFile(join(fixtureDir, 'pnpm-lock.yaml'), 'utf8'),
      migratedLockfile,
    )

    process.stdout.write(`pnpm ${version} compatibility verified\n`)
  } finally {
    await rm(fixtureDir, { force: true, recursive: true })
  }
}

await Promise.all(
  pnpmVersions.map(async version => {
    await verifyVersion(version)
    await verifyIgnoredWorkspaceSettings(version, runPnpm)
    const parsedVersion = parsePnpmVersion(version)
    await verifyConfigShapes(version, runPnpm)
    await verifyRegistryRoutes(version, runPnpm)
    await verifyRegistryEnv(version, runPnpm)
    await verifyPermissions(version, runPnpm)
    await verifyPnpm12_12(version, runPnpm)
    await verifyPnpm12_13(version, runPnpm)
    await verifyPnpm12_15(version, runPnpm)
    await verifyPnpm12_16(version, runPnpm)
    await verifyPnpm12_17(version, runPnpm)
    await verifyPnpm12_18(version, runPnpm)
    await verifyPnpm12_19(version, runPnpm)
    await verifyPnpm12_20(version, runPnpm)
    await verifyPnpm12_21(version, runPnpm)
    await verifyGlobalPackagesConfig(version, runPnpm)
    await verifyV11OverridePrecedence(version, runPnpm)
    await verifyWorkspaceIncludes(version, runPnpm)
    await verifyPnpm11_29(version, runPnpm)
    await verifyPnpm12_23(version, runPnpm)
    await verifyPnpm12_24(version, runPnpm)
    await verifyPnpm12_25(version, runPnpm)
    await verifyPnpm12_26(version, runPnpm)
    await verifyPnpm12_27(version, runPnpm)
    await verifyPnpm12_28(version, runPnpm)
    await verifyPnpm12_29(version, runPnpm)
    await verifyPnpm12_30(version, runPnpm)
    await verifyPnpm12_31(version, runPnpm)
    if (
      supportsMinimumVersion(parsedVersion, PNPM_V11_28_MINIMUM_VERSION) ||
      supportsMinimumVersion(parsedVersion, PNPM_V12_7_MINIMUM_VERSION)
    ) {
      await verifyReleaseSettings(version, runPnpm)
    }
    if (
      version.startsWith('12.') &&
      Number(version.split('.')[1]) >= PIPELINE_MINOR
    ) {
      await verifyMinorCapabilities(version, runPnpm)
    }
    if (
      version.startsWith('12.') &&
      Number(version.split('.')[1]) >= INSTALL_SETTINGS_MINOR
    ) {
      await verifyInstallSettings(version, runPnpm)
    }
  }),
)
