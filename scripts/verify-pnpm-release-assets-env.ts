import process from 'node:process'

/**
 * Set authentication for a fixture fetching release assets from GitHub.
 * Use the compatibility token when supplied and isolate local credentials.
 *
 * @returns Environment overrides for the exact pnpm subprocess
 */
export function githubReleaseInstallEnv(): NodeJS.ProcessEnv {
  return {
    GH_TOKEN: process.env.PNPM_COMPAT_GITHUB_TOKEN || undefined,
    GITHUB_TOKEN: undefined,
  }
}
