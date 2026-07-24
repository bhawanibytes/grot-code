import type { InspectColor } from "node:util"
import { common, createLowlight } from "lowlight"
import type { Style } from "@/cli/terminal/style"

const highlighter = createLowlight(common)
type CodeNode = ReturnType<typeof highlighter.highlight>["children"][number]

const colors: Partial<Record<string, InspectColor>> = {
    "hljs-keyword": "magenta",
    "hljs-string": "green",
    "hljs-number": "yellow",
    "hljs-literal": "yellow",
    "hljs-comment": "gray",
    "hljs-title": "cyan",
    "hljs-built_in": "cyan",
    "hljs-type": "blue",
    "hljs-attr": "cyan",
    "hljs-name": "magenta",
    "hljs-addition": "green",
    "hljs-deletion": "red",
}

function renderNode(node: CodeNode, style: Style): string {
    if (node.type === "text") return node.value
    if (node.type !== "element") return ""

    const text = node.children.map((child) => renderNode(child, style)).join("")
    const classes = node.properties.className
    const name = Array.isArray(classes) ? classes[0] : undefined
    const format = typeof name === "string" ? colors[name] : undefined
    return format ? style(format, text) : text
}

export function highlightCode(line: string, language: string, style: Style) {
    if (!language || !highlighter.registered(language)) return line
    const tree = highlighter.highlight(language, line)
    return tree.children.map((node) => renderNode(node, style)).join("")
}
