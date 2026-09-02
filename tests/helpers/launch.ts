import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { TestContext } from "node:test"
import { pathToFileURL } from "node:url"

type LaunchOptions = {
    readonly args?: readonly string[]
    readonly env?: NodeJS.ProcessEnv
    readonly commands?: readonly string[]
    readonly cwd?: string
    readonly preload?: string
}

export function temporaryConfig(t: TestContext) {
    const directory = mkdtempSync(join(tmpdir(), "grot-config-"))
    t.after(() => rmSync(directory, { recursive: true, force: true }))
    return directory
}

// Model prompts in subprocess tests use an offline replacement for fetch.
export function launch(
    directory: string,
    { args = [], env = {}, commands = [], cwd, preload }: LaunchOptions = {},
) {
    const imports = preload ? ["--import", pathToFileURL(preload).href] : []
    const result = spawnSync(process.execPath, [...imports, resolve("dist/index.js"), ...args], {
        cwd,
        env: { HOME: directory, XDG_CONFIG_HOME: directory, GEMINI_API_KEY: "offline", ...env },
        input: [...commands, "/exit", ""].join("\n"),
        encoding: "utf8",
        timeout: 10000,
    })
    if (result.error) throw result.error
    return result
}
