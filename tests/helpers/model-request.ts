import assert from "node:assert/strict"
import type { MockLanguageModelV4 } from "ai/test"

type ModelRequest = MockLanguageModelV4["doStreamCalls"][number]

export function systemInstructions(request: ModelRequest | undefined) {
    assert.ok(request, "Expected a model request")
    const [message] = request.prompt
    assert.equal(message?.role, "system")
    return message.content
}

export function checkFinalRequest(request: ModelRequest | undefined) {
    assert.ok(request, "Expected a final model request")
    assert.equal(request.tools?.length ?? 0, 0)
    assert.equal(request.toolChoice?.type, "none")
}

export function lastToolOutputs(request: ModelRequest | undefined) {
    assert.ok(request, "Expected a model request with tool results")
    const message = request.prompt.at(-1)
    assert.equal(message?.role, "tool")
    return message.content.map((part) => {
        assert.equal(part.type, "tool-result")
        assert.ok("value" in part.output)
        return part.output.value
    })
}
