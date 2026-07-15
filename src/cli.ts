import { ReadStream, WriteStream } from "node:tty"
import { chat } from "./cli/chat"
import type { Terminal } from "./cli/keyboard"
import { modelLabel } from "./cli/model-info"
import { pickModel } from "./cli/model-picker"
import { type Session, startConversation, switchModel } from "./cli/session"
import type { Selection } from "./configs/model"

export async function runCli(
    initialSession: Session,
    input: NodeJS.ReadableStream = process.stdin,
    output: NodeJS.WritableStream = process.stdout,
    initial?: Selection,
) {
    let session = initial ? await startConversation(initialSession, initial) : initialSession
    output.write(
        `Grot Code — ${modelLabel(session.conversation?.selection)}\nType /help for commands.\n`,
    )

    const terminal: Terminal =
        input instanceof ReadStream && output instanceof WriteStream
            ? { interactive: true, input, output }
            : { interactive: false, input, output }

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
