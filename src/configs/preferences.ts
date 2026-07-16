import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, isAbsolute, join } from "node:path"
import { z } from "zod"
import { parseSelection, type Selection } from "./model"

const savedModel = z.object({ provider: z.string(), model: z.string() })

export function modelFile(env: NodeJS.ProcessEnv) {
    const directory = env.XDG_CONFIG_HOME
    const root = directory && isAbsolute(directory) ? directory : join(homedir(), ".config")
    return join(root, "grot-code", "model.json")
}

export function readModel(file: string): Selection | undefined {
    try {
        const data: unknown = JSON.parse(readFileSync(file, "utf8"))
        const { provider, model } = savedModel.parse(data)
        return parseSelection(provider, model)
    } catch {
        // A missing, unreadable or invalid preference should leave the picker available.
        return undefined
    }
}

export function saveModel(file: string, { provider, model }: Selection) {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = `${file}.${randomUUID()}.tmp`
    const contents = JSON.stringify({ provider, model }, null, 4)

    // Replace the previous choice only after the new file has been written.
    try {
        writeFileSync(temporary, `${contents}\n`, { flag: "wx", mode: 0o600 })
        renameSync(temporary, file)
    } finally {
        rmSync(temporary, { force: true })
    }
}
