import { isArray, isBoolean, isPlainObject, isString } from '@ntnyq/utils'

/**
 * Repository identifiers used by the gh-release specifier parser.
 */
const REPOSITORY_NAME = /^[\w-][\w.-]*\/[\w-][\w.-]*$/u

/**
 * Check one optional asset or command selection field shared by both levels.
 *
 * @param field - A release tool entry or platform override key
 * @param value - Untrusted field value
 * @param supportsZstd - Whether the target accepts Zstandard archives
 * @returns Whether the resolver supports this field and value
 */
function isReleaseAssetField(
  field: string,
  value: unknown,
  supportsZstd: boolean,
): boolean {
  switch (field) {
    case 'asset':
      return value === null || isString(value)
    case 'format':
      return (
        value === null ||
        (supportsZstd && value === 'tar.zst') ||
        (isString(value) &&
          ['tar.gz', 'tgz', 'tar.xz', 'txz', 'zip', 'raw', 'gz'].includes(
            value,
          ))
      )
    case 'append_ext':
    case 'complete_windows_ext':
      return value === null || isBoolean(value)
    case 'replacements':
      return (
        value === null ||
        (isPlainObject(value) && Object.values(value).every(isString))
      )
    case 'files':
      return (
        value === null ||
        (isArray(value) &&
          value.every(
            file =>
              isPlainObject(file) &&
              Object.hasOwn(file, 'name') &&
              isString(file.name) &&
              Object.entries(file).every(
                ([key, entry]) =>
                  key === 'name' ||
                  (key === 'src' && (entry === null || isString(entry))),
              ),
          ))
      )
    default:
      return false
  }
}

/**
 * Check the platform selectors and asset fields of one override.
 *
 * @param value - Untrusted override entry
 * @param supportsZstd - Whether the target accepts Zstandard archives
 * @returns Whether pnpm can read the platform override
 */
function isReleaseToolOverride(value: unknown, supportsZstd: boolean): boolean {
  return (
    isPlainObject(value) &&
    Object.entries(value).every(([field, entry]) => {
      if (field === 'goos') {
        return (
          entry === null ||
          entry === 'linux' ||
          entry === 'darwin' ||
          entry === 'windows'
        )
      }
      if (field === 'goarch') {
        return entry === null || entry === 'amd64' || entry === 'arm64'
      }
      return isReleaseAssetField(field, entry, supportsZstd)
    })
  )
}

/**
 * Check one repository's declarations without changing template strings or keys.
 *
 * @param value - Untrusted repository entry
 * @param supportsZstd - Whether the target accepts Zstandard archives
 * @returns Whether pnpm can consume all entry fields
 */
function isReleaseToolDeclaration(
  value: unknown,
  supportsZstd: boolean,
): boolean {
  return (
    isPlainObject(value) &&
    Object.entries(value).every(([field, entry]) => {
      if (field === 'version_prefix') {
        return entry === null || isString(entry)
      }
      if (field === 'supported_envs') {
        return entry === null || (isArray(entry) && entry.every(isString))
      }
      if (field === 'overrides') {
        return (
          entry === null ||
          (isArray(entry) &&
            entry.every(override =>
              isReleaseToolOverride(override, supportsZstd),
            ))
        )
      }
      return isReleaseAssetField(field, entry, supportsZstd)
    })
  )
}

/**
 * Reject a complete release tool map when any repository or nested field is invalid.
 *
 * @param value - Incoming or existing ghReleaseTools configuration
 * @param supportsZstd - Whether the target accepts Zstandard archives
 * @returns Whether the map must remain in its source
 */
export function hasInvalidReleaseToolDeclarations(
  value: unknown,
  supportsZstd: boolean,
): boolean {
  return (
    value !== null &&
    (!isPlainObject(value) ||
      Object.entries(value).some(
        ([repository, entry]) =>
          !REPOSITORY_NAME.test(repository) ||
          !isReleaseToolDeclaration(entry, supportsZstd),
      ))
  )
}
