import { createInterface } from "node:readline"
import { PassThrough } from "node:stream"
import type { ReadStream, WriteStream } from "node:tty"
import { suggestCommands } from "@/cli/commands/suggestions"

export type Terminal =
    | { interactive: true; input: ReadStream; output: WriteStream }
    | { interactive: false; input: NodeJS.ReadableStream; output: NodeJS.WritableStream }

export function openReader(terminal: Terminal, isResponding: () => boolean) {
    const { input, output, interactive } = terminal
    if (!interactive) return createInterface({ input, output, historySize: 0 })

    // Filter before readline can echo keystrokes or open command suggestions.
    const keyboard = new PassThrough()
    const reader = createInterface({ input: keyboard, output, terminal: true, historySize: 0 })
    const wasRaw = input.isRaw

    function forwardKeys(chunk: Buffer | string) {
        if (!isResponding()) {
            keyboard.write(chunk)
        } else if (chunk.includes("\x03")) {
            keyboard.write("\x03")
        }
    }

    const endInput = () => keyboard.end()
    suggestCommands(reader, keyboard, output)
    input.setRawMode(true)
    input.on("data", forwardKeys)
    input.once("end", endInput)
    input.resume()

    reader.once("close", () => {
        input.off("data", forwardKeys)
        input.off("end", endInput)
        input.pause()
        input.setRawMode(wasRaw)
        keyboard.destroy()
    })
    return reader
}
