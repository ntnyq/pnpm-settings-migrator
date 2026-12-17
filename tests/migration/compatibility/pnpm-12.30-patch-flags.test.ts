import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.30.0'
const root = {
  include: { policy: ['allowUnusedPatches'] },
  configDependencies: { policy: '1.0.0' },
}
const entry = 'node_modules/.pnpm-config/policy'

describe('pnpm 12.30 legacy flags from config packages', () => {
  const {
    testDir,
    writePackageJson,
    writeWorkspaceFile,
    writeWorkspaceYaml,
    readWorkspaceYaml,
    readWorkspaceFile,
  } = createTestWorkspace('pnpm-12.30-patch-flags')
  const remaining = async () =>
    JSON.parse(await readWorkspaceFile('package.json')).pnpm
  const install = async (version?: string) => {
    if (version) {
      await writeWorkspaceFile(
        `${entry}/package.json`,
        JSON.stringify({ version, pnpm: { config: 'policy.yaml' } }),
      )
      await writeWorkspaceFile(
        `${entry}/policy.yaml`,
        'allowUnusedPatches: false\n',
      )
    }
  }

  it.each([
    { availability: 'missing', installedVersion: undefined },
    { availability: 'wrong version', installedVersion: '0.9.0' },
    { availability: 'installed', installedVersion: '1.0.0' },
  ])(
    'retains a local legacy flag when the policy is $availability',
    async ({ installedVersion }) => {
      await install(installedVersion)
      const pnpm = { allowUnusedPatches: true }
      await writeWorkspaceYaml(stringify(root))
      await writePackageJson({ pnpm: { ...pnpm, saveExact: true } })
      const result = await migratePnpmSettings({
        cwd: testDir,
        targetVersion,
        strategy: 'overwrite',
      })

      expect(result.warnings.join()).toContain(
        'read-only config package may control allowUnusedPatches',
      )
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        ...root,
        saveExact: true,
      })
      await expect(remaining()).resolves.toStrictEqual(pnpm)
    },
  )

  it('retains an existing workspace alias before introducing a conflicting scalar', async () => {
    await install('1.0.0')
    const before = { ...root, allowNonAppliedPatches: true }
    await writeWorkspaceYaml(stringify(before))
    await writePackageJson({ pnpm: { saveExact: true } })
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      replaceDeprecated: true,
    })

    expect(result.warnings.join()).toContain(
      'Kept workspace setting allowNonAppliedPatches',
    )
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...before,
      saveExact: true,
    })
    await expect(remaining()).resolves.toBeUndefined()
  })

  it('migrates a workspace flag when the installed package supplies only a grouped policy', async () => {
    await install('1.0.0')
    const patch = { rules: { foo: 'foo.patch' }, unused: 'error' }
    await writeWorkspaceFile(
      `${entry}/policy.yaml`,
      stringify({ patchedDependencies: patch }),
    )
    await writeWorkspaceFile(`${entry}/foo.patch`, '')
    const grouped = {
      ...root,
      include: {
        policy: ['patchedDependencies', 'patchedDependencies.unused'],
      },
    }
    const pnpm = { allowUnusedPatches: true }
    await writeWorkspaceYaml(stringify(grouped))
    await writePackageJson({ pnpm })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...grouped,
      ...pnpm,
    })
    await expect(remaining()).resolves.toBeUndefined()
  })

  it('retains a legacy flag with a deferred patch delegation until the package can be checked', async () => {
    const patches = { patchedDependencies: { local: 'local.patch' } }
    const proposed = {
      ...root,
      include: { policy: ['patchedDependencies', 'allowUnusedPatches'] },
    }
    const legacy = { allowUnusedPatches: true }
    const existing = { ...patches, allowNonAppliedPatches: true }
    await writeWorkspaceYaml(stringify(existing))
    await writePackageJson({
      pnpm: { ...proposed, ...legacy, saveExact: true },
    })
    await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      replaceDeprecated: true,
    })

    await expect(remaining()).resolves.toStrictEqual({ ...proposed, ...legacy })
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...existing,
      saveExact: true,
    })

    await install('1.0.0')
    await writeWorkspaceFile(
      `${entry}/policy.yaml`,
      stringify({
        allowUnusedPatches: false,
        patchedDependencies: { other: 'other.patch' },
      }),
    )
    await writeWorkspaceFile(`${entry}/other.patch`, '')
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      replaceDeprecated: true,
    })

    expect(result.settingsChanges).toContainEqual({
      key: 'allowUnusedPatches',
      before: undefined,
      after: false,
    })
    await expect(remaining()).resolves.toStrictEqual(legacy)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...proposed,
      ...existing,
      saveExact: true,
    })
  })

  it('reports an installed config package flag without writing it to the workspace', async () => {
    await install('1.0.0')
    await writeWorkspaceYaml(stringify({ allowUnusedPatches: true }))
    await writePackageJson({ pnpm: root })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.settingsChanges).toContainEqual({
      key: 'allowUnusedPatches',
      before: true,
      after: false,
    })
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...root,
      allowUnusedPatches: true,
    })
    await expect(remaining()).resolves.toBeUndefined()
    expect(
      (await migratePnpmSettings({ cwd: testDir, targetVersion }))
        .settingsChanges,
    ).toStrictEqual([])
  })
})
