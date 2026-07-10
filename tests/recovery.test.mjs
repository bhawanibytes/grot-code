import assert from "node:assert/strict"
import { getEventListeners } from "node:events"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createAgent } from "../src/agent"

import { answer, exchange, fakeModel } from "./helpers/model"

test("cancellation releases the turn before a late chunk arrives", async () => {
    const { model, requests, send } = fakeModel()
    const agent = createAgent(model)
    await send(agent, "Hi", answer()).result
    const gate = Promise.withResolvers()

    async function* stalled() {
        yield "partial"
        await gate.promise
        yield "late"
    }

    const pending = send(agent, "Cancel", stalled())
    await setImmediate()
    assert.equal(requests[1].signal, pending.controller.signal)
    pending.controller.abort()
    assert.deepEqual(await pending.result, { status: "cancelled" })

    const next = send(agent, "Retry", answer())
    gate.resolve()
    assert.deepEqual(await next.result, { status: "completed" })
    await setImmediate()
    assert.deepEqual(pending.chunks, ["partial"])
    assert.deepEqual(requests[2].messages, [...exchange, { role: "user", content: "Retry" }])
})

test("a failed stream omits error details and preserves history", async () => {
    const { model, requests, send } = fakeModel()
    const agent = createAgent(model)
    await send(agent, "Hi", answer()).result

    async function* broken() {
        yield "partial"
        throw new Error("private provider details")
    }

    const failed = send(agent, "Fail", broken())
    assert.deepEqual(await failed.result, { status: "failed" })
    assert.deepEqual(failed.chunks, ["partial"])
    assert.equal(getEventListeners(failed.controller.signal, "abort").length, 0)
    assert.deepEqual(await send(agent, "Retry", answer()).result, {
        status: "completed",
    })
    assert.deepEqual(requests[2].messages, [...exchange, { role: "user", content: "Retry" }])
})
