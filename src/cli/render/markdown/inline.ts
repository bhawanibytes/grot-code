import { Lexer, type Token } from "marked"
import type { Style } from "@/cli/terminal/style"

function renderChildren(token: Token, style: Style): string {
    if ("tokens" in token && token.tokens) {
        return token.tokens.map((part) => renderToken(part, style)).join("")
    }
    return token.raw
}

function renderToken(token: Token, style: Style): string {
    switch (token.type) {
        case "strong":
            return style("bold", renderChildren(token, style))
        case "em":
            return style("italic", renderChildren(token, style))
        case "del":
            return style("strikethrough", renderChildren(token, style))
        case "codespan":
        case "escape": {
            const text: unknown = token.text
            if (typeof text !== "string") return token.raw
            return token.type === "codespan" ? style("cyan", text) : text
        }
        case "link":
        case "image": {
            if (typeof token.href !== "string") return token.raw
            const label = renderChildren(token, style)
            const url = style("underline", token.href)
            return label && label !== token.href ? `${label} (${url})` : url
        }
        default:
            return token.raw
    }
}

export function renderInline(text: string, style: Style) {
    return Lexer.lexInline(text)
        .map((token) => renderToken(token, style))
        .join("")
}
