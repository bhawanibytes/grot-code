import { ReadStream, WriteStream } from "node:tty"
import type { Selection } from "@/configs/model"
import type { Session } from "@/modules/session/types"
import { chat } from "./chat"
import { chooseModel } from "./commands/handler"
import { pickModel } from "./picker/model-picker"
import { modelLabel } from "./render/model-info"
import { welcome } from "./render/welcome"
import type { Terminal } from "./terminal/keyboard"
import { color, plain } from "./terminal/style"

function showWelcome(terminal: Terminal, selection?: Selection) {
    const { interactive, output } = terminal
    if (!interactive) {
        output.write(`Grot Code — ${modelLabel(selection)}\nType /help for commands.\n`)
        return
    }

    const style = output.hasColors() ? color : plain
    output.write(welcome(selection, output.columns, style))
}

export async function runCli(
    initialSession: Session,
    input: NodeJS.ReadableStream = process.stdin,
    output: NodeJS.WritableStream = process.stdout,
) {
    let session = initialSession
    const terminal: Terminal =
        input instanceof ReadStream && output instanceof WriteStream
            ? { interactive: true, input, output }
            : { interactive: false, input, output }

    showWelcome(terminal, session.conversation?.selection)

    let showPicker = !session.conversation
    while (true) {
        if (showPicker && terminal.interactive) {
            const current = session.conversation?.selection
            const choice = await pickModel(terminal.input, terminal.output, current)
            if (terminal.input.readableEnded) return
            if (choice) {
                const result = await chooseModel(session, choice.provider, choice.model)
                session = result.session
                output.write(`${result.message}\n`)
            }
        }

        const result = await chat(session, terminal)
        if (result.action === "exit") return
        session = result.session
        showPicker = true
    }
}
