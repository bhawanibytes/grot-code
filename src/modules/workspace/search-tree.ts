import type { Dirent } from "node:fs"
import { posix } from "node:path"
import { maxSearchBytes, maxSearchMatches } from "@/configs/workspace"
import { createScanBudget, inspectDirectory } from "./directory"
import { readWorkspaceFile } from "./paths"
import type { Workspace } from "./root"
import { searchResult } from "./search-result"

type FileSearch<Match> = {
    readonly action: "inspect" | "search"
    readonly acceptsPath?: (path: string) => boolean
    readonly matches: (path: string, text: string) => Iterable<Match>
}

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

async function searchFolderFiles<Match>(
    scope: ReturnType<typeof searchScope>,
    files: readonly string[],
    search: FileSearch<Match>,
    previous: readonly Match[],
) {
    const matches = [...previous]
    for (const path of files) {
        scope.workspace.signal?.throwIfAborted()
        // Path matches still need the regular file, access and text checks.
        if (search.acceptsPath && !search.acceptsPath(path)) continue
        const file = await readWorkspaceFile(scope.workspace, path, search.action)
        scope.workspace.signal?.throwIfAborted()
        if (scope.readBlocked()) return searchResult(matches, "input-limit")
        if (!file) continue

        for (const match of search.matches(file.path, file.text)) {
            if (matches.length === maxSearchMatches) return searchResult(matches, "match-limit")
            matches.push(match)
        }
    }
    return searchResult(matches)
}

export async function searchTree<Match>(
    workspace: Workspace,
    directory: string,
    search: FileSearch<Match>,
) {
    workspace.signal?.throwIfAborted()
    const scope = searchScope(workspace)
    let matches: readonly Match[] = []
    const directories = [directory]
    const budget = createScanBudget()

    // Appending subdirectories to this queue visits each level in name order.
    for (const current of directories) {
        workspace.signal?.throwIfAborted()
        const scan = await inspectDirectory(scope.workspace, current, budget)
        workspace.signal?.throwIfAborted()
        if (scope.readBlocked()) return searchResult(matches, "input-limit")
        if (scan) {
            const folder = childPaths(scan.path, scan.children)
            const result = await searchFolderFiles(scope, folder.files, search, matches)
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
