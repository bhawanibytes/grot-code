import { isDeepStrictEqual } from "node:util"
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
    let retried = false

    function reserveCall() {
        if (retried || finalRequest || calls >= maxToolCalls) return false
        calls++
        return true
    }

    function limit<Input, Output extends object>(execute: (input: Input) => Promise<Output>) {
        const requested: Input[] = []
        return async function run(input: Input) {
            // Reserve synchronously so parallel calls cannot spend the same slot.
            if (!reserveCall()) return { error: "tool-limit" } as const
            if (requested.some((previous) => isDeepStrictEqual(previous, input))) {
                return { error: "duplicate-call" } as const
            }
            requested.push(input)
            const result = await execute(input)
            if (!("error" in result)) successful++
            return result
        }
    }

    function beginRequest() {
        // Spending the last slot still leaves a request for the answer.
        modelRequests++
        finalRequest = calls >= maxToolCalls || modelRequests >= maxModelRequests
        return finalRequest ? 0 : maxToolCalls - calls
    }

    function reserveAnswerRetry() {
        if (retried || successful === 0 || modelRequests >= maxModelRequests) return false
        retried = true
        beginRequest()
        return true
    }

    function usage(): WorkspaceUsage {
        // Rejected inputs can consume a slot without producing a filesystem event.
        return { toolCalls: calls, unsuccessful: calls - successful, modelRequests }
    }

    return {
        beginRequest,
        limit,
        reserveCall,
        reserveAnswerRetry,
        usage,
        isFinalRequest: () => finalRequest,
    }
}
