import type { PnpmSettingsCapability } from '../types'

/**
 * Workspace settings first consumed by pnpm v12 in 12.6.0.
 */
export const PNPM_V12_6_WORKSPACE_SETTINGS: readonly string[] = [
  'autoDedupe',
  'loglevel',
  'progress',
  'saveTypes',
  'tagVersionPrefix',
]

/**
 * Release introducing platform lists, registry ecosystems, and Python options.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_5_MINIMUM_VERSION = [12, 5, 0] as const

/**
 * Release introducing package routes in Python registry declarations.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_5_1_MINIMUM_VERSION = [12, 5, 1] as const

/**
 * Release introducing forceIgnoresPlatform and filtering dynamic user agents.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_MINIMUM_VERSION = [11, 28, 0] as const

/**
 * Release validating patch path maps before reading them.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_1_MINIMUM_VERSION = [11, 28, 1] as const

/**
 * Release validating allowBuilds maps before reading them.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_3_MINIMUM_VERSION = [11, 28, 3] as const

/**
 * Release validating workspace booleans and string arrays.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_4_MINIMUM_VERSION = [11, 28, 4] as const

/**
 * Release validating proxy URL protocols.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_5_MINIMUM_VERSION = [11, 28, 5] as const

/**
 * Release restoring null proxy values as unset configuration.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_6_MINIMUM_VERSION = [11, 28, 6] as const

/**
 * Release adding force, publishing, and reporter settings.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_7_MINIMUM_VERSION = [12, 7, 0] as const

/**
 * Release restricting global shims to trusted configuration.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_8_2_MINIMUM_VERSION = [12, 8, 2] as const

/**
 * Release introducing per-registry network concurrency limits.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_9_MINIMUM_VERSION = [12, 9, 0] as const

/**
 * Release introducing loaded linking and lockfile resolution settings.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_10_MINIMUM_VERSION = [12, 10, 0] as const

/**
 * Release introducing package permissions, agent skills, and workspace provenance.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_11_MINIMUM_VERSION = [12, 11, 0] as const

/**
 * Release canonicalizing npm's HTTPS and protocol-relative registry aliases.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_11_1_MINIMUM_VERSION = [12, 11, 1] as const

/**
 * Release introducing remote cache configuration and missing peer types.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_12_MINIMUM_VERSION = [12, 12, 0] as const

/**
 * Release reserving the tool registry prefix.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_12_1_MINIMUM_VERSION = [12, 12, 1] as const

/**
 * Release introducing package map options and file-based store indexes.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_13_MINIMUM_VERSION = [12, 13, 0] as const

/**
 * Release introducing side-effects cache exclusions.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_14_MINIMUM_VERSION = [12, 14, 0] as const

/**
 * Release adding unpacked tarball limits and fixing v11 peer/external settings.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_7_MINIMUM_VERSION = [11, 28, 7] as const

/**
 * Release adding boot policy, tar integrity, and unpacked tarball limits.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_15_MINIMUM_VERSION = [12, 15, 0] as const

/**
 * Release introducing pnpr registry declarations in v11.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_28_9_MINIMUM_VERSION = [11, 28, 9] as const

/**
 * Release consuming TLS, runtime, script requirements, and dist-tag settings.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_16_MINIMUM_VERSION = [12, 16, 0] as const

/**
 * Release consuming version/publish settings and grouped or wildcard overrides.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_17_MINIMUM_VERSION = [12, 17, 0] as const

/**
 * Release introducing chosen skill lists and extended platform tags.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_18_MINIMUM_VERSION = [12, 18, 0] as const

/**
 * Release introducing project-scoped optional peers and lockfile format options.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_19_MINIMUM_VERSION = [12, 19, 0] as const

/**
 * Release validating release age, proxy bypass, and cache exclusions.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V11_29_MINIMUM_VERSION = [11, 29, 0] as const

/**
 * Release adding reference time, linker options, and publish access settings.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_23_MINIMUM_VERSION = [12, 23, 0] as const

/**
 * Release accepting grouped package maps and rejecting multiple override parents.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_24_MINIMUM_VERSION = [12, 24, 0] as const

/**
 * Release accepting the projects hoisting limit.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_25_MINIMUM_VERSION = [12, 25, 0] as const

/**
 * Release adding platform policies, build cache keys, and scoped exclusions.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_26_MINIMUM_VERSION = [12, 26, 0] as const

/**
 * Release consuming GitHub release tool declarations and reserving their prefix.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_27_MINIMUM_VERSION = [12, 27, 0] as const

/**
 * Release recognizing published private packages in the versioning section.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_28_MINIMUM_VERSION = [12, 28, 0] as const

/**
 * Release accepting Zstandard archives for GitHub release tools.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_29_MINIMUM_VERSION = [12, 29, 0] as const

/**
 * Release introducing structured patches and project skill directory restrictions.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_30_MINIMUM_VERSION = [12, 30, 0] as const

/**
 * Release adding unused rule pruning and restoring project skill directories.
 */
// eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
export const PNPM_V12_31_MINIMUM_VERSION = [12, 31, 0] as const

/**
 * Non-optional Python arrays that no longer deserialize null from pnpm 12.18.
 */
export const PNPM_PYTHON_ARRAY_SETTINGS: readonly string[] = [
  'extras',
  'groups',
  'versions',
  'overrides',
  'constraints',
]

/**
 * Workspace settings first consumed by pnpm v12 in 12.16.0.
 */
export const PNPM_V12_16_WORKSPACE_SETTINGS: readonly string[] = [
  'localAddress',
  'requiredScripts',
  'runtime',
  'strictSsl',
  'tag',
]

/**
 * Workspace settings first consumed by pnpm v12 in 12.11.0.
 */
export const PNPM_V12_11_WORKSPACE_SETTINGS: readonly string[] = [
  'permissions',
  'skills',
  'provenance',
]

/**
 * Workspace settings first consumed by pnpm v12 in 12.10.0.
 */
export const PNPM_V12_10_WORKSPACE_SETTINGS: readonly string[] = [
  'failIfNoMatch',
]

/**
 * Workspace settings first consumed by pnpm v12 in 12.7.0.
 */
export const PNPM_V12_7_WORKSPACE_SETTINGS: readonly string[] = [
  'forceIgnoresPlatform',
  'publishWaitTimeout',
  'reporter',
]

/**
 * Version-gated settings. Add a release entry only when supported fields change.
 *
 * @see https://github.com/pnpm/pnpm/blob/v12.4.0/pnpm/crates/config/src/workspace_yaml.rs
 */
export const PNPM_SETTINGS_CAPABILITIES: readonly PnpmSettingsCapability[] = [
  {
    minimumVersion: PNPM_V12_27_MINIMUM_VERSION,
    workspaceFields: ['ghReleaseTools'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_23_MINIMUM_VERSION,
    workspaceFields: [
      'access',
      'editor',
      'referenceTime',
      'warnUnusedOverrides',
    ],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_19_MINIMUM_VERSION,
    workspaceFields: ['projectScopedOptionalPeers'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_17_MINIMUM_VERSION,
    workspaceFields: ['gitTagVersion', 'publishBranch'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_16_MINIMUM_VERSION,
    workspaceFields: PNPM_V12_16_WORKSPACE_SETTINGS,
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V11_28_7_MINIMUM_VERSION,
    workspaceFields: [
      'autoInstallPeersFromHighestMatch',
      'externalDependencies',
      'maxTarballUnpackedSize',
    ],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_15_MINIMUM_VERSION,
    workspaceFields: ['bootConfig', 'include', 'maxTarballUnpackedSize'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_13_MINIMUM_VERSION,
    workspaceFields: ['nodePackageMap', 'storeIndexFormat'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_12_MINIMUM_VERSION,
    workspaceFields: ['addMissingPeerTypes', 'remoteCache'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_11_MINIMUM_VERSION,
    workspaceFields: PNPM_V12_11_WORKSPACE_SETTINGS,
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V11_28_MINIMUM_VERSION,
    workspaceFields: ['forceIgnoresPlatform'],
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_7_MINIMUM_VERSION,
    workspaceFields: PNPM_V12_7_WORKSPACE_SETTINGS,
    taskFields: [],
  },
  {
    minimumVersion: PNPM_V12_10_MINIMUM_VERSION,
    workspaceFields: PNPM_V12_10_WORKSPACE_SETTINGS,
    taskFields: [],
  },
  {
    // eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
    minimumVersion: [11, 27, 0],
    workspaceFields: ['trustPolicyExcludePrune'],
    taskFields: [],
  },
  {
    // eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
    minimumVersion: [12, 4, 0],
    workspaceFields: [
      'cargo',
      'packageConfigs',
      'pipelineBase',
      'pipelines',
      'python',
      'trustPolicyExcludePrune',
    ],
    taskFields: ['cache', 'cargoTargetDir', 'env', 'inputs', 'outputs'],
  },
  {
    minimumVersion: PNPM_V12_5_MINIMUM_VERSION,
    workspaceFields: ['concurrencyGroups'],
    taskFields: ['concurrencyGroup'],
  },
  {
    // eslint-disable-next-line no-magic-numbers -- Exact release components are capability data.
    minimumVersion: [12, 6, 0],
    workspaceFields: PNPM_V12_6_WORKSPACE_SETTINGS,
    taskFields: ['priority'],
  },
]

/**
 * Known workspace fields that require a confirmed version.
 */
export const PNPM_VERSIONED_WORKSPACE_SETTINGS = new Set(
  PNPM_SETTINGS_CAPABILITIES.flatMap(capability => capability.workspaceFields),
)
