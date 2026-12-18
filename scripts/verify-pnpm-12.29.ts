import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { parse, parseAllDocuments, stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_29_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'
import { githubReleaseInstallEnv } from './verify-pnpm-release-assets-env'

type PnpmCommand = string[] | { args: string[]; env: NodeJS.ProcessEnv }
interface PnpmOutput {
  stdout: string
  stderr: string
}

/**
 * Published GitHub release with native Zstandard assets on the test hosts.
 */
const MISE_REPOSITORY = 'jdx/mise'
const MISE_RELEASE = '2026.12.6'

/**
 * Native mise assets on the hosts used to verify Zstandard installation.
 */
const MISE_ASSET_TARGETS: Record<string, string> = {
  'darwin-arm64': 'macos-arm64',
  'darwin-x64': 'macos-x64',
  'linux-arm64': 'linux-arm64',
  'linux-x64': 'linux-x64',
}

/**
 * Check both override sources against the migrated workspace booleans.
 *
 * @param supported - Whether these settings are read outside workspace YAML
 * @param run - Exact-release runner bound to the fixture workspace
 * @returns A promise resolved after both precedence checks pass
 */
async function verifyPruningOverrides(
  supported: boolean,
  run: (command: PnpmCommand) => Promise<PnpmOutput>,
): Promise<void> {
  const list = ['config', 'list', '--json']
  const fromEnv = await run({
    args: list,
    env: {
      pnpm_config_minimum_release_age_exclude_prune: 'true',
      pnpm_config_trust_policy_exclude_prune: 'true',
    },
  })
  const fromFlags = await run([
    ...list,
    '--config.minimum-release-age-exclude-prune=true',
    '--config.trustPolicyExcludePrune=true',
  ])
  for (const { stdout } of [fromEnv, fromFlags]) {
    const config = JSON.parse(stdout)
    assert.equal(config.minimumReleaseAgeExcludePrune, supported)
    assert.equal(config.trustPolicyExcludePrune, supported)
  }
}

/**
 * Verify migration and native consumption of the 12.29 release tool format.
 *
 * @param version - Exact pnpm release, with 12.28.0 as the control
 * @param runPnpm - Exact-release runner allowing fixture environment overrides
 * @returns A promise resolved after configuration and applicable installs pass
 */
export async function verifyPnpm12_29(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    command: PnpmCommand,
  ) => Promise<PnpmOutput>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_29_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.28.0') {
    return
  }

  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.29-'))
  const manifest = join(cwd, 'package.json')
  const workspace = join(cwd, 'pnpm-workspace.yaml')
  const lockfile = join(cwd, 'pnpm-lock.yaml')
  const target = MISE_ASSET_TARGETS[`${process.platform}-${process.arch}`]
  const asset = `mise-v${MISE_RELEASE}-${target ?? 'linux-x64'}`
  const binName = 'migrated-mise'
  const ghReleaseTools = {
    [MISE_REPOSITORY]: {
      format: 'tar.gz',
      overrides: [
        {
          asset,
          format: 'tar.zst',
          files: [{ name: binName, src: 'mise/bin/mise' }],
        },
      ],
    },
  }
  const pruning = {
    minimumReleaseAgeExcludePrune: false,
    trustPolicyExcludePrune: false,
  }
  const settings = {
    ...pruning,
    ghReleaseTools,
    supportedArchitectures: { resolve: ['current'] },
  }
  const list = ['config', 'list', '--json']
  const install = ['install', '--no-frozen-lockfile', '--ignore-scripts']
  const toolEnv = githubReleaseInstallEnv()
  try {
    await writeFile(
      manifest,
      JSON.stringify({
        name: 'release-tool-zstd',
        private: true,
        packageManager: `pnpm@${version}`,
        devDependencies: {
          mise: `gh-release:${MISE_REPOSITORY}@${MISE_RELEASE}`,
        },
        pnpm: settings,
      }),
    )
    const result = await migratePnpmSettings({ cwd })
    assert.equal(result.warnings.length > 0, !supported)
    assert.deepEqual(
      JSON.parse(await readFile(manifest, 'utf8')).pnpm,
      supported ? undefined : { ghReleaseTools },
    )
    assert.deepEqual(parse(await readFile(workspace, 'utf8')), {
      ...pruning,
      supportedArchitectures: settings.supportedArchitectures,
      ...(supported ? { ghReleaseTools } : {}),
    })

    const listed = await runPnpm(version, cwd, list)
    assert.doesNotMatch(
      listed.stderr,
      /unrecognized|not recognized|unknown.*setting/iu,
    )
    assert.deepEqual(
      JSON.parse(listed.stdout).ghReleaseTools,
      supported ? ghReleaseTools : undefined,
    )
    await verifyPruningOverrides(supported, command =>
      runPnpm(version, cwd, command),
    )

    if (!target) {
      console.log(
        `Skipping the Zstandard asset fixture on ${process.platform}-${process.arch}`,
      )
      return
    }
    if (!supported) {
      await writeFile(workspace, stringify(settings))
      await assert.rejects(
        runPnpm(version, cwd, { args: install, env: toolEnv }),
        /tar\.zst archive format is not supported/iu,
      )
      return
    }
    await runPnpm(version, cwd, { args: install, env: toolEnv })
    const lock = await readFile(lockfile, 'utf8')
    const dependencyLock = parseAllDocuments(lock).at(-1)?.toJSON()
    const tool =
      dependencyLock.packages[
        `mise@gh-release:${MISE_REPOSITORY}@${MISE_RELEASE}`
      ]
    const { archive, bin, url } = tool.resolution.variants[0].resolution
    assert.equal(archive, 'tar.zst')
    assert.equal(bin[binName], 'bin/mise')
    assert.ok(url.endsWith(`/${asset}.tar.zst`))
    const binPath = join(cwd, 'node_modules/.bin', binName)
    await access(binPath)
    await rm(join(cwd, 'node_modules'), { recursive: true })
    await runPnpm(version, cwd, {
      args: ['install', '--frozen-lockfile', '--ignore-scripts'],
      env: toolEnv,
    })
    await access(binPath)
    assert.equal(await readFile(lockfile, 'utf8'), lock)
    console.log(
      `pnpm ${version} 12.29 Zstandard release tool and pruning overrides verified`,
    )
  } finally {
    await rm(cwd, { force: true, recursive: true })
  }
}
