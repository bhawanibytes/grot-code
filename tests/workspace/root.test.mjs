import assert from "node:assert/strict"
import { mkdir, realpath, rename, symlink } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { setupMessage } from "@/errors/config"
import { resolveWorkspacePath } from "@/modules/workspace/paths"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject } from "../helpers/workspace"

test("the canonical launch directory limits the workspace to the chosen subtree", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const launch = join(sibling, "launch")
    await symlink(join(root, "src"), launch, "dir")
    const workspace = await createWorkspace(launch)

    assert.equal(workspace.root, await realpath(join(root, "src")))
    assert.deepEqual(await resolveWorkspacePath(workspace, "index.ts"), {
        path: "index.ts",
        kind: "file",
    })
    assert.equal(await resolveWorkspacePath(workspace, ".."), undefined)
})

test("invalid launch directories fail without exposing paths or system errors", async (t) => {
    const { root } = await temporaryProject(t)
    for (const directory of ["", join(root, "missing"), join(root, "src", "index.ts")]) {
        await assert.rejects(createWorkspace(directory), (error) => {
            assert.match(setupMessage(error), /launch directory/)
            assert.doesNotMatch(error.message, /grot-workspace-|ENOENT|ENOTDIR/)
            return true
        })
    }
})

test("a missing or replaced root cannot silently become a new workspace", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await rename(root, join(root, "..", "original"))
    assert.equal(await resolveWorkspacePath(workspace, "."), undefined)

    await mkdir(root)
    assert.equal(await resolveWorkspacePath(workspace, "."), undefined)
})
