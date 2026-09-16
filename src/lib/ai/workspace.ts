import { isStepCount, type ModelMessage, type ToolModelMessage, tool } from "ai"
import { maxModelRequests } from "@/configs/workspace"
import { createTurnBudget } from "@/modules/tools/budget"
import { answerPrompt, workspaceInstructions } from "@/modules/tools/instructions"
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

type Step = { messages: readonly ModelMessage[] }

// Some models keep planning when the last message is a tool result.
// A retry may already contain this prompt from the final budgeted step.
export function answerMessages(messages: ModelMessage[]): ModelMessage[] {
    if (messages.at(-1)?.role !== "tool") return messages
    return [...messages, { role: "user", content: answerPrompt }]
}

export function workspaceOptions(workspace: Workspace, budget = createTurnBudget()) {
    const { listFiles, findFiles, searchFiles, readFile } = createWorkspaceTools(workspace)
    let hasSource = false

    async function readSource(input: Parameters<typeof readFile.execute>[0]) {
        const result = await readFile.execute(input)
        if ("lines" in result && result.lines.length > 0) hasSource = true
        return result
    }

    function prepareStep({ messages }: Step) {
        workspace.signal?.throwIfAborted()
        const remainingCalls = budget.beginRequest()
        const safeMessages = messages.map(safeMessage)
        const instructions = workspaceInstructions(remainingCalls, hasSource)
        if (remainingCalls > 0) return { messages: safeMessages, instructions }
        return {
            messages: answerMessages(safeMessages),
            instructions,
            activeTools: [],
            toolChoice: "none" as const,
        }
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
        // Present targeted lookups before directory exploration.
        tools: {
            findFiles: tool({ ...findFiles, execute: budget.limit(findFiles.execute) }),
            searchFiles: tool({ ...searchFiles, execute: budget.limit(searchFiles.execute) }),
            readFile: tool({ ...readFile, execute: budget.limit(readSource) }),
            listFiles: tool({ ...listFiles, execute: budget.limit(listFiles.execute) }),
        },
    }
}
