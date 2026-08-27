import { lstat, realpath } from "node:fs/promises"
import { configError } from "@/errors/config"

export type FileAction = "inspect" | "search" | "read"

export type WorkspaceActivity = {
    readonly action: "list" | FileAction
    readonly path: string
}

export type Workspace = {
    readonly root: string
    readonly device: bigint
    readonly inode: bigint
    readonly signal?: AbortSignal
    readonly onActivity?: (event: WorkspaceActivity) => void
    readonly reserveRead?: (bytes: number) => boolean
}

async function inspectRoot(directory: string): Promise<Workspace | undefined> {
    if (!directory) return

    try {
        const root = await realpath(directory)
        const stats = await lstat(root, { bigint: true })
        if (!stats.isDirectory()) return
        return { root, device: stats.dev, inode: stats.ino }
    } catch {
        // Keep local paths and system errors out of setup diagnostics.
        return
    }
}

export async function createWorkspace(directory: string): Promise<Workspace> {
    const workspace = await inspectRoot(directory)
    if (!workspace) {
        throw configError("Cannot access the launch directory. Check its location and permissions.")
    }
    return workspace
}

// A directory can be replaced at the same path while the session is running.
export async function isCurrentRoot(workspace: Workspace) {
    workspace.signal?.throwIfAborted()
    const current = await inspectRoot(workspace.root)
    workspace.signal?.throwIfAborted()
    return (
        current?.root === workspace.root &&
        current.device === workspace.device &&
        current.inode === workspace.inode
    )
}
