import assert from "node:assert/strict"
import { test } from "node:test"
import { maxModelRequests, maxToolCalls } from "@/configs/workspace"
import type { WorkspaceUsage } from "@/modules/tools/budget"
import { checkFinalRequest, lastToolOutputs, systemInstructions } from "../helpers/model-request"
import { answer, ask, requestTool, response, toolCall, workspaceAgent } from "../helpers/tool-model"
import { tracedProject } from "../helpers/workspace"

const read = { toolName: "readFile", input: { path: "src/index.ts" } }

test("four calls leave the fifth request for a final answer and the next turn starts fresh", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const reports: WorkspaceUsage[] = []
    const steps = Array.from({ length: maxToolCalls }, (_, index) =>
        requestTool(
            { toolName: "readFile", input: { ...read.input, startLine: index + 1 } },
            index,
        ),
    )
    const { agent, requests } = workspaceAgent(
        { ...workspace, onUsage: (usage) => reports.push(usage) },
        [...steps, answer("See src/index.ts:1."), requestTool(read, 5), answer("Checked again.")],
    )
    const first = await ask(agent, "Find it")
    assert.equal(first.outcome.status, "completed")
    assert.equal(requests.length, maxModelRequests)
    assert.equal(events.length, maxToolCalls)
    for (const [index, request] of requests.entries()) {
        const remaining = maxToolCalls - index
        assert.ok(systemInstructions(request).includes(`You have ${remaining} tool call`))
    }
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
    assert.ok(fresh)
    assert.ok(fresh.tools?.some((tool) => tool.name === "findFiles"))
    assert.deepEqual(fresh.tools, requests[0]?.tools)
    assert.equal(systemInstructions(fresh), systemInstructions(requests[0]))
    assert.doesNotMatch(JSON.stringify(fresh.prompt), /export const answer|tool-result/)
    assert.deepEqual(reports, [
        { toolCalls: 4, unsuccessful: 0, modelRequests: 5 },
        { toolCalls: 1, unsuccessful: 0, modelRequests: 2 },
    ])
})

test("parallel calls share one budget, including denied, failed and invalid requests", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const batch = response(
        [
            toolCall("searchFiles", { query: "" }, 0),
            toolCall("readFile", { path: ".env" }, 1),
            toolCall("readFile", { path: "missing" }, 2),
            toolCall("readFile", read.input, 3),
            toolCall("findFiles", { query: "index" }, 4),
            toolCall("readFile", read.input, 5),
        ],
        "tool-calls",
    )
    const reports: WorkspaceUsage[] = []
    const { agent, requests } = workspaceAgent(
        { ...workspace, onUsage: (usage) => reports.push(usage) },
        [batch, answer("Limited evidence.")],
    )
    const result = await ask(agent, "Inspect")
    assert.equal(result.outcome.status, "completed")
    assert.equal(requests.length, 2)
    checkFinalRequest(requests[1])
    assert.match(systemInstructions(requests[1]), /0 tool calls left/)
    assert.deepEqual(events, [{ action: "read", path: "src/index.ts" }])
    assert.deepEqual(reports, [{ toolCalls: 4, unsuccessful: 3, modelRequests: 2 }])
    const outputs = lastToolOutputs(requests[1])
    assert.deepEqual(outputs.slice(4), [{ error: "tool-limit" }, { error: "tool-limit" }])
})

test("identical calls share no file data and spend slots without repeating access", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const reports: WorkspaceUsage[] = []
    const batch = response(
        [
            toolCall("readFile", read.input, 1),
            toolCall("readFile", { startLine: 1, ...read.input }, 2),
        ],
        "tool-calls",
    )
    const { agent, requests } = workspaceAgent(
        { ...workspace, onUsage: (usage) => reports.push(usage) },
        [batch, requestTool(read, 3), answer("Done."), requestTool(read, 4), answer("Again.")],
    )

    const first = await ask(agent, "Read")
    const duplicate = { error: "duplicate-call" }
    assert.deepEqual(lastToolOutputs(requests[1])[1], duplicate)
    assert.deepEqual(lastToolOutputs(requests[2]), [duplicate])
    assert.deepEqual(reports, [{ toolCalls: 3, unsuccessful: 2, modelRequests: 3 }])
    assert.deepEqual(events, [{ action: "read", path: read.input.path }])
    await ask(first.agent, "Check again")
    assert.equal(events.length, 2)
})

test("a model that keeps requesting tools cannot replace completed history", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const calls = Array.from({ length: maxModelRequests }, (_, index) => requestTool(read, index))
    const { agent, requests } = workspaceAgent(workspace, [
        answer("Previous reply"),
        ...calls,
        answer("Recovered"),
    ])
    const first = await ask(agent, "Hi")
    const failed = await ask(first.agent, "Keep going")
    assert.equal(failed.outcome.status, "failed")
    assert.ok(failed.outcome.reason)
    assert.match(failed.outcome.reason, /limit reached/)
    assert.equal(failed.agent, first.agent)
    assert.deepEqual(events, [{ action: "read", path: read.input.path }])
    assert.equal(requests.length, maxModelRequests + 1)
    const next = await ask(failed.agent, "Retry")
    assert.deepEqual(next.chunks, ["Recovered"])
    const retry = requests.at(-1)
    assert.ok(retry)
    assert.doesNotMatch(JSON.stringify(retry.prompt), /Keep going|tool-result/)
})
