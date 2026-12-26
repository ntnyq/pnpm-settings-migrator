import { isDeepStrictEqual } from 'node:util'
import camelcaseKeys from 'camelcase-keys'
import type {
  IncludedWorkspace,
  MigrationSources,
  ParsedPnpmWorkspace,
  ResolveMigrationSourcesOptions,
  WorkspaceFileWrite,
  WorkspaceSettingsFile,
  PnpmWorkspace,
} from '../../types'
import { fsWriteFileIfChanged } from '../../utils/fs'
import { mergeByStrategy } from '../../utils/merge'
import { readIncludedWorkspace } from '../sources/includes/load'
import { UndelegatedSettingError } from '../sources/includes/ownership'
import {
  hasConfigPackagePatchFlag,
  hasPatchRules,
  reportConfigPackagePatchFlag,
} from '../sources/includes/patches'
import { resolveMigrationSources } from './sources'

/**
 * Keep selected settings and their cleanup keys in the original source.
 *
 * @param sources - Collected migration inputs
 * @param keys - Canonical setting names to defer
 * @param warning - Explanation for retaining the settings
 */
function deferIncludedSettings(
  sources: MigrationSources,
  keys: (keyof PnpmWorkspace)[],
  warning: string,
): void {
  for (const key of keys) {
    Reflect.deleteProperty(sources.incomingSettings, key)
    for (const source of [sources.packageJson, sources.npmrc]) {
      Reflect.deleteProperty(source.settings, key)
      source.keys = source.keys.filter(
        original => !Object.hasOwn(camelcaseKeys({ [original]: true }), key),
      )
    }
  }
  sources.warnings.push(warning)
}

/**
 * List config packages that supply or may supply delegated patch rules.
 *
 * @param workspace - Loaded include declarations
 * @returns Packages with rules or without a matching installed document
 */
function patchPackages(workspace: IncludedWorkspace): WorkspaceSettingsFile[] {
  return workspace.files.filter(
    file =>
      file.sharedPatches &&
      file.slots?.includes('setting:patchedDependencies') &&
      (!file.parsed || hasPatchRules(file.parsed.value)),
  )
}

/**
 * Compare a proposed package patch source with the original delegation.
 *
 * @param file - Package referenced by the proposed declarations
 * @param original - Workspace loaded using the original declarations
 * @returns Whether the same package and version already supplied patches
 */
function hasExistingPatchDelegation(
  file: WorkspaceSettingsFile,
  original: IncludedWorkspace,
): boolean {
  return original.files.some(
    existing =>
      existing.source === file.source &&
      existing.slots?.includes('setting:patchedDependencies') &&
      isDeepStrictEqual(existing.packageVersion, file.packageVersion),
  )
}

/**
 * Read the previous effective settings for the change report.
 * @param options - Root and target with the existing on-disk delegation
 * @param proposed - Workspace already validated with the proposed delegation
 * @returns Existing workspace, or undefined when only the root is usable
 */
async function readPreviousWorkspace(
  options: Parameters<typeof readIncludedWorkspace>[0],
  proposed: IncludedWorkspace,
): Promise<IncludedWorkspace | undefined> {
  try {
    return await readIncludedWorkspace(options)
  } catch (error) {
    // A local write can land before its new delegation reaches the root.
    // The proposed workspace has already validated that same local file.
    if (
      !(error instanceof UndelegatedSettingError) ||
      !proposed.files.some(
        file => !file.readonly && file.source === error.source,
      )
    ) {
      throw error
    }
    return undefined
  }
}

/**
 * Resolve incoming declarations before discovering projects from local includes.
 *
 * @param root - Original root YAML and formatting metadata
 * @param options - Legacy sources, target schema, and conflict strategy
 *
 * @returns Loaded ownership context and sources selected against effective settings
 */
