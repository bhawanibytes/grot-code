import { withAgent } from "@/modules/session/session"
import type { Session } from "@/modules/session/types"
import { handleCommand } from "./commands/handler"
import { openReader } from "./terminal/keyboard"
import type { Terminal } from "./terminal/terminal"
import { runTurn } from "./turn"

type ChatResult = { action: "exit" | "pick-model"; session: Session }

async function runCommand(session: Session, line: string, terminal: Terminal) {
    const result = await handleCommand(session, line)
    if (result.message) terminal.output.write(`${result.message}\n`)
    return result.session
}

export async function chat(initialSession: Session, terminal: Terminal): Promise<ChatResult> {
    let session = initialSession
    let responding = false
    const reader = openReader(terminal, () => responding)
    let closed = false
    reader.once("close", () => {
        closed = true
    })

    try {
        reader.prompt()
        for await (const raw of reader) {
            const line = raw.trim()
            if (line === "/exit" || line === "exit") return { action: "exit", session }
            if (terminal.interactive && line === "/model") return { action: "pick-model", session }

            const conversation = session.conversation
            if (conversation && line && !line.startsWith("/")) {
                responding = true
                const agent = await runTurn(conversation.agent, line, reader, terminal)
                responding = false
                session = withAgent(session, agent)
            } else {
                session = await runCommand(session, line, terminal)
            }

            if (!closed) reader.prompt()
        }
        return { action: "exit", session }
    } finally {
        // Release the keyboard before the model picker takes over.
        reader.close()
    }
}
