import { maxModelRequests, maxToolCalls } from "@/configs/workspace"

export function createTurnBudget() {
    let calls = 0
    let finalRequest = false

    function reserveCall() {
        if (finalRequest || calls >= maxToolCalls) return false
        calls++
        return true
    }

    function limit<Input, Output>(execute: (input: Input) => Promise<Output>) {
        return async function run(input: Input) {
            // Reserve synchronously so parallel calls cannot spend the same slot.
            if (!reserveCall()) return { error: "tool-limit" } as const
            return execute(input)
        }
    }

    function beginRequest(stepNumber: number) {
        finalRequest = calls >= maxToolCalls || stepNumber >= maxModelRequests - 1
        return finalRequest
    }

    return { beginRequest, limit, reserveCall, isFinalRequest: () => finalRequest }
}
