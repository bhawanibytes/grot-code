import { stripVTControlCharacters } from "node:util"
import type { Style } from "@/cli/terminal/style"
import { type Fence, renderLine } from "./line"

export type MarkdownState = {
    readonly pending: string
    readonly continued: boolean
    readonly fence: Fence | undefined
}

export const initialMarkdown: MarkdownState = { pending: "", continued: false, fence: undefined }

function safeText(text: string) {
    // Only our renderer may emit terminal controls. Keep line breaks and tabs.
    return stripVTControlCharacters(text).replace(/\p{Cc}/gu, (char) =>
        char === "\t" || char === "\n" ? char : "",
    )
}

function plainPrefixLength(text: string, continued: boolean) {
    if (!continued && /^\s*(?:$|[#>+-])/.test(text)) return 0
    const marker = text.search(/[\\*`~_[!<]/)
    return marker === -1 ? text.length : marker
}

export function renderMarkdown(state: MarkdownState, chunk: string, style: Style, finish = false) {
    const lines = (state.pending + safeText(chunk)).split("\n")
    const tail = lines.pop() ?? ""
    let { fence, continued } = state
    let text = ""

    for (const line of lines) {
        const rendered = renderLine(line, fence, style, continued)
        text += `${rendered.text}\n`
        fence = rendered.fence
        continued = false
    }

    if (finish) {
        if (tail) text += renderLine(tail, fence, style, continued).text
        return { text, state: initialMarkdown }
    }

    // Keep partial code and Markdown until the next newline. Plain prose can stream now.
    const length = fence ? 0 : plainPrefixLength(tail, continued)
    const pending = tail.slice(length)
    return {
        text: text + tail.slice(0, length),
        state: { pending, fence, continued: continued || length > 0 },
    }
}
