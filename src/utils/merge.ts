import { isDeepStrictEqual } from 'node:util'
import {
  isArray,
  isPlainObject,
  isUndefined,
  unique,
  uniqueWith,
} from '@ntnyq/utils'
import { defu } from 'defu'
import {
  ARCHITECTURE_AXIS_FIELDS,
  ARCHITECTURE_POLICY_FIELDS,
  ORDERED_FILTER_SETTINGS,
} from '../constants'
import type { PnpmWorkspace, MergeStrategy } from '../types'
import {
  getPackageMapSection,
  PACKAGE_MAP_MARKERS,
  preparePackageMaps,
  samePatchPath,
} from './package-maps'
import { keepsOverrideOrder, isSameSetting } from './setting-value'

/**
 * Check for architecture mappings that pnpm cannot combine.
 *
 * @param existing - Architecture setting in the workspace
 * @param incoming - Architecture setting from a migration source
 * @returns Whether one mapping uses axes and the other uses platform lists
 */
function hasConflictingArchitectureForms(
  existing: PnpmWorkspace['supportedArchitectures'],
  incoming: PnpmWorkspace['supportedArchitectures'],
): boolean {
  if (!isPlainObject(existing) || !isPlainObject(incoming)) {
    return false
  }
  return (
    (ARCHITECTURE_POLICY_FIELDS.some(field => isArray(existing[field])) &&
      ARCHITECTURE_AXIS_FIELDS.some(field => isArray(incoming[field]))) ||
    (ARCHITECTURE_AXIS_FIELDS.some(field => isArray(existing[field])) &&
      ARCHITECTURE_POLICY_FIELDS.some(field => isArray(incoming[field])))
  )
}

/**
 * Identify arrays where a later private or public hoist pattern can win.
 *
 * @param path - Setting name and containing keys from the workspace root
 *
 * @returns Whether repetition and order must survive merging and cleanup
 */
function isOrderedHoistPattern(path: readonly string[]): boolean {
  const [setting, option, scope, extra] = path
  return (
    extra === undefined &&
    setting === 'nodeLinker' &&
    option === 'hoist' &&
    (scope === 'private' || scope === 'public')
  )
}

/**
 * Identify release tool lists whose ordering controls the selected asset or command.
 *
 * @param path - Setting and containing keys from the workspace root
 * @returns Whether the array is the repository's command or platform override list
 */
function isOrderedReleaseToolList(path: readonly string[]): boolean {
  const [setting, repository, field, extra] = path
  return (
    setting === 'ghReleaseTools' &&
    repository !== undefined &&
    extra === undefined &&
    (field === 'files' || field === 'overrides')
  )
}

/**
 * Merge objects with priority to the first argument.
 * Only adds keys from second argument that don't exist in first.
 * For nested objects, recursively merges them.
 *
 * @param priority - Object with priority values
 * @param fallback - Object with fallback values
 *
 * @returns Merged result
 */
function discardMerge(
  priority: PnpmWorkspace,
  fallback: PnpmWorkspace,
): PnpmWorkspace {
  const result: Record<string, unknown> = { ...priority }

  for (const [key, fallbackValue] of Object.entries(fallback)) {
    const priorityValue = Object.hasOwn(result, key) ? result[key] : undefined

    if (isUndefined(priorityValue)) {
      // Key doesn't exist in priority, use fallback value
      // Define a data property so `__proto__` never invokes its inherited setter.
      Object.defineProperty(result, key, {
        configurable: true,
        enumerable: true,
        value: fallbackValue,
        writable: true,
      })
    } else if (isPlainObject(priorityValue) && isPlainObject(fallbackValue)) {
      // Both are objects - recursively merge with priority first
      result[key] = discardMerge(
        priorityValue as PnpmWorkspace,
        fallbackValue as PnpmWorkspace,
      )
    }
    // For other cases (arrays, primitives, or mismatched types), keep priority value
  }

  return result as PnpmWorkspace
}

/**
 * Append ordered matchers without removing entries that restore precedence.
 * An overlapping suffix/prefix is already in place, including on repeated runs.
 *
 * @param existing - Matchers already in the workspace
 * @param incoming - Matchers to append in source order
 * @param key - Workspace setting controlling matcher equality
 *
 * @returns Combined matchers with the incoming sequence at the end
 */
