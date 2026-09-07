import assert from "node:assert/strict"
import { test } from "node:test"
import { maxToolCalls } from "@/configs/workspace"
import { checkFinalRequest } from "../helpers/model-request"
import { answer, ask, requestTool, response, workspaceAgent } from "../helpers/tool-model"
import { tracedProject } from "../helpers/workspace"

function spendBudget() {
    const listing = { toolName: "listFiles", input: { directory: "src" } }
    return Array.from({ length: maxToolCalls }, (_, index) => requestTool(listing, index))
}

const call = "<tool_call>readFile<arg_key>path</arg_key><arg_value>a.ts</arg_value></tool_call>"

test("tool markup alone cannot complete a turn or enter the next prompt", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const { agent, requests } = workspaceAgent(workspace, [
        ...spendBudget(),
        answer(`  ${call}${call}\n`),
        answer("Recovered."),
    ])

    const failed = await ask(agent, "Locate validation.")
    checkFinalRequest(requests.at(-1))
    assert.equal(failed.outcome.status, "failed")
    assert.match(failed.outcome.reason ?? "", /limit reached/)
    assert.deepEqual(failed.chunks, [])
    assert.equal(failed.agent, agent)
    assert.ok(events.every((event) => event.action !== "read"))

    const retry = await ask(failed.agent, "Try again.")
    assert.deepEqual(retry.chunks, ["Recovered."])
    assert.doesNotMatch(JSON.stringify(requests.at(-1)?.prompt), /tool_call|Locate validation/)
})

test("a planning sentence followed by raw calls is still an incomplete answer", async (t) => {
    const { workspace } = await tracedProject(t)
    const { agent } = workspaceAgent(workspace, [
        ...spendBudget(),
        answer(`Let me read the project files directly.${call}${call}`),
    ])
    const result = await ask(agent, "Where are settings validated?")
    assert.equal(result.outcome.status, "failed")
    assert.deepEqual(result.chunks, [])
    assert.equal(result.agent, agent)
})

test("a quoted tool example in a normal answer remains visible", async (t) => {
    const { workspace } = await tracedProject(t)
    const explanation = ["Tool call example", "```xml", call, "```"].join("\n")
    const { agent } = workspaceAgent(workspace, [answer(explanation)])
    const reply = await ask(agent, "Explain the markup.")
    assert.deepEqual(reply.chunks, [explanation])
})

test("a provider rate limit on the final request keeps its safe diagnostic", async (t) => {
    const { workspace } = await tracedProject(t)
    const error = Object.assign(new Error("private detail"), { statusCode: 429 })
    const { agent, requests } = workspaceAgent(workspace, [
        ...spendBudget(),
        response([{ type: "error", error }], "error"),
    ])
    const result = await ask(agent, "Locate validation.")
    checkFinalRequest(requests.at(-1))
    assert.equal(result.outcome.status, "failed")
    const reason = result.outcome.reason ?? ""
    assert.match(reason, /429/)
    assert.doesNotMatch(reason, /Workspace limit|private detail/)
    assert.equal(result.agent, agent)
})
