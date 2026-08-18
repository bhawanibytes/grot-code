import { maxExcerptCharacters } from "@/configs/workspace"
import { sourceLines } from "./text"

export type SearchMatch = {
    readonly path: string
    readonly line: number
    readonly excerpt: string
}

function excerpt(line: string, index: number, query: string) {
    if (line.length <= maxExcerptCharacters) return line

    // indexOf counts UTF-16 units. Slice by code point to keep emoji intact.
    const characters = Array.from(line)
    const matchStart = Array.from(line.slice(0, index)).length
    const context = Math.max(0, Math.floor((maxExcerptCharacters - Array.from(query).length) / 2))
    const lastStart = characters.length - maxExcerptCharacters
    const start = Math.max(0, Math.min(matchStart - context, lastStart))
    return characters.slice(start, start + maxExcerptCharacters).join("")
}

export function* matchingLines(path: string, text: string, query: string) {
    for (const [index, line] of sourceLines(text).entries()) {
        const offset = line.indexOf(query)
        if (offset < 0) continue
        yield { path, line: index + 1, excerpt: excerpt(line, offset, query) }
    }
}
