import assert from "node:assert/strict"
import { test } from "node:test"
import { lastToolOutputs, systemInstructions } from "../helpers/model-request"
import { answer, ask, requestTool, response, toolCall, workspaceAgent } from "../helpers/tool-model"
import { tracedProject, writeProjectFiles } from "../helpers/workspace"

const question =
    "Where does this project validate environment variables? Show me the relevant files and line numbers."

test("three parallel discovery calls leave guidance to verify the source with the last call", async (t) => {
    const { root, workspace } = await tracedProject(t)
    const path = "src/configs/env.ts"
    await writeProjectFiles(root, {
        "README.md": "Environment variables are validated in src/configs/env.ts",
        [path]: "const key = process.env.EXAMPLE\nvalidate(key)",
    })
    const discovery = response(
        [
            toolCall("listFiles", {}, 1),
            toolCall("searchFiles", { query: "env" }, 2),
            toolCall("searchFiles", { query: "process.env" }, 3),
        ],
        "tool-calls",
    )
    const { agent, requests } = workspaceAgent(workspace, [
        discovery,
        requestTool({ toolName: "readFile", input: { path } }, 4),
        answer("See src/configs/env.ts:2."),
    ])

    const result = await ask(agent, question)
    assert.equal(result.outcome.status, "completed")
    const first = systemInstructions(requests[0])
    const lastCall = systemInstructions(requests[1])
    const final = systemInstructions(requests[2])
    assert.match(first, /one specific searchFiles query/)
    assert.match(first, /Avoid overlapping searches/)
    assert.match(first, /follow the relevant function to its definition/)
    assert.match(first, /limit as reached when the remaining count is zero/)
    assert.match(lastCall, /1 tool call left/)
    assert.match(lastCall, /use readFile/)
    assert.match(lastCall, /prefer source code over documentation/)
    assert.doesNotMatch(lastCall, /4 tool calls left/)
    assert.match(final, /Tools are disabled/)
    assert.doesNotMatch(final, /use readFile/)
    const [read] = lastToolOutputs(requests[2])
    assert.deepEqual(read, {
        path,
        startLine: 1,
        endLine: 2,
        lines: [
            { number: 1, text: "const key = process.env.EXAMPLE" },
            { number: 2, text: "validate(key)" },
        ],
        truncated: false,
    })
})

test("failed, blocked and malformed calls also reduce the advertised count", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const batch = response(
        [
            toolCall("readFile", { path: "missing" }, 1),
            toolCall("readFile", { path: ".env" }, 2),
            toolCall("searchFiles", { query: "" }, 3),
        ],
        "tool-calls",
    )
    const { agent, requests } = workspaceAgent(workspace, [batch, answer("Insufficient evidence.")])
    await ask(agent, question)
    assert.deepEqual(events, [])
    assert.match(systemInstructions(requests[1]), /1 tool call left/)
})
