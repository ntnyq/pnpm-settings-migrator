import { describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { migratePnpmSettings } from '../../../src'
import type { PnpmWorkspace } from '../../../src'
import { createTestWorkspace } from '../../helpers'

const targetVersion = '12.29.0'
const declarations = [
  { 'acme/tool': { format: 'tar.zst', asset: 'tool' } },
  { 'acme/tool': { format: 'zip', overrides: [{ format: 'tar.zst' }] } },
] satisfies NonNullable<PnpmWorkspace['ghReleaseTools']>[]

describe('pnpm 12.29 Zstandard release tools', () => {
  const {
    testDir,
    writePackageJson,
    writeNpmrc,
    writeWorkspaceYaml,
    readWorkspaceFile,
    readWorkspaceYaml,
  } = createTestWorkspace('pnpm-12.29')

  it.each(declarations)(
    'migrates the supported format (%j)',
    async ghReleaseTools => {
      await writePackageJson({ pnpm: { ghReleaseTools } })
      const result = await migratePnpmSettings({ cwd: testDir, targetVersion })

      expect(result.warnings).toStrictEqual([])
      await expect(readWorkspaceYaml()).resolves.toStrictEqual({
        ghReleaseTools,
      })
      expect(
        JSON.parse(await readWorkspaceFile('package.json')).pnpm,
      ).toBeUndefined()
    },
  )

  it.each(declarations)(
    'preserves the full declaration on 12.28.0 (%j)',
    async ghReleaseTools => {
      await writePackageJson({
        packageManager: 'pnpm@12.28.0',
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

  it.each(['^12.29.0', '12.29.0-rc.1'])(
    'preserves the declaration for an unconfirmed %s target',
    async version => {
      const [ghReleaseTools] = declarations
      await writePackageJson({
        packageManager: `pnpm@${version}`,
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
    { version: '12.28.0', ghReleaseTools: declarations[1] },
    {
      version: targetVersion,
      ghReleaseTools: { 'acme/tool': { overrides: [{ format: 'zst' }] } },
    },
  ])(
    'rejects incompatible workspace values on $version before writes',
    async ({ version, ghReleaseTools }) => {
      const yaml = stringify({ ghReleaseTools })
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
})
