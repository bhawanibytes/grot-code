import type { Style } from "@/cli/terminal/style"
import type { Selection } from "@/configs/model"
import manifest from "../../../package.json" with { type: "json" }
import { modelLabel } from "./model-info"

export const version = manifest.version

function shorten(label: string, width: number) {
    if (label.length <= width) return label
    if (width < 10) return label.slice(0, width)
    // Keep the suffix that distinguishes variants of the same model.
    return `${label.slice(0, width - 9)}…${label.slice(-8)}`
}

function shortcuts(width: number, style: Style) {
    const full = "/model change model   /help commands   /exit quit"
    const compact = "/model  /help  /exit"
    if (width >= full.length) return full.replace(/\/\w+/g, (command) => style("cyan", command))
    if (width >= compact.length) return style("cyan", compact)
    return width >= 5 ? style("cyan", "/help") : ""
}

export function welcome(selection: Selection | undefined, columns: number, style: Style) {
    const width = Math.max(1, (columns || 80) - 1)
    const logo = width >= 44 ? ["╭────", "│  ─╮", "╰───╯"] : []
    const space = logo.length ? width - 7 : width
    const title = `Grot Code v${version}`
    const model = selection ? modelLabel(selection) : "Choose a model to start"
    const lines = [
        style("bold", title.length <= space ? title : "Grot Code".slice(0, space)),
        shorten(model, space),
        shortcuts(space, style),
    ]

    const rows = lines.map((line, index) => {
        const mark = logo[index]
        return mark ? `${style("cyan", mark)}  ${line}` : line
    })
    return `\n${rows.join("\n")}\n\n`
}
