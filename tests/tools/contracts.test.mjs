import assert from "node:assert/strict"
import { test } from "node:test"
import { createWorkspaceTools } from "@/modules/tools/workspace"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject } from "../helpers/workspace"

test("invalid arguments and unknown fields fail before workspace access", async () => {
    const tools = createWorkspaceTools({
        get root() {
            throw new Error("unexpected workspace access")
        },
    })
    const invalid = [
        ["listFiles", null],
        ["listFiles", { directory: "" }],
        ["listFiles", { recursive: true }],
        ["searchFiles", { query: "" }],
        ["searchFiles", { query: "x", directory: 1 }],
        ["searchFiles", { query: "x", regex: true }],
        ["readFile", {}],
        ["readFile", { path: "" }],
        ["readFile", { path: "file", startLine: 0 }],
        ["readFile", { path: "file", startLine: 3, endLine: 2 }],
        ["readFile", { path: "file", endLine: 1.5 }],
        ["readFile", { path: "file", startLine: "1" }],
        ["readFile", { path: "file", extra: true }],
    ]
    for (const [name, input] of invalid) {
        assert.deepEqual(await tools[name].execute(input), { error: "invalid-input" })
    }
})

test("workspace defaults and one-based line numbers apply to tool calls", async (t) => {
    const { root } = await temporaryProject(t)
    const tools = createWorkspaceTools(await createWorkspace(root))
    const listing = await tools.listFiles.execute({})
    assert.deepEqual(listing.entries, [{ name: "src", kind: "directory" }])
    const search = await tools.searchFiles.execute({ query: "answer" })
    assert.deepEqual(search.matches, [
        { path: "src/index.ts", line: 1, excerpt: "export const answer = 42" },
    ])
    const page = await tools.readFile.execute({ path: "src/index.ts" })
    assert.deepEqual(page.lines, [{ number: 1, text: "export const answer = 42" }])
})

test("unavailable paths produce the same result without revealing their names", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const tools = createWorkspaceTools(await createWorkspace(root))
    const unavailable = { error: "unavailable" }
    for (const path of ["missing", ".env", "../project-copy", sibling]) {
        assert.deepEqual(await tools.listFiles.execute({ directory: path }), unavailable)
        assert.deepEqual(
            await tools.searchFiles.execute({ directory: path, query: "x" }),
            unavailable,
        )
        assert.deepEqual(await tools.readFile.execute({ path }), unavailable)
    }
})
