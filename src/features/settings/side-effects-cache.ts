import process from 'node:process'
import { isArray, isBoolean, isPlainObject, isString } from '@ntnyq/utils'
import {
  PNPM_V12_14_MINIMUM_VERSION,
  PNPM_V12_26_MINIMUM_VERSION,
} from '../../constants'
import type { ResolvedPnpmTarget } from '../../types'
import { supportsMinimumVersion } from '../compatibility/version'
import { hasIncompatibleVersionedExclusions } from './exclusion-patterns'

/**
 * Environment variables pnpm sets, removes, or rewrites for dependency builds.
 */
const RESERVED_CACHE_ENV_NAMES = [
  'INIT_CWD',
  'NODE',
  'NODE_OPTIONS',
  'NODE_PATH',
  'PNPM_INTERNAL_DEV_PREINSTALL_ALREADY_RAN',
  'PNPM_INTERNAL_ROOT_PREINSTALL_ALREADY_RAN',
  'PNPM_SCRIPT_SRC_DIR',
  'TMPDIR',
  'npm_config_user_agent',
  'npm_execpath',
  'npm_lifecycle_event',
  'npm_lifecycle_script',
  'npm_node_execpath',
  'pnpm_config_verify_deps_before_run',
]

/**
 * Match pnpm's lifecycle environment rules on the current platform.
 *
 * @param name - Cache key input variable
 * @returns Whether pnpm removes or replaces its value for the build
 */
function isReservedCacheEnv(name: string): boolean {
  const windows = process.platform === 'win32'
  const variableName = windows ? name.toLowerCase() : name
  return (
    RESERVED_CACHE_ENV_NAMES.some(
      reserved =>
        variableName === (windows ? reserved.toLowerCase() : reserved),
    ) ||
    /^(?:npm_package_|(?:npm|pnpm)_config_(?:[_/@]|.*:_))/u.test(variableName)
  )
}

/**
 * Validate the forms of cache key inputs introduced in pnpm 12.26.
 *
 * @param value - Untrusted cache key mapping
 * @returns Whether pnpm rejects a cache key field or input
 */
function hasInvalidCacheKey(value: unknown): boolean {
  if (value === null) {
    return false
  }
  return (
    !isPlainObject(value) ||
    Object.entries(value).some(([key, entry]) => {
      if (key === 'env') {
        return (
          entry !== null &&
          (!isArray(entry) ||
            entry.some(name => !isString(name) || isReservedCacheEnv(name)))
        )
      }
      return (
        key !== 'excludeNodeVersion' || (entry !== null && !isBoolean(entry))
      )
    })
  )
}

/**
 * Validate versioned cache options without discarding sibling fields.
 *
 * @param value - Untrusted cache section
 * @param target - Confirmed release controlling cache option support
 *
 * @returns Whether the complete cache section must remain in its source
 */
export function hasInvalidVersionedCacheOptions(
  value: object,
  target: ResolvedPnpmTarget,
): boolean {
  if (!Object.hasOwn(value, 'exclude') && !Object.hasOwn(value, 'key')) {
    return false
  }
  return Object.entries(value).some(([field, entry]) => {
    if (field === 'exclude') {
      return (
        !supportsMinimumVersion(target.version, PNPM_V12_14_MINIMUM_VERSION) ||
        (entry !== null &&
          (!isArray(entry) ||
            !entry.every(isString) ||
            hasIncompatibleVersionedExclusions(entry, target)))
      )
    }
    if (field === 'key') {
      return (
        !supportsMinimumVersion(target.version, PNPM_V12_26_MINIMUM_VERSION) ||
        hasInvalidCacheKey(entry)
      )
    }
    if (field === 'read' || field === 'write') {
      return (
        entry !== null &&
        !isBoolean(entry) &&
        !(isString(entry) && entry.includes('${'))
      )
    }
    if (field !== 'remote') {
      return true
    }
    if (entry === null) {
      return false
    }
    if (!entry || typeof entry !== 'object' || isArray(entry)) {
      return true
    }
    return Object.entries(entry).some(([key, setting]) => {
      if (key === 'org' || key === 'organization') {
        return !isString(setting)
      }
      return key !== 'packages' || !isArray(setting) || !setting.every(isString)
    })
  })
}
