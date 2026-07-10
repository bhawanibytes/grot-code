import { failedTurn } from "./agent/failure"
import { streamReply } from "./agent/stream"
import type { Message, StreamModel, TurnOutcome } from "./agent/types"

export type { Message, StreamModel, TurnOutcome } from "./agent/types"

export function createAgent(model: StreamModel) {
    const history: Message[] = []
    let active = false

    async function turn(
        prompt: string,
        signal: AbortSignal,
        onChunk: (text: string) => void,
    ): Promise<TurnOutcome> {
        if (signal.aborted) return { status: "cancelled" }
        if (active) return { status: "failed" }

        active = true
        try {
            const user: Message = { role: "user", content: prompt }
            const stream = model([...history, user], signal)
            const reply = await streamReply(stream, signal, onChunk)
            if (signal.aborted) return { status: "cancelled" }

            history.push(user, { role: "assistant", content: reply })
            return { status: "completed" }
        } catch (error) {
            return signal.aborted ? { status: "cancelled" } : failedTurn(error)
        } finally {
            active = false
        }
    }

    return { turn }
}
