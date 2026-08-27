import type { Dirent } from "node:fs"
import { posix } from "node:path"
import { maxListedEntries, maxResultBytes, maxScannedEntries } from "@/configs/workspace"
import { inspectDirectory } from "./directory"
import { readWorkspaceFile, resolveWorkspacePath, type WorkspaceEntry } from "./paths"
import { fitItems, jsonBytes } from "./result-size"
import type { Workspace } from "./root"

type ListedEntry = {
    readonly name: string
    readonly kind: WorkspaceEntry["kind"]
}

type Limit = "scan-limit" | "entry-limit" | "byte-limit"

export type DirectoryListing = {
    readonly entries: readonly ListedEntry[]
} & ({ readonly truncated: false } | { readonly truncated: true; readonly reason: Limit })

async function visibleChild(workspace: Workspace, directory: string, child: Dirent) {
    const path = posix.join(directory, child.name)
    if (child.isDirectory()) {
        const entry = await resolveWorkspacePath(workspace, path)
        return entry?.kind === "directory"
    }
    // Apply the same binary and UTF-8 checks as a direct read. Discard the text.
    return child.isFile() && Boolean(await readWorkspaceFile(workspace, path, "inspect"))
}

function fitResult(entries: readonly ListedEntry[], reason?: Limit): DirectoryListing {
    const result: DirectoryListing = reason
        ? { entries, truncated: true, reason }
        : { entries, truncated: false }
    if (jsonBytes(result) <= maxResultBytes) return result

    const partial = { entries: [], truncated: true, reason: "byte-limit" } as const
    return { ...partial, entries: fitItems(entries, partial) }
}

export async function listFiles(workspace: Workspace, directory: unknown = ".") {
    const scan = await inspectDirectory(workspace, directory)
    if (!scan) return

    const entries: ListedEntry[] = []
    for (const child of scan.children) {
        workspace.signal?.throwIfAborted()
        if (!(await visibleChild(workspace, scan.path, child))) continue
        if (entries.length === maxListedEntries) return fitResult(entries, "entry-limit")
        entries.push({ name: child.name, kind: child.isDirectory() ? "directory" : "file" })
    }

    const scanLimited = scan.children.length === maxScannedEntries
    return fitResult(entries, scanLimited ? "scan-limit" : undefined)
}
