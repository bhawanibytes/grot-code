export const maxFileBytes = 256 * 1024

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
