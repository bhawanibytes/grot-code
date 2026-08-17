import { z } from "zod"
import { maxReadLines } from "@/configs/workspace"
import { readWorkspaceFile } from "./paths"
import { fitReadResult } from "./read-result"
import type { Workspace } from "./root"

const lineNumber = z.int().positive()
const lineRange = z
    .strictObject({
        startLine: lineNumber.default(1),
        endLine: lineNumber.optional(),
    })
    .refine(({ startLine, endLine }) => endLine === undefined || endLine >= startLine)

type ReadRange = Readonly<z.input<typeof lineRange>>

function selectLines(text: string, { startLine, endLine }: z.output<typeof lineRange>) {
    const lines = text.split(/\r\n?|\n/)
    // A final newline terminates the preceding line, including a blank one.
    if (lines.at(-1) === "") lines.pop()

    const last = Math.min(endLine ?? lines.length, lines.length)
    const offset = startLine - 1
    const stop = Math.min(last, offset + maxReadLines)
    const selected = lines.slice(offset, stop).map((text, index) => ({
        number: startLine + index,
        text,
    }))
    return { selected, hasMore: stop < last }
}

export async function readFile(workspace: Workspace, path: string, range: ReadRange = {}) {
    const parsed = lineRange.safeParse(range)
    if (!parsed.success) return

    const file = await readWorkspaceFile(workspace, path)
    if (!file) return

    const { selected, hasMore } = selectLines(file.text, parsed.data)
    return fitReadResult(file.path, selected, hasMore)
}
