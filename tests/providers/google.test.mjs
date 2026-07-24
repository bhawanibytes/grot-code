import assert from "node:assert/strict"
import { test } from "node:test"
import { selectModel } from "@/lib/ai/provider"
import { createAgent, sendPrompt } from "@/modules/agent/agent"

test("Google selection uses the installed SDK without a network request", async () => {
    const stream = await selectModel(
        { provider: "google", model: "test-model" },
        { GEMINI_API_KEY: "offline" },
    )
    assert.equal(typeof stream, "function")
})

test("a direct Google 404 identifies the API route and keeps credentials private", async () => {
    const requests = []
    const model = selectModel(
        { provider: "google", model: "test-model" },
        { GEMINI_API_KEY: "offline" },
        async (url, init) => {
            requests.push(new URL(url))
            assert.equal(new Headers(init.headers).get("x-goog-api-key"), "offline")
            return Response.json({ error: { message: "private" } }, { status: 404 })
        },
    )
    const agent = createAgent(model)
    const { outcome: result } = await sendPrompt(
        agent,
        "hello",
        new AbortController().signal,
        () => {},
    )
    assert.equal(requests.length, 1)
    assert.equal(requests[0].hostname, "generativelanguage.googleapis.com")
    assert.match(requests[0].pathname, /models\/test-model:streamGenerateContent$/)
    assert.match(result.reason, /Google returned 404/)
    assert.doesNotMatch(result.reason, /private|offline|install/i)
})
