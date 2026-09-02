import assert from "node:assert/strict"
import { readdir, readFile, readlink } from "node:fs/promises"
import { join } from "node:path"
import type { TestContext } from "node:test"
import { launchGoogle } from "./google-session"
import { temporaryConfig } from "./launch"
import type { GoogleReply } from "./offline-google"

// Compare the entire fixture, including ignored files, empty directories and link targets.
async function snapshot(root: string) {
    const tree = new Map<string, Buffer | string | null>()
    const entries = await readdir(root, { recursive: true, withFileTypes: true })
    for (const entry of entries) {
        const path = join(entry.parentPath, entry.name)
        if (entry.isDirectory()) tree.set(path, null)
        else if (entry.isSymbolicLink()) tree.set(path, await readlink(path))
        else {
            assert.ok(entry.isFile(), "Unexpected file type in the test project")
            tree.set(path, await readFile(path))
        }
    }
    return tree
}

export async function workspaceSession(
    t: TestContext,
    root: string,
    prompts: readonly string[],
    replies: readonly GoogleReply[],
) {
    const before = await snapshot(root)
    const session = launchGoogle(temporaryConfig(t), {
        cwd: root,
        workspace: true,
        commands: ["/model google demo", ...prompts],
        replies,
    })
    assert.deepEqual(await snapshot(root), before)
    return session
}
