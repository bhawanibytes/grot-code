import assert from "node:assert/strict"
import { appendFile, lstat, open, rename, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxFileBytes } from "@/configs/workspace"
import { readWorkspaceFile, resolveWorkspacePath } from "@/modules/workspace/paths"
import { createWorkspace } from "@/modules/workspace/root"
import { readBoundedText, readCheckedText } from "@/modules/workspace/text"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("read empty files and UTF-8 text up to exactly 256 KiB", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const text = "🌱".repeat(65536)
    assert.equal(Buffer.byteLength(text), maxFileBytes)
    await writeProjectFiles(root, { "empty.txt": "", "full.txt": text, "large.txt": `${text}!` })

    assert.deepEqual(await readWorkspaceFile(workspace, "empty.txt"), {
        path: "empty.txt",
        text: "",
    })
    assert.deepEqual(await readWorkspaceFile(workspace, "./full.txt"), { path: "full.txt", text })
    assert.equal(await resolveWorkspacePath(workspace, "large.txt"), undefined)
    assert.equal(await readWorkspaceFile(workspace, "large.txt"), undefined)
})

test("reject binary and malformed UTF-8 data while preserving text whitespace", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const text = "one\ttwo\r\nthree\n"
    await writeProjectFiles(root, {
        "source.txt": text,
        "binary.dat": "header\0data",
        "control.dat": Buffer.from([1, 2, 3]),
        "invalid.txt": Buffer.from([0xc3, 0x28]),
    })
    assert.equal((await readWorkspaceFile(workspace, "source.txt"))?.text, text)
    for (const path of ["binary.dat", "control.dat", "invalid.txt", "src", "missing.txt"]) {
        assert.equal(await readWorkspaceFile(workspace, path), undefined, path)
    }
})

test("discard a growing file without reading past its original size", async (t) => {
    const { root } = await temporaryProject(t)
    const target = join(root, "src", "index.ts")
    const file = await open(target, "r")
    t.after(() => file.close())
    const expected = await file.stat({ bigint: true })
    const read = file.read.bind(file)
    let total = 0

    t.mock.method(file, "read", async (...args) => {
        await appendFile(target, Buffer.alloc(maxFileBytes, 65))
        const result = await read(...args)
        total += result.bytesRead
        return result
    })
    assert.equal(await readBoundedText(file, expected), undefined)
    assert.equal(total, Number(expected.size))
})

test("reject a different file at the same path between inspection and open", async (t) => {
    const { root } = await temporaryProject(t)
    const target = join(root, "note.txt")
    await writeFile(target, "first")
    const expected = await lstat(target, { bigint: true })
    await rename(target, join(root, "moved.txt"))
    await writeFile(target, "other")
    assert.equal(await readCheckedText(target, expected), undefined)
})

test("a prior lookup cannot authorize a symlink or a guessed outside path", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const path = "src/index.ts"
    assert.ok(await resolveWorkspacePath(workspace, path))
    await rename(join(root, "src"), join(root, "old"))
    await symlink(sibling, join(root, "src"), "dir")
    await writeFile(join(sibling, "index.ts"), "outside")

    for (const input of [path, "../project-copy/index.ts", join(sibling, "index.ts")]) {
        assert.equal(await readWorkspaceFile(workspace, input), undefined)
    }
})
