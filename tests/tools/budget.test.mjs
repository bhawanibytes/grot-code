import assert from "node:assert/strict"
import { test } from "node:test"
import { maxModelRequests, maxToolCalls } from "@/configs/workspace"
import { answer, ask, requestTool, response, toolCall, workspaceAgent } from "../helpers/tool-model"
import { tracedProject } from "../helpers/workspace"

const read = { toolName: "readFile", input: { path: "src/index.ts" } }

function checkFinalRequest(request) {
    assert.equal(request.tools?.length ?? 0, 0)
    assert.equal(request.toolChoice?.type, "none")
}

test("four calls leave the fifth request for a final answer and the next turn starts fresh", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const steps = Array(maxToolCalls).fill(read).map(requestTool)
    const { agent, requests } = workspaceAgent(workspace, [
        ...steps,
        answer("See src/index.ts:1."),
        requestTool(read, 5),
        answer("Checked again."),
    ])
    const first = await ask(agent, "Find it")
    assert.equal(first.outcome.status, "completed")
    assert.equal(requests.length, maxModelRequests)
    assert.equal(events.length, maxToolCalls)
    checkFinalRequest(requests.at(-1))
    assert.deepEqual(first.outcome.usage, { inputTokens: 5, outputTokens: 5 })
    assert.deepEqual(first.agent.history, [
        { role: "user", content: "Find it" },
        { role: "assistant", content: "See src/index.ts:1." },
    ])
    const next = await ask(first.agent, "Check again")
    assert.deepEqual(next.chunks, ["Checked again."])
    assert.equal(events.length, maxToolCalls + 1)
    const fresh = requests[maxModelRequests]
    assert.equal(fresh.tools.length, 3)
    assert.doesNotMatch(JSON.stringify(fresh.prompt), /export const answer|tool-result/)
})

test("parallel calls share one budget, including denied, failed and invalid requests", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const batch = response(
        [
            toolCall("searchFiles", { query: "" }, 0),
            toolCall("readFile", { path: ".env" }, 1),
            toolCall("readFile", { path: "missing" }, 2),
            toolCall("readFile", read.input, 3),
            toolCall("listFiles", {}, 4),
            toolCall("readFile", read.input, 5),
        ],
        "tool-calls",
    )
    const { agent, requests } = workspaceAgent(workspace, [batch, answer("Limited evidence.")])
    const result = await ask(agent, "Inspect")
    assert.equal(result.outcome.status, "completed")
    assert.equal(requests.length, 2)
    checkFinalRequest(requests[1])
    assert.deepEqual(events, [{ action: "read", path: "src/index.ts" }])
    const outputs = requests[1].prompt.at(-1).content.map((part) => part.output.value)
    assert.deepEqual(outputs.slice(4), [{ error: "tool-limit" }, { error: "tool-limit" }])
})

test("a model that keeps requesting tools cannot replace completed history", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const calls = Array(maxModelRequests).fill(read).map(requestTool)
    const { agent, requests } = workspaceAgent(workspace, [
        answer("Previous reply"),
        ...calls,
        answer("Recovered"),
    ])
    const first = await ask(agent, "Hi")
    const failed = await ask(first.agent, "Keep going")
    assert.equal(failed.outcome.status, "failed")
    assert.match(failed.outcome.reason, /limit reached/)
    assert.equal(failed.agent, first.agent)
    assert.equal(events.length, maxToolCalls)
    assert.equal(requests.length, maxModelRequests + 1)
    const next = await ask(failed.agent, "Retry")
    assert.deepEqual(next.chunks, ["Recovered"])
    assert.doesNotMatch(JSON.stringify(requests.at(-1).prompt), /Keep going|tool-result/)
})