export async function resolveIncludedMigration(
  root: ParsedPnpmWorkspace,
  options: ResolveMigrationSourcesOptions,
): Promise<{
  workspace: IncludedWorkspace
  sources: MigrationSources
  before: PnpmWorkspace
  retainLegacyPatchFlag: boolean
}> {
  const initial = await resolveMigrationSources(options)
  const proposed = mergeByStrategy(
    root.value,
    initial.incomingSettings,
    options.strategy,
  )
  const proposedWorkspace = await readIncludedWorkspace({
    root,
    cwd: options.cwd,
    target: options.target,
    include: proposed.include,
    configDependencies: proposed.configDependencies,
    strategy: options.strategy,
  })
  let workspace = proposedWorkspace
  const packages = patchPackages(workspace)
  const unavailable = packages.filter(file => !file.parsed)
  let original: IncludedWorkspace | undefined = undefined
  let deferDelegation = false
  if (
    unavailable.length &&
    (hasPatchRules(workspace.value) || packages.length > 1)
  ) {
    const current = await readIncludedWorkspace({
      root,
      cwd: options.cwd,
      target: options.target,
    })
    original = current
    deferDelegation =
      packages.some(file => !hasExistingPatchDelegation(file, current)) ||
      !isDeepStrictEqual(
        current.value.patchedDependencies,
        workspace.value.patchedDependencies,
      )
    if (deferDelegation) {
      workspace = current
    }
  }
  const retainLegacyPatchFlag =
    hasConfigPackagePatchFlag(proposedWorkspace) ||
    hasConfigPackagePatchFlag(workspace)
  const sources =
    workspace.include === undefined
      ? initial
      : await resolveMigrationSources({
          ...options,
          pnpmWorkspace: workspace.value,
        })
  if (deferDelegation) {
    deferIncludedSettings(
      sources,
      ['include', 'configDependencies'],
      'Kept include and config dependency changes in their sources until the declared config package can be checked against existing patches.',
    )
  }
  if (
    retainLegacyPatchFlag &&
    (Object.hasOwn(sources.incomingSettings, 'allowUnusedPatches') ||
      Object.hasOwn(sources.incomingSettings, 'allowNonAppliedPatches'))
  ) {
    deferIncludedSettings(
      sources,
      ['allowUnusedPatches', 'allowNonAppliedPatches'],
      'Kept the legacy patch flag in its source because a read-only config package may control allowUnusedPatches.',
    )
  }
  if (
    unavailable.length > 0 &&
    Object.hasOwn(sources.incomingSettings, 'patchedDependencies')
  ) {
    // An unavailable package may add a second spelling of a local selector.
    // Defer only the patch map, even when the local YAML already matches it.
    deferIncludedSettings(
      sources,
      ['patchedDependencies'],
      'Kept patchedDependencies in its source until the declared config dependency is installed and its patch selectors can be checked.',
    )
  }
  let beforeWorkspace = original
  if (!beforeWorkspace) {
    if (
      isDeepStrictEqual(root.value.include, workspace.include) &&
      (proposed.configDependencies === undefined ||
        isDeepStrictEqual(
          workspace.value.configDependencies,
          proposed.configDependencies,
        ))
    ) {
      beforeWorkspace = workspace
    } else if (root.value.include !== undefined) {
      beforeWorkspace = await readPreviousWorkspace(
        {
          root,
          cwd: options.cwd,
          target: options.target,
        },
        workspace,
      )
    }
  }
  const before = beforeWorkspace
    ? reportConfigPackagePatchFlag(beforeWorkspace, beforeWorkspace.value)
    : root.value
  return {
    workspace,
    sources,
    before: structuredClone(before),
    retainLegacyPatchFlag,
  }
}

/**
 * Write every local owner before legacy source cleanup is allowed.
 *
 * @param files - Rendered local include destinations
 * @returns Absolute paths whose contents changed
 */
export async function persistIncludedWorkspace(
  files: WorkspaceFileWrite[],
): Promise<string[]> {
  const changed: string[] = []
  for (const file of files) {
    if (await fsWriteFileIfChanged(file.path, file.content)) {
      changed.push(file.path)
    }
  }
  return changed
}
