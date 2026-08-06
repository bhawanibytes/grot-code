import assert from "node:assert/strict"
import { test } from "node:test"
import { failureReason } from "@/errors/provider"

test("network codes select a safe diagnostic even inside a gateway error", () => {
    for (const code of ["ENOTFOUND", "EAI_AGAIN"]) {
        assert.match(failureReason({ statusCode: 500, cause: { code } }), /DNS/)
    }
    for (const code of ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT"]) {
        assert.match(failureReason({ code }), /connection or proxy/)
    }
})

test("unknown codes preserve an HTTP diagnostic or leave the reason unset", () => {
    for (const code of ["UNKNOWN", "constructor", 401, null]) {
        assert.equal(failureReason({ code }), undefined)
        assert.match(failureReason({ statusCode: 403, cause: { code } }), /403/)
    }
})

test("a circular cause stops at the last known diagnostic", () => {
    const error = { statusCode: 429 }
    error.cause = error
    assert.match(failureReason(error), /429/)
})
