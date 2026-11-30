import { describe, expect, it } from 'vitest'
import type { PnpmWorkspace } from '../../src/types'
import { mergeByStrategy } from '../../src/utils/merge'

describe('mergeByStrategy', () => {
  it.each(['discard', 'merge', 'overwrite'] as const)(
    'preserves object-array order and input values with %s',
    strategy => {
      const first = { match: ['app'], overrides: { foo: '1.0.0' } }
      const equivalent = { overrides: { foo: '1.0.0' }, match: ['app'] }
      const distinct = { match: ['app'], overrides: { foo: '2.0.0' } }
      const existing: PnpmWorkspace = { packageConfigs: [first] }
      const incoming: PnpmWorkspace = {
        packageConfigs: [equivalent, distinct],
      }
      const beforeExisting = structuredClone(existing)
      const beforeIncoming = structuredClone(incoming)

      const result = mergeByStrategy(existing, incoming, strategy)

      const expected = {
        discard: [first],
        merge: [first, distinct],
        overwrite: [equivalent, distinct],
      }[strategy]

      expect(result.packageConfigs).toStrictEqual(expected)
      expect(existing).toStrictEqual(beforeExisting)
      expect(incoming).toStrictEqual(beforeIncoming)
    },
  )

  it('preserves Set equality for primitive array entries when merging', () => {
    const existing: PnpmWorkspace = {
      packageConfigs: { app: { values: [-0, Number.NaN, null, false, ''] } },
    }
    const incoming: PnpmWorkspace = {
      packageConfigs: {
        app: { values: [0, Number.NaN, null, false, '', 1] },
      },
    }

    const result = mergeByStrategy(existing, incoming, 'merge')

    expect(result.packageConfigs).toStrictEqual({
      app: { values: [0, Number.NaN, null, false, '', 1] },
    })
  })

  describe.each(['discard', 'merge', 'overwrite'] as const)(
    '%s prototype-named keys',
    strategy => {
      it.each(['constructor', 'toString', '__proto__'])(
        'preserves %s from either side of a dependency map',
        name => {
          const special: PnpmWorkspace = {
            overrides: Object.fromEntries([[name, '1.0.0']]),
          }
          const ordinary: PnpmWorkspace = { overrides: { foo: '2.0.0' } }
          for (const [existing, incoming] of [
            [special, ordinary],
            [ordinary, special],
          ]) {
            const result = mergeByStrategy(existing, incoming, strategy)

            expect(result.overrides).toStrictEqual({
              ...special.overrides,
              foo: '2.0.0',
            })
            expect(Object.getPrototypeOf(result.overrides)).toBe(
              Object.prototype,
            )
          }
        },
      )
    },
  )

  describe('discard strategy', () => {
    it('should keep existing values when keys conflict', () => {
      const existing: PnpmWorkspace = {
        packages: ['packages/*'],
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*'],
      }

      const result = mergeByStrategy(existing, incoming, 'discard')

      expect(result.packages).toStrictEqual(['packages/*'])
    })

    it('should add new keys from incoming', () => {
      const existing: PnpmWorkspace = {
        packages: ['packages/*'],
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*'],
        overrides: {
          foo: '1.0.0',
        },
      }

      const result = mergeByStrategy(existing, incoming, 'discard')

      expect(result.packages).toStrictEqual(['packages/*'])
      expect(result.overrides).toStrictEqual({ foo: '1.0.0' })
    })

    it('should merge nested objects', () => {
      const existing: PnpmWorkspace = {
        overrides: {
          foo: '1.0.0',
        },
      }
      const incoming: PnpmWorkspace = {
        overrides: {
          bar: '2.0.0',
        },
      }

      const result = mergeByStrategy(existing, incoming, 'discard')

      expect(result.overrides).toStrictEqual({
        bar: '2.0.0',
        foo: '1.0.0',
      })
    })
  })

  describe('overwrite strategy', () => {
    it('should use incoming values when keys conflict', () => {
      const existing: PnpmWorkspace = {
        packages: ['packages/*'],
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*'],
      }

      const result = mergeByStrategy(existing, incoming, 'overwrite')

      expect(result.packages).toStrictEqual(['apps/*'])
    })

    it('should keep existing keys not in incoming', () => {
      const existing: PnpmWorkspace = {
        packages: ['packages/*'],
        overrides: {
          bar: '2.0.0',
        },
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*'],
      }

      const result = mergeByStrategy(existing, incoming, 'overwrite')

      expect(result.packages).toStrictEqual(['apps/*'])
      expect(result.overrides).toStrictEqual({ bar: '2.0.0' })
    })

    it('should merge nested objects', () => {
      const existing: PnpmWorkspace = {
        overrides: {
          foo: '1.0.0',
        },
      }
      const incoming: PnpmWorkspace = {
        overrides: {
          bar: '2.0.0',
        },
      }

      const result = mergeByStrategy(existing, incoming, 'overwrite')

      expect(result.overrides).toStrictEqual({
        bar: '2.0.0',
        foo: '1.0.0',
      })
    })
  })

  describe('merge strategy', () => {
    it('should merge arrays and deduplicate', () => {
      const existing: PnpmWorkspace = {
        packages: ['packages/*', 'common'],
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*', 'common'],
      }

      const result = mergeByStrategy(existing, incoming, 'merge')

      expect(result.packages).toStrictEqual(['packages/*', 'common', 'apps/*'])
    })

    it('should merge nested objects', () => {
      const existing: PnpmWorkspace = {
        overrides: {
          foo: '1.0.0',
        },
      }
      const incoming: PnpmWorkspace = {
        overrides: {
          bar: '2.0.0',
        },
      }

      const result = mergeByStrategy(existing, incoming, 'merge')

      expect(result.overrides).toStrictEqual({
        bar: '2.0.0',
        foo: '1.0.0',
      })
    })

    it('should merge deeply nested objects', () => {
      const existing: PnpmWorkspace = {
        peerDependencyRules: {
          ignoreMissing: ['react'],
        },
      }
      const incoming: PnpmWorkspace = {
        peerDependencyRules: {
          ignoreMissing: ['vue'],
          allowedVersions: {
            react: '18',
          },
        },
      }

      const result = mergeByStrategy(existing, incoming, 'merge')

      expect(result.peerDependencyRules).toStrictEqual({
        ignoreMissing: ['react', 'vue'],
        allowedVersions: {
          react: '18',
        },
      })
    })

    it('should keep existing values for primitives', () => {
      const existing: PnpmWorkspace = {
        neverBuiltDependencies: ['fsevents'],
      }
      const incoming: PnpmWorkspace = {
        neverBuiltDependencies: ['@esbuild/linux-x64'],
      }

      const result = mergeByStrategy(existing, incoming, 'merge')

      expect(result.neverBuiltDependencies).toStrictEqual([
        'fsevents',
        '@esbuild/linux-x64',
      ])
    })

    it('should handle complex merge scenarios', () => {
      const existing: PnpmWorkspace = {
        neverBuiltDependencies: ['fsevents'],
        packages: ['packages/*'],
        overrides: {
          foo: '1.0.0',
        },
      }
      const incoming: PnpmWorkspace = {
        packages: ['apps/*'],
        overrides: {
          bar: '2.0.0',
        },
        peerDependencyRules: {
          ignoreMissing: ['react'],
        },
      }

      const result = mergeByStrategy(existing, incoming, 'merge')

      expect(result).toStrictEqual({
        neverBuiltDependencies: ['fsevents'],
        packages: ['packages/*', 'apps/*'],
        overrides: {
          bar: '2.0.0',
          foo: '1.0.0',
        },
        peerDependencyRules: {
          ignoreMissing: ['react'],
        },
      })
    })
  })
})
