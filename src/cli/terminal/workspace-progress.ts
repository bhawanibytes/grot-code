import { clearLine, cursorTo } from "node:readline"
import { workspaceUsage } from "@/cli/render/workspace"
import { createActivityGroups } from "@/cli/render/workspace-group"
import type { WorkspaceUsage } from "@/modules/tools/budget"
import type { WorkspaceActivity } from "@/modules/workspace/root"

const labels = {
    list: "Listing directories…",
    inspect: "Inspecting files…",
    search: "Searching files…",
    read: "Reading a file…",
}

type Output = NodeJS.WritableStream & { readonly columns: number }

export function createWorkspaceProgress(stderr: Output) {
    function writeLine(line: string) {
        cursorTo(stderr, 0)
        clearLine(stderr, 0)
        stderr.write(`${line}\n`)
    }

    const groups = createActivityGroups(writeLine)
    let label: string | undefined

    function onActivity(event: WorkspaceActivity) {
        label = labels[event.action]
        groups.append(event, stderr.columns || 80)
    }

    function onUsage(usage: WorkspaceUsage) {
        finish()
        writeLine(workspaceUsage(usage, stderr.columns || 80))
    }

    function nextFrame() {
        groups.flush()
        const message = label
        label = undefined
        return message
    }

    function finish() {
        groups.finish()
        label = undefined
    }

    return { onActivity, onUsage, nextFrame, finish }
}

export type WorkspaceProgress = ReturnType<typeof createWorkspaceProgress>
