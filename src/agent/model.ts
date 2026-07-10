import { type LanguageModel, streamText } from "ai"
import type { StreamModel } from "./types"

export function createStreamModel(model: LanguageModel): StreamModel {
    return async function* (messages, signal) {
        const result = streamText({
            model,
            messages: [...messages],
            abortSignal: signal,
            maxRetries: 0,
            // The CLI renders a safe failure message instead of raw SDK errors.
            onError: () => undefined,
        })

        for await (const part of result.fullStream) {
            switch (part.type) {
                case "text-delta":
                    yield part.text
                    break
                case "error":
                    throw part.error
                case "abort":
                    throw new Error("Generation interrupted")
                case "finish":
                    if (part.finishReason === "error") {
                        throw new Error("Generation failed")
                    }
                    break
            }
        }
    }
}
