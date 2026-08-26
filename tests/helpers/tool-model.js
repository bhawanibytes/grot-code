import { streamText } from "ai"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { createStreamModel } from "@/lib/ai/model"
import { workspaceOptions } from "@/lib/ai/workspace"
import { createAgent, sendPrompt } from "@/modules/agent/agent"

export function workspaceAgent(workspace, doStream) {
    const model = new MockLanguageModelV4({ doStream })
    const agent = createAgent(createStreamModel(model, workspace))
    return { agent, requests: model.doStreamCalls }
}

export async function ask(agent, prompt, signal = new AbortController().signal) {
    const chunks = []
    const result = await sendPrompt(agent, prompt, signal, (chunk) => chunks.push(chunk))
    return { ...result, chunks }
}

export function response(parts, reason) {
    const finish = {
        type: "finish",
        finishReason: { unified: reason },
        usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
    }
    return { stream: convertArrayToReadableStream([...parts, finish]) }
}

export function toolCall(toolName, input, id) {
    return {
        type: "tool-call",
        toolCallId: `call-${id}`,
        toolName,
        input: JSON.stringify(input),
    }
}

export function requestTool({ toolName, input }, index) {
    return response([toolCall(toolName, input, index)], "tool-calls")
}

export function answer(text) {
    return response(
        [
            { type: "text-start", id: "reply" },
            { type: "text-delta", id: "reply", delta: text },
            { type: "text-end", id: "reply" },
        ],
        "stop",
    )
}

export async function runWorkspaceTurn(workspace, calls, reply = "Done") {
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

    const chunks = []
    for await (const text of result.textStream) chunks.push(text)

    const requests = model.doStreamCalls
    const results = requests
        .at(-1)
        .prompt.filter((message) => message.role === "tool")
        .flatMap((message) => message.content)
    return { requests, results, chunks }
}
