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
            "List one directory (default root). For code locations use searchFiles first.",
            directoryInput,
            ({ directory }) => listFiles(workspace, directory),
        ),
        searchFiles: defineTool(
            "Search recursively for a case-sensitive substring. Check matches with readFile.",
            searchInput,
            ({ query, directory }) => searchFiles(workspace, query, directory),
        ),
        readFile: defineTool(
            "Read source at a known or matched path. Lines start at 1 and both bounds are inclusive.",
            readInput,
            ({ path, ...range }) => readFile(workspace, path, range),
        ),
    }
}
