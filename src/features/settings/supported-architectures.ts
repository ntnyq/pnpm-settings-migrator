import { isArray, isPlainObject, isString } from '@ntnyq/utils'
import {
  ADDITIONAL_PLATFORM_CPU_PATTERN,
  ARCHITECTURE_AXIS_FIELDS,
  ARCHITECTURE_POLICY_FIELDS,
  LEGACY_PLATFORM_CPU_PATTERN,
  MAX_PLATFORM_TAG_NUMBER,
  NODE_PLATFORM_OS_PATTERN,
  PLATFORM_CPU_ALIASES,
  PLATFORM_FLOOR_PATTERNS,
  PNPM_V12_5_MINIMUM_VERSION,
  PNPM_V12_18_MINIMUM_VERSION,
  PNPM_V12_26_MINIMUM_VERSION,
} from '../../constants'
import type { ResolvedPnpmTarget } from '../../types'
import { supportsMinimumVersion } from '../compatibility/version'

/**
 * Split a platform name or a legacy Rust triple without rewriting source values.
 *
 * @param entry - Platform list entry
 * @param extended - Whether additional Node.js platforms are supported
 * @param coverage - Whether to normalize CPU aliases for a coverage comparison
 *
 * @returns System, architecture and remaining tag parts, or undefined
 */
function parsePlatform(
  entry: string,
  extended: boolean,
  coverage = false,
): [string, string, ...string[]] | undefined {
  const [head = '', cpu = '', ...parts] = entry.split('-')
  const normalizedCpu = coverage ? (PLATFORM_CPU_ALIASES.get(cpu) ?? cpu) : cpu
  const knownOs = extended
    ? NODE_PLATFORM_OS_PATTERN.test(head)
    : ['linux', 'darwin', 'win32'].includes(head)
  if (knownOs) {
    if (
      LEGACY_PLATFORM_CPU_PATTERN.test(cpu) ||
      (extended && ADDITIONAL_PLATFORM_CPU_PATTERN.test(normalizedCpu))
    ) {
      return [head, normalizedCpu, ...parts]
    }
    return undefined
  }
  const tripleCpu = coverage ? (PLATFORM_CPU_ALIASES.get(head) ?? head) : head
  if (
    !LEGACY_PLATFORM_CPU_PATTERN.test(head) &&
    !(coverage && tripleCpu === 'loong64')
  ) {
    return undefined
  }
  const system = [cpu, ...parts].join('-')
  if (system === 'apple-darwin') {
    return ['darwin', tripleCpu]
  }
  if (system === 'pc-windows-msvc') {
    return ['win32', tripleCpu]
  }
  const libc = system.replace(/^unknown-linux-/u, '')
  if (/^(?:gnu|glibc|musl|(?:manylinux|musllinux)_\d+_\d+)$/u.test(libc)) {
    return ['linux', tripleCpu, libc]
  }
  return undefined
}

/**
 * Validate floor and ABI numbers as canonical unsigned 32-bit decimals.
 *
 * @param part - One accepted tag part containing decimal components
 *
 * @returns Whether all its numbers fit pnpm's tag parser
 */
function hasValidTagNumbers(part: string): boolean {
  return (part.match(/\d+/gu) ?? []).every(
    number =>
      (number === '0' || !number.startsWith('0')) &&
      Number(number) <= MAX_PLATFORM_TAG_NUMBER,
  )
}

/**
 * Validate the platform tag vocabulary after normalizing legacy libc spellings.
 *
 * @param os - Recognized Node.js system name
 * @param parts - Parts after the CPU, in their original order
 *
 * @returns Whether pnpm 12.18 consumes this platform tag
 */
function hasValidExtendedParts(os: string, parts: string[]): boolean {
  let family: string | undefined = undefined
  const normalized: string[] = []
  for (const part of parts) {
    if (!part) {
      return false
    }
    const isGlibc = /^(?:gnu|glibc|manylinux_\d+_\d+)$/u.test(part)
    const isMusl = /^(?:musl|musllinux_\d+_\d+)$/u.test(part)
    if (isGlibc || isMusl) {
      const nextFamily = isGlibc ? 'glibc' : 'musl'
      if (os !== 'linux' || (family && family !== nextFamily)) {
        return false
      }
      family = nextFamily
    }
    if (!['gnu', 'glibc'].includes(part)) {
      normalized.push(part.startsWith('musllinux_') && isMusl ? 'musl' : part)
    }
  }
  const suffix = normalized.join('-')
  const abi = '(?:napi|node|electron)\\d+'
  const floor = PLATFORM_FLOOR_PATTERNS[os]
  const pattern = floor ? `^(?:${floor}(?:-${abi})?|${abi})?$` : `^(?:${abi})?$`
  return (
    new RegExp(pattern, 'u').test(suffix) &&
    normalized.every(hasValidTagNumbers)
  )
}

