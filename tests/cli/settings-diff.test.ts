import { stripAnsi } from 'consola/utils'
import { describe, expect, it } from 'vitest'
import {
  createSettingsDiffLines,
  formatSettingsChanges,
} from '../../src/cli/settings-diff'

describe('settings diff', () => {
  it.each([
    ['embedded @', 'https:', 'review@secret'],
    ['spaces', 'https:', 'review secret'],
    ['scheme-relative URL', '', 'review@secret'],
    ['long password', 'https:', 'review secret '.repeat(30)],
    ['multiline password', 'https:', 'review\nsecret'],
  ])(
    'redacts %s without losing password changes',
    (_name, scheme, password) => {
      const lines = createSettingsDiffLines({
        key: 'httpsProxy',
        before: `${scheme}//user:before-${password}@proxy.example.test/`,
        after: `${scheme}//user:after-${password}@proxy.example.test/`,
      })

      expect(lines.map(line => line.kind)).toStrictEqual(['removed', 'added'])

      for (const line of lines) {
        expect(line.value).toContain(`${scheme}//***@proxy.example.test/`)
        expect(line.value).not.toMatch(/user|review|secret|before|after/u)
      }
    },
  )

  it('preserves @ characters outside URL userinfo', () => {
    expect(
      createSettingsDiffLines({
        key: 'overrides',
        before: undefined,
        after: { foo: 'https://example.test/path@revision' },
      }),
    ).toStrictEqual([
      { kind: 'added', value: 'overrides:' },
      { kind: 'added', value: '  foo: https://example.test/path@revision' },
    ])
  })

  it('redacts credentials from scheme-relative proxy URLs', () => {
    expect(
      createSettingsDiffLines({
        key: 'httpsProxy',
        before: undefined,
        after: '//user:secret@proxy.example.test/',
      }),
    ).toStrictEqual([
      { kind: 'added', value: 'httpsProxy: //***@proxy.example.test/' },
    ])
  })

  it('creates a line-based YAML diff for nested values', () => {
    expect(
      createSettingsDiffLines({
        after: { foo: '1.0.0', bar: '2.0.0' },
        before: { foo: '1.0.0' },
        key: 'overrides',
      }),
    ).toStrictEqual([
      { kind: 'unchanged', value: 'overrides:' },
      { kind: 'unchanged', value: '  foo: 1.0.0' },
      { kind: 'added', value: '  bar: 2.0.0' },
    ])
  })

  it('creates added and removed blocks for root settings', () => {
    expect(
      createSettingsDiffLines({
        after: true,
        before: undefined,
        key: 'saveExact',
      }),
    ).toStrictEqual([{ kind: 'added', value: 'saveExact: true' }])

    expect(
      createSettingsDiffLines({
        after: undefined,
        before: true,
        key: 'ignoreDepScripts',
      }),
    ).toStrictEqual([{ kind: 'removed', value: 'ignoreDepScripts: true' }])
  })

  it('uses bounded memory for large setting diffs', () => {
    const before = Array.from(
      { length: 1_100 },
      (_, index) => `before-${index}`,
    )
    const after = Array.from({ length: 1_100 }, (_, index) => `after-${index}`)

    const lines = createSettingsDiffLines({ after, before, key: 'packages' })

    expect(lines).toHaveLength(2_201)
    expect(lines[0]).toStrictEqual({ kind: 'unchanged', value: 'packages:' })
    expect(lines[1]).toStrictEqual({ kind: 'removed', value: '  - before-0' })
    expect(lines.at(-1)).toStrictEqual({
      kind: 'added',
      value: '  - after-1099',
    })
  })

  it('redacts URL credentials without changing diff classification', () => {
    expect(
      createSettingsDiffLines({
        after: 'https://user:new-secret@proxy.example.test',
        before: 'https://user:old-secret@proxy.example.test',
        key: 'httpsProxy',
      }),
    ).toStrictEqual([
      {
        kind: 'removed',
        value: 'httpsProxy: https://***@proxy.example.test',
      },
      {
        kind: 'added',
        value: 'httpsProxy: https://***@proxy.example.test',
      },
    ])
  })

  it('formats colored settings blocks with consistent spacing', () => {
    expect(
      stripAnsi(
        formatSettingsChanges([
          { after: ['apps/*'], before: ['packages/*'], key: 'packages' },
          { after: true, before: undefined, key: 'saveExact' },
        ]),
      ),
    ).toBe(
      [
        '  packages:',
        '-   - packages/*',
        '+   - apps/*',
        '',
        '+ saveExact: true',
      ].join('\n'),
    )
  })

  it('formats no diff for zero changes', () => {
    expect(formatSettingsChanges([])).toBe('')
  })
})
