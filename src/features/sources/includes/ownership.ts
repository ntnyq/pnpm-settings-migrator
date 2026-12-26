import { isDeepStrictEqual } from 'node:util'
import { isPlainObject } from '@ntnyq/utils'
import { PNPM_V12_31_MINIMUM_VERSION } from '../../../constants'
import type {
  IncludedWorkspace,
  PnpmWorkspace,
  ResolvedPnpmTarget,
  WorkspaceSettingsFile,
} from '../../../types'
import { supportsMinimumVersion } from '../../compatibility/version'
import { settingEntries, settingSlot } from './selectors'

/**
 * Find a slot's owner, including reservations of every named catalog.
 *
 * @param workspace - Loaded ownership context
 * @param slot - Canonical setting or catalog slot
 *
 * @returns Explicit owner, or the root for unowned settings
 */
export function findSettingOwner(
  workspace: IncludedWorkspace,
  slot: string,
): WorkspaceSettingsFile {
  const owner =
    workspace.owners.get(slot) ??
    (slot.startsWith('catalog:')
      ? workspace.owners.get('catalog:*')
      : undefined)
  const [root] = workspace.files
  if (!root) {
    throw new TypeError('A workspace must have a root settings file.')
  }
  return owner ?? root
}

/**
 * Test whether a delegation of all catalogs overlaps a specific catalog.
 *
 * @param first - Canonical setting or catalog slot
 * @param second - Slot to compare with the first
 *
 * @returns Whether the two slots share an owner reservation
 */
function slotsOverlap(first: string, second: string): boolean {
  return (
    first === second ||
    (first === 'catalog:*' && second.startsWith('catalog:')) ||
    (second === 'catalog:*' && first.startsWith('catalog:'))
  )
}

/**
 * Identify patch settings that pnpm combines with local declarations at install.
 *
 * @param file - Included source and its target-specific ownership rules
 * @param slot - Canonical setting slot
 * @returns Whether the package leaves this slot writable locally
 */
function isSharedPatch(file: WorkspaceSettingsFile, slot: string): boolean {
  return (
    Boolean(file.sharedPatches) &&
    (slot === 'setting:patchedDependencies' ||
      slot === 'setting:allowUnusedPatches')
  )
}

/**
 * Reserve listed slots before checking any file's definitions.
 *
 * @param workspace - Context receiving the ownership reservations
 *
 * @returns Nothing; reservations are populated in place
 *
 * @throws {TypeError} When two sources reserve overlapping settings
 */
export function reserveIncludedSettings(workspace: IncludedWorkspace): void {
  for (const file of workspace.files.slice(1)) {
    for (const slot of (file.slots ?? []).filter(
      name => !isSharedPatch(file, name),
    )) {
      if (
        [...workspace.owners.keys()].some(existing =>
          slotsOverlap(existing, slot),
        )
      ) {
        throw new TypeError(`include has conflicting ownership for ${slot}.`)
      }
      workspace.owners.set(slot, file)
    }
  }
}

/**
 * Identify nested policies covered by delegation of the containing rule map.
 * @param file - Local or package include defining the setting
 * @param key - Physical top-level setting name
 * @param slot - Canonical slot defined by that setting
 * @returns Whether the delegated rule map also permits this nested policy
 */
function hasScopedPolicyDelegation(
  file: WorkspaceSettingsFile,
  key: string,
  slot: string,
): boolean {
  const supportsScope = file.readonly
    ? key === 'patchedDependencies'
    : key === 'permissions' || key === 'overrides'
  return (
    supportsScope &&
    slot === settingSlot(`${key}.unused`) &&
    Boolean(file.slots?.includes(settingSlot(key)))
  )
}

/**
 * Check the explicit and implicit permissions of a physical include.
 * @param file - Include with its declared slots
 * @param setting - Top-level workspace key and canonical ownership slot
 * @param supportsScopedPolicies - Whether pnpm recognizes implicit policies
 * @returns Whether this include may define the slot
 */
function permitsSetting(
  file: WorkspaceSettingsFile,
  setting: [string, string],
  supportsScopedPolicies: boolean,
): boolean {
  const [key, slot] = setting
  return (
    file.slots === undefined ||
    file.slots.some(allowed => slotsOverlap(allowed, slot)) ||
    (supportsScopedPolicies && hasScopedPolicyDelegation(file, key, slot))
  )
}

/**
 * Reconstruct this file under the previous delegation after a partial write.
 * @param file - Local include already validated under the proposed delegation
 * @param settings - Settings physically present in the file
 * @param target - Release controlling implicit policy delegation
 * @returns Only the settings granted by the previous delegation
 */
