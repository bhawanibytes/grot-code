import assert from "node:assert/strict"
import { symlink } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxFileBytes, maxSearchMatches } from "@/configs/workspace"
import { listFiles } from "@/modules/workspace/list-files"
import { readFile } from "@/modules/workspace/read-file"
import { searchFiles } from "@/modules/workspace/search-files"
import { tracedProject, writeProjectFiles } from "../helpers/workspace"

test("activity follows real directory scans and file reads, including misses", async (t) => {
    const { workspace, root, events } = await tracedProject(t)
    await writeProjectFiles(root, { "src/sub/empty": "", "src/sub/file": "needle" })
    await listFiles(workspace, "./src/")
    await searchFiles(workspace, "needle", "src")
    await readFile(workspace, "./src//sub/file", { startLine: 5 })
    assert.deepEqual(events, [
        { action: "list", path: "src" },
        { action: "inspect", path: "src/index.ts" },
        { action: "list", path: "src" },
        { action: "search", path: "src/index.ts" },
        { action: "list", path: "src/sub" },
        { action: "search", path: "src/sub/empty" },
        { action: "search", path: "src/sub/file" },
        { action: "read", path: "src/sub/file" },
    ])
})

test("rejected inputs and blocked targets never produce activity", async (t) => {
    const { workspace, root, sibling, events } = await tracedProject(t)
    await writeProjectFiles(root, {
        ".gitignore": "private/\n*.log",
        "private/file": "hidden",
        ".env.local": "hidden",
        "debug.log": "hidden",
        "private.key": "hidden",
        binary: "hello\0",
        invalid: Buffer.from([255]),
        large: "x".repeat(maxFileBytes + 1),
    })
    await symlink(sibling, join(root, "alias"), "dir")
    for (const path of ["private", "alias", "../project-copy", sibling, "missing"]) {
        await listFiles(workspace, path)
        await searchFiles(workspace, "hidden", path)
    }
    await readFile(workspace, ".env.local")
    await readFile(workspace, "src/index.ts", { startLine: 0 })
    await searchFiles(workspace, "")
    assert.deepEqual(events, [])

    await listFiles(workspace)
    await searchFiles(workspace, "hidden")
    assert.deepEqual(events, [
        { action: "list", path: "." },
        { action: "list", path: "." },
        { action: "list", path: "src" },
        { action: "search", path: "src/index.ts" },
    ])
})

test("search does not report queued paths after it reaches a limit", async (t) => {
    const { workspace, root, events } = await tracedProject(t)
    await writeProjectFiles(root, {
        "a.txt": "needle\n".repeat(maxSearchMatches + 1),
        "b.txt": "needle",
    })
    const result = await searchFiles(workspace, "needle")
    assert.equal(result.reason, "match-limit")
    assert.deepEqual(events, [
        { action: "list", path: "." },
        { action: "search", path: "a.txt" },
    ])
})
