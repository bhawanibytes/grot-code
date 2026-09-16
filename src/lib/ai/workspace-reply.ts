import { streamText, type ToolSet } from "ai"
import { emptyWorkspaceReply, workspaceFailure } from "@/errors/provider"
import type { TokenUsage } from "@/modules/agent/types"
import { createTurnBudget } from "@/modules/tools/budget"
import { answerRetryInstructions } from "@/modules/tools/instructions"
import type { ToolWorkspace } from "@/modules/tools/workspace"
import { reportedModel } from "./metadata"
import type { ModelRequest } from "./request"
import { answerMessages, workspaceOptions } from "./workspace"

// A provider may end a planning sentence with a tool call encoded as plain text.
function endsWithToolCall(text: string) {
    return text.trimEnd().endsWith("</tool_call>") && /<tool_call>\s*[\w.-]+\s*<arg_key>/.test(text)
}

async function collectAnswer<Tools extends ToolSet>(result: ReturnType<typeof streamText<Tools>>) {
    let modelId: string | undefined
    for await (const part of result.stream) {
        if (part.type === "error") throw part.error
        if (part.type === "abort") throw new Error("Generation interrupted")
        if (part.type === "start-step") modelId = undefined
        if (part.type === "raw") modelId ??= reportedModel(part.rawValue)
    }

    const { text, finishReason, toolCalls, request } = await result.finalStep
    if (finishReason !== "stop" || toolCalls.length) throw new Error("Incomplete workspace reply")

    const { inputTokens, outputTokens } = await result.totalUsage
    return { text, modelId, messages: request.messages, usage: { inputTokens, outputTokens } }
}

function combinedUsage(first: TokenUsage, second: TokenUsage): TokenUsage {
    function add(a: number | undefined, b: number | undefined) {
        if (a === undefined || b === undefined) return
        return a + b
    }
    return {
        inputTokens: add(first.inputTokens, second.inputTokens),
        outputTokens: add(first.outputTokens, second.outputTokens),
    }
}

async function getAnswer(
    options: ModelRequest,
    workspace: ToolWorkspace,
    budget: ReturnType<typeof createTurnBudget>,
) {
    const result = streamText({
        ...options,
        ...workspaceOptions(workspace, budget),
        include: { ...options.include, requestMessages: true },
    })
    const first = await collectAnswer(result)
    if (first.text.trim() && !endsWithToolCall(first.text)) return first

    options.abortSignal.throwIfAborted()
    if (!first.messages || !budget.reserveAnswerRetry()) return first

    // Replay only the sanitized input to the last step. Never replay its failed response.
    const retry = await collectAnswer(
        streamText({
            ...options,
            messages: answerMessages(first.messages),
            instructions: answerRetryInstructions,
            toolChoice: "none",
        }),
    )
    return { ...retry, usage: combinedUsage(first.usage, retry.usage) }
}

export async function* workspaceReply(options: ModelRequest, workspace: ToolWorkspace) {
    const budget = createTurnBudget()
    const pending = new AbortController()
    const signal = AbortSignal.any([options.abortSignal, pending.signal])
    try {
        const reply = await getAnswer(
            { ...options, abortSignal: signal },
            { ...workspace, signal },
            budget,
        )
        signal.throwIfAborted()
        if (!reply.text.trim()) throw emptyWorkspaceReply()
        if (endsWithToolCall(reply.text)) throw new Error("Unexecuted tool call")
        workspace.onUsage?.(budget.usage())
        yield reply.text
        yield { usage: reply.usage }
        if (reply.modelId) yield { reportedModel: reply.modelId }
    } catch (error) {
        options.abortSignal.throwIfAborted()
        throw workspaceFailure(error, budget.isFinalRequest())
    } finally {
        // Stop outstanding parallel work if the provider fails or the consumer leaves.
        pending.abort()
    }
}
