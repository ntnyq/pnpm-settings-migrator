import type {
  PnpmSettings,
  RegistryDeclaration,
  SideEffectsCacheSettings,
  VersioningSettings,
} from '@pnpm/types'

/**
 * Policy used by pnpm v12's project-aware global shims.
 */
export type GlobalShimPolicy = boolean | 'always' | 'auto' | 'prompt'

/**
 * Task configuration with caching, concurrency groups, and pnpm 12.6 priority.
 *
 * @see https://github.com/pnpm/pnpm/blob/v12.6.0/pnpm/crates/config/src/workspace_yaml/sections.rs
 */
export interface PnpmTaskSettings {
  /**
   * Maximum concurrent executions of this task.
   */
  concurrency?: number
  /**
   * Machine-wide concurrency group to count this task against (pnpm 12.5+).
   */
  concurrencyGroup?: string
  /**
   * Signed 32-bit priority within a concurrency group; higher runs first
   * (pnpm 12.6+). Omitted means zero.
   */
  priority?: number
  /**
   * Prerequisite tasks; a caret prefix refers to workspace dependencies.
   */
  dependsOn?: string[]
  /**
   * Project-relative output globs; declaring this field enables caching.
   */
  outputs?: string[]
  /**
   * Input globs used for the cache key; a plus prefix adds to default inputs.
   */
  inputs?: string[]
  /**
   * Environment variable names whose values participate in the cache key.
   */
  env?: string[]
  /**
   * Set to false to disable caching despite declared outputs.
   */
  cache?: boolean
  /**
   * Project-relative Cargo target directory used for local state snapshots.
   */
  cargoTargetDir?: string
}

/**
 * Python dependency management configuration introduced in pnpm 12.4.0.
 */
export interface PnpmPythonSettings {
  /**
   * Enable Python dependency management.
   */
  enabled?: boolean
  /**
   * Python interpreter executable.
   */
  executable?: string
  /**
   * Python package index URL accepted by pnpm 12.4.
   * @deprecated pnpm 12.5+ uses a registries entry with ecosystem: pypi.
   */
  indexUrl?: string
  /**
   * Optional Python dependency extras to install.
   */
  extras?: string[]
  /**
   * Python dependency groups to install.
   */
  groups?: string[]
  /**
   * Python versions to resolve the lockfile for (pnpm 12.5+).
   */
  versions?: string[]
  /**
   * Python requirements that override dependency versions (pnpm 12.5+).
   */
  overrides?: string[]
  /**
   * Additional constraints on Python dependency versions (pnpm 12.5+).
   */
  constraints?: string[]
}

/**
 * Cargo dependency management configuration introduced in pnpm 12.4.0.
 */
export interface PnpmCargoSettings {
  /**
   * Enable Cargo dependency management.
   */
  enabled?: boolean
  /**
   * Cargo registry index URL accepted by pnpm 12.4.
   * @deprecated pnpm 12.5+ uses a registries entry with ecosystem: cargo.
   */
  indexUrl?: string
}

/**
 * URL-keyed registry declaration with pnpm 12.5 ecosystem support.
 */
export interface PnpmRegistryDeclaration extends Omit<
  RegistryDeclaration,
  'serverType'
> {
  /**
   * Registry protocol; pnpr requires pnpm 11.28.9+ or 12.15+.
   */
  serverType?: 'npm' | 'artifactory' | 'pnpr' | null
  /**
   * Positive integer limiting requests to this registry's origin within the
   * global networkConcurrency limit (pnpm 12.9+). Null leaves it unset.
   */
  networkConcurrency?: number | null
  /**
   * Package ecosystem served by the registry; omitted means npm (pnpm 12.5+).
   */
  ecosystem?: 'cargo' | 'npm' | 'pypi'
  /**
   * Python package names or trailing-prefix patterns; * selects the default
   * index (pnpm 12.5.1+).
   */
  packages?: string[]
}

/**
 * Command linked from a GitHub release asset in pnpm 12.27+.
 */
export interface PnpmReleaseToolFile {
  /**
   * Name of the command in the bin directory.
   */
  name: string
  /**
   * Template for the program's path inside the archive.
   */
  src?: string | null
}

/**
 * Asset and command settings shared by a repository and its platform overrides.
 */
