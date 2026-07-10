async function collect(
    stream: AsyncIterable<string>,
    signal: AbortSignal,
    onChunk: (text: string) => void,
): Promise<string> {
    let reply = ""
    for await (const chunk of stream) {
        signal.throwIfAborted()
        onChunk(chunk)
        reply += chunk
    }
    return reply
}

export async function streamReply(
    stream: AsyncIterable<string>,
    signal: AbortSignal,
    onChunk: (text: string) => void,
): Promise<string> {
    signal.throwIfAborted()
    // Release the caller even if the model is still waiting for a chunk.
    const cancelled = Promise.withResolvers<never>()
    const onAbort = () => cancelled.reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })

    try {
        const reply = collect(stream, signal, onChunk)
        return await Promise.race([reply, cancelled.promise])
    } finally {
        signal.removeEventListener("abort", onAbort)
    }
}
