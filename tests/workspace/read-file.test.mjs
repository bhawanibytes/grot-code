import assert from "node:assert/strict"
import { symlink } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxFileBytes } from "@/configs/workspace"
import { readFile } from "@/modules/workspace/read-file"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("read inclusive ranges with original line numbers and a normalized path", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, { "src/notes.txt": "one\r\n\r\n\tthree\nfour\rfive\n" })

    const page = await readFile(workspace, "./src/notes.txt", { startLine: 2, endLine: 4 })
    assert.deepEqual(page, {
        path: "src/notes.txt",
        startLine: 2,
        endLine: 4,
        lines: [
            { number: 2, text: "" },
            { number: 3, text: "\tthree" },
            { number: 4, text: "four" },
        ],
        truncated: false,
    })
    const first = await readFile(workspace, "src/notes.txt", { endLine: 1 })
    assert.deepEqual(first.lines, [{ number: 1, text: "one" }])

    const last = await readFile(workspace, "src/notes.txt", { startLine: 5, endLine: 20 })
    assert.deepEqual(last.lines, [{ number: 5, text: "five" }])
    assert.equal(last.endLine, 5)
    assert.equal(last.truncated, false)
})

test("empty files and ranges past EOF have no invented lines", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, { "empty.txt": "", "blank.txt": "\n\n" })
    const empty = { startLine: null, endLine: null, lines: [], truncated: false }
    assert.deepEqual(await readFile(workspace, "empty.txt"), { path: "empty.txt", ...empty })
    assert.deepEqual(await readFile(workspace, "blank.txt", { startLine: 3 }), {
        path: "blank.txt",
        ...empty,
    })
    const blank = await readFile(workspace, "blank.txt")
    assert.deepEqual(blank.lines, [
        { number: 1, text: "" },
        { number: 2, text: "" },
    ])
})

test("invalid ranges are rejected before the workspace is accessed", async () => {
    const workspace = {
        get root() {
            throw new Error("unexpected workspace access")
        },
    }
    for (const range of [
        null,
        { startLine: 0 },
        { endLine: -1 },
        { startLine: 2, endLine: 1 },
        { startLine: 1.5 },
        { endLine: "4" },
        { endLine: Infinity },
        { startLine: Number.MAX_SAFE_INTEGER + 1 },
        { start: 2 },
    ]) {
        assert.equal(await readFile(workspace, "file.txt", range), undefined)
    }
})

test("line selection cannot bypass workspace policy or source size limits", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await symlink(join(sibling, "outside.txt"), join(root, "alias"), "file")
    await writeProjectFiles(root, {
        "src/.gitignore": "ignored.txt",
        "src/ignored.txt": "hidden",
        ".env": "hidden",
        binary: "ok\n\0",
        invalid: Buffer.from([0xff]),
        oversized: "x".repeat(maxFileBytes + 1),
    })
    for (const path of [
        "src/ignored.txt",
        ".env",
        "alias",
        "../project-copy/outside.txt",
        "binary",
        "invalid",
        "oversized",
        "missing",
        "src",
    ]) {
        assert.equal(await readFile(workspace, path, { endLine: 1 }), undefined, path)
    }
})
