import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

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
