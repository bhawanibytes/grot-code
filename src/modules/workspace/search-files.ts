import type { Dirent } from "node:fs"
import { posix } from "node:path"
import { z } from "zod"
import { maxSearchBytes, maxSearchMatches } from "@/configs/workspace"
import { createScanBudget, inspectDirectory } from "./directory"
import { readWorkspaceFile } from "./paths"
import type { Workspace } from "./root"
import { matchingLines, type SearchMatch } from "./search-matches"
import { searchResult } from "./search-result"

const searchInput = z.object({
    query: z.string().min(1),
    directory: z.string().min(1),
})

function searchScope(workspace: Workspace) {
    let remaining = maxSearchBytes
    let blocked = false

    function reserveRead(bytes: number) {
        if (blocked || remaining === 0 || bytes > remaining) {
            blocked = true
            return false
        }
        remaining -= bytes
        return true
    }

    return { workspace: { ...workspace, reserveRead }, readBlocked: () => blocked }
}

function childPaths(directory: string, children: readonly Dirent[]) {
    const directories: string[] = []
    const files: string[] = []
    for (const child of children) {
        const childPath = posix.join(directory, child.name)
        if (child.isDirectory()) directories.push(childPath)
        if (child.isFile()) files.push(childPath)
    }
    return { directories, files }
}

async function searchFolderFiles(
    scope: ReturnType<typeof searchScope>,
    files: readonly string[],
    query: string,
    previous: readonly SearchMatch[],
) {
    const matches = [...previous]
    for (const path of files) {
        const file = await readWorkspaceFile(scope.workspace, path)
        if (scope.readBlocked()) return searchResult(matches, "input-limit")
        if (!file) continue

        for (const match of matchingLines(file.path, file.text, query)) {
            if (matches.length === maxSearchMatches) return searchResult(matches, "match-limit")
            matches.push(match)
        }
    }
    return searchResult(matches)
}

export async function searchFiles(workspace: Workspace, query: string, directory = ".") {
    const input = searchInput.safeParse({ query, directory })
    if (!input.success) return

    const scope = searchScope(workspace)
    let matches: readonly SearchMatch[] = []
    const directories = [input.data.directory]
    const budget = createScanBudget()

    // Appending subdirectories to this queue visits each level in name order.
    for (const current of directories) {
        const scan = await inspectDirectory(scope.workspace, current, budget)
        if (scope.readBlocked()) return searchResult(matches, "input-limit")
        if (scan) {
            const folder = childPaths(scan.path, scan.children)
            const result = await searchFolderFiles(scope, folder.files, input.data.query, matches)
            if (result.truncated) return result
            matches = result.matches
            directories.push(...folder.directories)
        } else if (current === directory) {
            return
        }
        if (budget.exhausted()) return searchResult(matches, "scan-limit")
    }

    return searchResult(matches)
}
