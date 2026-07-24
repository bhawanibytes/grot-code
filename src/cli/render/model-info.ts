import type { Selection } from "@/configs/model"
import type { SelectionResult } from "@/modules/session/types"

export function modelLabel(selection?: Selection) {
    if (!selection) return "No model selected"
    return `${selection.provider} · ${selection.model}`
}

export function modelInfo(selection: Selection, reportedModel?: string) {
    return [
        `Provider          ${selection.provider}`,
        `Requested model   ${selection.model}`,
        `Reported model    ${reportedModel ?? "Unknown"}`,
    ].join("\n")
}

export function selectionMessage(result: SelectionResult) {
    if (result.status === "failed") return result.reason

    const label = modelLabel(result.selection)
    const warning = result.saved ? "" : " Could not save the model for next time."
    if (result.status === "unchanged") return `Already using ${label}. History kept.${warning}`

    const history = result.historyCleared ? " History cleared." : ""
    return `Selected ${label}.${history}${warning}`
}
