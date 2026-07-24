import assert from "node:assert/strict"
import { test } from "node:test"
import { selectModel } from "@/lib/ai/provider"
import { createAgent, sendPrompt } from "@/modules/agent/agent"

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
        const { outcome: result } = await sendPrompt(
            agent,
            "hi",
            new AbortController().signal,
            () => {},
        )
        assert.deepEqual(requests, [{ host: hostname, model: "test-model" }])
        assert.match(result.reason, /401/)
    })
}
