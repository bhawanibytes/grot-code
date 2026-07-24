import assert from "node:assert/strict"
import { test } from "node:test"
import { replySummary } from "@/cli/render/reply-summary"

test("zero is a real token count and elapsed time uses milliseconds or seconds", () => {
    const counts = { inputTokens: 0, outputTokens: 5 }
    assert.equal(replySummary(counts, 85.2), "Tokens  0 in · 5 out · 5 total  |  85 ms")
    assert.equal(replySummary(counts, 1250), "Tokens  0 in · 5 out · 5 total  |  1.25 s")
})

test("incomplete counts never produce a misleading total", () => {
    assert.equal(replySummary({ inputTokens: 4 }, 10), "Tokens  4 in · ? out  |  10 ms")
    assert.equal(replySummary({ outputTokens: 2 }, 10), "Tokens  ? in · 2 out  |  10 ms")
    assert.equal(replySummary(undefined, 1000), "Token usage unavailable  |  1.00 s")
})
