import { describe, expect, it } from 'vitest'
import { migratePnpmSettings } from '../../../src'
import { createTestWorkspace } from '../../helpers'

describe('pnpm 12.25 hoisting limits', () => {
  const {
    testDir,
    writePackageJson,
    writeNpmrc,
    readWorkspaceYaml,
    readWorkspaceFile,
  } = createTestWorkspace('pnpm-12.25')

  const nodeLinker = { type: 'hoisted', hoistingLimits: 'projects' }
  const npmrc = 'hoisting-limits=projects\nsave-exact=true\n'

  it('retains both projects spellings on 12.24.0', async () => {
    await writePackageJson({ pnpm: { nodeLinker } })
    await writeNpmrc(npmrc)
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.24.0',
    })

    expect(result.warnings.join()).toContain('incompatible')
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      saveExact: true,
    })
    await expect(readWorkspaceFile('.npmrc')).resolves.toBe(
      'hoisting-limits=projects\n',
    )
    expect(
      JSON.parse(await readWorkspaceFile('package.json')).pnpm,
    ).toStrictEqual({ nodeLinker })
  })

  it.each(['12.25.0', '12.25.1'])(
    'migrates both projects spellings on %s',
    async targetVersion => {
      await writePackageJson({ pnpm: { nodeLinker } })
      await writeNpmrc(npmrc)
      const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

      expect(result.warnings).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        nodeLinker,
        hoistingLimits: 'projects',
        saveExact: true,
      })
      await expect(readWorkspaceFile('.npmrc')).rejects.toMatchObject({
        code: 'ENOENT',
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toBeUndefined()
    },
  )

  it('preserves the legacy workspaces alias and .npmrc certificate arrays', async () => {
    const auth = 'ca[]=first\nca[]=second'
    await writePackageJson({
      pnpm: { nodeLinker: { type: 'hoisted', hoistingLimits: 'workspaces' } },
    })
    await writeNpmrc(`hoisting-limits=workspaces\n${auth}\n`)
    const result = await migratePnpmSettings({
      cwd: testDir,
      targetVersion: '12.25.0',
    })

    expect(result.warnings).toStrictEqual([])
    await expect(readWorkspaceYaml()).resolves.toStrictEqual({
      nodeLinker: { type: 'hoisted', hoistingLimits: 'workspaces' },
      hoistingLimits: 'workspaces',
    })
    await expect(readWorkspaceFile('.npmrc')).resolves.toBe(`${auth}\n`)
  })
})