function mergeOrderedSequence<T>(
  existing: T[],
  incoming: T[],
  key: string,
): T[] {
  let overlap = Math.min(existing.length, incoming.length)
  while (
    overlap > 0 &&
    !isSameSetting(key, existing.slice(-overlap), incoming.slice(0, overlap))
  ) {
    overlap--
  }
  return [...existing, ...incoming.slice(overlap)]
}

/**
 * Deep merge two objects with array deduplication.
 *
 * For arrays, this function takes the union of both arrays and removes duplicates.
 * For objects, it recursively merges them.
 * For primitives, it prefers existing values.
 *
 * @param existing - Existing values
 * @param incoming - New values
 * @param path - Containing keys for settings whose arrays are ordered
 *
 * @returns Merged result with deduplicated arrays
 */
function mergeWithArrayDedupe(
  existing: PnpmWorkspace,
  incoming: PnpmWorkspace,
  path: readonly string[] = [],
): PnpmWorkspace {
  const result: Record<string, unknown> = { ...existing }

  for (const [key, incomingValue] of Object.entries(incoming)) {
    const existingValue = Object.hasOwn(result, key) ? result[key] : undefined

    if (isUndefined(existingValue)) {
      // Key doesn't exist in existing, use incoming value
      Object.defineProperty(result, key, {
        configurable: true,
        enumerable: true,
        value: incomingValue,
        writable: true,
      })
    } else if (isArray(existingValue) && isArray(incomingValue)) {
      const arrayPath = [...path, key]
      result[key] =
        isOrderedHoistPattern(arrayPath) || isOrderedReleaseToolList(arrayPath)
          ? mergeOrderedSequence(existingValue, incomingValue, key)
          : uniqueWith(
              unique<unknown>([...existingValue, ...incomingValue]),
              isDeepStrictEqual,
            )
    } else if (isPlainObject(existingValue) && isPlainObject(incomingValue)) {
      // Both are objects - recursively merge
      result[key] = mergeWithArrayDedupe(
        existingValue as PnpmWorkspace,
        incomingValue as PnpmWorkspace,
        [...path, key],
      )
    }
    // For other cases (primitives, mismatched types), keep existing value
  }

  return result as PnpmWorkspace
}

/**
 * Merge two objects based on the specified strategy.
 *
 * @param workspace - Existing pnpm-workspace.yaml content
 * @param additions - New settings from package.json and .npmrc
 * @param strategy - Merge strategy to use
 *
 * @returns Merged pnpm workspace configuration
 *
 * @example
 * ```ts
 * // Discard strategy - keep existing values
 * mergeByStrategy({ packages: ['a'] }, { packages: ['b'] }, 'discard')
 * // => { packages: ['a'] }
 *
 * // Merge strategy - combine arrays with deduplication
 * mergeByStrategy({ packages: ['a'] }, { packages: ['b'] }, 'merge')
 * // => { packages: ['a', 'b'] }
 *
 * // Overwrite strategy - use incoming values
 * mergeByStrategy({ packages: ['a'] }, { packages: ['b'] }, 'overwrite')
 * // => { packages: ['b'] }
 * ```
 */
export function mergeByStrategy(
  workspace: PnpmWorkspace,
  additions: PnpmWorkspace,
  strategy: MergeStrategy,
): PnpmWorkspace {
  const { existing, incoming } = preparePackageMaps(
    workspace,
    additions,
    strategy,
  )
  const existingLinker = existing.nodeLinker
  const incomingLinker = incoming.nodeLinker
  // Linker options belong to their selected type and cannot be combined.
  const differentLinkerTypes =
    isPlainObject(existingLinker) &&
    isPlainObject(incomingLinker) &&
    existingLinker.type !== incomingLinker.type
  const differentArchitectureForms = hasConflictingArchitectureForms(
    existing.supportedArchitectures,
    incoming.supportedArchitectures,
  )
  const fallback = (settings: PnpmWorkspace) => {
    if (!differentLinkerTypes && !differentArchitectureForms) {
      return settings
    }
    const remaining = { ...settings }
    if (differentLinkerTypes) {
      delete remaining.nodeLinker
    }
    if (differentArchitectureForms) {
      delete remaining.supportedArchitectures
    }
    return remaining
  }
  switch (strategy) {
    case 'discard':
      // Keep existing values, only add new keys from incoming
      return discardMerge(existing, fallback(incoming))

    case 'merge': {
      const result = mergeWithArrayDedupe(existing, fallback(incoming))
      // Matchers and filters use last-match precedence rather than set semantics.
      for (const key of ['packageConfigs', ...ORDERED_FILTER_SETTINGS]) {
        const existingValue: unknown = Reflect.get(existing, key)
        const incomingValue: unknown = Reflect.get(incoming, key)
        if (isArray(existingValue) && isArray(incomingValue)) {
          Reflect.set(
            result,
            key,
            mergeOrderedSequence(existingValue, incomingValue, key),
          )
        }
      }
      return result
    }

    case 'overwrite':
      // Use incoming values, only keep keys not in incoming
      return discardMerge(incoming, fallback(existing))

    default:
      return defu(existing, fallback(incoming))
  }
}

