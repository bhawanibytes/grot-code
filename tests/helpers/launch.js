import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export function temporaryConfig(t) {
    const directory = mkdtempSync(join(tmpdir(), "grot-config-"))
    t.after(() => rmSync(directory, { recursive: true, force: true }))
    return directory
}

// Run the compiled CLI with isolated settings and local commands only.
export function launch(directory, { args = [], env = {}, commands = [] } = {}) {
    const result = spawnSync(process.execPath, ["dist/index.js", ...args], {
        env: { HOME: directory, XDG_CONFIG_HOME: directory, GEMINI_API_KEY: "offline", ...env },
        input: [...commands, "/exit", ""].join("\n"),
        encoding: "utf8",
        timeout: 10000,
    })
    if (result.error) throw result.error
    return result
}