export interface PnpmReleaseToolAsset {
  /**
   * Template for the name of an asset in the repository's GitHub release.
   */
  asset?: string | null
  /**
   * Archive format or raw executable. Defaults to detection from the asset name.
   * The tar.zst format requires pnpm 12.29 or newer with a native executable.
   */
  format?:
    | 'tar.gz'
    | 'tgz'
    | 'tar.xz'
    | 'txz'
    | 'tar.zst'
    | 'zip'
    | 'raw'
    | 'gz'
    | null
  /**
   * Append the declared archive extension when the asset name lacks one.
   */
  append_ext?: boolean | null
  /**
   * Complete Windows executable names with .exe where needed.
   */
  complete_windows_ext?: boolean | null
  /**
   * Commands exposed by the installed tool.
   */
  files?: PnpmReleaseToolFile[] | null
  /**
   * Text substitutions for platform names in asset and command templates.
   */
  replacements?: Record<string, string> | null
}

/**
 * Asset fields for matching platforms. pnpm applies the first matching entry.
 */
export interface PnpmReleaseToolOverride extends PnpmReleaseToolAsset {
  /**
   * Operating system in Go's platform vocabulary.
   */
  goos?: 'linux' | 'darwin' | 'windows' | null
  /**
   * Architecture in Go's platform vocabulary.
   */
  goarch?: 'amd64' | 'arm64' | null
}

/**
 * Configuration for a single owner/repository key in ghReleaseTools.
 */
export interface PnpmReleaseToolEntry extends PnpmReleaseToolAsset {
  /**
   * Prefix a release tag must have before its version.
   */
  version_prefix?: string | null
  /**
   * Operating systems, architectures, system/architecture pairs, or all.
   */
  supported_envs?: string[] | null
  /**
   * Asset and command changes applied per platform, in first-match order.
   */
  overrides?: PnpmReleaseToolOverride[] | null
}

/**
 * Loaded linker options introduced in pnpm 12.10.0.
 */
export interface PnpmLoadedNodeLinkerSettings {
  /**
   * Load dependencies through pnpm's loader instead of materializing a full tree.
   */
  type: 'loaded'
  /**
   * Packages whose complete dependency trees use the global virtual store.
   */
  excluded?: string[]
}

/**
 * Isolated linker options introduced in pnpm 12.23.0.
 */
export interface PnpmIsolatedNodeLinkerSettings {
  /**
   * Select the isolated linker.
   */
  type: 'isolated'
  /**
   * Toggle hoisting or set either hoist pattern list. Null leaves it unset.
   */
  hoist?: boolean | PnpmNodeLinkerHoistPatterns | null
}

/**
 * Hoisting patterns accepted by the isolated linker.
 */
export interface PnpmNodeLinkerHoistPatterns {
  /**
   * Patterns hoisted into the project modules directory.
   */
  public?: string[] | null
  /**
   * Patterns hoisted into the virtual store modules directory.
   */
  private?: string[] | null
}

/**
 * Where the hoisted linker may place dependencies. The projects spelling
 * was introduced in pnpm 12.25.0.
 */
export type PnpmHoistingLimits =
  | 'none'
  | 'workspaces'
  | 'projects'
  | 'dependencies'

/**
 * Hoisted linker options introduced in pnpm 12.23.0.
 */
export interface PnpmHoistedNodeLinkerSettings {
  /**
   * Select the hoisted linker.
   */
  type: 'hoisted'
  /**
   * Limit where dependencies can be hoisted. Null leaves the limit unset.
   */
  hoistingLimits?: PnpmHoistingLimits | null
}

/**
 * Release management settings with the pnpm 12.23 addition.
 */
export interface PnpmVersioningSettings extends VersioningSettings {
  /**
   * Include private packages in `pnpm change` (12.23+). Defaults to true.
   */
  includePrivatePackages?: boolean | null
  /**
   * Private packages treated as published by `pnpm version -r` (12.28+).
   * Accepts workspace package names and `./`-prefixed directories.
   */
  publishedPrivatePackages?: string[]
}

/**
 * Lockfile object options introduced in pnpm 12.10.0.
 */
export interface PnpmLockfileSettings {
  /**
   * Lockfile output format (pnpm 12.19+). v13 is experimental; null uses v9.
   */
  format?: 'v9' | 'v13' | null
  /**
   * Include resolution-affecting configuration in the lockfile. Null uses pnpm's
   * default; an empty options object also enables the lockfile.
   */
  includeResolutionSettings?: boolean | null
  /**
   * Hash the downloaded resource or its uncompressed tar (pnpm 12.15+).
   * Null leaves pnpm's default effective.
   */
  integrityTarget?: 'resource' | 'tar' | null
}

/**
 * Dependency capabilities introduced in pnpm 12.11.0. Null leaves a capability
 * unset; accepted skill decisions depend on the target release.
 */
