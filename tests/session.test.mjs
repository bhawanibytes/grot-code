import assert from "node:assert/strict"
import { test } from "node:test"
import { handleCommand } from "../src/cli/handle-command"
import { createSession, startConversation } from "../src/cli/session"
import { send } from "./helpers/session"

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
    const same = await handleCommand(first.session, "/model google first")
    const second = await send(same.session, "follow-up")

    assert.equal(connections, 1)
    assert.equal(initial.conversation, undefined)
    assert.equal(same.session, first.session)
    assert.deepEqual(requests[1], [
        { role: "user", content: "hello" },
        { role: "assistant", content: "ok" },
        { role: "user", content: "follow-up" },
    ])

    const cleared = await handleCommand(second.session, "/clear")
    await send(cleared.session, "new topic")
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
    assert.match((await handleCommand(initial, "hi")).message, /\/model/)
    const selected = await handleCommand(initial, "/model gateway publisher/first")
    const first = await send(selected.session, "hi")
    const invalid = await handleCommand(first.session, "/model bad model")
    assert.equal(invalid.session, first.session)

    const next = await handleCommand(first.session, "/model google custom")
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

    const selected = await handleCommand(initial, "/model google first")
    const first = await send(selected.session, "hello")
    assert.deepEqual(first.chunks, ["ok"])

    const failure = await handleCommand(first.session, "/model openai second")
    assert.match(failure.message, /Setup failed/)
    assert.doesNotMatch(failure.message, /private/)
    assert.equal(failure.session, first.session)
    assert.equal(failure.session.conversation.agent.reportedModel, "served")

    const cleared = await handleCommand(first.session, "/clear")
    assert.equal(cleared.session.conversation.agent.reportedModel, undefined)
})
