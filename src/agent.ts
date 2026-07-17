import { failedTurn } from "./agent/failure"
import { streamReply } from "./agent/stream"
import type { Message, StreamModel, TurnOutcome } from "./agent/types"

export type { Message, StreamModel, TurnOutcome } from "./agent/types"

export type Agent = {
    readonly model: StreamModel
    readonly history: readonly Message[]
    readonly reportedModel: string | undefined
}

export function createAgent(model: StreamModel): Agent {
    return { model, history: [], reportedModel: undefined }
}

function completeTurn(
    agent: Agent,
    user: Message,
    reply: { text: string; reportedModel: string | undefined },
): Agent {
    const assistant: Message = { role: "assistant", content: reply.text }
    return {
        ...agent,
        history: [...agent.history, user, assistant],
        reportedModel: reply.reportedModel,
    }
}

// Track in-flight requests separately from immutable conversation data.
const pending = new WeakSet<Agent>()

export async function sendPrompt(
    agent: Agent,
    prompt: string,
    signal: AbortSignal,
    onText: (text: string) => void,
): Promise<{ agent: Agent; outcome: TurnOutcome }> {
    if (signal.aborted) return { agent, outcome: { status: "cancelled" } }
    if (pending.has(agent)) return { agent, outcome: { status: "failed" } }

    pending.add(agent)
    try {
        const user: Message = { role: "user", content: prompt }
        const stream = agent.model([...agent.history, user], signal)
        const reply = await streamReply(stream, signal, onText)
        signal.throwIfAborted()

        const nextAgent = completeTurn(agent, user, reply)
        const outcome: TurnOutcome = reply.usage
            ? { status: "completed", usage: reply.usage }
            : { status: "completed" }
        return { agent: nextAgent, outcome }
    } catch (error) {
        if (signal.aborted) return { agent, outcome: { status: "cancelled" } }
        return { agent, outcome: failedTurn(error) }
    } finally {
        pending.delete(agent)
    }
}