function selectDelegatedSettings(
  file: WorkspaceSettingsFile,
  settings: PnpmWorkspace,
  target: ResolvedPnpmTarget,
): PnpmWorkspace {
  const scoped = supportsMinimumVersion(
    target.version,
    PNPM_V12_31_MINIMUM_VERSION,
  )
  const accepted: [string, unknown][] = []
  for (const [key, value] of Object.entries(settings)) {
    const denied = new Set(
      settingEntries(key, value)
        .map(([slot]) => slot)
        .filter(slot => !permitsSetting(file, [key, slot], scoped)),
    )
    if (denied.size === 0) {
      accepted.push([key, value])
    } else if (key === 'catalogs' && isPlainObject(value)) {
      const catalogs = Object.entries(value).filter(
        ([name]) => !denied.has(`catalog:${name}`),
      )
      if (catalogs.length) {
        accepted.push([key, Object.fromEntries(catalogs)])
      }
    } else if (!denied.has(settingSlot(key)) && isPlainObject(value)) {
      // The parent slot is granted, so only a grouped option can be denied.
      accepted.push([
        key,
        Object.fromEntries(
          Object.entries(value).filter(
            ([field]) => !denied.has(settingSlot(`${key}.${field}`)),
          ),
        ),
      ])
    }
  }
  return Object.fromEntries(accepted)
}

/**
 * Project a partially written include onto its previous slot grants.
 * @param file - Local file read under the previous include index
 * @param target - Target controlling implicit policy delegation
 * @param proposed - Workspace whose new grants and settings were validated
 * @returns Whether the proposed grants cover settings pending in this file
 */
export function restorePreviousLocalSettings(
  file: WorkspaceSettingsFile,
  target: ResolvedPnpmTarget,
  proposed?: IncludedWorkspace,
): boolean {
  if (!file.parsed || !proposed) {
    return false
  }
  const validated = proposed.files.find(
    candidate =>
      !candidate.readonly &&
      candidate.source === file.source &&
      candidate.path === file.path,
  )
  if (
    !validated?.parsed ||
    !isDeepStrictEqual(file.parsed.value, validated.parsed.value)
  ) {
    return false
  }
  const before = selectDelegatedSettings(file, file.parsed.value, target)
  if (isDeepStrictEqual(before, file.parsed.value)) {
    return false
  }
  file.parsed = { ...file.parsed, value: before }
  return true
}

/**
 * Check one file's definitions and record wildcard ownership.
 *
 * @param workspace - Loaded ownership context
 * @param file - File whose original settings are checked
 * @param target - pnpm release controlling nested policy delegation
 *
 * @returns Nothing; wildcard definitions are recorded in place
 *
 * @throws {TypeError} When settings are undelegated or have multiple owners
 */
export function defineIncludedSettings(
  workspace: IncludedWorkspace,
  file: WorkspaceSettingsFile,
  target: ResolvedPnpmTarget,
): void {
  const supportsScopedPolicies = supportsMinimumVersion(
    target.version,
    PNPM_V12_31_MINIMUM_VERSION,
  )
  for (const [key, value] of Object.entries(file.parsed?.value ?? {})) {
    for (const [slot] of settingEntries(key, value)) {
      if (!permitsSetting(file, [key, slot], supportsScopedPolicies)) {
        throw new TypeError(
          `include source ${file.source} defines an undelegated setting ${slot}.`,
        )
      }
      if (!isSharedPatch(file, slot)) {
        const existing =
          workspace.owners.get(slot) ??
          (slot.startsWith('catalog:')
            ? workspace.owners.get('catalog:*')
            : undefined)
        if (existing && existing !== file) {
          throw new TypeError(`include has conflicting ownership for ${slot}.`)
        }
        workspace.owners.set(slot, file)
      }
    }
  }
}

/**
 * Extract settings owned by writable or read-only files.
 *
 * @param workspace - Effective settings and ownership context
 * @param settings - Settings to partition by ownership
 * @param readonly - Whether to extract the config dependency portion
 *
 * @returns Settings belonging to the requested ownership class
 */
export function selectOwnedSettings(
  workspace: IncludedWorkspace,
  settings: PnpmWorkspace,
  readonly: boolean,
): PnpmWorkspace {
  const selected: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(settings)) {
    if (
      key === 'catalogs' &&
      (value === null || (isPlainObject(value) && !Object.keys(value).length))
    ) {
      if (findSettingOwner(workspace, 'catalog:*').readonly === readonly) {
        selected[key] = structuredClone(value)
      }
    } else if (key === 'catalogs' && isPlainObject(value)) {
      const entries = Object.entries(value).filter(
        ([name]) =>
          findSettingOwner(workspace, `catalog:${name}`).readonly === readonly,
      )
      if (entries.length || (Object.keys(value).length === 0 && !readonly)) {
        selected[key] = Object.fromEntries(entries)
      }
    } else {
      const entries = settingEntries(key, value)
      if (
        entries.some(([slot]) => findSettingOwner(workspace, slot).readonly) ===
        readonly
      ) {
        Object.defineProperty(selected, key, {
          value: structuredClone(value),
          enumerable: true,
          configurable: true,
          writable: true,
        })
      }
    }
  }
  return selected as PnpmWorkspace
}
