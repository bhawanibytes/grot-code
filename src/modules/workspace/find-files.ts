import { searchInput } from "./inputs"
import type { Workspace } from "./root"
import { searchTree } from "./search-tree"

export async function findFiles(workspace: Workspace, query: string, directory?: string) {
    const input = searchInput.safeParse({ query, directory })
    if (!input.success) return

    return searchTree(workspace, input.data.directory, {
        action: "inspect",
        acceptsPath: (path) => path.includes(input.data.query),
        matches: (path) => [path],
    })
}
