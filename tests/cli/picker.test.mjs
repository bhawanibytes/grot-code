import assert from "node:assert/strict"
import { PassThrough } from "node:stream"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { createMenu, menuChoice, updateMenu } from "@/cli/picker/menu"
import { pickModel } from "@/cli/picker/model-picker"
import { providers } from "@/configs/model"
import models from "../../.generated/models.json" with { type: "json" }
import { keys } from "../helpers/keys"

function terminal() {
    const input = new PassThrough()
    input.isRaw = false
    input.setRawMode = (raw) => {
        input.isRaw = raw
    }
    const output = new PassThrough()
    output.resume()
    return { input, output }
}

test("every provider has SDK suggestions", () => {
    for (const provider of providers.options) {
        assert.ok(models[provider].length > 0)
        assert.ok(models[provider].every((id) => typeof id === "string"))
    }
})

test("arrow keys choose a provider and model without typing IDs", async () => {
    const { input, output } = terminal()
    const result = pickModel(input, output)
    input.write(keys.down + keys.enter)
    await setImmediate()
    input.write(keys.down + keys.enter)
    assert.deepEqual(await result, { provider: "google", model: models.google[1] })
    assert.equal(input.isRaw, false)
    assert.equal(input.listenerCount("keypress"), 0)
})

test("Enter retains an existing selection, Ctrl+C cancels the next picker", async () => {
    const { input, output } = terminal()
    const current = { provider: "openai", model: models.openai[2] }
    const result = pickModel(input, output, current)
    input.write(keys.enter)
    await setImmediate()
    input.write(keys.enter)
    assert.deepEqual(await result, current)

    const cancelled = pickModel(input, output, current)
    input.write(keys.enter)
    await setImmediate()
    input.write(keys.ctrlC)
    assert.equal(await cancelled, undefined)
    assert.equal(input.isRaw, false)
})

test("filtering handles empty results, backspace, and wrapping", () => {
    const initial = createMenu(["first", "second", "third"])
    const wrapped = updateMenu(initial, { name: "up" }, "")
    assert.equal(menuChoice(initial), "first")
    assert.equal(menuChoice(wrapped), "third")

    const filtered = updateMenu(wrapped, {}, "S")
    const empty = updateMenu(filtered, {}, "x")
    assert.equal(menuChoice(empty), undefined)
    assert.equal(menuChoice(filtered), "first")

    const restored = updateMenu(empty, { name: "backspace" }, "")
    const next = updateMenu(restored, { name: "down" }, "")
    assert.equal(menuChoice(next), "second")
})
