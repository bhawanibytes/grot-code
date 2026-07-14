import { createInterface } from "node:readline"
import type { ReadStream, WriteStream } from "node:tty"
import { suggestCommands } from "./command-suggestions"
import { handleCommand } from "./handle-command"
import { type Session, withAgent } from "./session"
import { runTurn } from "./turn"

export type Terminal =
    | { interactive: true; input: ReadStream; output: WriteStream }
    | { interactive: false; input: NodeJS.ReadableStream; output: NodeJS.WritableStream }

type ChatResult = { action: "exit" | "pick-model"; session: Session }

export async function chat(initialSession: Session, terminal: Terminal): Promise<ChatResult> {
    let session = initialSession
    const { input, output, interactive } = terminal
    const reader = createInterface({ input, output, historySize: 0 })
    if (interactive) suggestCommands(reader, input, output)

    const write = (text: string) => output.write(text)
    let closed = false
    reader.once("close", () => {
        closed = true
    })

    try {
        reader.prompt()
        for await (const raw of reader) {
            const line = raw.trim()
            if (line === "/exit" || line === "exit") return { action: "exit", session }
            if (interactive && line === "/model") return { action: "pick-model", session }

            const conversation = session.conversation
            if (conversation && line && !line.startsWith("/")) {
                const agent = await runTurn(conversation.agent, line, reader, write)
                session = withAgent(session, agent)
            } else {
                const result = await handleCommand(session, line)
                session = result.session
                if (result.message) write(`${result.message}\n`)
            }

            if (!closed) reader.prompt()
        }
        return { action: "exit", session }
    } finally {
        // Release the keyboard before the model picker takes over.
        reader.close()
    }
}
