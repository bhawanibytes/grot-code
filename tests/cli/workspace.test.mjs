import assert from "node:assert/strict"
import { mkdir, symlink } from "node:fs/promises"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { text } from "node:stream/consumers"
import { test } from "node:test"
import { discloseWorkspace } from "@/cli/workspace"
import { readFile } from "@/modules/workspace/read-file"
import { createWorkspace } from "@/modules/workspace/root"
import { launch, temporaryConfig } from "../helpers/launch"
import { runWorkspaceTurn } from "../helpers/tool-model"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("the notice precedes tool use and only real access goes to stderr", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const alias = join(sibling, "launch")
    await symlink(root, alias, "dir")
    await writeProjectFiles(root, { "src/validate.ts": "schema.parse(input)" })
    const stderr = new PassThrough()
    const workspace = discloseWorkspace(await createWorkspace(alias), stderr)
    const notice = stderr.read().toString()
    assert.ok(notice.includes(JSON.stringify(workspace.root)))
    assert.ok(!notice.includes(alias))
    assert.match(notice, /Read-only access for this session/)
    assert.match(notice, /Relative paths, search matches and file excerpts.*provider/)
    assert.match(notice, /private information.*filename filters/)

    const reply = '[workspace] read "invented.txt"'
    const calls = [
        { toolName: "listFiles", input: {} },
        { toolName: "searchFiles", input: { query: "schema.parse", directory: "src" } },
        { toolName: "readFile", input: { path: "src/validate.ts" } },
        { toolName: "readFile", input: { path: ".env" } },
    ]
    const { chunks, requests } = await runWorkspaceTurn(workspace, calls, reply)
    assert.deepEqual(chunks, [reply])
    assert.ok(!JSON.stringify(requests).includes(workspace.root))
    assert.doesNotMatch(JSON.stringify(requests), /\[workspace\]/)
    stderr.end()
    assert.deepEqual((await text(stderr)).trimEnd().split("\n"), [
        '[workspace] list "."',
        '[workspace] list "src"',
        '[workspace] search "src/index.ts"',
        '[workspace] search "src/validate.ts"',
        '[workspace] read "src/validate.ts"',
    ])
})

test("root and file names cannot inject terminal commands or extra activity lines", async (t) => {
    const { root } = await temporaryProject(t)
    const directory = join(root, "dir\n\x1b[2J\u2028")
    const file = 'a"\t\x1b]0;title\x07\u009b\u202e.ts'
    await mkdir(directory)
    await writeProjectFiles(directory, { [file]: "private contents" })
    const stderr = new PassThrough()
    const workspace = discloseWorkspace(await createWorkspace(directory), stderr)
    await readFile(workspace, file)
    stderr.end()
    const trace = (await text(stderr)).trimEnd().split("\n")
    assert.equal(trace.length, 4)
    for (const line of trace) assert.doesNotMatch(line, /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u)
    assert.ok(trace[0].includes("dir\\n\\u001b[2J\\u{2028}"))
    assert.equal(trace[3], '[workspace] read "a\\"\\t\\u001b]0;title\\u0007\\u{9b}\\u{202e}.ts"')
})

test("ordinary chat has no workspace notice or activity", (t) => {
    const directory = temporaryConfig(t)
    const result = launch(directory, { commands: ["/help"] })
    assert.equal(result.status, 0)
    assert.equal(result.stderr, "")
    assert.doesNotMatch(result.stdout, /\[workspace\]/)
})
