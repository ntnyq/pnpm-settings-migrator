import { isArray, isPlainObject, isString } from '@ntnyq/utils'
import { valid, validRange } from 'semver'
import {
  PNPM_V11_28_1_MINIMUM_VERSION,
  PNPM_V12_30_MINIMUM_VERSION,
  PNPM_V12_31_MINIMUM_VERSION,
} from '../../constants'
import type { ResolvedPnpmTarget } from '../../types'
import { getPackageMapSection } from '../../utils/package-maps'
import { supportsMinimumVersion } from '../compatibility/version'

/**
 * Check a section-wide or per-patch policy.
 *
 * @param value - Optional unused patch policy
 * @param supportsPrune - Whether the target accepts pruning unused patches
 * @returns Whether the policy is recognized by pnpm
 */
function isPolicy(value: unknown, supportsPrune: boolean): boolean {
  return (
    value === 'error' ||
    value === 'warn' ||
    value === 'ignore' ||
    (supportsPrune && value === 'prune')
  )
}

/**
 * Check detailed entries without interpreting advisory identifiers as paths.
 *
 * @param entry - Untrusted patch path or description
 * @param supportsPrune - Whether the target accepts pruning unused patches
 * @returns Whether pnpm can read the entire entry
 */
function isPatch(entry: unknown, supportsPrune: boolean): boolean {
  if (isString(entry)) {
    return true
  }
  if (!isPlainObject(entry) || !isString(entry.path)) {
    return false
  }
  return Object.entries(entry).every(([key, value]) => {
    if (key === 'unused') {
      return value === null || isPolicy(value, supportsPrune)
    }
    if (key === 'fixes') {
      return value === null || (isArray(value) && value.every(isString))
    }
    return key === 'path'
  })
}

/**
 * Validate patch ranges and detect duplicate exact versions, retaining builds.
 *
 * @param selectors - Package selectors in effective precedence order
 * @returns Whether a selector would fail during installation
 */
export function hasInvalidPatchSelectors(selectors: Iterable<string>): boolean {
  const seen = new Set<string>()
  return Array.from(selectors).some(selector => {
    const delimiter = selector.indexOf('@', 1)
    if (delimiter < 0) {
      return false
    }
    const version = selector.slice(delimiter + 1).trim()
    if (!valid(version)) {
      return !validRange(version)
    }
    const exact = selector.slice(0, delimiter + 1) + version.replace(/^v/u, '')
    if (seen.has(exact)) {
      return true
    }
    seen.add(exact)
    return false
  })
}

/**
 * Validate complete patch settings before migrating any paths or metadata.
 *
 * @param value - Flat or grouped patch map
 * @param target - Release controlling patch parsing
 * @returns Whether the setting must stay in its source
 */
export function hasInvalidPatches(
  value: unknown,
  target: ResolvedPnpmTarget,
): boolean {
  if (target.compatibility === 'v11' && target.version) {
    return supportsMinimumVersion(target.version, PNPM_V11_28_1_MINIMUM_VERSION)
      ? !isPlainObject(value) || !Object.values(value).every(isString)
      : isPlainObject(value) && Object.values(value).some(isPlainObject)
  }
  if (value === null) {
    return false
  }
  if (!isPlainObject(value)) {
    return true
  }
  if (!supportsMinimumVersion(target.version, PNPM_V12_30_MINIMUM_VERSION)) {
    return !Object.values(value).every(isString)
  }
  const supportsPrune = supportsMinimumVersion(
    target.version,
    PNPM_V12_31_MINIMUM_VERSION,
  )
  const section = getPackageMapSection('patchedDependencies', value)
  if (!section && isPolicy(value.unused, supportsPrune)) {
    return true
  }
  if (
    section &&
    Object.entries(section).some(
      ([key, option]) =>
        key !== 'rules' &&
        (key !== 'unused' ||
          (option !== null && !isPolicy(option, supportsPrune))),
    )
  ) {
    return true
  }
  const rules = section ? (section.rules as Record<string, unknown>) : value
  return (
    !Object.values(rules).every(entry => isPatch(entry, supportsPrune)) ||
    hasInvalidPatchSelectors(Object.keys(rules))
  )
}
