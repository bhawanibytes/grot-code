import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { modelFile, readModel, saveModel } from "../src/configs/preferences"
import { launch, temporaryConfig } from "./helpers/launch"

const choice = { provider: "google", model: "demo" }

test("a new process restores the most recent selection with no credentials or history on disk", (t) => {
    const directory = temporaryConfig(t)
    const first = launch(directory, {
        commands: ["/model google first", "/model google demo", "/clear", "/model openai missing"],
    })
    assert.equal(first.status, 0)
    assert.match(first.stdout, /Set OPENAI_API_KEY/)
    const file = join(directory, "grot-code", "model.json")
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), choice)

    const next = launch(directory, { commands: ["/model info"] })
    assert.equal(next.status, 0)
    assert.match(next.stdout, /Grot Code — google · demo/)
    assert.match(next.stdout, /Reported model +Unknown/)
})

test("flags and environment defaults take precedence without overwriting the saved choice", (t) => {
    const directory = temporaryConfig(t)
    const file = modelFile({ XDG_CONFIG_HOME: directory })
    saveModel(file, choice)

    const env = { GROT_PROVIDER: "google", GROT_MODEL: "environment" }
    assert.match(launch(directory, { env }).stdout, /google · environment/)
    const args = ["--provider", "google", "--model", "flag"]
    assert.match(launch(directory, { args, env }).stdout, /google · flag/)
    assert.equal(readModel(file).model, "demo")
})

test("a missing saved key leaves the CLI usable while explicit setup errors still fail", (t) => {
    const directory = temporaryConfig(t)
    const file = modelFile({ XDG_CONFIG_HOME: directory })
    saveModel(file, { provider: "openai", model: "demo" })

    const restored = launch(directory, { commands: ["/help"] })
    assert.equal(restored.status, 0)
    assert.match(restored.stderr, /Set OPENAI_API_KEY/)
    assert.match(restored.stdout, /No model selected/)
    assert.match(restored.stdout, /Show available commands/)

    const explicit = launch(directory, { args: ["--provider", "openai", "--model", "demo"] })
    assert.equal(explicit.status, 1)
    assert.match(explicit.stderr, /Set OPENAI_API_KEY/)
})

test("missing, corrupted and invalid preferences are ignored", (t) => {
    const directory = temporaryConfig(t)
    const file = modelFile({ XDG_CONFIG_HOME: directory })
    assert.equal(readModel(file), undefined)
    saveModel(file, choice)
    for (const contents of ["{", "null", '{"provider":"google","model":"../bad"}']) {
        writeFileSync(file, contents)
        assert.equal(readModel(file), undefined)
    }
})

test("a failed save keeps the chosen model active", (t) => {
    const directory = temporaryConfig(t)
    writeFileSync(join(directory, "grot-code"), "blocks directory creation")
    const result = launch(directory, { commands: ["/model google demo", "/model info"] })
    assert.equal(result.status, 0)
    assert.match(result.stdout, /Could not save the model/)
    assert.match(result.stdout, /Requested model +demo/)
    assert.doesNotMatch(result.stdout, /ENOTDIR|EEXIST|offline/)
})
