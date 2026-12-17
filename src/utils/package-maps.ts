import { isPlainObject } from '@ntnyq/utils'
import { normalize } from 'pathe'
import type {
  MergeStrategy,
  PnpmWorkspace,
  PnpmPatchedDependency,
  PnpmPatchSettings,
} from '../types'

/**
 * Map fields that distinguish grouped settings from flat package maps.
 */
export const PACKAGE_MAP_MARKERS = {
  catalog: 'entries',
  overrides: 'rules',
  permissions: 'rules',
  patchedDependencies: 'rules',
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
  // pnpm tries a nested map first. A list of fixes or null metadata can
  // instead identify a detailed flat patch for a package named "rules".
  if (
    key === 'patchedDependencies' &&
    Object.values(map).some(
      entry => typeof entry !== 'string' && !isPlainObject(entry),
    )
  ) {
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

/**
 * Compare patch paths expressed relative to the same workspace directory.
 *
 * @param first - First path
 * @param second - Second path
 * @returns Whether the paths have the same spelling after normalization
 */
export function samePatchPath(first: string, second: string): boolean {
  const hasExpansion = /^(?:~(?:[/\\]|$))|\$\{/u
  return (
    first === second ||
    (first.length > 0 &&
      second.length > 0 &&
      !hasExpansion.test(first) &&
      !hasExpansion.test(second) &&
      normalize(first) === normalize(second))
  )
}

/**
 * Get a rule's metadata when its path is usable. Legacy readers accepted
 * other entry shapes, so a merge can encounter values outside the new type.
 *
 * @param value - Patch entry from an input document
 * @returns Path and metadata when the entry can participate in a merge
 */
function asPatchDetail(value: unknown): PnpmPatchedDependency | undefined {
  if (typeof value === 'string') {
    return { path: value }
  }
  return isPlainObject(value) && typeof value.path === 'string'
    ? { ...value, path: value.path }
    : undefined
}

/**
 * Merge metadata for the same file only. A new path replaces the whole entry.
 *
 * @param existing - Current patch selectors
 * @param incoming - Source patch selectors
 * @param strategy - Selection policy for conflicting metadata
 * @returns Patch entries with omitted fields retained for the same file
 */
function mergePatchRules(
  existing: PnpmPatchSettings['rules'],
  incoming: PnpmPatchSettings['rules'],
  strategy: MergeStrategy,
): PnpmPatchSettings['rules'] {
  const [priority, fallback] =
    strategy === 'overwrite' ? [incoming, existing] : [existing, incoming]
  const result = { ...fallback, ...priority }
  for (const [selector, entry] of Object.entries(fallback)) {
    if (Object.hasOwn(priority, selector)) {
      const selected = priority[selector]
      const first = asPatchDetail(selected)
      const second = asPatchDetail(entry)
      if (
        first &&
        second &&
        samePatchPath(first.path, second.path) &&
        (typeof selected !== 'string' || typeof entry !== 'string')
      ) {
        const combined = { ...second, ...first }
        if (strategy === 'merge' && first.fixes && second.fixes) {
          combined.fixes = [...new Set([...first.fixes, ...second.fixes])]
        }
        result[selector] = combined
      }
    }
  }
  return result
}

/**
 * Align grouped maps and keep each patch file together with its own metadata.
 *
 * @param workspace - Current workspace settings
 * @param additions - Migrating source settings
 * @param strategy - Policy for conflicting patch files
 * @returns Settings ready for recursive merging
 */
export function preparePackageMaps(
  workspace: PnpmWorkspace,
  additions: PnpmWorkspace,
  strategy: MergeStrategy,
) {
  let existing = workspace
  let incoming = additions
  for (const key of ['catalog', 'overrides', 'permissions'] as const) {
    const first = workspace[key]
    const second = additions[key]
    if (isPlainObject(first) && isPlainObject(second)) {
      const marker = PACKAGE_MAP_MARKERS[key]
      const firstSection = getPackageMapSection(key, first)
      const secondSection = getPackageMapSection(key, second)
      if (firstSection && !secondSection) {
        incoming = incoming === additions ? { ...additions } : incoming
        Reflect.set(incoming, key, { [marker]: second })
      } else if (secondSection && !firstSection) {
        existing = existing === workspace ? { ...workspace } : existing
        Reflect.set(existing, key, { [marker]: first })
      }
    }
  }
  const left = workspace.patchedDependencies
  const right = additions.patchedDependencies
  if (isPlainObject(left) && isPlainObject(right)) {
    const first = getPackageMapSection('patchedDependencies', left)
    const second = getPackageMapSection('patchedDependencies', right)
    const rules = mergePatchRules(
      (first?.rules ?? left) as PnpmPatchSettings['rules'],
      (second?.rules ?? right) as PnpmPatchSettings['rules'],
      strategy,
    )
    const overwrite = strategy === 'overwrite'
    const section = overwrite
      ? { ...first, ...second }
      : { ...second, ...first }
    existing = {
      ...existing,
      patchedDependencies: (first || second
        ? { ...section, rules }
        : rules) as PnpmWorkspace['patchedDependencies'],
    }
    incoming = { ...incoming }
    delete incoming.patchedDependencies
  }
  return { existing, incoming }
}
