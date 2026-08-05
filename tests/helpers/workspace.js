import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, posix } from "node:path"
import { resolveWorkspacePath } from "@/modules/workspace/paths"

export async function temporaryProject(t) {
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

export async function writeProjectFiles(root, files) {
    for (const [path, content] of Object.entries(files)) {
        const target = join(root, path)
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, content)
    }
}

// Exercise directory discovery independently of guessed paths in direct reads.
export async function visibleFiles(workspace, directory = ".") {
    const files = []
    for (const name of await readdir(join(workspace.root, directory))) {
        const entry = await resolveWorkspacePath(workspace, posix.join(directory, name))
        if (!entry) continue
        if (entry.kind === "file") files.push(entry.path)
        else files.push(...(await visibleFiles(workspace, entry.path)))
    }
    return files.sort()
}
