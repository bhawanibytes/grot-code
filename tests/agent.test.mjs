import assert from "node:assert/strict"
import { getEventListeners } from "node:events"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createAgent } from "../src/agent"

import { answer, exchange, fakeModel } from "./helpers/model"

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
    assert.deepEqual(await first.result, { status: "completed" })
    assert.deepEqual(first.chunks, ["Hello", " there"])
    assert.equal(getEventListeners(first.controller.signal, "abort").length, 0)

    await send(agent, "Again", answer()).result
    assert.deepEqual(requests[1].messages, [...exchange, { role: "user", content: "Again" }])
    await send(createAgent(model), "New", answer()).result
    assert.deepEqual(requests[2].messages, [{ role: "user", content: "New" }])
})

test("skips pre-cancelled and overlapping requests", async () => {
    const { model, requests, send } = fakeModel()
    const agent = createAgent(model)
    const unexpected = () => assert.fail("unexpected chunk")

    assert.deepEqual(await agent.turn("Skip", AbortSignal.abort(), unexpected), {
        status: "cancelled",
    })
    const first = send(agent, "Hi", answer())
    const signal = new AbortController().signal
    assert.deepEqual(await agent.turn("Overlap", signal, unexpected), {
        status: "failed",
    })
    assert.deepEqual(await first.result, { status: "completed" })
    assert.equal(requests.length, 1)
})
