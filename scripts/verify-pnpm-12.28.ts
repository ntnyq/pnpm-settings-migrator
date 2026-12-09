import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../src'
import { PNPM_V12_28_MINIMUM_VERSION } from '../src/constants'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../src/features/compatibility/version'

/**
 * Verify that a deprecated workspace key still applies with an exact pin.
 *
 * @param workspace - Workspace manifest path
 * @param warns - Whether pnpm emits the future removal warning
 * @param run - Native pnpm runner in the fixture workspace
 * @returns A promise resolved after the setting and diagnostic are checked
 */
async function verifyDeprecatedSetting(
  workspace: string,
  warns: boolean,
  run: (args: string[]) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  // Deprecated workspace keys still apply in v12, including with an exact pin.
  await writeFile(workspace, stringify({ dedupePeerDependents: true }))
  const deprecated = await run(['config', 'list', '--json'])
  assert.equal(JSON.parse(deprecated.stdout).dedupePeerDependents, true)
  assert.equal(
    /deprecated.*dedupePeerDependents/u.test(deprecated.stderr),
    warns,
  )
}

/**
 * Verify the nested setting and the release behavior of a private package
 * against a local registry that has never published it.
 *
 * @param version - Exact release, with 12.27.0 as the control
 * @param runPnpm - Exact-release runner for disposable workspaces
 * @returns A promise resolved after native configuration and versioning checks
 */
export async function verifyPnpm12_28(
  version: string,
  runPnpm: (
    version: string,
    cwd: string,
    args: string[] | { args: string[]; env: NodeJS.ProcessEnv },
  ) => Promise<{ stdout: string; stderr: string }>,
): Promise<void> {
  const supported = supportsMinimumVersion(
    parsePnpmVersion(version),
    PNPM_V12_28_MINIMUM_VERSION,
  )
  if (!supported && version !== '12.27.0') {
    return
  }

  const cwd = await mkdtemp(join(tmpdir(), 'pnpm-settings-12.28-'))
  const notFound = 404
  const requests: string[] = []
  const registry = createServer((request, response) => {
    requests.push(request.url ?? '')
    response.writeHead(notFound, { 'content-type': 'application/json' })
    response.end('{}')
  })
  try {
    registry.listen(0, '127.0.0.1')
    await once(registry, 'listening')
    const address = registry.address()
    assert.ok(address && typeof address === 'object')
    const url = `http://127.0.0.1:${address.port}/`
    const manifest = join(cwd, 'package.json')
    const workspace = join(cwd, 'pnpm-workspace.yaml')
    const packageDir = join(cwd, 'packages/tool')
    const versioning = { publishedPrivatePackages: ['./packages/tool'] }
    const root = {
      name: 'private-release-root',
      private: true,
      packageManager: `pnpm@${version}`,
    }
    const workspaceSettings = {
      packages: ['packages/*'],
      registries: { [url]: { scopes: ['@'] } },
    }
    await mkdir(packageDir, { recursive: true })
    await mkdir(join(cwd, '.changeset'))
    await writeFile(
      join(packageDir, 'package.json'),
      JSON.stringify({
        name: 'private-release-tool',
        private: true,
        version: '1.0.0',
      }),
    )
    await writeFile(
      join(cwd, '.changeset/release.md'),
      '---\nprivate-release-tool: minor\n---\n\nFirst release.\n',
    )
    await writeFile(manifest, JSON.stringify({ ...root, pnpm: { versioning } }))
    await writeFile(workspace, stringify(workspaceSettings))

    const migrated = await migratePnpmSettings({ cwd })
    assert.equal(
      migrated.warnings.some(warning => warning.includes('versioning')),
      !supported,
    )
    assert.deepEqual(
      JSON.parse(await readFile(manifest, 'utf8')).pnpm,
      supported ? undefined : { versioning },
    )
    if (!supported) {
      await writeFile(
        workspace,
        stringify({ ...workspaceSettings, versioning }),
      )
    }

    const run = (args: string[]) =>
      runPnpm(version, cwd, {
        args,
        env: {
          XDG_CONFIG_HOME: join(cwd, 'xdg'),
          PNPM_CONFIG_HOME: join(cwd, 'config'),
        },
      })
    const list = ['config', 'list', '--json']
    const listed = await run(list)
    assert.deepEqual(
      JSON.parse(listed.stdout).versioning?.publishedPrivatePackages,
      supported ? versioning.publishedPrivatePackages : undefined,
    )
    assert.doesNotMatch(
      listed.stderr,
      /unrecognized|not recognized|unknown.*setting/iu,
    )

    await run(['version', '-r', '--no-git-checks'])
    const toolManifest = JSON.parse(
      await readFile(join(packageDir, 'package.json'), 'utf8'),
    )
    assert.equal(toolManifest.version, supported ? '1.0.0' : '1.1.0')
    assert.equal(
      requests.some(path => path.startsWith('/private-release-tool')),
      supported,
    )
    if (supported) {
      assert.match(
        await readFile(
          join(cwd, '.changeset/changelogs/private-release-tool@1.0.0.md'),
          'utf8',
        ),
        /First release/u,
      )
      await assert.rejects(readFile(join(packageDir, 'CHANGELOG.md')), {
        code: 'ENOENT',
      })
    } else {
      assert.match(
        await readFile(join(packageDir, 'CHANGELOG.md'), 'utf8'),
        /First release/u,
      )
    }

    await verifyDeprecatedSetting(workspace, supported, run)

    console.log(
      `pnpm ${version} published private packages and deprecations verified`,
    )
  } finally {
    try {
      if (registry.listening) {
        await promisify(registry.close.bind(registry))()
      }
    } finally {
      await rm(cwd, { force: true, recursive: true })
    }
  }
}
