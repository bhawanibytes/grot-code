import assert from "node:assert/strict"
import { test } from "node:test"
import { loadKey } from "@/configs/env"
import { startup } from "@/configs/options"

test("selection is optional and flags override environment defaults", () => {
    assert.deepEqual(startup([], {}), { selection: undefined, workspace: false })
    const env = { GROT_PROVIDER: "gateway", GROT_MODEL: "a/b" }
    assert.deepEqual(startup([], env).selection, { provider: "gateway", model: "a/b" })
    const args = ["--provider", "google", "--model", "my-model"]
    assert.deepEqual(startup(args, env).selection, { provider: "google", model: "my-model" })
    assert.throws(() => startup(["--provider", "unknown", "--model", "a"], {}))
    assert.throws(() => startup(["--model", "unqualified"], {}))
})

test("only an explicit flag opts into workspace access for this process", () => {
    assert.equal(startup([], { GROT_WORKSPACE: "true" }).workspace, false)
    assert.deepEqual(startup(["--workspace"], {}), { selection: undefined, workspace: true })
    assert.equal(startup(["--workspace", "-v"], {}), "version")
    assert.throws(() => startup(["--workspace", "/other"], {}))
})

test("only the selected provider's credential is used", () => {
    const env = { AI_GATEWAY_API_KEY: " test ", GEMINI_API_KEY: "google" }
    assert.equal(loadKey(env, "gateway"), "test")
    assert.equal(loadKey(env, "google"), "google")
    assert.throws(() => loadKey(env, "openai"), /OPENAI_API_KEY/)
    assert.throws(() => loadKey(env, "anthropic"), /ANTHROPIC_API_KEY/)
    assert.throws(() => loadKey({ GEMINI_API_KEY: " " }, "google"))
})
