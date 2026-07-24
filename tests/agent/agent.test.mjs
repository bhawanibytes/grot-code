import assert from "node:assert/strict"
import { getEventListeners } from "node:events"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createAgent, sendPrompt } from "@/modules/agent/agent"
import { answer, exchange, fakeModel } from "../helpers/model"

test("streams immediately and keeps completed exchanges per session", async () => {
    const { model, requests, send } = fakeModel()
    const agent = createAgent(model)
    const gate = Promise.withResolvers()

    async function* paused() {
        yield "Hello"
        await gate.promise
        yield " there"
    }

    const first = send(agent, "Hi", paused())
    await setImmediate()
    assert.deepEqual(first.chunks, ["Hello"])
    gate.resolve()
    const completed = await first.result
    assert.deepEqual(completed.outcome, { status: "completed" })
    assert.deepEqual(first.chunks, ["Hello", " there"])
    assert.equal(getEventListeners(first.controller.signal, "abort").length, 0)

    assert.deepEqual(agent.history, [])
    assert.deepEqual(completed.agent.history, exchange)
    await send(completed.agent, "Again", answer()).result
    assert.deepEqual(requests[1].messages, [...exchange, { role: "user", content: "Again" }])
    await send(createAgent(model), "New", answer()).result
    assert.deepEqual(requests[2].messages, [{ role: "user", content: "New" }])
})

test("skips pre-cancelled and overlapping requests", async () => {
    const { model, requests, send } = fakeModel()
    const agent = createAgent(model)
    const unexpected = () => assert.fail("unexpected chunk")

    const skipped = await sendPrompt(agent, "Skip", AbortSignal.abort(), unexpected)
    assert.deepEqual(skipped.outcome, { status: "cancelled" })
    const first = send(agent, "Hi", answer())
    const signal = new AbortController().signal
    const overlap = await sendPrompt(agent, "Overlap", signal, unexpected)
    assert.deepEqual(overlap.outcome, { status: "failed" })
    const completed = await first.result
    assert.deepEqual(completed.outcome, { status: "completed" })
    assert.equal(requests.length, 1)
})
