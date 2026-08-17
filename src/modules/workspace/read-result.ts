import { maxResultBytes } from "@/configs/workspace"

type NumberedLine = {
    readonly number: number
    readonly text: string
    readonly partial?: true
}

type ReadStatus =
    | { readonly truncated: false }
    | { readonly truncated: true; readonly reason: "line-limit"; readonly nextLine: number }
    | { readonly truncated: true; readonly reason: "byte-limit"; readonly nextLine?: number }

export type FileRead = ReadStatus & {
    readonly path: string
    readonly startLine: number | null
    readonly endLine: number | null
    readonly lines: readonly NumberedLine[]
}

function result(path: string, lines: readonly NumberedLine[], status: ReadStatus): FileRead {
    return {
        path,
        startLine: lines[0]?.number ?? null,
        endLine: lines.at(-1)?.number ?? null,
        lines,
        ...status,
    }
}

function jsonBytes(value: unknown) {
    return Buffer.byteLength(JSON.stringify(value))
}

function partialLine(path: string, line: NumberedLine, hasNext: boolean) {
    const status: ReadStatus = {
        truncated: true,
        reason: "byte-limit",
        ...(hasNext && { nextLine: line.number + 1 }),
    }
    const prefix = { number: line.number, text: "", partial: true } as const
    let remaining = maxResultBytes - jsonBytes(result(path, [prefix], status))
    if (remaining < 0) return

    // Count escaped JSON bytes without the enclosing quotes, one Unicode code point at a time.
    let text = ""
    for (const character of line.text) {
        remaining -= jsonBytes(character) - 2
        if (remaining < 0) break
        text += character
    }
    return result(path, [{ ...prefix, text }], status)
}

// Find the longest complete prefix without serializing every possible page.
function fitWholeLines(path: string, lines: readonly NumberedLine[], startLine: number) {
    let low = 1
    let high = lines.length - 1
    let best: FileRead | undefined
    while (low <= high) {
        const count = Math.floor((low + high) / 2)
        const candidate = result(path, lines.slice(0, count), {
            truncated: true,
            reason: "byte-limit",
            nextLine: startLine + count,
        })
        if (jsonBytes(candidate) <= maxResultBytes) {
            best = candidate
            low = count + 1
        } else {
            high = count - 1
        }
    }
    return best
}

export function fitReadResult(path: string, lines: readonly NumberedLine[], hasMore: boolean) {
    const first = lines[0]
    const status: ReadStatus =
        first && hasMore
            ? { truncated: true, reason: "line-limit", nextLine: first.number + lines.length }
            : { truncated: false }
    const page = result(path, lines, status)
    if (jsonBytes(page) <= maxResultBytes) return page
    if (!first) return

    const whole = fitWholeLines(path, lines, first.number)
    return whole ?? partialLine(path, first, lines.length > 1 || hasMore)
}
