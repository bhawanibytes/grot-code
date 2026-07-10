import assert from "node:assert/strict"
import { test } from "node:test"
import { createAgent } from "../src/agent"
import { selectModel } from "../src/agent/provider"
import { createSession } from "../src/cli/session"

for (const [provider, key, hostname] of [
    ["openai", "OPENAI_API_KEY", "api.openai.com"],
    ["anthropic", "ANTHROPIC_API_KEY", "api.anthropic.com"],
]) {
    test(`routes ${provider} requests through its installed SDK`, async () => {
        const requests = []
        const stream = selectModel(
            { provider, model: "test-model" },
            { [key]: "offline" },
            async (url, init) => {
                requests.push({ host: new URL(url).hostname, model: JSON.parse(init.body).model })
                return Response.json({ error: { message: "private" } }, { status: 401 })
            },
        )
        const agent = createAgent(stream)
        const result = await agent.turn("hi", new AbortController().signal, () => {})
        assert.deepEqual(requests, [{ host: hostname, model: "test-model" }])
        assert.match(result.reason, /401/)
    })
}

test("switching starts fresh and invalid selections preserve the session", async () => {
    const requests = []
    const session = createSession(
        async () =>
            async function* (messages) {
                requests.push(messages)
                yield "ok"
            },
    )
    assert.match(await session.handle("hi"), /\/model/)
    await session.handle("/model gateway publisher/first")
    const agent = await session.handle("hi")
    const signal = new AbortController().signal
    await agent.turn("hi", signal, () => {})
    await session.handle("/model bad model")
    assert.equal(await session.handle("again"), agent)
    await session.handle("/model google custom")
    const next = await session.handle("new")
    await next.turn("new", signal, () => {})
    assert.deepEqual(requests[1], [{ role: "user", content: "new" }])
})
