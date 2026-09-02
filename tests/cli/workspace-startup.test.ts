import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { text } from "node:stream/consumers"
import { test } from "node:test"
import { openWorkspace } from "@/cli/workspace"
import { launchGoogle } from "../helpers/google-session"
import { temporaryConfig } from "../helpers/launch"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("the compiled CLI binds workspace access to one launch and keeps traces on stderr", async (t) => {
    const directory = temporaryConfig(t)
    const { root, sibling } = await temporaryProject(t)
    const source = "// validate\nvalidateInput(value)"
    await writeProjectFiles(root, {
        "src/validate.ts": source,
        ".env.local": "validateInput protected-marker",
        ".gitignore": "ignored/\n",
        "ignored/decoy.ts": "validateInput protected-marker",
    })
    await writeProjectFiles(sibling, { "outside.ts": "validateInput protected-marker" })
    const before = await readdir(root, { recursive: true })
    const prompt = "Where is input validated?"
    const first = launchGoogle(directory, {
        cwd: root,
        workspace: true,
        commands: ["/model google demo", prompt],
        replies: [
            { name: "searchFiles", args: { query: "validateInput" } },
            "See src/validate.ts:2.",
        ],
    })
    const [initial] = first.requests
    assert.ok(initial)
    assert.ok(initial.names.includes("searchFiles"))
    const beforeRequest = Buffer.from(first.stderr).subarray(0, initial.stderrBytes).toString()
    assert.match(beforeRequest, /Read-only access[\s\S]*provider[\s\S]*private information/)
    for (const { body } of first.requests) assert.doesNotMatch(body, /protected-marker/)
    assert.deepEqual(first.requests[1]?.results, [
        {
            name: "searchFiles",
            content: {
                matches: [{ path: "src/validate.ts", line: 2, excerpt: "validateInput(value)" }],
                truncated: false,
            },
        },
    ])
    assert.match(first.stdout, /See src\/validate\.ts:2\./)
    assert.doesNotMatch(first.stdout, /\[workspace\]|protected-marker|Tool calls|Model requests/)
    assert.ok(first.stderr.includes(JSON.stringify(root)))
    assert.match(first.stderr, /Read-only access[\s\S]*provider[\s\S]*search "src\/index\.ts"/)
    assert.match(first.stderr, /search "src\/validate\.ts"/)
    assert.ok(first.stderr.endsWith("[workspace] Tool calls 1/4 · Model requests 2/5\n"))
    assert.doesNotMatch(first.stderr, /ignored|\.env|outside|validateInput|protected-marker/)
    assert.deepEqual(await readdir(root, { recursive: true }), before)
    assert.equal(await readFile(join(root, "src/validate.ts"), "utf8"), source)

    const next = launchGoogle(directory, {
        cwd: root,
        commands: [prompt],
        replies: ["Chat only."],
    })
    const [chat] = next.requests
    assert.ok(chat)
    assert.deepEqual(chat.names, [])
    assert.doesNotMatch(chat.body, /protected-marker/)
    assert.equal(next.stderr, "")
    assert.match(next.stdout, /google · demo/)
    assert.match(next.stdout, /Chat only\./)
})

test("a missing launch directory leaves chat available and hides system details", async () => {
    const stderr = new PassThrough()
    function missingDirectory(): never {
        throw new Error("private path or system error")
    }
    assert.equal(await openWorkspace(missingDirectory, stderr), undefined)
    stderr.end()
    const message = await text(stderr)
    assert.match(message, /Continuing in chat mode without tools/)
    assert.doesNotMatch(message, /private|system error|Read-only access/)
})
