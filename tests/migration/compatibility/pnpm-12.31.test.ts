import { describe, expect, it, vi } from 'vitest'
import { parse, stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { PnpmWorkspace } from '../../../src'
import * as fsUtils from '../../../src/utils/fs'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.31.0'
const previousVersion = '12.30.1'
const patch = { path: 'demo.patch', unused: 'prune' } as const
const permissions = {
  rules: { demo: { build: false } },
  unused: 'prune',
} satisfies PnpmWorkspace['permissions']
const pruning = {
  permissions,
  patchedDependencies: { rules: { demo: patch }, unused: 'prune' },
}

describe('pnpm 12.31 workspace settings', () => {
  const {
    testDir,
    writePackageJson,
    writeWorkspaceYaml,
    writeWorkspaceFile,
    readWorkspaceFile,
    readWorkspaceYaml,
  } = createTestWorkspace('pnpm-12.31')
  const remaining = async () =>
    JSON.parse(await readWorkspaceFile('package.json')).pnpm

  it.each([
    { patchedDependencies: { demo: patch } },
    { patchedDependencies: { rules: { demo: 'demo.patch' }, unused: 'prune' } },
    { permissions },
    { skills: { dirs: ['.claude/skills'], gitignore: false } },
  ])('gates %j at 12.31', async pnpm => {
    await writePackageJson({ pnpm: { ...pnpm, saveExact: true } })
    const before = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: previousVersion,
    })

    expect(before.warnings).not.toHaveLength(0)
    await expect(remaining()).resolves.toStrictEqual(pnpm)
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })

    const after = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(after.warnings).toStrictEqual([])
    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...pnpm,
      saveExact: true,
    })
  })

  it.each([
    { strategy: 'discard', selected: 'ignore', retained: pruning },
    { strategy: 'merge', selected: 'ignore', retained: pruning },
    { strategy: 'overwrite', selected: 'prune', retained: undefined },
  ] as const)(
    'applies $strategy to a conflict on the unused policy',
    async ({ strategy, selected, retained }) => {
      await writePackageJson({ pnpm: pruning })
      await writeWorkspaceYaml(
        stringify({
          permissions: { ...permissions, unused: 'ignore' },
          patchedDependencies: {
            rules: { demo: { ...patch, unused: 'ignore' } },
            unused: 'ignore',
          },
        }),
      )
      await migratePnpmSettings({ cwd: testDir, targetVersion, strategy })

      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        permissions: { ...permissions, unused: selected },
        patchedDependencies: {
          rules: { demo: { ...patch, unused: selected } },
          unused: selected,
        },
      })
      await expect(remaining()).resolves.toStrictEqual(retained)
    },
  )

  it('writes nested policies to the local file delegated their maps', async () => {
    const root = { include: { './policy.yaml': ['permissions', 'overrides'] } }
    const pnpm = {
      permissions,
      overrides: { rules: { demo: '1.0.0' }, unused: 'ignore' },
    }
    await writeWorkspaceYaml(stringify(root))
    await writeWorkspaceFile('policy.yaml', '{}\n')
    await writePackageJson({ pnpm })

    await migratePnpmSettings({ cwd: testDir, targetVersion })

    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(root)
    expect(parse(await readWorkspaceFile('policy.yaml'))).toStrictEqual(pnpm)
  })

  it.each([
    { scenario: 'with local settings', rootSettings: {}, packageIncludes: {} },
    {
      scenario: 'with an unavailable config package already delegated patches',
      rootSettings: {
        configDependencies: { 'patch-policy': '1.0.0' },
        patchedDependencies: { existing: 'patches/existing.patch' },
      },
      packageIncludes: { 'patch-policy': ['patchedDependencies'] },
    },
  ])(
    'retries interrupted local policies $scenario',
    async ({ rootSettings, packageIncludes }) => {
      const previousRoot = {
        ...rootSettings,
        include: { ...packageIncludes, './policy.yaml': ['saveExact'] },
      }
      const include = {
        ...packageIncludes,
        './policy.yaml': ['saveExact', 'permissions'],
      }
      const pnpm = { include, permissions }
      const options = {
        cwd: testDir,
        targetVersion,
        strategy: 'overwrite',
      } as const
      await writeWorkspaceYaml(stringify(previousRoot))
      await writeWorkspaceFile('policy.yaml', 'saveExact: true\n')
      await writePackageJson({ pnpm })
      const write = fsUtils.fsWriteFileIfChanged
      const spy = vi
        .spyOn(fsUtils, 'fsWriteFileIfChanged')
        .mockImplementationOnce(write)
        .mockRejectedValueOnce(new Error('root write failed'))
      try {
        await expect(migratePnpmSettings(options)).rejects.toThrow(
          'root write failed',
        )
        await expect(readWorkspaceYaml()).resolves.toStrictEqual(previousRoot)
        await expect(remaining()).resolves.toStrictEqual(pnpm)
        expect(parse(await readWorkspaceFile('policy.yaml'))).toStrictEqual({
          permissions,
          saveExact: true,
        })
      } finally {
        spy.mockRestore()
      }

      const recovered = await migratePnpmSettings(options)

      expect(
        recovered.settingsChanges.map(change => change.key).sort(),
      ).toStrictEqual(['include', 'permissions'])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        ...rootSettings,
        include,
      })
      await expect(remaining()).resolves.toBeUndefined()
      expect(parse(await readWorkspaceFile('policy.yaml'))).toStrictEqual({
        permissions,
        saveExact: true,
      })
    },
  )

  it('retains interrupted writes until a newly delegated patch package is available', async () => {
    const original = {
      include: { './policy.yaml': ['saveExact'] },
      patchedDependencies: { existing: 'patches/existing.patch' },
    }
    const pnpm = {
      configDependencies: { 'patch-policy': '1.0.0' },
      include: {
        './policy.yaml': ['saveExact', 'permissions'],
        'patch-policy': ['patchedDependencies'],
      },
      permissions,
    }
    const options = {
      cwd: testDir,
      targetVersion,
      strategy: 'overwrite',
    } as const
    const policy = stringify({ saveExact: true, permissions })
    await writeWorkspaceYaml(stringify(original))
    await writeWorkspaceFile('policy.yaml', policy)
    await writePackageJson({ pnpm })

    await expect(migratePnpmSettings(options)).rejects.toThrow(
      /Install the declared config dependency/u,
    )
    await expect(readWorkspaceYaml()).resolves.toStrictEqual(original)
    await expect(readWorkspaceFile('policy.yaml')).resolves.toBe(policy)
    await expect(remaining()).resolves.toStrictEqual(pnpm)

    const directory = 'node_modules/.pnpm-config/patch-policy'
    await writeWorkspaceFile(
      `${directory}/package.json`,
      JSON.stringify({ version: '1.0.0', pnpm: { config: 'policy.yaml' } }),
    )
    await writeWorkspaceFile(`${directory}/policy.yaml`, '{}\n')
    const recovered = await migratePnpmSettings(options)

    expect(recovered.settingsChanges.map(change => change.key)).not.toContain(
      'saveExact',
    )
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...original,
      include: pnpm.include,
      configDependencies: pnpm.configDependencies,
    })
    await expect(readWorkspaceFile('policy.yaml')).resolves.toBe(policy)
    await expect(remaining()).resolves.toBeUndefined()
  })

  it.each([
    {
      source: './policy.yaml',
      settings: {
        patchedDependencies: {
          rules: { demo: 'demo.patch' },
          unused: 'ignore',
        },
      },
      selector: 'patchedDependencies',
      version: targetVersion,
    },
    {
      source: './policy.yaml',
      settings: { warnUnusedOverrides: false },
      selector: 'overrides',
      version: targetVersion,
    },
    {
      source: './policy.yaml',
      settings: { permissions: { ...permissions, unused: 'ignore' } },
      selector: 'permissions',
      version: previousVersion,
    },
    {
      source: 'policy',
      settings: { overrides: { rules: { demo: '1.0.0' }, unused: 'ignore' } },
      selector: 'overrides',
      version: targetVersion,
    },
    {
      source: 'policy',
      settings: { allowUnusedPatches: true },
      selector: 'patchedDependencies',
      version: targetVersion,
    },
  ])(
    'keeps $selector delegation separate for $source in pnpm $version',
    async ({ source, settings, selector, version }) => {
      const directory = 'node_modules/.pnpm-config/policy'
      const root = stringify({
        include: { [source]: [selector] },
        configDependencies: { policy: '1.0.0' },
      })
      const pnpm = { saveExact: true }
      await writeWorkspaceYaml(root)
      await writePackageJson({ pnpm })
      await writeWorkspaceFile(
        `${directory}/package.json`,
        JSON.stringify({ version: '1.0.0', pnpm: { config: 'policy.yaml' } }),
      )
      const saved = stringify(settings)
      await writeWorkspaceFile('policy.yaml', saved)
      await writeWorkspaceFile(`${directory}/policy.yaml`, saved)

      await expect(
        migratePnpmSettings({ cwd: testDir, targetVersion: version }),
      ).rejects.toThrow(/undelegated setting/u)
      await expect(remaining()).resolves.toStrictEqual(pnpm)
      await expect(readWorkspaceFile('pnpm-workspace.yaml')).resolves.toBe(root)
      await expect(readWorkspaceFile('policy.yaml')).resolves.toBe(saved)
      await expect(readWorkspaceFile(`${directory}/policy.yaml`)).resolves.toBe(
        saved,
      )
    },
  )

  it('keeps package patch policies scoped and skips non-empty package skill directories', async () => {
    const directory = 'node_modules/.pnpm-config/policy'
    const saved = stringify({
      patchedDependencies: { rules: { demo: 'demo.patch' }, unused: 'ignore' },
      skills: { dirs: ['.claude/skills'], gitignore: false },
    })
    await writeWorkspaceFile(
      `${directory}/package.json`,
      JSON.stringify({ version: '1.0.0', pnpm: { config: 'policy.yaml' } }),
    )
    await writeWorkspaceFile(`${directory}/policy.yaml`, saved)
    await writeWorkspaceFile(`${directory}/demo.patch`, '')
    const root = {
      include: { policy: ['patchedDependencies', 'skills'] },
      configDependencies: { policy: '1.0.0' },
    }
    await writeWorkspaceYaml(stringify(root))
    const pnpm = {
      allowUnusedPatches: false,
      patchedDependencies: { other: 'other.patch' },
    }
    await writePackageJson({ pnpm })

    const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

    expect(result.warnings).toStrictEqual([])
    await expect(remaining()).resolves.toBeUndefined()
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      ...root,
      ...pnpm,
    })
    await expect(readWorkspaceFile(`${directory}/policy.yaml`)).resolves.toBe(
      saved,
    )
  })
})
