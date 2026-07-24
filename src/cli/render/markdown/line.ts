import type { Style } from "@/cli/terminal/style"
import { highlightCode } from "./code"
import { renderInline } from "./inline"

export type Fence = { readonly marker: string; readonly language: string }

function renderProse(line: string, style: Style) {
    const heading = /^ {0,3}#{1,6}\s+/.exec(line)
    if (heading) return style(["bold", "cyan"], renderInline(line.slice(heading[0].length), style))

    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return style("gray", "────────────")
    const quote = /^ {0,3}> ?/.exec(line)
    if (quote) return style("gray", "│ ") + renderInline(line.slice(quote[0].length), style)

    const item = line.replace(/^(\s*)[-+*]\s+/, "$1• ")
    return renderInline(item, style)
}

export function renderLine(
    line: string,
    fence: Fence | undefined,
    style: Style,
    continued: boolean,
) {
    try {
        if (continued) return { text: renderInline(line, style), fence }
        if (fence) {
            const closing = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)
            if (closing?.[1]?.startsWith(fence.marker)) {
                return { text: style("gray", "╰──"), fence: undefined }
            }
            const code = highlightCode(line, fence.language, style)
            return { text: style("gray", "│ ") + code, fence }
        }

        const opening = /^ {0,3}(`{3,}|~{3,})\s*(\S*)/.exec(line)
        if (opening?.[1]) {
            const language = opening[2]?.toLowerCase() ?? ""
            const header = style("gray", `╭─ ${language || "code"}`)
            return { text: header, fence: { marker: opening[1], language } }
        }

        return { text: renderProse(line, style), fence }
    } catch {
        // Formatting failures must never discard a model reply.
        return { text: line, fence }
    }
}
