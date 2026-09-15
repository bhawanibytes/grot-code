import { z } from "zod"
import { findFiles } from "@/modules/workspace/find-files"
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
            "List immediate children for layout questions. For code locations, use a search.",
            directoryInput,
            ({ directory }) => listFiles(workspace, directory),
        ),
        findFiles: defineTool(
            "Find files by case-sensitive substring of a relative path. Returns paths only.",
            searchInput,
            ({ query, directory }) => findFiles(workspace, query, directory),
        ),
        searchFiles: defineTool(
            "Search file contents recursively for a case-sensitive substring. Returns matching lines.",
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
