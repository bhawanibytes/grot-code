import { type LanguageModel, streamText } from "ai"
import type { StreamModel } from "@/modules/agent/types"
import { reportedModel } from "./metadata"

export function createStreamModel(model: LanguageModel): StreamModel {
    return async function* streamResponse(messages, signal) {
        const result = streamText({
            model,
            messages: [...messages],
            abortSignal: signal,
            maxRetries: 0,
            include: { rawChunks: true },
            onError: () => {
                // The stream handles errors below. Suppress the SDK's default logging.
            },
        })

        let modelId: string | undefined
        for await (const part of result.stream) {
            switch (part.type) {
                case "text-delta":
                    yield part.text
                    break
                case "raw":
                    modelId ??= reportedModel(part.rawValue)
                    break
                case "error":
                    throw part.error
                case "abort":
                    throw new Error("Generation interrupted")
                case "finish": {
                    if (part.finishReason === "error") throw new Error("Generation failed")
                    const { inputTokens, outputTokens } = part.totalUsage
                    yield { usage: { inputTokens, outputTokens } }
                    break
                }
            }
        }

        if (modelId) yield { reportedModel: modelId }
    }
}
