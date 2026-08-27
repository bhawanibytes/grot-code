import { lstat } from "node:fs/promises"
import { join } from "node:path"
import ignore, { type Ignore } from "ignore"
import { excludedExtensions, excludedNames, excludedPrefixes } from "@/configs/workspace"
import type { Workspace } from "./root"
import { readCheckedText } from "./text"

export function isExcluded(segment: string) {
    const name = segment.toLowerCase()
    return (
        excludedNames.has(name) ||
        excludedPrefixes.some((prefix) => name.startsWith(prefix)) ||
        excludedExtensions.some((extension) => name.endsWith(extension))
    )
}

export function createIgnoreRules() {
    return ignore({ ignorecase: process.platform !== "linux" })
}

// Keep one ordered rule set so nested negations can override parent rules.
function scopedPattern(directory: string, line: string) {
    if (!line.trim() || line.startsWith("#")) return ""
    const negated = line.startsWith("!")
    const pattern = negated ? line.slice(1) : line
    if (!pattern || pattern === "/") return ""

    // A name with no interior slash matches at every depth below this directory.
    const anchored = pattern.replace(/\/$/, "").includes("/")
    const suffix = anchored ? pattern.replace(/^\//, "") : `**/${pattern}`
    const prefix = negated ? "!/" : "/"
    return `${prefix}${directory}/${suffix}`
}

async function ignoreFileStats(target: string) {
    try {
        return await lstat(target, { bigint: true })
    } catch (error) {
        // Only an absent file means there are no additional rules.
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return
        throw error
    }
}

export async function loadDirectoryRules(rules: Ignore, workspace: Workspace, directory: string) {
    workspace.signal?.throwIfAborted()
    const target = join(workspace.root, directory, ".gitignore")
    const stats = await ignoreFileStats(target)
    if (!stats) return true

    const text = await readCheckedText(target, stats, workspace)
    if (text === undefined) return false
    if (!directory) {
        rules.add(text)
        return true
    }

    // A directory name such as [id] must be interpreted literally.
    const literal = directory.replace(/[*?[\]]/g, "\\$&")
    const patterns = text.split(/\r?\n/).map((line) => scopedPattern(literal, line))
    rules.add(patterns)
    return true
}
