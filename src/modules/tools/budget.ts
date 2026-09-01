import { maxModelRequests, maxToolCalls } from "@/configs/workspace"

export type WorkspaceUsage = {
    readonly toolCalls: number
    readonly unsuccessful: number
    readonly modelRequests: number
}

export function createTurnBudget() {
    let calls = 0
    let successful = 0
    let modelRequests = 0
    let finalRequest = false

    function reserveCall() {
        if (finalRequest || calls >= maxToolCalls) return false
        calls++
        return true
    }

    function limit<Input, Output extends object>(execute: (input: Input) => Promise<Output>) {
        return async function run(input: Input) {
            // Reserve synchronously so parallel calls cannot spend the same slot.
            if (!reserveCall()) return { error: "tool-limit" } as const
            const result = await execute(input)
            if (!("error" in result)) successful++
            return result
        }
    }

    function beginRequest(stepNumber: number) {
        // Spending the last slot still leaves a request for the answer.
        modelRequests = stepNumber + 1
        finalRequest = calls >= maxToolCalls || modelRequests >= maxModelRequests
        return finalRequest ? 0 : maxToolCalls - calls
    }

    function usage(): WorkspaceUsage {
        // Rejected inputs can consume a slot without producing a filesystem event.
        return { toolCalls: calls, unsuccessful: calls - successful, modelRequests }
    }

    return { beginRequest, limit, reserveCall, usage, isFinalRequest: () => finalRequest }
}
