import { clearScreenDown, cursorTo, moveCursor } from "node:readline"
import type { WriteStream } from "node:tty"
import type { Menu } from "@/cli/picker/menu"

export function menuRows<T>(
    items: readonly T[],
    selected: number,
    limit: number,
    label: (item: T) => string,
) {
    const start = Math.max(0, selected - limit + 1)
    const visible = items.slice(start, start + limit)
    return visible.map((item, index) => {
        const marker = start + index === selected ? "❯" : " "
        return `${marker} ${label(item)}`
    })
}

export function menuLines({ matches, index, query }: Menu<string>, limit: number) {
    if (!matches.length) return [`Filter: ${query}  (0/0)`, "  No matches"]
    const header = `Filter: ${query}  (${index + 1}/${matches.length})`
    return [header, ...menuRows(matches, index, limit, String)]
}

function fitToScreen(output: WriteStream, lines: string[]) {
    // Leave the last column empty to prevent automatic line wrapping.
    const width = Math.max(1, (output.columns || 80) - 1)
    return lines.map((line) => line.slice(0, width)).join("\n")
}

export function showBelowPrompt(output: WriteStream, lines: string[], column: number) {
    output.write(`\n${fitToScreen(output, lines)}`)
    moveCursor(output, 0, -lines.length)
    cursorTo(output, column)
}

export function erasePicker(output: WriteStream, lineCount: number) {
    if (!lineCount) return
    cursorTo(output, 0)
    moveCursor(output, 0, -lineCount)
    clearScreenDown(output)
}

export function renderPicker(output: WriteStream, title: string, rows: string[]) {
    const lines = [title, ...rows, "↑↓ Move   Enter Choose   Esc Cancel"]
    output.write(`${fitToScreen(output, lines)}\n`)
    return lines.length
}
