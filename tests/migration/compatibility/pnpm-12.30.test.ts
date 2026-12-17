import { describe, expect, it } from 'vitest'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { PnpmWorkspace } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.30.0'
const detail = {
  path: 'patches/foo.patch',
  fixes: ['GHSA-xxxx-yyyy-zzzz'],
  unused: 'ignore',
} as const
const settings = {
  patchedDependencies: {
    unused: 'warn',
    rules: {
      '@org/foo@v1.2.3': { ...detail, fixes: [...detail.fixes] },
      'other@1.2+build': 'patches/other.patch',
    },
  },
  skills: { dirs: [], gitignore: false },
} satisfies PnpmWorkspace

describe('pnpm 12.30 patch and skill settings', () => {
  const {
    testDir,
    writePackageJson,
    writeWorkspaceYaml,
    readWorkspaceFile,
    readWorkspaceYaml,
    writeWorkspaceFile,
    writeNpmrc,
  } = createTestWorkspace('pnpm-12.30')
  const migrate = () => migratePnpmSettings({ cwd: testDir, targetVersion })
  const remaining = async () =>
    JSON.parse(await readWorkspaceFile('package.json')).pnpm

  it.each([
    { ...settings, allowUnusedPatches: false },
    {
      allowBuilds: { 'foo@1.0.0(bar@1.0.0)': true },
      permissions: {
        rules: {
          '@org/foo@1.2.3(patch_hash=abc)(bar@2.0.0)': { build: false },
        },
      },
    },
    { patchedDependencies: { rules: detail, unused: 'unused.patch' } },
    {
      patchedDependencies: {
        foo: { path: 'foo.patch', unused: null, fixes: null },
      },
      skills: { gitignore: null },
    },
    {
      patchedDependencies: {
        rules: { path: 'path.patch', unused: 'unused.patch' },
        unused: 'error',
      },
    },
    {
      patchedDependencies: {
        'a@v1.2.3+one': 'one.patch',
        'a@1.2.3+two': 'two.patch',
      },
    },
    {
      minimumReleaseAgeExclude: ['foo@v1.2.3 || 2.0.0+build'],
      permissions: { 'foo@file:lib.tgz': { build: true } },
    },
  ])('migrates complete compatible values %j', async pnpm => {
    await writePackageJson({ packageManager: 'pnpm@12.30.0', pnpm })
    const result = await migratePnpmSettings({ cwd: testDir })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(pnpm)
    await expect(remaining()).resolves.toBeUndefined()
    expect((await migrate()).changedFiles).toStrictEqual([])
  })

  it.each([
    'pnpm@12.29.0',
    'pnpm@11.29.1',
    'pnpm@^12.30.0',
    'pnpm@12.30.0-rc.1',
    undefined,
  ])('does not assume the new shapes for %s', async packageManager => {
    await writePackageJson({
      packageManager,
      pnpm: { ...settings, saveExact: true },
    })
    const result = await migratePnpmSettings({ cwd: testDir })

    expect(result.warnings.length).toBeGreaterThan(0)
    await expect(remaining()).resolves.toStrictEqual(settings)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
  })

  it('keeps the previous project and version rules on 12.29.0', async () => {
    const pnpm = {
      skills: { dirs: ['.agents/skills'] },
      minimumReleaseAgeExclude: ['foo@01.2.3'],
      patchedDependencies: { 'foo@x.1.0': 'foo.patch' },
    }
    await writePackageJson({ pnpm })
    await migratePnpmSettings({ cwd: testDir, targetVersion: '12.29.0' })

    await expect(readWorkspaceYaml()).resolves.toStrictEqual(pnpm)
    await expect(remaining()).resolves.toBeUndefined()
  })

  it.each([
    { patchedDependencies: { rules: { foo: detail }, extra: 'bar.patch' } },
    { patchedDependencies: { unused: 'warn' } },
    { patchedDependencies: { rules: {}, unused: 'fail' } },
    { patchedDependencies: { foo: { fixes: [] } } },
    { patchedDependencies: { foo: { ...detail, fixes: ['ok', false] } } },
    { patchedDependencies: { foo: { ...detail, extra: 1 } } },
    { patchedDependencies: { foo: { ...detail, unused: false } } },
    { patchedDependencies: { 'foo@x.1.0': 'a.patch' } },
    { patchedDependencies: { 'foo@01.02.03': 'a.patch' } },
    { patchedDependencies: { 'foo@1.0.0': detail, 'foo@v1.0.0': 'b.patch' } },
    { skills: { dirs: ['.agents/skills'], gitignore: false } },
    { skills: { gitignore: 'false' } },
    { trustPolicyExclude: ['foo@1.2.3 || 2.0.0-01'] },
    { minimumReleaseAgeExclude: ['@org/foo@01.2.3'] },
    { bootConfig: { trustPolicyExclude: ['foo@1.2.3alpha'] } },
    { sideEffectsCache: { exclude: ['foo@01.2.3'] } },
    { allowBuilds: { 'foo@1.2.3alpha': true } },
    { allowBuilds: { 'foo@01.2.3(patch_hash=abc)': true } },
    { permissions: { 'foo@1.0.0(bar@2.0.0': { build: true } } },
    { permissions: { rules: { 'foo@01.2.3': { build: true } } } },
  ])(
    'preserves incompatible source values %j and rejects them in existing YAML',
    async pnpm => {
      await writePackageJson({ pnpm: { ...pnpm, saveExact: true } })

      expect((await migrate()).warnings.join()).toContain('incompatible')
      await expect(remaining()).resolves.toStrictEqual(pnpm)
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        saveExact: true,
      })

      const yaml = stringify(pnpm)
      await writeWorkspaceYaml(yaml)
      await writeNpmrc('save-prefix=~\n')

      await expect(migrate()).rejects.toThrow(
        'pnpm-workspace.yaml is incompatible',
      )
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
      await expect(readWorkspaceFile('.npmrc')).resolves.toBe('save-prefix=~\n')
    },
  )

  const before = { path: 'before.patch', unused: 'error' }
  const incoming = { patchedDependencies: { foo: detail, bar: 'bar.patch' } }

  it.each([
    { strategy: 'discard', expected: before, retained: incoming },
    { strategy: 'merge', expected: before, retained: incoming },
    { strategy: 'overwrite', expected: detail, retained: undefined },
  ] as const)(
    'keeps patch metadata with the selected file on $strategy',
    async ({ strategy, expected, retained }) => {
      const pnpm = incoming
      await writeWorkspaceYaml(
        stringify({
          patchedDependencies: { rules: { foo: before }, unused: 'warn' },
        }),
      )
      await writePackageJson({ pnpm })
      await migratePnpmSettings({ cwd: testDir, targetVersion, strategy })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        patchedDependencies: {
          rules: { foo: expected, bar: 'bar.patch' },
          unused: 'warn',
        },
      })
      await expect(remaining()).resolves.toStrictEqual(retained)
    },
  )

  it('rebases only patch paths in a local include and keeps the package file read-only', async () => {
    const directory = 'node_modules/.pnpm-config/policy'
    const packageYaml = stringify({
      patchedDependencies: {
        rules: { '@org/foo@v1.2.3': { ...detail, path: '../foo.patch' } },
        unused: 'error',
      },
    })
    await writeWorkspaceFile(
      `${directory}/package.json`,
      JSON.stringify({
        version: '1.0.0',
        pnpm: { config: 'conf/policy.yaml' },
      }),
    )
    await writeWorkspaceFile(`${directory}/foo.patch`, '')
    await writeWorkspaceFile(`${directory}/conf/policy.yaml`, packageYaml)
    const slots = ['patchedDependencies', 'patchedDependencies.unused']
    const root = {
      include: { policy: slots, './conf/local.yaml': slots },
      configDependencies: { policy: '1.0.0' },
    }
    await writeWorkspaceYaml(stringify(root))
    await writeWorkspaceFile('conf/local.yaml', '{}\n')
    await writePackageJson({
      pnpm: { patchedDependencies: settings.patchedDependencies },
    })
    await migrate()

    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(root)
    expect(parse(await readWorkspaceFile('conf/local.yaml'))).toStrictEqual({
      patchedDependencies: {
        rules: {
          '@org/foo@v1.2.3': { ...detail, path: '../patches/foo.patch' },
          'other@1.2+build': '../patches/other.patch',
        },
        unused: 'warn',
      },
    })
    await expect(
      readWorkspaceFile(`${directory}/conf/policy.yaml`),
    ).resolves.toBe(packageYaml)
    expect((await migrate()).changedFiles).toStrictEqual([])
  })

  it.each([
    { selector: 'patchedDependencies', version: '12.29.0' },
    { selector: 'patchedDependencies.unused', version: '12.29.0' },
  ])(
    'rejects package delegation of $selector before 12.30',
    async ({ selector, version }) => {
      const include = { policy: [selector] }
      const yaml = stringify({
        include,
        configDependencies: { policy: '1.0.0' },
      })
      await writeWorkspaceYaml(yaml)
      await writePackageJson({ pnpm: { saveExact: true } })

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow(/include|incompatible/iu)
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
      await expect(remaining()).resolves.toStrictEqual({ saveExact: true })
    },
  )

  it.each([
    { path: '../outside.patch', error: /inside its config dependency/u },
    { path: '~/foo.patch', error: /relative to its config dependency/u },
    { path: 'foo.patch', error: /conflicting or invalid version selectors/u },
  ])(
    'checks shared package patches before any writes for $path',
    async ({ path, error }) => {
      const directory = 'node_modules/.pnpm-config/policy'
      const include = { policy: ['patchedDependencies'] }
      const yaml = stringify({
        include,
        configDependencies: { policy: '1.0.0' },
      })
      const pnpm = { patchedDependencies: { 'foo@1.2.3': 'local.patch' } }
      await writeWorkspaceYaml(yaml)
      await writePackageJson({ pnpm })
      await writeWorkspaceFile(
        `${directory}/package.json`,
        JSON.stringify({ version: '1.0.0', pnpm: { config: 'policy.yaml' } }),
      )
      await writeWorkspaceFile(`${directory}/foo.patch`, '')
      await writeWorkspaceFile('node_modules/.pnpm-config/outside.patch', '')
      await writeWorkspaceFile(
        `${directory}/policy.yaml`,
        stringify({ patchedDependencies: { 'foo@v1.2.3': path } }),
      )

      await expect(migrate()).rejects.toThrow(error)
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(yaml)
      await expect(remaining()).resolves.toStrictEqual(pnpm)
    },
  )
})
