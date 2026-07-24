import { clearScreenDown, type Interface, type Key } from "node:readline"
import type { WriteStream } from "node:tty"
import { isEnter, moveSelection } from "@/cli/picker/navigation"
import { menuRows, showBelowPrompt } from "@/cli/render/menu"
import { type Command, commands, formatCommand } from "./registry"

export function suggestCommands(
    terminal: Interface,
    input: NodeJS.ReadableStream,
    output: WriteStream,
) {
    let highlighted: Command | undefined
    let index = 0

    function hide() {
        if (highlighted) clearScreenDown(output)
        highlighted = undefined
    }

    // Readline submits on Enter, so insert the missing suffix before it handles the key.
    function beforeKey(_text: string, key: Key) {
        const command = highlighted
        hide()
        if (command && isEnter(key)) {
            terminal.write(command.name.slice(terminal.line.length))
        }
    }

    function afterKey(_text: string, key: Key) {
        const { line, cursor } = terminal
        if (key.name === "escape" || cursor !== line.length || !line.startsWith("/")) {
            index = 0
            return
        }

        const matches = commands.filter((command) => command.name.startsWith(line))
        index = moveSelection(index, key, matches.length)
        highlighted = matches[index]
        if (!highlighted) return

        const height = Math.max(1, (output.rows || 24) - 2)
        const rows = menuRows(matches, index, height, formatCommand)
        showBelowPrompt(output, rows, terminal.getCursorPos().cols)
    }

    input.prependListener("keypress", beforeKey)
    input.on("keypress", afterKey)
    terminal.once("close", () => {
        input.off("keypress", beforeKey)
        input.off("keypress", afterKey)
        hide()
    })
}
