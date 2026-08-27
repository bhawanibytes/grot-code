import { lstat, realpath } from "node:fs/promises"
import { isAbsolute, join } from "node:path"
import type { Ignore } from "ignore"
import { createIgnoreRules, isExcluded, loadDirectoryRules } from "./ignore"
import { type FileAction, isCurrentRoot, type Workspace } from "./root"
import { isSmallRegularFile, readCheckedText } from "./text"

export type WorkspaceEntry = {
    readonly path: string
    readonly kind: "directory" | "file"
}

function pathSegments(input: unknown) {
    if (typeof input !== "string" || !input || isAbsolute(input)) return
    // Tool paths use forward slashes. A component cannot inject another ignore rule.
    if (/[\\:\r\n\0]/.test(input)) return

    const segments = input.split("/")
    if (segments.includes("..") || segments.some(isExcluded)) return
    return segments
}

async function inspectChild(workspace: Workspace, path: string, rules: Ignore) {
    const target = join(workspace.root, path)
    const stats = await lstat(target, { bigint: true })

    if (stats.isFile()) {
        if (rules.ignores(path) || !isSmallRegularFile(stats)) return
        return { kind: "file", path, stats } as const
    }

    // Check the parent before consulting any rules in the child directory.
    if (!stats.isDirectory() || rules.ignores(`${path}/`)) return
    if ((await realpath(target)) !== target) return
    if (!(await loadDirectoryRules(rules, workspace, path))) return
    return { kind: "directory", path } as const
}

async function inspectPath(workspace: Workspace, segments: readonly string[]) {
    const rules = createIgnoreRules()
    let directory = ""
    if (!(await loadDirectoryRules(rules, workspace, directory))) return

    for (const [index, segment] of segments.entries()) {
        workspace.signal?.throwIfAborted()
        if (!segment || segment === ".") continue

        const path = directory ? `${directory}/${segment}` : segment
        const entry = await inspectChild(workspace, path, rules)
        if (!entry) return
        if (entry.kind === "file") {
            if (index !== segments.length - 1) return
            return entry
        }
        directory = entry.path
    }

    return { kind: "directory", path: directory || "." } as const
}

async function findEntry(workspace: Workspace, input: unknown) {
    const segments = pathSegments(input)
    if (!segments) return
    if (!(await isCurrentRoot(workspace))) return

    try {
        const entry = await inspectPath(workspace, segments)
        if (!entry) return
        const target = join(workspace.root, entry.path)
        if ((await realpath(target)) !== target || !(await isCurrentRoot(workspace))) return
        return entry
    } catch {
        workspace.signal?.throwIfAborted()
        // Missing, inaccessible and blocked paths all have the same public result.
        return
    }
}

export async function resolveWorkspacePath(
    workspace: Workspace,
    input: unknown,
): Promise<WorkspaceEntry | undefined> {
    const entry = await findEntry(workspace, input)
    if (!entry) return
    return { path: entry.path, kind: entry.kind }
}

export async function readWorkspaceFile(
    workspace: Workspace,
    input: unknown,
    action: FileAction = "read",
) {
    const entry = await findEntry(workspace, input)
    if (entry?.kind !== "file") return

    let text: string | undefined
    try {
        const target = join(workspace.root, entry.path)
        text = await readCheckedText(target, entry.stats, workspace)
        if (text === undefined || !(await isCurrentRoot(workspace))) return
    } catch {
        workspace.signal?.throwIfAborted()
        return
    }

    // Only report accepted text files. A failed read may have a protected name.
    workspace.onActivity?.({ action, path: entry.path })
    return { path: entry.path, text }
}
