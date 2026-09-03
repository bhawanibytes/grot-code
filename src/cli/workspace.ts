import type { ToolWorkspace } from "@/modules/tools/workspace"
import { createWorkspace, type Workspace } from "@/modules/workspace/root"
import { workspaceActivity, workspaceNotice, workspaceUsage } from "./render/workspace"
import type { WorkspaceProgress } from "./terminal/workspace-progress"

export function discloseWorkspace(
    workspace: Workspace,
    stderr: NodeJS.WritableStream = process.stderr,
    progress?: WorkspaceProgress,
): ToolWorkspace {
    stderr.write(`${workspaceNotice(workspace.root)}\n`)
    if (progress)
        return { ...workspace, onActivity: progress.onActivity, onUsage: progress.onUsage }
    return {
        ...workspace,
        onActivity: (event) => stderr.write(`${workspaceActivity(event)}\n`),
        onUsage: (usage) => stderr.write(`${workspaceUsage(usage)}\n`),
    }
}

export async function openWorkspace(
    launchDirectory = process.cwd,
    stderr: NodeJS.WritableStream = process.stderr,
    progress?: WorkspaceProgress,
) {
    try {
        const workspace = await createWorkspace(launchDirectory())
        return discloseWorkspace(workspace, stderr, progress)
    } catch {
        stderr.write("Cannot access the launch directory. Continuing in chat mode without tools.\n")
        return
    }
}
