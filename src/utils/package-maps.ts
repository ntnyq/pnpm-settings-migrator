import { isPlainObject } from '@ntnyq/utils'
import type { PnpmWorkspace } from '../types'

/**
 * Map fields that distinguish grouped settings from flat package maps.
 */
export const PACKAGE_MAP_MARKERS = {
  catalog: 'entries',
  overrides: 'rules',
  permissions: 'rules',
} as const

/**
 * Find a grouped setting by the shape of its marker, which can also be a
 * package name in the flat form.
 *
 * @param key - Workspace setting name
 * @param value - Untrusted setting value
 *
 * @returns The grouped section when present
 */
export function getPackageMapSection(
  key: keyof typeof PACKAGE_MAP_MARKERS,
  value: unknown,
): Record<string, unknown> | undefined {
  if (!isPlainObject(value)) {
    return undefined
  }
  const map: unknown = value[PACKAGE_MAP_MARKERS[key]]
  if (!isPlainObject(map)) {
    return undefined
  }
  if (key === 'permissions') {
    // pnpm accepts a flat package named rules with its own capability map.
    const capabilities = Object.entries(map)
    const flat = capabilities.length
      ? capabilities.every(
          ([name, decision]) =>
            ['build', 'skills'].includes(name) && !isPlainObject(decision),
        )
      : !Object.hasOwn(value, 'unused') ||
        Object.keys(value).some(
          name =>
            name !== 'rules' &&
            (name !== 'unused' || isPlainObject(value.unused)),
        )
    if (flat) {
      return undefined
    }
  }
  return value
}

/**
 * Extract selectors from either spelling of the workspace overrides setting.
 *
 * @param value - Flat or grouped overrides
 *
 * @returns Override selector map
 */
export function getOverrideRules(
  value: PnpmWorkspace['overrides'],
): Record<string, string> | undefined {
  return (getPackageMapSection('overrides', value)?.rules ?? value) as
    | Record<string, string>
    | undefined
}
