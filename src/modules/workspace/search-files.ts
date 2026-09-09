import { searchInput } from "./inputs"
import type { Workspace } from "./root"
import { matchingLines } from "./search-matches"
import { searchTree } from "./search-tree"

export async function searchFiles(workspace: Workspace, query: string, directory?: string) {
    const input = searchInput.safeParse({ query, directory })
    if (!input.success) return

    return searchTree(workspace, input.data.directory, {
        action: "search",
        matches: (path, text) => matchingLines(path, text, input.data.query),
    })
}
