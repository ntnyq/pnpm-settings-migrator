import { isPlainObject } from '@ntnyq/utils'
import detectIndent from 'detect-indent'
import { Document, parseDocument, isAlias, isMap, isScalar, Scalar } from 'yaml'
import { DEFAULT_INDENT, PNPM_V12_23_MINIMUM_VERSION } from '../../constants'
import type {
  ParsedPackageJson,
  PackageJson,
  ParsedPnpmWorkspace,
  PnpmWorkspace,
  ResolvedPnpmTarget,
  ResolvedPackageJsonSettings,
  CleanPackageJsonSettingsOptions,
} from '../../types'
import { fsReadFile } from '../../utils/fs'
import { mergeByStrategy } from '../../utils/merge'
import { getOverrideRules } from '../../utils/package-maps'
import { isIsolatedHoistPlaceholder } from '../../utils/setting-value'
import { supportsMinimumVersion } from '../compatibility/version'
import {
  assertCompatibleWorkspaceSettings,
  selectPnpmSettings,
} from '../settings/schema'
import { resolveYarnResolutions } from './yarn-resolutions'

/**
 * Resolve the indentation width for a YAML document.
 *
 * @param content - Raw YAML content
 *
 * @returns Detected indentation width or the project default
 */
function resolveYamlIndent(content: string): number {
  const detectedIndent = detectIndent(content).amount

  return detectedIndent > 0 ? detectedIndent : DEFAULT_INDENT
}

/**
 * Read and parse a package manifest when it exists.
 *
 * @param path - Absolute path to `package.json`
 * @param exists - Whether the package manifest exists
 *
 * @returns Parsed package manifest and detected indentation
 *
 * @throws {SyntaxError} When the package manifest contains invalid JSON
 * @throws {TypeError} When the JSON root is not an object
 */
export async function readPackageJson(
  path: string,
  exists: boolean,
): Promise<ParsedPackageJson> {
  if (!exists) {
    return { indent: DEFAULT_INDENT, value: {} }
  }

  const content = await fsReadFile(path)
  const value: unknown = JSON.parse(content)
  if (!isPlainObject(value)) {
    throw new TypeError('package.json must contain a root object.')
  }

  return {
    indent: detectIndent(content).indent,
    value: value as PackageJson,
  }
}

/**
 * Read and parse a pnpm workspace manifest when it exists.
 *
 * @param path - Absolute path to `pnpm-workspace.yaml`
 * @param exists - Whether the workspace manifest exists
 *
 * @returns Parsed workspace settings and detected indentation
 *
 * @throws {Error} When the workspace manifest contains invalid YAML
 */
export async function readPnpmWorkspace(
  path: string,
  exists: boolean,
): Promise<ParsedPnpmWorkspace> {
  if (!exists) {
    return {
      document: new Document({}),
      indent: DEFAULT_INDENT,
      value: {},
    }
  }

  const content = await fsReadFile(path)
  const document: Document = parseDocument(content, { merge: true })
  const [parseError] = document.errors

  if (parseError) {
    throw parseError
  }

  const parsedValue = document.toJS() as unknown
  if (parsedValue !== null && !isMap(document.contents)) {
    throw new TypeError('pnpm-workspace.yaml must contain a root mapping.')
  }

  if (parsedValue === null) {
    document.contents = document.createNode({})
  }

  return {
    document,
    content,
    indent: resolveYamlIndent(content),
    value: (parsedValue as PnpmWorkspace | null) ?? {},
  }
}

/**
 * Validate an existing workspace, including syntax-sensitive settings.
 *
 * @param workspace - Parsed workspace settings and their source document
 * @param target - Resolved pnpm version and field capabilities
 *
 * @returns Nothing when the workspace matches the target
 *
 * @throws {TypeError} When workspace settings or scalar styling are incompatible
 */
export function assertCompatibleWorkspaceDocument(
  workspace: ParsedPnpmWorkspace,
  target: ResolvedPnpmTarget,
): void {
  assertCompatibleWorkspaceSettings(workspace.value, target)
  if (!supportsMinimumVersion(target.version, PNPM_V12_23_MINIMUM_VERSION)) {
    return
  }
  const { document } = workspace
  const linkerNode = document.get('nodeLinker', true)
  const linker = isAlias(linkerNode) ? linkerNode.resolve(document) : linkerNode
  const hoistNode = isMap(linker) ? linker.get('hoist', true) : undefined
  const hoist = isAlias(hoistNode) ? hoistNode.resolve(document) : hoistNode
  if (
    isScalar(hoist) &&
    hoist.type !== Scalar.PLAIN &&
    isIsolatedHoistPlaceholder(hoist.value)
  ) {
    throw new TypeError(
      'pnpm-workspace.yaml requires an unquoted nodeLinker.hoist placeholder.',
    )
  }
}

/**
 * Resolve migratable pnpm settings from a package manifest.
 *
 * Yarn resolutions are merged into pnpm overrides when enabled. Empty
 * overrides are removed from the result.
 *
 * @param packageJson - Parsed package manifest
 * @param yarnResolutions - Whether to convert Yarn resolutions to pnpm overrides
 * @param target - Resolved pnpm version and field capabilities
 *
 * @returns Selected workspace settings and source cleanup metadata
 */
export function resolvePackageJsonSettings(
  packageJson: PackageJson,
  yarnResolutions: boolean,
  target: ResolvedPnpmTarget,
): ResolvedPackageJsonSettings {
  const selected = selectPnpmSettings(
    Object.fromEntries(Object.entries(packageJson.pnpm ?? {})),
    target,
  )
  const resolutions = resolveYarnResolutions(
    target,
    yarnResolutions ? packageJson.resolutions : undefined,
    selected.issues.incompatible.includes('overrides')
      ? getOverrideRules(packageJson.pnpm?.overrides)
      : undefined,
  )
  const migrateYarnResolutions = Object.keys(resolutions.selectors).length > 0
  const pnpmSettings: PnpmWorkspace = migrateYarnResolutions
    ? mergeByStrategy(
        { ...selected.settings, overrides: selected.settings.overrides ?? {} },
        { overrides: resolutions.overrides },
        'discard',
      )
    : { ...selected.settings }

  if (pnpmSettings.overrides && !Object.keys(pnpmSettings.overrides).length) {
    delete pnpmSettings.overrides
  }

  return {
    issues: selected.issues,
    keys: selected.keys,
    settings: pnpmSettings,
    yarnResolutions: migrateYarnResolutions,
    yarnResolutionSelectors: resolutions.selectors,
    warnings: resolutions.warnings,
  }
}

/**
 * Remove only legacy package settings already applied to their destination.
 *
 * @param options - Parsed manifest, applied source keys, and resolutions status
 *
 * @returns Whether legacy settings were removed from the manifest
 */
export function cleanPackageJsonSettings(
  options: CleanPackageJsonSettingsOptions,
): boolean {
  const { migratedKeys, packageJson, migratedResolutionKeys } = options
  let changed = false
  if (packageJson.value.pnpm) {
    for (const key of migratedKeys) {
      Reflect.deleteProperty(packageJson.value.pnpm, key)
      changed = true
    }
    if (!Object.keys(packageJson.value.pnpm).length) {
      delete packageJson.value.pnpm
    }
  }

  if (packageJson.value.resolutions && migratedResolutionKeys.length) {
    for (const key of migratedResolutionKeys) {
      Reflect.deleteProperty(packageJson.value.resolutions, key)
    }
    changed = true
    if (!Object.keys(packageJson.value.resolutions).length) {
      delete packageJson.value.resolutions
    }
  }

  return changed
}
