import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type {
  MergeStrategy,
  PnpmReleaseToolEntry,
  PnpmWorkspace,
} from '../../../src'
import { createTestWorkspace } from '../../helpers'

const repository = 'acme/tool'
const command = { name: 'tool', src: 'dist/tool' }
const windows = { goos: 'windows', goarch: 'amd64', format: 'zip' } as const
const ghReleaseTools = {
  [repository]: {
    version_prefix: 'tool-',
    asset: 'tool-{{.Version}}-{{.Arch}}-{{.OS}}',
    format: 'tgz',
    append_ext: true,
    complete_windows_ext: null,
    supported_envs: ['linux', 'darwin/arm64', 'windows/amd64'],
    files: [command],
    replacements: { amd64: 'x86_64' },
    overrides: [windows],
  },
} satisfies PnpmWorkspace['ghReleaseTools']

describe('pnpm 12.27 GitHub release tools', () => {
  const {
    testDir,
    writePackageJson,
    writeNpmrc,
    writeWorkspaceYaml,
    readWorkspaceFile,
    readWorkspaceYaml,
  } = createTestWorkspace('pnpm-12.27')

  it('migrates the full structured declaration and preserves template spelling', async () => {
    await writePackageJson({
      packageManager: 'pnpm@12.27.0',
      pnpm: { ghReleaseTools },
    })
    const result = await migratePnpmSettings({ cwd: testDir })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({ ghReleaseTools })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  const uncertainTargets = [
    '11.29.0',
    '12.26.0',
    '12.27.0-rc.1',
    '^12.27.0',
    '13.0.0',
  ].map(version => ({ version, packageManager: `pnpm@${version}` }))

  it.each([
    ...uncertainTargets,
    { version: 'unspecified', packageManager: undefined },
  ])(
    'keeps tool declarations in their source on $version',
    async ({ packageManager }) => {
      await writePackageJson({
        packageManager,
        pnpm: { ghReleaseTools, saveExact: true },
      })
      const result = await migratePnpmSettings({ cwd: testDir })

      expect(result.warnings.join()).toContain('incompatible')
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        saveExact: true,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual({ ghReleaseTools })
    },
  )

  it.each([
    null,
    {},
    {
      [repository]: {
        asset: null,
        files: [],
        supported_envs: null,
        overrides: [{}],
      },
    },
  ])('preserves optional declarations and empty lists (%j)', async tools => {
    await writePackageJson({ pnpm: { ghReleaseTools: tools } })
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.27.0',
    })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ghReleaseTools: tools,
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toBeUndefined()
  })

  it.each([
    [],
    'acme/tool',
    { 'https://github.com/acme/tool': {} },
    { 'acme/.hidden': {} },
    { [repository]: null },
    { [repository]: { url: 'https://example.org/archive' } },
    { [repository]: { versionPrefix: 'tool-' } },
    { [repository]: { supported_envs: 'linux' } },
    { [repository]: { format: 'rar' } },
    { [repository]: { append_ext: 'false' } },
    { [repository]: { files: [{ src: 'bin/tool' }] } },
    { [repository]: { files: [{ ...command, executable: true }] } },
    { [repository]: { overrides: [null] } },
    { [repository]: { overrides: [{ goos: 'macos' }] } },
    { [repository]: { overrides: [{ goarch: 'x64' }] } },
    { [repository]: { overrides: [{ repo_name: 'other' }] } },
    { [repository]: { overrides: [{ replacements: { amd64: false } }] } },
  ])('retains the complete invalid source map (%j)', async tools => {
    await writePackageJson({ pnpm: { ghReleaseTools: tools, saveExact: true } })
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.27.0',
    })

    expect(result.warnings.join()).toContain('incompatible')
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual({ ghReleaseTools: tools })
  })

  it('keeps scalar .npmrc declarations while migrating an unrelated field', async () => {
    const retained = 'gh-release-tools=acme/tool\n'
    await writeNpmrc(`${retained}save-exact=true\n`)
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.27.0',
    })

    expect(result.warnings.join()).toContain('incompatible')
    await expect(readWorkspaceFile('.npmrc')).resolves.toBe(retained)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
  })

  const url = 'https://example.org/'
  const aliasCases = [
    { version: '12.26.0', prefix: 'gh-release', accepted: true },
    { version: '12.27.0', prefix: 'gh-release', accepted: false },
    { version: '12.27.0', prefix: 'Gh-release', accepted: true },
  ].map(({ version, prefix, accepted }) => {
    const registries = { [url]: { prefix } }
    const declarations = { namedRegistries: { [prefix]: url }, registries }
    return {
      version,
      prefix,
      declarations,
      expected: accepted
        ? { saveExact: true, registries }
        : { saveExact: true },
      retained: accepted ? undefined : declarations,
      accepted,
    }
  })

  it.each(aliasCases)(
    'checks the registry prefix $prefix on $version',
    async ({ version, declarations, expected, retained, accepted }) => {
      await writePackageJson({ pnpm: { ...declarations, saveExact: true } })
      const result = await migratePnpmSettings({
        cwd: testDir,
        targetVersion: version,
        replaceDeprecated: true,
      })

      expect(result.warnings.length > 0).toBe(!accepted)
      await expect(readWorkspaceYaml()).resolves.toStrictEqual(expected)
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )

  it.each([
    { version: '12.26.0', settings: { ghReleaseTools } },
    {
      version: '12.27.0',
      settings: {
        ghReleaseTools: { [repository]: { files: [{ name: false }] } },
      },
    },
    {
      version: '12.27.0',
      settings: { registries: { [url]: { prefix: 'gh-release' } } },
    },
  ])(
    'rejects incompatible existing workspace settings on $version',
    async ({ version, settings }) => {
      const yaml = stringify(settings)
      await writeWorkspaceYaml(yaml)
      await writeNpmrc('save-exact=true\n')

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow('pnpm-workspace.yaml is incompatible')
      await expect(readWorkspaceFile('.npmrc')).resolves.toBe(
        'save-exact=true\n',
      )
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
    },
  )

  const alternative = { ...command, src: 'other/tool' }
  const linux = { goos: 'linux', format: 'tgz' } as const
  const broadOverride = { format: 'raw' } as const
  const initial = {
    files: [command, alternative],
    overrides: [linux, broadOverride],
  }
  const incoming = {
    files: [alternative, command],
    overrides: [broadOverride, linux],
  }
  const mergeCases = [
    {
      strategy: 'discard',
      expected: initial,
      retained: { ghReleaseTools: { [repository]: incoming } },
    },
    {
      strategy: 'merge',
      expected: {
        files: [command, alternative, command],
        overrides: [linux, broadOverride, linux],
      },
      retained: undefined,
    },
    { strategy: 'overwrite', expected: incoming, retained: undefined },
  ] satisfies {
    strategy: MergeStrategy
    expected: PnpmReleaseToolEntry
    retained: unknown
  }[]

  it.each(mergeCases)(
    'maintains ordered release tool lists with $strategy',
    async ({ strategy, expected, retained }) => {
      await writeWorkspaceYaml(
        stringify({ ghReleaseTools: { [repository]: initial } }),
      )
      await writePackageJson({
        pnpm: { ghReleaseTools: { [repository]: incoming } },
      })
      await migratePnpmSettings({
        cwd: testDir,
        targetVersion: '12.27.0',
        strategy,
      })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        ghReleaseTools: { [repository]: expected },
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toStrictEqual(retained)
    },
  )

  it('retains an empty platform filter when merge keeps existing platforms', async () => {
    const emptyFilter = { [repository]: { supported_envs: [] } }
    const existing = {
      ghReleaseTools: { [repository]: { supported_envs: ['linux'] } },
    }
    await writeWorkspaceYaml(stringify(existing))
    await writePackageJson({ pnpm: { ghReleaseTools: emptyFilter } })
    await migratePnpmSettings({ cwd: testDir, targetVersion: '12.27.0' })

    await expect(readWorkspaceYaml()).resolves.toStrictEqual(existing)
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual({ ghReleaseTools: emptyFilter })
  })
})
