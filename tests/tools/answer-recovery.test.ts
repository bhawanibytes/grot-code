import assert from "node:assert/strict"
import { test } from "node:test"
import type { WorkspaceUsage } from "@/modules/tools/budget"
import { writeEnvironmentProject } from "../helpers/environment-project"
import { checkFinalRequest, systemInstructions } from "../helpers/model-request"
import { answer, ask, requestTool, response, toolCall, workspaceAgent } from "../helpers/tool-model"
import { tracedProject } from "../helpers/workspace"

function reasoningOnly() {
    return response(
        [
            { type: "reasoning-start", id: "thought" },
            { type: "reasoning-delta", id: "thought", delta: "private reasoning" },
            { type: "reasoning-end", id: "thought" },
        ],
        "stop",
    )
}

const read = { toolName: "readFile", input: { path: "src/index.ts" } }

test("a reasoning-only stop after four calls can use the fifth request for an answer", async (t) => {
    const { root, workspace, events } = await tracedProject(t)
    const { path, question, reply } = await writeEnvironmentProject(root)
    const reports: WorkspaceUsage[] = []
    const searches = response(
        [
            toolCall("searchFiles", { query: "process.env" }, 3),
            toolCall("searchFiles", { query: "loadKey" }, 4),
        ],
        "tool-calls",
    )
    const { agent, requests } = workspaceAgent(
        { ...workspace, onUsage: (usage) => reports.push(usage) },
        [
            requestTool({ toolName: "findFiles", input: { query: "env" } }, 1),
            requestTool({ toolName: "readFile", input: { path } }, 2),
            searches,
            reasoningOnly(),
            answer(reply),
            answer("Welcome."),
        ],
    )

    const result = await ask(agent, question)
    assert.deepEqual(result.chunks, [reply])
    assert.equal(result.outcome.status, "completed")
    assert.deepEqual(result.outcome.usage, { inputTokens: 5, outputTokens: 5 })
    assert.deepEqual(reports, [{ toolCalls: 4, modelRequests: 5, unsuccessful: 0 }])
    assert.equal(requests.length, 5)
    assert.match(systemInstructions(requests[2]), /numbered source lines/)
    assert.doesNotMatch(systemInstructions(requests[2]), /use findFiles first/)
    checkFinalRequest(requests[3])
    checkFinalRequest(requests[4])
    const retry = requests[4]
    assert.ok(retry)
    assert.match(systemInstructions(retry), /previous response/)
    assert.match(JSON.stringify(retry.prompt), /keySchema.safeParse/)
    assert.doesNotMatch(JSON.stringify(retry.prompt), /private reasoning/)
    assert.equal(events.filter((event) => event.action === "read").length, 1)

    await ask(result.agent, "Thanks")
    const next = requests[5]
    assert.ok(next?.tools?.length)
    assert.doesNotMatch(
        JSON.stringify(next.prompt),
        /keySchema.safeParse|private reasoning|tool-result|workspace results above/,
    )
})

test("a follow-up gets one closing instruction only after spending the tool budget", async (t) => {
    const { workspace } = await tracedProject(t)
    const { agent, requests } = workspaceAgent(workspace, [
        answer("Previous answer."),
        requestTool({ toolName: "findFiles", input: { query: "index" } }, 1),
        requestTool(read, 2),
        requestTool({ toolName: "searchFiles", input: { query: "answer" } }, 3),
        requestTool({ toolName: "listFiles", input: {} }, 4),
        answer("See src/index.ts:1."),
    ])
    const first = await ask(agent, "A previous question")
    const question = "Where is the answer declared?"
    const result = await ask(first.agent, question)

    assert.equal(requests.length, 6)
    for (const request of requests.slice(0, 5)) {
        assert.doesNotMatch(JSON.stringify(request.prompt), /workspace results above/)
    }
    const final = requests[5]
    assert.ok(final)
    checkFinalRequest(final)
    assert.match(JSON.stringify(final.prompt), /export const answer = 42/)
    assert.deepEqual(result.agent.history, [
        ...first.agent.history,
        { role: "user", content: question },
        { role: "assistant", content: "See src/index.ts:1." },
    ])
})

test("recovery stops after one empty retry even when more requests remain", async (t) => {
    const { workspace } = await tracedProject(t)
    const { agent, requests } = workspaceAgent(workspace, [
        requestTool(read, 1),
        answer("  "),
        reasoningOnly(),
        answer("Recovered."),
    ])
    const result = await ask(agent, "Read the file")
    assert.equal(requests.length, 3)
    checkFinalRequest(requests[2])
    assert.equal(result.outcome.status, "failed")
    assert.match(result.outcome.reason ?? "", /no answer text/)
    assert.doesNotMatch(result.outcome.reason ?? "", /limit reached|private reasoning/)
    assert.equal(result.agent, agent)
    assert.deepEqual(result.chunks, [])
    assert.deepEqual((await ask(agent, "Try again")).chunks, ["Recovered."])
})

test("an empty fifth response cannot trigger a sixth request", async (t) => {
    const { workspace } = await tracedProject(t)
    const { agent, requests } = workspaceAgent(workspace, [
        ...Array.from({ length: 4 }, (_, index) => requestTool(read, index)),
        reasoningOnly(),
    ])
    const result = await ask(agent, "Read")
    assert.equal(requests.length, 5)
    assert.equal(result.outcome.status, "failed")
    assert.match(result.outcome.reason ?? "", /no answer text/)
    assert.equal(result.agent, agent)
})

test("a retry never executes markup and preserves provider errors", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const markup =
        "<tool_call>listFiles<arg_key>directory</arg_key><arg_value>.</arg_value></tool_call>"
    const error = Object.assign(new Error("private detail"), { statusCode: 429 })
    const { agent, requests } = workspaceAgent(workspace, [
        requestTool(read, 1),
        answer(markup),
        response([{ type: "error", error }], "error"),
    ])
    const result = await ask(agent, "Read")
    assert.equal(requests.length, 3)
    checkFinalRequest(requests[2])
    assert.doesNotMatch(JSON.stringify(requests[2]?.prompt), /tool_call/)
    assert.deepEqual(events, [{ action: "read", path: read.input.path }])
    assert.equal(result.outcome.status, "failed")
    assert.match(result.outcome.reason ?? "", /429/)
    assert.doesNotMatch(result.outcome.reason ?? "", /private detail|limit reached/)
    assert.deepEqual(result.chunks, [])
    assert.equal(result.agent, agent)
})

test("a provider failure after a source read never triggers an answer retry", async (t) => {
    const { workspace } = await tracedProject(t)
    const error = Object.assign(new Error("private detail"), { statusCode: 429 })
    const { agent, requests } = workspaceAgent(workspace, [
        requestTool(read, 1),
        response([{ type: "error", error }], "error"),
        answer("Unexpected retry."),
    ])
    const result = await ask(agent, "Read")
    assert.equal(requests.length, 2)
    assert.equal(result.outcome.status, "failed")
    assert.match(result.outcome.reason ?? "", /429/)
    assert.equal(result.agent, agent)
})

test("a blocked read alone cannot authorize another model request after an empty stop", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const { agent, requests } = workspaceAgent(workspace, [
        requestTool({ toolName: "readFile", input: { path: ".env" } }, 1),
        reasoningOnly(),
        answer("Unexpected retry."),
    ])
    const result = await ask(agent, "Read")
    assert.equal(requests.length, 2)
    assert.deepEqual(events, [])
    assert.equal(result.outcome.status, "failed")
    assert.match(result.outcome.reason ?? "", /no answer text/)
    assert.equal(result.agent, agent)
})
