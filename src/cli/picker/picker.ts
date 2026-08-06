import { emitKeypressEvents, type Key } from "node:readline"
import type { ReadStream, WriteStream } from "node:tty"
import { erasePicker, menuLines, renderPicker } from "@/cli/render/menu"
import { createMenu, menuChoice, updateMenu } from "./menu"
import { isCancel, isEnter } from "./navigation"

type PickerOptions<T extends string> = {
    readonly title: string
    readonly options: readonly T[]
    readonly selected: T | undefined
}

export function pick<T extends string>(
    input: ReadStream,
    output: WriteStream,
    { title, options, selected }: PickerOptions<T>,
): Promise<T | undefined> {
    let menu = createMenu(options, selected)
    const wasRaw = input.isRaw
    const height = Math.max(1, Math.min(8, (output.rows || 24) - 4))
    let renderedLines = 0

    return new Promise((resolve) => {
        function finish(choice?: T) {
            input.off("keypress", onKey)
            input.off("end", cancel)
            input.pause()
            input.setRawMode(wasRaw)
            erasePicker(output, renderedLines)
            resolve(choice)
        }

        function cancel() {
            finish()
        }

        function onKey(text: string, key: Key) {
            if (isCancel(key)) return cancel()
            if (isEnter(key)) {
                const choice = menuChoice(menu)
                if (choice) finish(choice)
                return
            }
            menu = updateMenu(menu, key, text)
            erasePicker(output, renderedLines)
            renderedLines = renderPicker(output, title, menuLines(menu, height))
        }

        emitKeypressEvents(input)
        input.setRawMode(true)
        input.on("keypress", onKey)
        input.once("end", cancel)
        input.resume()
        renderedLines = renderPicker(output, title, menuLines(menu, height))
    })
}
