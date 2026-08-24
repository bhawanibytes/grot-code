import { isStepCount, streamText } from "ai"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { workspaceOptions } from "@/lib/ai/workspace"

function response(parts, reason) {
    const finish = {
        type: "finish",
        finishReason: { unified: reason },
        usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
    }
    return { stream: convertArrayToReadableStream([...parts, finish]) }
}

function requestTool({ toolName, input }, index) {
    const call = {
        type: "tool-call",
        toolCallId: `call-${index}`,
        toolName,
        input: JSON.stringify(input),
    }
    return response([call], "tool-calls")
}

function answer(text) {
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
        stopWhen: isStepCount(script.length),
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
