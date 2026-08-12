import type { Dirent } from "node:fs"
import { lstat, opendir, realpath } from "node:fs/promises"
import { join } from "node:path"
import { maxScannedEntries } from "@/configs/workspace"
import { resolveWorkspacePath } from "./paths"
import type { Workspace } from "./root"

function compareNames(left: Dirent, right: Dirent) {
    if (left.name === right.name) return 0
    return left.name < right.name ? -1 : 1
}

async function scanDirectory(target: string) {
    const children: Dirent[] = []
    const directory = await opendir(target)
    for await (const child of directory) {
        children.push(child)
        // Count every entry, even if policy will hide it from the final result.
        if (children.length === maxScannedEntries) break
    }
    return children.sort(compareNames)
}

export async function inspectDirectory(workspace: Workspace, input: unknown) {
    const entry = await resolveWorkspacePath(workspace, input)
    if (entry?.kind !== "directory") return

    try {
        const target = join(workspace.root, entry.path)
        const before = await lstat(target, { bigint: true })
        if (!before.isDirectory() || (await realpath(target)) !== target) return

        const children = await scanDirectory(target)
        const after = await lstat(target, { bigint: true })
        if (
            before.dev !== after.dev ||
            before.ino !== after.ino ||
            before.ctimeNs !== after.ctimeNs
        ) {
            return
        }
        if (!(await resolveWorkspacePath(workspace, entry.path))) return
        return { path: entry.path, children }
    } catch {
        // Treat vanished or unreadable directories like other unavailable paths.
        return
    }
}
