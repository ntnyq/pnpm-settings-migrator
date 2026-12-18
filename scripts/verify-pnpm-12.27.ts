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
import process from 'node:process'
import { parseAllDocuments, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_27_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'
import { githubReleaseInstallEnv } from './verify-pnpm-release-assets-env'

type Run = (args: string[]) => Promise<{ stdout: string; stderr: string }>

/**
 * Release asset targets for the hosts used by local and CI native checks.
 */
const RIPGREP_TARGETS: Record<string, string> = {
  'darwin-arm64': 'aarch64-apple-darwin',
  'darwin-x64': 'x86_64-apple-darwin',
  'linux-arm64': 'aarch64-unknown-linux-gnu',
  'linux-x64': 'x86_64-unknown-linux-musl',
}

/**
 * Verify configuration reporting and the alias reservation on either side.
 *
 * @param cwd - Temporary workspace for native config and install commands
 * @param target - Exact release and whether its new capability is enabled
 * @param target.version - pnpm version pinned by the fixture
 * @param target.supported - Whether the release consumes GitHub tool declarations
 * @param run - Exact pnpm runner bound to the workspace
 * @returns A promise resolved after both configuration and alias checks pass
 */
async function verifyConfigBoundary(
  cwd: string,
  { version, supported }: { version: string; supported: boolean },
  run: Run,
): Promise<void> {
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const settings = {
    ghReleaseTools: {
      'acme/tool': {
        asset: 'tool-{{.Arch}}-{{.OS}}',
        format: 'tar.gz',
        files: [{ name: 'tool', src: 'bin/tool' }],
        overrides: [{ goos: 'windows', format: 'zip' }],
      },
    },
  }
  const root = {
    name: 'release-tool-boundary',
    private: true,
    packageManager: `pnpm@${version}`,
    dependencies: { 'is-number': '7.0.0' },
  }
  await writeFile(
    manifest,
    JSON.stringify({ ...root, pnpm: { ...settings, saveExact: true } }),
  )
  const result = await migratePnpmSettings({ cwd })
  assert.equal(result.warnings.length > 0, !supported)
  assert.deepEqual(
    JSON.parse(await readFile(manifest, 'utf8')).pnpm,
    supported ? undefined : settings,
  )
  if (!supported) {
    await writeFile(workspace, stringify({ ...settings, saveExact: true }))
  }
  const list = ['config', 'list', '--json']
  const listed = await run(list)
  const { ghReleaseTools, saveExact } = JSON.parse(listed.stdout)
  assert.equal(saveExact, true)
  assert.deepEqual(
    ghReleaseTools,
    supported ? settings.ghReleaseTools : undefined,
  )
  const unknownSettings = /unrecognized|not recognized|unknown.*setting/iu
  if (supported) {
    assert.doesNotMatch(`${listed.stderr}\n${listed.stdout}`, unknownSettings)
  } else {
    assert.match(
      `${listed.stderr}\n${listed.stdout}`,
      /not recognized.*ghReleaseTools/iu,
    )
  }

  const url = 'https://example.org/'
  const install = [
    'install',
    '--lockfile-only',
    '--no-frozen-lockfile',
    '--ignore-scripts',
  ]
  for (const prefix of ['gh-release', 'Gh-release']) {
    await writeFile(workspace, stringify({ registries: { [url]: { prefix } } }))
    const { registries } = JSON.parse((await run(list)).stdout)
    assert.equal(registries[url].prefix, prefix)
    if (supported && prefix === 'gh-release') {
      await assert.rejects(run(install), /RESERVED_NAMED_REGISTRY_NAME/u)
    } else {
      await run(install)
    }
  }
}

/**
 * Install a published tool using the migrated asset and command overrides.
 *
 * @param cwd - Temporary workspace for the release tool
 * @param version - Exact pnpm release selected by the harness
 * @param run - Exact pnpm runner bound to the workspace
 * @returns A promise resolved after the install and frozen install agree
 */
async function verifyInstalledTool(
  cwd: string,
  version: string,
  run: Run,
): Promise<void> {
  const target = RIPGREP_TARGETS[`${process.platform}-${process.arch}`]
  if (!target) {
    console.log(
      `Skipping the ripgrep asset fixture on ${process.platform}-${process.arch}`,
    )
    return
  }
  const repository = 'BurntSushi/ripgrep'
  const release = '15.1.0'
  const asset = `ripgrep-${release}-${target}`
  const command = 'migrated-ripgrep'
  const entry = {
    asset: `${asset}.tar.gz`,
    format: 'tgz',
    files: [{ name: command, src: `${asset}/rg` }],
  }
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const lockfile = join(cwd, 'pnpm-lock.yaml')
  const rootSettings = {
    supportedArchitectures: { resolve: ['current'] },
    ghReleaseTools: { [repository]: entry },
  }
  await writeFile(
    manifest,
    JSON.stringify({
      name: 'release-tool-install',
      private: true,
      packageManager: `pnpm@${version}`,
      devDependencies: { rg: `gh-release:${repository}@${release}` },
      pnpm: rootSettings,
    }),
  )
  assert.deepEqual((await migratePnpmSettings({ cwd })).warnings, [])
  assert.equal(JSON.parse(await readFile(manifest, 'utf8')).pnpm, undefined)
  const listed = await run(['config', 'list', '--json'])
  assert.deepEqual(
    JSON.parse(listed.stdout).ghReleaseTools,
    rootSettings.ghReleaseTools,
  )
  assert.doesNotMatch(
    listed.stderr,
    /unrecognized|not recognized|unknown.*setting/iu,
  )
  await run(['install', '--no-frozen-lockfile', '--ignore-scripts'])
  const lock = await readFile(lockfile, 'utf8')
  const dependencyLock = parseAllDocuments(lock).at(-1)?.toJSON()
  assert.match(dependencyLock.settings.ghReleaseTools[repository], /^sha256-/u)
  const tool = dependencyLock.packages[`rg@gh-release:${repository}@${release}`]
  assert.equal(tool.resolution.variants[0].resolution.bin[command], 'rg')
  assert.ok(tool.resolution.variants[0].resolution.url.endsWith(entry.asset))
  await access(join(cwd, 'node_modules/.bin', command))
  await assert.rejects(access(join(cwd, 'node_modules/.bin/rg')), {
    code: 'ENOENT',
  })
  await run(['install', '--frozen-lockfile', '--ignore-scripts'])
  assert.equal(await readFile(lockfile, 'utf8'), lock)

  await writeFile(
    workspace,
    stringify({
      ...rootSettings,
      ghReleaseTools: { [repository]: { ...entry, append_ext: false } },
    }),
  )
  await assert.rejects(
    run(['install', '--frozen-lockfile', '--ignore-scripts']),
    /LOCKFILE_CONFIG_MISMATCH/u,
  )
  assert.equal(await readFile(lockfile, 'utf8'), lock)
}

/**
 * Verify the native pnpm 12.27 boundary and release tool consumption.
 *
 * @param version - Exact release, with 12.26.0 as the control
 * @param runPnpm - Exact-release runner for disposable workspaces
 * @returns A promise resolved after all applicable fixtures pass
 */
export async function verifyPnpm12_27(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[] | { args: string[]; env: NodeJS.ProcessEnv },
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_27_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.26.0') {
    return
  }

  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.27-'))
  const boundary = join(cwd, 'boundary')
  const asset = join(cwd, 'asset')
  try {
    await mkdir(boundary)
    await verifyConfigBoundary(boundary, { version, supported }, args =>
      runPnpm(version, boundary, args),
    )
    if (supported) {
      await mkdir(asset)
      await verifyInstalledTool(asset, version, args =>
        runPnpm(version, asset, {
          args,
          env:
            args[0] === 'install'
              ? githubReleaseInstallEnv()
              : { GH_TOKEN: undefined, GITHUB_TOKEN: undefined },
        }),
      )
    }
    console.log(
      `pnpm ${version} 12.27 release tool settings and registry alias verified`,
    )
  } finally {
    await rm(cwd, { force: true, recursive: true })
  }
}
