import type { TokenUsage } from "@/modules/agent/types"

function formatTokens(usage: TokenUsage | undefined) {
    const input = usage?.inputTokens
    const output = usage?.outputTokens
    if (input === undefined && output === undefined) return "Token usage unavailable"

    const counts = `Tokens  ${input ?? "?"} in · ${output ?? "?"} out`
    // The SDK can sum just the known side when a provider omits one count.
    if (input === undefined || output === undefined) return counts
    return `${counts} · ${input + output} total`
}

export function replySummary(usage: TokenUsage | undefined, elapsedMs: number) {
    const duration =
        elapsedMs < 1000 ? `${Math.round(elapsedMs)} ms` : `${(elapsedMs / 1000).toFixed(2)} s`
    return `${formatTokens(usage)}  |  ${duration}`
}
