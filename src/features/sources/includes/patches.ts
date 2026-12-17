import { realpath, stat } from 'node:fs/promises'
import { isPlainObject, isString } from '@ntnyq/utils'
import { isAbsolute, relative, resolve } from 'pathe'
import type {
  IncludedWorkspace,
  PnpmWorkspace,
  WorkspaceSettingsFile,
} from '../../../types'
import { getPackageMapSection } from '../../../utils/package-maps'
import { hasInvalidPatchSelectors } from '../../settings/patches'

/**
 * Read only package selectors, excluding a section's default policy.
 *
 * @param settings - Settings from one physical owner
 * @returns Patch map before any path resolution
 */
function patchRules(settings?: PnpmWorkspace): Record<string, unknown> {
  const value = settings?.patchedDependencies
  const rules =
    getPackageMapSection('patchedDependencies', value)?.rules ?? value
  return isPlainObject(rules) ? rules : {}
}

/**
 * Check whether a configuration document contains patch selectors.
 *
 * @param settings - Settings from a loaded workspace or config package
 * @returns Whether the document supplies at least one patch rule
 */
export function hasPatchRules(settings: PnpmWorkspace): boolean {
  return Object.keys(patchRules(settings)).length > 0
}

/**
 * Check for a package-supplied legacy patch flag or an unresolved delegation.
 * pnpm overlays package flags on the local scalar. Grouped package policies
 * apply to individual package rules instead.
 *
 * @param workspace - Workspace and config package files
 * @returns Whether a config package may control the legacy flag
 */
export function hasConfigPackagePatchFlag(
  workspace: IncludedWorkspace,
): boolean {
  return workspace.files.some(
    file =>
      file.sharedPatches &&
      file.slots?.includes('setting:allowUnusedPatches') &&
      (!file.parsed || Object.hasOwn(file.parsed.value, 'allowUnusedPatches')),
  )
}

/**
 * Return the reported settings with the last installed package's legacy flag.
 * Keep the supplied workspace values available for writing their local files.
 *
 * @param workspace - Loaded include files in declaration order
 * @param settings - Writable settings and other included configuration
 * @returns A snapshot with pnpm's config-package scalar precedence
 */
export function reportConfigPackagePatchFlag(
  workspace: IncludedWorkspace,
  settings: PnpmWorkspace,
): PnpmWorkspace {
  const provider = workspace.files.findLast(
    file =>
      file.sharedPatches &&
      file.parsed &&
      Object.hasOwn(file.parsed.value, 'allowUnusedPatches'),
  )
  return provider?.parsed
    ? {
        ...settings,
        allowUnusedPatches: provider.parsed.value.allowUnusedPatches,
      }
    : settings
}

/**
 * Check package-relative paths without copying them to a writable destination.
 *
 * @param settings - Installed config dependency settings
 * @param root - Canonical package root
 * @param directory - Directory of the YAML entry
 * @returns A promise resolved after every patch path is checked
 */
export async function assertPackagePatchPaths(
  settings: PnpmWorkspace,
  root: string,
  directory: string,
): Promise<void> {
  for (const entry of Object.values(patchRules(settings))) {
    const path = isPlainObject(entry) ? entry.path : entry
    if (
      !isString(path) ||
      !path ||
      isAbsolute(path) ||
      path.includes(':') ||
      /^[~$]/u.test(path)
    ) {
      throw new TypeError(
        'Included patch path must be relative to its config dependency.',
      )
    }
    const file = await realpath(resolve(directory, path))
    const location = relative(root, file)
    if (
      location === '..' ||
      location.startsWith('../') ||
      isAbsolute(location) ||
      !(await stat(file)).isFile()
    ) {
      throw new TypeError(
        'Included patch must resolve to a file inside its config dependency.',
      )
    }
  }
}

/**
 * Equal selector spellings use local precedence. Distinct spellings for one
 * exact version would make the combined workspace fail during installation.
 *
 * @param files - Writable and installed configuration sources
 * @returns Nothing if the combined selectors are valid
 */
export function assertCombinedPatchSelectors(
  files: WorkspaceSettingsFile[],
): void {
  if (
    !files.some(
      file => file.sharedPatches && file.parsed?.value.patchedDependencies,
    )
  ) {
    return
  }
  const keys = new Set(
    files.flatMap(file => Object.keys(patchRules(file.parsed?.value))),
  )
  if (hasInvalidPatchSelectors(keys)) {
    throw new TypeError(
      'Included patches have conflicting or invalid version selectors.',
    )
  }
}
