import assert from "node:assert/strict"
import { test } from "node:test"
import { switchModel } from "@/modules/session/selection"
import { clearHistory, createSession, startConversation } from "@/modules/session/session"
import { send } from "../helpers/session"

test("reselecting preserves history and clearing leaves earlier snapshots intact", async () => {
    const requests = []
    let connections = 0

    async function* model(messages) {
        requests.push(messages)
        yield "ok"
    }

    const initial = createSession(() => {
        connections++
        return model
    })
    const selected = await startConversation(initial, { provider: "google", model: "first" })
    const first = await send(selected, "hello")
    const same = await switchModel(first.session, "google", "first")
    const second = await send(same.session, "follow-up")

    assert.equal(same.status, "unchanged")
    assert.equal(connections, 1)
    assert.equal(initial.conversation, undefined)
    assert.equal(same.session, first.session)
    assert.deepEqual(requests[1], [
        { role: "user", content: "hello" },
        { role: "assistant", content: "ok" },
        { role: "user", content: "follow-up" },
    ])

    const cleared = clearHistory(second.session)
    await send(cleared, "new topic")
    assert.equal(second.session.conversation.agent.history.length, 4)
    assert.deepEqual(requests[2], [{ role: "user", content: "new topic" }])
})

test("switching starts fresh and invalid selections preserve the session", async () => {
    const requests = []
    async function* model(messages) {
        requests.push(messages)
        yield "ok"
    }

    const initial = createSession(() => model)
    const selected = await switchModel(initial, "gateway", "publisher/first")
    assert.equal(selected.status, "selected")
    assert.equal(selected.historyCleared, false)
    const first = await send(selected.session, "hi")
    const invalid = await switchModel(first.session, "bad", "model")
    assert.equal(invalid.status, "failed")
    assert.equal(invalid.session, first.session)

    const next = await switchModel(first.session, "google", "custom")
    assert.equal(next.status, "selected")
    assert.equal(next.historyCleared, true)
    await send(next.session, "new")
    assert.deepEqual(requests[1], [{ role: "user", content: "new" }])
})

test("a failed connection keeps the active conversation and hides the provider error", async () => {
    async function* model() {
        yield "ok"
        yield { reportedModel: "served" }
    }
    const initial = createSession((selection) => {
        if (selection.provider === "openai") throw new Error("private provider error")
        return model
    })

    const selected = await switchModel(initial, "google", "first")
    const first = await send(selected.session, "hello")
    assert.deepEqual(first.chunks, ["ok"])

    const failure = await switchModel(first.session, "openai", "second")
    assert.equal(failure.status, "failed")
    assert.match(failure.reason, /Setup failed/)
    assert.doesNotMatch(failure.reason, /private/)
    assert.equal(failure.session, first.session)
    assert.equal(failure.session.conversation.agent.reportedModel, "served")

    const cleared = clearHistory(first.session)
    assert.equal(cleared.conversation.agent.reportedModel, undefined)
})

test("reselecting retries a failed save without reconnecting", async () => {
    let attempts = 0
    function rememberModel() {
        attempts++
        if (attempts === 1) throw new Error("cannot write")
    }

    async function* model() {
        yield "ok"
    }

    const initial = createSession(() => model, rememberModel)
    const selected = await switchModel(initial, "google", "first")
    assert.equal(selected.status, "selected")
    assert.equal(selected.saved, false)
    assert.equal(selected.session.conversation.agent.model, model)

    const retry = await switchModel(selected.session, "google", "first")
    assert.equal(retry.status, "unchanged")
    assert.equal(retry.session, selected.session)
    assert.equal(retry.saved, true)
    assert.equal(attempts, 2)
})
