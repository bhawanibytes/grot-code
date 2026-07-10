import assert from "node:assert/strict"
import { test } from "node:test"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { createAgent } from "../src/agent"
import { createStreamModel } from "../src/agent/model"

function reply(finalPart) {
    const stream = convertArrayToReadableStream([
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Hello" },
        { type: "text-delta", id: "1", delta: "!" },
        { type: "text-end", id: "1" },
        finalPart,
    ])
    return { stream }
}

const finish = {
    type: "finish",
    finishReason: { unified: "stop" },
    usage: { inputTokens: { total: 1 }, outputTokens: { total: 2 } },
}

test("SDK forwards text chunks and completed turns", async () => {
    const model = new MockLanguageModelV4({
        doStream: [reply(finish), reply(finish)],
    })
    const agent = createAgent(createStreamModel(model))
    const chunks = []
    const signal = new AbortController().signal
    const result = await agent.turn("Hi", signal, (text) => chunks.push(text))
    assert.equal(result.status, "completed")
    assert.deepEqual(chunks, ["Hello", "!"])
    await agent.turn("Again", signal, () => {})
    const roles = model.doStreamCalls[1].prompt.map((message) => message.role)
    assert.deepEqual(roles, ["user", "assistant", "user"])
})

test("SDK failures stay private and discard partial exchanges", async (t) => {
    const log = t.mock.method(console, "error", () => {})
    const failure = { type: "error", error: new Error("private detail") }
    const model = new MockLanguageModelV4({
        doStream: [reply(failure), reply(finish)],
    })
    const agent = createAgent(createStreamModel(model))
    const signal = new AbortController().signal
    const result = await agent.turn("Hi", signal, () => {})
    assert.deepEqual(result, { status: "failed" })
    assert.equal(log.mock.callCount(), 0)
    await agent.turn("Retry", signal, () => {})
    assert.equal(model.doStreamCalls[1].prompt.length, 1)
})

test("cancellation reaches the SDK provider", async () => {
    const started = Promise.withResolvers()
    const model = new MockLanguageModelV4({
        doStream: async ({ abortSignal }) => {
            started.resolve(abortSignal)
            return reply(finish)
        },
    })
    const agent = createAgent(createStreamModel(model))
    const controller = new AbortController()
    const turn = agent.turn("Hi", controller.signal, () => {})
    const signal = await started.promise
    controller.abort()
    assert.equal(signal.aborted, true)
    assert.deepEqual(await turn, { status: "cancelled" })
})
