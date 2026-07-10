import { createInterface } from "node:readline"
import type { createSession } from "./cli/session"
import { runTurn } from "./cli/turn"
import type { Selection } from "./configs/model"

export async function runCli(
    session: ReturnType<typeof createSession>,
    input: NodeJS.ReadableStream = process.stdin,
    output: NodeJS.WritableStream = process.stdout,
    initial?: Selection,
) {
    const name = initial ? await session.select(initial) : session.usage
    const terminal = createInterface({ input, output, historySize: 0 })
    const write = (text: string) => output.write(text)
    let closed = false
    terminal.once("close", () => {
        closed = true
    })
    write(`Grot Code — ${name}\nType /help for commands.\n`)
    terminal.prompt()
    try {
        for await (const raw of terminal) {
            const line = raw.trim()
            if (line === "/exit" || line === "exit") break
            const response = await session.handle(line)
            if (typeof response !== "string") {
                await runTurn(response, line, terminal, write)
            } else if (response) {
                write(`${response}\n`)
            }
            if (!closed) terminal.prompt()
        }
    } finally {
        terminal.close()
    }
}
