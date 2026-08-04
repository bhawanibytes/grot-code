import assert from "node:assert/strict"
import { once } from "node:events"
import { rename, symlink, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { join } from "node:path"
import { test } from "node:test"
import { resolveWorkspacePath } from "@/modules/workspace/paths"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject } from "../helpers/workspace"

test("directories and regular files resolve to relative paths", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeFile(join(root, "..notes"), "")

    for (const [input, path, kind] of [
        [".", ".", "directory"],
        ["./src/", "src", "directory"],
        ["src/./index.ts", "src/index.ts", "file"],
        ["..notes", "..notes", "file"],
    ]) {
        assert.deepEqual(await resolveWorkspacePath(workspace, input), { path, kind })
    }
})

test("reject malformed paths, traversal and absolute paths even inside the root", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const invalid = [
        null,
        42,
        "",
        "src/\0index.ts",
        "../project-copy/outside.txt",
        "src/../src/index.ts",
        "..\\project-copy\\outside.txt",
        "C:\\project\\src",
        "C:/project/src",
        "C:src",
        "\\\\server\\share",
        join(root, "src", "index.ts"),
        join(sibling, "outside.txt"),
        "missing",
        "src/index.ts/",
        "src/index.ts/child",
    ]
    for (const input of invalid) {
        assert.equal(await resolveWorkspacePath(workspace, input), undefined, String(input))
    }
})

test("skip symlinks to files and directories inside and outside the root", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await symlink(join(root, "src", "index.ts"), join(root, "link.ts"), "file")
    await symlink(join(sibling, "outside.txt"), join(root, "external"), "file")
    await symlink(join(root, "src"), join(root, "internal"), "dir")
    await symlink(sibling, join(root, "copy"), "dir")

    for (const input of [
        "link.ts",
        "external",
        "internal",
        "internal/index.ts",
        "copy/outside.txt",
    ]) {
        assert.equal(await resolveWorkspacePath(workspace, input), undefined, input)
    }
})

test("check each parent again after an earlier successful lookup", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const source = join(root, "src")
    assert.ok(await resolveWorkspacePath(workspace, "src/index.ts"))

    await rename(source, join(root, "moved"))
    await symlink(join(root, "moved"), source, "dir")
    assert.equal(await resolveWorkspacePath(workspace, "src/index.ts"), undefined)
})

test("skip a Unix socket without opening it", { skip: process.platform === "win32" }, async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const server = createServer()
    server.listen(join(root, "socket"))
    await once(server, "listening")
    try {
        assert.equal(await resolveWorkspacePath(workspace, "socket"), undefined)
    } finally {
        server.close()
    }
})
