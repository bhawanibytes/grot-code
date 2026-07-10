import type { Interface } from "node:readline"
import type { createAgent, TurnOutcome } from "../agent"

const endings = {
    completed: "\n",
    cancelled: "\n[Interrupted]\n",
    failed: "\n[Request failed. Try again.]\n",
} satisfies Record<TurnOutcome["status"], string>

export async function runTurn(
    agent: ReturnType<typeof createAgent>,
    prompt: string,
    terminal: Interface,
    write: (text: string) => void,
) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    terminal.on("SIGINT", cancel)
    process.on("SIGINT", cancel)
    try {
        const result = await agent.turn(prompt, controller.signal, write)
        if (result.status === "failed" && result.reason) {
            write(`\n[${result.reason}]\n`)
        } else {
            write(endings[result.status])
        }
    } finally {
        terminal.off("SIGINT", cancel)
        process.off("SIGINT", cancel)
    }
}
