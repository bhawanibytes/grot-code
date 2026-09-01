import { maxModelRequests, maxToolCalls } from "@/configs/workspace"
import type { WorkspaceUsage } from "@/modules/tools/budget"
import type { WorkspaceActivity } from "@/modules/workspace/root"

function displayPath(path: string) {
    // JSON escapes quotes and ASCII controls. Also escape C1, direction and line controls.
    return JSON.stringify(path).replace(
        /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
        (character) => `\\u{${character.codePointAt(0)?.toString(16)}}`,
    )
}

export function workspaceNotice(root: string) {
    return [
        `[workspace] Read-only access for this session in ${displayPath(root)}`,
        "Relative paths, search matches and file excerpts may go to the selected provider.",
        "Allowed files can contain private information that filename filters miss.",
    ].join("\n")
}

export function workspaceActivity({ action, path }: WorkspaceActivity) {
    return `[workspace] ${action} ${displayPath(path)}`
}

export function workspaceUsage({ toolCalls, unsuccessful, modelRequests }: WorkspaceUsage) {
    const tools = `Tool calls ${toolCalls}/${maxToolCalls}`
    const failures = unsuccessful ? ` (${unsuccessful} unsuccessful)` : ""
    const requests = `Model requests ${modelRequests}/${maxModelRequests}`
    return `[workspace] ${tools}${failures} · ${requests}`
}
