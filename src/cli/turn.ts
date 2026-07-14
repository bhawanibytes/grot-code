import type { Interface } from "node:readline"
import { type Agent, sendPrompt, type TurnOutcome } from "../agent"

const endings = {
    completed: "\n",
    cancelled: "\n[Interrupted]\n",
    failed: "\n[Request failed. Try again.]\n",
} satisfies Record<TurnOutcome["status"], string>

export async function runTurn(
    agent: Agent,
    prompt: string,
    terminal: Interface,
    write: (text: string) => void,
) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    terminal.on("SIGINT", cancel)
    process.on("SIGINT", cancel)
    try {
        const { agent: nextAgent, outcome } = await sendPrompt(
            agent,
            prompt,
            controller.signal,
            write,
        )
        if (outcome.status === "failed" && outcome.reason) {
            write(`\n[${outcome.reason}]\n`)
        } else {
            write(endings[outcome.status])
        }
        return nextAgent
    } finally {
        terminal.off("SIGINT", cancel)
        process.off("SIGINT", cancel)
    }
}
