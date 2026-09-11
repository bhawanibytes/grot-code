import assert from "node:assert/strict"
import { test } from "node:test"
import { checkFinalRequest, lastToolOutputs, systemInstructions } from "../helpers/model-request"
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
            toolCall("findFiles", { query: "env" }, 2),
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
    assert.match(first, /filename or path fragment, use findFiles/)
    assert.match(first, /returns paths only/)
    assert.match(first, /one specific searchFiles query/)
    assert.match(first, /Wait for the result/)
    assert.match(first, /Read the best matching source file next/)
    assert.match(first, /Avoid overlapping searches/)
    assert.match(first, /follow the relevant function to its definition/)
    assert.match(first, /limit as reached when the remaining count is zero/)
    assert.match(lastCall, /1 tool call left/)
    assert.match(lastCall, /use readFile/)
    assert.match(lastCall, /prefer source code over documentation/)
    assert.match(lastCall, /path:line/)
    assert.doesNotMatch(lastCall, /4 tool calls left/)
    assert.match(final, /Tools are disabled/)
    assert.match(final, /Never print tool calls/)
    assert.match(final, /Paths alone cannot verify/)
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

test("with no known path the last call can still return a numbered source match", async (t) => {
    const { root, workspace } = await tracedProject(t)
    const path = "src/settings.ts"
    const excerpt = "const settings = schema.safeParse(source)"
    await writeProjectFiles(root, { [path]: `// Load settings\n${excerpt}` })
    const calls = [
        { toolName: "findFiles", input: { query: "env" } },
        { toolName: "searchFiles", input: { query: "process.env" } },
        { toolName: "findFiles", input: { query: "config" } },
        { toolName: "searchFiles", input: { query: "safeParse" } },
    ]
    const reply = "src/settings.ts:2 parses source. I could not verify where source comes from."
    const { agent, requests } = workspaceAgent(workspace, [
        ...calls.map(requestTool),
        answer(reply),
    ])
    const result = await ask(agent, question)

    for (const request of requests.slice(1, 4)) {
        assert.deepEqual(lastToolOutputs(request), [{ matches: [], truncated: false }])
    }
    assert.match(systemInstructions(requests[1]), /If no path matches, try searchFiles/)
    const instructions = systemInstructions(requests[3])
    assert.match(instructions, /1 tool call left/)
    assert.match(instructions, /no likely path.*searchFiles/)
    checkFinalRequest(requests[4])
    assert.deepEqual(lastToolOutputs(requests[4]), [
        { matches: [{ path, line: 2, excerpt }], truncated: false },
    ])
    assert.deepEqual(result.chunks, [reply])
})

test("the search schema explains literal matching and a pipe stays part of the query", async (t) => {
    const { root, workspace } = await tracedProject(t)
    await writeProjectFiles(root, { "terms.txt": "alpha\nbeta\nalpha|beta" })
    const search = { toolName: "searchFiles", input: { query: "alpha|beta" } }
    const { agent, requests } = workspaceAgent(workspace, [
        requestTool(search, 1),
        answer("See terms.txt:3."),
    ])
    await ask(agent, "Find the literal text alpha|beta.")
    const tool = requests[0]?.tools?.find((item) => item.name === "searchFiles")
    assert.equal(tool?.type, "function")
    assert.match(JSON.stringify(tool.inputSchema.properties?.query), /matched as plain text/)
    assert.deepEqual(lastToolOutputs(requests[1]), [
        {
            matches: [{ path: "terms.txt", line: 3, excerpt: "alpha|beta" }],
            truncated: false,
        },
    ])
})
