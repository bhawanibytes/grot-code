import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { test } from "node:test"
import { openWorkspace } from "@/cli/workspace"
import { launch, temporaryConfig } from "../helpers/launch"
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
    const options = { cwd: root, mockGoogle: true }
    const first = launch(directory, {
        ...options,
        args: ["--workspace"],
        commands: ["/model google demo", prompt],
    })
    assert.equal(first.status, 0)
    assert.match(first.stdout, /See src\/validate\.ts:2\./)
    assert.doesNotMatch(first.stdout, /\[workspace\]|protected-marker/)
    assert.ok(first.stderr.includes(JSON.stringify(root)))
    assert.match(first.stderr, /Read-only access[\s\S]*provider[\s\S]*search "src\/index\.ts"/)
    assert.match(first.stderr, /search "src\/validate\.ts"/)
    assert.doesNotMatch(first.stderr, /ignored|\.env|outside|validateInput|protected-marker/)
    assert.deepEqual(await readdir(root, { recursive: true }), before)
    assert.equal(await readFile(join(root, "src/validate.ts"), "utf8"), source)

    const next = launch(directory, { ...options, commands: [prompt] })
    assert.equal(next.status, 0)
    assert.equal(next.stderr, "")
    assert.match(next.stdout, /google · demo/)
    assert.match(next.stdout, /Chat only\./)
})

test("a missing launch directory leaves chat available and hides system details", async () => {
    const stderr = new PassThrough()
    function missingDirectory() {
        throw new Error("private path or system error")
    }
    assert.equal(await openWorkspace(missingDirectory, stderr), undefined)
    const message = stderr.read().toString()
    assert.match(message, /Continuing in chat mode without tools/)
    assert.doesNotMatch(message, /private|system error|Read-only access/)
})
