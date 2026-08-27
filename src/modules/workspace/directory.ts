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

export function createScanBudget() {
    let remaining = maxScannedEntries

    function countEntry() {
        remaining--
    }

    return { countEntry, exhausted: () => remaining <= 0 }
}

async function scanDirectory(
    target: string,
    budget: ReturnType<typeof createScanBudget>,
    signal?: AbortSignal,
) {
    signal?.throwIfAborted()
    const children: Dirent[] = []
    const directory = await opendir(target)
    for await (const child of directory) {
        signal?.throwIfAborted()
        // Count hidden entries and scans discarded by the final directory checks.
        budget.countEntry()
        children.push(child)
        if (budget.exhausted()) break
    }
    return children.sort(compareNames)
}

export async function inspectDirectory(
    workspace: Workspace,
    input: unknown,
    budget = createScanBudget(),
) {
    if (budget.exhausted()) return
    const entry = await resolveWorkspacePath(workspace, input)
    if (entry?.kind !== "directory") return

    let children: Dirent[]
    try {
        const target = join(workspace.root, entry.path)
        const before = await lstat(target, { bigint: true })
        if (!before.isDirectory() || (await realpath(target)) !== target) return

        children = await scanDirectory(target, budget, workspace.signal)
        const after = await lstat(target, { bigint: true })
        if (
            before.dev !== after.dev ||
            before.ino !== after.ino ||
            before.ctimeNs !== after.ctimeNs
        ) {
            return
        }
        if (!(await resolveWorkspacePath(workspace, entry.path))) return
    } catch {
        workspace.signal?.throwIfAborted()
        // Treat vanished or unreadable directories like other unavailable paths.
        return
    }

    workspace.signal?.throwIfAborted()
    workspace.onActivity?.({ action: "list", path: entry.path })
    return { path: entry.path, children }
}
