import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, posix } from "node:path"
import type { TestContext } from "node:test"
import { listFiles } from "@/modules/workspace/list-files"
import { createWorkspace, type Workspace, type WorkspaceActivity } from "@/modules/workspace/root"

export async function temporaryProject(t: TestContext) {
    const parent = await mkdtemp(join(tmpdir(), "grot-workspace-"))
    t.after(() => rm(parent, { recursive: true, force: true }))

    const root = join(parent, "project")
    const sibling = join(parent, "project-copy")
    await mkdir(join(root, "src"), { recursive: true })
    await mkdir(sibling)
    await writeFile(join(root, "src", "index.ts"), "export const answer = 42")
    await writeFile(join(sibling, "outside.txt"), "outside")
    return { root, sibling }
}

export async function tracedProject(t: TestContext) {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const events: WorkspaceActivity[] = []
    const onActivity = (event: WorkspaceActivity) => events.push(event)
    return { root, sibling, events, workspace: { ...workspace, onActivity } }
}

export async function writeProjectFiles(
    root: string,
    files: Readonly<Record<string, string | Buffer>>,
) {
    for (const [path, content] of Object.entries(files)) {
        const target = join(root, path)
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, content)
    }
}

// The recursive fixtures are small enough for a complete listing at each level.
export async function visibleFiles(workspace: Workspace, directory = "."): Promise<string[]> {
    const listing = await listFiles(workspace, directory)
    assert.equal(listing?.truncated, false)
    const files: string[] = []
    for (const entry of listing.entries) {
        const path = posix.join(directory, entry.name)
        if (entry.kind === "file") files.push(path)
        else files.push(...(await visibleFiles(workspace, path)))
    }
    return files.sort()
}

export async function createNamedFiles(root: string, count: number, prefix = "") {
    const names = Array.from({ length: count }, (_, i) => `${prefix}${String(i).padStart(4, "0")}`)
    for (const name of names) await writeFile(join(root, name), "")
    return names
}
