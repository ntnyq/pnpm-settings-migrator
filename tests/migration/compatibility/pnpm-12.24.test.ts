import { describe, expect, it } from 'vitest'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { PnpmWorkspace } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.24.0'
const dynamicPolicy = '$' + '{PNPM_MIGRATOR_POLICY:-ignore}'
const grouped = {
  catalog: {
    entries: { 'is-number': '7.0.0' },
    mode: 'strict',
    defaultSaveTarget: 'default',
    unused: 'prune',
  },
  overrides: { rules: { 'is-number': '7.0.0' }, unused: 'ignore' },
  permissions: {
    rules: { 'is-number': { build: false, skills: ['fixture-skill'] } },
    unused: 'warn',
  },
} satisfies PnpmWorkspace

describe('pnpm 12.24 package maps', () => {
  const {
    testDir,
    writePackageJson,
    writeWorkspaceYaml,
    writeWorkspaceFile,
    readWorkspaceYaml,
    readWorkspaceFile,
  } = createTestWorkspace('pnpm-12.24')

  it('migrates grouped settings and retains the flat aliases for native precedence', async () => {
    const pnpm = {
      ...grouped,
      catalogMode: 'manual',
      catalogPrune: false,
      saveCatalogName: 'other',
      warnUnusedOverrides: true,
    }
    await writePackageJson({ packageManager: `pnpm@${targetVersion}`, pnpm })

    expect(
      (await migratePnpmSettings({ cwd: testDir })).warnings,
    ).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(pnpm)
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  it.each(['pnpm@12.23.0', 'pnpm@12.24.0-rc.1', 'pnpm@^12.24.0', undefined])(
    'retains grouped values without confirmed support for %s',
    async version => {
      await writePackageJson({
        packageManager: version,
        pnpm: { ...grouped, saveExact: true },
      })
      const result = await migratePnpmSettings({
        cwd: testDir,
        compatibility: 'v12',
      })

      expect(result.warnings.join()).toContain('incompatible')
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        saveExact: true,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(grouped)
    },
  )

  it.each([
    { catalog: { entries: {}, mode: 'auto' } },
    { catalog: { entries: {}, mode: dynamicPolicy } },
    { catalog: { entries: { pkg: [] }, defaultSaveTarget: 'default' } },
    { catalog: { entries: {}, defaultSaveTarget: false } },
    { catalog: { entries: {}, unused: 'warn' } },
    { catalog: { entries: {}, unused: dynamicPolicy } },
    { catalog: { entries: {}, other: '1.0.0' } },
    { overrides: { rules: { pkg: ['1.0.0'] } } },
    { overrides: { rules: {}, unused: 'prune' } },
    { overrides: { rules: {}, other: '1.0.0' } },
    { permissions: { rules: { pkg: { skills: 'all' } }, unused: 'ignore' } },
    { permissions: { rules: { pkg: null } } },
    { permissions: { rules: {}, unused: 'prune' } },
    { permissions: { rules: {}, unused: dynamicPolicy } },
    { permissions: { rules: { pkg: { build: true, typo: false } } } },
  ])('retains an invalid section in full %j', async pnpm => {
    await writePackageJson({ pnpm: { ...pnpm, saveExact: true } })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('incompatible')
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual(pnpm)
  })

  it('retains flat maps whose package names match grouped option names', async () => {
    const pnpm = {
      catalog: { entries: '1.0.0', unused: '2.0.0' },
      overrides: { rules: '1.0.0', unused: '2.0.0' },
      permissions: { rules: { build: false }, unused: { skills: false } },
    }
    await writePackageJson({ pnpm })

    expect(
      (await migratePnpmSettings({ cwd: testDir, targetVersion })).warnings,
    ).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(pnpm)
  })

  it('preserves interpolation in grouped policies', async () => {
    const pnpm = {
      catalog: {
        ...grouped.catalog,
        defaultSaveTarget: '$' + '{CATALOG:-default}',
      },
      overrides: { ...grouped.overrides, unused: dynamicPolicy },
    }
    await writePackageJson({ pnpm })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(pnpm)
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  it.each(['11.29.0', '12.23.0'])(
    'keeps an existing grouped catalog intact when %s cannot use it',
    async version => {
      const workspace = stringify({ catalog: grouped.catalog })
      await writeWorkspaceYaml(workspace)
      await writePackageJson({ pnpm: { saveExact: true } })

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow(/catalog/u)
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(
        workspace,
      )
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual({ saveExact: true })
    },
  )

  const multipleParents = { 'parent@>=1>middle@>=2>child': '1.0.0' }

  it.each([
    {
      version: '12.23.0',
      retained: undefined,
      migrated: { overrides: multipleParents },
    },
    {
      version: targetVersion,
      retained: { overrides: multipleParents },
      migrated: {},
    },
  ])(
    'checks multiple override parents on $version',
    async ({ version, retained, migrated }) => {
      await writePackageJson({
        pnpm: { overrides: multipleParents, saveExact: true },
      })
      await migratePnpmSettings({ cwd: testDir, targetVersion: version })
      const { pnpm } = JSON.parse(await readWorkspaceFile('package.json'))

      expect(pnpm).toStrictEqual(retained)
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        saveExact: true,
        ...migrated,
      })
    },
  )

  it.each([
    {
      strategy: 'discard',
      version: '7.0.0',
      unused: 'ignore',
      retained: ['catalog', 'overrides'],
    },
    {
      strategy: 'merge',
      version: '7.0.0',
      unused: 'ignore',
      retained: ['catalog', 'overrides'],
    },
    {
      strategy: 'overwrite',
      version: '6.0.0',
      unused: 'warn',
      retained: [],
    },
  ] as const)(
    'merges flat and grouped maps under $strategy without creating mixed shapes',
    async ({ strategy, version, unused, retained }) => {
      const incoming = {
        catalog: { 'is-number': '6.0.0', other: '1.0.0' },
        overrides: { rules: { 'is-number': '6.0.0' }, unused: 'warn' },
        permissions: { other: { build: false } },
      }
      await writeWorkspaceYaml(stringify(grouped))
      await writePackageJson({
        pnpm: incoming,
        resolutions: { 'yarn-only': '1.0.0' },
      })
      await migratePnpmSettings({
        cwd: testDir,
        targetVersion,
        strategy,
        yarnResolutions: true,
      })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        catalog: {
          ...grouped.catalog,
          entries: { 'is-number': version, other: '1.0.0' },
        },
        overrides: {
          rules: { 'is-number': version, 'yarn-only': '1.0.0' },
          unused,
        },
        permissions: {
          ...grouped.permissions,
          rules: { ...grouped.permissions.rules, other: { build: false } },
        },
      })

      const { pnpm = {}, resolutions } = JSON.parse(
        await readWorkspaceFile('package.json'),
      )

      expect(resolutions).toBeUndefined()
      expect(pnpm).toStrictEqual(
        Object.fromEntries(retained.map(key => [key, incoming[key]])),
      )
    },
  )

  it('retains nested override order when sorting and merging into existing YAML', async () => {
    const rules = { 'pkg@>=1.0.0': '1.0.0', 'pkg@^1.0.0': '2.0.0' }
    await writeWorkspaceYaml(
      stringify({ overrides: { rules, unused: 'ignore' } }),
    )
    await writePackageJson({ pnpm: { overrides: { other: '3.0.0' } } })
    await migratePnpmSettings({ cwd: testDir, targetVersion, sortKeys: true })
    const { overrides } = parse(await readWorkspaceFile('pnpm-workspace.yaml'))

    expect(Object.keys(overrides.rules)).toStrictEqual([
      ...Object.keys(rules),
      'other',
    ])
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  it('writes grouped maps and their relative paths to the assigned include', async () => {
    const include = {
      './config/packages.yaml': [
        'catalog',
        'catalog.defaultSaveTarget',
        'catalog.mode',
        'catalog.unused',
        'overrides',
        'overrides.unused',
        'permissions',
        'permissions.unused',
      ],
    }
    await writeWorkspaceYaml(stringify({ include }))
    await writeWorkspaceFile('config/packages.yaml', '{}\n')
    await writePackageJson({
      pnpm: {
        ...grouped,
        catalog: { ...grouped.catalog, entries: { local: 'file:./local' } },
        overrides: { ...grouped.overrides, rules: { local: 'link:./local' } },
      },
    })

    expect(
      (await migratePnpmSettings({ cwd: testDir, targetVersion })).warnings,
    ).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({ include })

    const fragment = await readWorkspaceFile('config/packages.yaml')

    expect(fragment).toMatch(/^catalog:\n/u)
    expect(parse(fragment)).toStrictEqual({
      ...grouped,
      catalog: { ...grouped.catalog, entries: { local: 'file:../local' } },
      overrides: { ...grouped.overrides, rules: { local: 'link:../local' } },
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  it('refuses a grouped option owned by a different file before writing', async () => {
    const workspace = stringify({
      include: { './config/overrides.yaml': ['overrides.unused'] },
    })
    await writeWorkspaceYaml(workspace)
    await writeWorkspaceFile(
      'config/overrides.yaml',
      'warnUnusedOverrides: true\n',
    )
    await writePackageJson({ pnpm: { overrides: grouped.overrides } })

    await expect(
      migratePnpmSettings({ cwd: testDir, targetVersion }),
    ).rejects.toThrow(/conflicting ownership.*warnUnusedOverrides/u)
    await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(
      workspace,
    )
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual({
      overrides: grouped.overrides,
    })
  })

  it('retains a grouped map in the source when its policy has a read-only owner', async () => {
    const workspace = {
      configDependencies: { '@acme/policy': '1.0.0' },
      include: { '@acme/policy': ['overrides.unused'] },
    }
    const pnpm = { overrides: grouped.overrides }
    await writeWorkspaceYaml(stringify(workspace))
    await writePackageJson({ pnpm })
    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('read-only config dependency')
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(workspace)
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual(pnpm)
  })
})
