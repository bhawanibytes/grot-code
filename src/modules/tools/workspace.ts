import { z } from "zod"
import { directoryInput, lineRange, searchInput } from "@/modules/workspace/inputs"
import { listFiles } from "@/modules/workspace/list-files"
import { readFile } from "@/modules/workspace/read-file"
import type { Workspace } from "@/modules/workspace/root"
import { searchFiles } from "@/modules/workspace/search-files"
import type { WorkspaceUsage } from "./budget"
import { defineTool } from "./contract"

export type ToolWorkspace = Workspace & {
    readonly onUsage?: (usage: WorkspaceUsage) => void
}

const readInput = lineRange.safeExtend({ path: z.string().min(1) })

export function createWorkspaceTools(workspace: Workspace) {
    return {
        listFiles: defineTool(
            "List the immediate children of a directory. Defaults to the workspace root.",
            directoryInput,
            ({ directory }) => listFiles(workspace, directory),
        ),
        searchFiles: defineTool(
            "Search recursively for case-sensitive literal text. Returns one match per line.",
            searchInput,
            ({ query, directory }) => searchFiles(workspace, query, directory),
        ),
        readFile: defineTool(
            "Read numbered lines from a file. Line numbers start at 1 and both bounds are inclusive.",
            readInput,
            ({ path, ...range }) => readFile(workspace, path, range),
        ),
    }
}
