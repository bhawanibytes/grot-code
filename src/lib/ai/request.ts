import type { LanguageModel } from "ai"
import type { Message } from "@/modules/agent/types"

export function requestOptions(
    model: LanguageModel,
    messages: readonly Message[],
    signal: AbortSignal,
) {
    return {
        model,
        messages: [...messages],
        abortSignal: signal,
        maxRetries: 0,
        include: { rawChunks: true },
        onError: () => {
            // The stream handles errors below. Suppress the SDK's default logging.
        },
    }
}

export type ModelRequest = ReturnType<typeof requestOptions>
