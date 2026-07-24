export type Message = {
    readonly role: "user" | "assistant"
    readonly content: string
}

export type TokenUsage = {
    readonly inputTokens: number | undefined
    readonly outputTokens: number | undefined
}

export type StreamChunk = string | { reportedModel: string } | { usage: TokenUsage }

export type StreamModel = (
    messages: readonly Message[],
    signal: AbortSignal,
) => AsyncIterable<StreamChunk>

export type Agent = {
    readonly model: StreamModel
    readonly history: readonly Message[]
    readonly reportedModel: string | undefined
}

export type TurnOutcome =
    | { status: "completed"; usage?: TokenUsage }
    | { status: "cancelled" }
    | { status: "failed"; reason?: string }
