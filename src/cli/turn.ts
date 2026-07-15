import type { Interface } from "node:readline"
import { type Agent, sendPrompt, type TurnOutcome } from "../agent"
import type { Terminal } from "./keyboard"
import { startLoading } from "./loading"

function turnEnding(outcome: TurnOutcome) {
    switch (outcome.status) {
        case "completed":
            return "\n"
        case "cancelled":
            return "\n[Interrupted]\n"
        case "failed":
            return `\n[${outcome.reason ?? "Request failed. Try again."}]\n`
    }
}

export async function runTurn(agent: Agent, prompt: string, reader: Interface, terminal: Terminal) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    const stopLoading = terminal.interactive ? startLoading(terminal.output) : undefined

    function writeText(text: string) {
        if (!text) return
        stopLoading?.()
        terminal.output.write(text)
    }

    reader.on("SIGINT", cancel)
    process.on("SIGINT", cancel)
    try {
        const result = await sendPrompt(agent, prompt, controller.signal, writeText)
        stopLoading?.()
        terminal.output.write(turnEnding(result.outcome))
        return result.agent
    } finally {
        stopLoading?.()
        reader.off("SIGINT", cancel)
        process.off("SIGINT", cancel)
    }
}
