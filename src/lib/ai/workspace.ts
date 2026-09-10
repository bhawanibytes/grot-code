import { isStepCount, type ModelMessage, type ToolModelMessage, tool } from "ai"
import { maxModelRequests } from "@/configs/workspace"
import { createTurnBudget } from "@/modules/tools/budget"
import { workspaceInstructions } from "@/modules/tools/instructions"
import { createWorkspaceTools } from "@/modules/tools/workspace"
import type { Workspace } from "@/modules/workspace/root"

type ToolPart = ToolModelMessage["content"][number]

// The SDK can include rejected input in its error messages before execute runs.
function safeToolOutput(part: ToolPart): ToolPart {
    if (part.type !== "tool-result") return part
    if (part.output.type !== "error-text" && part.output.type !== "error-json") return part
    return {
        ...part,
        output: { type: "error-text", value: "Workspace tool request failed." },
    }
}

function safeMessage(message: ModelMessage): ModelMessage {
    if (message.role !== "tool") return message
    return { ...message, content: message.content.map(safeToolOutput) }
}

type Step = { stepNumber: number; messages: readonly ModelMessage[] }

export function workspaceOptions(workspace: Workspace, budget = createTurnBudget()) {
    const { listFiles, findFiles, searchFiles, readFile } = createWorkspaceTools(workspace)

    function prepareStep({ stepNumber, messages }: Step) {
        workspace.signal?.throwIfAborted()
        const remainingCalls = budget.beginRequest(stepNumber)
        const step = {
            messages: messages.map(safeMessage),
            instructions: workspaceInstructions(remainingCalls),
        }
        if (remainingCalls === 0) return { ...step, activeTools: [], toolChoice: "none" as const }
        return step
    }

    // The SDK skips execute for malformed inputs and unknown tools.
    async function repairToolCall() {
        budget.reserveCall()
        return null
    }

    return {
        prepareStep,
        repairToolCall,
        stopWhen: [isStepCount(maxModelRequests), budget.isFinalRequest],
        tools: {
            listFiles: tool({ ...listFiles, execute: budget.limit(listFiles.execute) }),
            findFiles: tool({ ...findFiles, execute: budget.limit(findFiles.execute) }),
            searchFiles: tool({ ...searchFiles, execute: budget.limit(searchFiles.execute) }),
            readFile: tool({ ...readFile, execute: budget.limit(readFile.execute) }),
        },
    }
}