export interface PnpmPackagePermissions {
  /**
   * Lifecycle script decision, taking precedence over the matching allowBuilds
   * entry when boolean. An undecided string leaves that entry effective.
   */
  build?: boolean | string | null
  /**
   * Whether pnpm may link all agent skills, or the chosen skill names (12.18+).
   * String prompts are accepted only before 12.18; an empty list denies all.
   */
  skills?: boolean | string | string[] | null
}

/**
 * Grouped overrides introduced in pnpm 12.24.0.
 */
export interface PnpmOverrideSettings {
  /**
   * Dependency override selectors and specifiers.
   */
  rules: Record<string, string>
  /**
   * Policy for unused overrides, taking precedence over warnUnusedOverrides.
   */
  unused?: 'warn' | 'ignore'
}

/**
 * Grouped default catalog introduced in pnpm 12.24.0.
 */
export interface PnpmCatalogSettings {
  /**
   * Dependency versions in the default catalog.
   */
  entries: Record<string, string>
  /**
   * Catalog behavior for add and update, taking precedence over catalogMode.
   */
  mode?: 'manual' | 'strict' | 'prefer'
  /**
   * Catalog to save to, taking precedence over saveCatalogName.
   */
  defaultSaveTarget?: string
  /**
   * Policy for unused catalog entries, taking precedence over catalogPrune.
   */
  unused?: 'ignore' | 'prune'
}

/**
 * Grouped dependency permissions introduced in pnpm 12.24.0.
 */
export interface PnpmPermissionSettings {
  /**
   * Per-dependency capability decisions.
   */
  rules: Record<string, PnpmPackagePermissions>
  /**
   * Policy for permissions with no matching dependency. Prune requires 12.31+.
   */
  unused?: 'warn' | 'ignore' | 'prune' | null
}

/**
 * Handling of patches that match no dependency in pnpm 12.30+. Prune requires
 * 12.31+ and removes the rule and its patch file during installation.
 */
export type PnpmUnusedPatchPolicy = 'error' | 'warn' | 'ignore' | 'prune'

/**
 * Patch path and optional metadata for one package selector.
 */
export interface PnpmPatchedDependency {
  /**
   * Patch file relative to the declaring YAML file.
   */
  path: string
  /**
   * Policy overriding the section default for this patch.
   */
  unused?: PnpmUnusedPatchPolicy | null
  /**
   * Advisory IDs addressed by this patch.
   */
  fixes?: string[] | null
}

/**
 * Structured patch configuration supported from pnpm 12.30.
 */
export interface PnpmPatchSettings {
  /**
   * Patch files and details by package selector.
   */
  rules: Record<string, string | PnpmPatchedDependency>
  /**
   * Default policy taking precedence over allowUnusedPatches.
   */
  unused?: PnpmUnusedPatchPolicy | null
}

/**
 * Agent skill linking configuration introduced in pnpm 12.11.0.
 */
export interface PnpmSkillsSettings {
  /**
   * An empty list disables linking. pnpm 12.30 restricts non-empty lists to
   * global configuration. pnpm 12.31 restores project lists.
   */
  dirs?: string[] | null
  /**
   * Whether to list skill links in the project agent directories' .gitignore.
   */
  gitignore?: boolean | null
}

/**
 * Settings supported by pnpm v12, subject to the resolved version capabilities.
 */
