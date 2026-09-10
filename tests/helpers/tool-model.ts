import assert from "node:assert/strict"
import { streamText } from "ai"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { createStreamModel } from "@/lib/ai/model"
import { workspaceOptions } from "@/lib/ai/workspace"
import { createAgent, sendPrompt } from "@/modules/agent/agent"
import type { Agent } from "@/modules/agent/types"
import type { ToolWorkspace } from "@/modules/tools/workspace"

type ModelResponse = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>
type StreamPart = ModelResponse["stream"] extends ReadableStream<infer Part> ? Part : never
type FinishReason = Extract<StreamPart, { type: "finish" }>["finishReason"]["unified"]

// Scripted models may send invalid inputs to exercise runtime validation.
type ToolRequest = { readonly toolName: string; readonly input: unknown }

export function workspaceAgent(workspace: ToolWorkspace, doStream: ModelResponse[]) {
    const model = new MockLanguageModelV4({ doStream })
    const agent = createAgent(createStreamModel(model, workspace))
    return { agent, requests: model.doStreamCalls }
}

export async function ask(agent: Agent, prompt: string, signal = new AbortController().signal) {
    const chunks: string[] = []
    const result = await sendPrompt(agent, prompt, signal, (chunk) => chunks.push(chunk))
    return { ...result, chunks }
}

export function response(parts: readonly StreamPart[], reason: FinishReason): ModelResponse {
    const finish: StreamPart = {
        type: "finish",
        finishReason: { unified: reason, raw: reason },
        usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
    }
    return { stream: convertArrayToReadableStream([...parts, finish]) }
}

export function toolCall(toolName: string, input: unknown, id: number): StreamPart {
    return {
        type: "tool-call",
        toolCallId: `call-${id}`,
        toolName,
        input: JSON.stringify(input),
    }
}

export function requestTool({ toolName, input }: ToolRequest, index: number) {
    return response([toolCall(toolName, input, index)], "tool-calls")
}

export function answer(text: string) {
    return response(
        [
            { type: "text-start", id: "reply" },
            { type: "text-delta", id: "reply", delta: text },
            { type: "text-end", id: "reply" },
        ],
        "stop",
    )
}

export async function runWorkspaceTurn(
    workspace: ToolWorkspace,
    calls: readonly ToolRequest[],
    reply = "Done",
) {
    const script = [...calls.map(requestTool), answer(reply)]
    const model = new MockLanguageModelV4({ doStream: script })
    const result = streamText({
        ...workspaceOptions(workspace),
        model,
        prompt: "Where does this project validate input?",
        maxRetries: 0,
        onError: () => {
            // The text stream surfaces failures to the test without logging raw SDK errors.
        },
    })

    const chunks: string[] = []
    for await (const text of result.textStream) chunks.push(text)

    const requests = model.doStreamCalls
    const last = requests.at(-1)
    assert.ok(last)
    const results = last.prompt
        .filter((message) => message.role === "tool")
        .flatMap((message) => message.content)
        .map((part) => {
            assert.equal(part.type, "tool-result")
            return part
        })
    return { requests, results, chunks }
}

type ToolResult = Awaited<ReturnType<typeof runWorkspaceTurn>>["results"][number]

export function jsonResult({ output }: ToolResult) {
    assert.equal(output.type, "json")
    return output.value
}
