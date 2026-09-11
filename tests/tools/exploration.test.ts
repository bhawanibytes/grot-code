import assert from "node:assert/strict"
import { test } from "node:test"
import { maxToolCalls } from "@/configs/workspace"
import type { WorkspaceUsage } from "@/modules/tools/budget"
import { writeEnvironmentProject } from "../helpers/environment-project"
import { checkFinalRequest, lastToolOutputs } from "../helpers/model-request"
import { answer, ask, requestTool, workspaceAgent } from "../helpers/tool-model"
import { tracedProject } from "../helpers/workspace"

const findEnv = {
    toolName: "findFiles",
    input: { query: "env" },
    expected: { matches: ["src/configs/env.ts"], truncated: false },
}
const miss = {
    toolName: "findFiles",
    input: { query: "environment" },
    expected: { matches: [], truncated: false },
}
const findParser = {
    toolName: "searchFiles",
    input: { query: "safeParse" },
    expected: { matches: [{ path: "src/configs/env.ts", line: 6 }] },
}
const followImports = [
    {
        toolName: "searchFiles",
        input: { query: "process.env" },
        expected: { matches: [{ path: "src/index.ts", line: 2 }] },
    },
    {
        toolName: "readFile",
        input: { path: "src/index.ts" },
        expected: { lines: [{ text: 'import { boot } from "./app"' }] },
    },
    {
        toolName: "readFile",
        input: { path: "src/app.ts" },
        expected: { lines: [{ text: 'import { loadKey } from "./configs/env"' }] },
    },
]

// Each route ends with the same source read. Count repeated file accesses separately.
const routes = [
    { name: "known path", discovery: [], fileEvents: 1 },
    { name: "filename search", discovery: [findEnv], fileEvents: 2 },
    { name: "content search", discovery: [findParser], fileEvents: 7 },
    { name: "content search after a filename miss", discovery: [miss, findParser], fileEvents: 7 },
    { name: "imports from the caller", discovery: followImports, fileEvents: 9 },
]

for (const { name, discovery, fileEvents } of routes) {
    test(`workspace budget for environment validation — ${name}`, async (t) => {
        const { root, workspace, events } = await tracedProject(t)
        const { path, schema, validation, question, reply } = await writeEnvironmentProject(root)
        const calls = [...discovery, { toolName: "readFile", input: { path } }]
        const reports: WorkspaceUsage[] = []
        const { agent, requests } = workspaceAgent(
            { ...workspace, onUsage: (usage) => reports.push(usage) },
            [...calls.map(requestTool), answer(reply)],
        )

        const prompt = discovery.length ? question : `${question} Check ${path}.`
        const result = await ask(agent, prompt)
        assert.deepEqual(result.chunks, [reply])
        assert.equal(requests.length, calls.length + 1)
        assert.deepEqual(reports, [
            { toolCalls: calls.length, modelRequests: requests.length, unsuccessful: 0 },
        ])
        for (const [index, step] of discovery.entries()) {
            const outputs = lastToolOutputs(requests[index + 1])
            if (step.toolName === "findFiles") assert.deepEqual(outputs, [step.expected])
            else assert.partialDeepStrictEqual(outputs, [step.expected])
        }
        const final = requests.at(-1)
        if (calls.length === maxToolCalls) checkFinalRequest(final)
        assert.partialDeepStrictEqual(lastToolOutputs(final), [
            {
                path,
                lines: [
                    { number: 3, text: schema },
                    { number: 6, text: validation },
                ],
            },
        ])

        const files = events.filter((event) => event.action !== "list")
        assert.equal(files.length, fileEvents)
        t.diagnostic(
            `Tool calls ${calls.length} · Requests ${requests.length} · File events ${files.length}`,
        )
    })
}
