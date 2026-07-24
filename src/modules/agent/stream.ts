import type { StreamChunk, TokenUsage } from "./types"

async function collectReply(
    stream: AsyncIterable<StreamChunk>,
    signal: AbortSignal,
    onText: (text: string) => void,
) {
    let text = ""
    let reportedModel: string | undefined
    let usage: TokenUsage | undefined

    for await (const chunk of stream) {
        signal.throwIfAborted()
        if (typeof chunk === "string") {
            onText(chunk)
            text += chunk
        } else if ("usage" in chunk) {
            usage = chunk.usage
        } else {
            reportedModel = chunk.reportedModel
        }
    }

    return { text, reportedModel, usage }
}

export async function streamReply(
    stream: AsyncIterable<StreamChunk>,
    signal: AbortSignal,
    onText: (text: string) => void,
) {
    signal.throwIfAborted()
    // Ctrl+C must release the prompt even if the provider stops sending chunks.
    const cancelled = Promise.withResolvers<never>()
    const onAbort = () => cancelled.reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })

    try {
        return await Promise.race([collectReply(stream, signal, onText), cancelled.promise])
    } finally {
        signal.removeEventListener("abort", onAbort)
    }
}
