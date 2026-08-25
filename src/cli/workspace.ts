import type { Workspace, WorkspaceActivity } from "@/modules/workspace/root"
import { workspaceActivity, workspaceNotice } from "./render/workspace"

export function discloseWorkspace(
    workspace: Workspace,
    stderr: NodeJS.WritableStream = process.stderr,
): Workspace {
    stderr.write(`${workspaceNotice(workspace.root)}\n`)

    function onActivity(event: WorkspaceActivity) {
        stderr.write(`${workspaceActivity(event)}\n`)
    }

    return { ...workspace, onActivity }
}
