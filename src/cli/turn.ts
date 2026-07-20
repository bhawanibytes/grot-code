import type { Interface } from "node:readline"
import { type Agent, sendPrompt, type TurnOutcome } from "../agent"
import type { Terminal } from "./keyboard"
import { startLoading } from "./loading"
import { initialMarkdown, renderMarkdown } from "./markdown/stream"
import { color, plain } from "./markdown/style"
import { replySummary } from "./reply-summary"

function turnEnding(outcome: TurnOutcome, elapsedMs?: number) {
    switch (outcome.status) {
        case "completed":
            if (elapsedMs === undefined) return "\n"
            return `\n${replySummary(outcome.usage, elapsedMs)}\n`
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

    let markdown = initialMarkdown
    const style = terminal.interactive && terminal.output.hasColors?.() ? color : plain

    function writeText(chunk: string, finish = false) {
        let text = chunk
        if (terminal.interactive) {
            const rendered = renderMarkdown(markdown, chunk, style, finish)
            markdown = rendered.state
            text = rendered.text
        }

        if (!text) return
        stopLoading?.()
        terminal.output.write(text)
    }

    reader.on("SIGINT", cancel)
    process.on("SIGINT", cancel)
    try {
        const startedAt = performance.now()
        const result = await sendPrompt(agent, prompt, controller.signal, writeText)
        const elapsedMs = performance.now() - startedAt
        writeText("", true)
        stopLoading?.()
        terminal.output.write(
            turnEnding(result.outcome, terminal.interactive ? elapsedMs : undefined),
        )
        return result.agent
    } finally {
        stopLoading?.()
        reader.off("SIGINT", cancel)
        process.off("SIGINT", cancel)
    }
}