export interface PnpmSettingsV12 {
  /**
   * Flat patch paths, with details and grouped policies available in 12.30+.
   */
  patchedDependencies?: PnpmPatchSettings | PnpmPatchSettings['rules'] | null
  /**
   * Publish access consumed from workspace YAML starting with 12.23.
   */
  access?: string | null
  /**
   * Explicitly clear the inherited editor in pnpm 12.23+.
   */
  editor?: null
  /**
   * RFC 3339 time used as the release-age and trust-policy reference (12.23+).
   */
  referenceTime?: string | null
  /**
   * Warn when workspace overrides match no dependency (12.23+).
   */
  warnUnusedOverrides?: boolean | null
  /**
   * Release management options.
   */
  versioning?: PnpmVersioningSettings | null
  /**
   * Create a commit and tag for a version bump (consumed by v12 from 12.17).
   */
  gitTagVersion?: boolean | null
  /**
   * Branch allowed by publish git checks (consumed by v12 from 12.17).
   */
  publishBranch?: string | null
  /**
   * Verify registry TLS certificates (consumed by v12 from 12.16).
   * Null leaves the upstream default effective.
   */
  strictSsl?: boolean | null
  /**
   * Source IP for registry connections (consumed by v12 from 12.16).
   * Invalid addresses are treated as unset by pnpm.
   */
  localAddress?: string | null
  /**
   * Install declared runtimes unless false (consumed by v12 from 12.16).
   */
  runtime?: boolean | null
  /**
   * Scripts every selected workspace project must define (v12.16+).
   */
  requiredScripts?: string[] | null
  /**
   * Default distribution tag used when adding packages (v12.16+).
   */
  tag?: string | null
  /**
   * Settings delegated to local YAML files or config dependencies (12.15+).
   * Wildcards are allowed only for local files.
   */
  include?: PnpmIncludeSettings
  /**
   * Policy for installing config dependencies and the pinned pnpm (12.15+).
   */
  bootConfig?: PnpmBootConfigSettings | null
  /**
   * Maximum unpacked bytes per tarball (11.28.7+ or 12.15+).
   * Null leaves the upstream default effective.
   */
  maxTarballUnpackedSize?: number | null
  /**
   * Package-map generation and loading options (pnpm 12.13+).
   */
  nodePackageMap?: PnpmNodePackageMapSettings | null
  /**
   * Store package index backend; files supports network shares (pnpm 12.13+).
   */
  storeIndexFormat?: 'sqlite' | 'files' | null
  /**
   * Build cache policy, including exclusions from pnpm 12.14 onward.
   */
  sideEffectsCache?: boolean | PnpmSideEffectsCacheSettings
  /**
   * Link available companion @types packages as optional peers (pnpm 12.12+).
   * Null leaves pnpm's default unchanged.
   */
  addMissingPeerTypes?: boolean | null
  /**
   * Project-owned remote cache configuration (pnpm 12.12+).
   */
  remoteCache?: PnpmRemoteCacheSettings | null
  /**
   * Per-dependency build and agent skill permissions (pnpm 12.11+).
   * A null package entry is accepted only before 12.18.
   */
  permissions?:
    | Record<string, PnpmPackagePermissions | null>
    | PnpmPermissionSettings
    | null
  /**
   * Agent skill linking options (pnpm 12.11+).
   */
  skills?: PnpmSkillsSettings | null
  /**
   * Dependency linking mode. Loaded linking requires pnpm 12.10+.
   * Other linker objects require pnpm 12.23+.
   */
  nodeLinker?:
    | 'isolated'
    | 'hoisted'
    | 'pnp'
    | 'loaded'
    | PnpmLoadedNodeLinkerSettings
    | PnpmIsolatedNodeLinkerSettings
    | PnpmHoistedNodeLinkerSettings
    | { type: 'pnp'; _marker?: null }
  /**
   * Enable the lockfile, optionally configuring what it records (pnpm 12.10+).
   */
  lockfile?: boolean | PnpmLockfileSettings
  /**
   * Milliseconds to wait for published artifacts; zero disables waiting (12.7+).
   */
  publishWaitTimeout?: number
  /**
   * Default terminal reporter (consumed by pnpm v12 from 12.7).
   */
  reporter?: 'default' | 'append-only' | 'ndjson' | 'silent'
  /**
   * Deduplicate compatible dependency versions during installation (pnpm 12.6+).
   */
  autoDedupe?: boolean
  /**
   * Save available companion @types packages as dev dependencies (pnpm 12.6+).
   */
  saveTypes?: boolean
  /**
   * Show dependency and download progress (consumed by pnpm v12 from 12.6).
   */
  progress?: boolean
  /**
   * Minimum logging level (consumed by pnpm v12 from 12.6).
   */
  loglevel?: 'silent' | 'error' | 'warn' | 'info' | 'debug'
  /**
   * Prefix for version tags; an empty string removes it (pnpm v12.6+).
   */
  tagVersionPrefix?: string
  /**
   * Machine-wide limits shared by tasks in each group (pnpm 12.5+).
   */
  concurrencyGroups?: Record<string, number>
  /**
   * Legacy OS/CPU/libc axes, or platform names and Rust triples (pnpm 12.5+).
   * Additional Node.js platforms and floor/ABI tags require pnpm 12.18+.
   */
  supportedArchitectures?:
    | PnpmSettings['supportedArchitectures']
    | string[]
    | PnpmArchitecturePolicy
  /**
   * Legacy scope routes or URL-keyed declarations with ecosystem settings.
   */
  registries?: Record<string, PnpmRegistryDeclaration | string>
  /**
   * GitHub release assets and commands keyed by owner/repository (pnpm 12.27+).
   */
  ghReleaseTools?: Record<string, PnpmReleaseToolEntry> | null
  /**
   * Peer auto-installation policy (v12 or confirmed v11 from 11.28.7).
   */
  autoInstallPeersFromHighestMatch?: boolean | null
  /**
   * Keep missing optional peers scoped to each project's dependencies, including
   * root dependencies when resolvePeersFromWorkspaceRoot is enabled (12.19+).
   * Null uses pnpm's default; dedupePeerDependents: false already implies it.
   */
  projectScopedOptionalPeers?: boolean | null
  /**
   * External dependency names (v12 or confirmed v11 from 11.28.7).
   */
  externalDependencies?: string[] | null
  /**
   * Project-aware global shim policies, or `false` to disable global shims.
   * Project configuration is accepted only before pnpm 12.8.2.
   */
  globalShims?: false | Record<string, GlobalShimPolicy>

