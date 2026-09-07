import { type LanguageModel, streamText } from "ai"
import { workspaceFailure } from "@/errors/provider"
import type { Message, StreamModel } from "@/modules/agent/types"
import { createTurnBudget } from "@/modules/tools/budget"
import type { ToolWorkspace } from "@/modules/tools/workspace"
import { reportedModel } from "./metadata"
import { workspaceOptions } from "./workspace"

function requestOptions(model: LanguageModel, messages: readonly Message[], signal: AbortSignal) {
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

export function createStreamModel(model: LanguageModel, workspace?: ToolWorkspace): StreamModel {
    return async function* streamResponse(messages, signal) {
        const options = requestOptions(model, messages, signal)
        if (workspace) {
            yield* workspaceReply(options, workspace)
            return
        }

        const result = streamText(options)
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

// A provider may end a planning sentence with a tool call encoded as plain text.
function hasWorkspaceAnswer(text: string) {
    const reply = text.trim()
    if (!reply) return false
    if (!reply.endsWith("</tool_call>")) return true
    return !/<tool_call>\s*[\w.-]+\s*<arg_key>/.test(reply)
}

async function* workspaceReply(
    options: ReturnType<typeof requestOptions>,
    workspace: ToolWorkspace,
) {
    const budget = createTurnBudget()
    const pending = new AbortController()
    const signal = AbortSignal.any([options.abortSignal, pending.signal])
    const turn = workspaceOptions({ ...workspace, signal }, budget)
    try {
        const result = streamText({ ...options, ...turn, abortSignal: signal })
        let modelId: string | undefined
        for await (const part of result.stream) {
            if (part.type === "error") throw part.error
            if (part.type === "abort") throw new Error("Generation interrupted")
            if (part.type === "start-step") modelId = undefined
            if (part.type === "raw") modelId ??= reportedModel(part.rawValue)
        }

        // Intermediate steps can contain both prose and tool calls. Only publish the final answer.
        const { text, finishReason, toolCalls } = await result.finalStep
        if (finishReason !== "stop" || toolCalls.length || !hasWorkspaceAnswer(text)) {
            throw new Error("Incomplete workspace reply")
        }
        const { inputTokens, outputTokens } = await result.totalUsage
        signal.throwIfAborted()
        workspace.onUsage?.(budget.usage())
        yield text
        yield { usage: { inputTokens, outputTokens } }
        if (modelId) yield { reportedModel: modelId }
    } catch (error) {
        options.abortSignal.throwIfAborted()
        throw workspaceFailure(error, budget.isFinalRequest())
    } finally {
        // Stop outstanding parallel work if the provider fails or the consumer leaves.
        pending.abort()
    }
}
