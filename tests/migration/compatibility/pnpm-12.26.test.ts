import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { MergeStrategy, PnpmWorkspace } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const exclusion = '@example/tool-*@1.0.0 || 2.0.0'
const supportedArchitectures = {
  resolve: ['linux-x64', 'darwin-arm64'],
  fetch: ['linux-amd64-gnu'],
  required: ['aarch64-apple-darwin'],
}
const sideEffectsCache = {
  write: false,
  key: { env: ['BUILD_TARGET'], excludeNodeVersion: true },
}
const newSettings = {
  supportedArchitectures,
  sideEffectsCache,
  trustPolicyExclude: [exclusion],
  bootConfig: { minimumReleaseAgeExclude: [exclusion] },
} satisfies PnpmWorkspace

describe('pnpm 12.26 settings', () => {
  const {
    testDir,
    writePackageJson,
    writeNpmrc,
    writeWorkspaceYaml,
    readWorkspaceFile,
    readWorkspaceYaml,
  } = createTestWorkspace('pnpm-12.26')

  const exclusionLine = `minimum-release-age-exclude=${exclusion}\n`

  it('migrates and cleans up supported source settings on 12.26.0', async () => {
    await writePackageJson({
      packageManager: 'pnpm@12.26.0',
      pnpm: newSettings,
    })
    await writeNpmrc(`${exclusionLine}save-exact=true\n`)
    const result = await migratePnpmSettings({ cwd: testDir })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...newSettings,
      saveExact: true,
      minimumReleaseAgeExclude: [exclusion],
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
    await expect(readWorkspaceFile('.npmrc')).rejects.toMatchObject({
      code: 'ENOENT',
    })
  })

  const unsupportedTargets = [
    '11.29.0',
    '12.25.1',
    '12.26.0-rc.1',
    '^12.26.0',
  ].map(version => ({ version, packageManager: `pnpm@${version}` }))

  it.each([
    ...unsupportedTargets,
    { version: 'unspecified', packageManager: undefined },
  ])(
    'keeps release-specific settings in their sources on $version',
    async ({ packageManager }) => {
      await writePackageJson({ packageManager, pnpm: newSettings })
      await writeNpmrc(`${exclusionLine}save-exact=true\n`)
      const result = await migratePnpmSettings({ cwd: testDir })

      expect(result.warnings.join()).toContain('incompatible')
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        saveExact: true,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(newSettings)
      await expect(readWorkspaceFile('.npmrc')).resolves.toBe(exclusionLine)
    },
  )

  it.each([
    { supportedArchitectures: { resolve: [], fetch: ['current'] } },
    {
      supportedArchitectures: {
        resolve: ['linux-x64'],
        required: ['linux-x64-musl'],
      },
    },
    {
      supportedArchitectures: {
        resolve: ['linux-x64'],
        fetch: ['linux-x64-node127'],
      },
    },
    { supportedArchitectures: { required: ['darwin-arm64'], os: ['darwin'] } },
    { supportedArchitectures: { fetch: ['unknown-platform'] } },
    { supportedArchitectures: { resolve: ['current'], fetc: ['current'] } },
    { sideEffectsCache: { read: false, key: { env: [true] } } },
    { sideEffectsCache: { key: { env: { '@example/*': ['TARGET'] } } } },
    { sideEffectsCache: { key: { excludeNodeVersion: 'true' } } },
    { sideEffectsCache: { key: { excludeNodeVer: true } } },
    { sideEffectsCache: { key: { env: ['NODE_OPTIONS'] } } },
    { sideEffectsCache: { key: {}, remote: { privateKey: 'machine-only' } } },
    { sideEffectsCache: { write: true, exclude: ['tool-*@1.0.0'] } },
    { minimumReleaseAgeExclude: ['@scope*/tool-*@1.0.0'] },
    { minimumReleaseAgeExclude: exclusion },
    { trustPolicyExclude: [exclusion, false] },
    { trustPolicyExclude: ['@example/tool-?@^1.0.0'] },
  ])('keeps an invalid setting intact in its source (%j)', async setting => {
    await writePackageJson({ pnpm: { ...setting, saveExact: true } })
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.26.0',
    })

    expect(result.warnings.join()).toContain('incompatible')
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual(setting)
  })

  it.each([
    { version: '12.25.1', settings: newSettings },
    {
      version: '12.26.0',
      settings: {
        supportedArchitectures: {
          resolve: ['linux-x64'],
          fetch: ['darwin-arm64'],
        },
      },
    },
    {
      version: '12.26.0',
      settings: { sideEffectsCache: { key: { env: ['npm_package_name'] } } },
    },
    {
      version: '12.26.0',
      settings: { registries: { 'https://example.org/': { prefix: 'aqua' } } },
    },
  ])(
    'rejects incompatible workspace YAML before writes on $version (%j)',
    async ({ version, settings }) => {
      const yaml = stringify(settings)
      await writeWorkspaceYaml(yaml)
      await writeNpmrc('save-exact=true\n')

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow('pnpm-workspace.yaml is incompatible')
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
      await expect(readWorkspaceFile('.npmrc')).resolves.toBe(
        'save-exact=true\n',
      )
    },
  )

  const url = 'https://example.org/'
  const aliasCases = [
    { version: '12.25.1', prefix: 'aqua', supported: true },
    { version: '12.26.0', prefix: 'aqua', supported: false },
    { version: '12.26.0', prefix: 'Aqua', supported: true },
  ].map(({ version, prefix, supported }) => {
    const registries = { [url]: { prefix } }
    const declarations = { namedRegistries: { [prefix]: url }, registries }
    return {
      version,
      prefix,
      supported,
      declarations,
      expected: supported
        ? { saveExact: true, registries }
        : { saveExact: true },
      retained: supported ? undefined : declarations,
    }
  })

  it.each(aliasCases)(
    'checks reserved aliases at $version ($prefix)',
    async ({ version, supported, declarations, expected, retained }) => {
      await writePackageJson({ pnpm: { ...declarations, saveExact: true } })
      const result = await migratePnpmSettings({
        cwd: testDir,
        targetVersion: version,
        replaceDeprecated: true,
      })

      expect(result.warnings.length > 0).toBe(!supported)
      await expect(readWorkspaceYaml()).resolves.toStrictEqual(expected)
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )

  const existing = { key: { env: ['EXISTING'], excludeNodeVersion: false } }
  const cacheCases = [
    {
      strategy: 'discard',
      expected: { ...existing, write: false },
      retained: { sideEffectsCache },
    },
    {
      strategy: 'merge',
      expected: {
        write: false,
        key: { env: ['EXISTING', 'BUILD_TARGET'], excludeNodeVersion: false },
      },
      retained: { sideEffectsCache },
    },
    { strategy: 'overwrite', expected: sideEffectsCache, retained: undefined },
  ] satisfies {
    strategy: MergeStrategy
    expected: unknown
    retained: unknown
  }[]

  it.each(cacheCases)(
    'keeps conflicting cache key values according to $strategy',
    async ({ strategy, expected, retained }) => {
      await writeWorkspaceYaml(stringify({ sideEffectsCache: existing }))
      await writePackageJson({ pnpm: { sideEffectsCache } })
      const result = await migratePnpmSettings({
        cwd: testDir,
        targetVersion: '12.26.0',
        strategy,
      })

      expect(result.warnings).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        sideEffectsCache: expected,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )

  const axes = { os: ['linux'], cpu: ['x64'] }
  const architectureCases = [
    {
      strategy: 'discard',
      expected: axes,
      retained: { supportedArchitectures },
    },
    { strategy: 'merge', expected: axes, retained: { supportedArchitectures } },
    {
      strategy: 'overwrite',
      expected: supportedArchitectures,
      retained: undefined,
    },
  ] satisfies {
    strategy: MergeStrategy
    expected: unknown
    retained: unknown
  }[]

  it.each(architectureCases)(
    'chooses one architecture mapping form with $strategy',
    async ({ strategy, expected, retained }) => {
      await writeWorkspaceYaml(stringify({ supportedArchitectures: axes }))
      await writePackageJson({ pnpm: { supportedArchitectures } })
      const result = await migratePnpmSettings({
        cwd: testDir,
        targetVersion: '12.26.0',
        strategy,
      })

      expect(result.warnings).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        supportedArchitectures: expected,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )

  it.each([
    {
      version: '12.25.1',
      expected: { minimumReleaseAgeExclude: ['tool-?@1.0.0'], saveExact: true },
      retained: undefined,
    },
    {
      version: '12.26.0',
      expected: { saveExact: true },
      retained: { minimumReleaseAgeExclude: ['tool-?@1.0.0'] },
    },
  ])(
    'applies the new literal-scope requirement to question marks on $version',
    async ({ version, expected, retained }) => {
      await writePackageJson({
        pnpm: { minimumReleaseAgeExclude: ['tool-?@1.0.0'], saveExact: true },
      })
      await migratePnpmSettings({ cwd: testDir, targetVersion: version })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual(expected)
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )
})
