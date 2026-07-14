export type Message = {
    readonly role: "user" | "assistant"
    readonly content: string
}

export type StreamChunk = string | { reportedModel: string }

export type StreamModel = (
    messages: readonly Message[],
    signal: AbortSignal,
) => AsyncIterable<StreamChunk>

export type TurnOutcome =
    { status: "completed" } | { status: "cancelled" } | { status: "failed"; reason?: string }
