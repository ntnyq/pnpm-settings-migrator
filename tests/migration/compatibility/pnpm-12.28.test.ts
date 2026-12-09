import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { PnpmWorkspace } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.28.0'
const versioning = {
  changelog: { storage: 'registry' },
  includePrivatePackages: true,
  publishedPrivatePackages: ['@example/tool', './packages/cli'],
} satisfies PnpmWorkspace['versioning']

describe('pnpm 12.28 published private packages', () => {
  const {
    testDir,
    readWorkspaceFile,
    readWorkspaceYaml,
    writePackageJson,
    writeWorkspaceYaml,
  } = createTestWorkspace('pnpm-12.28')

  it.each([
    { publishedPrivatePackages: versioning.publishedPrivatePackages },
    { publishedPrivatePackages: [] },
  ])(
    'migrates a supported package list %j and cleans the source',
    async ({ publishedPrivatePackages }) => {
      const manifest = { packageManager: `pnpm@${targetVersion}` }
      const settings = {
        versioning: { ...versioning, publishedPrivatePackages },
      }
      await writePackageJson({ ...manifest, pnpm: settings })

      expect(
        (await migratePnpmSettings({ cwd: testDir })).warnings,
      ).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual(settings)
      expect(JSON.parse(await readWorkspaceFile('package.json'))).toStrictEqual(
        manifest,
      )
    },
  )

  it.each([
    'pnpm@12.27.0',
    'pnpm@11.29.0',
    'pnpm@^12.28.0',
    'pnpm@12.28.0-rc.1',
    'pnpm@13.0.0',
    undefined,
  ])('keeps the complete versioning section for %s', async packageManager => {
    await writePackageJson({
      packageManager,
      pnpm: { versioning, saveExact: true },
    })

    const result = await migratePnpmSettings({ cwd: testDir })

    expect(result.warnings.join()).toContain('versioning')
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual({
      versioning,
    })
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
  })

  it.each([
    { publishedPrivatePackages: null },
    { publishedPrivatePackages: 'cli' },
    { publishedPrivatePackages: { cli: true } },
    { publishedPrivatePackages: ['cli', null] },
    { publishedPrivatePackages: ['cli', 42] },
    { unknownSibling: true },
  ])('keeps an invalid versioning section %j', async invalid => {
    const settings = { versioning: { ...versioning, ...invalid } }
    await writePackageJson({ pnpm: { ...settings, saveExact: true } })

    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings.join()).toContain('versioning')
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual(settings)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
  })

  it.each([
    { version: '12.27.0', existing: versioning },
    { version: targetVersion, existing: { publishedPrivatePackages: null } },
  ])(
    'rejects incompatible existing workspace settings for $version',
    async ({ version, existing }) => {
      const yaml = stringify({ versioning: existing })
      const manifest = { pnpm: { saveExact: true } }
      await writeWorkspaceYaml(yaml)
      await writePackageJson(manifest)

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow('versioning')
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
      expect(JSON.parse(await readWorkspaceFile('package.json'))).toStrictEqual(
        manifest,
      )
    },
  )

  it.each([
    { strategy: 'discard', list: ['existing'], remaining: { versioning } },
    {
      strategy: 'merge',
      list: ['existing', ...versioning.publishedPrivatePackages],
      remaining: undefined,
    },
    {
      strategy: 'overwrite',
      list: versioning.publishedPrivatePackages,
      remaining: undefined,
    },
  ] as const)(
    'uses $strategy for conflicting package lists',
    async ({ strategy, list, remaining }) => {
      await writeWorkspaceYaml(
        stringify({
          versioning: {
            ignore: ['ignored'],
            publishedPrivatePackages: ['existing'],
          },
        }),
      )
      await writePackageJson({ pnpm: { versioning } })

      expect(
        (await migratePnpmSettings({ cwd: testDir, targetVersion, strategy }))
          .warnings,
      ).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        versioning: {
          ...versioning,
          ignore: ['ignored'],
          publishedPrivatePackages: list,
        },
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(remaining)
    },
  )
})