  /**
   * Remove unused trust policy exclusions during dependency changes.
   */
  trustPolicyExcludePrune?: boolean
  /**
   * Python dependency management options.
   */
  python?: PnpmPythonSettings
  /**
   * Cargo dependency management options.
   */
  cargo?: PnpmCargoSettings
  /**
   * Named pipelines containing task requests.
   */
  pipelines?: Record<string, string[]>
  /**
   * Base reference used by pipeline execution.
   */
  pipelineBase?: string
  /**
   * Named task execution and cache settings.
   */
  tasks?: Record<string, PnpmTaskSettings>
}

/**
 * Package-map section introduced in pnpm 12.13. Explicit fields take precedence
 * over nodeExperimentalPackageMap and nodePackageMapType in the same source.
 */
export interface PnpmNodePackageMapSettings {
  /**
   * Disable the map, write it for tools, or also load it in Node.js scripts.
   * Null leaves the legacy setting or pnpm's default effective.
   */
  mode?: 'off' | 'write-only' | 'load' | null
  /**
   * Map format; null leaves the legacy setting or default effective.
   */
  type?: 'standard' | 'loose' | null
}

/**
 * Independent platform lists for lockfile coverage and local downloads (12.26+).
 */
export interface PnpmArchitecturePolicy {
  /**
   * Platforms the lockfile covers. Omit for pnpm's default coverage.
   */
  resolve?: string[] | null
  /**
   * Platforms to fetch locally. Defaults to the install host.
   */
  fetch?: string[] | null
  /**
   * Platforms requiring a download for aqua tools and, from pnpm 12.27,
   * GitHub release tools.
   */
  required?: string[] | null
}

/**
 * Inputs that affect the build cache key of every dependency (12.26+).
 */
export interface PnpmSideEffectsCacheKeySettings {
  /**
   * Environment variable names whose values contribute to the cache key.
   */
  env?: string[] | null
  /**
   * Exclude the Node.js major version from the build cache key.
   */
  excludeNodeVersion?: boolean | null
}

/**
 * Structured build cache options with versioned exclusions and key inputs.
 */
export interface PnpmSideEffectsCacheSettings extends Omit<
  SideEffectsCacheSettings,
  'exclude'
> {
  /**
   * Package name, scope, or name@version patterns whose builds are neither
   * restored nor saved; null leaves exclusions unset.
   */
  exclude?: string[] | null
  /**
   * Extra inputs and host dimensions used to key cached builds (12.26+).
   */
  key?: PnpmSideEffectsCacheKeySettings | null
}

/**
 * Remote cache options allowed in project YAML. Server and signing settings
 * belong in trusted global configuration or environment variables.
 */
export interface PnpmRemoteCacheSettings {
  /**
   * Organization owning shared artifacts; null leaves it unset.
   */
  org?: string | null
}

/**
 * Bootstrap policy introduced in pnpm 12.15. Null fields fall through to the
 * normal settings; config dependency policy never governs its own installation.
 */
export interface PnpmBootConfigSettings {
  /**
   * Minimum package age in minutes during bootstrap.
   */
  minimumReleaseAge?: number | null
  /**
   * Package patterns exempt from the bootstrap release-age policy.
   */
  minimumReleaseAgeExclude?: string[] | null
  /**
   * Require every selected version to satisfy the bootstrap release age.
   */
  minimumReleaseAgeStrict?: boolean | null
  /**
   * Permit missing publication times during bootstrap.
   */
  minimumReleaseAgeIgnoreMissingTime?: boolean | null
  /**
   * Trust evidence policy applied during bootstrap.
   */
  trustPolicy?: 'off' | 'no-downgrade' | null
  /**
   * Package patterns exempt from the bootstrap trust policy.
   */
  trustPolicyExclude?: string[] | null
  /**
   * Minutes after publication when bootstrap trust checks stop applying.
   */
  trustPolicyIgnoreAfter?: number | null
}

/**
 * Settings owned by each local YAML file or declared config dependency.
 * Lists reserve the named settings even when the source omits their values.
 */
export type PnpmIncludeSettings = Record<string, '*' | string[]>
