import { ReadStream, WriteStream } from "node:tty"
import { chat } from "./cli/chat"
import type { Terminal } from "./cli/keyboard"
import { modelLabel } from "./cli/model-info"
import { pickModel } from "./cli/model-picker"
import { type Session, switchModel } from "./cli/session"
import { color, plain } from "./cli/style"
import { welcome } from "./cli/welcome"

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

    const selection = session.conversation?.selection
    if (terminal.interactive) {
        const style = terminal.output.hasColors() ? color : plain
        output.write(welcome(selection, terminal.output.columns, style))
    } else {
        output.write(`Grot Code — ${modelLabel(selection)}\nType /help for commands.\n`)
    }

    let showPicker = !session.conversation
    while (true) {
        if (showPicker && terminal.interactive) {
            const current = session.conversation?.selection
            const choice = await pickModel(terminal.input, terminal.output, current)
            if (terminal.input.readableEnded) return
            if (choice) {
                const result = await switchModel(session, choice.provider, choice.model)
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
