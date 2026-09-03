import { posix } from "node:path"
import type { WorkspaceActivity } from "@/modules/workspace/root"
import { displayPath } from "./workspace"

export function createActivityGroups(writeLine: (line: string) => void) {
    let heading = ""
    let row = ""

    function flush() {
        if (!row) return
        writeLine(row)
        row = ""
    }

    function finish() {
        flush()
        heading = ""
    }

    function appendName(name: string, columns: number) {
        const next = row ? `${row} · ${name}` : `    ${name}`
        // Leave the final column free. Let the terminal wrap a single long name intact.
        if (!row || Buffer.byteLength(next) < columns) {
            row = next
            return
        }
        flush()
        row = `    ${name}`
    }

    function append({ action, path }: WorkspaceActivity, columns: number) {
        if (action === "list" || action === "read") {
            finish()
            const label = action === "list" ? "Listed" : "Read"
            writeLine(`  ${label}  ${displayPath(path)}`)
            return
        }

        const label = action === "search" ? "Searched" : "Inspected"
        const next = `  ${label}  ${displayPath(posix.dirname(path))}`
        if (next !== heading) {
            flush()
            heading = next
            writeLine(heading)
        }
        appendName(displayPath(posix.basename(path)), columns)
    }

    return { append, flush, finish }
}
