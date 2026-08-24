import assert from "node:assert/strict"
import { test } from "node:test"
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test"
import { createStreamModel } from "@/lib/ai/model"
import { createAgent, sendPrompt } from "@/modules/agent/agent"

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
    const { agent: updated, outcome: result } = await sendPrompt(agent, "Hi", signal, (text) =>
        chunks.push(text),
    )
    assert.equal(result.status, "completed")
    assert.deepEqual(result.usage, { inputTokens: 1, outputTokens: 2 })
    assert.deepEqual(updated.history[1], { role: "assistant", content: "Hello!" })
    assert.deepEqual(chunks, ["Hello", "!"])
    assert.equal(model.doStreamCalls[0].tools?.length ?? 0, 0)
    await sendPrompt(updated, "Again", signal, () => {})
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
    const { outcome: result } = await sendPrompt(agent, "Hi", signal, () => {})
    assert.deepEqual(result, { status: "failed" })
    assert.equal(log.mock.callCount(), 0)
    await sendPrompt(agent, "Retry", signal, () => {})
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
    const turn = sendPrompt(agent, "Hi", controller.signal, () => {})
    const signal = await started.promise
    controller.abort()
    assert.equal(signal.aborted, true)
    assert.deepEqual((await turn).outcome, { status: "cancelled" })
})
