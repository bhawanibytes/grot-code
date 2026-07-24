import assert from "node:assert/strict"
import { getEventListeners } from "node:events"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createAgent } from "@/modules/agent/agent"
import { answer, exchange, fakeModel } from "../helpers/model"

test("cancellation releases the turn before a late chunk arrives", async () => {
    const { model, requests, send } = fakeModel()
    const { agent } = await send(createAgent(model), "Hi", answer()).result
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
    const cancelled = await pending.result
    assert.equal(cancelled.agent, agent)
    assert.deepEqual(cancelled.outcome, { status: "cancelled" })

    const next = send(agent, "Retry", answer())
    gate.resolve()
    assert.deepEqual((await next.result).outcome, { status: "completed" })
    await setImmediate()
    assert.deepEqual(pending.chunks, ["partial"])
    assert.deepEqual(requests[2].messages, [...exchange, { role: "user", content: "Retry" }])
})

test("a failed stream omits error details and preserves history", async () => {
    const { model, requests, send } = fakeModel()
    const { agent } = await send(createAgent(model), "Hi", answer()).result

    async function* broken() {
        yield "partial"
        throw new Error("private provider details")
    }

    const failed = send(agent, "Fail", broken())
    const failure = await failed.result
    assert.equal(failure.agent, agent)
    assert.deepEqual(failure.outcome, { status: "failed" })
    assert.deepEqual(failed.chunks, ["partial"])
    assert.equal(getEventListeners(failed.controller.signal, "abort").length, 0)
    assert.deepEqual((await send(agent, "Retry", answer()).result).outcome, {
        status: "completed",
    })
    assert.deepEqual(requests[2].messages, [...exchange, { role: "user", content: "Retry" }])
})

test("a circular error cause cannot trap the session in error handling", async () => {
    const { model, send } = fakeModel()
    const agent = createAgent(model)
    async function* broken() {
        yield "partial"
        const failure = new Error("private")
        failure.cause = failure
        throw failure
    }

    const failed = send(agent, "Fail", broken())
    const failure = await failed.result
    assert.equal(failure.agent, agent)
    assert.deepEqual(failure.outcome, { status: "failed" })
    assert.deepEqual((await send(agent, "Retry", answer()).result).outcome, { status: "completed" })
})
