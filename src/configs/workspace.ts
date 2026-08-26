export const maxFileBytes = 256 * 1024
export const maxScannedEntries = 1_000
export const maxListedEntries = 100
export const maxReadLines = 200
export const maxSearchBytes = 2 * 1024 * 1024
export const maxSearchMatches = 50
export const maxExcerptCharacters = 160
export const maxResultBytes = 16 * 1024
export const maxToolCalls = 4
export const maxModelRequests = 5

// Ignore files are local policy inputs. Never return them as project content.
export const excludedNames: ReadonlySet<string> = new Set([
    ".git",
    ".gitignore",
    "node_modules",
    ".env",
    ".npmrc",
])
export const excludedPrefixes = [".env."] as const
export const excludedExtensions = [".pem", ".key"] as const
