import { lstat, realpath } from "node:fs/promises"
import { isAbsolute, join, relative, sep } from "node:path"
import { isCurrentRoot, type Workspace } from "./root"

export type WorkspaceEntry = {
    readonly path: string
    readonly kind: "directory" | "file"
}

function pathSegments(input: unknown) {
    if (typeof input !== "string" || !input || isAbsolute(input)) return
    // Tool paths use forward slashes on every platform. Reject drive and stream names.
    if (input.includes("\0") || input.includes("\\") || input.includes(":")) return

    const segments = input.split("/")
    if (segments.includes("..")) return
    return segments
}

async function inspectPath(root: string, segments: string[]): Promise<WorkspaceEntry | undefined> {
    let target = root
    let kind: WorkspaceEntry["kind"] = "directory"

    for (const segment of segments) {
        if (kind !== "directory") return
        if (!segment || segment === ".") continue

        target = join(target, segment)
        const stats = await lstat(target)
        if (stats.isFile()) kind = "file"
        else if (!stats.isDirectory()) return
    }

    // Reject a redirected parent even if the new target is still inside the workspace.
    if ((await realpath(target)) !== target) return
    const path = relative(root, target).split(sep).join("/") || "."
    return { path, kind }
}

export async function resolveWorkspacePath(workspace: Workspace, input: unknown) {
    const segments = pathSegments(input)
    if (!segments || !(await isCurrentRoot(workspace))) return

    try {
        return await inspectPath(workspace.root, segments)
    } catch {
        // Missing, inaccessible and blocked paths all have the same public result.
        return undefined
    }
}
