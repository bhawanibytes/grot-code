import type { Selection } from "../configs/model"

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
