import { clearLine, cursorTo } from "node:readline"
import { WriteStream } from "node:tty"
import type { ToolWorkspace } from "@/modules/tools/workspace"
import { createWorkspace, type Workspace } from "@/modules/workspace/root"
import { workspaceActivity, workspaceNotice, workspaceUsage } from "./render/workspace"

export function discloseWorkspace(
    workspace: Workspace,
    stderr: NodeJS.WritableStream = process.stderr,
): ToolWorkspace {
    stderr.write(`${workspaceNotice(workspace.root)}\n`)

    function writeLine(line: string) {
        // On a shared terminal the waiting spinner occupies the current line.
        if (stderr instanceof WriteStream) {
            cursorTo(stderr, 0)
            clearLine(stderr, 0)
        }
        stderr.write(`${line}\n`)
    }

    return {
        ...workspace,
        onActivity: (event) => writeLine(workspaceActivity(event)),
        onUsage: (usage) => writeLine(workspaceUsage(usage)),
    }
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
