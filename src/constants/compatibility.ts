import type { CompatibilityTarget } from '../types'

/**
 * pnpm major version that introduced the v11 settings schema.
 */
const PNPM_V11_MAJOR = 11

/**
 * pnpm major version that introduced the v12 compatibility target.
 */
const PNPM_V12_MAJOR = 12

/**
 * Workspace schemas available for detected and explicitly requested versions.
 */
export const PNPM_COMPATIBILITY_BY_MAJOR: ReadonlyMap<
  number,
  Exclude<CompatibilityTarget, 'auto'>
> = new Map([
  [PNPM_V11_MAJOR, 'v11'],
  [PNPM_V12_MAJOR, 'v12'],
])
