import { isArray, isString } from '@ntnyq/utils'
import { valid } from 'semver'
import {
  PNPM_V12_26_MINIMUM_VERSION,
  PNPM_V12_30_MINIMUM_VERSION,
} from '../../constants'
import type { ResolvedPnpmTarget } from '../../types'
import {
  parsePnpmVersion,
  supportsMinimumVersion,
} from '../compatibility/version'

/**
 * Validate the versioned wildcard forms of release, trust, and cache exclusions.
 * Existing literal selectors and unversioned patterns keep their normal path.
 *
 * @param value - Untrusted exclusion list
 * @param target - Release controlling the wildcard syntax
 * @returns Whether the list contains a wildcard selector the target rejects
 */
export function hasIncompatibleVersionedExclusions(
  value: unknown,
  target: ResolvedPnpmTarget,
): boolean {
  const supportsScopedPatterns = supportsMinimumVersion(
    target.version,
    PNPM_V12_26_MINIMUM_VERSION,
  )
  if (
    supportsScopedPatterns &&
    value !== null &&
    (!isArray(value) || !value.every(isString))
  ) {
    return true
  }
  const entries = isArray(value) ? value : [value]
  return entries.some(entry => {
    if (!isString(entry)) {
      return false
    }
    const versionStart = entry.indexOf('@', 1)
    if (versionStart < 0) {
      return false
    }
    const name = entry.slice(0, versionStart)
    if (
      supportsMinimumVersion(target.version, PNPM_V12_30_MINIMUM_VERSION) &&
      entry
        .slice(versionStart + 1)
        .split('||')
        .some(version => !valid(version.trim()))
    ) {
      return true
    }
    if (!/[*?]/u.test(name)) {
      return false
    }
    if (!supportsScopedPatterns) {
      // The preceding parser only rejected an asterisk in a versioned name.
      return (
        name.includes('*') ||
        !target.version ||
        Boolean(target.version.prerelease)
      )
    }
    return (
      !/^@[^/*?]+\/[^/]+$/u.test(name) ||
      entry
        .slice(versionStart + 1)
        .split('||')
        .some(version => !parsePnpmVersion(version.trim().replace(/^v/u, '')))
    )
  })
}
