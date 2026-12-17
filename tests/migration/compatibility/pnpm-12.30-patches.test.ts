import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.30.0'
const path = 'foo.patch'
const fixes = ['GHSA-xxxx-yyyy-zzzz']
const detail = { path, unused: 'error' }
const declaration = { patchedDependencies: { foo: { path, fixes } } }

describe('pnpm 12.30 patch metadata and unavailable config packages', () => {
  const {
    testDir,
    writePackageJson,
    writeWorkspaceFile,
    writeWorkspaceYaml,
    readWorkspaceYaml,
    readWorkspaceFile,
  } = createTestWorkspace('pnpm-12.30-patches')
  const remaining = async () =>
    JSON.parse(await readWorkspaceFile('package.json')).pnpm

  it.each(['discard', 'merge', 'overwrite'] as const)(
    'preserves omitted metadata for the same patch file with %s',
    async strategy => {
      await writeWorkspaceYaml(
        stringify({
          patchedDependencies: { rules: { foo: detail }, unused: 'warn' },
        }),
      )
      await writePackageJson({ pnpm: declaration })
      await migratePnpmSettings({ cwd: testDir, targetVersion, strategy })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        patchedDependencies: {
          rules: { foo: { ...detail, fixes } },
          unused: 'warn',
        },
      })
      await expect(remaining()).resolves.toBeUndefined()
    },
  )

  it('keeps metadata when overwriting with an identical path string', async () => {
    const workspace = { patchedDependencies: { foo: detail } }
    await writeWorkspaceYaml(stringify(workspace))
    await writePackageJson({ pnpm: { patchedDependencies: { foo: path } } })
    await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      strategy: 'overwrite',
    })

    await expect(readWorkspaceYaml()).resolves.toStrictEqual(workspace)
    await expect(remaining()).resolves.toBeUndefined()
  })

  it.each([
    { strategy: 'discard', expectedPath: 'foo.patch' },
    { strategy: 'merge', expectedPath: 'foo.patch' },
    { strategy: 'overwrite', expectedPath: './foo.patch' },
  ] as const)(
    'keeps same-file metadata for equivalent relative paths with $strategy',
    async ({ strategy, expectedPath }) => {
      await writeWorkspaceYaml(
        stringify({ patchedDependencies: { foo: detail } }),
      )
      await writePackageJson({
        pnpm: { patchedDependencies: { foo: { path: './foo.patch', fixes } } },
      })
      await migratePnpmSettings({ cwd: testDir, targetVersion, strategy })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        patchedDependencies: {
          foo: { path: expectedPath, unused: 'error', fixes },
        },
      })
      await expect(remaining()).resolves.toBeUndefined()
    },
  )

  it('overwrites a legacy null entry without reading it as patch metadata', async () => {
    await writeWorkspaceYaml(stringify({ patchedDependencies: { foo: null } }))
    const settings = { patchedDependencies: { foo: path } }
    await writePackageJson({ pnpm: settings })
    await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '11.28.0',
      strategy: 'overwrite',
    })

    await expect(readWorkspaceYaml()).resolves.toStrictEqual(settings)
    await expect(remaining()).resolves.toBeUndefined()
  })

  it('combines advisory lists without duplicates when merging the same file', async () => {
    const other = 'GHSA-cccc-dddd-ffff'
    await writeWorkspaceYaml(
      stringify({
        patchedDependencies: { foo: { path, fixes: [other, ...fixes] } },
      }),
    )
    await writePackageJson({ pnpm: declaration })
    await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      strategy: 'merge',
    })

    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      patchedDependencies: { foo: { path, fixes: [other, ...fixes] } },
    })
    await expect(remaining()).resolves.toBeUndefined()
  })

  const root = {
    include: { policy: ['patchedDependencies'] },
    configDependencies: { policy: '1.0.0' },
  }
  const directory = 'node_modules/.pnpm-config/policy'
  const install = async (version: string) => {
    await writeWorkspaceFile(
      `${directory}/package.json`,
      JSON.stringify({ version, pnpm: { config: 'policy.yaml' } }),
    )
    await writeWorkspaceFile(
      `${directory}/policy.yaml`,
      stringify({ patchedDependencies: { other: 'other.patch' } }),
    )
    await writeWorkspaceFile(`${directory}/other.patch`, '')
  }

  it('defers patches until the config package is installed and continues unrelated migration', async () => {
    await writeWorkspaceYaml(stringify(root))
    await writePackageJson({ pnpm: { ...declaration, saveExact: true } })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('Kept patchedDependencies')
    await expect(remaining()).resolves.toStrictEqual(declaration)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...root,
      saveExact: true,
    })

    await install('1.0.0')
    await migratePnpmSettings({ cwd: testDir, targetVersion })

    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...root,
      saveExact: true,
      ...declaration,
    })
  })

  it('defers cleanup even for identical patch maps when the installed config version differs', async () => {
    await install('0.9.0')
    const yaml = stringify({ ...root, ...declaration })
    await writeWorkspaceYaml(yaml)
    await writePackageJson({ pnpm: declaration })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('Kept patchedDependencies')
    await expect(remaining()).resolves.toStrictEqual(declaration)
    await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
  })

  it('defers a new patch delegation alongside existing workspace patches until the package is available', async () => {
    await writeWorkspaceYaml(stringify(declaration))
    await writePackageJson({ pnpm: { ...root, saveExact: true } })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('checked against existing patches')
    await expect(remaining()).resolves.toStrictEqual(root)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...declaration,
      saveExact: true,
    })

    await install('1.0.0')
    await migratePnpmSettings({ cwd: testDir, targetVersion })

    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...root,
      ...declaration,
      saveExact: true,
    })
  })

  it('preserves the existing patch delegation when the proposed config package version is unavailable', async () => {
    await install('1.0.0')
    const original = { ...root, ...declaration }
    const incoming = { configDependencies: { policy: '2.0.0' } }
    await writeWorkspaceYaml(stringify(original))
    await writePackageJson({ pnpm: incoming })
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion,
      strategy: 'overwrite',
    })

    expect(result.warnings.join()).toContain('checked against existing patches')
    await expect(remaining()).resolves.toStrictEqual(incoming)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(original)
  })
})
