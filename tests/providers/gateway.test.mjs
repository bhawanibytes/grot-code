import assert from "node:assert/strict"
import { test } from "node:test"
import { createGateway } from "ai"
import { createStreamModel } from "@/lib/ai/model"
import { selectModel } from "@/lib/ai/provider"
import { createAgent, sendPrompt } from "@/modules/agent/agent"

const modelId = "test/model"

async function request(fetch) {
    const gateway = createGateway({ apiKey: "offline-only", fetch })
    const agent = createAgent(createStreamModel(gateway(modelId)))
    const { outcome: result } = await sendPrompt(
        agent,
        "Hi",
        new AbortController().signal,
        () => {},
    )
    assert.equal(result.status, "failed")
    assert.doesNotMatch(JSON.stringify(result), /private|offline-only/)
    return result.reason
}

for (const status of [400, 401, 402, 403, 404, 424, 429, 503]) {
    test(`gateway failure ${status} preserves a safe diagnostic`, async () => {
        const reason = await request(async () =>
            Response.json({ error: { message: "private" } }, { status }),
        )
        assert.match(reason, new RegExp(status === 503 ? "5xx" : String(status)))
    })
}

test("gateway wrappers preserve DNS failures", async () => {
    const reason = await request(async () => {
        const cause = Object.assign(new Error("private"), { code: "EAI_AGAIN" })
        throw new TypeError("fetch failed", { cause })
    })
    assert.match(reason, /DNS/)
})

test("gateway uses the requested model with only an API key", async () => {
    const ids = []
    const stream = selectModel(
        { provider: "gateway", model: "google/gemini-2.5-flash" },
        { AI_GATEWAY_API_KEY: "fake" },
        async (_, init) => {
            ids.push(new Headers(init.headers).get("ai-language-model-id"))
            return Response.json({ error: { message: "private" } }, { status: 403 })
        },
    )
    const agent = createAgent(stream)
    const { outcome } = await sendPrompt(agent, "Hi", new AbortController().signal, () => {})
    assert.deepEqual(ids, ["google/gemini-2.5-flash"])
    assert.match(outcome.reason, /403/)
})