/**
 * Canonicalize a coverage entry for comparison without changing its source.
 *
 * @param entry - Untrusted platform name
 * @returns Coverage identity, or undefined for an invalid entry
 */
function normalizeCoveragePlatform(entry: unknown): string | undefined {
  if (!isString(entry) || /\s/u.test(entry)) {
    return undefined
  }
  if (entry === 'current') {
    return entry
  }
  const platform = parsePlatform(entry, true, true)
  if (!platform) {
    return undefined
  }
  const [os, cpu, ...parts] = platform
  if (!hasValidExtendedParts(os, parts)) {
    return undefined
  }
  return [
    os,
    cpu,
    ...parts.filter(part => !['gnu', 'glibc'].includes(part)),
  ].join('-')
}

/**
 * Validate pnpm 12.26 coverage lists and reject mixed axis and policy forms.
 *
 * @param value - Untrusted architecture mapping
 * @param target - Release controlling architecture policy support
 * @returns Whether a platform policy cannot migrate
 */
function hasIncompatiblePlatformPolicy(
  value: Record<string, unknown>,
  target: ResolvedPnpmTarget,
): boolean {
  const policyFields: readonly string[] = ARCHITECTURE_POLICY_FIELDS
  const axisFields: readonly string[] = ARCHITECTURE_AXIS_FIELDS
  if (!policyFields.some(field => Object.hasOwn(value, field))) {
    return false
  }
  if (!supportsMinimumVersion(target.version, PNPM_V12_26_MINIMUM_VERSION)) {
    return true
  }
  const hasPolicyLists = policyFields.some(
    field => Object.hasOwn(value, field) && value[field] !== null,
  )
  const platforms = new Map<string, string[]>()
  for (const [field, list] of Object.entries(value)) {
    if (policyFields.includes(field)) {
      if (list !== null) {
        if (!isArray(list) || !list.length) {
          return true
        }
        const normalized = list.map(normalizeCoveragePlatform)
        if (!normalized.every(isString)) {
          return true
        }
        platforms.set(field, normalized)
      }
    } else if (
      !axisFields.includes(field) ||
      (list !== null &&
        (hasPolicyLists || !isArray(list) || !list.every(isString)))
    ) {
      return true
    }
  }
  const resolve = platforms.get('resolve')
  if (!resolve) {
    return false
  }
  const uncovered = new Set(
    [
      ...(platforms.get('fetch') ?? []),
      ...(platforms.get('required') ?? []),
    ].filter(platform => platform !== 'current' && !resolve.includes(platform)),
  )
  // Only pnpm can check whether an unresolved name matches the install host.
  return uncovered.size > (resolve.includes('current') ? 1 : 0)
}

/**
 * Validate one entry using the exact target's platform vocabulary.
 *
 * @param entry - Untrusted array item
 * @param extended - Whether floor, ABI and additional Node.js platforms work
 *
 * @returns Whether the selected release accepts the complete entry
 */
function isSupportedPlatform(entry: unknown, extended: boolean): boolean {
  if (!isString(entry) || /\s/u.test(entry)) {
    return false
  }
  if (entry === 'current') {
    return true
  }
  const parsed = parsePlatform(entry, extended)
  if (!parsed) {
    return false
  }
  const [os = '', , ...parts] = parsed
  if (extended) {
    return hasValidExtendedParts(os, parts)
  }
  return (
    parts.length === 0 ||
    (os === 'linux' &&
      parts.length === 1 &&
      /^(?:gnu|glibc|musl|(?:manylinux|musllinux)_\d+_\d+)$/u.test(
        parts[0] ?? '',
      ))
  )
}

/**
 * Reject a platform list or policy when any part is incompatible.
 *
 * @param key - Canonical setting name
 * @param value - Incoming or existing workspace value
 * @param target - Confirmed target version and major schema
 *
 * @returns Whether the architecture setting must remain in its source
 */
export function hasIncompatibleSupportedArchitectures(
  key: string,
  value: unknown,
  target: ResolvedPnpmTarget,
): boolean {
  if (key !== 'supportedArchitectures') {
    return false
  }
  if (isPlainObject(value)) {
    return hasIncompatiblePlatformPolicy(value, target)
  }
  if (!isArray(value)) {
    return false
  }
  const extended = supportsMinimumVersion(
    target.version,
    PNPM_V12_18_MINIMUM_VERSION,
  )
  return (
    !supportsMinimumVersion(target.version, PNPM_V12_5_MINIMUM_VERSION) ||
    !value.every(entry => isSupportedPlatform(entry, extended))
  )
}
