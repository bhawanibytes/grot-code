export type Message = {
    readonly role: "user" | "assistant"
    readonly content: string
}

export type StreamModel = (
    messages: readonly Message[],
    signal: AbortSignal,
) => AsyncIterable<string>

export type TurnOutcome =
    { status: "completed" } | { status: "cancelled" } | { status: "failed"; reason?: string }
