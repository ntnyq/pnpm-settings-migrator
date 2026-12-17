import type { PnpmSettings } from '@pnpm/types'
import type {
  PnpmCatalogSettings,
  PnpmHoistingLimits,
  PnpmOverrideSettings,
  PnpmSettingsV12,
} from './pnpm-v12'

/**
 * legacy `pnpm-workspace` types
 */
export interface PnpmWorkspaceLegacy {
  /**
   * Whether workspace projects share a lockfile. pnpm defaults to true.
   */
  sharedWorkspaceLockfile?: boolean
  /**
   * Editor schema reference preserved outside pnpm setting validation.
   */
  $schema?: string
  /**
   * Dependency versions in the default workspace catalog.
   */
  catalog?: Record<string, string>
  /**
   * Dependency version catalogs keyed by catalog name.
   */
  catalogs?: Record<string, Record<string, string>>
  /**
   * Workspace package directory globs, including negated exclusions.
   */
  packages?: string[]
}

/**
 * Deprecated `pnpm` settings in `package.json`
 * @see {@link https://github.com/pnpm/pnpm/blob/main/core/types/CHANGELOG.md#major-changes}
 */
export interface PnpmSettingsDeprecated {
  /**
   * @deprecated
   */
  auditConfig?: {
    /**
     * Legacy CVE exclusions copied to `ignoreGhsas` with a manual-update warning.
     */
    ignoreCves?: string[]
    /**
     * Advisory exclusions used by the structured `audit.ignore` replacement.
     */
    ignoreGhsas?: string[]
  }
  /**
   * @deprecated Use `audit.level` instead.
   */
  auditLevel?: 'critical' | 'high' | 'info' | 'low' | 'moderate'
  /**
   * @deprecated
   */
  allowNonAppliedPatches?: boolean
  /**
   * @deprecated Use `catalogPrune` instead.
   */
  cleanupUnusedCatalogs?: boolean
  /**
   * @deprecated
   */
  ignoredBuiltDependencies?: string[]
  /**
   * @deprecated
   */
  ignoreDepScripts?: boolean
  /**
   * @deprecated
   */
  ignorePatchFailures?: boolean
  /**
   * @deprecated
   */
  managePackageManagerVersions?: boolean
  /**
   * @deprecated
   */
  neverBuiltDependencies?: string[]
  /**
   * @deprecated
   */
  onlyBuiltDependencies?: string[]
  /**
   * @deprecated
   */
  onlyBuiltDependenciesFile?: string
  /**
   * @deprecated
   */
  packageManagerStrict?: boolean
  /**
   * @deprecated
   */
  packageManagerStrictVersion?: boolean
  /**
   * @deprecated
   */
  useNodeVersion?: string
  /**
   * @deprecated
   */
  executionEnv?: {
    /**
     * Legacy runtime version used when `useNodeVersion` is not configured.
     */
    nodeVersion?: string
    /**
     * Additional legacy execution environment fields present in the source.
     */
    [key: string]: unknown
  }
  /**
   * @deprecated Use `sideEffectsCache.read` and
   * `sideEffectsCache.write` instead.
   */
  sideEffectsCacheReadonly?: boolean
}

/**
 * Settings introduced in pnpm v11.
 */
export interface PnpmSettingsV11 {
  /**
   * HTTP proxy; null leaves the proxy unset except in pnpm 11.28.5.
   */
  httpProxy?: string | null
  /**
   * HTTPS proxy; null leaves the proxy unset except in pnpm 11.28.5.
   */
  httpsProxy?: string | null
  /**
   * Proxy bypass setting. Null leaves it unset.
   */
  noProxy?: string | boolean | null
  /**
   * Publish provenance preference. Consumed from workspace configuration by
   * pnpm v11 and pnpm v12 starting with 12.11. Null leaves it unset.
   */
  provenance?: boolean | null
  /**
   * Fail when no workspace project matches a filter. Accepted by pnpm v11 and
   * consumed from workspace configuration by pnpm v12 starting with 12.10.
   */
  failIfNoMatch?: boolean
  /**
   * Let --force install optional dependencies for other platforms
   * (pnpm 11.28+ and 12.7+). Defaults remain controlled by pnpm.
   */
  forceIgnoresPlatform?: boolean
  /**
   * Canonical replacement for the legacy `cleanupUnusedCatalogs` setting.
   */
  catalogPrune?: boolean
  /**
   * Module purge confirmation setting accepted by v11 and rejected by v12.
   */
  confirmModulesPurge?: boolean
  /**
   * Package selectors exempt from release-age checks. Versioned wildcard
   * selectors inside a literal scope are supported in pnpm 12.26+.
   */
  minimumReleaseAgeExclude?: string[] | null
  /**
   * Package selectors exempt from trust policy checks. Versioned wildcard
   * selectors inside a literal scope are supported in pnpm 12.26+.
   */
  trustPolicyExclude?: string[] | null
  /**
   * Release-age exclusion pruning policy preserved by the v11 and v12 targets.
   */
  minimumReleaseAgeExcludePrune?: boolean
  /**
   * Per-project settings accepted by v11 and v12.4 as arrays or package-name maps.
   * Both majors require sharedWorkspaceLockfile: false.
   */
  packageConfigs?:
    | {
        /**
         * Package names matched by this project settings entry.
         */
        match: string[]
        /**
         * Project fields checked against the v11 `packageConfigs` allowlist.
         */
        [key: string]: unknown
      }[]
    | Record<string, Record<string, unknown>>
  /**
   * Package manager failure policy derived from legacy strictness settings.
   */
  pmOnFail?: 'download' | 'error' | 'ignore' | 'warn'
}

/**
 * `pnpm-workspace.yaml` types.
 */
export type PnpmWorkspace = Omit<
  PnpmSettings,
  | 'access'
  | 'autoInstallPeersFromHighestMatch'
  | 'externalDependencies'
  | 'hoistingLimits'
  | 'httpProxy'
  | 'httpsProxy'
  | 'lockfile'
  | 'noProxy'
  | 'overrides'
  | 'patchedDependencies'
  | 'nodeLinker'
  | 'provenance'
  | 'registries'
  | 'requiredScripts'
  | 'sideEffectsCache'
  | 'supportedArchitectures'
  | 'tasks'
  | 'versioning'
> &
  PnpmSettingsDeprecated &
  PnpmSettingsV11 &
  PnpmSettingsV12 &
  Omit<PnpmWorkspaceLegacy, 'catalog'> & {
    /**
     * Default catalog entries in flat form or grouped with options (12.24+).
     */
    catalog?: Record<string, string> | PnpmCatalogSettings
    /**
     * Override selectors in flat form or grouped with their policy (12.24+).
     */
    overrides?: Record<string, string> | PnpmOverrideSettings
    /**
     * Hoisted linker limit. The projects spelling requires pnpm 12.25+.
     */
    hoistingLimits?: PnpmHoistingLimits | null
  }
