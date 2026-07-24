import assert from "node:assert/strict"
import { test } from "node:test"
import { stripVTControlCharacters } from "node:util"
import { welcome } from "@/cli/render/welcome"
import { color, plain } from "@/cli/terminal/style"
import manifest from "../../package.json" with { type: "json" }
import { launch, temporaryConfig } from "../helpers/launch"

const selection = { provider: "google", model: "demo" }

test("the welcome screen shows the installed version, model and shortcuts", () => {
    const screen = welcome(selection, 80, plain)
    assert.ok(screen.includes(`Grot Code v${manifest.version}`))
    assert.match(screen, /google · demo/)
    assert.match(screen, /\/model change model\s+\/help commands\s+\/exit quit/)
    const styled = welcome(selection, 80, color)
    assert.notEqual(styled, screen)
    assert.equal(stripVTControlCharacters(styled), screen)
})

test("the first launch explains how to start", () => {
    const screen = welcome(undefined, 40, plain)
    assert.match(screen, /Choose a model to start/)
    assert.match(screen, /\/model/)
    assert.doesNotMatch(screen, /undefined|╭/)
})

test("long model names keep their suffix without wrapping the banner", () => {
    const long = { provider: "gateway", model: `publisher/${"long-".repeat(20)}snapshot` }
    for (let columns = 20; columns <= 90; columns++) {
        const screen = stripVTControlCharacters(welcome(long, columns, color))
        assert.ok(screen.includes("…snapshot"))
        for (const row of screen.split("\n")) assert.ok(row.length < columns)
    }
})

test("version flags work without credentials or a valid model configuration", (t) => {
    const directory = temporaryConfig(t)
    const env = { GROT_PROVIDER: "unknown", GROT_MODEL: "invalid" }
    for (const flag of ["--version", "-v"]) {
        const result = launch(directory, { args: [flag], env })
        assert.equal(result.status, 0)
        assert.equal(result.stdout, `${manifest.version}\n`)
        assert.equal(result.stderr, "")
    }
})

test("piped input keeps the original plain startup message", (t) => {
    const directory = temporaryConfig(t)
    const result = launch(directory, { args: ["--provider", "google", "--model", "demo"] })
    assert.equal(result.status, 0)
    assert.ok(result.stdout.startsWith("Grot Code — google · demo\nType /help for commands.\n"))
})
