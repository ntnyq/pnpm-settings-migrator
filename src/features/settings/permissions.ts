import { isArray, isBoolean, isString, isPlainObject } from '@ntnyq/utils'
import { valid } from 'semver'
import {
  PNPM_V12_18_MINIMUM_VERSION,
  PNPM_V12_24_MINIMUM_VERSION,
  PNPM_V12_30_MINIMUM_VERSION,
  PNPM_V12_31_MINIMUM_VERSION,
} from '../../constants'
import type { ResolvedPnpmTarget } from '../../types'
import { getPackageMapSection } from '../../utils/package-maps'
import { supportsMinimumVersion } from '../compatibility/version'

/**
 * Validate a dependency's capability map without dropping unknown permissions.
 *
 * @param value - Untrusted per-package permission entry
 * @param target - Confirmed target version for skill decision shapes
 *
 * @returns Whether pnpm cannot consume every capability in the entry
 */
function hasInvalidPackagePermissions(
  value: unknown,
  target: ResolvedPnpmTarget,
): boolean {
  const supportsChosenSkills = supportsMinimumVersion(
    target.version,
    PNPM_V12_18_MINIMUM_VERSION,
  )
  if (value === null) {
    return supportsChosenSkills
  }
  if (!value || typeof value !== 'object' || isArray(value)) {
    return true
  }
  return Object.entries(value).some(([capability, decision]) => {
    if (!['build', 'skills'].includes(capability)) {
      return true
    }
    if (decision === null || isBoolean(decision)) {
      return false
    }
    if (capability === 'skills' && supportsChosenSkills) {
      return !isArray(decision) || !decision.every(isString)
    }
    return !isString(decision)
  })
}

/**
 * Remove balanced peer and patch groups from the end of a dependency path.
 *
 * @param value - A single version or dependency path suffix
 * @returns Version text with only complete trailing groups removed
 */
function stripDependencyGroups(value: string): string {
  let end = value.length
  let depth = 0
  for (let index = end - 1; index >= 0; index--) {
    if (value[index] === ')') {
      depth++
    } else if (depth === 0) {
      break
    } else if (value[index] === '(') {
      depth--
      if (depth === 0) {
        end = index
      }
    }
  }
  return value.slice(0, end)
}

/**
 * Check exact version unions while leaving dependency paths and Git specs alone.
 *
 * @param rules - Build decisions or permission rules by package
 * @param target - Release controlling exact version validation
 * @returns Whether a version union cannot be parsed by pnpm
 */
function hasInvalidPermissionSelectors(
  rules: object,
  target: ResolvedPnpmTarget,
): boolean {
  if (!supportsMinimumVersion(target.version, PNPM_V12_30_MINIMUM_VERSION)) {
    return false
  }
  return Object.keys(rules).some(selector => {
    const delimiter = selector.indexOf('@', 1)
    if (delimiter < 0) {
      return false
    }
    const suffix = selector.slice(delimiter + 1)
    if (!suffix.includes('||') && /[:/#]/u.test(suffix)) {
      return false
    }
    return suffix
      .split('||')
      .some(version => !valid(stripDependencyGroups(version.trim())))
  })
}

/**
 * Validate permissions and skill directories introduced in pnpm 12.11.
 * Preserve an entire object when a nested value is invalid or ignored upstream.
 *
 * @param key - Canonical workspace setting name
 * @param value - Untrusted source or existing workspace value
 * @param target - Confirmed target version for skill decision shapes
 *
 * @returns Whether the setting contains unsupported nested values
 */
export function hasInvalidPermissionSettings(
  key: string,
  value: unknown,
  target: ResolvedPnpmTarget,
): boolean {
  if (key === 'allowBuilds' && isPlainObject(value)) {
    return hasInvalidPermissionSelectors(value, target)
  }
  if (!['permissions', 'skills'].includes(key) || value === null) {
    return false
  }
  if (!value || typeof value !== 'object' || isArray(value)) {
    return true
  }
  const supportsV12_31 = supportsMinimumVersion(
    target.version,
    PNPM_V12_31_MINIMUM_VERSION,
  )
  if (key === 'permissions') {
    const section = supportsMinimumVersion(
      target.version,
      PNPM_V12_24_MINIMUM_VERSION,
    )
      ? getPackageMapSection('permissions', value)
      : undefined
    if (
      section &&
      Object.entries(section).some(
        ([field, entry]) =>
          field !== 'rules' &&
          (field !== 'unused' ||
            (entry !== null &&
              entry !== 'warn' &&
              entry !== 'ignore' &&
              !(supportsV12_31 && entry === 'prune'))),
      )
    ) {
      return true
    }
    const rules = section ? (section.rules as Record<string, unknown>) : value
    return (
      hasInvalidPermissionSelectors(rules, target) ||
      Object.values(rules).some(entry =>
        hasInvalidPackagePermissions(entry, target),
      )
    )
  }
  const supportsGitignore = supportsMinimumVersion(
    target.version,
    PNPM_V12_30_MINIMUM_VERSION,
  )
  return Object.entries(value).some(([field, entry]) => {
    if (field === 'gitignore' && supportsGitignore) {
      return entry !== null && !isBoolean(entry)
    }
    return (
      field !== 'dirs' ||
      (entry !== null &&
        (!isArray(entry) ||
          !entry.every(isString) ||
          (supportsGitignore && !supportsV12_31 && entry.length > 0)))
    )
  })
}