/**
 * Match a patch path against a flat entry, detailed entry, or path field.
 *
 * @param actual - Stored field or patch rule
 * @param expected - Source value
 * @param path - Setting path used to identify patch fields
 * @returns Whether both values name the same patch file
 */
function containsPatchPath(
  actual: unknown,
  expected: unknown,
  path: readonly string[],
): boolean {
  if (path[0] !== 'patchedDependencies' || typeof expected !== 'string') {
    return false
  }
  const actualPath = isPlainObject(actual) ? actual.path : actual
  return typeof actualPath === 'string' && samePatchPath(actualPath, expected)
}

/**
 * Check migrated values while retaining context for ordered nested lists.
 *
 * @param actual - Value stored in the final destination
 * @param expected - Incoming value that must be preserved
 * @param path - Workspace setting path used by order-sensitive fields
 *
 * @returns Whether cleanup can remove the original source value
 */
function containsValue(
  actual: unknown,
  expected: unknown,
  path: readonly string[],
): boolean {
  const key = path.at(-1)
  if (containsPatchPath(actual, expected, path)) {
    return true
  }
  if (isArray(actual) && isArray(expected)) {
    if (isOrderedReleaseToolList(path)) {
      return expected.length === 0
        ? actual.length === 0
        : isDeepStrictEqual(actual.slice(-expected.length), expected)
    }
    if (isOrderedHoistPattern(path)) {
      return (
        expected.length === 0 ||
        isDeepStrictEqual(actual.slice(-expected.length), expected)
      )
    }
    // Empty skill and platform filters disable every selection.
    if (
      expected.length === 0 &&
      (key === 'skills' ||
        (key === 'supported_envs' && path[0] === 'ghReleaseTools'))
    ) {
      return actual.length === 0
    }
    return expected.every(expectedItem =>
      actual.some(actualItem => containsValue(actualItem, expectedItem, [])),
    )
  }

  if (
    actual &&
    expected &&
    typeof actual === 'object' &&
    typeof expected === 'object'
  ) {
    return (
      (key !== 'overrides' || keepsOverrideOrder(actual, expected)) &&
      Object.entries(expected).every(([field, expectedValue]) =>
        containsValue(
          (actual as Record<string, unknown>)[field],
          expectedValue,
          [...path, field],
        ),
      )
    )
  }

  return Object.is(actual, expected)
}

/**
 * Check that a destination contains the selected value after merging.
 *
 * Objects may have extra properties and arrays may have extra items; every
 * expected value must still be present before its source can be removed.
 *
 * @param actual - Value stored in the final destination
 * @param expected - Incoming value that must be preserved
 * @param key - Workspace setting name for order-sensitive comparisons
 *
 * @returns Whether the destination recursively contains the expected value
 */
export function containsMigratedValue(
  actual: unknown,
  expected: unknown,
  key?: string,
): boolean {
  if (
    (key === 'catalog' ||
      key === 'overrides' ||
      key === 'permissions' ||
      key === 'patchedDependencies') &&
    isPlainObject(actual) &&
    isPlainObject(expected)
  ) {
    const marker = PACKAGE_MAP_MARKERS[key]
    const actualSection = getPackageMapSection(key, actual)
    const expectedSection = getPackageMapSection(key, expected)
    if (actualSection || expectedSection) {
      if (expectedSection && !actualSection) {
        return false
      }
      return (
        (key !== 'overrides' ||
          keepsOverrideOrder(
            actualSection?.[marker] ?? actual,
            expectedSection?.[marker] ?? expected,
          )) &&
        containsValue(
          actualSection ?? { [marker]: actual },
          expectedSection ?? { [marker]: expected },
          [key],
        )
      )
    }
  }
  return containsValue(actual, expected, key === undefined ? [] : [key])
}
