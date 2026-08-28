import { clearLine, cursorTo } from "node:readline"
import { WriteStream } from "node:tty"
import { createWorkspace, type Workspace, type WorkspaceActivity } from "@/modules/workspace/root"
import { workspaceActivity, workspaceNotice } from "./render/workspace"

export function discloseWorkspace(
    workspace: Workspace,
    stderr: NodeJS.WritableStream = process.stderr,
): Workspace {
    stderr.write(`${workspaceNotice(workspace.root)}\n`)

    function onActivity(event: WorkspaceActivity) {
        // On a shared terminal the waiting spinner occupies the current line.
        if (stderr instanceof WriteStream) {
            cursorTo(stderr, 0)
            clearLine(stderr, 0)
        }
        stderr.write(`${workspaceActivity(event)}\n`)
    }

    return { ...workspace, onActivity }
}

export async function openWorkspace(
    launchDirectory = process.cwd,
    stderr: NodeJS.WritableStream = process.stderr,
) {
    try {
        const workspace = await createWorkspace(launchDirectory())
        return discloseWorkspace(workspace, stderr)
    } catch {
        stderr.write("Cannot access the launch directory. Continuing in chat mode without tools.\n")
        return
    }
}
